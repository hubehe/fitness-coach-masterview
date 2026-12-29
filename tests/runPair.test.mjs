import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { withReports } from '../assets/v3-report.js';
import { comparableRuns, comparePair, runLabels, runPair, runPairView } from '../assets/v3-run-pair.js';

const activity = (id, day, extra = {}) => ({ garmin_activity_id: id, session_id: `r${id}`, activity_type: 'running', started_at_utc: `2026-12-${day}T16:00:00Z`, duration_s: 2400, distance_m: 7000, average_hr_bpm: 140, max_hr_bpm: 155, training_load: 60, ...extra });
const report = (id, day, extra = {}) => ({ id: `r${id}`, session_date: `2026-12-${day}`, session_type: 'running', status: 'completed', session_rpe: 3, ...extra });
const summary = (id, quality, lap = {}) => ({ id, quality, lap: { index: 1, seconds: 1800, distance: 5500, hr: 141, cadence: 170, hrSeconds: 1800, ...lap } });
const load = (activities, reports, { summaries = [], runs = [], kinds = {} } = {}) => withReports(sessions({ activities, sessions: reports, runs },
  { metadata: reports.map(item => ({ id: item.id, kind: kinds[item.id] ?? 'easy' })), summaries, fit: summaries.map(item => ({ garmin_activity_id: item.id })) }));
const pair = (first, second, options) => load([activity(1, '10', first), activity(2, '20', second)], [report(1, '10'), report(2, '20')], options).reverse();
const by = (result, name) => result.find(row => row.name === name);
const differences = result => Object.fromEntries(result.map(row => [row.name, row.difference]));

test('różnica powstaje tylko z dwóch potwierdzonych części głównych i tego samego źródła, bez RPE', () => {
  const same = comparePair(...pair({}, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'reported_segment', { seconds: 1790.5, distance: 5600, cadence: null })] }));
  assert.deepEqual(differences(same), { duration: '−00:09', distance: '+0,10 km', pace: '−7 s/km', hr: '0 bpm', cadence: null });
  assert.equal(by(same, 'rpe'), undefined);
  const mixed = comparePair(...pair({}, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'candidate')] }));
  assert.ok(mixed.every(row => row.difference === null && row.reason === 'niepotwierdzony zakres'));
  const one = comparePair(...pair({}, {}, { summaries: [summary(2, 'candidate')] }));
  assert.deepEqual(by(one, 'distance').values.map(value => value.text), ['—', '5,50 km']);
  assert.equal(by(one, 'distance').difference, null);
  // Bieżnia i teren stoją obok siebie, ale dystans oszacowany nie jest odejmowany od zmierzonego.
  const treadmill = comparePair(...pair({ activity_type: 'treadmill_running' }, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'reported_segment')] }));
  assert.deepEqual([by(treadmill, 'distance').reason, by(treadmill, 'hr').difference], ['różne źródło', '0 bpm']);
});

test('niepotwierdzony zakres po dowolnej stronie wyklucza każdą różnicę, a wartości zostają', () => {
  const of = (...qualities) => comparePair(...pair({}, {}, { summaries: qualities.map((quality, i) => quality && summary(i + 1, quality, { hr: [135, 142][i] })).filter(Boolean) }));
  const hr = result => { const { values, difference, reason } = by(result, 'hr'); return [...values.map(x => x.text), difference, reason]; };
  assert.deepEqual(hr(of('reported_segment', 'reported_segment')), ['135 bpm', '142 bpm', '+7 bpm', '']);
  for (const both of [['reported_segment', 'candidate'], ['candidate', 'reported_segment'], ['candidate', 'candidate']]) {
    assert.deepEqual(hr(of(...both)), ['135 bpm', '142 bpm', null, 'niepotwierdzony zakres']);
    assert.ok(of(...both).every(row => row.difference === null));
  }
  assert.deepEqual(hr(of(null, 'candidate')), ['—', '142 bpm', null, '']);
});

