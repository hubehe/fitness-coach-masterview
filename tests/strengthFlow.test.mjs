import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePrescription } from '../assets/v3-prescription.js';
import { updateStrength, rowResult, strengthCheck, strengthItems } from '../assets/v3-strength.js';

const examples = readFileSync(new URL('../docs/training-plan-format.md', import.meta.url), 'utf8')
  .split('### Kontrola przed zapisem')[1].split('```text').slice(1).map(block => block.split('```')[0].trim());
const entry = { plan: { kind: 'lower' }, status: 'pending' };
const itemsOf = text => strengthItems(entry, parsePrescription(text));
test('Przykład z instrukcji dla planisty ma 4 serie robocze i rozgrzewkę bez wspólnego RPE', () => {
  const exercises = itemsOf(examples[0]).filter(item => item.sets);
  assert.deepEqual(exercises.map(item => item.title), ['Back squat', 'Romanian deadlift']);
  const sets = exercises.flatMap(item => item.sets);
  assert.equal(sets.filter(set => set.type !== 'warmup').length, 4);
  assert.deepEqual(sets.filter(set => set.type === 'warmup').map(set => set.rpe), [null]);
});

test('Kontrola oddziela opisy od serii, zachowuje sąsiednie ćwiczenia i pomija biegi', () => {
  const parsed = parsePrescription(examples[0] + '\n' + '[CZĘŚĆ GŁÓWNA]\nOpis\n'.repeat(4) +
    '[ĆWICZENIE]\nA\nSeria 2: 5\n[ĆWICZENIE]\nB\nSerie: 2 × 4\nRPE: 5\nRPE: 6\n[ĆWICZENIE]\nC\nSerie: dwa');
  const check = strengthCheck(entry, parsed);
  assert.deepEqual([check.exercises, check.working, check.warnings.length], [2, 4, 7]);
  assert.match(check.warnings.find(issue => issue.title === 'A').reason, /Numeracja/);
  assert.match(check.warnings.find(issue => issue.title === 'B').reason, /Powtórzony parametr/);
  assert.match(check.warnings.find(issue => issue.title === 'C').reason, /nieobsługiwany zapis/);
  assert.equal(strengthCheck({ ...entry, plan: { kind: 'easy' } }, parsed), null);
});

const items = itemsOf(examples[0]);
const draft = { item: 1, set: 1, sets: {}, note: '', previous: [] };
const row = (state, op, index, field, value) => updateStrength(state, items, 'row', { op, index, field, value });
test('RPE w edytowanym wierszu zachowuje plan, błędy są lokalne, ponowienie jest neutralne', () => {
  const first = row(row(draft, 'input', 1, 'rpe', '6.5'), 'confirm', 1);
  assert.deepEqual(first.sets['1:1'].actual, { load: 60, work: 4, rpe: 6.5 });
  assert.deepEqual(row(first, 'confirm', 1), first);
  const invalid = row(row(first, 'input', 2, 'work', '3,5'), 'input', 2, 'rpe', '11');
  assert.equal(rowResult(items[1].sets[2], invalid.sets['1:2']).valid, false);
  assert.equal(row(invalid, 'confirm', 2).sets['1:1'].actual.load, 60);
});

test('Kopiowanie dzisiejszego wykonania pomija RPE, zakres nie podpowiada końców, wpis zostaje', () => {
  const first = row(row(draft, 'input', 1, 'rpe', '7'), 'confirm', 1);
  assert.deepEqual(row(first, 'copy', 2).sets['1:2'], { input: { load: '60', work: '4' } });
  const own = row(first, 'input', 2, 'load', '65');
  assert.equal(row(own, 'copy', 2).sets['1:2'].input.load, '65');
  assert.equal(rowResult(items[2].sets[0], {}).valid, false);
});

import { saveOverview } from '../assets/v3-strength-save.js';
test('Dodatkowa seria wraca po cofnięciu, edycja blokuje zapis starego wyniku', () => {
  const original = row(draft, 'confirm', 1);
  const changed = row(original, 'input', 1, 'load', '61');
  assert.equal(saveOverview(changed, items).problems.length, 1);
  const added = updateStrength(original, items, 'add');
  const filled = row(row(added, 'input', 3, 'work', '4'), 'input', 3, 'load', '65');
  const completed = row(filled, 'confirm', 3);
  const removed = updateStrength(completed, items, 'remove', 3);
  assert.equal(saveOverview(removed, items).sets.length, 1);
  const restored = updateStrength(removed, items, 'restore');
  assert.deepEqual(saveOverview(restored, items).sets.map(s => s.load_kg), [60, 65]);
});

