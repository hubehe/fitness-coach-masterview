import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { briefSource, environmentOf, hrLimit, lapRoles, mainPart, partGaps, partReasons, provenance, summaryLimit, trendCoverage, unsortedRuns } from '../assets/v3-main-part.js';
import { comparePair } from '../assets/v3-run-pair.js';
import { runHeadline, coverageText, firstToLast, historyTable, segmentCharts, partMetrics, segmentsTable, summaryMetrics, trendPoints, watchNote } from '../assets/v3-run-view.js';
import { sameShape, shapeGroups } from '../assets/v3-run-structure.js';
import { hrCurve, hrLines, phasesTable, phaseSummary, repetitions, repetitionsTable, repetitionView } from '../assets/v3-run-intervals.js';
import { halves } from '../assets/v3-run-fit.js';
import { measureSegment } from '../assets/v3-segments.js';

const lap = { index: 1, seconds: 1800, distance: 5500, hr: 141, cadence: 168 };
const activity = (id, day, extra = {}) => ({ garmin_activity_id: id, activity_name: 'Bieg', activity_type: 'running', started_at_utc: `2026-12-${day}T06:00:00Z`, duration_s: 2640, distance_m: 7400, average_hr_bpm: 132, ...extra });
const summary = (id, extra = {}) => ({ id, quality: 'reported_segment', lapCount: 3, lap, timeInRange: { valid: 1800 }, ...extra });
function build(activities, summaries = [], { sessions: reports = [], kinds = {}, ...meta } = {}) {
  const keys = [...activities.map(a => `g:${a.garmin_activity_id}`), ...reports.map(s => `s:${s.id}`)];
  const all = { metadata: [], fit: activities.map(({ garmin_activity_id }) => ({ garmin_activity_id })), summaries, classifications: Object.fromEntries(keys.map(key => [key, kinds[key] ?? 'easy'])), ...meta };
  return { rows: sessions({ activities, sessions: reports, sets: [], runs: [] }, all), meta: all };
}
const one = (a, s, more) => { const { rows, meta } = build([activity(1, 20, a)], s === null ? [] : [summary(1, s)], more); return mainPart(rows[0], meta); };

test('potwierdzone okrążenie daje wartości części głównej, a nie całego zapisu', () => {
  const part = one({}, {});
  assert.deepEqual([part.status, part.name, part.values.seconds.value, part.values.distance.value, part.values.hr.value], ['confirmed', 'Okrążenie 2', 1800, 5500, 141]);
  assert.equal(Math.round(part.values.pace.value), 327);
  assert.deepEqual([part.values.pace.origin, part.values.distance.origin, part.values.hr.origin], ['computed', 'measured', 'measured']);
  assert.equal(briefSource(part), 'Garmin');
  assert.equal(provenance(part), 'Dystans: zmierzone (Garmin) · Tempo: wyliczone (czas i dystans Garmin) · HR: zmierzone (Garmin)');
});

test('kandydat i zapis z jednym okrążeniem pozostają poza trendem', () => {
  assert.deepEqual([one({}, { quality: 'candidate' }).status, one({}, { quality: 'candidate' }).reason], ['candidate', 'unconfirmed']);
  // Raport zgodny z jedynym okrążeniem to zgodność z całym zapisem, a nie dowód zakresu części głównej.
  assert.deepEqual([one({}, { lapCount: 1 }).status, one({}, { lapCount: 1 }).reason], ['candidate', 'singleLap']);
});

test('dystans zegarka na bieżni jest szacunkiem', () => {
  const part = one({ activity_type: 'treadmill_running' }, {});
  assert.deepEqual([part.environment, part.values.distance.origin, part.values.pace.origin, part.values.hr.origin], ['treadmill', 'estimated', 'estimated', 'measured']);
});

test('środowisko wynika tylko z typu aktywności', () => {
  const of = type => environmentOf({ a: type && { activity_type: type } });
  for (const type of ['running', 'track_running', 'trail_running']) assert.equal(of(type), 'outdoor');
  for (const type of [null, 'indoor_running', 'virtual_run', undefined]) assert.equal(of(type), 'unknown');
});

test('brak pomiaru to brak, a nie zero', () => {
  const part = one({}, { lap: { ...lap, hr: null, distance: 0 } });
  assert.deepEqual([part.status, part.values.hr.value, part.values.pace.value, part.values.distance.value], ['confirmed', null, null, 0]);
  assert.match(provenance(part), /Tempo: brak pomiaru · HR: brak pomiaru/);
});

test('przyczyna pominięcia wynika z danych', () => {
  assert.equal(one({}, null).reason, 'noSummary');
  assert.equal(one({}, null, { kinds: { 'g:1': 'tempo' } }).reason, 'noScope');
  assert.equal(one({}, null, { fit: [] }).reason, 'noFile');
  assert.equal(one({}, null, { fit: null }).reason, 'fitError');
  assert.equal(one({}, { lap: null }).reason, 'noLap');
  const { rows, meta } = build([], [], { sessions: [{ id: 'm', session_date: '2026-12-20', session_type: 'running', status: 'completed' }] });
  assert.equal(mainPart(rows[0], meta).reason, 'manual');
  for (const reason of ['manual', 'noFile', 'noSummary', 'noLap', 'fitError', 'summaryError', 'unconfirmed', 'singleLap', 'noScope']) assert.equal(partReasons[reason].length, 2);
});

const mixed = build([activity(1, 20), activity(2, 18), activity(3, 16, { activity_type: 'treadmill_running' }), activity(4, 14)],
  [summary(1), summary(2, { quality: 'candidate' }), summary(3, { lap: { ...lap, hr: null } })]);

