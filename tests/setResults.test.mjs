import test from 'node:test';
import assert from 'node:assert/strict';
import { compareExercise } from '../assets/v3-model.js';
import { resultSummary, setColumns } from '../assets/v3-sets.js';

const set = (set_number, extra = {}) => ({ set_number, ...extra });
const summary = sets => resultSummary({ sets }).map(({ label, value, foot }) => [label, value, foot]);
const rows = sets => {
  const columns = setColumns(sets);
  return [columns.map(column => column.label), ...sets.map(item => columns.map(column => column.value(item)))];
};

test('ćwiczenie z ciężarem zachowuje dotychczasową najcięższą serię', () => {
  assert.deepEqual(summary([
    set(1, { load_kg: 70, repetitions: 4, rpe: 6 }), set(2, { load_kg: 72.5, repetitions: 4, rpe: 6.5 }),
    set(3, { load_kg: 72.5, repetitions: 3, rpe: 8 }),
  ]), [['Ostatni ciężar maks.', '72,5 kg', 'Seria nr 2'], ['Powtórzenia', '4', ''], ['RPE serii', '6,5', '']]);
});

test('ćwiczenie na czas pokazuje czas zamiast pustego ciężaru', () => {
  assert.deepEqual(summary([1, 2, 3].map(n => set(n, { duration_seconds: 25, rpe: 7 }))),
    [['Czas serii', '25 s', '3 serie'], ['RPE serii', '7', '3 serie']]);
});

test('podciąganie bez ciężaru pokazuje powtórzenia, a różnych serii nie sprowadza do najlepszej', () => {
  assert.deepEqual(summary([set(1, { repetitions: 8, rpe: 7 }), set(2, { repetitions: 7 }), set(3, { repetitions: 6, rpe: 9 })]),
    [['Powtórzenia', '6 – 8', 'Kolejno: 8, 7, 6'], ['RPE serii', '7 – 9', 'Kolejno: 7, —, 9']]);
});

test('czas i powtórzenia zostają razem, z ciężarem i bez niego', () => {
  assert.deepEqual(summary([set(1, { repetitions: 5, duration_seconds: 30 })]).map(([label, value]) => [label, value]),
    [['Powtórzenia', '5'], ['Czas serii', '30 s'], ['RPE serii', '—']]);
  assert.deepEqual(summary([set(1, { load_kg: 20, repetitions: 5, duration_seconds: 30, rpe: 7 })]).map(([label, value]) => [label, value]),
    [['Ostatni ciężar maks.', '20 kg'], ['Powtórzenia', '5'], ['Czas serii', '30 s'], ['RPE serii', '7']]);
  assert.deepEqual(summary([set(1, { load_kg: 10, duration_seconds: 40 })]).map(([label]) => label), ['Ciężar', 'Czas serii', 'RPE serii']);
});

test('brak wartości nie jest zerem, a zapisane zero nim pozostaje', () => {
  assert.deepEqual(summary([set(1, { load_kg: null, repetitions: 5, rpe: '' })]), [['Powtórzenia', '5', '1 seria'], ['RPE serii', '—', 'Nie podano']]);
  assert.equal(summary([set(1, { load_kg: 0, repetitions: 5, rpe: 0 })])[0][1], '0 kg');
  assert.equal(summary([set(1, { load_kg: 0, repetitions: 5, rpe: 0 })])[2][1], '0');
  assert.deepEqual(summary([set(1), set(2)]), [['Zapisano', '2 serie', 'Bez podanych wyników'], ['RPE serii', '—', 'Nie podano']]);
  assert.deepEqual(summary([set(1, { repetitions: 5 }), set(2)])[0], ['Powtórzenia', '5', 'Podano w 1 z 2 serii']);
});

test('tabela serii ma stałą kolejność i nie gubi czasu, powtórzeń ani dokładnego ciężaru', () => {
  assert.deepEqual(rows([set(1, { load_kg: 72.25, repetitions: 4, rpe: 6.5 })]), [['Seria', 'Ciężar', 'Powt.', 'RPE serii'], ['1', '72,25 kg', '4', '6,5']]);
  assert.deepEqual(rows([set(1, { duration_seconds: 25 })]), [['Seria', 'Ciężar', 'Czas', 'RPE serii'], ['1', null, '25 s', null]]);
  assert.deepEqual(rows([set(1, { repetitions: 0 }), set(2, { duration_seconds: 25, load_kg: 0 })]),
    [['Seria', 'Ciężar', 'Powt.', 'Czas', 'RPE serii'], ['1', null, '0', null, null], ['2', '0 kg', null, '25 s', null]]);
});

test('serie na czas nadal nie tworzą porównania ciężaru', () => {
  const group = date => ({ row: { date }, sets: [set(1, { duration_seconds: 25, rpe: 7 })] });
  assert.equal(compareExercise([group('2026-12-20'), group('2026-12-10')]), null);
});

test('kilka równych najcięższych serii pokazuje zakres RPE i czasu, a nie pierwszą z nich', () => {
  assert.deepEqual(summary([6, 7, 8].map((rpe, i) => set(i + 1, { load_kg: 70, repetitions: 4, rpe, duration_seconds: 30 + i }))), [
    ['Ostatni ciężar maks.', '70 kg', 'Serie nr 1, 2, 3'], ['Powtórzenia', '4', ''],
    ['Czas serii', '30 s – 32 s', 'Kolejno: 30 s, 31 s, 32 s'], ['RPE serii', '6 – 8', 'Kolejno: 6, 7, 8'],
  ]);
});

test('sposób liczenia ciężaru stoi przy wartości, a sama wartość się nie zmienia', () => {
  const pair = set(1, { load_kg: 14, repetitions: 6, rpe: 7, reported_notes: '2 hantle po 14 kg' });
  const total = set(2, { load_kg: 14, repetitions: 6, rpe: 7, reported_notes: '14 kg łącznie' });
  assert.deepEqual(rows([pair, total, set(3, { reported_notes: '2 hantle po 14 kg' })]).map(row => row[1]), ['Ciężar', '14 kg na\u00a0hantel', '14 kg łącznie', null]);
  assert.deepEqual(summary([pair])[0], ['Ostatni ciężar maks.', '14 kg', 'na hantel · Seria nr 1']);
  // Różne sposoby w równych seriach nie dostają wspólnego podpisu.
  assert.deepEqual(summary([pair, total])[0], ['Ostatni ciężar maks.', '14 kg', 'Serie nr 1, 2']);
});
