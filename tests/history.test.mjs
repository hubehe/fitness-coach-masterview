import test from 'node:test';
import assert from 'node:assert/strict';
import { createArchive, earliest, mergeHistory } from '../assets/v3-archive.js';
import { coverageNotes, historyIncomplete, historyState, sourceCoverage } from '../assets/v3-coverage.js';
import { createDashboard } from '../assets/v3-state.js';
import { sessions } from '../assets/v3-model.js';
import { weeklyVolume } from '../assets/v3-weeks.js';

const today = '2026-12-25';
const back = days => new Date(Date.parse(today + 'T12:00:00Z') - days * 86400000).toISOString().slice(0, 10);
const report = (id, date, more = {}) => ({ id, session_date: date, session_type: 'strength', status: 'completed', ...more });
const garmin = (id, date, more = {}) => ({ garmin_activity_id: id, started_at_utc: `${date}T10:00:00Z`, duration_s: 1800, ...more });
const sets = (id, count) => Array.from({ length: count }, (_, i) => ({ session_id: id, exercise_name: 'Back squat', exercise_order: 1, set_number: i + 1, load_kg: 70 }));
const source = (more = {}) => ({ sessions: [], activities: [], sets: [], runs: [], ...more });
const part = ({ next = null, covered, sources = {}, undated = 0, ...lists }) => ({
  ...source({ metadata: [], fit: [], ...lists }),
  history: { version: 1, next, covered: { from: covered, to: today }, undated_activities: undated,
    sources: { sessions: true, activities: true, links: true, sets: true, runs: true, metadata: true, fit: true, ...sources } },
});
const tick = () => new Promise(resolve => setImmediate(resolve));

// Zmyślony serwer: jedna sesja dziennie, 10 na część.
function server(days = 400) {
  const calls = [];
  const load = async query => {
    const { from, to, cursor } = Object.fromEntries(query);
    calls.push({ from, to, cursor });
    const all = Array.from({ length: days }, (_, i) => back(i)).filter(date => date >= from && date <= to && (!cursor || date < cursor));
    const page = all.slice(0, 10), next = all.length > 10 ? page.at(-1) : null;
    return part({
      next, covered: next ? back((Date.parse(today) - Date.parse(next)) / 86400000 - 1) : from,
      sessions: page.map(date => report('r' + date, date)), sets: page.flatMap(date => sets('r' + date, 3)),
      metadata: page.map(date => ({ id: 'r' + date, kind: 'lower' })),
    });
  };
  return { calls, load };
}
function archiveFor(api, base = source()) {
  const views = [];
  const archive = createArchive({ load: query => api.load(query), changed: () => views.push(archive.status), today: () => today });
  archive.resume(true, true);
  return { archive, views, data: () => archive.data(base) };
}
const settle = async archive => { for (let i = 0; i < 200 && archive.status === 'loading'; i++) await tick(); };

test('pobiera kolejne części aż do początku okresu i podaje komplet od tej daty', async () => {
  const api = server(), { archive, data } = archiveFor(api);
  archive.want(back(34));
  assert.equal(archive.status, 'loading');
  await settle(archive);
  assert.equal(archive.status, 'ready');
  assert.equal(api.calls.length, 4);
  assert.equal(data().sessions.length, 35);
  assert.equal(data().sets.length, 105);
  assert.deepEqual(data().history, { from: back(34), to: today, undated: 0, gaps: [] });
  archive.want(back(10));
  assert.equal(api.calls.length, 4, 'krótszy okres nie wymaga ponownego pobrania');
});

test('dłuższy okres dobiera tylko brakujące dni, a pusta historia też jest kompletna', async () => {
  const api = server(20), { archive, data } = archiveFor(api);
  archive.want(back(4));
  await settle(archive);
  archive.want(earliest);
  await settle(archive);
  assert.equal(api.calls[1].to, back(5));
  assert.equal(data().sessions.length, 20);
  assert.equal(new Set(data().sessions.map(({ id }) => id)).size, 20);
  assert.equal(data().history.from, earliest);
  const none = archiveFor(server(0));
  none.archive.want(back(6));
  await settle(none.archive);
  assert.deepEqual([none.data().sessions, none.data().history.from], [[], back(6)]);
});

test('szybka zmiana okresu przesuwa cel trwającego pobierania, bez drugiego równoległego', async () => {
  const api = server(), { archive, data } = archiveFor(api);
  archive.want(back(300));
  archive.want(back(60));
  archive.want(back(12));
  await settle(archive);
  assert.ok(api.calls.length <= 3, String(api.calls.length));
  assert.ok(data().history.from <= back(12));
  assert.equal(new Set(data().sessions.map(({ id }) => id)).size, data().sessions.length);
});