test('każda sesja jest liczona raz i żadna nie znika z historii', () => {
  assert.deepEqual(trendCoverage(mixed.rows, mixed.meta), { total: 4, included: 2, excluded: [['unconfirmed', 1], ['noSummary', 1]] });
  const table = historyTable(mixed.rows, mixed.meta, { link: r => r.key });
  for (const key of ['g:1', 'g:2', 'g:3', 'g:4']) assert(table.includes(key));
  assert.match(table, /Poza trendem: część główna bez potwierdzenia/);
  assert.match(coverageText(mixed.rows, mixed.meta), /treningi: <strong>4<[\s\S]*główną: <strong>2<[\s\S]*część główna bez potwierdzenia \(1\)<[\s\S]*brak podsumowania FIT \(1\)</);
  assert.equal(coverageText([], mixed.meta), '');
});

test('trend ma tylko potwierdzone części główne z pochodzeniem punktu', () => {
  const points = trendPoints(mixed.rows, mixed.meta, { metric: 'hr', href: r => `#${r.key}` });
  assert.deepEqual(points.map(p => [p.key, p.y, p.href]), [['g:1', 141, '#g:1'], ['g:3', null, '#g:3']]);
  assert.match(points[1].source, /^Okrążenie 2 · Tempo: szacunek zegarka · HR: brak pomiaru$/);
});

// Zakres i korekty z raportu. Zegarek: 40 min, 4,5 km, HR 140 w okrążeniu 2.
const measured = { seconds: 2400, distance: 4500, hr: 140, maxHr: 150, cadence: 166, hrSeconds: 2400, gap: 0, invalid: false };
const scoped = (segment, { corrections = {}, a = { activity_type: 'treadmill_running' }, activities, ...main } = {}) => {
  const session = { id: 's1', session_date: '2026-12-20', session_type: 'running', status: 'completed', garmin_activity_id: main.activity_id === null ? null : 1 };
  const scope = { session_id: 's1', activity_id: '1', confirmed: true, environment: 'treadmill', unmeasured: null, corrections, segments: [{ role: 'work', lap: 1, measured, ...segment }], ...main };
  const { rows, meta } = build(activities ?? (main.activity_id === null ? [] : [activity(1, 20, a)]), [], { sessions: [session], main_parts: [scope], kinds: {} });
  return { row: rows[0], rows, meta, part: mainPart(rows[0], meta) };
};
const numbers = ({ values }) => ['seconds', 'distance', 'pace', 'hr'].map(key => values[key].value === null ? null : Math.round(values[key].value));

test('9 km/h z bieżni przez 40 min: tempo i dystans z raportu, tętno z FIT', () => {
  const { part, rows, meta } = scoped({ speed_kmh: 9 });
  assert.deepEqual([part.status, ...numbers(part)], ['confirmed', 2400, 6000, 400, 140]);
  assert.deepEqual(['seconds', 'distance', 'pace', 'hr'].map(key => part.values[key].origin), ['measured', 'estimated', 'reported', 'measured']);
  assert.deepEqual(partMetrics(part), [['Czas', '40:00', ''], ['Dystans', '6,00', 'km'], ['Tempo', '6:40/km', ''], ['Średnie HR', '140', 'bpm']]);
  assert.match(watchNote(part), /Zegarek zapisał: 4,50 km, 8:53\/km\./);
  assert.equal(measured.distance, 4500);
  // Szczegóły, tabela i wykres mają to samo tempo tego samego zakresu.
  assert.match(historyTable(rows, meta, { link: r => r.key }), /6:40\/km[\s\S]*Tempo: raport · HR: Garmin/);
  assert.equal(trendPoints(rows, meta, { metric: 'pace', href: r => r.key })[0].y, 400);
});

test('korekta jednego parametru nie zmienia pozostałych', () => {
  const watch = scoped({}, { a: {}, environment: 'outdoor' }).part;
  assert.deepEqual([numbers(watch), watch.original], [[2400, 4500, 533, 140], null]);
  assert.deepEqual(numbers(scoped({ distance_m: 6000 }).part), [2400, 6000, 400, 140]);
  assert.deepEqual(numbers(scoped({ pace_s_per_km: 400 }).part), [2400, 6000, 400, 140]);
  const heart = scoped({}, { corrections: { hr_bpm: 135 } }).part;
  assert.deepEqual([numbers(heart), heart.values.hr.origin, heart.values.pace.origin], [[2400, 4500, 533, 135], 'reported', 'estimated']);
  assert.match(watchNote(heart), /Zegarek zapisał: 140 bpm/);
  assert.deepEqual(numbers(scoped({ speed_kmh: 9, measured: { ...measured, hr: null } }).part), [2400, 6000, 400, null]);
});

test('sprzeczne, niepotwierdzone i niezmierzone zakresy nie dają trendu', () => {
  assert.equal(scoped({ speed_kmh: 9, distance_m: 5000 }).part.reason, 'conflict');
  assert.equal(scoped({ speed_kmh: 9 }, { corrections: { distance_m: 6000 } }).part.reason, 'conflict');
  assert.deepEqual([scoped({}, { confirmed: false }).part.status, scoped({}, { confirmed: false }).part.reason], ['candidate', 'proposal']);
  for (const [unmeasured, reason] of [['no_fit', 'noFile'], ['limit', 'limit'], ['error', 'summaryError']]) assert.equal(scoped({ measured: null }, { unmeasured }).part.reason, reason);
  assert.equal(scoped({ measured: null }).part.reason, 'mismatch');
  // Podejrzany zapis prędkości nie daje tempa, ale korekta z raportu nadal tak.
  assert.deepEqual(numbers(scoped({ measured: { ...measured, invalid: true } }).part), [2400, null, null, 140]);
  assert.deepEqual(numbers(scoped({ speed_kmh: 9, measured: { ...measured, invalid: true } }).part), [2400, 6000, 400, 140]);
});

