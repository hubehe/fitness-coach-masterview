import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboard, planForDate, canEditPreferences, hasClassificationSources, classifiedCount } from '../assets/v3-state.js';
import { sessions } from '../assets/v3-model.js';

const session = id => ({ user: { id }, access_token: `synthetic-${id}` });
const emptyHistory = { sessions: [], activities: [], daily: [], sets: [], runs: [], imports: [] };
const basic = { ...emptyHistory, sessions: [{ id: 'synthetic-session', session_date: '2026-12-25', status: 'completed' }] };
const extra = {
  metadata: [], fit: [], summaries: [], favorites: ['Synthetic exercise'],
  classifications: {}, plan: [], summaryError: false, planError: false,
};
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
const offline = () => { throw new TypeError('network'); };
const tick = () => new Promise(resolve => setImmediate(resolve));

function setup(initial = session('A')) {
  const calls = [], views = [];
  let onAuth;
  const auth = {
    getSession: async () => ({ data: { session: initial } }),
    onAuthStateChange: fn => { onAuth = fn; },
    signOut: async () => ({}),
  };
  const ctx = {
    auth, calls, views, time: Date.UTC(2026, 11, 25, 16, 0), resets: 0, demos: 0,
    emit: (event, next) => onAuth(event, next),
    basic: () => response(basic), extra: () => response(extra),
  };
  const app = createDashboard({
    auth, now: () => ctx.time,
    request: async (endpoint, token, options) => {
      calls.push({ endpoint, token, signal: options.signal });
      // Celowo nie przerywaj odpowiedzi po abort(). Sprawdzamy też spóźnione wyniki.
      return endpoint.includes('-v3/') ? ctx.extra() : ctx.basic();
    },
    reset: () => ctx.resets++,
    demoData: () => { ctx.demos++; return { data: { demo: true }, meta: {} }; },
    render: () => views.push({ ...app.state }),
  });
  return Object.assign(ctx, { app, state: app.state });
}

function assertCleared(state) {
  assert.equal(state.data, null);
  assert.equal(state.meta, null);
  assert.equal(state.fetchedAt, null);
  assert.equal(state.partial, false);
}

test('bez sesji nie pobiera danych ani nie tworzy demo', async () => {
  const c = setup(null);
  await c.app.start();
  assert.equal(c.state.phase, 'signedOut');
  assertCleared(c.state);
  assert.equal(c.calls.length, 0);
  assert.equal(c.demos, 0);
});

test('późna odpowiedź sesji i wolne API nie pokazują danych przed potwierdzeniem', async () => {
  const c = setup(), login = Promise.withResolvers(), slow = Promise.withResolvers();
  c.auth.getSession = () => login.promise;
  c.basic = () => slow.promise;
  const run = c.app.start();
  assert.equal(c.state.phase, 'checking');
  login.resolve({ data: { session: session('A') } });
  await tick();
  assert.equal(c.state.phase, 'loading');
  c.app.demo();
  assert.ok(c.views.every(v => v.data === null));
  slow.resolve(response(basic));
  await run;
  assert.equal(c.state.phase, 'ready');
  assert.equal(c.state.data, basic);
  assert.equal(c.demos, 0);
});

test('pierwsza awaria i ponowienie z prawidłową pustą historią', async () => {
  const c = setup();
  c.basic = offline;
  await c.app.start();
  assert.equal(c.state.phase, 'error');
  assertCleared(c.state);
  c.basic = () => response(emptyHistory);
  await c.app.load();
  assert.equal(c.state.phase, 'ready');
  assert.deepEqual(c.state.data.sessions, []);
  assert.equal(c.demos, 0);
});

test('błędna odpowiedź HTTP 200 nie zastępuje historii pustym zestawem', async () => {
  const c = setup();
  c.basic = () => response({ error: 'synthetic' });
  await c.app.start();
  assertCleared(c.state);
  assert.equal(c.state.phase, 'error');
});

test('po awarii sieci lub serwera zachowuje ostatni zestaw i czas, sukces aktualizuje oba', async () => {
  const c = setup();
  await c.app.start();
  const last = c.time;
  c.time += 120000;
  for (const fail of [offline, () => response(null, 503)]) {
    c.basic = fail;
    const run = c.app.load();
    assert.equal(c.state.phase, 'refreshing');
    await run;
    assert.equal(c.state.phase, 'stale');
    assert.equal(c.state.data, basic);
    assert.equal(c.state.meta, extra);
    assert.equal(c.state.fetchedAt, last);
  }
  c.basic = () => response(emptyHistory);
  await c.app.load();
  assert.equal(c.state.phase, 'ready');
  assert.equal(c.state.fetchedAt, c.time);
  assert.deepEqual(c.state.data.sessions, []);
});

