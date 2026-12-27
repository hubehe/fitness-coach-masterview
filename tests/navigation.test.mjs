import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorScroll, createNavigation, findAnchor, returnLabel } from '../assets/v3-navigation.js';

// Uproszczona historia przeglądarki: przejście ucina wpisy „Dalej”.
function browser(hash = '') {
  const stack = [{ hash, state: null }];
  let index = 0;
  const history = {
    get state() { return stack[index].state; },
    replaceState(state, _, next) {
      stack[index] = { hash: next ?? stack[index].hash, state: structuredClone(state) };
    },
    go(delta) { index = Math.max(0, Math.min(stack.length - 1, index + delta)); },
  };
  const location = { get hash() { return stack[index].hash; } };
  let runs = 0;
  const start = () => createNavigation(history, location, () => `run-${++runs}`);
  const b = {
    stack, history, location, start, navigation: start(),
    get hashes() { return stack.map(item => item.hash); },
    sync: () => b.navigation.sync(entry => ({ page: entry.hash.slice(1).split('/')[0] || 'overview' })),
    open(next) {
      stack.splice(index + 1, Infinity, { hash: next, state: null });
      index += 1;
      return b.sync();
    },
    go(delta) { history.go(delta); return b.sync(); },
    back() {
      const moved = b.navigation.back('#training');
      return { moved, ...b.sync() };
    },
  };
  b.sync();
  return b;
}
const origin = b => b.navigation.origin()?.view.page ?? null;

test('powrót cofa historię, a kolejne Wstecz nie otwiera szczegółów ponownie', () => {
  const b = browser('#overview');
  b.open('#strength');
  b.open('#session/a');
  assert.equal(origin(b), 'strength');
  const { moved, arrival, entry } = b.back();
  assert.deepEqual([moved, arrival, entry.hash], [true, 'return', '#strength']);
  assert.equal(b.go(-1).entry.hash, '#overview');
  b.go(2);
  assert.equal(b.location.hash, '#session/a');
  assert.equal(origin(b), 'strength');
});

test('ta sama sesja pamięta osobne miejsce każdego wejścia', () => {
  const b = browser('#overview');
  b.open('#session/a');
  b.back();
  b.open('#training');
  b.open('#session/a');
  assert.equal(origin(b), 'training');
  b.open('#planner/2026-12-26/2');
  b.open('#session/a');
  assert.equal(origin(b), 'planner');
  b.go(-2);
  assert.equal(origin(b), 'training');
});

test('dwa wejścia do tego samego modułu mają niezależny widok', () => {
  const b = browser('#strength');
  const first = b.navigation.sync().entry;
  b.open('#session/a');
  const second = b.open('#strength').entry;
  assert.notEqual(second, first);
  assert.equal(second.view, null);
  assert.equal(b.go(-2).entry, first);
});

test('przejście ze szczegółów do szczegółów prowadzi do pierwotnego ekranu', () => {
  const b = browser('#running');
  b.open('#session/a');
  b.open('#session/b');
  assert.equal(origin(b), 'running');
  assert.equal(b.back().entry.hash, '#running');
});

test('bez miejsca wejścia powrót zastępuje szczegóły Dziennikiem', () => {
  const b = browser('#session/a');
  assert.equal(origin(b), null);
  const { moved, arrival, entry } = b.back();
  assert.deepEqual([moved, arrival, entry.hash], [false, 'new', '#training']);
  assert.deepEqual(b.hashes, ['#training']);
});

test('po odświeżeniu nie odtwarza kontekstu i zachowuje kolejność historii', () => {
  const b = browser('#strength');
  b.open('#session/a');
  b.navigation = b.start();
  assert.equal(b.sync().arrival, 'start');
  assert.equal(origin(b), null);
  // Wpis sprzed odświeżenia nie jest nowym przejściem ze szczegółów.
  assert.equal(b.go(-1).arrival, 'new');
  b.go(1);
  assert.equal(origin(b), null);
  b.back();
  assert.deepEqual(b.hashes, ['#strength', '#training']);
  b.open('#session/b');
  assert.equal(origin(b), 'training');
  assert.equal(b.back().entry.hash, '#training');
});

test('wylogowanie i zmiana konta usuwają wszystkie miejsca wejścia', () => {
  const b = browser('#strength');
  b.open('#session/a');
  b.navigation.reset();
  assert.equal(b.navigation.origin(), null);
  b.sync();
  assert.equal(origin(b), null);
  const { arrival, entry } = b.go(-1);
  assert.deepEqual([arrival, entry.view], ['new', null]);
});

test('ponowne pobranie danych i zmiana adresu w miejscu nie tworzą nowego wpisu', () => {
  const b = browser('#planner/2026-12-26');
  assert.equal(b.sync().arrival, null);
  b.history.replaceState(b.history.state, '', '#planner');
  assert.equal(b.sync().arrival, null);
  b.open('#session/a');
  assert.equal(b.navigation.origin().hash, '#planner');
  assert.equal(b.sync().arrival, null);
  assert.equal(origin(b), 'planner');
});

test('ponowiony odnośnik do otwartego ekranu nie gubi jego wpisu', () => {
  const b = browser('#overview');
  b.stack[0].state = null;
  assert.equal(b.sync().arrival, null);
  b.open('#session/a');
  assert.equal(b.back().arrival, 'return');
});

