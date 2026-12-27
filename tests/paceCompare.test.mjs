import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePaces, paceDifference } from '../assets/v3-running.js';

const point = (key, y, date = `2026-12-${key}`) => ({ key, y, date });
const points = [point('01', 370), point('08', 360), point('10', null), point('15', 352)];
const keys = result => [result.first.key, result.second.key];

test('6:00/km i 5:52/km: drugi pomiar jest o 8 s/km szybszy', () => {
  const result = comparePaces(points);
  assert.deepEqual([...keys(result), result.difference], ['08', '15', -8]);
  assert.equal(paceDifference(result.difference), '8 s/km szybciej');
  const reversed = comparePaces(points, [{ key: '15' }, { key: '08' }]);
  assert.equal(paceDifference(reversed.difference), '8 s/km wolniej');
  assert.equal(paceDifference(0), 'To samo tempo');
});

test('bez dwóch pomiarów nie ma różnicy', () => {
  for (const few of [[], [point('01', 370)], [point('01', 370), point('02', null)], [point('01', 370), point('02', 0)]]) assert.equal(comparePaces(few), null);
});

test('różnica zgadza się z tempem zaokrąglonym do sekundy', () => {
  assert.equal(comparePaces([point('01', 359.6), point('02', 351.4)]).difference, -9);
});

test('wybór spoza zakresu jest nazwany, a pomiary nigdy nie są tym samym biegiem', () => {
  const gone = comparePaces(points, [{ key: '10', date: '2026-12-10' }, { key: '08', date: '2026-12-08' }]);
  assert.deepEqual([keys(gone), gone.missing.map(({ date }) => date)], [['01', '08'], ['2026-12-10']]);
  assert.deepEqual(keys(comparePaces(points, [{ key: '15' }, null])), ['15', '08']);
  assert.deepEqual(keys(comparePaces(points, [null, { key: '01' }])), ['08', '01']);
  assert.deepEqual(keys(comparePaces(points, [{ key: '08' }, { key: '08' }])), ['01', '08']);
  assert.deepEqual(comparePaces(points).options.map(({ key }) => key), ['15', '08', '01']);
});
