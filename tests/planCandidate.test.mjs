import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { withReports } from '../assets/v3-report.js';
import { buildSchedule, suggestMatches, summarizePeriod } from '../assets/v3-plan.js';
import { weeklyVolume } from '../assets/v3-weeks.js';
import { createDemo } from '../assets/v3-demo.js';

const date = '2026-12-21', today = '2026-12-23';
const unit = (values = {}) => ({ plan_date: date, slot: 1, kind: 'tempo', title: 'Bieg tempowy', status: 'planned', duration_label: '45 min', ...values });
const run = (id, values = {}) => ({ garmin_activity_id: id, activity_name: 'Bieg', activity_type: 'running', started_at_utc: `${date}T07:00:00Z`, duration_s: 2052, distance_m: 5600, ...values });
const report = (values = {}) => ({ id: 'r', session_date: date, session_type: 'running', status: 'completed', source: 'user_report', garmin_activity_id: null, ...values });

function read({ plan = [unit()], activities = [run(1)], reports = [], kinds = { 'g:1': 'tempo' }, meta = {}, sent } = {}) {
  const data = { activities, sessions: reports, runs: [], sets: [] }, all = { metadata: [], plan, classifications: kinds, ...meta };
  const rows = withReports(sessions(data, all), sent, 't1'), schedule = buildSchedule(all, rows, today);
  return { rows, schedule, found: [...suggestMatches(schedule, rows)].map(([entry, row]) => [entry.plan.title, row.key]) };
}

test('jedna jednostka i jedna aktywność tego samego rodzaju w tym samym dniu dają podpowiedź', () => {
  const { found, schedule, rows } = read();
  assert.deepEqual(found, [['Bieg tempowy', 'g:1']]);
  // Rozliczenie, podsumowanie i lista aktywności pozostają takie, jak przed podpowiedzią.
  assert.equal(schedule.entries[0].status, 'unconfirmed');
  assert.equal(schedule.entries[0].session, null);
  assert.deepEqual(summarizePeriod(schedule, date, '2026-12-27'), { planned: 1, completed: 0, partial: 0, pending: 0, unconfirmed: 1, uncertain: 0, restDays: 0 });
  assert.deepEqual(schedule.activities.map(row => row.key), ['g:1']);
  assert.equal(rows.length, 1);
});

test('podpowiedź działa też dla dzisiejszej jednostki', () => {
  const { found, schedule } = read({ plan: [unit({ plan_date: today })], activities: [run(1, { started_at_utc: `${today}T07:00:00Z` })] });
  assert.equal(found.length, 1);
  assert.equal(schedule.entries[0].status, 'pending');
});

const none = {
  'dwie aktywności tego rodzaju': { activities: [run(1), run(2)], kinds: { 'g:1': 'tempo', 'g:2': 'tempo' } },
  'dwie jednostki tego rodzaju': { plan: [unit(), unit({ slot: 2 })] },
  'inny dzień lokalny': { activities: [run(1, { started_at_utc: `${date}T23:30:00Z` })] },
  'brak klasyfikacji mimo nazwy': { activities: [run(1, { activity_name: 'Bieg tempowy' })], kinds: {} },
  'inny rodzaj': { kinds: { 'g:1': 'easy' } },
  'jednostka odwołana': { plan: [unit({ status: 'cancelled' })] },
  'dzień odpoczynku': { plan: [unit({ status: 'rest' })] },
  'rodzaj ogólny': { plan: [unit({ kind: 'other' })], kinds: { 'g:1': 'other' } },
  'raport o statusie bez rozliczenia': { reports: [report({ garmin_activity_id: 1, status: 'partial' })] },
  'sam raport bez aktywności': { activities: [], reports: [report({ status: 'partial' })], kinds: { 's:r': 'tempo' } },
  'plan z własnym powiązaniem': { plan: [unit({ linked_session_id: 'brak' })] },
  'aktywność przypisana do innej jednostki': { plan: [unit(), unit({ plan_date: '2026-12-22', linked_session_id: 'r' })], reports: [report({ garmin_activity_id: 1 })] },
  'niedostępna klasyfikacja': { meta: { metadata: null } },
  'niedostępny plan': { meta: { plan: null, planError: true } },
};
for (const [name, input] of Object.entries(none)) test(`bez podpowiedzi: ${name}`, () => assert.deepEqual(read(input).found, []));

test('jawne powiązanie z sesją z innego dnia zostawia aktywność zajętą', () => {
  const { found, schedule } = read({ plan: [unit({ plan_date: '2026-12-20', linked_session_id: 'r' }), unit()], reports: [report({ garmin_activity_id: 1 })] });
  assert.equal(schedule.entries[0].session.key, 'g:1');
  assert.deepEqual(found, []);
});

const empty = { session_rpe: null, pain_level: null, pain_location: null, notes: null };
const saved = (values, version = 3) => ({ values: { ...empty, ...values }, pain_report: null, saved_at: version ? `${date}T19:00:00Z` : null, version, history: [] });
const reported = {
  'pobrany z serwera': { activities: [run(1, { report: saved({ session_rpe: 5 }) })] },
  'zapisany przed chwilą w aplikacji': { sent: new Map([['g:1', { report: saved({ session_rpe: 5 }), fetched: 't1' }]]) },
  'zapisany w aplikacji, gdy serwer zwraca jeszcze pusty': { activities: [run(1, { report: saved({}, 0) })], sent: new Map([['g:1', { report: saved({ session_rpe: 5 }), fetched: 't0' }]]) },
  'z jawnym zerem bólu': { activities: [run(1, { report: saved({ pain_level: 0 }) })] },
  'z samą notatką': { activities: [run(1, { report: saved({ notes: 'Równe tempo' }) })] },
  'z polami wyczyszczonymi po korekcie': { activities: [run(1, { report: saved({}) })] },
};
for (const [name, input] of Object.entries(reported)) test(`bez podpowiedzi: raport przy aktywności ${name}`, () => {
  const { found, schedule, rows } = read(input);
  assert(!rows[0].s);
  assert.equal(rows[0].source, 'Garmin + raport');
  assert.deepEqual(found, []);
  // Aktywność zostaje na liście, a jednostka zachowuje swoje rozliczenie i rodzaj.
  assert.deepEqual(schedule.activities.map(row => [row.key, row.kind]), [['g:1', 'tempo']]);
  assert.equal(schedule.entries[0].status, 'unconfirmed');
});

test('domyślny pusty raport z serwera nie blokuje podpowiedzi', () => {
  assert.deepEqual(read({ activities: [run(1, { report: saved({}, 0) })] }).found, [['Bieg tempowy', 'g:1']]);
});

test('raport innej aktywności z tego dnia nie blokuje podpowiedzi', () => {
  const { found } = read({ activities: [run(1), run(2, { report: saved({ session_rpe: 5 }) })], kinds: { 'g:1': 'tempo', 'g:2': 'easy' } });
  assert.deepEqual(found, [['Bieg tempowy', 'g:1']]);
});

test('demo zawiera jednoznaczną podpowiedź i nie zmienia przez nią tygodniowego obciążenia', () => {
  const demo = createDemo(today), rows = sessions(demo.data, demo.meta), schedule = buildSchedule(demo.meta, rows, today);
  const before = weeklyVolume(rows, 8, { data: null, today }), found = suggestMatches(schedule, rows);
  assert.equal(found.size, 1);
  assert.deepEqual([...found.keys()].map(entry => entry.status), ['unconfirmed']);
  assert.deepEqual(weeklyVolume(rows, 8, { data: null, today }), before);
});
