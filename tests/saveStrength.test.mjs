import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrescription } from '../assets/v3-prescription.js';
import { sessions } from '../assets/v3-model.js';
import { boundSave, createStrengthDrafts, readInput, strengthItems, strengthReport } from '../assets/v3-strength.js';
import { strengthView } from '../assets/v3-strength-view.js';
import { createStep, createdStep, doneStep, firstChoice, newSession, otherChoice, releasedSave, saveForm, saveOverview, saveProblem, saveTargets, setsBody, setsStep, settleSave, strengthFailure } from '../assets/v3-strength-save.js';
import { isWorkoutStarted, savedWorkout } from '../assets/v3-workout.js';

const today = '2026-12-27', id = n => `00000000-0000-4000-7000-${String(n).padStart(12, '0')}`;
const exercise = (...rows) => ['[ĆWICZENIE]', ...rows].join('\n');
const unit = (...exercises) => ({ plan_date: today, slot: 1, kind: 'lower', title: 'Siła A', status: 'planned', instructions: ['[APH PLAN V1]', ...exercises].join('\n') });
const squat = exercise('Back Squat', '3 × 4', 'Ciężar: 75 kg', 'RPE: 6–7'), pull = exercise('Pull-up', '2 × 6–8', 'Ciężar: masa własna');
const itemsOf = plan => strengthItems({ plan, status: 'pending' }, parsePrescription(plan.instructions));

function shared() {
  const contents = new Map(), storage = { getItem: key => contents.get(key) ?? null, setItem: (key, value) => contents.set(key, value), removeItem: key => contents.delete(key) };
  const store = () => { const made = createStrengthDrafts(() => storage); made.setAccount('a'); return made; };
  return { contents, store };
}
async function draft(plan, context = shared()) {
  const items = itemsOf(plan), store = context.store(), handle = await store.open(plan, items);
  const act = (action, value) => handle.update(action, value);
  const type = values => Object.entries(values).forEach(([field, value]) => act('input', { field, value }));
  return { ...context, plan, items, storeNow: store, handle, act, type, overview: () => saveOverview(handle.state, items) };
}
const payload = async (rows, values) => { const d = await draft(unit(exercise('Ćwiczenie próbne', ...rows))); d.type(values); d.act('save'); return d.overview().sets[0]; };

test('zapisuje się rzeczywiste wykonanie, a plan zostaje planem', async () => {
  const d = await draft(unit(squat));
  for (const [load, work, rpe] of [['70', '4', '6'], ['72,5', '4', '7'], ['75', '3', '8']]) { d.type({ load, work, rpe }); d.act('save'); }
  const { sets, changed, missing, problems } = d.overview();
  assert.deepEqual(setsBody(`s:${id(1)}`, sets), { action: 'save_sets', target: `s:${id(1)}`, sets: [[70, 4, 6], [72.5, 4, 7], [75, 3, 8]].map(([load_kg, repetitions, rpe], i) =>
    ({ exercise_order: 1, set_number: i + 1, exercise_name: 'Back Squat', load_kg, repetitions, rpe })) });
  assert.deepEqual([changed.length, missing, problems], [3, [], []]);
  assert.match(changed[2], /S3: plan 75 kg × 4, wykonanie 75 kg × 3, RPE 8/);
});

test('potwierdzenie zgodnie z planem przejmuje tylko dokładne wartości, bez RPE', async () => {
  const d = await draft(unit(squat, pull));
  d.act('confirm');
  assert.deepEqual(d.overview().sets, [{ exercise_order: 1, set_number: 1, exercise_name: 'Back Squat', load_kg: 75, repetitions: 4 }]);
  assert.deepEqual(d.overview().missing, ['Back Squat: RPE (S1)']);
  d.act('item', 1); d.act('confirm');
  assert.equal(d.overview().sets.length, 1);
  d.act('save');
  assert.deepEqual(d.overview().sets[1], { exercise_order: 2, set_number: 1, exercise_name: 'Pull-up', reported_notes: 'wykonano bez podanego wyniku' });
  assert.deepEqual(d.overview().missing[1], 'Pull-up: powtórzenia (S1); ciężar (S1); RPE (S1)');
});

