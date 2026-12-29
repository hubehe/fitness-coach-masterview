import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { detailSections, fitPartFor, fitParts, halvesNote, neighbourLap, partNames, readFragment, recordedExercises } from '../assets/v3-detail.js';

const row = (group, extra = {}) => ({ group, kind: group, a: {}, sets: [], ...extra });
const set = (exercise_name, exercise_order, set_number, extra = {}) => ({ exercise_name, exercise_order, set_number, ...extra });

test('trening siłowy zaczyna się od serii, także gdy ich nie zapisano', () => {
  assert.deepEqual(detailSections(row('strength', { sets: [set('Back squat', 1, 1)], fit: true })), ['sets', 'record', 'fit', 'report']);
  assert.equal(detailSections(row('strength'))[0], 'sets');
});

test('bieg zaczyna się od wybranego okrążenia, a bez niego od całego zapisu', () => {
  assert.deepEqual(detailSections(row('endurance', { summary: { lap: { index: 1 } } })), ['main', 'record', 'fit', 'report']);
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

const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const fragment = (from, to, length = 1200) => readFragment(from, to, length, clock);

test('wpisany fragment daje dokładne sekundy okrążenia', () => {
  const { from, to, valid } = fragment('05:00', '10:00');
  assert.deepEqual([from, to, valid], [300, 600, true]);
  assert.deepEqual([fragment(' 0:00 ', '20:00').from, fragment('0:00', '20:00').to], [0, 1200]);
  // Klawiatura liczbowa telefonu nie ma dwukropka.
  assert.deepEqual([fragment('5,07', '12.30').from, fragment('5,07', '12.30').to], [307, 750]);
  assert.equal(fragment('100:00', '101:30', 7000).to, 6090);
});

test('nieprawidłowy fragment jest odrzucony z powodem przy właściwym polu', () => {
  const errors = (...args) => { const read = fragment(...args); assert.equal(read.valid, false); return read.errors; };
  assert.deepEqual(errors('10:00', '5:00'), { from: '', to: 'Koniec musi być późniejszy niż początek.' });
  assert.deepEqual(errors('5:00', '5:00'), { from: '', to: 'Koniec musi być późniejszy niż początek.' });
  assert.deepEqual(errors('', ' '), { from: 'Podaj początek.', to: 'Podaj koniec.' });
  assert.deepEqual(errors('0:00', '20:01'), { from: '', to: 'Okrążenie trwa 20:00.' });
  assert.equal(errors('25:00', '26:00').from, 'Okrążenie trwa 20:00.');
  for (const text of ['5', '5,5', '5:60', '-1:00', '1:2:3', 'abc', '5:0x']) assert.equal(errors(text, '10:00').from, 'Wpisz minuty i sekundy, np. 5:00.');
});

test('sąsiednie okrążenie istnieje tylko w zapisie', () => {
  const laps = [{}, { invalid: true }, {}];
  assert.deepEqual([neighbourLap(laps, 0, 1), neighbourLap(laps, 1, 1), neighbourLap(laps, 2, -1)], [1, 2, 1]);
  assert.deepEqual([neighbourLap(laps, 0, -1), neighbourLap(laps, 2, 1), neighbourLap([{}], 0, 1)], [null, null, null]);
});
