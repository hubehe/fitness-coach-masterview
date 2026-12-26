import { inRange, num } from './v3-model.js';

const reported = session => ['completed', 'partial'].includes(session?.s?.status);

// Kolejność wynika wyłącznie z planu. Rodzaj i intensywność treningu nie wpływają na wybór.
export function selectToday(entries) {
  const main = entries.find(entry => entry.status === 'pending') ?? (entries.length === 1 ? entries[0] : null);
  return { main, others: entries.filter(entry => entry !== main) };
}

// Podsumowanie dnia, w którym nie ma już oczekującej jednostki.
export function daySummary(entries) {
  const counts = new Map();
  for (const { status } of entries) counts.set(status, (counts.get(status) ?? 0) + 1);
  return { complete: entries.length > 0 && counts.get('completed') === entries.length, counts: [...counts] };
}

export function unitActions({ status, session, plan }, workoutAvailable) {
  const report = session ? [{ kind: 'report', confirmed: reported(session) }] : [];
  if (status === 'pending') {
    return workoutAvailable
      ? [{ kind: 'workout', primary: true }, { kind: 'plan', label: 'Pełny plan' }, ...report]
      : [{ kind: 'plan', label: 'Zobacz plan', primary: true }, ...report];
  }
  if (status === 'rest' && !String(plan.instructions ?? '').trim()) return report;
  const main = report.map(action => ({ ...action, primary: action.confirmed && status !== 'cancelled' && status !== 'rest' }));
  return [...main, { kind: 'plan', label: 'Zobacz plan' }];
}

export function priorityText(prescription) {
  return prescription.sections.filter(section => section.kind === 'priority').map(section => section.text).join('\n');
}

export const isLongText = text => text.length > 110 || text.split('\n').filter(line => line.trim()).length > 2;

// Każdy parametr ma własną datę ostatniego pomiaru.
export function latestMeasure(daily, key) {
  let latest = null;
  for (const row of daily) {
    const value = num(row[key]);
    if (value !== null && row.calendar_date && (!latest || row.calendar_date > latest.date)) latest = { value, date: row.calendar_date };
  }
  return latest;
}

// Zapis bólu w brzmieniu raportu. Jawne zero to informacja, pusty zapis to jej brak.
export const painText = report => String(report?.pain_report ?? '').trim() || null;

const explicitZero = text => /^(ból:?\s*)?0([.,]0+)?(\s*\/\s*10)?\.?$/i.test(text);
const calendarDate = value => {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? new Date(`${value}T12:00:00Z`) : null;
  return Boolean(parsed) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

// Zaakceptowane okno: dzisiaj i 13 poprzednich dni. Wszystkie raporty najnowszego dnia zostają razem.
// Trening przerwany lub skrócony też się liczy, bo ból mógł być tego powodem.
export function recentPain(rows, today) {
  const recent = rows.filter(row => ['completed', 'partial'].includes(row.status) && painText(row.report ?? row.s) && calendarDate(row.date) && inRange(row.date, 14, today));
  if (!recent.length) return null;
  const date = recent.reduce((latest, row) => row.date > latest ? row.date : latest, '');
  const reports = recent.filter(row => row.date === date).map(row => ({ row, text: painText(row.report ?? row.s), partial: row.status === 'partial' }));
  return { date, reports, none: reports.every(report => explicitZero(report.text)) };
}
