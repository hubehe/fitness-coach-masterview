import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions as buildRows } from '../assets/v3-model.js';
import { buildSchedule, scheduleDay } from '../assets/v3-plan.js';
import { parsePrescription } from '../assets/v3-prescription.js';
import { createStrengthDrafts, strengthItems } from '../assets/v3-strength.js';
import { createWorkoutProgress, isWorkoutStarted } from '../assets/v3-workout.js';
import { daySummary, isLongText, latestMeasure, painText, priorityText, recentPain, selectToday, unitActions } from '../assets/v3-today.js';

const today = '2026-12-26';
const unit = (slot, status, extra = {}) => ({ plan: { plan_date: today, slot, kind: 'lower', instructions: 'Opis' }, status, session: null, ...extra });
const report = status => ({ key: 'r', s: { id: 'r', status } });
const kinds = actions => actions.map(({ kind, primary }) => primary ? `${kind}*` : kind);

test('główna jest pierwsza oczekująca jednostka w kolejności planu', () => {
  const warmup = unit(1, 'completed');
  const strength = unit(2, 'pending');
  const match = unit(3, 'pending', { plan: { plan_date: today, slot: 3, kind: 'match', intensity: 'Wysoka' } });
  const { main, others } = selectToday([warmup, strength, match]);
  assert.equal(main, strength);
  assert.deepEqual(others, [warmup, match]);
});

test('bez oczekującej jednostki pojedyncza zostaje główna, a kilka tworzy podsumowanie', () => {
  for (const status of ['completed', 'partial', 'uncertain', 'cancelled', 'rest']) {
    const only = unit(1, status);
    assert.deepEqual(selectToday([only]), { main: only, others: [] });
  }
  const done = [unit(1, 'completed'), unit(2, 'partial')];
  assert.deepEqual(selectToday(done), { main: null, others: done });
  assert.deepEqual(selectToday([]), { main: null, others: [] });
});

test('dzień jest wykonany tylko wtedy, gdy każda jednostka jest wykonana w całości', () => {
  assert.equal(daySummary([unit(1, 'completed'), unit(2, 'completed')]).complete, true);
  for (const status of ['partial', 'uncertain', 'unconfirmed', 'cancelled', 'rest', 'pending']) {
    assert.equal(daySummary([unit(1, 'completed'), unit(2, status)]).complete, false, status);
  }
  assert.equal(daySummary([]).complete, false);
  assert.deepEqual(daySummary([unit(1, 'completed'), unit(2, 'partial'), unit(3, 'completed')]).counts, [['completed', 2], ['partial', 1]]);
});

test('akcje wynikają ze statusu, raportu i dostępności trybu treningowego', () => {
  assert.deepEqual(kinds(unitActions(unit(1, 'pending'), true)), ['workout*', 'plan']);
  assert.deepEqual(kinds(unitActions(unit(1, 'pending'), false)), ['plan*']);
  assert.deepEqual(kinds(unitActions(unit(1, 'completed', { session: report('completed') }), false)), ['report*', 'plan']);
  assert.deepEqual(kinds(unitActions(unit(1, 'partial', { session: report('partial') }), false)), ['report*', 'plan']);
  assert.deepEqual(kinds(unitActions(unit(1, 'uncertain', { session: report('planned') }), false)), ['report', 'plan']);
  assert.deepEqual(kinds(unitActions(unit(1, 'uncertain'), false)), ['plan']);
  assert.deepEqual(kinds(unitActions(unit(1, 'cancelled'), false)), ['plan']);
});

test('tylko oczekująca jednostka może uruchomić trening', () => {
  for (const status of ['completed', 'partial', 'uncertain', 'unconfirmed', 'cancelled', 'rest']) {
    assert.ok(!kinds(unitActions(unit(1, status), true)).some(kind => kind.startsWith('workout')), status);
  }
  const rest = instructions => unit(1, 'rest', { plan: { plan_date: today, slot: 1, instructions } });
  assert.deepEqual(unitActions(rest(null), false), []);
  assert.deepEqual(kinds(unitActions(rest('Spacer'), false)), ['plan']);
});

