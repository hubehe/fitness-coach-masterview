import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePrescription } from '../assets/v3-prescription.js';
import { buildSchedule, summarizePeriod } from '../assets/v3-plan.js';
import { workoutStages } from '../assets/v3-workout.js';
import {
  actualText, createStrengthDrafts, draftProgress, exactPlan, fieldValues, itemOrder, itemProgress,
  parseExercise, plannedText, readInput, savedReports, setRecord, strengthItems, strengthReport, strengthSummary,
} from '../assets/v3-strength.js';
import { strengthView } from '../assets/v3-strength-view.js';

const date = '2026-12-27';
const lines = (...rows) => rows.join('\n');
const squat = lines('Back Squat', 'Seria 1: 70 kg × 4', 'Seria 2: 72,5 kg × 4', 'Seria 3: 75 kg × 4',
  'Docelowe RPE: 6–7', 'Przerwa: 3 min');
const deadlift = lines('Romanian Deadlift', '3 × 6', 'Ciężar: 50–55 kg', 'Docelowe RPE: 7', 'Przerwy: 2 min');
const instructions = lines('[APH PLAN V1]', '[CEL]', 'Siła.', '[ĆWICZENIE]', squat, '[ĆWICZENIE]', deadlift);
const plan = Object.freeze({ plan_date: date, slot: 1, kind: 'lower', title: 'Siła A', status: 'planned', instructions });
const itemsOf = unit => strengthItems({ plan: unit, status: 'pending' }, parsePrescription(unit.instructions));
const items = itemsOf(plan);

function fixture() {
  const contents = new Map();
  const storage = {
    getItem: key => contents.get(key) ?? null,
    setItem: (key, value) => contents.set(key, value),
    removeItem: key => contents.delete(key),
  };
  const store = createStrengthDrafts(() => storage);
  store.setAccount('synthetic-a');
  return { store, storage, contents };
}
async function draft(unit = plan) {
  const context = fixture();
  const handle = await context.store.open(unit, itemsOf(unit));
  const type = values => Object.entries(values).forEach(([field, value]) => handle.update('input', { field, value }));
  return { ...context, handle, type };
}
const single = (...rows) => ({ ...plan, instructions: lines('[APH PLAN V1]', '[ĆWICZENIE]', ...rows) });
const results = (state, list = items) => strengthSummary(state, list).map(item => item.rows.map(row => row.result));

test('format odczytuje różne i wspólne parametry serii', () => {
  const [first, second] = items;
  assert.equal(first.title, 'Back Squat');
  assert.deepEqual(first.sets.map(plannedText), ['70 kg × 4', '72,5 kg × 4', '75 kg × 4']);
  assert.deepEqual(first.sets.map(set => [set.number, set.rpe, set.rest]), [[1, '6–7', '3 min'], [2, '6–7', '3 min'], [3, '6–7', '3 min']]);
  assert.deepEqual(second.sets.map(plannedText), Array(3).fill('50–55 kg × 6'));
  assert.deepEqual([second.sets[0].load.value, second.sets[0].rpe, second.sets[0].rest], [null, '7', '2 min']);
});

test('parametr serii ma pierwszeństwo, a serie rozgrzewkowe nie dziedziczą wspólnych', () => {
  const { sets } = parseExercise(lines('Przysiad', 'Seria rozgrzewkowa 1: 40 kg x 5', 'Seria robocza 1: 70 kg × 4; RPE 6; przerwa 2 min',
    'Seria robocza 2: 4', 'Ciężar: 65 kg', 'Docelowe RPE: 8', 'Przerwa: 3 min'));
  assert.deepEqual(sets.map(set => [set.type, set.number, plannedText(set), set.rpe, set.rest]), [
    ['warmup', 1, '40 kg × 5', null, null], ['working', 1, '70 kg × 4', '6', '2 min'], ['working', 2, '65 kg × 4', '8', '3 min'],
  ]);
});

