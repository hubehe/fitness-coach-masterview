import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { buildSchedule, suggestMatches, summarizePeriod } from '../assets/v3-plan.js';
import { weeklyVolume } from '../assets/v3-weeks.js';
import { createDemo } from '../assets/v3-demo.js';

const date = '2026-12-21', today = '2026-12-23';
const unit = (values = {}) => ({ plan_date: date, slot: 1, kind: 'tempo', title: 'Bieg tempowy', status: 'planned', duration_label: '45 min', ...values });
const run = (id, values = {}) => ({ garmin_activity_id: id, activity_name: 'Bieg', activity_type: 'running', started_at_utc: `${date}T07:00:00Z`, duration_s: 2052, distance_m: 5600, ...values });
const report = (values = {}) => ({ id: 'r', session_date: date, session_type: 'running', status: 'completed', source: 'user_report', garmin_activity_id: null, ...values });

function read({ plan = [unit()], activities = [run(1)], reports = [], kinds = { 'g:1': 'tempo' }, meta = {} } = {}) {
  const data = { activities, sessions: reports, runs: [], sets: [] }, all = { metadata: [], plan, classifications: kinds, ...meta };
  const rows = sessions(data, all), schedule = buildSchedule(all, rows, today);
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

test('demo zawiera jednoznaczną podpowiedź i nie zmienia przez nią tygodniowego obciążenia', () => {
  const demo = createDemo(today), rows = sessions(demo.data, demo.meta), schedule = buildSchedule(demo.meta, rows, today);
  const before = weeklyVolume(rows, 8, { data: null, today }), found = suggestMatches(schedule, rows);
  assert.equal(found.size, 1);
  assert.deepEqual([...found.keys()].map(entry => entry.status), ['unconfirmed']);
  assert.deepEqual(weeklyVolume(rows, 8, { data: null, today }), before);
});
