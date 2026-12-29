import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { withReports } from '../assets/v3-report.js';
import { comparableRuns, comparePair, runLabels, runPair, runPairView } from '../assets/v3-run-pair.js';

const activity = (id, day, extra = {}) => ({ garmin_activity_id: id, session_id: `r${id}`, activity_type: 'running', started_at_utc: `2026-12-${day}T16:00:00Z`, duration_s: 2400, distance_m: 7000, average_hr_bpm: 140, max_hr_bpm: 155, training_load: 60, ...extra });
const report = (id, day, extra = {}) => ({ id: `r${id}`, session_date: `2026-12-${day}`, session_type: 'running', status: 'completed', session_rpe: 3, ...extra });
const summary = (id, quality, lap = {}) => ({ id, quality, lap: { index: 1, seconds: 1800, distance: 5500, hr: 141, cadence: 170, ...lap } });
const load = (activities, reports, { summaries = [], runs = [], kinds = {} } = {}) => withReports(sessions({ activities, sessions: reports, runs },
  { metadata: reports.map(item => ({ id: item.id, kind: kinds[item.id] ?? 'easy' })), summaries, fit: summaries.map(item => ({ garmin_activity_id: item.id })) }));
const pair = (first, second, options) => load([activity(1, '10', first), activity(2, '20', second)], [report(1, '10'), report(2, '20')], options).reverse();
const by = (result, name) => result.find(row => row.name === name);
const differences = result => Object.fromEntries(result.map(row => [row.name, row.difference]));

test('różnice B − A zgadzają się z pokazanymi pomiarami całego treningu', () => {
  const result = comparePair(...pair({}, { distance_m: 7200, average_hr_bpm: 141, max_hr_bpm: 155, training_load: 58.5 }));
  assert.deepEqual(by(result, 'distance').values.map(value => value.text), ['7,00 km', '7,20 km']);
  assert.deepEqual(differences(result), { duration: '00:00', distance: '+0,20 km', pace: '−10 s/km', hr: '+1 bpm', maxHr: '0 bpm', load: '−1,5', rpe: '0,0' });
  // 5:42,86 → 5:43 i 5:33,33 → 5:33, więc różnica to 10 s, a nie zaokrąglone 9,5.
  assert.deepEqual(by(result, 'pace').values.map(value => value.text), ['5:43/km', '5:33/km']);
});

test('brak pomiaru nie jest zerem, a zero pozostaje wynikiem', () => {
  const result = comparePair(...pair({ average_hr_bpm: null, distance_m: 0 }, { duration_s: 0 }));
  assert.deepEqual([by(result, 'hr').values[0].text, by(result, 'hr').values[1].text, by(result, 'hr').difference], ['—', '140 bpm', null]);
  assert.deepEqual([by(result, 'distance').values[0].text, by(result, 'distance').difference], ['0,00 km', '+7,00 km']);
  assert.deepEqual(by(result, 'pace').values.map(value => value.text), ['—', '—']);
  assert.equal(by(result, 'duration').difference, '−40:00');
});

test('dystans z raportu nie tworzy tempa z czasem Garmin ani różnicy z pomiarem', () => {
  const result = comparePair(...pair({ distance_m: null }, {}, { runs: [{ session_id: 'r1', distance_m: 6900, duration_seconds: 2500 }] }));
  assert.deepEqual(by(result, 'distance').values, [{ text: '6,90 km', source: 'Z raportu, zakres niepewny' }, { text: '7,00 km', source: 'Cały zapis' }]);
  assert.deepEqual([by(result, 'distance').difference, by(result, 'distance').reason], [null, 'zakres niepewny']);
  assert.equal(by(result, 'pace').values[0].text, '—');
  assert.equal(by(result, 'duration').difference, '00:00');
});

