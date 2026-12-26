import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseGroups } from '../assets/v3-model.js';
import { returnLabel } from '../assets/v3-navigation.js';
import {
  availableRanges, exerciseSelection, exerciseStatus, favoriteButton, pickerBody, pickerToggle, sortExercises, strengthRanges, wholeHistory, widerRange,
} from '../assets/v3-exercises.js';

const today = '2026-12-26';
const names = ['Back squat', 'Copenhagen plank', 'Plank', 'Romanian deadlift', ...Array.from({ length: 40 }, (_, i) => `Ćwiczenie ${i + 1}`)];
const body = (search, { chosen = 'Plank', open = false, favorites = [], editable = true, expanded = false } = {}) =>
  pickerBody(exerciseSelection(names, chosen, search), { open, favorites, editable, expanded });
const count = (html, text) => html.split(text).length - 1;

test('„roman” nie zostawia wyniku Plank i nie zmienia zatwierdzonego wyboru', () => {
  for (const search of ['roman', 'ROMAN', '  Roman ']) {
    const selection = exerciseSelection(names, 'Plank', search);
    assert.equal(selection.only, 'Romanian deadlift');
    assert.equal(selection.shown, 'Romanian deadlift');
    assert.equal(selection.selected, 'Plank');
  }
  assert.equal(exerciseSelection(names, 'Plank', '').shown, 'Plank');
});

test('kilka dopasowań wymaga wyboru, a wynik zostaje tylko dla pasującego ćwiczenia', () => {
  const other = exerciseSelection(names, 'Back squat', 'plank');
  assert.deepEqual([other.matches, other.only, other.shown], [['Copenhagen plank', 'Plank'], null, '']);
  assert.equal(exerciseSelection(names, 'Plank', 'plank').shown, 'Plank');
  assert.equal(exerciseStatus(other), 'Znaleziono 2 ćwiczenia. Wybierz jedno, aby zobaczyć jego wynik.');
});

test('polskie litery nie zależą od wielkości', () => {
  assert.equal(exerciseSelection(['Wznosy ŁYDEK', 'Plank'], 'Plank', 'łydek').only, 'Wznosy ŁYDEK');
});

test('brak dopasowań ukrywa wynik i pozwala wyczyścić wyszukiwanie', () => {
  const selection = exerciseSelection(names, 'Plank', 'xyz');
  assert.equal(selection.shown, '');
  assert.equal(exerciseStatus(selection), 'Nie znaleziono ćwiczeń');
  assert.match(body('xyz'), /data-action="exercise-clear">Wyczyść wyszukiwanie</);
});

test('same spacje nie są wyszukiwaniem', () => {
  const selection = exerciseSelection(names, 'Plank', '   ');
  assert.deepEqual([selection.phrase, selection.shown, exerciseStatus(selection)], ['', 'Plank', '']);
});

test('katalog 44 ćwiczeń jest widoczny wyłącznie na żądanie', () => {
  assert.equal(count(body('', { favorites: ['Plank'] }), 'data-action="exercise"'), 1);
  assert.equal(count(body('', { open: true }), 'data-action="exercise"'), names.length);
  assert.deepEqual(pickerToggle(exerciseSelection(names, 'Plank', ''), false, 44), { action: 'exercise-browse', label: 'Wszystkie (44)', picking: false });
  assert.equal(pickerToggle(exerciseSelection(names, 'Plank', 'x'), false, 44).action, 'exercise-cancel');
});

test('ulubione są ograniczone, a pozostałe dostępne na żądanie', () => {
  const favorites = names.slice(0, 12);
  assert.equal(count(body('', { favorites }), 'data-source="favorite"'), 3);
  assert.match(body('', { favorites }), /Więcej \(9\)/);
  assert.equal(count(body('', { favorites, expanded: true }), 'data-source="favorite"'), 12);
  assert.doesNotMatch(body('', { favorites: favorites.slice(0, 4) }), /favorites-more/);
});

test('brak ulubionych różni się od niedostępnych preferencji', () => {
  assert.match(body(''), /Brak ulubionych/);
  const unavailable = { favorites: undefined, editable: false };
  assert.match(pickerBody(exerciseSelection(names, 'Plank', ''), { open: false, ...unavailable }), /chwilowo niedostępne/);
  assert.doesNotMatch(pickerBody(exerciseSelection(names, 'Plank', ''), { open: true, ...unavailable }), /data-action="favorite"/);
});

test('przypięcie zmienia kolejność, ale nie wybrane ćwiczenie', () => {
  for (const favorites of [[], ['Romanian deadlift'], ['Plank']]) {
    const sorted = sortExercises(names, favorites);
    assert.equal(sorted[0], favorites[0] ?? 'Back squat');
    assert.equal(exerciseSelection(sorted, 'Plank', '').shown, 'Plank');
  }
});

test('nazwy z raportów są bezpieczne w HTML', () => {
  const name = '<img src=x> "A"';
  const html = pickerBody(exerciseSelection([name], name, ''), { open: true, favorites: [name], editable: true, expanded: false });
  assert.doesNotMatch(html + favoriteButton(name, [name]), /<img|"A"/);
});

const groups = dates => exerciseGroups(dates.map((date, i) => ({
  key: `s:${i}`, date, status: 'completed', sets: [{ exercise_name: 'Plank', set_number: 1 }],
})));

test('brak w okresie wskazuje najkrótszy zakres z ostatnim wykonaniem', () => {
  assert.deepEqual(widerRange('2026-12-01', strengthRanges, today), [28, '28 dni']);
  assert.deepEqual(widerRange('2026-10-20', strengthRanges, today), [90, '3 mies.']);
  assert.deepEqual(widerRange('2026-03-01', strengthRanges, today), [365, 'Rok']);
  assert.equal(widerRange('2025-01-01', strengthRanges, today), null);
});

test('zakres „Wszystkie pobrane” jest dostępny tylko dla serii starszych niż rok', () => {
  assert.equal(availableRanges(groups(['2026-12-01']), 180, today), strengthRanges);
  const ranges = availableRanges(groups(['2025-01-01']), 180, today);
  assert.deepEqual(widerRange('2025-01-01', ranges, today), [wholeHistory, 'Wszystkie pobrane']);
  assert.equal(availableRanges(groups([]), wholeHistory, today).length, 5);
});

test('brak ćwiczeń nie tworzy wyboru', () => {
  assert.deepEqual(exerciseSelection([], 'Plank', ''), { phrase: '', selected: '', matches: [], only: null, shown: '' });
});

test('powrót nazywa ćwiczenie pokazane na ekranie, także przed zatwierdzeniem', () => {
  const view = { page: 'strength', settings: { exercise: 'Plank', shown: 'Romanian deadlift' } };
  assert.equal(returnLabel({ view, anchor: { region: 'Romanian deadlift' } }), 'Wróć do historii ćwiczenia: Romanian deadlift');
  assert.equal(returnLabel({ view, anchor: { region: 'Sesje siłowe' } }), 'Wróć do siły i mocy');
});