test('bieg bez zegarka z potwierdzonym zakresem ma tempo, a tętna nie', () => {
  const { part } = scoped({ lap: undefined, seconds: 2400, distance_m: 6000, measured: null }, { activity_id: null, unmeasured: 'no_activity', environment: null });
  assert.deepEqual([part.status, part.environment, ...numbers(part)], ['confirmed', 'unknown', 2400, 6000, 400, null]);
  assert.deepEqual([part.values.seconds.origin, part.values.pace.origin], ['reported', 'computed']);
});

test('dawny raport z bieżni nie jest zgadywany, a zakres nie przechodzi na drugą aktywność', () => {
  const { rows, meta } = build([activity(1, 20, { activity_type: 'treadmill_running' })], [summary(1, { quality: 'candidate' })], { sessions: [{ id: 's1', session_date: '2026-12-20', session_type: 'running', status: 'completed', garmin_activity_id: 1 }] });
  rows[0].r = { distance_m: 6000, duration_seconds: 1800 };
  assert.equal(mainPart(rows[0], meta).reason, 'treadmillReport');
  const shared = scoped({}, { activities: [activity(1, 20), activity(2, 20, { session_id: 's1' })] });
  assert.deepEqual(shared.rows.map(row => [row.key, Boolean(row.main)]).sort(), [['g:1', true], ['g:2', false]]);
});

// Odcinki z pomiarami: rozgrzewki i schłodzenia nie ma w zakresie, więc nie wpływają na wynik.
const segment = (lap, seconds, hr, distance, more = {}) => ({ lap, measured: { ...measured, seconds, hr, distance, hrSeconds: hr === null ? 0 : seconds, ...more } });
const parts = (segments, more = {}) => scoped({}, { a: {}, environment: 'outdoor', ...more, segments: segments.map(x => ({ role: 'work', ...x })) }).part;

test('bieg w dwóch okrążeniach to jeden wysiłek z tętnem ważonym czasem', () => {
  const part = parts([segment(1, 1200, 140, 3300), segment(2, 600, 146, 1650)]);
  assert.deepEqual([part.name, ...numbers(part)], ['Okrążenia 2–3', 1800, 4950, 364, 142]);
  assert.deepEqual([part.structure.continuous, part.rest, partGaps(part)], [true, null, []]);
  const html = historyTable([part].map(() => scoped({}, { segments: [{ role: 'work', ...segment(1, 1200, 140, 3300) }, { role: 'work', ...segment(2, 600, 146, 1650) }] }).row), {}, { link: r => r.key });
  assert.match(html, /30:00[\s\S]*142 bpm/);
});

test('przerwy nie obniżają tempa ani tętna pracy', () => {
  const part = parts([segment(1, 420, 160, 1400), { role: 'rest', ...segment(2, 120, 130, 200) }, segment(3, 420, 164, 1400), { role: 'rest', ...segment(4, 120, 132, 200) }, segment(5, 420, 168, 1400)]);
  assert.deepEqual([part.name, ...numbers(part), part.rest.seconds.value], ['3 × 7 min / 2 min', 1260, 4200, 300, 164, 240]);
  assert.deepEqual([part.structure.works, part.structure.rests, part.structure.continuous], [3, 2, false]);
  assert.match(segmentsTable(part), /Odcinek 3[\s\S]*Przerwy trwały 04:00/);
});

test('brak pomiaru w jednym odcinku nie udaje całości', () => {
  const heart = parts([segment(1, 1200, 140, 3300), segment(2, 600, null, 1650)]);
  assert.deepEqual([...numbers(heart), Math.round(heart.values.hr.share * 100)], [1800, 4950, 364, 140, 67]);
  assert.match(partGaps(heart).join(), /Tętno zmierzono przez 20:00 z 30:00/);
  assert.deepEqual(numbers(parts([segment(1, 1200, 140, 3300), segment(2, 600, 146, null)])), [1800, null, null, 142]);
  assert.match(partGaps(parts([segment(1, 1200, 140, 3300, { gap: 90 })])).join(), /brakuje 01:30/);
  assert.match(partGaps(parts([segment(1, 1200, 140, 3300), segment(3, 600, 146, 1650)])).join(), /nie opisuje/);
});

test('zmiany prędkości bieżni to osobne odcinki, a korekta całości zostawia odcinki z zegarka', () => {
  const treadmill = { a: { activity_type: 'treadmill_running' }, environment: 'treadmill' };
  const speeds = parts([{ ...segment(1, 600, 135, 1400), speed_kmh: 9 }, { ...segment(2, 600, 145, 1500), speed_kmh: 10.5 }], treadmill);
  assert.deepEqual([...numbers(speeds), speeds.values.pace.origin, speeds.values.distance.origin], [1200, 3250, 369, 140, 'computed', 'estimated']);
  const whole = parts([segment(1, 600, 135, 1400), segment(2, 600, 145, 1500)], { ...treadmill, corrections: { distance_m: 3000 } });
  assert.deepEqual([...numbers(whole), whole.segments[0].values.distance.value, whole.correctedWhole], [1200, 3000, 400, 140, 1400, true]);
});

test('odcinki zachodzące na siebie są odrzucone, a role okrążeń pochodzą z zakresu', () => {
  assert.equal(parts([segment(1, 600, 140, 1400, { start: 0, end: 600 }), segment(2, 600, 140, 1400, { start: 500, end: 1100 })]).reason, 'overlap');
  const role = lapRoles({ main: { confirmed: true, segments: [{ role: 'work', lap: 1 }, { role: 'rest', lap: 2 }, { role: 'work', lap: 3 }] } });
  assert.deepEqual([0, 1, 2, 3, 4].map(role), ['przed częścią główną', 'część główna', 'przerwa', 'część główna', 'po części głównej']);
  assert.equal(lapRoles({ main: { confirmed: false, segments: [{ role: 'work', lap: 1 }] } }), null);
});