test('niepełny zapis i wspólny raport zachowują wartości bez różnicy', () => {
  const partial = comparePair(...pair({ segments: [{ duration_s: 1200, distance_m: 3500 }], segments_expected: 2 }, {}));
  assert.deepEqual([by(partial, 'hr').values[0].text, by(partial, 'hr').difference, by(partial, 'hr').reason], ['140 bpm', null, 'niepełny zapis']);
  assert.equal(by(partial, 'duration').values[0].text, '—');
  assert.equal(by(partial, 'rpe').difference, '0,0');
  const rows = load([activity(1, '10', { session_id: 'r1' }), activity(3, '10', { session_id: 'r1' }), activity(2, '20')], [report(1, '10'), report(2, '20')]);
  const shared = comparePair(rows.find(row => row.key === 'g:1'), rows.find(row => row.key === 'g:2'));
  assert.deepEqual([by(shared, 'rpe').values[0].text, by(shared, 'rpe').difference, by(shared, 'hr').difference], ['3,0', null, '0 bpm']);
});

// Same raporty bez Garmin. Zakres (część główna albo całość) zna tylko autor raportu.
const reportsOnly = (runs, extra = {}) => load([], [report(1, '10', extra), report(2, '20')], { runs: runs.map((run, i) => run && { session_id: `r${i + 1}`, ...run }).filter(Boolean) }).reverse();
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('dwa raporty bez Garmin pokazują oba wyniki, ale bez różnicy czasu, dystansu i tempa', () => {
  const rows = reportsOnly([{ duration_seconds: 1800, distance_m: 5000 }, { duration_seconds: 2700, distance_m: 7000 }], { user_notes: 'Część główna 30 min.' });
  const result = comparePair(...rows);
  assert.deepEqual(['duration', 'distance', 'pace'].map(name => by(result, name).values.map(value => value.text)), [['30:00', '45:00'], ['5,00 km', '7,00 km'], ['6:00/km', '6:26/km']]);
  for (const name of ['duration', 'distance', 'pace']) {
    assert.deepEqual([by(result, name).difference, by(result, name).reason], [null, 'zakres niepewny']);
    assert.ok(by(result, name).values.every(value => value.source === 'Z raportu, zakres niepewny'));
  }
  assert.equal(by(result, 'rpe').difference, '0,0');
  const view = text(runPairView(rows, { picks: [null, null], mode: 'whole' }));
  assert.match(view, /Zakres raportu jest niepotwierdzony/);
  assert.doesNotMatch(view, /\+15:00|\+2,00 km|\+26 s|Wartości całego treningu/);
});

test('jednakowe raporty też nie dają różnicy, bo zgodność liczb nie potwierdza zakresu', () => {
  const result = comparePair(...reportsOnly([{ duration_seconds: 1800, distance_m: 5000 }, { duration_seconds: 1800, distance_m: 5000 }]));
  assert.deepEqual(['duration', 'distance', 'pace'].map(name => by(result, name).difference), [null, null, null]);
});

test('raport bez czasu albo dystansu zostawia brak pomiaru i informację przy drugiej wartości', () => {
  const rows = reportsOnly([{ duration_seconds: 1800 }, { distance_m: 7000 }]), result = comparePair(...rows);
  assert.deepEqual(['duration', 'distance', 'pace'].map(name => by(result, name).values.map(value => value.text)), [['30:00', '—'], ['—', '7,00 km'], ['—', '—']]);
  assert.deepEqual(by(result, 'duration').values[1], { text: '—', source: '' });
  assert.match(text(runPairView(rows, { picks: [null, null], mode: 'whole' })), /Zakres raportu jest niepotwierdzony.*30:00 Z raportu, zakres niepewny /);
  assert.doesNotMatch(runPairView(reportsOnly([]), { picks: [null, null], mode: 'whole' }), /niepotwierdzony|niepewny/);
});