test('zapis obciążenia zachowuje znaczenie: hantle, strona, masa własna, dodatek i pomoc', () => {
  for (const [load, work, reps, value, kind, expected] of [
    ['2 hantle po 14 kg', '6 na nogę', 6, 16, 'external', '2 hantle po 16 kg × 6 na nogę'],
    ['2 × 14 kg', '6', 6, 14, 'external', '2 × 14 kg × 6'],
    ['14 kg na rękę', '8/stronę', 8, 12.5, 'external', '12,5 kg na rękę × 8/stronę'],
    ['masa własna + 10 kg', '5', 5, 0, 'added', 'masa własna + 0 kg × 5'],
    ['+10 kg', '5', 5, 7.5, 'added', '+7,5 kg × 5'],
    ['pomoc 15 kg', '5', 5, 10, 'assist', 'pomoc 10 kg × 5'],
    ['135 lb', '5', 5, 140, 'external', '140 lb × 5'],
  ]) {
    const [set] = parseExercise(lines('Ćwiczenie A', `Serie: 1 × ${work}`, `Ciężar: ${load}`)).sets;
    assert.equal(set.load.kind, kind, load);
    assert.equal(plannedText(set), `${load} × ${work}`);
    assert.equal(actualText(set, { load: value, work: reps }), `${expected}, RPE: nie podano`);
  }
  const [pullUp] = parseExercise(lines('Pull-up', 'Serie: 4 × 5', 'Ciężar: masa własna')).sets;
  assert.deepEqual(exactPlan(pullUp), { actual: { work: 5, bodyweight: true }, complete: true });
  assert.equal(actualText(pullUp, { work: 5, bodyweight: true, rpe: 7 }), 'masa własna × 5, RPE 7');
  assert.equal(actualText(pullUp, { work: 5, bodyweight: true, load: 5 }), 'masa własna + 5 kg × 5, RPE: nie podano');
});

test('ćwiczenie czasowe i jednostronne zapisuje sekundy, nie powtórzenia', () => {
  const [plank] = parseExercise(lines('Copenhagen plank', 'Serie: 3 × 20 s na stronę')).sets;
  assert.equal(plannedText(plank), '20 s na stronę');
  assert.deepEqual(exactPlan(plank), { actual: { work: 20 }, complete: true });
  assert.equal(actualText(plank, { work: 17.5, rpe: 8 }), '17,5 s na stronę, RPE 8');
  const [minute] = parseExercise(lines('Deska', 'Serie: 2 × 1 min')).sets;
  assert.equal(plannedText(minute), '1 min');
  assert.equal(exactPlan(minute).actual.work, 60);
});

test('zakresy, max i opisy słowne nie są dokładnym wynikiem', () => {
  for (const rows of [['Serie: 3 × 6', 'Ciężar: 50–55 kg'], ['Serie: 3 × 6–8', 'Ciężar: 50 kg'], ['Serie: 3 × max', 'Ciężar: masa własna'],
    ['Serie: 3 × 6', 'Ciężar: ok. 70 kg'], ['Serie: 3 × 6', 'Ciężar: czerwona guma'], ['Serie: 3 × 6', 'Ciężar: 50 kg lub 55 kg']]) {
    const item = parseExercise(lines('A', ...rows));
    assert.equal(item.type, 'sets', rows.join());
    assert.equal(exactPlan(item.sets[0]).complete, false, rows.join());
  }
});

