import test from 'node:test';
import assert from 'node:assert/strict';
import { compareExercise, exerciseGroups, unconfirmedLoads } from '../assets/v3-model.js';
import { basisLabel, loadBasis } from '../assets/v3-load.js';

const set = (load_kg, reported_notes, more = {}) => ({ exercise_name: 'Bułgarski przysiad', set_number: 1, repetitions: 6, rpe: 7, load_kg, reported_notes, ...more });
const groups = (...sessions) => exerciseGroups(sessions.map((sets, i) => ({ key: String(i), date: `2026-12-0${i + 1}`, status: 'completed', sets: [sets].flat() }))).get('Bułgarski przysiad');

test('sposób liczenia jest odczytywany z notatki, bez przeliczania', () => {
  for (const [load, note, expected] of [
    [14, '2 hantle po 14 kg; 6 powt. na nogę', 'each:2:hant'], [14, 'seria rozgrzewkowa; 2 × 14 kg', 'each:2:hant'], [12.5, 'Dwa hantle po 12,5 kg', 'each:2:hant'], [20, '2 talerze po 20 kg', 'each:2:tale'],
    [28, '28 kg łącznie', 'total'], [28, 'łącznie 28 kg', 'total'], [14, '14 kg na rękę', 'side:ręk'], [14, '14 kg na jedną rękę', 'side:ręk'], [14, '14 kg na stronę', 'side:stron'],
    [10, 'masa własna + 10 kg', 'added'], [10, 'dodatkowo 10 kg', 'added'], [10, '+ 10 kg', 'added'],
    [70, null, null], [70, 'technika dobra', null], [40, '6 powt. na nogę', null], [40, 'seria rozgrzewkowa', null], [72.5, '+2,5 kg względem poprzedniego treningu', null],
    [28, '2 × 14 kg', 'unclear'], [14, '2 × 14 kg, 14 kg łącznie', 'unclear'], [14, 'hantle', 'unclear'], [14, 'hantle po 14 kg', 'unclear'],
    [5, '5 kg, ciężar w planie: guma zielona', 'unclear'], [15, 'pomoc 15 kg', 'unclear'], [14, 'na jedną rękę', 'unclear'], [85, 'masa własna z obciążeniem', 'unclear'],
  ]) assert.equal(loadBasis(set(load, note)), expected, `${load}: ${note}`);
});

test('podpis ciężaru powstaje tylko z jednoznacznej notatki', () => {
  for (const [load, note, expected] of [
    [14, '2 hantle po 14 kg; 6 powt. na nogę', 'na hantel'], [16, '2 kettle po 16 kg', 'na kettlebell'], [14, '2 × 14 kg', 'na sztukę'], [20, '2 talerze po 20 kg', 'na sztukę'],
    [14, '14 kg na jedną rękę', 'na rękę'], [14, '14 kg na stronę', 'na stronę'], [14, '14 kg na nogę', 'na nogę'], [14, '14 kg na hantel', 'na hantel'],
    [28, '28 kg łącznie', 'łącznie'], [10, 'masa własna + 10 kg', 'dodatkowo'], [0, '+ 0 kg', 'dodatkowo'],
    [70, null, ''], [40, '6 powt. na nogę', ''], [28, '2 × 14 kg', ''], [null, '2 hantle po 14 kg', ''], [null, '28 kg łącznie', ''], [null, '+ 0 kg', ''],
  ]) assert.equal(basisLabel(set(load, note)), expected, `${load}: ${note}`);
});

test('28 kg łącznie i dwa hantle po 14 kg: bez werdyktu, z zapisanymi wartościami', () => {
  const before = set(28, '28 kg łącznie'), now = set(14, '2 hantle po 14 kg'), result = groups(before, now);
  assert.equal(compareExercise(result), null);
  assert.deepEqual(unconfirmedLoads(result), { current: now, previous: before, date: '2026-12-01', latest: '2026-12-02' });
  assert.equal(compareExercise(groups(now, before)), null);
});

test('zapis bez sposobu liczenia nie jest porównywany z zapisem, który go podaje', () => {
  for (const other of [set(14, '2 hantle po 14 kg'), set(28, '28 kg łącznie'), set(14, 'hantle')]) {
    assert.equal(compareExercise(groups(set(28, null), other)), null);
    assert.ok(unconfirmedLoads(groups(set(28, null), other)));
  }
  assert.equal(compareExercise(groups(set(12, 'hantle'), set(14, 'hantle'))), null);
});

test('ten sam sposób liczenia zachowuje dotychczasowe kryteria powtórzeń i RPE', () => {
  const pair = (load, more) => set(load, `2 hantle po ${load} kg`, more);
  assert.equal(compareExercise(groups(pair(12), pair(14))).delta, 2);
  assert.equal(compareExercise(groups(set(60, null), set(70, 'technika dobra'))).delta, 10);
  for (const more of [{ repetitions: 5 }, { rpe: 8 }, { rpe: null }, { set_number: 2 }]) {
    assert.equal(compareExercise(groups(pair(12, more), pair(14))), null);
    assert.equal(unconfirmedLoads(groups(set(24, '24 kg łącznie', more), pair(14))), null);
  }
});

test('porównanie sięga do najbliższej sesji z tym samym sposobem liczenia', () => {
  const result = groups(set(12, '2 hantle po 12 kg'), set(28, '28 kg łącznie'), set(14, '2 hantle po 14 kg'));
  assert.deepEqual([compareExercise(result).delta, compareExercise(result).date, unconfirmedLoads(result)], [2, '2026-12-01', null]);
});
