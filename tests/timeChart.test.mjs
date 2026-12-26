import test from 'node:test';
import assert from 'node:assert/strict';
import { timeAxis, timeChart, valueAxis, valueText } from '../assets/v3-chart.js';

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
  assert.equal(valueText(330, 'pace'), '5:30 /km');
  assert.equal(valueText(0, 'kg'), '0 kg');
});