test('błąd zostawia pobrane dni, nie ponawia się sam i wraca w tym samym miejscu', async () => {
  const api = server(), { archive, data } = archiveFor(api), { load } = api;
  api.load = async query => { if (api.calls.length === 2) throw new Error('synthetic'); return load(query); };
  archive.want(back(34));
  await settle(archive);
  assert.equal(archive.status, 'error');
  assert.equal(data().sessions.length, 20);
  assert.ok(data().history.from > back(34));
  archive.want(back(34));
  assert.equal(archive.status, 'error');
  api.load = load;
  archive.retry();
  await settle(archive);
  assert.equal(archive.status, 'ready');
  assert.equal(data().sessions.length, 35);
  assert.equal(api.calls.length, 4);
});

test('niepełna lub nieznana odpowiedź jest błędem, a nie kompletem', async () => {
  for (const bad of [
    part({ covered: back(5), sources: { sets: false } }), source(), { ...part({ covered: back(5) }), sets: null },
    part({ covered: 'x' }), { ...part({ covered: back(5) }), history: null },
  ]) {
    const { archive, data } = archiveFor({ load: async () => bad });
    archive.want(back(5));
    await settle(archive);
    assert.equal(archive.status, 'error');
    assert.equal(data().history, undefined);
  }
});

test('starsza wersja serwera nie jest pytana o historię', () => {
  const api = server(), { archive, data } = archiveFor(api);
  archive.resume(true, false);
  archive.want(back(300));
  assert.equal(archive.status, 'unsupported');
  assert.equal(api.calls.length, 0);
  assert.equal(data().history, undefined);
});

test('odświeżenie zachowuje starszą listę do czasu pobrania nowej i pyta o cały wcześniejszy okres', async () => {
  const api = server(), { archive, data } = archiveFor(api);
  archive.want(back(34));
  await settle(archive);
  archive.pause();
  archive.resume(true, true);
  assert.equal(data().sessions.length, 35);
  assert.equal(data().history, null, 'nieodświeżone dane nie są kompletem');
  archive.want(back(6));
  await settle(archive);
  assert.equal(data().history.from, back(34));
  // Nieudane odświeżenie w trakcie pobierania pozwala ponowić i nie udaje kompletu.
  archive.want(back(200));
  archive.pause();
  archive.resume(false);
  assert.equal(archive.status, 'error');
  assert.equal(data().history.from, back(34));
});

test('łączenie: świeższa sesja wygrywa z kompletem serii, a połowa meczu nie wraca jako osobny zapis', () => {
  const fresh = source({ sessions: [report('a', today, { session_rpe: 7 })], sets: sets('a', 30), activities: [garmin(1, today, { segments: [garmin(1, today), garmin(2, today)] })] });
  const base = source({ sessions: [report('a', today, { session_rpe: 5 }), report('b', back(1))], sets: [...sets('a', 4), ...sets('b', 2), ...sets('c', 1)], activities: [garmin(2, today), garmin(3, today)] });
  const old = source({ sessions: [report('b', back(1)), report('c', back(9))], sets: [...sets('b', 9), ...sets('c', 5)] });
  const merged = mergeHistory([fresh, base, old]);
  assert.deepEqual(merged.sessions.map(row => [row.id, row.session_rpe]), [['a', 7], ['b', undefined], ['c', undefined]]);
  assert.deepEqual(['a', 'b', 'c'].map(id => merged.sets.filter(set => set.session_id === id).length), [30, 2, 5]);
  assert.deepEqual(merged.activities.map(row => row.garmin_activity_id), [1, 3]);
});

test('stan okresu odróżnia komplet, pobieranie, błąd i stary serwer', () => {
  const history = { from: back(30), to: today, undated: 0, gaps: [] };
  const kind = (data, status, from) => historyState(data, status, from).kind;
  assert.equal(kind({ history }, 'ready', back(30)), 'complete');
  assert.equal(kind({ history }, 'loading', back(31)), 'loading');
  assert.equal(kind({}, 'unsupported', back(1)), 'unsupported');
  const failed = historyState({ history }, 'error', back(90));
  assert.equal(failed.kind, 'error');
  assert.match(failed.warning, new RegExp(back(30)));
  assert.match(historyState({ history }, 'ready', back(7)).text, /Nie wiadomo, czy zegarek/);
  assert.match(historyState({ history: { ...history, undated: 2, gaps: ['metadata'] } }, 'ready', back(7)).text, /bez daty.*2/);
  assert.match(historyState({ history: { ...history, gaps: ['metadata'] } }, 'ready', back(7)).warning, /rodzaju/);
});