// Zapis FIT: 10 min rozgrzewki i 20 min części głównej, druga połowa szybsza i z wyższym tętnem.
function recording({ hole = false, silent = false } = {}) {
  const records = [], begin = Date.parse('2026-12-20T16:00:00Z'); let d = 0;
  for (let i = 0; i <= 1800; i++, d += i <= 600 ? 2 : i <= 1200 ? 2.5 : 3) {
    if (hole && i > 700 && i < 760) continue;
    records.push({ t: begin + i * 1000, h: silent && i > 1500 ? null : i < 600 ? 110 : i < 1200 ? 138 : 146, c: 168, d });
  }
  return { records, laps: [{ start: begin, end: begin + 600000 }, { start: begin + 600000, end: begin + 1800000 }] };
}

test('połowy dzielą czas części głównej i nie obejmują rozgrzewki', () => {
  const run = (fit, more) => { const [, lap] = fit.laps, { part, row } = scoped({ measured: { ...measured, ...lap, seconds: 1200, distance: 3300 }, ...more }, { a: {}, environment: 'outdoor' }); return halves(part, row, fit); };
  const { values } = run(recording());
  assert.deepEqual(values.map(x => [x.seconds, Math.round(x.pace), x.hr]), [[600, 400, 138], [600, 333, 146]]);
  assert.match(run(recording({ hole: true })).reason, /brakuje fragmentu/);
  assert.deepEqual(run(recording({ silent: true })).values.map(x => x.hr), [138, null]);
  const corrected = run(recording(), { speed_kmh: 9 });
  assert.deepEqual([corrected.values.map(x => x.pace), /Tempo pochodzi z raportu/.test(corrected.paceReason)], [[null, null], true]);
  assert.equal(halves(parts([segment(1, 600, 140, 1400), { role: 'rest', ...segment(2, 60, 120, 100) }, segment(3, 600, 140, 1400)]), {}, recording()), null);
});

test('regeneracja zaczyna od czasu i tętna, a baza od tempa', () => {
  const { part } = scoped({});
  assert.deepEqual([summaryMetrics(part, 3, 'recovery')[0][0], summaryMetrics(part, 3, 'recovery')[3][0], summaryMetrics(part, 3, 'easy')[0][0]], ['Czas', 'Tempo', 'Tempo']);
  assert.deepEqual([summaryMetrics(part, 6.5, 'easy')[3], summaryMetrics(part, null, 'easy')[3]], [['RPE sesji', '6,5', '/ 10'], ['RPE sesji', '—', '']]);
});

const series = (seconds, rest, { paces = [], hrs = [] } = {}) => parts(seconds.flatMap((time, i) => [segment(i * 2 + 1, time, hrs[i] ?? 160, time * 1000 / (paces[i] ?? 300)),
  ...(i < seconds.length - 1 ? [{ role: 'rest', ...segment(i * 2 + 2, rest, 130, 150) }] : [])]));

test('budowa treningu łączy tylko porównywalne treningi', () => {
  const [seven, similar, six, longer, ladder, single] = [series([420, 418, 422], 120), series([424, 421, 419], 118), series([360, 360, 360], 120), series([420, 420, 420, 420], 120), series([300, 420, 600], 120), parts([segment(1, 1200, 160, 4000)])];
  assert.deepEqual([seven, six, longer, ladder, single].map(part => part.shape.label), ['3 × 7 min / 2 min', '3 × 6 min / 2 min', '4 × 7 min / 2 min', '3 odc. różnej długości', 'Bieg ciągły']);
  assert.equal(sameShape(seven.shape, similar.shape), true);
  for (const other of [six, longer, ladder, single, series([420, 420, 420], 180)]) assert.equal(sameShape(seven.shape, other.shape), false);
  assert.equal(sameShape(ladder.shape, series([300, 420, 600], 120).shape), false);
  assert.deepEqual(shapeGroups([seven, single, { status: 'none' }, similar]).map(group => group.members), [[0, 3], [1]]);
  assert.equal(series([15, 15, 15], 20).shape.label, '3 × 15 s / 20 s');
  assert.equal(parts([1000, 1004, 998].map((distance, i) => segment(i * 2, 200 + i * 30, 165, distance))).shape.label, '3 × 1000 m, brak danych o przerwach');
});

test('ostatni odcinek wobec pierwszego tylko przy tej samej długości i pomiarze', () => {
  assert.match(firstToLast(series([420, 420, 420], 120, { paces: [280, 282, 286], hrs: [160, 163, 167] })), /Tempo \+6 s\/km · Średnie HR \+7 bpm/);
  assert.match(firstToLast(series([300, 420, 600], 120)), /różną długość/);
  const silent = firstToLast(parts([segment(1, 420, 160, 1400), segment(2, 420, null, 1400)]));
  assert.match(silent, /Tempo 0 s\/km/);
  assert.doesNotMatch(silent, /HR/);
  assert.doesNotMatch(firstToLast(series([420, 420], 60)), /lepiej|gorzej|popraw|spadek/);
  assert.match(segmentCharts(parts([segment(1, 420, 160, 1400), segment(2, 420, null, 1400)])), /Bez wartości: odcinek 2 \(brak pomiaru\)/);
});

// 3 × 15 s pracy i 20 s odpoczynku. W pierwszej przerwie tętno rośnie, w drugiej nie ma pomiaru końca.
const short = () => parts([segment(1, 15, 158, 80), { role: 'rest', ...segment(2, 20, 160, 40, { hrStart: 158, hrEnd: 162, maxHr: 163 }) }, segment(3, 15, 164, 79),
  { role: 'rest', ...segment(4, 20, 165, 40, { hrStart: 166, hrEnd: null }) }, segment(5, 15, 168, 78)]);