test('niejednoznaczny zapis pozostaje pełnym opisem bez serii i liczb', () => {
  for (const rows of [
    ['Kilka serii po 6'], ['Serie: 3 × 6', 'Serie: 2 × 5'], ['Serie: 3 × 6', 'Seria 1: 70 kg × 4'],
    ['Seria 1: 70 kg × 4', 'Seria 3: 75 kg × 4'], ['Seria 1: 70 × 4'], ['Serie: 3 × 6', 'Ciężar: 70'],
    ['Seria 1: 4 × 70 kg'], ['Serie: 3 × 20 mil'], ['Serie: 0 × 5'], ['Serie: 99999 × 5'], ['Serie: 3 × 0'],
    ['Seria próbna: 70 kg × 4'], ['Serie: 3 × 6', 'Ciężar: 50 kg', 'Ciężar: 60 kg'], ['Serie: 3 × 6, 70 kg'],
    ['Serie: 3 × 6', 'Dostosowanie: Przy zmęczeniu', 'Ciężar: 45 kg'], ['Seria 1: 70 kg × 4; tempo 3010'],
  ]) {
    const item = parseExercise(lines('Ćwiczenie A', ...rows));
    const { reason, ...retained } = item;
    assert.ok(reason, rows.join());
    assert.deepEqual(retained, { type: 'block', exercise: true, title: 'Ćwiczenie A', text: rows.join('\n') }, rows.join());
  }
  const unnamed = parseExercise(lines('Serie: 3 × 6', 'Ciężar: 50 kg'));
  assert.deepEqual([unnamed.type, unnamed.title, unnamed.text], ['block', 'Ćwiczenie', 'Serie: 3 × 6\nCiężar: 50 kg']);
});

test('technika, dostosowanie i nieznane wiersze pozostają widocznym tekstem', () => {
  const item = parseExercise(lines('A', 'Serie: 3 × 6', 'Tempo: 3010', 'Technika: Plecy prosto.', '2 × 5 oddechów między seriami',
    'Dostosowanie:', 'Zmniejsz ciężar o 5 kg.'));
  assert.equal(item.sets.length, 3);
  assert.equal(item.notes, 'Tempo: 3010');
  assert.equal(item.technique, 'Plecy prosto.\n2 × 5 oddechów między seriami');
  assert.equal(item.adjustment, 'Zmniejsz ciężar o 5 kg.');
});

test('tryb siłowy obejmuje cztery rodzaje, oczekujący status i instrukcję V1', () => {
  const parsed = parsePrescription(instructions);
  for (const kind of ['lower', 'upper', 'strength', 'power']) {
    assert.equal(strengthItems({ plan: { ...plan, kind }, status: 'pending' }, parsed).length, 2, kind);
    assert.deepEqual(workoutStages({ plan: { ...plan, kind }, status: 'pending' }, parsed), []);
  }
  for (const kind of ['easy', 'intervals', 'match', 'mobility']) {
    assert.deepEqual(strengthItems({ plan: { ...plan, kind }, status: 'pending' }, parsed), [], kind);
  }
  for (const status of ['completed', 'partial', 'uncertain', 'unconfirmed', 'cancelled', 'rest']) {
    assert.deepEqual(strengthItems({ plan, status }, parsed), [], status);
  }
  for (const source of [null, squat, `[APH PLAN V2]\n[ĆWICZENIE]\n${squat}`]) {
    assert.deepEqual(strengthItems({ plan, status: 'pending' }, parsePrescription(source)), []);
  }
});

test('starszy plan siłowy V1 staje się blokami opisowymi bez odczytanych liczb', () => {
  const old = { ...plan, instructions: lines('[APH PLAN V1]', '[ROZGRZEWKA]', '5 min', '[CZĘŚĆ GŁÓWNA]', 'Przysiad', '3 × 8, 20 kg') };
  assert.deepEqual(itemsOf(old), [
    { type: 'block', exercise: false, title: 'Rozgrzewka', text: '5 min' },
    { type: 'block', exercise: false, title: 'Część główna', text: 'Przysiad\n3 × 8, 20 kg' },
  ]);
});

