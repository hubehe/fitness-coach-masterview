import test from 'node:test';
import assert from 'node:assert/strict';
import { detailSections, halvesNote, recordedExercises } from '../assets/v3-detail.js';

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
  assert.match(halvesNote(row('match', { a: { segments: [{}] } })), /tylko jednej części/);
  assert.match(halvesNote(row('match')), /Nie wiadomo/);
  assert.equal(halvesNote(row('match', { kind: 'technical' })), '');
});

test('lista ćwiczeń zachowuje wszystkie serie i kolejność', () => {
  const sets = [set('Plank', 2, 1, { duration_seconds: 20 }), set('Back squat', 1, 2, { repetitions: 4 }), set('Back squat', 1, 1, { repetitions: 0 }), set('Bez danych', 3, 1)];
  const exercises = recordedExercises(sets);
  assert.deepEqual(exercises.map(item => [item.name, item.sets.map(x => x.set_number)]), [['Back squat', [1, 2]], ['Plank', [1]], ['Bez danych', [1]]]);
  assert.deepEqual(exercises.map(item => [item.repeated, item.timed]), [[true, false], [false, true], [true, false]]);
});
