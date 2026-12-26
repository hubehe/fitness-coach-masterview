import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions as buildRows } from '../assets/v3-model.js';
import { historyIncomplete } from '../assets/v3-coverage.js';
import { exerciseHistory } from '../assets/v3-history.js';
import { historyView } from '../assets/v3-strength-view.js';
import { createStrengthDrafts, parseExercise, strengthItems } from '../assets/v3-strength.js';
import { parsePrescription } from '../assets/v3-prescription.js';

const planDate = '2026-12-27';
const report = (id, session_date, extra = {}) => ({ id, session_date, session_type: 'strength', status: 'completed', ...extra });
const series = (session_id, exercise_name, ...values) => values.map(([load_kg, repetitions, rpe], index) => ({
  session_id, exercise_name, exercise_order: 1, set_number: index + 1, load_kg, repetitions, rpe,
}));
const history = (title, data) => exerciseHistory(title, buildRows(data), planDate);
const dates = result => result.sessions.map(session => session.date);
const view = (result, incomplete = false) => historyView(result, incomplete, new Set(), value => value);
const cells = html => [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].slice(1)
  .map(([, row]) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) => cell.replace(/<[^>]+>/g, '')));

const squat = {
  sessions: [report('a', '2026-12-20')],
  sets: series('a', 'Back squat', [67.5, 4, 6], [70, 4, 7], [72.5, 4, 7]),
};

test('scenariusz ze specyfikacji: data, serie, ciężar, powtórzenia, RPE i źródło', () => {
  const result = history('Back Squat', squat);
  assert.deepEqual(dates(result), ['2026-12-20']);
  const html = view(result);
  assert.deepEqual(cells(html), [['1', '67,5 kg', '4', '6'], ['2', '70 kg', '4', '7'], ['3', '72,5 kg', '4', '7']]);
  assert.match(html, /2026-12-20[\s\S]*Źródło: raport</);
  assert.ok(!html.includes('Nazwa w raporcie'));
});

test('historia obejmuje najwyżej trzy najnowsze treningi sprzed daty planu', () => {
  const days = ['2026-12-01', '2026-12-28', '2026-12-08', planDate, '2026-12-15', '2026-12-26'];
  const result = history('Back squat', {
    sessions: days.map(day => report(day, day)), sets: days.flatMap(day => series(day, 'Back squat', [70, 4, 7])),
  });
  assert.deepEqual(dates(result), ['2026-12-26', '2026-12-15', '2026-12-08']);
  assert.match(view(result), /<details[^>]*data-detail="history"><summary>Wcześniejsze treningi \(2\)/);
  assert.ok(!view(history('Back squat', squat)).includes('<details'));
});

test('dopasowanie korzysta z istniejącej normalizacji i nie łączy podobnych nazw', () => {
  const data = name => ({ sessions: [report('a', '2026-12-20')], sets: series('a', name, [50, 6, 7]) });
  for (const [plan, name] of [['Back Squat', 'Przysiad tylny'], ['Pull-up', 'Podciąganie'], ['RDL', 'Romanian Deadlift']]) {
    assert.equal(history(plan, data(name)).sessions.length, 1, plan);
  }
  for (const [plan, name] of [['Back squat', 'Front squat'], ['Back squat', 'Squat'], ['Copenhagen plank', 'Copenhagen plank long lever'],
    ['Romanian deadlift', 'Rumuński martwy ciąg'], ['Romanian deadlift', 'Deadlift'], ['Hip thrust', 'hip thrust']]) {
    assert.equal(history(plan, data(name)).sessions.length, 0, plan);
  }
  assert.match(view(history('Back squat', data('Paused back squat'))), /Nazwa w raporcie: Paused back squat/);
});

test('warianty i powtórzone ćwiczenie w jednym treningu zachowują osobne serie', () => {
  const sets = [
    ...series('a', 'Paused back squat', [60, 3, 7]).map(set => ({ ...set, exercise_order: 4 })),
    ...series('a', 'Back squat', [70, 4, 7], [75, 4, 8]),
    ...series('a', 'Back squat', [50, 8, 5]).map(set => ({ ...set, exercise_order: 6 })),
  ];
  const [session] = history('Back squat', { sessions: squat.sessions, sets }).sessions;
  assert.deepEqual(session.blocks.map(block => [block.name, block.sets.map(set => set.load_kg)]), [
    ['Back squat', [70, 75]], ['Paused back squat', [60]], ['Back squat', [50]],
  ]);
});

test('brak wartości to brak danych, jawne zero pozostaje zerem, a ciężar nie jest zaokrąglany', () => {
  const html = view(history('Back squat', {
    sessions: squat.sessions, sets: series('a', 'Back squat', [null, undefined, ''], [0, 0, 0], [71.25, 4, 6.5]),
  }));
  assert.deepEqual(cells(html), [['1', '—', '—', '—'], ['2', '0 kg', '0', '0'], ['3', '71,25 kg', '4', '6,5']]);
  assert.match(html, /„—” oznacza brak danych/);
});

