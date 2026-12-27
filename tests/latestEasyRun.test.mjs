import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions as buildRows } from '../assets/v3-model.js';
import { analysisCoverage, fitAnalysis, fitReasons, latestEasyRun, measured, newestFirst, startTime, startedAt } from '../assets/v3-running.js';

const lap = { index: 1, seconds: 2400, distance: 6000, hr: 138, cadence: 170 };
const garmin = (id, started, extra = {}) => ({ garmin_activity_id: id, activity_type: 'running', started_at_utc: started, duration_s: 2700, distance_m: 7000, ...extra });
const report = (id, session_date, extra = {}) => ({ id, session_date, session_type: 'running', status: 'completed', ...extra });

// Biegi są spokojne, chyba że kinds mówi inaczej.
function rows({ activities = [], sessions = [], kinds = {}, ...meta } = {}) {
  const keys = [...activities.map(a => `g:${a.garmin_activity_id}`), ...sessions.map(s => `s:${s.id}`)];
  return buildRows({ activities, sessions, sets: [], runs: [] }, {
    metadata: [], fit: [], summaries: [], classifications: Object.fromEntries(keys.map(key => [key, kinds[key] ?? 'easy'])), ...meta,
  }).filter(row => row.status === 'completed');
}

test('nowszy bieg bez FIT jest ostatni, a starsza analiza pozostaje osobno', () => {
  const result = latestEasyRun(rows({
    activities: [garmin(1, '2026-12-24T17:00:00Z'), garmin(2, '2026-12-21T16:00:00Z')],
    fit: [{ garmin_activity_id: 2 }], summaries: [{ id: 2, lap }],
  }));
  assert.deepEqual([result.run.key, result.run.date, startTime(result.run)], ['g:1', '2026-12-24', '18:00']);
  assert.equal(result.run.summary?.lap, undefined);
  assert.deepEqual([result.analyzed.key, result.analyzed.date], ['g:2', '2026-12-21']);
  assert.deepEqual(result.unordered, []);
});

test('z dwóch biegów jednego dnia ostatni jest późniejszy, niezależnie od kolejności danych', () => {
  const activities = [garmin(1, '2026-12-24T06:00:00Z'), garmin(2, '2026-12-24T17:00:00Z')];
  for (const order of [activities, activities.slice().reverse()]) {
    const result = latestEasyRun(rows({ activities: order, fit: [{ garmin_activity_id: 1 }], summaries: [{ id: 1, lap }] }).reverse());
    assert.equal(result.run.key, 'g:2');
    assert.equal(result.analyzed.key, 'g:1');
    assert.deepEqual(result.unordered, []);
  }
});

test('godziny są porównywane jako czas, a nie tekst', () => {
  const runs = rows({ activities: [garmin(1, '2026-12-24T18:30:00+02:00'), garmin(2, '2026-12-24T17:00:00Z')] });
  assert.equal(latestEasyRun(runs).run.key, 'g:2');
});

test('nieznana kolejność jest stała i jawnie oznaczona', () => {
  const mixed = rows({
    activities: [garmin(1, '2026-12-24T06:00:00Z')],
    sessions: [report('m', '2026-12-24', { recorded_at: '2026-12-24T20:00:00Z' })],
  });
  for (const runs of [mixed, mixed.slice().reverse()]) {
    const result = latestEasyRun(runs);
    assert.equal(result.run.key, 'g:1');
    assert.deepEqual(result.unordered.map(row => row.key), ['s:m']);
  }
  const manual = rows({ sessions: [report('a', '2026-12-24'), report('b', '2026-12-24')] });
  assert.equal(latestEasyRun(manual).run.key, latestEasyRun(manual.slice().reverse()).run.key);
  assert.equal(latestEasyRun(manual).unordered.length, 1);
  const equal = rows({ activities: [garmin(1, '2026-12-24T06:00:00Z'), garmin(2, '2026-12-24T06:00:00Z')] });
  assert.equal(latestEasyRun(equal).unordered.length, 1);
});

test('godzina zapisania raportu i godzina z innego dnia nie są godziną biegu', () => {
  const [manual] = rows({ sessions: [report('m', '2026-12-24', { recorded_at: '2026-12-24T20:00:00Z' })] });
  assert.deepEqual([startedAt(manual), startTime(manual)], [null, '']);
  const [shifted] = rows({
    activities: [garmin(1, '2026-12-23T17:00:00Z')], sessions: [report('m', '2026-12-24', { garmin_activity_id: 1 })],
    kinds: { 'g:1': 'easy' },
  });
  assert.deepEqual([shifted.date, startTime(shifted)], ['2026-12-24', '']);
  assert.equal(startedAt({ date: '2026-12-24', a: { started_at_utc: 'błąd' } }), null);
  assert.equal(startedAt({ date: '2026-12-24', a: { started_at_utc: null } }), null);
});