test('wzrost tętna w przerwie jest pokazany bez wymuszania spadku', () => {
  const reps = repetitions(short());
  assert.deepEqual(reps.map(x => [Boolean(x.rest), x.change, x.beforeNext]), [[true, 4, 162], [true, null, null], [false, null, null]]);
  assert.match(repetitionView(short(), 0), /HR na początku<\/small><strong>158 bpm[\s\S]*162 bpm[\s\S]*\+4 bpm/);
  assert.match(repetitionView(short(), 2), /nie ma zapisanej przerwy/);
  assert.doesNotMatch(phasesTable(short()) + repetitionsTable(short()), /zmęcz|słab|regeneracj|gotow/);
});

test('fazy szybkie i wolne mają osobne wyniki, a brak pomiaru jest policzony', () => {
  const { workLength, restLength, changes, works, rests } = phaseSummary(short());
  assert.deepEqual([works, rests, workLength, restLength, changes], [3, 2, 15, 20, [4, 4, 1]]);
  assert.match(phasesTable(short()), /Łączny czas<\/th><td>00:45<\/td><td>00:40/);
  assert.match(phasesTable(short()), /w 1 z 2 przerw/);
  assert.match(phasesTable(parts([segment(1, 15, 158, 80), segment(3, 15, 158, 80)])), /nie opisuje przerw/);
});

test('krzywa tętna to próbki części głównej, a brak pomiaru przerywa linię', () => {
  const at = (s, h) => ({ t: s * 1000, h });
  assert.deepEqual(hrLines([at(0, 100), at(5, 150), at(6, 152), at(7, null), at(8, 155), at(30, 160), at(40, 120)], 5000, 40000).map(line => line.map(([, h]) => h)), [[150, 152], [155], [160]]);
  const part = parts([segment(1, 15, 158, 80, { start: 5000, end: 20000 }), { role: 'rest', ...segment(2, 20, 160, 40, { start: 20000, end: 40000 }) }]);
  assert.match(hrCurve(part, { records: [at(6, 150), at(7, 151)] }), /<polyline/);
  assert.match(hrCurve(part, { records: [at(6, null)] }), /nie ma pomiarów tętna/);
});

test('spokojny bieg starszy niż pełna lista podsumowań ma przyczynę „limit”, a nowszy nie', () => {
  const run = (date, more) => ({ kind: 'easy', date, a: { garmin_activity_id: date }, fit: true, ...more });
  const meta = count => ({ fit: [], summaries: Array.from({ length: count }, (_, id) => ({ id })) });
  const rows = [run('2026-12-20', { summary: {} }), run('2026-10-02', { summary: {} }), run('2026-09-01')];
  assert.equal(summaryLimit(rows, meta(20)), '2026-10-02');
  assert.equal(summaryLimit(rows, meta(19)), null);
  const full = { ...meta(20), summaryFrom: '2026-10-02' };
  assert.deepEqual([mainPart(run('2026-09-01'), full).reason, mainPart(run('2026-12-28'), full).reason, mainPart(run('2026-09-01'), meta(19)).reason], ['limit', 'noSummary', 'noSummary']);
});

test('bieg bez rodzaju jest policzony osobno, a inne aktywności nie', () => {
  const rows = [['unknown', 'running'], ['easy', 'running'], ['unknown', 'cycling'], ['unknown', null]].map(([kind, type]) => ({ kind, a: type && { activity_type: type } }));
  assert.deepEqual(unsortedRuns(rows), [rows[0]]);
});

test('historia, podsumowanie i porównanie pokazują te same liczby części głównej', () => {
  const { row, part } = scoped({ measured: { ...measured, seconds: 1201.6, distance: 3333.4, hr: 141.5 } }, { a: {}, environment: 'outdoor' });
  const shown = [part.values.seconds, part.values.distance, part.values.pace, part.values.hr].map(x => x.value);
  const run = { ...row, key: 'a', name: 'Bieg', date: '2026-12-20', rpe: 3 }, table = historyTable([run], {}, { link: () => '' }), metrics = partMetrics(part);
  for (const [, value] of metrics.filter(([name]) => name !== 'Kadencja' && name !== 'Maks. HR')) assert.ok(table.includes(value), `${value} w historii`);
  assert.ok(shown.every(value => value !== null));
  assert.ok(comparePair(run, { ...run, key: 'b' }, {}));
});

// Część główna 40 min. Tętno obejmuje podany ułamek czasu.
const heartFor = (share, more = {}) => scoped({ measured: { ...measured, hr: 159, hrSeconds: share === null ? null : 2400 * share } }, { a: {}, environment: 'outdoor', ...more });

test('tętno poniżej 98% czasu zostaje w treningu, ale nie na wykresie', () => {
  for (const [share, y, mark] of [[.1, null, 'z 10% czasu'], [.97, null, 'z 97% czasu'], [.98, 159, ''], [1, 159, ''], [null, null, 'pokrycie nieznane']]) {
    const { part, rows, meta } = heartFor(share), points = metric => trendPoints(rows, meta, { metric, href: r => r.key })[0];
    assert.deepEqual([points('hr').y, hrLimit(part.values.hr)], [y, mark], `pokrycie ${share}`);
    // Tempo, czas i samo tętno w historii zostają.
    assert.deepEqual([Math.round(points('pace').y), points('minutes').y, numbers(part)], [533, 40, [2400, 4500, 533, 159]]);
    const table = historyTable(rows, meta, { link: r => r.key });
    assert.match(table, /159 bpm/);
    assert.equal(table.includes('Niepełny pomiar'), y === null);
    assert.equal(partGaps(part).length, y === null ? 1 : 0);
  }
  // Średnie HR podane w raporcie dla całej części głównej to osobne źródło.
  const { part, rows, meta } = heartFor(.1, { corrections: { hr_bpm: 141 } });
  assert.deepEqual([trendPoints(rows, meta, { metric: 'hr', href: r => r.key })[0].y, part.values.hr.origin, partGaps(part)], [141, 'reported', []]);
});

