import { day } from './v3-model.js';
import { isPlanDate } from './v3-state.js';
import { activityStatusLabel } from './v3-format.js';
import { newestFirst } from './v3-running.js';

export const portion = 30;
export const customPeriod = 'custom';
export const periods = [[7, '7 dni'], [14, '14 dni'], [28, '28 dni'], [90, '90 dni'], [180, '180 dni'], [365, '365 dni'], [customPeriod, 'Własny zakres']];
export const groups = [['all', 'Wszystkie'], ['endurance', 'Biegi'], ['speed', 'Szybkość'], ['strength', 'Siła'], ['match', 'Mecze'], ['recovery', 'Mobilność / regeneracja'], ['other', 'Inne']];
export const journalDefaults = { search: '', period: 28, from: '', to: '', group: 'all', status: 'all', count: portion };

// Limity pobierania po stronie API.
const activityLimit = 300;
const reportLimit = 150;

const plain = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ł', 'l');
const groupLabels = new Map(groups);

// Szukamy tylko w nazwach i rodzaju sesji. Treść raportu nie bierze udziału w wyszukiwaniu.
function matches(row, words) {
  const text = plain([row.name, row.a?.activity_name, groupLabels.get(row.group)].filter(Boolean).join(' '));
  return words.every(word => text.includes(word));
}

const statusOrder = ['Wykonano', 'Wykonano częściowo', 'Zarejestrowano'];

// Tylko statusy obecne w danych oraz aktualny wybór.
export function statusOptions(rows, selected) {
  const labels = new Set(rows.map(activityStatusLabel));
  if (selected !== 'all') labels.add(selected);
  const rank = label => (statusOrder.indexOf(label) + 1) || statusOrder.length + 1;
  return ['all', ...[...labels].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'pl'))];
}

// Puste pole oznacza brak granicy z tej strony.
export function journalRange({ period, from, to }, today = day()) {
  if (period !== customPeriod) return { from: day(1 - period, today), to: today, error: '' };
  const error = (from && !isPlanDate(from)) || (to && !isPlanDate(to)) ? 'Podaj prawidłowe daty.'
    : !from && !to ? 'Podaj datę początkową lub końcową.'
      : from && to && from > to ? 'Data początkowa jest późniejsza niż końcowa.' : '';
  return { from, to, error };
}

export function isFiltered(settings) {
  return Boolean(settings.search.trim()) || ['period', 'group', 'status'].some(key => settings[key] !== journalDefaults[key]);
}

export function journalResult(rows, settings, today = day()) {
  const range = journalRange(settings, today);
  const words = plain(settings.search).split(/\s+/).filter(Boolean);
  const { group, status } = settings;
  const narrowed = Boolean(words.length) || group !== 'all' || status !== 'all';
  const matching = rows.filter(row => row.date && (group === 'all' || row.group === group) &&
    (status === 'all' || activityStatusLabel(row) === status) && matches(row, words));
  const found = range.error ? [] : newestFirst(matching.filter(row =>
    (!range.from || row.date >= range.from) && (!range.to || row.date <= range.to)));
  const outside = range.error || (found.length && !narrowed) ? [] : matching.filter(row => !found.includes(row));
  const dates = outside.map(row => row.date).sort();
  const reason = range.error ? 'invalid' : found.length ? '' : !rows.length ? 'noData' : narrowed ? 'noMatch' : 'emptyPeriod';
  return {
    range, reason, total: found.length, shown: found.slice(0, settings.count),
    // Pasujące sesje spoza okresu wraz z zakresem, który je obejmie.
    outside: outside.length ? {
      count: outside.length,
      from: [dates[0], range.from || dates[0]].sort()[0],
      to: [dates.at(-1), range.to || dates.at(-1)].sort()[1],
    } : null,
  };
}

// Limit dotyczy osobno aktywności i raportów. Bez limitu też nie twierdzimy, że historia jest pełna.
export function journalCoverage({ activities = [], sessions = [] }, rows) {
  const limited = [activities.length >= activityLimit && `${activityLimit} aktywności`, sessions.length >= reportLimit && `${reportLimit} raportów`].filter(Boolean);
  const dates = rows.map(row => row.date).filter(Boolean).sort();
  return { limited, oldest: dates[0] ?? null };
}

// Miesiąc z rokiem rozdziela długą listę, bo wiersz pokazuje tylko dzień i miesiąc.
export function byMonth(rows) {
  const months = [];
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    if (months.at(-1)?.month !== month) months.push({ month, rows: [] });
    months.at(-1).rows.push(row);
  }
  return months;
}