test('raport uzupełniający niepełny zapis Garmin nie staje się wynikiem całości', () => {
  const rows = pair({ segments: [{ duration_s: 1200, distance_m: 3500 }], segments_expected: 2 }, {}, { runs: [{ session_id: 'r1', duration_seconds: 1800, distance_m: 5000 }] });
  const result = comparePair(...rows);
  assert.deepEqual(by(result, 'duration').values, [{ text: '30:00', source: 'Z raportu, zakres niepewny' }, { text: '40:00', source: 'Cały zapis' }]);
  assert.deepEqual(['duration', 'distance', 'pace', 'hr'].map(name => by(result, name).reason), ['zakres niepewny', 'zakres niepewny', 'zakres niepewny', 'niepełny zapis']);
  assert.match(text(runPairView(rows, { picks: [null, null], mode: 'whole' })), /Zakres raportu jest niepotwierdzony.*nie ma wszystkich części/);
});

test('wspólny raport kilku zapisów: raportowany dystans bez potwierdzonego zakresu', () => {
  const rows = load([activity(1, '10', { session_id: 'r1', distance_m: null }), activity(3, '10', { session_id: 'r1' }), activity(2, '20')], [report(1, '10'), report(2, '20')], { runs: [{ session_id: 'r1', distance_m: 9000 }] });
  const result = comparePair(rows.find(row => row.key === 'g:1'), rows.find(row => row.key === 'g:2'));
  assert.deepEqual([by(result, 'distance').values[0].source, by(result, 'distance').difference, by(result, 'rpe').reason], ['Z raportu, zakres niepewny', null, 'wspólny raport']);
  assert.equal(by(result, 'duration').difference, '00:00');
});

test('pełne zapisy Garmin nie mają ostrzeżenia o zakresie, także gdy raport podaje inne liczby', () => {
  const rows = pair({}, { distance_m: 7200 }, { runs: [{ session_id: 'r1', duration_seconds: 1800, distance_m: 5000 }] });
  assert.equal(by(comparePair(...rows), 'distance').difference, '+0,20 km');
  assert.doesNotMatch(runPairView(rows, { picks: [null, null], mode: 'whole' }), /niepotwierdzony|niepewny|Z raportu/);
});

test('część główna porównuje tylko zakresy z tym samym dopasowaniem i źródłem i nie ma RPE', () => {
  const same = comparePair(...pair({}, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'reported_segment', { seconds: 1790.5, distance: 5600, cadence: null })] }), 'main');
  assert.deepEqual(differences(same), { duration: '−00:09', distance: '+0,10 km', pace: '−7 s/km', hr: '0 bpm', cadence: null });
  assert.equal(by(same, 'rpe'), undefined);
  const mixed = comparePair(...pair({}, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'candidate')] }), 'main');
  assert.ok(mixed.every(row => row.difference === null && row.reason === 'różne dopasowanie'));
  const one = comparePair(...pair({}, {}, { summaries: [summary(2, 'candidate')] }), 'main');
  assert.deepEqual(by(one, 'distance').values.map(value => value.text), ['—', '5,50 km']);
  assert.equal(by(one, 'distance').difference, null);
  // Bieżnia i teren stoją obok siebie, ale dystans oszacowany nie jest odejmowany od zmierzonego.
  const treadmill = comparePair(...pair({ activity_type: 'treadmill_running' }, {}, { summaries: [summary(1, 'reported_segment'), summary(2, 'reported_segment')] }), 'main');
  assert.deepEqual([by(treadmill, 'distance').reason, by(treadmill, 'hr').difference], ['różne źródło', '0 bpm']);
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
  const whole = runPairView(rows, { picks: [null, null], mode: 'whole' });
  assert.doesNotMatch(whole, /<img|Wiatr <b>|lepsz|gorsz|popraw/);
  assert.match(whole, /Wykonano częściowo/);
  assert.match(whole, /Wiatr &lt;b&gt;/);
  const lap = runPairView(rows, { picks: [null, null], mode: 'main' }, { meta: { fit: [], summaries: [] } });
  assert.match(lap, /Trening A: W pobranych danych nie ma pliku FIT/);
  assert.doesNotMatch(lap, /RPE/);
  assert.match(runPairView(rows.slice(0, 1), { picks: [null, null], mode: 'main' }), /Do porównania potrzeba dwóch biegów/);
});