test('różnica tętna między odcinkami wymaga pełnego pomiaru w obu', () => {
  const two = hrSeconds => parts([segment(1, 420, 150, 1400), segment(3, 420, 160, 1400, { hrSeconds })]);
  for (const share of [.1, .97, null]) {
    const part = two(share === null ? null : 420 * share);
    assert.doesNotMatch(firstToLast(part), /HR/);
    assert.match(firstToLast(part), /Tempo 0 s/);
    assert.match(segmentCharts(part), /odcinek 2 \(niepełny pomiar\)/);
  }
  for (const share of [.98, 1]) assert.match(firstToLast(two(420 * share)), /Średnie HR \+10 bpm/);
  const pause = hrSeconds => repetitions(parts([segment(1, 15, 158, 80), { role: 'rest', ...segment(2, 20, 160, 40, { hrStart: 158, hrEnd: 162, hrSeconds }) }, segment(3, 15, 164, 79)]))[0].change;
  assert.deepEqual([pause(20), pause(12)], [4, null]);
});

test('starsze podsumowanie: pełne tętno wynika z liczby próbek, a inaczej pokrycie jest nieznane', () => {
  assert.deepEqual([one({}, {}).values.hr.share, one({}, { timeInRange: { valid: 1764 } }).values.hr.share], [1, .98]);
  for (const timeInRange of [{ valid: 1700 }, undefined]) {
    const part = one({}, { timeInRange });
    assert.deepEqual([part.status, part.values.hr.value, part.values.hr.share, Math.round(part.values.pace.value)], ['confirmed', 141, null, 327]);
  }
  assert.equal(one({}, { timeInRange: { valid: 1800 }, lap: { ...lap, hrSeconds: 180 } }).values.hr.share, .1);
});

test('raport zgodny z kilkoma okrążeniami nie potwierdza żadnego', () => {
  assert.deepEqual([one({}, { matches: 1 }).status, one({}, { matches: 2 }).reason, one({}, { quality: 'candidate', matches: 2 }).reason, one({}, { quality: 'candidate', matches: 0 }).reason], ['confirmed', 'ambiguous', 'ambiguous', 'unconfirmed']);
  // Dotychczasowy serwer nie podaje liczby zgodnych okrążeń. Zapis 44 min nie zmieści dwóch po 30 min, a zapis 65 min już tak.
  assert.equal(one({ duration_s: 3900, distance_m: 7400 }, {}).status, 'confirmed');
  assert.equal(one({ duration_s: 3900, distance_m: 11500 }, {}).reason, 'ambiguous');
  // Potwierdzony zakres ma pierwszeństwo przed automatycznym dopasowaniem.
  assert.equal(scoped({}).part.status, 'confirmed');
});

const intervalsOf = (count, work, pause, { meters = 75, back = 25 } = {}) => parts(Array.from({ length: count * 2 - 1 }, (_, i) => i % 2
  ? { role: 'rest', ...segment(i + 1, [pause].flat()[(i - 1) / 2 % [pause].flat().length], 150, back) } : segment(i + 1, [work].flat()[i / 2 % [work].flat().length], 165, meters))).shape;

test('krótkie odcinki i przerwy porównujemy z tolerancją 5%, bez stałego zapasu', () => {
  const base = intervalsOf(10, 15, 15);
  assert.equal(sameShape(base, intervalsOf(10, 15, 15)), true);
  for (const other of [intervalsOf(10, 15, 18), intervalsOf(10, 17, 15), intervalsOf(9, 15, 15)]) assert.equal(sameShape(base, other), false);
  assert.equal(sameShape(intervalsOf(3, 420, 120, { meters: 1500, back: 150 }), intervalsOf(3, 418, 121, { meters: 1510, back: 151 })), true);
  // 75 m / 25 m i 75 m / 30 m to różne protokoły, także przy tym samym czasie przerwy.
  assert.equal(sameShape(intervalsOf(8, 15, 20), intervalsOf(8, 15, 20, { back: 30 })), false);
  assert.equal(sameShape(intervalsOf(8, [14, 16], [17, 20]), intervalsOf(8, [14, 16], [18, 21])), true);
  assert.equal(sameShape(intervalsOf(8, [14, 16], [17, 20]), intervalsOf(8, [14, 16], [17, 20], { back: 30 })), false);
  // Dłuższy trucht w przerwie odmierzanej czasem nie zmienia budowy.
  const jog = back => parts([segment(1, 420, 160, 1500), { role: 'rest', ...segment(2, 120, 130, back) }, segment(3, 420, 160, 1500), { role: 'rest', ...segment(4, 120, 130, back * 1.04) }, segment(5, 420, 160, 1500)]).shape;
  assert.equal(sameShape(jog(150), jog(190)), true);
});

test('brak danych o przerwach i nierówne przerwy nie łączą treningów, ale każdy da się wybrać', () => {
  const none = () => parts([segment(1, 420, 160, 1500), segment(3, 420, 160, 1500), segment(5, 420, 160, 1500)]);
  const uneven = intervalsOf(3, 420, [60, 180]);
  assert.match(none().shape.label, /brak danych o przerwach/);
  assert.match(uneven.label, /różne przerwy/);
  assert.equal(sameShape(none().shape, none().shape), false);
  assert.equal(sameShape(uneven, intervalsOf(3, 420, [200, 90])), false);
  const pyramid = series([60, 120, 180, 120, 60], 90), groups = shapeGroups([series([420, 420, 420], 120), pyramid, series([60, 120, 180, 120, 60], 90), none(), none()]);
  assert.deepEqual(groups.map(group => [group.members, group.shape.comparable]), [[[0], true], [[1], false], [[2], false], [[3], false], [[4], false]]);
  const [short, long] = shapeGroups([25, 30].map(back => ({ status: 'confirmed', shape: intervalsOf(8, 15, 20, { back }) })));
  assert.deepEqual([short.label, long.label], ['8 × 15 s / 20 s, 25 m', '8 × 15 s / 20 s, 30 m']);
});

