import test from 'node:test';
import assert from 'node:assert/strict';
import { local, sessions } from '../assets/v3-model.js';
import {
  buildSchedule, fulfillmentStatus, summarizePeriod, scheduleDay, planMatch,
  planHref, parsePlanTarget, findPlanEntry, planPeriod,
} from '../assets/v3-plan.js';

const today = '2026-12-23';
const weekStart = '2026-12-21';
const weekEnd = '2026-12-27';
const plan = (slot, status = 'planned', date = today, values = {}) =>
  ({ plan_date: date, slot, kind: 'strength', status, ...values });
const report = (id, status, date = today, values = {}) => ({
  id, status, session_date: date, source: 'user_report', session_type: 'strength', ...values,
});
const meta = (plan, values = {}) => ({ plan, metadata: [], classifications: {}, ...values });

function schedule(plans, reports = [], activities = [], extensions = {}) {
  const sources = meta(plans, extensions);
  return buildSchedule(sources, sessions({ sessions: reports, activities }, sources), today);
}

test('tydzień akceptacyjny rozlicza 6 jednostek jako 2 pełne, 2 częściowe, 1 przyszłą i 1 bez potwierdzenia', () => {
  const result = schedule([
    plan(1, 'completed'), plan(2, 'completed'), plan(3, 'partial', today, { linked_session_id: 'p1' }),
    plan(4, 'partial', today, { linked_session_id: 'p2' }), plan(1, 'planned', '2026-12-24'),
    plan(1, 'planned', '2026-12-21'), plan(5, 'cancelled'), plan(1, 'rest', '2026-12-26'),
  ], [report('p1', 'partial'), report('p2', 'partial'), report('additional', 'completed')]);
  const totals = summarizePeriod(result, weekStart, weekEnd);
  assert.deepEqual(totals, {
    planned: 6, completed: 2, partial: 2, pending: 1, unconfirmed: 1, uncertain: 0, restDays: 1,
  });
  assert.equal(totals.completed + totals.partial + totals.pending + totals.unconfirmed, totals.planned);
  assert.deepEqual(scheduleDay(result, today).activities.map(row => row.s.id), ['additional']);
  assert.deepEqual(scheduleDay(result, today).entries.map(entry => entry.status),
    ['completed', 'completed', 'partial', 'partial', 'cancelled']);
});

test('końcowe statusy planu zachowują pierwszeństwo, również bez raportu', () => {
  const row = { status: 'completed', s: report('r', 'completed') };
  for (const status of ['partial', 'completed', 'rest', 'cancelled']) {
    assert.equal(fulfillmentStatus(plan(1, status), null, today), status);
    assert.equal(fulfillmentStatus(plan(1, status, today, { linked_session_id: 'r' }), row, today), status);
  }
  assert.equal(fulfillmentStatus(plan(1, 'completed'), { s: report('r', 'partial') }, today), 'completed');
});

test('planned odzyskuje jawny status completed albo partial z powiązanego raportu', () => {
  for (const status of ['completed', 'partial']) {
    const linked = schedule([plan(1, 'planned', today, { linked_session_id: 'r' })], [report('r', status)]);
    assert.equal(linked.entries[0].status, status);
    assert.equal(linked.entries[0].session.s.id, 'r');
    assert.equal(linked.activities.length, 0);
  }
  const inferred = schedule([plan(1)], [report('r', 'completed')]);
  assert.equal(inferred.entries[0].status, 'completed');
  assert.equal(inferred.entries[0].session.s.id, 'r');
  const unlinkedPartial = schedule([plan(1)], [report('r', 'partial')]);
  assert.equal(unlinkedPartial.entries[0].status, 'pending');
  assert.equal(unlinkedPartial.entries[0].session, null);
  assert.equal(unlinkedPartial.activities.length, 1);
});