test('pominięte, niepotwierdzone i niezatwierdzone serie nie są wysyłane', async () => {
  const d = await draft(unit(squat, pull, exercise('Rozciąganie', 'Swobodnie, bez rozpisanych serii.')));
  d.act('confirm'); d.act('skip'); d.type({ work: '3' });
  const { sets, skipped, unconfirmed, unsaved, blocks } = d.overview();
  assert.deepEqual(sets.map(set => set.set_number), [1]);
  assert.deepEqual([skipped, unconfirmed], [['Back Squat: S2'], ['Back Squat: S3', 'Pull-up: całe ćwiczenie']]);
  assert.match(unsaved[0], /Back Squat, S3: .*3 powt/);
  assert.deepEqual(blocks, ['Rozciąganie: bez potwierdzenia']);
  assert.ok(sets.every(set => set.repetitions !== 0));
});

test('sposób zapisu ciężaru i strona trafiają do notatki bez przeliczania', async () => {
  const strip = ({ exercise_order, set_number, exercise_name, ...rest }) => rest;
  const check = async (rows, values, expected) => assert.deepEqual(strip(await payload(rows, values)), expected, rows.join());
  await check(['1 × 6 na nogę', 'Ciężar: 2 hantle po 14 kg'], { load: '16', work: '6' }, { load_kg: 16, repetitions: 6, reported_notes: '2 hantle po 16 kg; 6 powt. na nogę' });
  await check(['1 × 5', 'Ciężar: masa własna'], { bodyweight: true, work: '5' }, { repetitions: 5, reported_notes: 'masa własna' });
  await check(['1 × 5', 'Ciężar: masa własna + 10 kg'], { load: '7,5', work: '5' }, { load_kg: 7.5, repetitions: 5, reported_notes: 'masa własna + 7,5 kg' });
  await check(['1 × 5', 'Ciężar: pomoc 15 kg'], { load: '10', work: '5' }, { repetitions: 5, reported_notes: 'pomoc 10 kg' });
  await check(['1 × 5', 'Ciężar: 135 lb'], { load: '140', work: '5' }, { repetitions: 5, reported_notes: '140 lb' });
  await check(['1 × 20 s na stronę'], { work: '25' }, { duration_seconds: 25, reported_notes: '25 s na stronę' });
  await check(['Seria rozgrzewkowa 1: 40 kg × 5'], { load: '0', work: '5' }, { load_kg: 0, repetitions: 5, reported_notes: 'seria rozgrzewkowa' });
  await check(['1 × 5', 'Ciężar: guma zielona'], { load: '5', work: '5' }, { load_kg: 5, repetitions: 5, reported_notes: '5 kg, ciężar w planie: guma zielona' });
});

test('różnice względem planu uwzględniają zakresy i czas w minutach', async () => {
  const changes = async (rows, values) => { const d = await draft(unit(exercise('Próba', ...rows))); d.type(values); d.act('save'); return d.overview().changed.length; };
  assert.equal(await changes(['1 × 6–8', 'Ciężar: 50–55 kg'], { load: '52,5', work: '7' }), 0);
  assert.equal(await changes(['1 × 6–8', 'Ciężar: 50–55 kg'], { load: '57,5', work: '7' }), 1);
  assert.equal(await changes(['1 × 6–8', 'Ciężar: 2 hantle po 14 kg'], { load: '14', work: '5' }), 1);
  assert.equal(await changes(['1 × 1 min'], { work: '60' }), 0);
  assert.equal(await changes(['1 × max'], { work: '12' }), 0);
});

test('kolejność wykonania ze szkicu wyznacza kolejność ćwiczeń', async () => {
  const d = await draft(unit(squat, pull));
  d.act('confirm'); d.act('move', { item: 1, step: -1 });
  assert.deepEqual(d.overview().sets.map(set => [set.exercise_name, set.exercise_order]), [['Back Squat', 2]]);
});

test('zbyt dokładna liczba jest odrzucana, zanim serwer musiałby ją zaokrąglić', async () => {
  const [{ sets: [set] }] = itemsOf(unit(squat));
  assert.deepEqual(Object.keys(readInput(set, { load: '72,555', rpe: '6,25', work: '4' }).errors), ['load', 'rpe']);
  assert.equal(readInput(set, { load: '72,25', rpe: '6,5' }).valid, true);
  const d = await draft(unit(exercise('Próba', '1 × 4', 'Ciężar: 72,125 kg')));
  d.act('confirm');
  assert.equal(d.overview().problems.length, 1);
});