// Stała prędkość 5 m/s. Odcinek od 0 do 15 s.
const steady = (times, speed = 5) => times.map(t => ({ t: t * 1000, h: 150, c: 170, d: t * speed })), whole15 = { role: 'work', from: 0, to: 15 };
const read = (times, own = whole15, laps = [{ start: 0, end: 60000 }]) => { const x = measureSegment(own, laps, steady(times)); return [x.seconds, x.distance, x.complete]; };
const every = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

test('tempo powstaje tylko z czasu i dystansu tego samego, pełnego zakresu', () => {
  assert.deepEqual(read([0, 5, 10, 15]), [15, 75, true]);
  for (const times of [[0, 5, 10], [5, 10, 15], [0, 1, 12, 13, 14, 15], every(0, 13)]) assert.deepEqual(read(times), [15, null, false], times.join());
  // Granica między próbkami: przy zapisie co sekundę pewna, przy rzadkim nie wiadomo, kiedy zmieniła się prędkość.
  assert.deepEqual(read(every(-.5, 20)), [15, 75, true]);
  assert.deepEqual(read([-3, 2, 7, 12, 17]), [15, null, false]);
  assert.deepEqual(read([0, 1, 3, 4, 8, 9, 13, 15]), [15, 75, true]);
  assert.deepEqual(read(every(0, 60), { role: 'work', from: 20, to: 40 }), [20, 100, true]);
  const part = parts([{ role: 'work', from: 0, to: 15, measured: measureSegment(whole15, [], steady([0, 5, 10])) }], { corrections: {} });
  assert.deepEqual([part.values.pace.value, part.values.distance.value, part.values.seconds.value], [null, null, 15]);
  assert.match(partGaps(part).join(), /Bez dystansu i tempa: w odcinku brakuje próbek FIT/);
});

test('zatrzymany zegarek skraca czas odcinka, a zgubione dane w ruchu usuwają tempo', () => {
  const records = (stop, moved) => every(0, 300).filter(t => t <= 100 || t >= 100 + stop).map(t => ({ t: t * 1000, h: 150, c: 170, d: t <= 100 ? t * 3 : 300 + moved + (t - 100 - stop) * 3 }));
  const own = { role: 'work', from: 0, to: 300 }, paused = measureSegment(own, [{ start: 0 }], records(40, 0)), lost = measureSegment(own, [{ start: 0 }], records(40, 120));
  assert.deepEqual([paused.seconds, paused.distance, paused.paused, paused.gap, paused.complete], [260, 780, 40, 0, true]);
  assert.deepEqual([lost.seconds, lost.distance, lost.paused, lost.gap, lost.complete], [300, null, 0, 40, false]);
});

test('liczniki odróżniają pobrane, potwierdzone, wybraną budowę i punkty na wykresach', () => {
  const { rows, meta } = heartFor(.1), html = coverageText(rows, meta, { grouped: 1, charts: [['Tempo', 1], ['Średnie HR', 0]] }).replace(/<[^>]+>/g, '');
  assert.match(html, /Pobrane treningi: 1\. Z potwierdzoną częścią główną: 1\. W wybranej budowie: 1\. Punkty na wykresach: tempo 1, średnie HR 0\./);
  assert.match(html, /niepełny pomiar tętna \(1\)/);
});

// Tętno: próbka obowiązuje do następnej, ale tylko w odcinku, w którym ją zapisano.
const beatsOf = (list, own, laps = [{ start: 0, end: 1e6 }]) => { const x = measureSegment(own, laps, list.map(([t, h, d = t * 5]) => ({ t: t * 1000, h, c: 170, d }))); return [x.hr, x.hrSeconds, x.length]; };
const work = (from, to) => ({ role: 'work', from, to });

test('próbka spoza odcinka nie zmienia jego średniego tętna ani pokrycia', () => {
  const sparse = (before, after) => [[600, before], [605, 150], [610, 150], [615, 150], [620, after]];
  for (const [before, after] of [[100, 150], [150, 150], [null, 150], [100, 190], [100, null]]) assert.deepEqual(beatsOf(sparse(before, after), work(601, 616)), [150, 11, 15]);
  // Rozgrzewka, szybki odcinek, przerwa, drugi szybki odcinek i schłodzenie, próbka co sekundę: każda faza ma tylko swoje tętno.
  const phases = [[0, 60, 110], [60, 75, 170], [75, 95, 140], [95, 110, 180], [110, 170, 120]], samples = phases.flatMap(([from, to, h]) => every(from, to - 1).map(t => [t, h]));
  for (const [from, to, h] of phases.slice(0, -1)) assert.deepEqual(beatsOf([...samples, [170, 100]], work(from, to)), [h, to - from, to - from]);
  // Dwa kolejne odcinki o różnej intensywności, a granica wypada między próbkami.
  const steps = [[0, 140], [5, 140], [10, 140], [15, 170], [20, 170], [25, 170]];
  assert.deepEqual([beatsOf(steps, work(0, 12)), beatsOf(steps, work(12, 25))], [[140, 12, 12], [170, 10, 13]]);
});

test('brak próbek nie skraca czasu, od którego liczymy pokrycie tętna', () => {
  assert.deepEqual(beatsOf(every(0, 98).map(t => [t, t === 50 ? null : 150]), work(0, 100)), [150, 97, 100]);
  assert.deepEqual(beatsOf(every(0, 15).map(t => [t, 150]), work(30, 45)), [null, 0, 15]);
  assert.deepEqual(beatsOf([...every(0, 20), ...every(40, 60)].map(t => [t, 150]), work(20, 40)), [null, 0, 20]);
});