test('scenariusz ze specyfikacji: rozruch wykonany, siła do wykonania', () => {
  const plan = [
    { plan_date: today, slot: 1, kind: 'recovery', title: 'Rozruch', status: 'planned', linked_session_id: 'r' },
    { plan_date: today, slot: 2, kind: 'lower', title: 'Siła', status: 'planned' },
  ];
  const rows = buildRows({ sessions: [{ id: 'r', session_date: today, session_type: 'recovery', status: 'completed' }], sets: [] });
  const schedule = buildSchedule({ metadata: [], fit: [], favorites: [], classifications: {}, summaries: [], plan }, rows, today);
  const { entries, activities } = scheduleDay(schedule, today);
  const { main, others } = selectToday(entries);
  assert.equal(main.plan.title, 'Siła');
  assert.deepEqual(others.map(entry => [entry.plan.title, entry.status, entry.session.s.id]), [['Rozruch', 'completed', 'r']]);
  assert.deepEqual(activities, []);
});

test('priorytet pochodzi tylko z oznaczonej sekcji', () => {
  const marked = '[APH PLAN V1]\n[CEL]\nUtrzymanie siły\n[PRIORYTET]\nKontrola zejścia\n[WSKAZÓWKI]\nOddech';
  assert.equal(priorityText(parsePrescription(marked)), 'Kontrola zejścia');
  for (const text of ['Priorytet: technika', '[APH PLAN V1]\n[CEL]\nPriorytetem jest technika', '', null]) {
    assert.equal(priorityText(parsePrescription(text)), '', String(text));
  }
  assert.equal(isLongText('Kontrola zejścia'), false);
  assert.equal(isLongText('a'.repeat(111)), true);
  assert.equal(isLongText('a\nb\nc'), true);
});

test('sen i HRV mają własne daty, a brak pomiaru nie jest zerem', () => {
  const daily = [
    { calendar_date: '2026-12-24', sleep_seconds: 27000, hrv_last_night_ms: 76 },
    { calendar_date: '2026-12-26', sleep_seconds: null, hrv_last_night_ms: 81 },
    { calendar_date: '2026-12-25', sleep_seconds: '', hrv_last_night_ms: 78 },
  ];
  assert.deepEqual(latestMeasure(daily, 'sleep_seconds'), { value: 27000, date: '2026-12-24' });
  assert.deepEqual(latestMeasure(daily, 'hrv_last_night_ms'), { value: 81, date: '2026-12-26' });
  assert.equal(latestMeasure([{ calendar_date: today, sleep_seconds: null }], 'sleep_seconds'), null);
  assert.equal(latestMeasure([], 'sleep_seconds'), null);
});

const memory = () => {
  const contents = new Map();
  let writes = 0;
  return { contents, get writes() { return writes; }, storage: () => ({
    getItem: key => contents.get(key) ?? null,
    setItem: (key, value) => { writes += 1; contents.set(key, value); },
    removeItem: key => { writes += 1; contents.delete(key); },
  }) };
};

test('rozpoznanie szkicu siłowego niczego nie zapisuje i dotyczy tylko tej jednostki i wersji', async () => {
  const instructions = '[APH PLAN V1]\n[ĆWICZENIE]\nBack squat\nSerie: 3 × 4\nCiężar: 70 kg';
  const plan = { plan_date: today, slot: 1, kind: 'lower', status: 'planned', instructions };
  const items = strengthItems({ plan, status: 'pending' }, parsePrescription(instructions));
  const disk = memory();
  const store = createStrengthDrafts(disk.storage);
  store.setAccount('synthetic-a');
  assert.equal(await isWorkoutStarted(store, plan), false);
  assert.equal(disk.contents.size, 0);
  const handle = await store.open(plan, items);
  assert.equal(await isWorkoutStarted(store, plan), false);
  handle.update('save');
  const before = [disk.writes, [...disk.contents], handle.state];
  assert.equal(await isWorkoutStarted(store, plan), true);
  assert.equal(await isWorkoutStarted(store, { ...plan, slot: 2 }), false);
  assert.equal(await isWorkoutStarted(store, { ...plan, instructions: instructions + '\n' }), false);
  assert.deepEqual([disk.writes, [...disk.contents], handle.state], before);
  store.suspend();
  assert.equal(await isWorkoutStarted(store, plan), false);
  store.setAccount('synthetic-a');
  assert.equal(await isWorkoutStarted(store, plan), true);
  store.setAccount('synthetic-b');
  assert.equal(await isWorkoutStarted(store, plan), false);
});

