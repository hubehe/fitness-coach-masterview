import { earliest } from './v3-archive.js';
import { day, local } from './v3-model.js';

// Limity pobierania po stronie API. Liczba poniżej limitu nie dowodzi, że historia jest pełna.
export const limits = { activities: 300, sessions: 150, sets: 1000, daily: 90, summaries: 20 };

const names = {
  activities: ['aktywności Garmin', 'aktywności Garmin', 'najstarsza'],
  sessions: ['raportów', 'raporty', 'najstarszy'],
  sets: ['serii', 'serie', 'najstarsza'],
  daily: ['rekordów dziennych', 'dane dzienne', 'najstarszy'],
  summaries: ['podsumowań spokojnych biegów', 'podsumowania spokojnych biegów', ''],
};

function datesOf(data, key) {
  if (key === 'activities') return data.activities.map(row => row?.started_at_utc && local(row.started_at_utc));
  if (key === 'sessions') return data.sessions.map(row => row?.session_date);
  if (key === 'daily') return data.daily.map(row => row?.calendar_date);
  if (key !== 'sets') return [];
  const reports = new Map((data.sessions ?? []).map(row => [String(row?.id), row?.session_date]));
  return data.sets.map(row => reports.get(String(row?.session_id)));
}

const inHistory = new Set(['activities', 'sessions', 'sets']);

// Każde źródło ma własny limit i własną najstarszą datę, bo nie sięgają równie daleko.
// Limit dotyczy odpowiedzi podstawowej. Historia pobrana dalej wstecz zastępuje go swoją datą.
export function sourceCoverage({ base, history, ...rest }, meta, key) {
  const source = responseCoverage(base ?? rest, meta, key);
  return inHistory.has(key) && history && history.from <= (source.oldest ?? history.from) ?
    { ...source, limited: false, oldest: history.from } : source;
}

export function responseCoverage(data, meta, key) {
  const rows = key === 'summaries' ? meta?.summaryError ? null : meta?.summaries : data?.[key];
  if (!Array.isArray(rows)) return { key, count: null, limited: false, oldest: null };
  const dates = datesOf({ ...data, [key]: rows }, key).filter(Boolean).sort();
  return { key, count: rows.length, limited: rows.length >= limits[key], oldest: dates[0] ?? null };
}

// Serie bez swojego raportu nie trafiają do wyników, więc też oznaczają niepełne pobranie.
export function setsWithoutReport({ sessions = [], sets = [] }) {
  const known = new Set(sessions.map(session => String(session?.id)));
  return sets.filter(set => !known.has(String(set?.session_id))).length;
}

export function historyIncomplete(data) {
  const whole = data.history?.from <= earliest;
  return (!whole && ['sessions', 'sets'].some(key => responseCoverage(data.base ?? data, null, key).limited)) || setsWithoutReport(data) > 0;
}

const joined = items => items.join(', ');

// Komunikaty dla wyniku, który korzysta z podanych źródeł. Bez days i from dotyczą wszystkich pobranych danych.
export function coverageNotes(data, meta, keys, { days = null, today = day(), from = days === null ? earliest : day(1 - days, today), formatDate = value => value } = {}) {
  const sources = keys.map(key => sourceCoverage(data, meta, key));
  const notes = [];
  // Dane dzienne mają jeden rekord na dobę, więc limit wpływa tylko na okres sięgający dalej niż one.
  const limited = sources.filter(source => source.limited && (source.key !== 'daily' || !source.oldest || source.oldest > from));
  if (limited.length) {
    notes.push({ warn: true, text: `Osiągnięto limit pobierania: ${joined(limited.map(({ key, count, oldest }) =>
      `${count} ${names[key][0]}${oldest && names[key][2] ? ` (${names[key][2]} z ${formatDate(oldest)})` : ''}`))}. Części danych może tu nie być.` });
  }
  if (keys.includes('sets') && setsWithoutReport(data ?? {})) {
    notes.push({ warn: true, text: 'Część pobranych serii nie ma swojego raportu, więc nie widać ich w wynikach.' });
  }
  const short = sources.filter(source => !limited.includes(source) && source.oldest && source.oldest > from);
  if (short.length) {
    notes.push({ warn: false, text: `Pobrane dane: ${joined(short.map(({ key, oldest }) => `${names[key][1]} od ${formatDate(oldest)}`))}. Wcześniejsze mogły nie zostać pobrane.` });
  }
  return notes;
}

// Stan historii dla okresu od podanej daty. Komplet wierszy z bazy nie jest kompletem pomiarów zegarka.
export function historyState(data, status, from, { formatDate = value => value } = {}) {
  const { history } = data, ready = history ? ` Komplet jest od ${formatDate(history.from)}.` : '';
  if (history && history.from <= from) {
    const notes = [`Od ${from === earliest ? 'początku' : formatDate(from)} do ${formatDate(history.to)} pobrano wszystkie treningi zapisane w bazie. Nie wiadomo, czy zegarek zapisał każdy trening.`];
    if (history.undated) notes.push(`Aktywności Garmin bez daty, których nie ma na liście: ${history.undated}.`);
    return { kind: 'complete', text: notes.join(' '), warning: [
      history.gaps.includes('metadata') && 'Nie udało się odczytać rodzaju części starszych sesji.',
      history.gaps.includes('fit') && 'Nie udało się sprawdzić, które starsze sesje mają FIT.',
    ].filter(Boolean).join(' ') };
  }
  if (status === 'unsupported') return { kind: 'unsupported', text: 'Pobieranie starszej historii nie jest jeszcze włączone na serwerze. Widzisz tylko ostatnio pobrane dane.', warning: '' };
  if (status === 'error') return { kind: 'error', text: '', warning: `Nie udało się pobrać wszystkich danych z tego okresu.${ready}` };
  return { kind: 'loading', text: `Pobieram dane z tego okresu…${ready}`, warning: '' };
}