test('czas i notatka pojawiają się tylko, gdy są w raporcie', () => {
  const [set] = series('a', 'Copenhagen plank', [null, null, 7]);
  const html = view(history('Copenhagen plank', {
    sessions: squat.sessions, sets: [{ ...set, duration_seconds: 20, reported_notes: 'na stronę' }],
  }));
  assert.deepEqual(cells(html)[0], ['1', '—', '20 s', '7']);
  assert.match(html, /Notatka: na stronę/);
  assert.ok(!/Czas|Notatka/.test(view(history('Back squat', squat))));
});

test('aktywność Garmin z raportem to jeden trening, także przy dwóch aktywnościach', () => {
  const activity = id => ({ garmin_activity_id: id, session_id: 'a', activity_type: 'strength_training', started_at_utc: '2026-12-20T16:00:00Z' });
  for (const activities of [[activity(1)], [activity(1), activity(2)]]) {
    const result = history('Back squat', { ...squat, sessions: [report('a', '2026-12-20', { garmin_activity_id: 1 })], activities });
    assert.equal(result.sessions.length, 1);
    assert.equal(result.sessions[0].blocks[0].sets.length, 3);
    assert.match(view(result), /raport powiązany z Garmin/);
  }
});

test('tylko zakończone sesje są historią, a częściowe są jawnie pominięte', () => {
  for (const status of ['planned', 'cancelled', 'in_progress', 'partial']) {
    const result = history('Back squat', { ...squat, sessions: [report('a', '2026-12-20', { status })] });
    assert.deepEqual(result.sessions, [], status);
    assert.equal(result.partial, status === 'partial');
    assert.equal(view(result).includes('nie obejmuje treningów wykonanych częściowo'), status === 'partial');
  }
});

test('niepełne pobranie jest pokazane, także przy braku historii', () => {
  const many = (count, make) => Array.from({ length: count }, (_, index) => make(index));
  const reports = count => many(count, id => ({ id }));
  const sets = count => many(count, () => ({ session_id: 0 }));
  assert.equal(historyIncomplete({ sessions: reports(149), sets: sets(999) }), false);
  assert.equal(historyIncomplete({ sessions: reports(150), sets: [] }), true);
  assert.equal(historyIncomplete({ sessions: reports(1), sets: sets(1000) }), true);
  assert.equal(historyIncomplete({ sessions: reports(1), sets: [{ session_id: 9 }] }), true);
  assert.equal(historyIncomplete({ sessions: [{ id: 1 }], sets: [{ session_id: '1' }] }), false);
  const none = history('Front squat', squat);
  assert.match(view(none), /Brak wcześniejszych serii tego ćwiczenia w pobranych raportach/);
  assert.ok(!view(none).includes('niepełna'));
  assert.match(view(none, true), /nie potwierdza pierwszego wykonania[\s\S]*Historia może być niepełna/);
  assert.match(view(history('Back squat', squat), true), /67,5 kg[\s\S]*Historia może być niepełna/);
});

test('ćwiczenie bez nazwy i trening bez daty nie tworzą połączeń', () => {
  assert.equal(history(parseExercise('Serie: 3 × 4').title, { sessions: squat.sessions, sets: series('a', 'Ćwiczenie', [70, 4, 7]) }), null);
  assert.equal(view(null), '');
  assert.deepEqual(history('Back squat', { ...squat, sessions: [report('a', null)] }).sessions, []);
});

test('treść raportu jest pokazana jako tekst', () => {
  const attack = '<img src=x onerror="alert(1)">';
  const [set] = series('a', `Back squat ${attack}`, [attack, attack, attack]);
  const html = view(history('Back squat', { sessions: squat.sessions, sets: [{ ...set, reported_notes: attack }] }));
  assert.ok(!html.includes('<img'));
});

test('odczyt historii nie zmienia raportów, planu ani szkicu', async () => {
  const instructions = '[APH PLAN V1]\n[ĆWICZENIE]\nBack squat\nSerie: 3 × 4\nCiężar: 72,5 kg';
  const plan = { plan_date: planDate, slot: 1, kind: 'lower', status: 'planned', instructions };
  const items = strengthItems({ plan, status: 'pending' }, parsePrescription(instructions));
  const contents = new Map();
  const store = createStrengthDrafts(() => ({
    getItem: key => contents.get(key) ?? null, setItem: (key, value) => contents.set(key, value), removeItem: key => contents.delete(key),
  }));
  store.setAccount('synthetic-a');
  const handle = await store.open(plan, items);
  handle.update('save');
  const before = [structuredClone(squat), handle.state, [...contents]];
  view(exerciseHistory(items[0].title, buildRows(squat), plan.plan_date));
  assert.deepEqual([squat, handle.state, [...contents]], before);
  assert.ok(!JSON.stringify([...contents]).includes('67,5'));
});
