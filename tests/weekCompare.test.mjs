import test from 'node:test';
import assert from 'node:assert/strict';
import { difference, pairLimits, pairView, weekPair } from '../assets/v3-week-compare.js';
import { weekReading, weeklyVolume } from '../assets/v3-weeks.js';

const today = '2026-12-26';
const row = (date, group = 'endurance', extra = {}) => ({ date, group, kind: group, status: 'completed', duration: 3600, load: 60, ...extra });
const many = (from, count, ...rest) => Array.from({ length: count }, (_, i) => row(`2026-12-${String(from + i).padStart(2, '0')}`, ...rest));
const weeks = (rows, options = {}) => weeklyVolume(rows, 8, { today, ...options });
const total = week => week.total;
const text = html => html.replace(/<option.*?<\/option>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('domyślnie są dwa ostatnie zakończone tygodnie, a wybór nigdy nie daje tego samego', () => {
  const list = weeks([]), pick = choice => { const { a, b } = weekPair(list, choice); return [a.from, b.from]; };
  assert.deepEqual(pick({}), ['2026-12-07', '2026-12-14']);
  assert.deepEqual(pick({ a: '2026-12-14' }), ['2026-12-14', '2026-12-07']);
  assert.deepEqual(pick({ b: '2026-12-07' }), ['2026-11-30', '2026-12-07']);
  assert.deepEqual(pick({ a: '2026-12-21', b: '2026-11-02' }), ['2026-12-21', '2026-11-02']);
  for (const { from } of list) for (const side of ['a', 'b']) assert.notEqual(...pick({ [side]: from }));
  assert.equal(weekPair(list, { a: '2020-01-06' }).lost, true);
  assert.equal(weekPair(list, {}).lost, false);
});

test('4 i 6 sesji to różnica dwóch sesji, a sumy są takie jak na wykresie', () => {
  const list = weeks([...many(7, 4), ...many(14, 6, 'strength')]), pair = weekPair(list);
  assert.deepEqual(difference(pair, total, 'count'), { value: 2, text: '+2' });
  assert.equal(difference({ a: pair.b, b: pair.a }, total, 'duration').text, '−02:00:00');
  assert.equal(difference({ a: pair.a, b: pair.a }, total, 'load').text, 'bez różnicy');
  const view = text(pairView(list, {}, 'count'));
  for (const metric of ['count', 'duration', 'load']) {
    const shown = /<strong>(.*?)<\/strong>/.exec(weekReading(list, metric, { key: '2026-12-14' }).html)[1].replace(/ sesji$/, '');
    assert.ok(view.includes(` ${shown} `), shown);
  }
  // Brak siły w tygodniu z innymi sesjami to policzone zero.
  assert.match(view, /Siła 0 6 \+6/);
  assert.match(view, /Biegi 4 0 −4/);
  assert.doesNotMatch(view, /Mecze/);
});

test('tydzień w trakcie, pusty lub z lukami nie daje różnicy, tylko dostępne sumy', () => {
  const rows = [...many(7, 2), ...many(14, 3), ...many(21, 1)];
  const current = weekPair(weeks(rows), { b: '2026-12-21' });
  assert.deepEqual(pairLimits(current), ['tydzień B jeszcze trwa']);
  assert.equal(difference(current, total, 'count').value, null);
  assert.match(text(pairView(weeks(rows), { b: '2026-12-21' }, 'count')), /Różnica nie jest liczona: tydzień B jeszcze trwa/);
  const blank = text(pairView(weeks(many(14, 3)), {}, 'count'));
  assert.match(blank, /Sesje — 3 —/);
  assert.match(blank, /nie jest potwierdzony wynik zerowy/);
  const short = weeks(rows, { data: { activities: [{ started_at_utc: '2026-12-09T10:00:00Z' }], sessions: [] } });
  assert.match(text(pairView(short, {}, 'count')), /dane tygodnia A mogą być niepełne.*Sesje 2 3 —/);
});

test('niepełne pomiary pokazują sumę i zakres, ale bez różnicy', () => {
  const list = weeks([...many(7, 3), ...many(14, 3), row('2026-12-18', 'match', { load: null }), row('2026-12-19', 'speed', { status: 'partial' })]), pair = weekPair(list);
  assert.deepEqual(difference(pair, total, 'load'), { value: null, text: '—', partly: true });
  assert.equal(difference(pair, total, 'duration').text, '+01:00:00');
  const view = text(pairView(list, {}, 'load'));
  assert.match(view, /Obciążenie Garmin 180,0 180,0 3 z 4 sesji — brak części pomiarów/);
  assert.match(view, /Mecze — — 0 z 1 sesji —/);
  assert.match(view, /Poza sumą: 1 sesja/);
  // Jawne zero obciążenia jest pomiarem.
  assert.equal(difference(weekPair(weeks([...many(7, 1, 'other', { load: 0 }), ...many(14, 1)])), total, 'load').text, '+60,0');
});