test('postęp biegowy jest rozpoczęty dopiero po odhaczeniu etapu', async () => {
  const plan = { plan_date: today, slot: 1, instructions: 'x' };
  const store = createWorkoutProgress(memory().storage);
  store.setAccount('synthetic-a');
  const handle = await store.open(plan, 3);
  handle.update('select', 1);
  assert.equal(await isWorkoutStarted(store, plan), false);
  handle.update('toggle', 1);
  assert.equal(await isWorkoutStarted(store, plan), true);
});

const pain = (date, pain_report, key = date, status = 'completed') => ({ key, date, status, s: { pain_report } });

test('raport bólu jest aktualny przez 14 dni kalendarzowych razem z dzisiejszym', () => {
  assert.equal(recentPain([pain('2026-12-13', 'kolano 3/10')], today).date, '2026-12-13');
  assert.equal(recentPain([pain('2026-12-12', 'kolano 3/10')], today), null);
  assert.equal(recentPain([pain('2026-12-27', 'kolano 3/10')], today), null);
  assert.equal(recentPain([pain('2025-12-20', 'kolano 3/10')], '2026-01-02').date, '2025-12-20');
});

test('jawne 0/10 różni się od braku zgłoszenia i od opisu z innymi wartościami', () => {
  for (const text of ['0/10', '0 / 10.', 'Ból: 0/10', 0]) assert.equal(recentPain([pain(today, text)], today).none, true, String(text));
  for (const text of ['0/10 rano. Po treningu 4/10', '10/10', 'Kolano 0/10, łydka sztywna']) assert.equal(recentPain([pain(today, text)], today).none, false, text);
  for (const text of [null, undefined, '', '  ']) assert.equal(recentPain([pain(today, text)], today), null);
  assert.deepEqual([painText({ pain_report: 0 }), painText({}), painText(null)], ['0', null, null]);
});

test('najnowszy dzień pokazuje wszystkie swoje raporty bez zmiany treści', () => {
  const result = recentPain([pain('2026-12-20', '5/10'), pain('2026-12-24', '0/10', 'a'), pain('2026-12-24', 'kolano 2.5/10', 'b')], today);
  assert.deepEqual([result.date, result.reports.map(item => [item.row.key, item.text]), result.none], ['2026-12-24', [['a', '0/10'], ['b', 'kolano 2.5/10']], false]);
});

test('raport bez prawidłowej daty nie jest pokazany jako aktualny', () => {
  for (const date of [null, '', '2026-12', '2026-12-2x', '2026-12-32', '24.12.2026']) assert.equal(recentPain([pain(date, '4/10')], today), null, String(date));
});

test('ból z treningu wykonanego częściowo jest pokazany i oznaczony', () => {
  const result = recentPain([pain('2026-12-23', '0/10', 'a'), pain('2026-12-25', 'kolano 5/10', 'b', 'partial')], today);
  assert.deepEqual([result.date, result.none, result.reports.map(item => [item.row.key, item.partial])], ['2026-12-25', false, [['b', true]]]);
  assert.equal(recentPain([pain('2026-12-25', '4/10')], today).reports[0].partial, false);
  assert.equal(recentPain([pain('2026-12-12', '5/10', 'b', 'partial')], today), null);
});

test('sesja zaplanowana, pominięta lub bez statusu nie jest źródłem raportu bólu', () => {
  for (const status of ['planned', 'skipped', 'cancelled', null]) assert.equal(recentPain([pain(today, '5/10', 'x', status)], today), null, String(status));
});
