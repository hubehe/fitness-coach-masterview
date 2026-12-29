import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { briefSource, environmentOf, mainPart, partReasons, provenance, trendCoverage } from '../assets/v3-main-part.js';
import { coverageText, historyTable, trendPoints } from '../assets/v3-run-view.js';

const lap = { index: 1, seconds: 1800, distance: 5500, hr: 141, cadence: 168 };
const activity = (id, day, extra = {}) => ({ garmin_activity_id: id, activity_name: 'Bieg', activity_type: 'running', started_at_utc: `2026-12-${day}T06:00:00Z`, duration_s: 2640, distance_m: 7400, average_hr_bpm: 132, ...extra });
const summary = (id, extra = {}) => ({ id, quality: 'reported_segment', lapCount: 3, lap, ...extra });
function build(activities, summaries = [], { sessions: reports = [], kinds = {}, ...meta } = {}) {
  const keys = [...activities.map(a => `g:${a.garmin_activity_id}`), ...reports.map(s => `s:${s.id}`)];
  const all = { metadata: [], fit: activities.map(({ garmin_activity_id }) => ({ garmin_activity_id })), summaries, classifications: Object.fromEntries(keys.map(key => [key, kinds[key] ?? 'easy'])), ...meta };
  return { rows: sessions({ activities, sessions: reports, sets: [], runs: [] }, all), meta: all };
}
const one = (a, s, more) => { const { rows, meta } = build([activity(1, 20, a)], s === null ? [] : [summary(1, s)], more); return mainPart(rows[0], meta); };

test('potwierdzone okrążenie daje wartości części głównej, a nie całego zapisu', () => {
  const part = one({}, {});
  assert.deepEqual([part.status, part.name, part.values.seconds.value, part.values.distance.value, part.values.hr.value], ['confirmed', 'Okrążenie 2', 1800, 5500, 141]);
  assert.equal(Math.round(part.values.pace.value), 327);
  assert.deepEqual([part.values.pace.origin, part.values.distance.origin, part.values.hr.origin], ['computed', 'measured', 'measured']);
  assert.equal(briefSource(part), 'Garmin');
  assert.equal(provenance(part), 'Tempo: wyliczone (czas i dystans Garmin) · HR: zmierzone (Garmin)');
});

test('kandydat i zapis z jednym okrążeniem pozostają poza trendem', () => {
  assert.deepEqual([one({}, { quality: 'candidate' }).status, one({}, { quality: 'candidate' }).reason], ['candidate', 'unconfirmed']);
  // Raport zgodny z jedynym okrążeniem to zgodność z całym zapisem, a nie dowód zakresu części głównej.
  assert.deepEqual([one({}, { lapCount: 1 }).status, one({}, { lapCount: 1 }).reason], ['candidate', 'singleLap']);
});

test('dystans zegarka na bieżni jest szacunkiem', () => {
  const part = one({ activity_type: 'treadmill_running' }, {});
  assert.deepEqual([part.environment, part.values.distance.origin, part.values.pace.origin, part.values.hr.origin], ['treadmill', 'estimated', 'estimated', 'measured']);
});

test('środowisko wynika tylko z typu aktywności', () => {
  const of = type => environmentOf({ a: type && { activity_type: type } });
  for (const type of ['running', 'track_running', 'trail_running']) assert.equal(of(type), 'outdoor');
  for (const type of [null, 'indoor_running', 'virtual_run', undefined]) assert.equal(of(type), 'unknown');
});

test('brak pomiaru to brak, a nie zero', () => {
  const part = one({}, { lap: { ...lap, hr: null, distance: 0 } });
  assert.deepEqual([part.status, part.values.hr.value, part.values.pace.value, part.values.distance.value], ['confirmed', null, null, 0]);
  assert.match(provenance(part), /Tempo: brak pomiaru · HR: brak pomiaru/);
});

test('przyczyna pominięcia wynika z danych', () => {
  assert.equal(one({}, null).reason, 'noSummary');
  assert.equal(one({}, null, { kinds: { 'g:1': 'tempo' } }).reason, 'noScope');
  assert.equal(one({}, null, { fit: [] }).reason, 'noFile');
  assert.equal(one({}, null, { fit: null }).reason, 'fitError');
  assert.equal(one({}, { lap: null }).reason, 'noLap');
  const { rows, meta } = build([], [], { sessions: [{ id: 'm', session_date: '2026-12-20', session_type: 'running', status: 'completed' }] });
  assert.equal(mainPart(rows[0], meta).reason, 'manual');
  for (const reason of ['manual', 'noFile', 'noSummary', 'noLap', 'fitError', 'summaryError', 'unconfirmed', 'singleLap', 'noScope']) assert.equal(partReasons[reason].length, 2);
});

const mixed = build([activity(1, 20), activity(2, 18), activity(3, 16, { activity_type: 'treadmill_running' }), activity(4, 14)],
  [summary(1), summary(2, { quality: 'candidate' }), summary(3, { lap: { ...lap, hr: null } })]);

test('każda sesja jest liczona raz i żadna nie znika z historii', () => {
  assert.deepEqual(trendCoverage(mixed.rows, mixed.meta), { total: 4, included: 2, excluded: [['unconfirmed', 1], ['noSummary', 1]] });
  const table = historyTable(mixed.rows, mixed.meta, { link: r => r.key });
  for (const key of ['g:1', 'g:2', 'g:3', 'g:4']) assert(table.includes(key));
  assert.match(table, /Poza trendem: część główna bez potwierdzenia/);
  assert.match(coverageText(mixed.rows, mixed.meta), /2 z 4[\s\S]*część główna bez potwierdzenia \(1\), brak podsumowania FIT \(1\)/);
  assert.equal(coverageText([], mixed.meta), '');
});

test('trend ma tylko potwierdzone części główne z pochodzeniem punktu', () => {
  const points = trendPoints(mixed.rows, mixed.meta, { metric: 'hr', href: r => `#${r.key}` });
  assert.deepEqual(points.map(p => [p.key, p.y, p.href]), [['g:1', 141, '#g:1'], ['g:3', null, '#g:3']]);
  assert.match(points[1].source, /^Okrążenie 2 · Tempo: szacunek zegarka · HR: brak pomiaru$/);
});
