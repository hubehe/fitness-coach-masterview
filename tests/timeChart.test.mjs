import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestPick, pickedPoint, readingParts, stepPick, timeAxis, timeChart, valueAxis, valueText } from '../assets/v3-chart.js';

const point = (date, y) => ({ date, y });
const count = (html, pattern) => (html.match(pattern) ?? []).length;
const series = html => count(html, /<line x1/g);
const dots = html => count(html, /<i style/g);
const days = (length, y) => Array.from({ length }, (_, i) => point(new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), y(i)));

test('przykład ze specyfikacji: tydzień jest siedem razy dłuższy niż dzień', () => {
  const [a, b, c] = timeAxis(['2026-12-01', '2026-12-02', '2026-12-09']).positions;
  assert.equal(a, 0);
  assert.equal(c, 1);
  assert(Math.abs((c - b) / (b - a) - 7) < 1e-9);
});

test('przełom roku i zmiana czasu nie zaburzają odstępów, a podpisy mają rok', () => {
  const { positions, ticks } = timeAxis(['2025-12-30', '2026-01-01', '2026-01-03']);
  assert.deepEqual(positions, [0, .5, 1]);
  assert.deepEqual(ticks.map(tick => tick.label), ['30.12.2025', '01.01.2026', '03.01.2026']);
  assert.deepEqual(timeAxis(['2026-10-24', '2026-10-25', '2026-10-26']).positions, [0, .5, 1]);
  assert.deepEqual(timeAxis(['2026-12-01', '2026-12-09']).ticks.map(tick => tick.label), ['01.12', '03.12', '05.12', '07.12', '09.12']);
  assert.deepEqual(timeAxis(['2026-12-01', '2026-12-07']).ticks.map(tick => tick.label), ['01.12', '04.12', '07.12']);
});

test('jeden pomiar i dwa pomiary z jednego dnia mają to samo miejsce i jeden podpis daty', () => {
  assert.deepEqual(timeAxis(['2026-12-01']).positions, [.5]);
  assert.deepEqual(timeAxis(['2026-12-01']).ticks.map(tick => [tick.at, tick.label]), [[.5, '01.12']]);
  const html = timeChart([point('2026-12-01', 70), point('2026-12-01', 75)], { unit: 'kg' });
  assert.equal(dots(html), 2);
  assert.equal(timeAxis(['2026-12-01', '2026-12-01']).ticks.length, 1);
});

test('brak pomiaru przerywa linię i nie staje się zerem', () => {
  const html = timeChart([point('2026-12-01', 50), point('2026-12-02', null), point('2026-12-03', 52), point('2026-12-04', 51)], { unit: 'ms' });
  assert.equal(series(html), 1);
  assert.equal(dots(html), 3);
  assert(!/NaN|>0</.test(html));
  assert.equal(dots(timeChart([point('2026-12-01', 0), point('2026-12-02', 2)], { unit: 'kg' })), 2);
  assert.match(timeChart([point('2026-12-01', null)]), /Brak pomiarów/);
});

test('90 pomiarów rysuje całą linię, a pomiar bez sąsiadów pozostaje widoczny', () => {
  assert.equal(series(timeChart(days(90, i => 60 + i % 7), { unit: 'ms' })), 89);
  const html = timeChart(days(90, i => i === 40 || i === 42 ? null : 60), { unit: 'ms' });
  assert.equal(series(html), 85);
  assert.equal(dots(html), 1);
});

test('podpisy wartości się nie powtarzają, także przy identycznych pomiarach', () => {
  for (const [values, options] of [[[24, 24, 24], { unit: 'kg' }], [[67.5, 72.5], { unit: 'kg' }], [[330, 331], { unit: 'pace' }], [[7.1, 8.4], { unit: 'h', lo: 0 }], [[48, 51], { unit: 'bpm' }], [[0, 0], { unit: 'kg' }]]) {
    const { min, max, ticks } = valueAxis(values, options);
    assert.equal(new Set(ticks).size, ticks.length);
    assert(ticks.length >= 3 && ticks.length <= 7, String(ticks));
    assert(min <= Math.min(...values) && max >= Math.max(...values) && min >= 0, String(ticks));
  }
  assert.equal(valueAxis([7.1, 8.4], { unit: 'h', lo: 0 }).min, 0);
});

