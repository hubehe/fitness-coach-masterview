import assert from 'node:assert/strict';
import test from 'node:test';
import { allLaps, chosenLaps, everySecondLap, lapChart, lapCompareView, lapResult, toggleLap } from '../assets/v3-lap-compare.js';
import { runningSamples, sampleStats, selectSamples } from '../assets/v3-samples.js';
import { lapName } from '../assets/v3-running.js';

const lap = (from, to, extra = {}) => ({ start: from * 1000, end: to * 1000, seconds: to - from, distance: (to - from) * 4, hr: 150, cadence: 170, ...extra });
const samples = (from, to, values) => Array.from({ length: to - from }, (_, i) => ({ t: (from + i) * 1000, v: 4, c: 172, h: 160, p: null, ...values }));
const label = (_, i) => [lapName(i)];
const indexes = (laps, chosen) => chosenLaps(laps, chosen).indexes;

test('reguła próbek biegu zachowuje dotychczasowe granice dla biegu i pozostałych sesji', () => {
  const all = [1.49, 1.5, 5.5, 5.51, 12, 12.01, null].map(v => ({ v, c: 170 }));
  assert.deepEqual(runningSamples(all, 'endurance').map(x => x.v), [1.5, 5.5]);
  assert.deepEqual(runningSamples(all, 'speed').map(x => x.v), [1.5, 5.5, 5.51, 12]);
  const steps = [99, 100, 119, 120, 220, 221, 300, 301, null].map(c => ({ v: 4, c }));
  assert.deepEqual(runningSamples(steps, 'endurance').map(x => x.c), [120, 220]);
  assert.deepEqual(runningSamples(steps, 'match').map(x => x.c), [100, 119, 120, 220, 221, 300]);
});