test('numer zapisu i utworzony trening przetrwają odświeżenie, a zapisany szkic jest tylko do odczytu', async () => {
  const context = shared(), first = await draft(unit(squat), context);
  first.act('confirm');
  first.act('saving', { id: id(1), session: { date: today, kind: 'lower', status: 'partial' } });
  const again = await draft(unit(squat), context);
  assert.deepEqual(again.handle.state.save, { id: id(1), target: null, session: { date: today, kind: 'lower', status: 'partial' }, done: false });
  assert.equal(await isWorkoutStarted(again.storeNow, again.plan), true);
  assert.equal(await savedWorkout(again.storeNow, again.plan), null);
  again.act('saving', { ...again.handle.state.save, target: `s:${id(1)}`, done: true });
  for (const action of ['undo', 'skip', 'confirm', 'note']) again.act(action, 'x');
  const last = await draft(unit(squat), context);
  assert.deepEqual([last.overview().sets.length, last.handle.state.note], [1, '']);
  assert.equal(await isWorkoutStarted(last.storeNow, last.plan), false);
  assert.equal(await savedWorkout(last.storeNow, last.plan), `s:${id(1)}`);
  assert.match(strengthReport(last.plan, last.items, last.handle.state), /^Wykonanie zapisane w APH/);
  last.act('reset');
  assert.deepEqual([last.handle.state.save, last.overview().sets], [null, []]);
});

test('po zmianie planu niepewna próba zachowuje numer, a zakończona nie blokuje nowej wersji', async () => {
  for (const done of [false, true]) {
    const context = shared(), old = await draft(unit(squat), context);
    old.act('confirm'); old.act('saving', { id: id(1), target: `s:${id(1)}`, done });
    const { state } = (await draft(unit(squat, pull), context)).handle;
    assert.deepEqual([state.save?.id ?? null, state.previous.length], [done ? null : id(1), 1]);
  }
});

const row = (n, more = {}) => ({ id: id(n), session_date: today, session_type: 'strength', status: 'completed', source: 'manual', garmin_activity_id: null, ...more });
const rowsOf = (list, sets = []) => sessions({ sessions: list, sets }, {});

test('do wyboru są tylko wykonane treningi siłowe z pobliża daty planu', () => {
  const rows = rowsOf([row(1), row(2, { status: 'planned' }), row(3, { session_type: 'running' }), row(4, { session_date: '2026-12-19' }), row(5, { session_date: '2026-12-20', source: 'user_report', status: 'partial' })]);
  assert.deepEqual(saveTargets(rows, unit(squat)).map(item => item.s.id).sort(), [id(1), id(5)]);
});

const session = { date: today, kind: 'lower', status: 'partial' }, own = `s:${id(9)}`, other = `s:${id(1)}`;
const sent = [{ exercise_order: 1, set_number: 1, exercise_name: 'Back Squat', load_kg: 75, repetitions: 4, rpe: 6.5 }];
const fail = (error, status = 409) => strengthFailure({ status, body: { error } }, 'sets'), unknown = strengthFailure(undefined, 'sets');

test('zgubiona odpowiedź na serie: cel i serie zostają zamrożone, także po odświeżeniu', async () => {
  const context = shared(), first = await draft(unit(squat), context);
  first.act('confirm');
  const { sets } = first.overview(), attempt = setsStep(id(9), { target: other, session }, sets);
  first.act('saving', attempt);
  assert.deepEqual(settleSave(attempt, unknown, null), attempt);
  const again = await draft(unit(squat), context);
  assert.deepEqual(boundSave(again.handle.state.save), { target: other, session, made: false });
  assert.deepEqual(again.handle.state.save.sets, sets);
  for (const action of ['undo', 'skip', 'confirm', 'save', 'reset', 'skip-item']) again.act(action);
  again.act('input', { field: 'load', value: '80' }); again.act('move', { item: 0, step: 1 });
  assert.deepEqual([again.overview().sets, again.handle.state.save.pending], [sets, 'sets']);
  again.act('note', 'Zmyślona notatka');
  assert.equal(again.handle.state.note, 'Zmyślona notatka');
  assert.equal(await isWorkoutStarted(again.storeNow, again.plan), true);
  assert.match(strengthReport(again.plan, again.items, again.handle.state), /niepotwierdzony. Sprawdź Dziennik/);
  again.act('saving', doneStep(again.handle.state.save));
  assert.equal(await savedWorkout(again.storeNow, again.plan), other);
});

