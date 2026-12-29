import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { briefSource, environmentOf, lapRoles, mainPart, partGaps, partReasons, provenance, summaryLimit, trendCoverage, unsortedRuns } from '../assets/v3-main-part.js';
import { comparePair } from '../assets/v3-run-pair.js';
import { coverageText, firstToLast, historyTable, segmentCharts, partMetrics, segmentsTable, summaryMetrics, trendPoints, watchNote } from '../assets/v3-run-view.js';
import { sameShape, shapeGroups } from '../assets/v3-run-structure.js';
import { hrCurve, hrLines, phasesTable, phaseSummary, repetitions, repetitionsTable, repetitionView } from '../assets/v3-run-intervals.js';
import { halves } from '../assets/v3-run-fit.js';

const lap = { index: 1, seconds: 1800, distance: 5500, hr: 141, cadence: 168 };
const activity = (id, day, extra = {}) => ({ garmin_activity_id: id, activity_name: 'Bieg', activity_type: 'running', started_at_utc: `2026-12-${day}T06:00:00Z`, duration_s: 2640, distance_m: 7400, average_hr_bpm: 132, ...extra });
const summary = (id, extra = {}) => ({ id, quality: 'reported_segment', lapCount: 3, lap, ...extra });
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
  assert.match(coverageText(mixed.rows, mixed.meta), /2 z 4<[\s\S]*Poza trendem: 2\.[\s\S]*część główna bez potwierdzenia \(1\)<[\s\S]*brak podsumowania FIT \(1\)</);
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
  assert.equal(sameShape(ladder.shape, ladder.shape), false);
  assert.deepEqual(shapeGroups([seven, single, { status: 'none' }, similar]).map(group => group.members), [[0, 3], [1]]);
  assert.equal(series([15, 15, 15], 20).shape.label, '3 × 15 s / 20 s');
  assert.equal(parts([1000, 1004, 998].map((distance, i) => segment(i * 2, 200 + i * 30, 165, distance))).shape.label, '3 × 1000 m');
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
  assert.ok(comparePair(run, { ...run, key: 'b' }, 'main', {}));
});