import { setColumns } from '../assets/v3-sets.js';
test('Drugi przykład z dokumentacji i odczyt dystansu jednej strony', () => {
  const other = itemsOf(examples[1]);
  assert.deepEqual(other.map(item => item.sets.length), [2, 2, 2, 2]);
  assert.equal(other[1].sets[0].load.value, 12);
  assert.equal(other[2].sets[0].work.kind, 'time');
  const state = { ...draft, item: 3, set: 0 };
  const typed = updateStrength(state, other, 'row', { op: 'input', index: 0, field: 'work', value: '27' });
  const result = updateStrength(typed, other, 'row', { op: 'confirm', index: 0 });
  const [set] = saveOverview(result, other).sets;
  assert.equal(set.distance_m, 27);
  assert.equal(set.repetitions, undefined);
  assert.equal(setColumns([set]).find(c => c.label === 'Dystans').value(set), '27 m/str.');
  assert.equal(itemsOf(examples[1].replace('20 s', '1 min'))[2].sets[0].work.value, 60);
  assert.equal(itemsOf(examples[1].replace('25–30 m', '20 m'))[3].sets[0].work.value, 20);
});

import { workingCount } from '../assets/v3-strength.js';
test('Licznik oddziela pominięcia i dodatkową pracę od wykonanych serii planu', () => {
  const plan = itemsOf('[APH PLAN V1]\n[ĆWICZENIE]\nA\nSerie: 3 × 5');
  let state = { ...draft, item: 0, set: 0 };
  for (const [index, op] of ['confirm','empty','skip'].entries()) state = updateStrength(state, plan, 'row', { index, op });
  state = updateStrength(state, plan, 'add');
  state = updateStrength(state, plan, 'row', { index: 3, op: 'empty' });
  assert.deepEqual(workingCount(state, plan), { planned: 3, done: 2, skipped: 1, extra: 1, missing: 2, pending: 0 });
});

import { compareExercise } from '../assets/v3-model.js';
test('Rozgrzewka, inna strona i dodatkowa seria nie dają werdyktu', () => {
  const group = (load, notes) => ({ row: {}, sets: [{ set_number:1, repetitions:4, rpe:7, load_kg:load, reported_notes:notes }] });
  for (const note of ['seria rozgrzewkowa','seria dodatkowa','4 powt. na nogę']) {
    assert.equal(compareExercise([group(62.5,note), group(60)]), null);
  }
  assert.equal(compareExercise([group(62.5), group(60)]).delta, 2.5);
});

import { itemProgress, strengthSummary } from '../assets/v3-strength.js';
test('Korekta przed potwierdzeniem nie liczy poprzednich liczb jako wyniku', () => {
  const dirty = row(row(draft, 'confirm', 1), 'input', 1, 'load', '55');
  assert.equal(itemProgress(dirty,items,1).done,0);
  assert.equal(strengthSummary(dirty,items)[1].rows[1].status,'todo');
  assert.equal(saveOverview(updateStrength(dirty,items,'skip-item'),items).problems.length,1);
});
test('Stary opis daje ostrzeżenie, przywrócona propozycja nie jest własnym wpisem', () => {
  const check = strengthCheck(entry,parsePrescription('Opis treningu'));
  assert.equal(check.warnings.length,1);
  assert.equal(check.working,0);
  const state=row(row(draft,'skip',1),'undo',1);
  assert.deepEqual(state.sets['1:1'],{});
});

import { priorTrainingSet } from '../assets/v3-history.js';

test('Poprzedni trening proponuje wyłącznie zgodną miarę i obciążenie, bez RPE i bez nadpisania', () => {
  const set = items[1].sets[1];
  const saved = { set_number:1, load_kg:55, repetitions:4, rpe:6.5 };
  const make = row => ({ sessions:[{ date:'2031-02-01', blocks:[{name:'Back squat',sets:[row]}] }] });
  const result = priorTrainingSet(make(saved),'Back squat',set);
  assert.deepEqual(result, { date:'2031-02-01',values:{load:'55',work:'4'} });
  for (const changed of [{reported_notes:'odciążenie 55 kg'},{reported_notes:'2 hantle po 55 kg'},{reported_notes:'4 powt. na nogę'},{duration_seconds:4},{set_number:2}]) {
    assert.equal(priorTrainingSet(make({...saved,...changed}),'Back squat',set),null);
  }
  assert.equal(priorTrainingSet(make(saved),'Przysiad',set),null);
  const own = row(draft,'input',1,'load','65');
  const copy = state => updateStrength(state,items,'row',{op:'history-copy',index:1,values:result.values});
  assert.equal(copy(own).sets['1:1'].input.load,'65');
  assert.deepEqual(copy(draft).sets['1:1'],{input:{load:'55',work:'4'}});
});