test('różnica tętna wymaga pełnego pomiaru, a pozostałe różnice zostają', () => {
  for (const [hrSeconds, difference] of [[180, null], [1746, null], [undefined, null], [1764, '+7 bpm'], [1800, '+7 bpm']]) {
    const rows = pair({}, {}, { summaries: [summary(1, 'reported_segment', { hr: 135, hrSeconds }), summary(2, 'reported_segment', { hr: 142 })] }), result = comparePair(...rows);
    assert.deepEqual([by(result, 'hr').difference, by(result, 'hr').values[0].text, by(result, 'pace').difference], [difference, '135 bpm', '0 s/km']);
    assert.equal(/co najmniej jeden z pomiarów nie obejmuje/.test(runPairView(rows, { picks: [null, null] })), difference === null);
  }
});

test('porównanie nie ma zakresu „Cały zapis”', () => {
  const view = runPairView(pair({}, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'reported_segment')] }), { picks: [null, null] });
  assert.doesNotMatch(view, /Obciążenie Garmin|RPE sesji|40:00|7,00 km|data-target="runPair"/);
});

test('wybór to zawsze dwa różne treningi, a brakujący jest nazwany', () => {
  const rows = load([activity(1, '10'), activity(2, '15'), activity(3, '20')], [report(1, '10'), report(2, '15'), report(3, '20'), report(4, '21', { status: 'planned' }), report(5, '05', { status: 'partial' })],
    { kinds: { r2: 'intervals' } });
  const list = comparableRuns(rows);
  assert.deepEqual(list.map(row => row.key), ['g:3', 'g:2', 'g:1', 's:r5']);
  assert.deepEqual(Object.values(runPair(list)).slice(0, 2).map(row => row.key), ['g:1', 'g:3']);
  const lost = runPair(list, [{ key: 'g:9', date: '2026-10-01' }, { key: 'g:2' }]);
  assert.deepEqual([lost.first.key, lost.second.key, lost.missing.length], ['g:1', 'g:2', 1]);
  assert.deepEqual(runPair(list, [{ key: 'g:3' }, { key: 'g:3' }]).first.key === 'g:3', false);
  assert.equal(runPair(list.slice(0, 1)), null);
  // Bez wyboru widok proponuje swój rodzaj treningu.
  assert.equal(runPair(list, [null, null], 'intervals').second.key, 'g:2');
});

test('treningi z jednego dnia rozróżnia godzina albo numer', () => {
  const rows = load([activity(1, '10'), activity(2, '10', { started_at_utc: '2026-12-10T06:00:00Z' })], [report(1, '10'), report(2, '10'), report(3, '10'), report(4, '10')]);
  const labels = [...runLabels(comparableRuns(rows)).values()];
  assert.equal(new Set(labels).size, 4);
  assert.match(labels[0], /^10\.12\.2026, 17:00 · /);
  assert.match(labels.at(-1), /zapis 2$/);
});

test('widok zabezpiecza treść, pokazuje przyczynę braku i nie ocenia', () => {
  const rows = load([activity(1, '10', { activity_name: '<img src=x>' }), activity(2, '20')], [report(1, '10', { user_notes: 'Wiatr <b>', status: 'partial' }), report(2, '20')], { summaries: [summary(2, 'candidate')] });
  const whole = runPairView(rows, { picks: [null, null] });
  assert.doesNotMatch(whole, /<img|Wiatr <b>|lepsz|gorsz|popraw/);
  assert.match(whole, /Wykonano częściowo/);
  assert.match(whole, /Wiatr &lt;b&gt;/);
  const lap = runPairView(rows, { picks: [null, null] }, { meta: { fit: [], summaries: [] } });
  assert.match(lap, /Trening A: W pobranych danych nie ma pliku FIT/);
  assert.doesNotMatch(lap, /RPE/);
  assert.match(runPairView(rows.slice(0, 1), { picks: [null, null] }), /Do porównania potrzeba dwóch biegów/);
});
