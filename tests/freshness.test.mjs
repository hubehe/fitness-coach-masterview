import assert from 'node:assert/strict';
import test from 'node:test';
import { freshnessView, sourceRows, syncState } from '../assets/v3-freshness.js';

const base = { sessions: [], activities: [], daily: [], sets: [], runs: [], imports: [] };
const full = { metadata: [], classifications: {}, fit: [], summaries: [], plan: [], favorites: [] };
const run = (status, started, finished, more = {}) => ({ status, started_at: started, finished_at: finished, ...more });
const time = value => value === null ? '—' : typeof value === 'number' ? `T${value}` : value.slice(11, 16);
const view = (state, history = 'idle') => freshnessView({ phase: 'ready', stale: false, fetchedAt: 1805, data: base, meta: full, ...state }, history, { formatTime: time });
const byLabel = (data, meta, status = 'idle') => Object.fromEntries(sourceRows({ ...base, ...data }, { ...full, ...meta }, status).map(row => [row.label, row]));

test('godzina pobrania i godzina synchronizacji są osobne', () => {
  const html = view({ data: { ...base, imports: [run('succeeded', '2026-01-02T14:29:00Z', '2026-01-02T14:30:00Z')] } });
  assert.match(html, /Pobranie danych przez aplikację<\/dt><dd>T1805/);
  assert.match(html, /udana synchronizacja z Garminem<\/dt><dd>14:30/);
  assert.match(html, /14:29, udana/);
});

test('brak wpisów o imporcie to brak informacji, a nie błąd', () => {
  const html = view({});
  assert.match(html, /Brak informacji o synchronizacji/);
  assert.doesNotMatch(html, /nieudana/i);
  assert.deepEqual(syncState(null), { known: 0, success: null, last: null });
});

test('nieudana ostatnia próba nie zasłania wcześniejszej udanej, także przy innej kolejności wpisów', () => {
  const runs = [
    run('succeeded', '2026-01-01T06:00:00Z', '2026-01-01T06:01:00Z'),
    run('failed', '2026-01-02T06:00:00Z', '2026-01-02T06:01:00Z'),
    run('succeeded', '2026-01-01T18:00:00Z', '2026-01-01T18:02:00Z'),
  ];
  const { success, last } = syncState(runs);
  assert.equal(success, '2026-01-01T18:02:00Z');
  assert.equal(last.status, 'failed');
  assert.match(view({ data: { ...base, imports: runs } }), /class="warn">06:00, nieudana/);
});

test('częściowa i niezakończona próba nie są udaną synchronizacją', () => {
  const partial = run('partial', '2026-01-02T06:00:00Z', '2026-01-02T06:01:00Z', { resources_succeeded: 3, resources_failed: 1 });
  const html = view({ data: { ...base, imports: [partial] } });
  assert.match(html, /Brak udanej w pobranych wpisach/);
  assert.match(html, /częściowa, pobrano 3 z 4/);
  assert.match(view({ data: { ...base, imports: [{ ...partial, resources_failed: undefined }] } }), /częściowa, bez części danych/);
  assert.match(view({ data: { ...base, imports: [run('running', '2026-01-02T06:00:00Z', null)] } }), /rozpoczęta, bez zapisanego wyniku/);
});

test('źródła odróżniają brak wpisów, błąd odczytu i limit', () => {
  const empty = byLabel({}, {});
  assert.equal(empty.Plan.text, 'Brak ustalonego planu.');
  assert.equal(empty['Zapisy FIT'].warn, false);
  const failed = byLabel({ capabilities: { reports: 0 } }, { planError: true, plan: null, fit: undefined, summaries: undefined, metadata: undefined });
  for (const label of ['Plan', 'Zapisy FIT', 'Analiza spokojnych biegów', 'Rodzaje sesji', 'Raporty treningów']) assert.equal(failed[label].warn, true, label);
  const activities = Array.from({ length: 300 }, (_, i) => ({ garmin_activity_id: i, started_at_utc: `2026-0${1 + i % 3}-05T10:00:00Z` }));
  const limited = byLabel({ activities }, {})['Aktywności Garmin'];
  assert.equal(limited.warn, true);
  assert.match(limited.text, /^300 wpisów, ostatnia z 2026-03-05\. Osiągnięto limit 300, dane sięgają 2026-01-05\.$/);
});

test('dzień bez pomiaru nie odświeża danych regeneracji, a zero jest pomiarem', () => {
  const daily = [{ calendar_date: '2026-01-03', sleep_seconds: null, resting_hr_bpm: null }, { calendar_date: '2026-01-02', sleep_seconds: 0 }];
  assert.match(byLabel({ daily }, {})['Sen, HRV i tętno'].text, /2 dni, ostatni pomiar z 2026-01-02/);
});

test('starsza historia mówi, co naprawdę pobrano', () => {
  assert.match(byLabel({}, {}, 'unsupported')['Starsza historia'].text, /nie jest jeszcze włączone/);
  const history = { from: '2025-01-01', to: '2026-01-01' };
  assert.match(byLabel({ history }, {}, 'ready')['Starsza historia'].text, /od 2025-01-01/);
  assert.equal(byLabel({ history }, {}, 'error')['Starsza historia'].warn, true);
});

test('bez danych panel jest pusty, a demo nie udaje synchronizacji', () => {
  assert.equal(view({ data: null, phase: 'signedOut' }), '');
  const demo = view({ phase: 'demo' });
  assert.match(demo, /przykładowe/);
  assert.doesNotMatch(demo, /button|Pobranie danych/);
});

test('poprzednie dane po nieudanym odświeżeniu są oznaczone, a treść z API jest zabezpieczona', () => {
  assert.match(view({ stale: true, phase: 'stale' }), /Ostatnie odświeżenie się nie powiodło/);
  assert.match(view({ phase: 'refreshing' }), /aria-disabled="true">Odświeżanie/);
  const html = view({ data: { ...base, activities: [{ started_at_utc: null }], history: { from: '<img>' } } });
  assert.doesNotMatch(html, /<img/);
});
