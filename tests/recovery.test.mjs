import test from 'node:test';
import assert from 'node:assert/strict';
import { baselineOf, nightsView, recentNights, recoveryNow, recoveryView } from '../assets/v3-recovery.js';
import { timeChart } from '../assets/v3-chart.js';

const today = '2026-12-26';
const row = (calendar_date, extra = {}) => ({ calendar_date, sleep_seconds: null, hrv_last_night_ms: null, resting_hr_bpm: null, ...extra });
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('każda metryka ma własną datę ostatniego pomiaru', () => {
  const daily = [row('2026-12-26', { hrv_last_night_ms: 81 }), row('2026-12-25', { sleep_seconds: 28800 }), row('2026-12-20', { resting_hr_bpm: 48 })];
  assert.deepEqual(recoveryNow(daily, today).map(({ latest }) => latest.date), ['2026-12-25', '2026-12-26', '2026-12-20']);
  const view = text(recoveryView(daily, today));
  assert.match(view, /Sen 8 h 00 min 25\.12\.2026 · wczoraj/);
  assert.match(view, /Nocne HRV 81 ms 26\.12\.2026 · dziś/);
  assert.match(view, /Tętno spoczynkowe 48 bpm 20\.12\.2026 · 6 dni temu/);
});

test('sen 7 h i 8 h z trzech nocy to średnia 7 h 30 min z 2/3 pomiarów', () => {
  const daily = [row('2026-12-26', { sleep_seconds: 25200 }), row('2026-12-24', { sleep_seconds: 28800 }), row('2026-12-23', { sleep_seconds: 3600 })];
  assert.deepEqual(recoveryNow(daily, today)[0].average, { nights: 3, value: 27000, count: 2 });
  assert.match(text(recoveryView(daily, today)), /Średnia z 3 nocy: 7 h 30 min \(pomiary: 2\/3\)/);
  // Stary pomiar zostaje z datą, ale nie wchodzi do średniej.
  const old = text(recoveryView([row('2026-12-01', { sleep_seconds: 25200, hrv_last_night_ms: 70 })], today));
  assert.match(old, /7 h 00 min 01\.12\.2026 · 25 dni temu Średnia z 3 nocy: — \(pomiary: 0\/3\)/);
  assert.match(old, /Średnia z 7 nocy: — \(pomiary: 0\/7\)/);
});

test('status i zakres bazowy HRV pochodzą z dnia pomiaru HRV', () => {
  const daily = [row('2026-12-26', { sleep_seconds: 25200, hrv_status: 'LOW', hrv_baseline_low_ms: 60, hrv_baseline_high_ms: 90 }),
    row('2026-12-05', { hrv_last_night_ms: 80, hrv_status: 'BALANCED', hrv_baseline_low_ms: 70, hrv_baseline_high_ms: 95 })];
  assert.deepEqual(recoveryNow(daily, today)[1].hrv, { status: 'BALANCED', baseline: [70, 95] });
  const view = text(recoveryView(daily, today));
  assert.match(view, /Zakres bazowy Garmin z tego dnia: 70–95 ms/);
  assert.doesNotMatch(view, /60–90/);
  assert.equal(baselineOf({ hrv_baseline_low_ms: 70 }), null);
  assert.match(text(recoveryView([row(today, { hrv_last_night_ms: 80 })], today)), /Brak statusu Brak zakresu bazowego Garmin z tego dnia/);
});

test('trzy ostatnie dni są zawsze widoczne, a jawne zero to nie brak', () => {
  const daily = [row('2026-12-26', { sleep_seconds: 0, resting_hr_bpm: 47 }), row('2026-12-24', { hrv_last_night_ms: 77 }), row('2026-12-23', { sleep_seconds: 100 })];
  assert.deepEqual(recentNights(daily, today), [
    { date: '2026-12-26', values: [0, null, 47] },
    { date: '2026-12-25', values: [null, null, null] },
    { date: '2026-12-24', values: [null, 77, null] },
  ]);
  const view = text(nightsView(daily, today));
  assert.match(view, /26\.12 0 h 00 min Brak 47 bpm .*25\.12 Brak danych z tego dnia .*24\.12 Brak 77 ms Brak/);
  assert.equal(text(nightsView([], today)).match(/Brak danych z tego dnia/g).length, 3);
  assert.equal(text(recoveryView([], today)).match(/Brak pomiaru/g).length, 3);
});

test('pasmo na wykresie HRV obejmuje tylko dni z własnym zakresem', () => {
  const point = (date, band) => ({ date, y: 80, band });
  const rects = html => [...html.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)].map(match => match.slice(1).map(Number));
  assert.deepEqual(rects(timeChart([point('2026-12-20', [70, 95]), point('2026-12-21', null), point('2026-12-22', [60, 90])], { unit: 'ms' })), [[0, 25], [75, 25]]);
  assert.deepEqual(rects(timeChart([point(today, [70, 95])], { unit: 'ms' })), [[0, 100]]);
  assert.deepEqual(rects(timeChart([point(today)], { unit: 'ms' })), []);
});
