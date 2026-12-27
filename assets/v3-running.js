import { fmt, local, num } from './v3-model.js';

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
  if (!row.fit) return meta.fitGap ? 'fitError' : 'noFile';
  return meta.summaries == null || meta.summaryError ? 'summaryError' : 'noSummary';
}

// Ile biegów ma analizę i czego brakuje pozostałym. Bieg bez analizy nadal jest sesją.
export function analysisCoverage(runs, meta) {
  const counts = new Map();
  for (const run of runs) {
    const reason = fitAnalysis(run, meta);
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const analyzed = counts.get('available') ?? 0;
  counts.delete('available');
  return { total: runs.length, analyzed, missing: [...counts].sort((a, b) => b[1] - a[1]) };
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

// Zakres danych: jedno nazewnictwo we wszystkich widokach.
export const wholeRecord = 'Cały zapis';
export const reportedLabel = row => row.s?.source === 'manual' ? 'Wpisane ręcznie' : 'Z raportu';

// Czas i dystans z Garmina to cały zapis. Wartość uzupełniona z raportu dostaje własny podpis.
export function recordedScopes(row) {
  if (!row.a) return [{ label: reportedLabel(row), duration: row.duration, distance: row.distance }];
  const ownDuration = row.a.duration_s != null, ownDistance = row.a.distance_m != null;
  const scopes = [{
    label: wholeRecord, duration: ownDuration ? row.duration : null, distance: ownDistance ? row.distance : null,
  }];
  const reported = {
    label: reportedLabel(row), duration: ownDuration ? null : row.duration, distance: ownDistance ? null : row.distance,
  };
  if (reported.duration !== null || reported.distance !== null) scopes.push(reported);
  return scopes;
}

export function lapName(index) {
  const value = num(index);
  return Number.isInteger(value) && value >= 0 ? `Okrążenie ${value + 1}` : 'Wybrane okrążenie';
}

// Tylko zgodność z odcinkiem z raportu pozwala nazwać okrążenie częścią główną.
export const lapRole = summary => summary.quality === 'reported_segment' ? 'część główna' : 'kandydat na część główną';

export const lapScope = summary => `${lapName(summary.lap.index)} · ${lapRole(summary)}`;

// Udział liczby próbek, nie czasu. Bez próbek nie ma wyniku, a zero w zakresie jest wynikiem.
export function sampleShare(inside, valid) {
  const part = num(inside), all = num(valid);
  if (part === null || all === null || all <= 0) return null;
  return { percent: part / all * 100, count: `${fmt(part)} z ${fmt(all)} ${all === 1 ? 'próbki' : 'próbek'}` };
}

export function fragmentScope(index, from, to, max, clock) {
  return from <= 0 && to >= max ? `całe ${lapName(index).toLowerCase()}` :
    `wybrany fragment ${clock(from)}–${clock(to)}, ${lapName(index).toLowerCase()}`;
}

const pickPoint = (points, pick) => pick ? points.find(point => point.key === pick.key) ?? null : null;

// Dwa pomiary z jednego zakresu HR. Bez wyboru drugi jest najnowszy, a pierwszy poprzedza go w czasie.
// Punkty są od najstarszego. Różnica zgadza się z pokazanym tempem, dlatego powstaje po zaokrągleniu do sekundy.
export function comparePaces(points, picks = [null, null]) {
  const measuredPoints = points.filter(point => num(point.y) !== null && point.y > 0);
  if (measuredPoints.length < 2) return null;
  const wanted = picks.map(pick => pickPoint(measuredPoints, pick));
  const second = wanted[1] ?? measuredPoints.findLast(point => point !== wanted[0]);
  const others = measuredPoints.filter(point => point !== second);
  const first = wanted[0] && wanted[0] !== second ? wanted[0]
    : others.findLast(point => measuredPoints.indexOf(point) < measuredPoints.indexOf(second)) ?? others[0];
  return {
    options: measuredPoints.slice().reverse(), first, second,
    difference: Math.round(second.y) - Math.round(first.y),
    missing: picks.filter((pick, i) => pick && !wanted[i]),
  };
}

export const paceDifference = seconds => seconds === 0 ? 'To samo tempo' : `${Math.abs(seconds)} s/km ${seconds < 0 ? 'szybciej' : 'wolniej'}`;