test('scenariusz akceptacyjny: dwa potwierdzenia, zmieniona trzecia seria, plan bez zmian', async () => {
  const { handle, type } = await draft();
  type({ rpe: '6' });
  handle.update('confirm');
  type({ rpe: '6,5' });
  handle.update('confirm');
  handle.update('fill');
  type({ work: '3', rpe: '8' });
  handle.update('save');
  assert.deepEqual(results(handle.state)[0], ['70 kg × 4, RPE 6', '72,5 kg × 4, RPE 6,5', '75 kg × 3, RPE 8']);
  assert.equal(plannedText(items[0].sets[2]), '75 kg × 4');
  assert.deepEqual([handle.state.item, handle.state.set], [1, 0]);
  const report = strengthReport(plan, items, handle.state);
  assert.match(report, /^S3 — 75 kg × 3, RPE 8 \(plan: 75 kg × 4, docelowe RPE 6–7\)$/m);
  assert.match(report, /nie jest raportem w bazie/);
  assert.match(report, /27\.12\.2026/);
});

test('odhaczenie, pominięcie i brak decyzji pozostają trzema różnymi stanami', async () => {
  const { handle } = await draft();
  handle.update('item', 1);
  handle.update('save');
  handle.update('skip');
  assert.deepEqual(results(handle.state)[1], ['wykonano, bez podanych parametrów', 'pominięto', 'brak potwierdzenia']);
  assert.deepEqual(setRecord(handle.state, 1, 0).actual, {});
  assert.deepEqual(draftProgress(handle.state, items).sets, { total: 6, done: 1, skipped: 1 });
});

test('zakres ciężaru nie daje potwierdzenia ani domyślnej wartości', async () => {
  const { handle } = await draft();
  handle.update('item', 1);
  handle.update('confirm');
  assert.equal(setRecord(handle.state, 1, 0).status, undefined);
  handle.update('fill');
  assert.deepEqual(fieldValues(setRecord(handle.state, 1, 0)), { work: '6' });
  handle.update('save');
  assert.equal(results(handle.state)[1][0], '6 powt., ciężar: nie podano, RPE: nie podano');
});

test('docelowe RPE nigdy nie zastępuje rzeczywistego', async () => {
  const { handle } = await draft();
  handle.update('confirm');
  assert.deepEqual(setRecord(handle.state, 0, 0).actual, { load: 70, work: 4 });
  assert.equal(results(handle.state)[0][0], '70 kg × 4, RPE: nie podano');
});

test('nieprawidłowa wartość blokuje zapis, ale nie usuwa poprawnych pól ani wcześniejszego wyniku', async () => {
  const { handle, type } = await draft();
  type({ load: '72,5', work: 'cztery', rpe: '11' });
  const before = handle.state;
  assert.deepEqual(Object.keys(readInput(items[0].sets[0], fieldValues(setRecord(before, 0, 0))).errors), ['work', 'rpe']);
  handle.update('save');
  assert.deepEqual(handle.state, before);
  type({ work: '4', rpe: '' });
  handle.update('save');
  handle.update('set', 0);
  type({ load: '-5' });
  handle.update('save');
  assert.equal(setRecord(handle.state, 0, 0).actual.load, 72.5);
  const [row] = strengthSummary(handle.state, items)[0].rows;
  assert.equal(row.result, '72,5 kg × 4, RPE: nie podano');
  assert.match(row.unsaved, /ciężar: nieczytelny wpis „-5”/);
  for (const value of ['4,5', '1e3', ' ', 'NaN']) {
    assert.equal(readInput(items[0].sets[0], { work: value }).actual.work, undefined, value);
  }
});

test('jawne zero różni się od braku wartości', async () => {
  const { handle, type } = await draft();
  type({ load: '70', work: '0', rpe: '0' });
  handle.update('save');
  assert.deepEqual(setRecord(handle.state, 0, 0).actual, { load: 70, work: 0, rpe: 0 });
  assert.equal(results(handle.state)[0][0], '70 kg × 0, RPE 0');
});

test('cofnięcie zostawia własne wpisy do poprawy, ale nie wartości przepisane potwierdzeniem', async () => {
  const { handle, type } = await draft();
  type({ rpe: '6' });
  handle.update('confirm');
  handle.update('set', 0);
  handle.update('undo');
  assert.deepEqual(setRecord(handle.state, 0, 0), { input: { rpe: '6' } });
  type({ load: '60', work: '4' });
  handle.update('save');
  handle.update('set', 0);
  handle.update('undo');
  const [row] = strengthSummary(handle.state, items)[0].rows;
  assert.equal(row.result, 'brak potwierdzenia');
  assert.equal(row.unsaved, '60 kg × 4, RPE 6');
});