test('sąsiednie wpisy o tym samym adresie są rozróżniane', () => {
  const b = browser('#training');
  b.open('#session/a');
  b.navigation = b.start();
  b.sync();
  b.back();
  assert.deepEqual(b.hashes, ['#training', '#training']);
  assert.equal(b.navigation.movedSilently(), false);
  b.history.go(-1);
  assert.equal(b.navigation.movedSilently(), true);
  assert.equal(b.sync().arrival, 'new');
  assert.equal(b.navigation.movedSilently(), false);
  b.open('#session/b');
  assert.equal(b.back().arrival, 'return');
});

test('podwójne kliknięcie powrotu cofa tylko raz', () => {
  const b = browser('#overview');
  b.open('#strength');
  b.open('#session/a');
  b.navigation.back('#training');
  b.navigation.back('#training');
  assert.equal(b.sync().entry.hash, '#strength');
});

test('nowe przejście po cofnięciu usuwa porzucone wpisy', () => {
  const b = browser('#strength');
  b.open('#session/a');
  b.back();
  b.open('#session/b');
  assert.equal(origin(b), 'strength');
  b.back();
  assert.deepEqual(b.hashes, ['#strength', '#session/b']);
});

test('w historii przeglądarki jest tylko numer wpisu', () => {
  const b = browser('#strength');
  b.navigation.sync();
  b.stack.push({ hash: '#session/a', state: null });
  b.history.go(1);
  b.navigation.sync(() => ({ page: 'strength', settings: { exercise: 'Romanian deadlift', search: 'Roman' } }));
  for (const { state } of b.stack) assert.deepEqual(Object.keys(state.aph).sort(), ['id', 'position', 'run']);
  assert.ok(!JSON.stringify(b.stack).includes('Roman'));
});

test('szczegóły pamiętają swoje miejsce, gdy ekran źródłowy zmienił się później', () => {
  const b = browser('#strength');
  const leave = region => () => ({ page: 'strength', settings: { exercise: 'Back squat' }, anchor: region && { region } });
  b.stack.push({ hash: '#session/a', state: null });
  b.history.go(1);
  b.navigation.sync(leave('Back squat'));
  b.history.go(-1);
  b.navigation.sync(() => ({ page: 'session' }));
  b.history.go(1);
  b.navigation.sync(leave(null));
  assert.equal(returnLabel(b.navigation.origin()), 'Wróć do historii ćwiczenia: Back squat');
});

test('etykieta wskazuje moduł, a historia ćwiczenia jego nazwę', () => {
  assert.equal(returnLabel(), 'Wróć do Dziennika');
  assert.equal(returnLabel({ view: { page: 'overview' } }), 'Wróć do ekranu Dziś');
  assert.equal(returnLabel({ view: { page: 'planner' } }), 'Wróć do planu');
  const strength = region => ({ view: { page: 'strength', settings: { exercise: 'Back squat' } }, anchor: region && { region } });
  assert.equal(returnLabel(strength('Back squat')), 'Wróć do historii ćwiczenia: Back squat');
  assert.equal(returnLabel(strength('Sesje siłowe')), 'Wróć do siły i mocy');
  assert.equal(returnLabel(strength(null)), 'Wróć do siły i mocy');
});

test('miejsce wejścia to konkretna sesja w konkretnej sekcji', () => {
  const links = [
    { href: '#session/a', region: 'Dzisiaj' }, { href: '#session/b', region: 'Ostatnie sesje' },
    { href: '#session/a', region: 'Ostatnie sesje' }, { href: '#session/a', region: 'Ostatnie sesje' },
  ];
  assert.equal(findAnchor({ href: '#session/a', region: 'Ostatnie sesje', index: 1 }, links), links[3]);
  assert.equal(findAnchor({ href: '#session/a', region: 'Dzisiaj', index: 4 }, links), links[0]);
  assert.equal(findAnchor({ href: '#session/c', region: 'Ostatnie sesje', index: 0 }, links), null);
  assert.equal(findAnchor({ href: '#session/b', region: 'Dzisiaj', index: 0 }, links), null);
  assert.equal(findAnchor(null, links), null);
});

test('element wraca na swoją wysokość i mieści się w oknie', () => {
  const at = values => anchorScroll({ scroll: 100, top: 900, height: 60, savedTop: 300, viewport: 844, ...values });
  assert.equal(at({}), 700);
  assert.equal(at({ savedTop: 700, viewport: 390 }), 670);
  assert.equal(at({ savedTop: -20 }), 1000);
});

test('powrót do listy cofa historię tylko wtedy, gdy jednostkę otwarto z listy', () => {
  const list = hash => hash === '#planner';
  const b = browser('#planner');
  b.open('#planner/2026-12-21/1');
  assert.equal(b.navigation.backTo(list), true);
  assert.equal(b.sync().arrival, 'return');
  assert.equal(b.location.hash, '#planner');
  // Z ekranu Dziś albo po odświeżeniu nie ma listy do cofnięcia.
  b.go(1); b.open('#overview'); b.open('#planner/2026-12-22/1');
  assert.equal(b.navigation.backTo(list), false);
  b.navigation = b.start(); b.sync();
  assert.equal(b.navigation.backTo(list), false);
});
