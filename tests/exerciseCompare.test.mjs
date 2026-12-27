import test from 'node:test';
import assert from 'node:assert/strict';
import { comparedPair, comparisonView, performances, setLine } from '../assets/v3-exercise-compare.js';

const group = (key, date, sets, extra = {}) => ({ row: { key, date, name: 'Siła', s: { id: key }, ...extra }, sets: sets.map((set, i) => ({ exercise_name: 'Back squat', exercise_order: 1, set_number: i + 1, ...set })) });
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const three = [group('c', '2026-12-20', [{ load_kg: 75, repetitions: 6, rpe: 8 }]), group('b', '2026-12-13', [{ load_kg: 80, repetitions: 3, rpe: 8 }]), group('a', '2026-12-06', [{ load_kg: 70, repetitions: 5 }])];

test('domyślnie dwa ostatnie wykonania, a wybór zawsze wskazuje dwa różne', () => {
  const list = performances(three), keys = choice => { const { first, second } = comparedPair(list, choice); return [first.key, second.key]; };
  assert.deepEqual(keys(null), ['b', 'c']);
  assert.deepEqual(keys({ first: 'a', second: 'c' }), ['a', 'c']);
  assert.deepEqual(keys({ first: 'c', second: 'a' }), ['c', 'a']);
  // Wykonania spoza okresu zastępuje inne, dostępne.
  assert.deepEqual(keys({ first: 'stara', second: 'b' }), ['a', 'b']);
  assert.deepEqual(keys({ first: 'c', second: 'stara' }), ['c', 'b']);
  assert.deepEqual(keys({ first: 'c', second: 'c' }), ['b', 'c']);
  assert.deepEqual(keys({ first: 'stara', second: 'a' }), ['c', 'a']);
  assert.equal(comparedPair(list.slice(0, 1), null), null);
});

test('jeden raport z kilkoma aktywnościami to jedno wykonanie, a dwa treningi jednego dnia zostają osobno', () => {
  const sets = [{ repetitions: 5 }];
  const shared = [group('g:1', '2026-12-20', sets, { s: { id: 'x' } }), group('g:2', '2026-12-20', sets, { s: { id: 'x' } })];
  assert.equal(performances(shared).length, 1);
  const sameDay = performances([group('p', '2026-12-20', sets), group('r', '2026-12-20', sets)]);
  assert.deepEqual(sameDay.map(({ label }) => label), ['20.12.2026 · 1 seria · Siła', '20.12.2026 · zapis 2 · 1 seria · Siła']);
});

test('seria zachowuje zapisane jednostki, zero i brak', () => {
  const line = (set, options) => { const { result, effort, missing } = setLine(set, options); return [result, effort, missing]; };
  assert.deepEqual(line({ load_kg: 72.5, repetitions: 4, rpe: 6.5 }), ['72,5 kg × 4 powt.', 'RPE 6,5', '']);
  assert.deepEqual(line({ load_kg: 0, repetitions: 0, rpe: 0 }), ['0 kg × 0 powt.', 'RPE 0', '']);
  assert.deepEqual(line({ duration_seconds: 25 }), ['25 s', 'RPE nie podano', '']);
  assert.deepEqual(line({ load_kg: 24, distance_m: 40, rir: 2 }), ['24 kg × 40 m', 'RPE nie podano · RIR 2', '']);
  assert.deepEqual(line({ repetitions: 5, duration_seconds: 30 }, { weighted: true }), ['5 powt. · 30 s', 'RPE nie podano', 'ciężaru nie podano']);
  assert.deepEqual(line({ load_kg: 50 }), ['50 kg', 'RPE nie podano', 'powtórzeń ani czasu nie podano']);
  assert.deepEqual(line({}), ['', 'RPE nie podano', 'bez podanego wyniku']);
});

test('zestawienie pokazuje wszystkie serie, nazwy i notatki bez werdyktu', () => {
  const sets = [{ load_kg: 60, repetitions: 5, reported_notes: '<b>pas</b>' }, { load_kg: 65, repetitions: 5, exercise_name: 'Przysiad tylny', exercise_order: 3, set_number: 1 }];
  const html = comparisonView([three[0], group('z', '2026-12-13', sets)], null, { open: true, link: row => `[${row.key}]` }), shown = text(html);
  assert.match(shown, /13\.12\.2026 Siła Back squat Seria 1 60 kg × 5 powt\. RPE nie podano .*pas.* Przysiad tylny Seria 1 65 kg × 5 powt\..*\[z\] 20\.12\.2026/);
  assert.match(shown, /Nazwy ćwiczenia w raportach się różnią/);
  assert.match(html, /&lt;b&gt;pas/);
  assert.doesNotMatch(shown, /lepsz[ay] sesj|wzrost|spadek|%/i);
  assert.doesNotMatch(text(comparisonView(three, null, { open: true })), /się różnią/);
});

test('zamknięte porównanie to sam przycisk, a jedno wykonanie wyjaśnia brak', () => {
  assert.match(comparisonView(three, null), /aria-expanded="false".*Porównaj wykonania/);
  assert.match(comparisonView(three.slice(0, 1), null, { open: true }), /potrzeba dwóch wykonań/);
});
