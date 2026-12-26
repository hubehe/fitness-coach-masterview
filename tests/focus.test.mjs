import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorOrder, heldOffset } from '../assets/v3-focus.js';
import { fitChoiceFrom, fitSelectionFor, lapLength } from '../assets/v3-detail.js';

const item = (key, top, bottom = top + 40) => ({ key, el: key, top, bottom });

test('miejsce na stronie wyznacza używany element, a potem pierwszy widoczny', () => {
  const items = [item('nad', -90), item('pierwszy', 10), item('przycisk', 300), item('pod', 900)];
  assert.deepEqual(anchorOrder(items, 700, ['przycisk', null]).map(x => x.key), ['przycisk', 'pierwszy', 'przycisk']);
  assert.deepEqual(anchorOrder(items, 700, ['pod']).map(x => x.key), ['pierwszy', 'przycisk']);
});

test('ukryty element nie jest punktem odniesienia', () => {
  assert.deepEqual(anchorOrder([item('ukryty', 0, 0)], 700), []);
});

test('przesunięcie liczy się od elementu, który nadal istnieje', () => {
  const anchors = [{ key: 'usunięty', top: 100 }, { key: 'zostaje', top: 200 }];
  assert.equal(heldOffset(anchors, new Map([['zostaje', 260]])), 60);
  assert.equal(heldOffset(anchors, new Map()), 0);
  assert.equal(heldOffset([], new Map([['zostaje', 260]])), 0);
});

const lap = (start, end, extra = {}) => ({ start, end, ...extra });
const laps = [lap(0, 60000, { invalid: true }), lap(60000, 360500), lap(360500, 400000)];

test('pierwszy wybór okrążenia FIT pozostaje bez zmian', () => {
  assert.deepEqual(fitSelectionFor(laps, null, 2), { lap: 2, from: 0, to: 39, lost: false });
  assert.deepEqual(fitSelectionFor(laps, null, undefined), { lap: 1, from: 0, to: 300, lost: false });
  assert.deepEqual(fitSelectionFor([], null, undefined), { lap: 0, from: 0, to: 0, lost: false });
});

test('odświeżenie zachowuje okrążenie i fragment, także przy zmianie numeracji', () => {
  const choice = { start: 60000, end: 360500, from: 30, to: 90 };
  assert.deepEqual(fitSelectionFor(laps, choice, 2), { lap: 1, from: 30, to: 90, lost: false });
  assert.deepEqual(fitSelectionFor(laps.slice(1), choice, 1), { lap: 0, from: 30, to: 90, lost: false });
});

test('okrążenie, którego już nie ma, nie przenosi starego fragmentu', () => {
  assert.deepEqual(fitSelectionFor(laps, { start: 1, end: 2, from: 30, to: 90 }, 2), { lap: 2, from: 0, to: 39, lost: true });
  assert.equal(lapLength(undefined), 0);
});

test('odpowiedź FIT bez okrążeń nie blokuje wyjścia ze szczegółów', () => {
  assert.equal(fitChoiceFrom(null), null);
  assert.equal(fitChoiceFrom({ id: '1', fit: {}, lap: 0, from: 0, to: 0 }), null);
  assert.equal(fitChoiceFrom({ id: '1', fit: { laps: [] }, lap: 0, from: 0, to: 0 }), null);
  assert.deepEqual(fitChoiceFrom({ id: '1', fit: { laps }, lap: 1, from: 5, to: 9 }), { id: '1', from: 5, to: 9, start: 60000, end: 360500 });
});