test('Garmin i domyślne completed modelu nie potwierdzają wykonania planu', () => {
  const activity = {
    garmin_activity_id: 7, activity_type: 'strength_training', started_at_utc: today+'T10:00:00Z',
  };
  const withoutReport = schedule([plan(1)], [], [activity]);
  assert.equal(withoutReport.activities[0].status, 'completed');
  assert.equal(withoutReport.entries[0].status, 'pending');
  const implicit = schedule([plan(1)], [report('r', undefined, today, { garmin_activity_id: 7 })], [activity]);
  assert.equal(implicit.entries[0].session, null);
  assert.equal(implicit.entries[0].status, 'pending');
  assert.equal(implicit.activities.length, 1);
  assert.equal(implicit.activities[0].status, 'completed');
  assert.equal(implicit.activities[0].s.status, undefined);
  const linked = schedule([plan(1, 'planned', today, { linked_session_id: 'r' })],
    [report('r', undefined, today, { garmin_activity_id: 7 })], [activity]);
  assert.equal(linked.entries[0].status, 'pending');
});

test('raport bez statusu nie blokuje dopasowania jedynego jawnie ukończonego raportu', () => {
  const result = schedule([plan(1)], [report('missing', undefined), report('confirmed', 'completed')]);
  assert.equal(result.entries[0].session?.s.id, 'confirmed');
  assert.equal(result.entries[0].status, 'completed');
  assert.equal(summarizePeriod(result, weekStart, weekEnd).completed, 1);
  assert.deepEqual(result.activities.map(row => row.s.id), ['missing']);
});

test('niejednoznaczne powiązania i różne rodzaje tego samego dnia nie łączą pozycji', () => {
  const plans = [plan(1), plan(2)];
  const rows = sessions({ sessions: [report('r', 'completed')] });
  assert.equal(planMatch(plans[0], plans, rows), null);
  assert.equal(schedule(plans, [report('r', 'completed')]).activities.length, 1);
  assert.equal(schedule([plan(1)], [report('a', 'completed'), report('b', 'completed')]).entries[0].session, null);
  assert.equal(schedule([plan(1)], [report('r', 'completed', today, { session_type: 'mobility' })]).entries[0].session, null);
  const claimed = [plan(1, 'completed', today, { linked_session_id: 'r' }), plan(2)];
  assert.equal(planMatch(claimed[1], claimed, rows), null);
});

test('powiązanie poza datą planu zachowuje jeden wpis planu i datę wykonanego raportu', () => {
  const next = '2026-12-24';
  const result = schedule([plan(1, 'completed', today, { linked_session_id: 'r' })], [report('r', 'completed', next)]);
  assert.equal(result.activities.length, 0);
  assert.equal(scheduleDay(result, today).entries[0].session.date, next);
  assert.equal(scheduleDay(result, next).otherDayEntries.length, 1);
});

test('dzisiaj i jutro są do wykonania, a wczoraj pozostaje bez potwierdzenia według daty warszawskiej', () => {
  const before = local(Date.parse('2026-12-22T22:59:59Z'));
  const after = local(Date.parse('2026-12-22T23:00:00Z'));
  assert.equal(before, '2026-12-22');
  assert.equal(after, today);
  const yesterday = plan(1, 'planned', before);
  assert.equal(fulfillmentStatus(yesterday, null, before), 'pending');
  assert.equal(fulfillmentStatus(yesterday, null, after), 'unconfirmed');
  assert.equal(fulfillmentStatus(plan(1), null, after), 'pending');
  assert.equal(fulfillmentStatus(plan(1, 'planned', '2026-12-24'), null, after), 'pending');
});

test('pusty dostępny plan różni się od błędu i oba zachowują historię', () => {
  for (const [result, expected] of [
    [schedule([], [report('r', 'completed')]), 'empty'],
    [schedule(undefined, [report('r', 'completed')]), 'unavailable'],
    [schedule([{}], [report('r', 'completed')]), 'unavailable'],
    [schedule([plan(1)], [report('r', 'completed')], [], { planError: true }), 'unavailable'],
  ]) {
    assert.equal(scheduleDay(result, today).planStatus, expected);
    assert.equal(scheduleDay(result, today).activities.length, 1);
    const totals = summarizePeriod(result, weekStart, weekEnd);
    if (expected === 'unavailable') assert.equal(totals, null);
    else assert.equal(totals.planned, 0);
  }
});