for (const status of [401, 403]) {
  for (const source of ['basic', 'extra']) {
    test(`${status} z ${source} natychmiast usuwa dane, nawet gdy drugie API nie odpowiedziało`, async () => {
      const c = setup(), slow = Promise.withResolvers();
      await c.app.start();
      c[source] = () => response(null, status);
      c[source === 'basic' ? 'extra' : 'basic'] = () => slow.promise;
      const run = c.app.load();
      await tick();
      assert.equal(c.state.phase, 'error');
      assertCleared(c.state);
      slow.resolve(response(source === 'basic' ? extra : basic));
      await run;
      assertCleared(c.state);
    });
  }
}

test('awaria v3 pozostawia świeże dane podstawowe bez wcześniejszych preferencji', async () => {
  const c = setup();
  await c.app.start();
  c.extra = offline;
  await c.app.load();
  assert.equal(c.state.phase, 'ready');
  assert.equal(c.state.data, basic);
  assert.equal(c.state.partial, true);
  assert.deepEqual(c.state.meta, {});
});

test('wylogowanie czyści widok przed odpowiedzią signOut i blokuje spóźnione dane', async () => {
  const c = setup(), slow = Promise.withResolvers(), out = Promise.withResolvers();
  await c.app.start();
  c.basic = () => slow.promise;
  c.auth.signOut = () => out.promise;
  const run = c.app.load();
  await tick();
  const logout = c.app.logout();
  assertCleared(c.state);
  assert.ok(c.calls.at(-1).signal.aborted);
  slow.resolve(response(basic));
  await run;
  out.resolve({});
  await logout;
  assert.equal(c.state.phase, 'signedOut');
  assertCleared(c.state);
});

test('zmiana konta usuwa poprzedni zestaw i ignoruje opóźnioną odmowę dostępu', async () => {
  const c = setup(), slow = Promise.withResolvers();
  await c.app.start();
  c.basic = () => slow.promise;
  const run = c.app.load();
  await tick();
  c.basic = () => response({ ...emptyHistory, sessions: [{ ...basic.sessions[0], id: 'B' }] });
  c.emit('SIGNED_IN', session('B'));
  assertCleared(c.state);
  await tick();
  slow.resolve(response(null, 403));
  await run;
  assert.equal(c.state.data.sessions[0].id, 'B');
  assert.equal(c.state.phase, 'ready');
});

test('starsze pobranie nie zastępuje nowszego dla tego samego konta', async () => {
  const c = setup(), slow = Promise.withResolvers();
  c.basic = () => slow.promise;
  const old = c.app.start();
  await tick();
  c.basic = () => response(emptyHistory);
  await c.app.load();
  slow.resolve(response(basic));
  await old;
  assert.deepEqual(c.state.data.sessions, []);
});

test('demo tylko na żądanie, po zalogowaniu znika przed pobraniem i nie wraca po błędzie', async () => {
  const c = setup(null);
  await c.app.start();
  c.app.demo();
  assert.equal(c.state.phase, 'demo');
  assert.equal(c.calls.length, 0);
  c.basic = offline;
  c.emit('SIGNED_IN', session('A'));
  assert.equal(c.state.phase, 'loading');
  assertCleared(c.state);
  await tick();
  assert.equal(c.state.phase, 'error');
  assertCleared(c.state);
  c.app.demo();
  assert.equal(c.demos, 1);
});

test('zdarzenie SIGNED_OUT wygrywa z trwającym getSession', async () => {
  const c = setup(), slow = Promise.withResolvers();
  c.auth.getSession = () => slow.promise;
  const start = c.app.start();
  c.emit('SIGNED_OUT', null);
  slow.resolve({ data: { session: session('A') } });
  await start;
  assert.equal(c.state.phase, 'signedOut');
  assert.equal(c.calls.length, 0);
});

test('utrata dostępu przy odczycie FIT lub zapisie preferencji czyści widok', async () => {
  for (const method of ['GET', 'POST']) {
    const c = setup();
    await c.app.start();
    c.extra = () => response(null, 403);
    await assert.rejects(c.app.api('fitness-dashboard-v3/api', { method }));
    assertCleared(c.state);
    assert.equal(c.state.phase, 'error');
  }
});

