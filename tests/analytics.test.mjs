import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions, types } from '../assets/v3-model.js';
import { groups } from '../assets/v3-journal.js';
import { volume } from '../assets/v3-analytics.js';

const report = (id, kind, extra = {}) => ({ id, session_date: '2026-12-20', status: 'completed', ...(kind && { kind }), ...extra });
const rows = (reports, activities = [], classifications = {}) => sessions(
  { sessions: reports, activities, sets: [], runs: [] }, { metadata: reports, classifications });
const counts = result => Object.fromEntries(result.categories.filter(item => item.count).map(item => [item.group, item.count]));

test('każdy rodzaj sesji trafia do jednej kategorii, a suma zgadza się z liczbą sesji', () => {
  const result = volume(rows(Object.keys(types).map(kind => report(kind, kind))));
  assert.equal(result.total.count, Object.keys(types).length);
  assert.equal(result.categories.reduce((all, item) => all + item.count, 0), result.total.count);
});

test('mobilność ma własny wiersz, a bieg regeneracyjny pozostaje biegiem', () => {
  assert.deepEqual(counts(volume(rows([report('m', 'mobility'), report('r', 'recovery')]))), { endurance: 1, recovery: 1 });
});

test('brak klasyfikacji nie staje się mobilnością', () => {
  const result = volume(rows([report('u'), report('o', 'other')]));
  assert.deepEqual(counts(result), { other: 2 });
  assert.equal(result.categories.find(item => item.group === 'other').unknown, 1);
});

test('aktywność Garmin z raportem liczy się raz, a brak obciążenia nie jest zerem', () => {
  const activity = (id, extra) => ({ garmin_activity_id: id, started_at_utc: '2026-12-20T10:00:00Z', duration_s: 1200, ...extra });
  const result = volume(rows([report('m', 'mobility', { garmin_activity_id: 1 })], [activity(1)]));
  const mobility = result.categories.find(item => item.group === 'recovery');
  assert.deepEqual([mobility.count, mobility.duration, mobility.timed, mobility.load, mobility.loaded], [1, 1200, 1, null, 0]);
  assert.equal(volume(rows([report('m', 'mobility', { garmin_activity_id: 1 })], [activity(1, { training_load: 0 })])).total.load, 0);
});

test('kategorie mają te same nazwy co filtr Dziennika', () => {
  assert.deepEqual(volume([]).categories.map(item => item.label), groups.slice(1).map(([, label]) => label));
});
