import { day } from './v3-model.js';
import { isReportSaved } from './v3-report.js';
import { availablePlan, hasClassificationSources, isPlanDate } from './v3-state.js';

const explicitLink = plan => Boolean(plan.linked_session_id);

// Zachowuje dotychczasowe zasady wyszukiwania. Status raportu jest oceniany osobno.
export function planMatch(plan, plans, rows) {
  if (explicitLink(plan)) {
    return rows.find(row => row.s?.id != null && String(row.s.id) === String(plan.linked_session_id)) ?? null;
  }
  if (plan.status !== 'planned') return null;
  const same = plans.filter(item =>
    item.plan_date === plan.plan_date && item.kind === plan.kind && item.status === 'planned');
  if (same.length !== 1) return null;
  const matches = rows.filter(row =>
    row.date === plan.plan_date && row.kind === plan.kind && row.s?.status === 'completed' &&
    row.s.id && row.s.source === 'user_report' && !plans.some(item => item.linked_session_id === row.s.id));
  return matches.length === 1 ? matches[0] : null;
}

export function fulfillmentStatus(plan, session, today, classificationAvailable = true) {
  if (plan.status !== 'planned') return plan.status;
  if (explicitLink(plan) || classificationAvailable) {
    // row.status z modelu może zawierać domyślne completed.
    const reported = session?.s?.status;
    if (reported === 'completed' || reported === 'partial') return reported;
  }
  if ((explicitLink(plan) && !session) ||
      (!explicitLink(plan) && !classificationAvailable && plan.plan_date <= today)) return 'uncertain';
  return plan.plan_date < today ? 'unconfirmed' : 'pending';
}

export function buildSchedule(meta, rows, today) {
  const plans = availablePlan(meta);
  const classificationAvailable = hasClassificationSources(meta);
  const references = (plans ?? []).map(plan => ({
    plan,
    session: explicitLink(plan) || classificationAvailable ? planMatch(plan, plans, rows) : null,
  }));
  const claims = new Map();
  for (const { session } of references) {
    if (session) claims.set(session.key, (claims.get(session.key) ?? 0) + 1);
  }
  const entries = references.map(({ plan, session }) => {
    // Zachowaj dostęp do powiązanych raportów. Wspólny raport nie rozlicza kilku jednostek planned.
    const ambiguous = plan.status === 'planned' && session && claims.get(session.key) > 1;
    const status = ambiguous ? 'uncertain' : fulfillmentStatus(plan, session, today, classificationAvailable);
    return { plan, session, status };
  });
  return {
    available: plans !== null,
    entries,
    activities: rows.filter(row => !claims.has(row.key)),
  };
}

// Możliwe wykonanie: wyłącznie podpowiedź na ekranie. Nie zmienia statusów, podsumowań ani zapisanych danych.
// Potrzebna jest jedna jednostka i jedna sesja danego rodzaju w tym samym dniu oraz aktywność Garmin bez raportu,
// także bez raportu zapisanego wprost przy aktywności.
export function suggestMatches(schedule, rows) {
  const suggestions = new Map(), free = new Set(schedule.activities.map(row => row.key));
  for (const entry of schedule.entries) {
    const { plan, status, session } = entry;
    if (session || explicitLink(plan) || plan.status !== 'planned' || !['pending', 'unconfirmed'].includes(status)) continue;
    if (!plan.kind || ['unknown', 'other'].includes(plan.kind)) continue;
    const units = schedule.entries.filter(item => item.plan.plan_date === plan.plan_date && item.plan.kind === plan.kind);
    const same = rows.filter(row => row.date === plan.plan_date && row.kind === plan.kind);
    const [row] = same;
    if (units.length === 1 && same.length === 1 && row.a && !row.s && !isReportSaved(row.report) && free.has(row.key)) suggestions.set(entry, row);
  }
  return suggestions;
}

export function scheduleDay(schedule, date) {
  const entries = schedule.entries.filter(entry => entry.plan.plan_date === date);
  return {
    planStatus: !schedule.available ? 'unavailable' : entries.length ? 'available' : 'empty',
    entries,
    activities: schedule.activities.filter(row => row.date === date),
    otherDayEntries: schedule.entries.filter(entry =>
      entry.session?.date === date && entry.plan.plan_date !== date),
  };
}

export function summarizePeriod(schedule, start, end) {
  if (!schedule.available) return null;
  const totals = { planned: 0, completed: 0, partial: 0, pending: 0, unconfirmed: 0, uncertain: 0, restDays: 0 };
  const restDays = new Set();
  for (const { plan, status } of schedule.entries) {
    if (plan.plan_date < start || plan.plan_date > end) continue;
    if (status === 'rest') restDays.add(plan.plan_date);
    else if (status !== 'cancelled') {
      totals.planned++;
      totals[status]++;
    }
  }
  totals.restDays = restDays.size;
  return totals;
}

function slotKey(slot) {
  if (typeof slot === 'string') return slot.trim() ? slot : null;
  return Number.isFinite(slot) ? String(slot) : null;
}

export function planHref(plan, entries) {
  const base = `#planner/${plan.plan_date}`;
  const slot = slotKey(plan.slot);
  // Pokaż dzień, jeśli dane nie identyfikują jednoznacznie jednostki.
  return slot !== null && findPlanEntry(entries, { date: plan.plan_date, slot })?.plan === plan
    ? `${base}/${encodeURIComponent(slot)}`
    : base;
}

export function parsePlanTarget(hash) {
  const match = /^planner\/([^/]+)(?:\/([^/]+))?$/.exec(hash);
  if (!match || !isPlanDate(match[1])) return null;
  try {
    return { date: match[1], slot: match[2] ? decodeURIComponent(match[2]) : null };
  } catch {
    return null;
  }
}

export function findPlanEntry(entries, target) {
  if (target?.slot == null) return null;
  const matches = entries.filter(({ plan }) =>
    plan.plan_date === target.date && slotKey(plan.slot) === target.slot);
  return matches.length === 1 ? matches[0] : null;
}

export function planPeriod(today, rolling, offset, selectedDate = null) {
  const weekday = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const base = day(rolling ? 0 : -weekday, today);
  let start = day(offset * 7, base);
  if (selectedDate && (selectedDate < start || selectedDate > day(6, start))) {
    offset = Math.floor((Date.parse(selectedDate) - Date.parse(base)) / (7 * 86400000));
    start = day(offset * 7, base);
  }
  return { start, end: day(6, start), offset };
}
