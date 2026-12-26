import { local, num } from './v3-model.js';

// Godzinę rozpoczęcia zna tylko Garmin. Raport ma jedynie czas zapisania, więc nie służy za godzinę biegu.
export function startedAt(row) {
  const started = row.a?.started_at_utc;
  const time = started ? Date.parse(started) : NaN;
  return Number.isFinite(time) && local(started) === row.date ? time : null;
}

export function startTime(row) {
  const time = startedAt(row);
  return time === null ? '' : new Date(time).toLocaleTimeString('pl-PL', {
    timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit',
  });
}

const descending = (a, b) => a < b ? 1 : a > b ? -1 : 0;

// Od najnowszego. W obrębie dnia najpierw znane godziny, dalej stała kolejność bez znaczenia treningowego.
export function newestFirst(runs) {
  return runs.slice().sort((a, b) =>
    descending(a.date, b.date) ||
    descending(startedAt(a) ?? -Infinity, startedAt(b) ?? -Infinity) ||
    descending(String(a.s?.recorded_at ?? ''), String(b.s?.recorded_at ?? '')) ||
    descending(a.key, b.key));
}

// Najpierw wybór biegu, dopiero potem sprawdzenie analizy.
export function latestEasyRun(runs) {
  const easy = newestFirst(runs.filter(row => row.kind === 'easy'));
  const run = easy[0] ?? null;
  if (!run) return { run, unordered: [], analyzed: null };
  const time = startedAt(run);
  return {
    run,
    // Biegi z tego samego dnia, które mogły odbyć się później.
    unordered: easy.slice(1).filter(other => {
      const otherTime = startedAt(other);
      return other.date === run.date && (time === null || otherTime === null || otherTime === time);
    }),
    analyzed: run.summary?.lap ? null : easy.find(other => other.summary?.lap) ?? null,
  };
}

// Podaje tylko przyczynę, którą potwierdzają dane.
export function fitAnalysis(row, meta) {
  if (row.summary?.lap) return 'available';
  if (row.summary) return 'noLap';
  if (!row.a) return 'manual';
  if (meta.fit == null) return 'fitError';
  if (!row.fit) return 'noFile';
  return meta.summaries == null || meta.summaryError ? 'summaryError' : 'noSummary';
}

export const fitReasons = {
  manual: ['tylko raport, brak FIT', 'Bieg jest zapisany tylko w raporcie. Nie ma powiązanej aktywności Garmin ani pliku FIT.'],
  noFile: ['brak pliku FIT', 'W pobranych danych nie ma pliku FIT powiązanego z tym biegiem.'],
  noSummary: ['brak podsumowania FIT', 'Plik FIT jest dostępny, ale w pobranych danych nie ma jego podsumowania.'],
  noLap: ['brak okrążenia FIT', 'Podsumowanie FIT jest dostępne, ale nie zawiera odpowiedniego okrążenia.'],
  fitError: ['błąd odczytu FIT', 'Nie udało się pobrać informacji o plikach FIT. Nie wiadomo, czy ten bieg ma analizę.'],
  summaryError: ['błąd odczytu FIT', 'Plik FIT jest dostępny, ale nie udało się pobrać podsumowań.'],
};

export const measured = (value, format) => num(value) === null ? '—' : format(num(value));