test('odświeżenie tokenu tego samego konta zachowuje dane, wygaśnięcie sesji je usuwa', async () => {
  const c = setup();
  await c.app.start();
  c.basic = offline;
  c.emit('TOKEN_REFRESHED', { ...session('A'), access_token: 'synthetic-new' });
  await tick();
  assert.equal(c.calls.at(-1).token, 'synthetic-new');
  assert.equal(c.state.phase, 'stale');
  assert.equal(c.state.data, basic);
  c.emit('TOKEN_REFRESHED', { ...session('A'), expires_at: c.time / 1000 - 1 });
  assert.equal(c.state.phase, 'authError');
  assertCleared(c.state);
});

test('ostrzeżenie pozostaje podczas ponowienia, znika dopiero po sukcesie', async () => {
  const c = setup(), slow = Promise.withResolvers();
  await c.app.start();
  c.basic = offline;
  await c.app.load();
  c.basic = () => slow.promise;
  const retry = c.app.load();
  await tick();
  assert.equal(c.state.phase, 'refreshing');
  assert.equal(c.state.stale, true);
  slow.resolve(response(basic));
  await retry;
  assert.equal(c.state.stale, false);
});

test('nieudane wylogowanie nie przywraca danych ani nie udaje zakończenia sesji', async () => {
  const c = setup();
  await c.app.start();
  c.auth.signOut = offline;
  await c.app.logout();
  assert.equal(c.state.phase, 'logoutError');
  c.emit('SIGNED_IN', session('A'));
  assertCleared(c.state);
  c.auth.signOut = async () => ({});
  await c.app.logout();
  assert.equal(c.state.phase, 'signedOut');
});

function without(body, key) {
  const copy = { ...body };
  delete copy[key];
  return copy;
}

for (const [label, body] of [
  ['tylko imports', { imports: [] }],
  ['tylko daily', { daily: [] }],
  ['sessions null i puste activities', { sessions: null, activities: [] }],
  ...Object.keys(emptyHistory).map(key => [`brak ${key}`, without(basic, key)]),
  ['null zamiast tablicy', { ...basic, sessions: null }],
  ['obiekt zamiast tablicy', { ...basic, runs: {} }],
  ['niepoprawny element tablicy', { ...basic, activities: [null] }],
  ['null zamiast odpowiedzi', null],
  ['tablica zamiast obiektu', []],
]) {
  test(`podstawowe API, ${label} — pierwsze pobranie i odświeżenie`, async () => {
    const c = setup();
    c.basic = () => response(body);
    await c.app.start();
    assert.equal(c.state.phase, 'error');
    assertCleared(c.state);

    c.basic = () => response(basic);
    await c.app.load();
    assert.equal(c.state.phase, 'ready');
    const originalTime = c.state.fetchedAt;
    assert.equal(originalTime, c.time);
    c.time += 60000;
    c.basic = () => response(body);
    c.extra = () => response({ ...extra, favorites: [] });
    await c.app.load();
    assert.equal(c.state.phase, 'stale');
    assert.equal(c.state.stale, true);
    assert.equal(c.state.data, basic);
    assert.equal(c.state.data.sessions.length, 1);
    assert.equal(c.state.meta, extra);
    assert.equal(c.state.fetchedAt, originalTime);
    assert.equal(c.demos, 0);
  });
}

test('komplet pustych tablic zastępuje wcześniejszą historię i aktualizuje czas', async () => {
  const c = setup();
  await c.app.start();
  c.time += 60000;
  c.basic = () => response(emptyHistory);
  await c.app.load();
  assert.equal(c.state.phase, 'ready');
  assert.equal(c.state.stale, false);
  assert.deepEqual(c.state.data, emptyHistory);
  assert.equal(c.state.fetchedAt, c.time);
});

test('nieczytelny JSON nie usuwa ostatniej poprawnej historii', async () => {
  const c = setup();
  await c.app.start();
  const last = c.time;
  c.time += 60000;
  c.basic = () => new Response('{');
  await c.app.load();
  assert.equal(c.state.phase, 'stale');
  assert.equal(c.state.data, basic);
  assert.equal(c.state.fetchedAt, last);
});

function withoutSection(body, key) {
  const section = without(body, key);
  if (key === 'plan') delete section.planError;
  if (key === 'summaries') delete section.summaryError;
  return section;
}