test('kolejność i pominięcie ćwiczenia nie zmieniają planu ani wykonanych serii', async () => {
  const { handle } = await draft();
  handle.update('move', { item: 1, step: -1 });
  handle.update('move', { item: 1, step: -1 });
  assert.deepEqual(itemOrder(handle.state, items), [1, 0]);
  assert.match(strengthReport(plan, items, handle.state), /Kolejność ćwiczeń zmieniona[\s\S]*Romanian Deadlift[\s\S]*Back Squat/);
  handle.update('confirm');
  handle.update('skip-item');
  assert.deepEqual(itemProgress(handle.state, items, 0), { total: 3, done: 1, skipped: 2, todo: 0 });
  assert.equal(handle.state.item, 1);
  handle.update('item', 0);
  handle.update('restore-item');
  assert.deepEqual(itemProgress(handle.state, items, 0), { total: 3, done: 1, skipped: 0, todo: 2 });
  handle.update('move', { item: 0, step: -1 });
  assert.equal(handle.state.order, null);
  assert.equal(plan.instructions, instructions);
});

test('szkic wraca po odświeżeniu, a druga jednostka tego dnia jest niezależna', async () => {
  const { store, storage, contents, handle, type } = await draft();
  handle.update('confirm');
  type({ load: '72,' });
  handle.update('note', 'Dodatkowa seria');
  const other = await store.open({ ...plan, slot: 2 }, items);
  assert.deepEqual(other.state.sets, {});
  const reloaded = createStrengthDrafts(() => storage);
  reloaded.setAccount('synthetic-a');
  const restored = await reloaded.open({ ...plan }, items);
  assert.deepEqual(restored.state, handle.state);
  assert.equal(fieldValues(setRecord(restored.state, 0, 1)).load, '72,');
  assert.equal(restored.persisted, true);
  assert.ok(!JSON.stringify([...contents]).includes('synthetic-a'));
  restored.update('reset');
  assert.deepEqual(restored.state.sets, {});
  assert.equal(restored.state.note, '');
});

test('zmiana planu nie przenosi serii, zostawia tekst poprzedniego wykonania do usunięcia', async () => {
  const { store, storage, handle } = await draft();
  handle.update('confirm');
  const newer = { ...plan, instructions: instructions.replace('70 kg', '60 kg') };
  const fresh = await store.open(newer, itemsOf(newer));
  assert.deepEqual(fresh.state.sets, {});
  assert.equal(fresh.state.previous.length, 1);
  assert.match(fresh.state.previous[0], /S1 — 70 kg × 4/);
  handle.update('confirm');
  assert.deepEqual(fresh.state.sets, {});
  const reloaded = createStrengthDrafts(() => storage);
  reloaded.setAccount('synthetic-a');
  const again = await reloaded.open(newer, itemsOf(newer));
  assert.equal(again.state.previous.length, 1);
  again.update('reset');
  assert.equal(again.state.previous.length, 1);
  assert.equal(savedReports(await reloaded.find({ plan_date: date, slot: '1' })).previous.length, 1);
  again.update('forget');
  assert.deepEqual(again.state.previous, []);
});

test('szkic można odnaleźć bez dostępnego planu, ale tylko na tym samym koncie', async () => {
  const { store, contents, handle } = await draft();
  handle.update('confirm');
  assert.match(savedReports(await store.find({ plan_date: date, slot: '1' })).previous[0], /70 kg × 4/);
  assert.equal(await store.find({ plan_date: date, slot: '2' }), null);
  store.setAccount('synthetic-b');
  assert.equal(contents.size, 0);
  assert.equal(await store.find({ plan_date: date, slot: '1' }), null);
  handle.update('confirm');
  assert.equal(contents.size, 0);
  store.setAccount(null);
  assert.equal(await store.find({ plan_date: date, slot: '1' }), null);
});

