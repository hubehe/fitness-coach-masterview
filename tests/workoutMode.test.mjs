import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrescription } from '../assets/v3-prescription.js';
import { buildSchedule, summarizePeriod } from '../assets/v3-plan.js';
import { createDashboard } from '../assets/v3-state.js';
import { createWorkoutProgress, updateWorkout, workoutParameterView, workoutStagePreview, workoutStages } from '../assets/v3-workout.js';

const date = '2026-12-25';
const plan = Object.freeze({
  plan_date: date, slot: 1, kind: 'intervals', status: 'planned',
  instructions: [
    '[APH PLAN V1]', '[CEL]', 'Powtarzalność odcinków.', '[PRIORYTET]', 'Kontrola intensywności.',
    '[PARAMETRY]', 'Tempo: 4:15–4:20/km', 'Dodatkowe powtórzenia: 0',
    '[ROZGRZEWKA]', '12 min i mobilizacja.', '[CZĘŚĆ GŁÓWNA]', '4 × 3 min biegu.',
    '[CZĘŚĆ GŁÓWNA]', '4 × 3 min biegu.', '[SCHŁODZENIE]', '10 min spokojnego biegu.',
    '[DOSTOSOWANIE]', 'Zastosuj przekazany wariant.', '[WSKAZÓWKI]', 'Równe odcinki.',
    '[SPRZĘT]', 'Znaczniki.',
  ].join('\n'),
});
const parsed = parsePrescription(plan.instructions);
const empty = { active: 0, done: [] };
const accountA = 'synthetic-athlete-a';
const accountB = 'synthetic-athlete-b';

function fixture() {
  const contents = new Map();
  const storage = {
    getItem: key => contents.get(key) ?? null,
    setItem: (key, value) => contents.set(key, value),
    removeItem: key => contents.delete(key),
  };
  const store = createWorkoutProgress(() => storage);
  store.setAccount(accountA);
  return { store, storage, contents };
}

test('etapami są tylko niepuste bloki wykonawcze, w kolejności z planu V1', () => {
  const stages = workoutStages({ plan, status: 'pending' }, parsed);
  assert.deepEqual(stages.map(section => section.title), ['Rozgrzewka', 'Część główna', 'Część główna', 'Schłodzenie']);
  assert.deepEqual(stages[1], stages[2]);
  assert.notEqual(stages[1], stages[2]);
  assert.deepEqual(updateWorkout({ active: 1, done: [] }, stages.length, 'toggle'), { active: 2, done: [1] });
  assert.deepEqual(parsed.sections.find(s => s.kind === 'parameters').blocks[0].rows, [
    { label: 'Tempo', value: '4:15–4:20/km' },
    { label: 'Dodatkowe powtórzenia', value: '0' },
  ]);
  assert.equal(parsed.sections.find(s => s.kind === 'extra').text, 'Znaczniki.');
});

test('pierwsze wiersze wyróżniają różne bloki części głównej bez zmiany instrukcji', () => {
  const prescription = parsePrescription([
    '[APH PLAN V1]', '[ROZGRZEWKA]', '12 min spokojnego biegu',
    '[CZĘŚĆ GŁÓWNA]', '', '4 × 3 min biegu', 'Zachowaj rytm.',
    '[CZĘŚĆ GŁÓWNA]', '4 × 60 m przebieżki', 'Wróć marszem.',
    '[SCHŁODZENIE]', '10 min spokojnego biegu',
  ].join('\n'));
  const stages = workoutStages({ plan, status: 'pending' }, prescription);
  assert.deepEqual(stages.map(section => [section.title, workoutStagePreview(section.text)]), [
    ['Rozgrzewka', '12 min spokojnego biegu'],
    ['Część główna', '4 × 3 min biegu'],
    ['Część główna', '4 × 60 m przebieżki'],
    ['Schłodzenie', '10 min spokojnego biegu'],
  ]);
  assert.equal(stages[1].text, '4 × 3 min biegu\nZachowaj rytm.');
});

test('identyczne bloki z takim samym podglądem nadal mają odrębne pozycje', () => {
  const stages = workoutStages({ plan, status: 'pending' }, parsed);
  assert.equal(workoutStagePreview(stages[1].text), workoutStagePreview(stages[2].text));
  const second = updateWorkout(empty, stages.length, 'select', 2);
  const progress = updateWorkout(second, stages.length, 'toggle');
  assert.deepEqual(progress.done, [2]);
});

test('długi podgląd zachowuje cały pierwszy wiersz i pomija kolejne wiersze', () => {
  const longLine = 'Zażółć gęślą jaźń '.repeat(100).trimEnd();
  assert.equal(workoutStagePreview(`\n  \n${longLine}\nDalsza instrukcja.`), longLine);
});