test('zgubiona odpowiedź na utworzenie: ten sam numer i brak innego celu', async () => {
  const attempt = createStep(id(9), session);
  assert.deepEqual(settleSave(attempt, unknown, null), attempt);
  assert.deepEqual(boundSave(attempt), { target: null, session, made: true });
  const d = await draft(unit(squat));
  d.act('confirm'); d.act('saving', attempt); d.act('undo'); d.act('reset');
  assert.deepEqual([d.overview().sets, d.handle.state.save.id, boundSave(d.handle.state.save).made], [[], id(9), true]);
  const made = strengthFailure({ status: 409, body: { error: 'already_created', target: own, ...session, status: 'completed' } }, 'create');
  assert.deepEqual(settleSave(attempt, made, attempt), { id: id(9), target: own, session: { ...session, status: 'completed' } });
});

test('utworzony trening z odrzuconymi seriami pozostaje jedynym celem', async () => {
  const created = createdStep(id(9), session), attempt = setsStep(id(9), created, sent);
  for (const error of ['invalid_sets', 'sets_exist', 'not_strength', 'not_performed']) {
    const next = settleSave(attempt, fail(error), created);
    assert.deepEqual(next, created, error);
    assert.deepEqual(boundSave(next), { target: own, session, made: true }, error);
  }
  assert.deepEqual(settleSave(attempt, fail('session_not_found', 404), created), releasedSave(attempt));
  const d = await draft(unit(squat)); d.act('confirm'); d.act('saving', created); d.act('set', 0); d.act('undo');
  assert.deepEqual(d.overview().sets, []);
  d.act('reset');
  assert.equal(d.handle.state.save.target, own);
});

test('odmowa zwalnia cel tylko wtedy, gdy żadna wcześniejsza próba nie jest niepewna', () => {
  const attempt = setsStep(id(9), { target: other, session }, sent), free = releasedSave(attempt);
  assert.deepEqual(settleSave(attempt, fail('sets_exist'), null), free);
  assert.equal(boundSave(free), null);
  for (const error of ['sets_exist', 'not_strength', 'not_performed']) {
    const next = settleSave(attempt, fail(error), attempt);
    assert.deepEqual([next.conflict, boundSave(next).target], [true, other], error);
  }
  assert.deepEqual(settleSave(attempt, fail('invalid_sets', 400), attempt), free);
  for (const status of [401, 403, 404]) {
    assert.equal(settleSave(attempt, fail('inny', status), null), null);
    assert.equal(settleSave(attempt, fail('inny', status), attempt), attempt);
  }
  for (const status of [408, 429, 500, 503]) assert.equal(settleSave(attempt, fail('inny', status), null), attempt);
});

test('wybór innego treningu pomija ten z odmową i nie odblokowuje szkicu przed wysłaniem', async () => {
  const context = shared(), d = await draft(unit(squat), context); d.act('confirm');
  const { sets } = d.overview(), conflict = { ...setsStep(id(9), { target: other, session }, sets), conflict: true };
  d.act('saving', conflict);
  const row = (target, saved = []) => ({ s: { id: target.slice(2) }, sets: saved }), free = row(`s:${id(8)}`), full = row(`s:${id(7)}`, [{}]);
  const choice = otherChoice(d.handle.state.save, [row(other), free, full]);
  assert.deepEqual(choice, { save: releasedSave(conflict), targets: [free, full] });
  assert.equal(boundSave(choice.save), null);
  assert.deepEqual([firstChoice([free, full]), firstChoice([full]), firstChoice([])], ['', 'new', 'new']);
  // Rezygnacja: także po odświeżeniu szkic nadal wskazuje poprzednią próbę.
  const again = await draft(unit(squat), context); again.act('undo');
  assert.deepEqual([again.handle.state.save, again.overview().sets], [{ ...conflict, done: false }, sets]);
  // Wysłanie do innego treningu wiąże szkic z nowym celem, a zgubiona odpowiedź znów go blokuje.
  const next = setsStep(choice.save.id, { target: `s:${id(8)}`, session }, sets);
  again.act('saving', settleSave(next, unknown, choice.save));
  assert.deepEqual(boundSave(again.handle.state.save), { target: `s:${id(8)}`, session, made: false });
});

test('zmiana planu nie gubi niepewnej próby ani wysłanych serii', async () => {
  const context = shared(), old = await draft(unit(squat), context);
  old.act('confirm');
  const { sets } = old.overview();
  old.act('saving', setsStep(id(9), { target: other, session }, sets));
  await draft(unit(squat, pull), context);
  const next = await draft(unit(squat, pull), context);
  next.act('forget');
  const { save } = (await draft(unit(squat, pull), context)).handle.state;
  assert.deepEqual([save.id, save.target, save.sets, save.pending, save.earlier], [id(9), other, sets, 'sets', true]);
  assert.match(saveForm(next.plan, next.overview(), [], {}, { save, today }), /Wysłane: 1 seria.*Back Squat.*Seria 1: 75 kg × 4 powt\./s);
});