test('niepełna klasyfikacja lub niewczytany powiązany raport nie tworzą zaległości', () => {
  const missing = schedule([plan(1, 'planned', weekStart), plan(1, 'planned', today, { linked_session_id: 'r' })]);
  assert.deepEqual(missing.entries.map(entry => entry.status), ['unconfirmed', 'uncertain']);
  const partial = schedule([
    plan(1, 'planned', weekStart), plan(1, 'completed', today, { linked_session_id: 'r' }),
    plan(2, 'planned', today, { linked_session_id: 'p' }), plan(1, 'planned', '2026-12-24'),
  ], [report('r', 'completed'), report('p', 'partial')], [], { classifications: undefined });
  assert.deepEqual(partial.entries.map(entry => entry.status), ['uncertain', 'completed', 'partial', 'pending']);
  assert.equal(summarizePeriod(partial, weekStart, weekEnd).unconfirmed, 0);
  assert.equal(summarizePeriod(partial, weekStart, weekEnd).uncertain, 1);
});

test('tydzień samego odpoczynku ma zerową liczbę jednostek i liczy daty odpoczynku', () => {
  const rest = schedule([plan(1, 'rest'), plan(2, 'rest'), plan(1, 'rest', '2026-12-24')]);
  assert.deepEqual(summarizePeriod(rest, weekStart, weekEnd), {
    planned: 0, completed: 0, partial: 0, pending: 0, unconfirmed: 0, uncertain: 0, restDays: 2,
  });
});

test('link do jednostki rozróżnia ten sam dzień, różne sloty i znaki w slocie', () => {
  const result = schedule([plan(1), plan('wieczór/1'), plan(1, 'planned', '2026-12-24')]);
  const entries = result.entries;
  for (const entry of entries) {
    const href = planHref(entry.plan, entries);
    assert.equal(findPlanEntry(entries, parsePlanTarget(href.slice(1))), entry);
  }
  assert.equal(parsePlanTarget('planner/2026-02-30/1'), null);
  assert.equal(parsePlanTarget('planner/2026-12-23/%Z'), null);
  const duplicates = schedule([plan(1), plan(1)]).entries;
  assert.equal(planHref(duplicates[0].plan, duplicates), '#planner/2026-12-23');
  assert.equal(findPlanEntry(duplicates, { date: today, slot: '1' }), null);
  const noSlot = schedule([plan(undefined)]).entries;
  assert.equal(planHref(noSlot[0].plan, noSlot), '#planner/2026-12-23');
});

test('tydzień kalendarzowy i najbliższe 7 dni mają własne zakresy, również przy linku poza bieżącym tygodniem', () => {
  assert.deepEqual(planPeriod(today, false, 0), { start: weekStart, end: weekEnd, offset: 0 });
  assert.deepEqual(planPeriod(today, true, 0), { start: today, end: '2026-12-29', offset: 0 });
  assert.deepEqual(planPeriod(today, false, 0, '2027-01-02'),
    { start: '2026-12-28', end: '2027-01-03', offset: 1 });
  const result = schedule([plan(1, 'planned', weekStart),plan(1, 'planned', '2026-12-29')]);
  const rolling = planPeriod(today, true, 0);
  assert.equal(summarizePeriod(result, rolling.start, rolling.end).pending, 1);
  assert.equal(summarizePeriod(result, rolling.start, rolling.end).unconfirmed, 0);
});

test('powtórzony jawny link zachowuje dostęp do raportu bez podwójnego zaliczenia', () => {
  const result = schedule([
    plan(1, 'completed', today, { linked_session_id: 'r' }),
    plan(2, 'planned', today, { linked_session_id: 'r' }),
  ], [report('r', 'completed')]);
  assert.deepEqual(result.entries.map(entry => entry.status), ['completed', 'uncertain']);
  assert.ok(result.entries.every(entry => entry.session.s.id === 'r'));
  assert.equal(result.activities.length, 0);
  assert.equal(summarizePeriod(result, weekStart, weekEnd).completed, 1);
});