test('kilka sekcji parametrów zachowuje nagłówki, opisy i różne przerwy w kolejności planu', () => {
  const { sections } = parsePrescription([
    '[APH PLAN V1]', '[CZĘŚĆ GŁÓWNA]', 'A — 4 × 3 min biegu', 'Zachowaj rytm.',
    '[PARAMETRY]', 'Przerwa: 2 min', '[CZĘŚĆ GŁÓWNA]', 'B — 4 × 60 m',
    '[PARAMETRY]', 'Przerwa: 90 s', '[WSKAZÓWKI]', 'Wróć marszem.',
  ].join('\n'));
  const view = workoutParameterView(sections);
  assert.equal(view.contextual, true);
  assert.deepEqual(view.sections.map(section => [section.title, section.text]), [
    ['Część główna', 'A — 4 × 3 min biegu\nZachowaj rytm.'],
    ['Parametry treningu', 'Przerwa: 2 min'],
    ['Część główna', 'B — 4 × 60 m'],
    ['Parametry treningu', 'Przerwa: 90 s'],
    ['Wskazówki', 'Wróć marszem.'],
  ]);
  assert.deepEqual(view.sections.filter(s => s.kind === 'parameters').map(s => s.blocks[0].rows[0].value), ['2 min', '90 s']);
});

test('jedna sekcja parametrów zachowuje widok globalny, a jej brak nie tworzy panelu', () => {
  const parameter = parsed.sections.find(section => section.kind === 'parameters');
  assert.deepEqual(workoutParameterView(parsed.sections), { contextual: false, sections: [parameter] });
  assert.equal(workoutParameterView(parsed.sections.filter(section => section !== parameter)), null);
});

test('tryb wymaga obsługiwanego typu, statusu oczekiwania i poprawnego etapu V1', () => {
  const onlyMain = parsePrescription('[APH PLAN V1]\n[ROZGRZEWKA]\n \n[CZĘŚĆ GŁÓWNA]\nEasy 15 min');
  for (const kind of ['easy', 'tempo', 'intervals', 'recovery', 'acceleration', 'sprints', 'cod', 'test']) {
    assert.equal(workoutStages({ plan: { ...plan, kind }, status: 'pending' }, onlyMain).length, 1, kind);
  }
  for (const status of ['completed', 'partial', 'uncertain', 'unconfirmed', 'cancelled', 'rest']) {
    assert.deepEqual(workoutStages({ plan, status }, parsed), [], status);
  }
  assert.deepEqual(workoutStages({ plan: { ...plan, kind: 'lower' }, status: 'pending' }, parsed), []);
  for (const source of ['', 'Bieg 20 min', '[APH PLAN V1]\n[PRIORYTET]\nRówne tempo', '[APH PLAN V2]\n[CZĘŚĆ GŁÓWNA]\n20 min', '[APH PLAN V1]\n[ROZGRZEWKA\n20 min']) {
    assert.deepEqual(workoutStages({ plan, status: 'pending' }, parsePrescription(source)), []);
  }
});

test('wybór nic nie zalicza, odhaczenie szuka kolejnego etapu, cofnięcie i reset przywracają etap', () => {
  const jumped = updateWorkout(empty, 4, 'select', 2);
  assert.deepEqual(jumped, { active: 2, done: [] });
  const first = updateWorkout(jumped, 4, 'toggle');
  assert.deepEqual(first, { active: 3, done: [2] });
  const second = updateWorkout(first, 4, 'toggle');
  assert.deepEqual(second, { active: 0, done: [2, 3] });
  assert.deepEqual(updateWorkout(second, 4, 'toggle', 2), { active: 2, done: [3] });
  assert.deepEqual(updateWorkout(second, 4, 'select', 4), second);
  const completed = updateWorkout({ active: 1, done: [2, 3, 0] }, 4, 'toggle');
  assert.deepEqual(completed, { active: 1, done: [2, 3, 0, 1] });
  assert.deepEqual(updateWorkout(completed, 4, 'reset'), empty);
});

test('odświeżenie zachowuje tylko indeksy dla tej samej jednostki, reset usuwa jej lokalny wpis', async () => {
  const { store, storage, contents } = fixture();
  const first = await store.open(plan, 4);
  first.update('toggle');
  const otherPlan = { ...plan, slot: 2 };
  const second = await store.open(otherPlan, 4);
  assert.deepEqual(second.state, empty);
  second.update('select', 3);
  const reloaded = createWorkoutProgress(() => storage);
  reloaded.setAccount(accountA);
  const restored = await reloaded.open({ ...plan }, 4);
  assert.deepEqual(restored.state, { active: 1, done: [0] });
  assert.deepEqual((await reloaded.open(otherPlan, 4)).state, { active: 3, done: [] });
  const serialized = [...contents.values()].join('');
  for (const sensitive of [date, accountA, 'Powtarzalność', '4:15–4:20/km']) {
    assert.ok(!serialized.includes(sensitive));
  }
  restored.update('reset');
  assert.deepEqual(restored.state, empty);
  assert.deepEqual((await reloaded.open(plan, 4)).state, empty);
  assert.deepEqual((await reloaded.open(otherPlan, 4)).state, { active: 3, done: [] });
});