test('pauzę potwierdza stojący dystans, chyba że czas pracy okrążenia jej przeczy', () => {
  const stopped = every(0, 300).filter(t => t <= 100 || t >= 140).map(t => [t, 150, t <= 100 ? t * 3 : (t - 40) * 3]), lap = seconds => [{ start: 0, end: 300000, seconds }];
  assert.deepEqual([260, null, undefined, 300, 280].map(seconds => beatsOf(stopped, work(0, 300), lap(seconds))), [[150, 260, 260], [150, 260, 260], [150, 260, 260], [150, 260, 300], [150, 260, 280]]);
});

// Zakres z próbek co sekundę. hr: tętno sekundy albo null, a brak wpisu oznacza brak próbki.
const recorded = (segments, seconds, more) => { const laps = [{ start: 0, end: 1e6 }], records = seconds.map(([t, h]) => ({ t: t * 1000, h, c: 170, d: t * 5 }));
  return scoped({}, { a: {}, environment: 'outdoor', segments: segments.map(([role, from, to]) => ({ role, from, to, measured: measureSegment({ from, to }, laps, records) })), ...more }); };
const beat = (from, to, h = 150) => every(from, to).map(t => [t, h]);

test('odcinek pracy bez zapisu obniża pokrycie tętna całości', () => {
  const full = recorded([['work', 0, 100]], beat(0, 100, 165)), cases = [
    [[['work', 0, 15], ['rest', 15, 30], ['work', 30, 45]], beat(0, 15), 50],
    [[['work', 0, 20], ['work', 20, 40], ['work', 40, 60]], [...beat(0, 20), ...beat(40, 60)], 67],
    [[['work', 0, 100]], beat(0, 98).map(([t, h]) => [t, t === 50 ? null : h]), 97],
    [[['work', 0, 100]], beat(0, 100), 100],
  ];
  for (const [segments, seconds, percent] of cases) {
    const { part, row, rows, meta } = recorded(segments, seconds), whole = percent === 100;
    assert.deepEqual([part.values.hr.value, Math.round(part.values.hr.share * 100)], [150, percent]);
    assert.equal(trendPoints(rows, meta, { metric: 'hr', href: r => r.key })[0].y, whole ? 150 : null);
    assert.equal(comparePair(row, full.row).find(x => x.name === 'hr').difference, whole ? '+15 bpm' : null);
    assert.equal(partGaps(part).some(text => /^Tętno zmierzono/.test(text)), !whole);
    // Średnie HR z raportu dla całej części głównej ma pierwszeństwo także przy brakach w zapisie.
    const corrected = recorded(segments, seconds, { corrections: { hr_bpm: 155 } });
    assert.equal(trendPoints(corrected.rows, corrected.meta, { metric: 'hr', href: r => r.key })[0].y, 155);
  }
  assert.match(partGaps(recorded(...cases[0]).part)[0], /przez 00:15 z 00:30/);
});

test('nieustalony czas odcinka daje nieznane pokrycie, a nie pełne', () => {
  const part = parts([segment(1, 420, 150, 1400), segment(3, null, null, null, { hrSeconds: null })]);
  assert.deepEqual([part.values.hr.value, part.values.hr.share, hrLimit(part.values.hr)], [150, null, 'pokrycie nieznane']);
});

test('połowy, przerwy i pierwszy z ostatnim liczą pokrycie od pełnego czasu', () => {
  const intervals = missing => recorded([['work', 0, 15], ['rest', 15, 35], ['work', 35, 50]], beat(0, 60).filter(([t]) => !missing(t))).part;
  assert.match(firstToLast(intervals(() => false)), /HR 0 bpm/);
  assert.doesNotMatch(firstToLast(intervals(t => t === 49 || t > 49)), /HR/);
  assert.deepEqual([repetitions(intervals(() => false))[0].change, repetitions(intervals(t => t > 33))[0].change], [0, null]);
  const { part, row } = recorded([['work', 0, 200]], beat(0, 200)), halvesOf = seconds => halves(part, row, { laps: [{ start: 0, end: 200000 }], records: seconds.map(([t, h]) => ({ t: t * 1000, h, c: 170, d: t * 5 })) }).values.map(x => x.hr);
  assert.deepEqual([halvesOf(beat(0, 200)), halvesOf(beat(0, 198).map(([t, h]) => [t, t === 150 ? null : h]))], [[150, 150], [150, null]]);
});

test('Karta nie pokazuje wyniku propozycji ani zastępczych liczb po awarii zakresów', () => {
  const part = one({}, { quality: 'automatic' });
  assert.equal(part.status, 'candidate');
  assert.equal(runHeadline(part, 3, 'easy'), '');
  for (const meta of [{ capabilities: { main_parts: 0 } }, { main_parts: null }, { capabilities: { main_parts: 1 } }]) {
    assert.equal(one({}, {}, meta).reason, 'scopesError');
  }
});
test('Na karcie bieżni źródło HR jest niezależne od korekty tempa', () => {
  const measured = { seconds: 2400, distance: 4500, hr: 140, hrSeconds: 2400 };
  const main = { confirmed: true, environment: 'treadmill', activity_id: 1, segments: [{ role: 'work', lap: 1, speed_kmh: 9, measured }] };
  const part = mainPart({ main });
  const html = runHeadline(part, 4, 'easy');
  for (const label of ['Tempo z raportu bieżni · HR z FIT','Dystans szacowany','6,00 km','6:40/km','140 bpm']) assert.ok(html.includes(label), html);
  assert.match(watchNote(part), /4,50 km/);
  measured.hrSeconds = 2328;
  assert.doesNotMatch(runHeadline(mainPart({ main }),4,'easy'), /140 bpm/);
});
