import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions as buildRows } from '../assets/v3-model.js';
import { fragmentScope, lapName, lapRole, lapScope, recordedScopes, sampleShare } from '../assets/v3-running.js';

const activity = extra => ({ garmin_activity_id: 1, activity_type: 'running', started_at_utc: '2026-12-24T17:00:00Z', ...extra });
const session = { id: 'm', garmin_activity_id: 1, session_date: '2026-12-24', session_type: 'running', status: 'completed' };
const row = (a, run) => buildRows({ activities: a ? [a] : [], sessions: [{ ...session, garmin_activity_id: a ? 1 : null }], runs: run ? [{ session_id: 'm', ...run }] : [] })[0];

test('cały zapis zachowuje wartości Garmina', () => {
  assert.deepEqual(recordedScopes(row(activity({ duration_s: 2520, distance_m: 7000 }), { duration_seconds: 1800, distance_m: 5500 })),
    [{ label: 'Cały zapis', duration: 2520, distance: 7000 }]);
});

test('wartość uzupełniona z raportu nie udaje całego zapisu ani nie tworzy z nim pary', () => {
  assert.deepEqual(recordedScopes(row(activity({ duration_s: 2520 }), { duration_seconds: 1800, distance_m: 5500 })), [
    { label: 'Cały zapis', duration: 2520, distance: null },
    { label: 'Z raportu', duration: null, distance: 5500 },
  ]);
});

test('raport bez aktywności Garmin jest podpisany jako raport', () => {
  assert.deepEqual(recordedScopes(row(null, { duration_seconds: 1800, distance_m: 5500 })), [{ label: 'Z raportu', duration: 1800, distance: 5500 }]);
  assert.deepEqual(recordedScopes(row(null)), [{ label: 'Z raportu', duration: null, distance: null }]);
});

test('brak dystansu pozostaje brakiem, a zero pozostaje zerem', () => {
  assert.deepEqual(recordedScopes(row(activity({ duration_s: 2520 }))), [{ label: 'Cały zapis', duration: 2520, distance: null }]);
  assert.deepEqual(recordedScopes(row(activity({ duration_s: 2520, distance_m: 0 }), { distance_m: 5500 })), [{ label: 'Cały zapis', duration: 2520, distance: 0 }]);
});

test('okrążenie ma numer i nie jest częścią główną bez potwierdzenia', () => {
  assert.equal(lapScope({ quality: 'reported_segment', lap: { index: 1 } }), 'Okrążenie 2 · część główna');
  assert.equal(lapScope({ quality: 'longest_candidate', lap: { index: 0 } }), 'Okrążenie 1 · kandydat na część główną');
  assert.equal(lapRole({}), 'kandydat na część główną');
  assert.deepEqual([null, undefined, -1, 1.5, 'x'].map(lapName), Array(5).fill('Wybrane okrążenie'));
});

test('900 z 1200 próbek to 75% próbek', () => {
  assert.deepEqual(sampleShare(900, 1200), { percent: 75, count: '900 z 1200 próbek' });
  assert.deepEqual(sampleShare(0, 1200), { percent: 0, count: '0 z 1200 próbek' });
  assert.equal(sampleShare(1, 1).count, '1 z 1 próbki');
});

test('bez zakwalifikowanych próbek lub pomiaru nie ma wyniku', () => {
  for (const [inside, valid] of [[0, 0], [null, 1200], [undefined, undefined], [5, null]]) assert.equal(sampleShare(inside, valid), null);
});

test('podpis fragmentu odpowiada bieżącemu okrążeniu i suwakom', () => {
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  assert.equal(fragmentScope(1, 0, 1800, 1800, clock), 'całe okrążenie 2');
  assert.equal(fragmentScope(1, 300, 1200, 1800, clock), 'wybrany fragment 5:00–20:00, okrążenie 2');
  assert.equal(fragmentScope(0, 0, 599, 600, clock), 'wybrany fragment 0:00–9:59, okrążenie 1');
});
