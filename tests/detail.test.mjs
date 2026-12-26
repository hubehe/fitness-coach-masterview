import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { detailSections, fitPartFor, fitParts, halvesNote, partNames, recordedExercises } from '../assets/v3-detail.js';

const row = (group, extra = {}) => ({ group, kind: group, a: {}, sets: [], ...extra });
const set = (exercise_name, exercise_order, set_number, extra = {}) => ({ exercise_name, exercise_order, set_number, ...extra });

test('trening siłowy zaczyna się od serii, także gdy ich nie zapisano', () => {
  assert.deepEqual(detailSections(row('strength', { sets: [set('Back squat', 1, 1)], fit: true })), ['sets', 'record', 'fit', 'report']);
  assert.equal(detailSections(row('strength'))[0], 'sets');
});

test('bieg zaczyna się od wybranego okrążenia, a bez niego od całego zapisu', () => {
  assert.deepEqual(detailSections(row('endurance', { summary: { lap: { index: 1 } } })), ['lap', 'record', 'fit', 'report']);
  assert.deepEqual(detailSections(row('endurance', { summary: {} })), ['record', 'fit', 'report']);
});

test('szybkość zaczyna się od odcinków FIT tylko wtedy, gdy plik istnieje', () => {
  assert.deepEqual(detailSections(row('speed', { fit: true })), ['fit', 'record', 'report']);
  assert.deepEqual(detailSections(row('speed')), ['record', 'fit', 'report']);
});

test('mecz pokazuje podsumowanie i połowy na początku', () => {
  assert.deepEqual(detailSections(row('match', { a: { segments: [{}, {}] } })), ['record', 'halves', 'fit', 'report']);
  assert.deepEqual(detailSections(row('match', { a: null })), ['record', 'fit', 'report']);
});

test('serie zapisane w innym rodzaju sesji pozostają dostępne', () => {
  assert(detailSections(row('other', { sets: [set('Plank', 1, 1)] })).includes('sets'));
});

test('niepełny zapis meczu nie wygląda na kompletny', () => {
  assert.equal(halvesNote(row('match', { a: { segments: [{}, {}] } })), '');
  assert.match(halvesNote(row('match', { a: { segments: [{}] } })), /tylko 1 z 2 części/);
  assert.match(halvesNote(row('match')), /Nie wiadomo/);
  assert.equal(halvesNote(row('match', { kind: 'technical' })), '');
});

test('lista ćwiczeń zachowuje wszystkie serie i kolejność', () => {
  const sets = [set('Plank', 2, 1, { duration_seconds: 20 }), set('Back squat', 1, 2, { repetitions: 4 }), set('Back squat', 1, 1, { repetitions: 0 }), set('Bez danych', 3, 1)];
  const exercises = recordedExercises(sets);
  assert.deepEqual(exercises.map(item => [item.name, item.sets.map(x => x.set_number)]), [['Back squat', [1, 2]], ['Plank', [1]], ['Bez danych', [1]]]);
});

const matchRow = (segments, fit, extra = {}) => sessions({ activities: [{ garmin_activity_id: segments?.[0] ?? 1, session_id: 'm', started_at_utc: '2026-12-20T10:00:00Z', duration_s: 5400,
  segments: segments?.map((id, i) => ({ garmin_activity_id: id, started_at_utc: `2026-12-20T1${i}:00:00Z`, duration_s: 2700 })), ...extra }],
sessions: [{ id: 'm', session_date: '2026-12-20', session_type: 'match', status: 'completed' }] }, { fit: fit.map(garmin_activity_id => ({ garmin_activity_id })) })[0];

test('każda połowa ma własny zapis FIT, a wybór trafia na dostępny', () => {
  const both = matchRow([1, 2], [1, 2]);
  assert.deepEqual(fitParts(both).map(({ id, name, fit }) => [id, name, fit]), [['1', 'Połowa 1', true], ['2', 'Połowa 2', true]]);
  assert.equal(fitPartFor(both, '').id, '1');
  assert.equal(fitPartFor(both, '2').id, '2');
  assert.equal(fitPartFor(both, 'z innego meczu').id, '1');
});

test('FIT tylko jednej połowy: druga daje się wybrać i ma jawny brak', () => {
  const second = matchRow([1, 2], [2]);
  assert.equal(second.fit, true);
  assert.equal(fitPartFor(second, '').id, '2');
  assert.deepEqual([fitPartFor(second, '1').id, fitPartFor(second, '1').fit], ['1', false]);
  const none = matchRow([1, 2], [9]);
  assert.equal(none.fit, false);
  assert.ok(fitParts(none).every(({ fit }) => !fit));
});

test('więcej części i zapis bez podziału nie udają połów', () => {
  assert.deepEqual(partNames(matchRow([1, 2, 3], [])), ['Część 1', 'Część 2', 'Część 3']);
  assert.deepEqual(partNames(matchRow([1, 2], [], { segments_expected: 3 })), ['Dostępna część 1', 'Dostępna część 2']);
  assert.deepEqual(partNames(matchRow([1], [1])), ['Dostępna część']);
  const whole = matchRow(undefined, [1]);
  assert.deepEqual(fitParts(whole).map(({ id, name, fit }) => [id, name, fit]), [['1', '', true]]);
  assert.equal(fitPartFor(sessions({ sessions: [{ id: 'x', session_date: '2026-12-20', session_type: 'match' }] })[0], ''), null);
});
