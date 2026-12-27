import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePlan, missingRecords, planSetsView } from '../assets/v3-plan-sets.js';
import { parsePrescription } from '../assets/v3-prescription.js';

const plan = (...exercises) => parsePrescription(`[APH PLAN V1]\n${exercises.map(text => `[ĆWICZENIE]\n${text}`).join('\n')}`);
const set = (exercise_name, exercise_order, set_number, values = {}) => ({ session_id: 'x', exercise_name, exercise_order, set_number, ...values });
const squat = 'Back Squat\nSeria 1: 70 kg × 4\nSeria 2: 72,5 kg × 4\nSeria 3: 75 kg × 4\nDocelowe RPE: 6–7';
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('jednoznaczne serie stoją obok siebie, a plan nie udaje wykonania', () => {
  const [item] = comparePlan(plan(squat), [set('Back squat', 1, 1, { load_kg: 70, repetitions: 4, rpe: 6 }), set('Back squat', 1, 3, { load_kg: 72.5, repetitions: 4 })]);
  assert.equal(item.aligned, true);
  const view = text(planSetsView([item]));
  assert.match(view, /3 75 kg × 4 Docelowe RPE 6–7 72,5 kg × 4 Brak RPE/);
  assert.match(view, /2 72,5 kg × 4 Docelowe RPE 6–7 Brak zapisu/);
  assert.doesNotMatch(view, /%/);
  assert.deepEqual(missingRecords([item]), ['Brak w zapisie: Back Squat (1 seria z 3). To nie musi oznaczać pominięcia.', 'Brak RPE w zapisie: 1 seria z 2.']);
});

test('zero pozostaje wynikiem, a brak pozostaje brakiem', () => {
  const [item] = comparePlan(plan(squat), [set('Back squat', 1, 1, { load_kg: 0, repetitions: 0, rpe: 0 }), set('Back squat', 1, 2, { load_kg: '', repetitions: 4, rpe: null })]);
  const view = text(planSetsView([item]));
  assert.match(view, /0 kg × 0 RPE 0/);
  assert.match(view, /4 powt\. Brak RPE, brak ciężaru/);
});

test('niejednoznaczne przypadki dają osobne listy z powodem', () => {
  const reason = (exercise, sets) => comparePlan(plan(exercise), sets)[0].reason;
  const done = (name, n, values) => Array.from({ length: n }, (_, i) => set(name, 1, i + 1, values));
  assert.match(reason('Romanian deadlift\n3 × 6', done('RDL', 3, { repetitions: 6 })), /inną nazwę: RDL/);
  assert.match(reason('Back squat\nSeria rozgrzewkowa 1: 40 kg × 5\nSeria robocza 1: 70 kg × 4', done('Back squat', 2, { load_kg: 70 })), /rozgrzewkowe/);
  assert.match(reason('Back squat\n2 × 4', done('Back squat', 2, { reported_notes: 'seria rozgrzewkowa' })), /rozgrzewkowe/);
  assert.match(reason('Back squat\n2 × 4', done('Back squat', 3)), /Numery/);
  assert.match(reason('Back squat\n2 × 4', [set('Back squat', 1, 1), set('Back squat', 1, 1)]), /Numery/);
  assert.match(reason('Bulgarian split squat\n2 × 6\nCiężar: 2 hantle po 14 kg', done('Bulgarian split squat', 2, { load_kg: 28 })), /hantel albo suma/);
  assert.match(reason('Pull-up\n2 × 5\nCiężar: pomoc 15 kg', done('Pull-up', 2, { load_kg: 15 })), /inaczej liczyć ciężar/);
  assert.match(reason('Pull-up\n2 × 5\nCiężar: masa własna', done('Pull-up', 2, { load_kg: 5 })), /inaczej liczyć ciężar/);
  assert.match(reason('Copenhagen plank\n2 × 20 s na stronę', done('Copenhagen plank', 2, { duration_seconds: 20 })), /na stronę/);
  assert.match(reason('Plank\n2 × 20 s', done('Plank', 2, { repetitions: 20 })), /innej miary/);
  assert.match(reason('Skoki\nKilka serii', done('Skoki', 2)), /opisem/);
  // Masa własna bez zapisanego ciężaru i zakres nie budzą wątpliwości.
  assert.equal(reason('Pull-up\n2 × 5–6\nCiężar: masa własna', done('Pull-up', 2, { repetitions: 5 })), '');
  assert.equal(reason('Romanian Deadlift\n2 × 6–8\nCiężar: 50–55 kg', done('Romanian deadlift', 2, { load_kg: 52.5, repetitions: 7 })), '');
});

test('zmiana kolejności rozdziela listy, a pominięte ćwiczenie jej nie zmienia', () => {
  const names = ['Back squat', 'Dips', 'Plank'], parsed = plan(...names.map(name => `${name}\n1 × 5`));
  const aligned = order => comparePlan(parsed, order.map((name, i) => set(name, i + 1, 1, { repetitions: 5 }))).map(item => item.aligned);
  assert.deepEqual(aligned(names), [true, true, true]);
  assert.deepEqual(aligned(['Back squat', 'Plank']), [true, false, true]);
  assert.deepEqual(aligned(['Dips', 'Back squat', 'Plank']), [false, false, true]);
});

test('brakujące serie liczymy także przy osobnych listach, ale nie rozgrzewkowe', () => {
  const gaps = exercise => missingRecords(comparePlan(plan(exercise), [set('Back squat', 1, 1, { rpe: 7 })]));
  assert.match(gaps('Back squat\n3 × 6 na nogę')[0], /2 serie z 3/);
  assert.deepEqual(gaps('Back squat\nSeria rozgrzewkowa 1: 40 kg × 5\nSeria robocza 1: 70 kg × 4'), []);
});

test('zmienione i powtórzone ćwiczenie nie jest zestawiane na siłę', () => {
  const items = comparePlan(plan(squat, 'Dips\n1 × 5', 'Back squat\n1 × 10'), [set('Back squat', 1, 1), set('Front squat', 2, 1)]);
  assert.deepEqual(items.map(item => [item.title, item.plans.length, item.records.length, item.aligned]), [['Back Squat', 2, 1, false], ['Dips', 1, 0, false], ['Front squat', 0, 1, false]]);
  assert.match(items[0].reason, /kilka razy/);
  const view = text(planSetsView(items));
  assert.match(view, /Dips Plan Seria 1 5 powt\. Zapisano Brak zapisu/);
  assert.match(view, /Front squat Plan Nie ma w planie Zapisano Seria 1/);
});

test('plan bez formatu V1 i bez ćwiczeń nie daje zestawienia, a treść jest escapowana', () => {
  assert.equal(comparePlan(parsePrescription('Back squat 3 × 4'), []), null);
  assert.equal(comparePlan(parsePrescription('[APH PLAN V1]\n[CEL]\nSiła'), []), null);
  const view = planSetsView(comparePlan(plan('<img src=x>\nopis <b>'), [set('<i>', 1, 1, { reported_notes: '<u>' })]));
  assert.doesNotMatch(view, /<(img|b|i|u)>|<img/);
});