test('formularz blokuje trening z seriami, a przy rozpoczętym zapisie nie daje wyboru', async () => {
  const d = await draft(unit(squat)); d.act('confirm');
  const targets = saveTargets(rowsOf([row(1), row(2)], [{ session_id: id(2), exercise_name: 'Back Squat', set_number: 1, exercise_order: 1 }]), d.plan);
  const form = (save, choice = '') => saveForm(d.plan, d.overview(), targets, { choice, date: today, status: '' }, { save, today });
  const html = form(null);
  assert.ok(html.includes(`value="${other}"`) && !html.includes(`value="s:${id(2)}"`));
  assert.match(html, /Mają już zapisane serie, więc nie można ich wybrać: /);
  assert.ok(!html.includes(' checked') && html.includes('value="new"'));
  assert.match(form(releasedSave({ id: id(9) })), /value="new"/);
  const locked = [createStep(id(9), session), createdStep(id(9), session), setsStep(id(9), { target: other, session }, sent)].map((save, i) => form(save, i ? own : 'new'));
  for (const view of locked) assert.ok(!view.includes('save-target"'));
  assert.match(locked[0], /mogła go już utworzyć.*id="save-date"/s);
  assert.match(locked[1], /Utworzony w poprzedniej próbie/);
  assert.match(locked[2], /serwer nie potwierdził zapisu.*wykonano częściowo.*Seria 1: 75 kg × 4 powt\., RPE 6,5/s);
});

test('cel, data i status wymagają świadomego wyboru', () => {
  const ask = more => saveProblem({ choice: 'new', date: today, status: 'partial', ...more }, today)?.field ?? null;
  assert.deepEqual([ask({}), ask({ choice: '' }), ask({ date: '' }), ask({ date: '2026-12-28' }), ask({ status: '' }), ask({ choice: `s:${id(1)}`, status: '' })], [null, 'choice', 'date', 'date', 'status', null]);
  assert.deepEqual(newSession({ date: today, status: 'partial' }, unit(squat)), { date: today, kind: 'lower', status: 'partial' });
});

test('żaden nieudany zapis nie wygląda jak sukces', () => {
  for (const error of ['sets_exist', 'not_strength', 'not_performed', 'session_not_found', 'request_reused']) assert.match(strengthFailure({ status: 409, body: { error } }, 'sets').text, /^Nie zapisano/, error);
  assert.match(strengthFailure(undefined, 'sets').text, /^Nie wiadomo.*Szkic zostaje/);
  assert.match(strengthFailure({ status: 500 }, 'create').text, /^Nie wiadomo/);
  assert.match(strengthFailure({ status: 400, body: { error: 'invalid_sets' } }, 'sets').text, /^Nie zapisano.*Szkic zostaje/);
  assert.equal(strengthFailure({ status: 401 }).signedOut, true);
});

test('ekran zawsze mówi, czy to szkic, czy zapisany trening', async () => {
  const d = await draft(unit(squat)), helpers = { text: value => value, date: value => value, notes: () => '', parameters: () => '', history: () => '' };
  const view = (saving, summary = true) => strengthView({ plan: d.plan, items: d.items, sections: [], back: '#planner' }, d.handle, { summary, errors: {}, open: new Set() }, { ...helpers, saving });
  d.act('confirm');
  assert.match(view(true), /Szkic lokalny, niezapisany na koncie/);
  assert.match(view(true), /strength-store/);
  d.act('saving', setsStep(id(1), { target: `s:${id(1)}`, session }, d.overview().sets));
  assert.match(view(true, false), /zapis niepotwierdzony.*Niepotwierdzony zapis.*Dokończ zapis/s);
  assert.ok(!/data-action="strength-(?:undo|reset|summary)/.test(view(true, false)));
  d.act('saving', null);
  assert.match(view(false), /nie jest jeszcze włączony na serwerze/);
  assert.ok(!view(false).includes('strength-store'));
  d.act('saving', { id: id(1), target: `s:${id(1)}`, session: { date: today, kind: 'lower', status: 'partial' }, done: true });
  const saved = view(true, false);
  assert.match(saved, /Zapisany na koncie.*Serie są zapisane: .*Pokaż zapisany trening/s);
  assert.ok(!saved.includes('niezapisany') && !saved.includes('strength-store') && !saved.includes('strength-undo'));
});