test('zakres próbek ma pełne sekundy i nie wychodzi poza okrążenie', () => {
  const records = samples(0, 20, {}), whole = { start: 5000, end: 15500 };
  assert.deepEqual(selectSamples(records, whole).map(x => x.t / 1000), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(selectSamples(records, whole, 2, 4).map(x => x.t / 1000), [7, 8]);
  assert.deepEqual(selectSamples(records, whole, 0, 99).at(-1).t, 15000);
});

test('średnie próbek: tempo ze średniej prędkości, brak pomiaru pozostaje brakiem', () => {
  assert.deepEqual(sampleStats([{ v: 3, h: 140, c: 160 }, { v: 5, h: null, c: 180 }]), { hr: 140, pace: 250, cadence: 170 });
  assert.deepEqual(sampleStats([]), { hr: null, pace: null, cadence: null });
  assert.equal(sampleStats([{ v: 4, h: null, c: 170 }]).hr, null);
});

test('wynik okrążenia w porównaniu jest taki sam jak w analizie całego okrążenia', () => {
  const laps = [lap(0, 60), lap(60, 120)];
  const records = [...samples(0, 60, { v: 2, c: 100 }), ...samples(60, 90, { v: 4.2 }), ...samples(90, 120, { v: 3.9, h: 170 })];
  for (const group of ['endurance', 'speed']) laps.forEach((one, i) => {
    const selected = selectSamples(records, one, 0, 60), running = runningSamples(selected, group);
    const { hr, pace, cadence, qualified, total } = lapResult({ laps, records }, i, group);
    assert.deepEqual({ hr, pace, cadence, qualified, total }, { ...sampleStats(running), qualified: running.length, total: selected.length });
  });
  assert.equal(lapResult({ laps, records }, 0, 'endurance').qualified, 0);
  assert.equal(lapResult({ laps, records }, 0, 'endurance').pace, null);
});

test('wykluczone okrążenie nie ma wyników próbek ani miejsca na wykresie', () => {
  const laps = [lap(0, 60), lap(60, 120, { invalid: true }), lap(120, 180)], fit = { laps, records: samples(0, 180, {}) };
  const results = laps.map((_, i) => lapResult(fit, i, 'endurance'));
  assert.deepEqual([results[1].pace, results[1].hr, results[1].qualified], [null, null, null]);
  const chart = lapChart(results, 'pace');
  assert.equal(chart.match(/<i style/g).length, 2);
  assert.match(chart, /Bez wartości: okrążenie 2 \(podejrzany zapis\)/);
  assert.equal(lapChart(results, 'time').match(/<i style/g).length, 2);
});

test('wykres nazywa każdy brak i nie rysuje zera ani linii', () => {
  const laps = [lap(0, 60), lap(60, 120), lap(120, 180), lap(180, 240)];
  const records = [...samples(0, 60, {}), ...samples(60, 120, { v: 1, c: 60 }), ...samples(180, 240, { h: null })];
  const results = laps.map((_, i) => lapResult({ laps, records }, i, 'endurance')), chart = lapChart(results, 'hr');
  assert.match(chart, /okrążenie 2 \(brak zakwalifikowanych próbek\), okrążenie 3 \(brak próbek\), okrążenie 4 \(brak pomiaru\)/);
  assert.equal(chart.match(/<i style/g).length, 1);
  assert.doesNotMatch(chart, /<line|polyline/);
  assert.match(lapChart(results.slice(1, 3), 'pace'), /Brak wartości do pokazania/);
});

test('szybsze tempo stoi wyżej, a wyższe tętno wyżej', () => {
  const laps = [lap(0, 60), lap(60, 120)], records = [...samples(0, 60, { v: 4, h: 150 }), ...samples(60, 120, { v: 4.5, h: 165 })];
  const results = laps.map((_, i) => lapResult({ laps, records }, i, 'endurance'));
  const tops = metric => [...lapChart(results, metric).matchAll(/<i style="top:([\d.]+)%/g)].map(x => Number(x[1]));
  for (const metric of ['pace', 'hr']) { const [first, second] = tops(metric); assert(second < first, metric); }
  assert.match(lapChart(results, 'pace'), /Od 3:42\/km do 4:10\/km\. Wyżej znaczy szybciej\./);
});

test('wybór: pojedynczo, wszystkie, co drugie od wskazanego, w kolejności zapisu', () => {
  const laps = Array.from({ length: 9 }, (_, i) => lap(i * 60, i * 60 + 60));
  let chosen = toggleLap(laps, toggleLap(laps, [], 5), 1);
  assert.deepEqual(indexes(laps, chosen), [1, 5]);
  assert.deepEqual(indexes(laps, everySecondLap(laps, chosen)), [1, 3, 5, 7]);
  assert.deepEqual(everySecondLap(laps, []), []);
  chosen = toggleLap(laps, chosen, 1);
  assert.deepEqual(indexes(laps, chosen), [5]);
  assert.equal(toggleLap(laps, chosen, 40), chosen);
  assert.equal(allLaps(laps).length, 9);
});

test('po odświeżeniu wybór idzie za okrążeniem, a brakujące jest nazwane', () => {
  const laps = [lap(0, 60), lap(60, 120), lap(120, 180)], chosen = allLaps(laps).slice(1);
  const fresh = [lap(0, 30), lap(30, 60), lap(60, 120)];
  assert.deepEqual(chosenLaps(fresh, chosen), { indexes: [2], lost: ['Okrążenie 3'] });
  const view = lapCompareView({ laps: fresh, records: [] }, { group: 'endurance', chosen, label });
  assert.match(view, /nie ma już wybranych wcześniej okrążeń: Okrążenie 3/);
  assert.match(view, /Wybierz co najmniej dwa okrążenia/);
  assert.deepEqual(chosenLaps(fresh, toggleLap(fresh, chosen, 0)).lost, []);
});

test('widok: nic nie jest zaznaczone z góry, zakresy są rozdzielone, zero nie zastępuje braku', () => {
  const laps = [lap(0, 60), lap(60, 120, { distance: 0, hr: null }), lap(120, 180, { invalid: true })], fit = { laps, records: samples(0, 60, {}) };
  const start = lapCompareView(fit, { group: 'endurance', label, part: 'Połowa <2>' });
  assert.doesNotMatch(start, /aria-pressed="true"|<table/);
  assert.match(start, /tylko tej części: Połowa &lt;2&gt;/);
  const view = lapCompareView(fit, { group: 'endurance', chosen: allLaps(laps), label });
  assert.match(view, /<h4>Całe okrążenie<\/h4>[\s\S]*<h4>Próbki biegu<\/h4>/);
  assert.match(view, /<td>0,00 km<\/td><td>—<\/td>/);
  assert.match(view, /<td>—<\/td><td>—<\/td><td>—<\/td><td>0 z 0<\/td>/);
  assert.match(view, /⚠ Wykluczone/);
});