for (const [label, body, expectedMeta] of [
  ['pusty obiekt', {}, {}],
  ['tylko ulubione', { favorites: [] }, { favorites: [] }],
  ...['metadata', 'fit', 'favorites', 'classifications', 'summaries', 'plan'].map(key =>
    [`brak ${key}`, without(extra, key), withoutSection(extra, key)]),
  ['null zamiast fit', { ...extra, fit: null }, without(extra, 'fit')],
  ['tablica zamiast mapy klasyfikacji', { ...extra, classifications: [] }, without(extra, 'classifications')],
  ['nieprawidłowa klasyfikacja', { ...extra, classifications: { 's:synthetic-session': [] } }, without(extra, 'classifications')],
  ['nieprawidłowy typ ulubionego ćwiczenia', { ...extra, favorites: [null] }, without(extra, 'favorites')],
  ['null zamiast planu bez sygnału awarii', { ...extra, plan: null }, withoutSection(extra, 'plan')],
  ['brak podsumowań przy awarii wyłącznie planu', without({ ...extra, planError: true }, 'summaries'), withoutSection({ ...extra, planError: true }, 'summaries')],
  ['nieprawidłowy typ planu mimo sygnału awarii', { ...extra, plan: {}, planError: true }, withoutSection(extra, 'plan')],
  ['nieprawidłowy typ sygnału błędu', { ...extra, summaryError: [] }, withoutSection(extra, 'summaries')],
]) {
  test(`v3, ${label} — ostrzeżenie i dostępne sekcje`, async () => {
    const c = setup();
    await c.app.start();
    c.time += 60000;
    c.basic = () => response(emptyHistory);
    c.extra = () => response(body);
    await c.app.load();
    assert.equal(c.state.phase, 'ready');
    assert.equal(c.state.partial, true);
    assert.deepEqual(c.state.meta, expectedMeta);
    assert.equal(c.state.data, emptyHistory);
    assert.equal(c.state.stale, false);
    assert.equal(c.state.fetchedAt, c.time);
  });
}

for (const [label, body] of [
  ['bez opcjonalnych oznaczeń błędów', without(without(extra, 'planError'), 'summaryError')],
  ['puste kolekcje i brak sygnału awarii', { ...extra, favorites: [], planError: null, summaryError: null }],
  ['awaria planu', { ...extra, planError: true, plan: null }],
  ['awaria podsumowań', without({ ...extra, summaryError: true }, 'summaries')],
  ['częściowe podsumowania i błąd planu', { ...extra, summaryError: 'synthetic', planError: true }],
]) {
  test(`v3, ${label} — zachowuje dostępne rozszerzenia i sygnały błędów`, async () => {
    const c = setup();
    c.extra = () => response(body);
    await c.app.start();
    assert.equal(c.state.phase, 'ready');
    assert.equal(c.state.partial, false);
    assert.equal(c.state.data, basic);
    assert.equal(c.state.meta, body);
  });
}

test('403 z v3 usuwa dane nawet przy niepełnej odpowiedzi podstawowej', async () => {
  const c = setup();
  await c.app.start();
  c.basic = () => response({ imports: [] });
  c.extra = () => response(null, 403);
  await c.app.load();
  assert.equal(c.state.phase, 'error');
  assertCleared(c.state);
  assert.equal(c.state.stale, false);
});

const plannedDate = '2026-12-25';
const rest = { plan_date: plannedDate, slot: 1, title: 'Dzień wolny', status: 'rest' };
const workout = { plan_date: plannedDate, slot: 2, title: 'Trening', status: 'planned' };

test('plan rozróżnia pusty dzień, niedostępność, odpoczynek i dzień treningowy', () => {
  assert.deepEqual(planForDate({ plan: [] }, plannedDate), { status: 'empty', items: [] });
  assert.equal(planForDate({ plan: [workout] }, '2026-12-26').status, 'empty');
  assert.equal(planForDate({}, plannedDate).status, 'unavailable');
  assert.equal(planForDate({ plan: [], planError: true }, plannedDate).status, 'unavailable');
  assert.deepEqual(planForDate({ plan: [rest] }, plannedDate), { status: 'rest', items: [rest] });
  assert.deepEqual(planForDate({ plan: [rest, workout] }, plannedDate), { status: 'planned', items: [rest, workout] });
});

test('niepoprawny FIT i podsumowania pozostawiają dostępny plan oraz preferencje', async () => {
  const c = setup();
  c.extra = () => response({ ...extra, fit: null, summaries: null, plan: [rest] });
  await c.app.start();
  assert.equal(c.state.partial, true);
  assert.equal(c.state.meta.fit, undefined);
  assert.equal(c.state.meta.summaries, undefined);
  assert.equal(planForDate(c.state.meta, plannedDate).status, 'rest');
  assert.equal(canEditPreferences(c.state.meta), true);
});

test('zapis preferencji wymaga poprawnych ulubionych i klasyfikacji', () => {
  assert.equal(canEditPreferences({ favorites: [], classifications: {} }), true);
  assert.equal(canEditPreferences({ favorites: [] }), false);
  assert.equal(canEditPreferences({ classifications: {} }), false);
  assert.equal(canEditPreferences({ favorites: [null], classifications: {} }), false);
});