test('zablokowany zapis pozwala pracować i jest jawnie zgłoszony', async () => {
  const store = createStrengthDrafts(() => { throw new Error('Zablokowany zapis'); });
  store.setAccount('synthetic-a');
  const handle = await store.open(plan, items);
  handle.update('confirm');
  assert.equal(handle.persisted, false);
  assert.equal(results(handle.state)[0][0], '70 kg × 4, RPE: nie podano');
});

test('uszkodzony zapis nie tworzy wyników', async () => {
  const { storage, contents, handle } = await draft();
  handle.update('confirm');
  const [[key, value]] = [...contents];
  const saved = JSON.parse(value);
  Object.assign(Object.values(saved.units)[0], {
    item: 9, order: [0, 0], note: 5, previous: [null, 3],
    sets: { '0:0': { status: 'done', actual: { load: '70', work: null, rpe: {} } }, '0:1': 'x', '0:2': { status: 'inny', input: { load: 7 } }, '7:7': { status: 'done' } },
  });
  contents.set(key, JSON.stringify(saved));
  const store = createStrengthDrafts(() => storage);
  store.setAccount('synthetic-a');
  const { state } = await store.open(plan, items);
  assert.deepEqual([state.item, state.order, state.note, state.previous], [0, null, '', []]);
  assert.deepEqual(results(state)[0], ['wykonano, bez podanych parametrów', 'brak potwierdzenia', 'brak potwierdzenia']);
});

test('wykonanie wszystkich serii nie zmienia rozliczenia APH-009', async () => {
  const meta = { plan: [plan], metadata: [], classifications: {} };
  const before = buildSchedule(meta, [], date);
  const { handle } = await draft();
  for (let i = 0; i < 6; i++) handle.update('save');
  assert.equal(draftProgress(handle.state, items).todo, 0);
  const after = buildSchedule(meta, [], date);
  assert.deepEqual(summarizePeriod(after, date, date), summarizePeriod(before, date, date));
  assert.equal(after.entries[0].status, 'pending');
});

test('niebezpieczna treść planu i wpisów jest pokazana jako tekst', async () => {
  const attack = '<img src=x onerror="alert(1)">';
  const unit = { ...single(`Przysiad ${attack}`, 'Serie: 2 × 5', `Ciężar: guma ${attack}`, `Docelowe RPE: ${attack}`, `Technika: ${attack}`), title: attack };
  const { handle, type } = await draft(unit);
  type({ load: '"><b>' });
  handle.update('note', `</textarea>${attack}`);
  const esc = value => value.replaceAll('<', '&lt;');
  const helpers = { text: esc, date: esc, history: () => '', notes: () => '', parameters: () => '' };
  const sections = parsePrescription(unit.instructions).sections;
  for (const summary of [false, true]) {
    const html = strengthView({ plan: unit, items: itemsOf(unit), sections, back: '#planner' }, handle,
      { summary, reordering: true, errors: {}, open: new Set() }, helpers);
    assert.ok(!html.includes('<img') && !html.includes('<b>'));
  }
});

test('kompletny przykład z dokumentacji daje serie dla wszystkich ćwiczeń', () => {
  const docs = readFileSync(new URL('../docs/training-plan-format.md', import.meta.url), 'utf8');
  const [example] = docs.slice(docs.indexOf('### Siła\n')).match(/(?<=```text\n)[\s\S]*?(?=\n```)/);
  const list = itemsOf({ ...plan, instructions: example });
  assert.deepEqual(list.map(item => [item.title, item.type, item.sets?.length]), [
    ['Rozgrzewka', 'block', undefined], ['Back Squat', 'sets', 4], ['Romanian Deadlift', 'sets', 3],
    ['Bulgarian split squat', 'sets', 3], ['Pull-up', 'sets', 4], ['Copenhagen plank', 'sets', 3], ['Schłodzenie', 'block', undefined],
  ]);
});