test('zmiana instrukcji odrzuca poprzedni postęp, spóźnione otwarcie go nie kasuje', async () => {
  const { store } = fixture();
  const first = await store.open(plan, 4);
  first.update('toggle');
  const newer = { ...plan, instructions: plan.instructions.replace('12 min', '15 min') };
  assert.equal(await store.open(newer, 4, () => false), null);
  assert.deepEqual((await store.open(plan, 4)).state, { active: 1, done: [0] });
  const fresh = await store.open(newer, 4);
  assert.deepEqual(fresh.state, empty);
  first.update('toggle');
  assert.deepEqual(fresh.state, empty);
  assert.deepEqual((await store.open(plan, 4)).state, empty);
});

test('zmiana konta w otwartej lub odświeżonej karcie i wylogowanie usuwają poprzedni postęp', async () => {
  const { store, storage, contents } = fixture();
  const old = await store.open(plan, 4);
  old.update('toggle');
  const pending = store.open(plan, 4);
  store.setAccount(accountB);
  assert.equal(await pending, null);
  assert.deepEqual(old.state, empty);
  assert.deepEqual((await store.open(plan, 4)).state, empty);
  assert.equal(contents.size, 0);
  const other = await store.open(plan, 4);
  other.update('toggle');
  const reloaded = createWorkoutProgress(() => storage);
  reloaded.setAccount(accountA);
  assert.deepEqual((await reloaded.open(plan, 4)).state, empty);
  const current = await reloaded.open(plan, 4);
  current.update('toggle');
  reloaded.setAccount(null);
  current.update('toggle');
  assert.equal(contents.size, 0);
  assert.equal(await reloaded.open(plan, 4), null);
  reloaded.setAccount(accountA);
  assert.deepEqual((await reloaded.open(plan, 4)).state, empty);
});

test('zablokowane sessionStorage pozostawia działający postęp w pamięci bieżącej aplikacji', async () => {
  const store = createWorkoutProgress(() => { throw new Error('Zablokowany zapis'); });
  store.setAccount(accountA);
  const first = await store.open(plan, 4);
  first.update('toggle');
  assert.deepEqual((await store.open({ ...plan }, 4)).state, { active: 1, done: [0] });
  store.setAccount(null);
  store.setAccount(accountA);
  assert.deepEqual((await store.open(plan, 4)).state, empty);
});

test('odmowa API i wylogowanie usuwają postęp przez cykl dashboardu', async () => {
  const { store, contents } = fixture();
  let session = { user: { id: accountA }, access_token: 'synthetic-test' };
  let denied = false;
  const basic = { activities: [], sessions: [], sets: [], runs: [], imports: [], daily: [] };
  const meta = { metadata: [], fit: [], favorites: [], classifications: {}, summaries: [], plan: [plan] };
  const dashboard = createDashboard({
    auth: {
      getSession: async () => ({ data: { session } }),
      signOut: async () => { session = null; return {}; },
      onAuthStateChange: () => {},
    },
    request: async endpoint => new Response(JSON.stringify(endpoint.includes('-v3') ? meta : basic), { status: denied ? 403 : 200 }),
    reset() {}, render() {}, setWorkoutAccount: store.setAccount,
  });
  await dashboard.start();
  (await store.open(plan, 4)).update('toggle');
  denied = true;
  await dashboard.load();
  assert.equal(contents.size, 0);
  assert.equal(await store.open(plan, 4), null);
  denied = false;
  await dashboard.load();
  (await store.open(plan, 4)).update('toggle');
  await dashboard.logout();
  assert.equal(contents.size, 0);
  assert.equal(await store.open(plan, 4), null);
});

test('sprawdzanie sesji przy starcie zachowuje postęp do czasu potwierdzenia konta', async () => {
  const { store, storage, contents } = fixture();
  (await store.open(plan, 4)).update('toggle');
  const reloaded = createWorkoutProgress(() => storage);
  let confirmSession;
  const dashboard = createDashboard({
    auth: {
      getSession: () => new Promise(resolve => { confirmSession = resolve; }),
      onAuthStateChange: () => {},
    },
    request: async () => assert.fail('API przy braku sesji'),
    reset() {}, render() {}, setWorkoutAccount: reloaded.setAccount,
  });
  const starting = dashboard.start();
  assert.equal(contents.size, 1);
  assert.equal(await reloaded.open(plan, 4), null);
  confirmSession({ data: { session: null } });
  await starting;
  assert.equal(contents.size, 0);
});

test('odhaczenie wszystkich etapów nie zmienia rozliczenia APH-009', async () => {
  const { store } = fixture();
  const meta = { plan: [plan], metadata: [], classifications: {} };
  const before = buildSchedule(meta, [], date);
  const progress = await store.open(plan, 4);
  for (let i = 0; i < 4; i++) progress.update('toggle');
  assert.equal(progress.state.done.length, 4);
  const after = buildSchedule(meta, [], date);
  assert.deepEqual(summarizePeriod(after, date, date), summarizePeriod(before, date, date));
  assert.equal(after.entries[0].status, 'pending');
  assert.equal(plan.status, 'planned');
  assert.deepEqual(after.activities, []);
});
