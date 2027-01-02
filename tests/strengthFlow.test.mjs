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