test('nowszy trening innego rodzaju lub niewykonany nie zastępuje spokojnego biegu', () => {
  const runs = rows({
    activities: [garmin(1, '2026-12-25T10:00:00Z'), garmin(2, '2026-12-21T10:00:00Z')],
    sessions: [report('p', '2026-12-26', { status: 'planned' }), report('c', '2026-12-26', { status: 'cancelled' })],
    kinds: { 'g:1': 'intervals' },
  });
  assert.equal(latestEasyRun(runs).run.key, 'g:2');
  assert.deepEqual(latestEasyRun([]), { run: null, unordered: [], analyzed: null });
});

test('bieg z analizą nie wskazuje starszej analizy', () => {
  const result = latestEasyRun(rows({
    activities: [garmin(1, '2026-12-24T17:00:00Z'), garmin(2, '2026-12-21T16:00:00Z')],
    summaries: [{ id: 1, lap }, { id: 2, lap }],
  }));
  assert.equal(result.run.key, 'g:1');
  assert.equal(result.analyzed, null);
});

test('przyczyna braku analizy wynika tylko z dostępnych danych', () => {
  const activities = [garmin(1, '2026-12-24T17:00:00Z')];
  const fit = [{ garmin_activity_id: 1 }];
  const reason = meta => {
    const all = { fit: [], summaries: [], ...meta };
    return fitAnalysis(rows({ activities, ...all })[0], all);
  };
  assert.equal(reason({ fit, summaries: [{ id: 1, lap }] }), 'available');
  assert.equal(reason({ fit, summaries: [{ id: 1, lap: null }] }), 'noLap');
  assert.equal(reason({ fit }), 'noSummary');
  assert.equal(reason({}), 'noFile');
  assert.equal(reason({ fit: undefined }), 'fitError');
  assert.equal(reason({ fit, summaries: undefined }), 'summaryError');
  assert.equal(reason({ fit, summaries: [], summaryError: true }), 'summaryError');
  // Brak pliku jest pewny także przy błędzie podsumowań.
  assert.equal(reason({ summaries: undefined }), 'noFile');
  const [manual] = rows({ sessions: [report('m', '2026-12-24')] });
  assert.equal(fitAnalysis(manual, { fit: null }), 'manual');
  assert.deepEqual(Object.keys(fitReasons).sort(), ['fitError', 'manual', 'noFile', 'noLap', 'noSummary', 'summaryError']);
});

test('nieudany odczyt listy FIT starszych sesji nie jest brakiem pliku', () => {
  const meta = { fit: [{ garmin_activity_id: 2 }], summaries: [], fitGap: true };
  const [first, second] = rows({ activities: [garmin(1, '2026-12-24T17:00:00Z'), garmin(2, '2026-12-21T16:00:00Z')], ...meta });
  assert.equal(fitAnalysis(first, meta), 'fitError');
  assert.equal(fitAnalysis(second, meta), 'noSummary');
});

test('starszy bieg bez podsumowania liczy się jako sesja, a nie jako analiza', () => {
  const all = {
    activities: [garmin(1, '2026-12-24T17:00:00Z'), garmin(2, '2026-03-21T16:00:00Z'), garmin(3, '2025-11-02T16:00:00Z'), garmin(4, '2025-10-02T16:00:00Z')],
    fit: [{ garmin_activity_id: 1 }, { garmin_activity_id: 2 }], summaries: [{ id: 1, lap }],
  };
  assert.deepEqual(analysisCoverage(rows(all), all), { total: 4, analyzed: 1, missing: [['noFile', 2], ['noSummary', 1]] });
  assert.deepEqual(analysisCoverage([], all), { total: 0, analyzed: 0, missing: [] });
});

test('kolejność porównań jest chronologiczna i nie zmienia danych wejściowych', () => {
  const runs = rows({ activities: [garmin(1, '2026-12-24T06:00:00Z'), garmin(2, '2026-12-24T17:00:00Z'), garmin(3, '2026-12-20T17:00:00Z')] }).reverse();
  const before = runs.map(row => row.key);
  assert.deepEqual(newestFirst(runs).map(row => row.key), ['g:2', 'g:1', 'g:3']);
  assert.deepEqual(runs.map(row => row.key), before);
});

test('brak parametru to brak danych, a zero pozostaje zerem', () => {
  const bpm = value => `${value} bpm`;
  assert.deepEqual([null, undefined, '', 0, 138].map(value => measured(value, bpm)), ['—', '—', '—', '0 bpm', '138 bpm']);
});