test('pobrana historia zdejmuje ostrzeżenie o limicie tylko z okresu, który obejmuje', () => {
  const base = source({ sessions: Array.from({ length: 150 }, (_, i) => report('r' + i, back(i))), daily: [] });
  const text = (data, days) => coverageNotes(data, {}, ['sessions'], { days, today }).map(note => note.text).join();
  assert.match(text(base, 180), /limit/);
  const data = { ...base, base, history: { from: back(180), to: today, undated: 0, gaps: [] } };
  assert.equal(text(data, 180), '');
  assert.match(text(data, 365), new RegExp(`raporty od ${back(180)}`));
  assert.equal(sourceCoverage(data, null, 'sessions').oldest, back(180));
  // Pół roku kompletnych danych nie dowodzi, że ćwiczenia nie było wcześniej.
  assert.equal(historyIncomplete(data), true);
  assert.equal(historyIncomplete({ ...data, history: { ...data.history, from: earliest } }), false);
  const rows = sessions(data), week = weeks => weeklyVolume(rows, weeks, { data, today });
  assert.deepEqual(week(12).filter(item => item.missing.length), []);
});

const response = body => ({ ok: true, status: 200, json: async () => body });
function dashboard(api, { capabilities = { history: 1 } } = {}) {
  const account = id => ({ user: { id }, access_token: 'synthetic-' + id });
  const c = { session: account('A'), extra: { metadata: [{ id: 'x', kind: 'easy' }], fit: [], summaries: [], favorites: [], classifications: {}, plan: [] }, history: 0 };
  c.app = createDashboard({
    auth: { getSession: async () => ({ data: { session: c.session } }), onAuthStateChange: fn => { c.emit = fn; }, signOut: async () => ({}) },
    now: () => Date.parse(today + 'T12:00:00Z'), reset() {}, demoData: () => ({}), render() {}, renderHistory: () => c.history++,
    request: async endpoint => endpoint.includes('?') ? c.reply?.() ?? response(await api.load(new URLSearchParams(endpoint.split('?')[1])))
      : response(endpoint.includes('-v3') ? c.extra : { ...source({ sessions: [report('base', today)] }), daily: [], imports: [], capabilities }),
  });
  c.account = account;
  return c;
}
const live = { load: async () => part({ covered: '2020-01-01', sessions: [report('old', '2020-02-02')], sets: sets('old', 2), metadata: [{ id: 'old', kind: 'upper' }] }) };

test('starsza sesja dochodzi do danych i klasyfikacji bez zmiany planu i ulubionych', async () => {
  const c = dashboard(live);
  await c.app.start();
  c.app.state.meta.favorites = ['Synthetic'];
  c.app.history.want('2020-01-01');
  await settle(c.app.history);
  assert.deepEqual(c.app.state.data.sessions.map(({ id }) => id).sort(), ['base', 'old']);
  assert.deepEqual(c.app.state.meta.metadata.map(({ id }) => id).sort(), ['old', 'x']);
  assert.deepEqual(c.app.state.meta.favorites, ['Synthetic']);
  assert.equal(c.app.state.meta.plan, c.extra.plan);
  assert.ok(c.history > 0);
});

test('awaria danych rozszerzonych nie jest ukrywana przez starszą historię', async () => {
  const c = dashboard(live);
  c.extra = null;
  await c.app.start();
  c.app.history.want('2020-01-01');
  await settle(c.app.history);
  assert.equal(c.app.state.partial, true);
  assert.equal(c.app.state.meta.metadata, undefined);
  assert.equal(c.app.state.data.sessions.length, 2);
});

test('wylogowanie i zmiana konta w trakcie pobierania odrzucają spóźnioną historię', async () => {
  for (const leave of [c => c.app.logout(), c => { c.session = c.account('B'); c.emit('SIGNED_IN', c.session); }]) {
    const slow = Promise.withResolvers(), c = dashboard(live);
    await c.app.start();
    c.reply = () => slow.promise;
    c.app.history.want('2020-01-01');
    await tick();
    await leave(c);
    for (let i = 0; i < 5; i++) await tick();
    slow.resolve(response(await live.load()));
    for (let i = 0; i < 5; i++) await tick();
    assert.ok(!c.app.state.data?.sessions.some(({ id }) => id === 'old'));
    assert.equal(c.app.state.data?.history, undefined);
  }
});

test('odmowa dostępu podczas pobierania historii usuwa wszystkie dane', async () => {
  const c = dashboard(live);
  await c.app.start();
  c.reply = () => ({ ok: false, status: 401 });
  c.app.history.want('2020-01-01');
  for (let i = 0; i < 5; i++) await tick();
  assert.equal(c.app.state.phase, 'error');
  assert.equal(c.app.state.data, null);
  assert.equal(c.app.history.status, 'unsupported');
});

test('serwer bez nowej możliwości działa jak dotychczas', async () => {
  const c = dashboard(live, { capabilities: null });
  await c.app.start();
  c.app.history.want('2020-01-01');
  await tick();
  assert.equal(c.app.state.phase, 'ready');
  assert.equal(c.app.history.status, 'unsupported');
  assert.equal(c.app.state.data.sessions.length, 1);
});