test('ponowienie pobrania planu przywraca dane bez czyszczenia wyboru użytkownika', async () => {
  const c = setup();
  await c.app.start();
  const resets = c.resets;
  c.extra = () => response({ ...extra, planError: true, plan: null });
  await c.app.load();
  assert.equal(planForDate(c.state.meta, plannedDate).status, 'unavailable');
  c.extra = () => response({ ...extra, plan: [workout] });
  await c.app.load();
  assert.equal(planForDate(c.state.meta, plannedDate).status, 'planned');
  assert.equal(c.resets, resets);
});

test('odmowa dostępu czyści dostępny plan także po częściowej awarii FIT', async () => {
  const c = setup();
  c.extra = () => response({ ...extra, fit: null, plan: [rest] });
  await c.app.start();
  c.extra = () => response(null, 403);
  await c.app.load();
  assertCleared(c.state);
  assert.equal(c.state.phase, 'error');
});

test('pusta mapa klasyfikacji daje wiarygodne zero, brak źródła pozostawia je nieustalone', async () => {
  const c = setup();
  const runningActivity = {
    garmin_activity_id: 42, activity_type: 'running', started_at_utc: '2026-12-25T10:00:00Z',
  };
  c.basic = () => response({ ...emptyHistory, activities: [runningActivity] });
  const easyCount = () => sessions(c.state.data, c.state.meta).filter(r => r.kind === 'easy').length;
  c.extra = () => response({ ...extra, classifications: { 'g:42': 'easy' } });
  await c.app.start();
  assert.equal(classifiedCount(c.state.meta, easyCount()), 1);

  c.extra = () => response(without(extra, 'classifications'));
  await c.app.load();
  assert.equal(easyCount(), 0);
  assert.equal(hasClassificationSources(c.state.meta), false);
  assert.equal(classifiedCount(c.state.meta, easyCount()), null);
  assert.equal(c.state.data.activities[0], runningActivity);
  assert.equal(canEditPreferences(c.state.meta), false);

  c.extra = () => response(extra);
  await c.app.load();
  assert.equal(hasClassificationSources(c.state.meta), true);
  assert.equal(classifiedCount(c.state.meta, easyCount()), 0);
});

test('niepełna klasyfikacja zachowuje liczniki sesji rozpoznanych przez pozostałe źródła', async () => {
  const c = setup();
  c.basic = () => response({ ...basic, sessions: [{ ...basic.sessions[0], session_type: 'strength' }] });
  c.extra = () => response(without(extra, 'classifications'));
  await c.app.start();
  const strength = sessions(c.state.data, c.state.meta).filter(r => r.group === 'strength');
  assert.equal(hasClassificationSources(c.state.meta), false);
  assert.equal(classifiedCount(c.state.meta, strength.length), 1);
  assert.equal(classifiedCount(without(extra, 'metadata'), 0), null);
  assert.equal(classifiedCount({ ...extra, classifications: null }, 0), null);
});

test('wadliwy rekord nie oznacza pustego dnia, nawet przy innych poprawnych wpisach', () => {
  const malformed = [
    null, {}, { status: 'rest' }, { plan_date: plannedDate },
    { ...rest, plan_date: '2026-02-30' }, { ...rest, plan_date: '2026-12-2' },
    { ...rest, status: 'unknown' },
  ];
  for (const record of malformed) {
    assert.deepEqual(planForDate({ plan: [record] }, plannedDate), { status: 'unavailable', items: [] });
    assert.equal(planForDate({ plan: [rest, record] }, plannedDate).status, 'unavailable');
  }
  assert.equal(planForDate({ plan: [] }, plannedDate).status, 'empty');
  for (const status of ['planned', 'completed', 'partial', 'cancelled', 'rest']) {
    assert.notEqual(planForDate({ plan: [{ plan_date: plannedDate, status }] }, plannedDate).status, 'unavailable');
  }
});

test('wadliwy plan z API zostawia historię, FIT i preferencje, a ponowienie przywraca plan', async () => {
  const c = setup();
  c.extra = () => response({ ...extra, plan: [{}] });
  await c.app.start();
  assert.equal(c.state.phase, 'ready');
  assert.equal(c.state.partial, true);
  assert.equal(c.state.data, basic);
  assert.deepEqual(c.state.meta.fit, []);
  assert.equal(canEditPreferences(c.state.meta), true);
  assert.equal(planForDate(c.state.meta, plannedDate).status, 'unavailable');

  c.extra = () => response({ ...extra, plan: [rest] });
  await c.app.load();
  assert.equal(c.state.partial, false);
  assert.equal(planForDate(c.state.meta, plannedDate).status, 'rest');
});