test('wartość ma jednostkę i nie jest zaokrąglana do pełnych', () => {
  assert.equal(valueText(72.5, 'kg'), '72,5 kg');
  assert.equal(valueText(330, 'pace'), '5:30/km');
  assert.equal(valueText(0, 'kg'), '0 kg');
  assert.equal(valueText(7.25, 'h'), '7 h 15 min');
});

const pick = (date, key = date) => ({ key, date });

test('bez wyboru czytany jest najnowszy pomiar, a krok przechodzi przez każdy z nich', () => {
  const points = days(95, i => i === 50 || i === 94 ? null : 60 + i % 7);
  assert.equal(pickedPoint(points, null).point.date, points[93].date);
  const seen = [];
  let current = stepPick(points, null, 'first');
  for (let i = 0; i < 93; i++) { seen.push(current.date); current = stepPick(points, current, 1); }
  assert.deepEqual(seen, points.filter(item => item.y !== null).map(item => item.date));
  assert.equal(stepPick(points, stepPick(points, null, 'last'), 1).date, points[93].date);
  assert.equal(stepPick(points, stepPick(points, null, 'first'), -1).date, points[0].date);
  assert.equal(stepPick([point('2026-12-01', null)], null, 1), null);
});

test('dotknięcie wybiera najbliższą datę, a przy tej samej dacie najbliższą wartość', () => {
  const points = [{ key: 'a', ...point('2026-12-01', 70) }, { key: 'b', ...point('2026-12-01', 80) }, { key: 'c', ...point('2026-12-02', null) }, { key: 'd', ...point('2026-12-11', 75) }];
  const at = (x, y) => nearestPick(points, { unit: 'kg' }, x, y).key;
  assert.equal(at(0, .9), 'a');
  assert.equal(at(0, .1), 'b');
  assert.equal(at(.1, .1), 'b');
  assert.equal(at(.9, .9), 'd');
  assert.equal(nearestPick([point('2026-12-01', null)], {}, 0, 0), null);
});

test('odczyt ma pełną datę, wartość, źródło i link tylko do istniejącego treningu', () => {
  const training = readingParts([{ ...point('2026-12-24', 72.5), source: 'raport <b>', href: '#session/s%3A1' }], { unit: 'kg' }, null);
  assert.equal(training.text, 'czwartek, 24 grudnia 2026, 72,5 kg');
  assert.match(training.html, /72,5 kg[\s\S]*24 grudnia 2026[\s\S]*raport &lt;b&gt;[\s\S]*href="#session\/s%3A1"/);
  assert(!readingParts([{ ...point('2026-12-24', 80), source: 'Garmin' }], { unit: 'ms' }, null).html.includes('<a'));
});

test('wybór poza nowym zakresem jest nazwany i nie udaje innego pomiaru', () => {
  const points = [point('2026-12-20', 70), point('2026-12-24', 75)];
  assert.equal(pickedPoint(points, pick('2026-12-20')).point.y, 70);
  const missing = readingParts(points, { unit: 'kg' }, pick('2026-10-01'));
  assert.match(missing.html, /pomiaru z 01\.10\.2026 nie ma w tym widoku[\s\S]*75 kg/);
  assert(!readingParts(points, { unit: 'kg' }, pick('2026-12-20')).html.includes('nie ma'));
});

test('środowisko ma własny kształt, a linia nie przejmuje jego koloru', () => {
  const html = timeChart([{ date: '2026-12-01', y: 300, mark: 'outdoor' }, { date: '2026-12-08', y: 310, mark: 'treadmill', about: 'Bieżnia mechaniczna' }], { unit: 'pace' });
  assert.match(html, /class="env-mark outdoor"[\s\S]*class="env-mark treadmill"/);
  assert.match(html, /stroke="var\(--muted\)"/);
  assert.match(html, /Bieżnia mechaniczna/);
});

test('wspólny wybór treningu bez tego pomiaru jest nazwany', () => {
  const points = [{ key: 'a', date: '2026-12-01', y: 140 }, { key: 'b', date: '2026-12-08', y: null }];
  const pick = { key: 'b', date: '2026-12-08' }, brief = readingParts(points, { unit: 'bpm', brief: true }, pick);
  assert.match(readingParts(points, { unit: 'bpm' }, pick).html, /Trening z 08\.12\.2026 nie ma tego pomiaru/);
  // Wykres towarzyszący pokazuje brak, a nie wartość innego treningu.
  assert.match(brief.html, /8 grudnia 2026, brak pomiaru/);
  assert.deepEqual([brief.top, brief.left, /140/.test(brief.html)], [null, 100, false]);
});
