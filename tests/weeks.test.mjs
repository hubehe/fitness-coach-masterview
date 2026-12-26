import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { volume } from '../assets/v3-analytics.js';
import { stepWeek, weekAt, weekChart, weekReading, weekStart, weeklyVolume } from '../assets/v3-weeks.js';

const today = '2026-12-26';
const row = (date, group = 'endurance', extra = {}) => ({ date, group, kind: group, status: 'completed', duration: 3600, load: 60, ...extra });
const weeks = (rows, count = 8, options = {}) => weeklyVolume(rows, count, { today, ...options });

test('tydzień trwa od poniedziałku do niedzieli, także na przełomie roku', () => {
  assert.deepEqual(['2026-12-21', '2026-12-26', '2026-12-27', '2026-12-28'].map(weekStart), ['2026-12-21', '2026-12-21', '2026-12-21', '2026-12-28']);
  const result = weeklyVolume([row('2026-12-28'), row('2026-12-31'), row('2027-01-02')], 8, { today: '2027-01-02' });
  assert.deepEqual([result.at(-1).from, result.at(-1).to, result.at(-1).total.count], ['2026-12-28', '2027-01-03', 3]);
  assert.match(weekReading(result, 'count', null).html, /28\.12\.2026–03\.01\.2027/);
});

test('aktywność z późnego wieczoru UTC należy do tygodnia według Warszawy', () => {
  const rows = sessions({ activities: [{ garmin_activity_id: 1, activity_type: 'running', started_at_utc: '2026-12-20T23:30:00Z', duration_s: 600 }], sessions: [] });
  assert.equal(weeks(rows).at(-1).total.count, 1);
});

test('są kolejne tygodnie bez luk, a tylko ostatni jest w trakcie', () => {
  for (const count of [8, 12]) {
    const result = weeks([], count);
    assert.equal(result.length, count);
    assert.deepEqual(result.map(week => week.current), [...Array(count - 1).fill(false), true]);
    for (let i = 1; i < count; i++) assert.equal((Date.parse(result[i].from) - Date.parse(result[i - 1].from)) / 86400000, 7);
  }
});

test('suma kategorii i sumy tygodnia są takie jak w objętości z Analityki', () => {
  const rows = ['endurance', 'speed', 'strength', 'match', 'recovery', 'other'].map((group, i) => row(`2026-12-${15 + i}`, group, { load: i * 10 }));
  const week = weeks(rows).at(-2);
  assert.deepEqual({ categories: week.categories, total: week.total }, volume(rows));
  assert.equal(week.categories.reduce((sum, item) => sum + item.count, 0), week.total.count);
});

test('obciążenie 180 z 3 z 5 sesji jest opisane jako suma dostępnych pomiarów', () => {
  const rows = [60, 60, 60, null, null].map((load, i) => row(`2026-12-${15 + i}`, 'strength', { load }));
  const { html } = weekReading(weeks(rows), 'load', { key: '2026-12-14', date: '2026-12-14' });
  assert.match(html, /<strong>180,0<\/strong>/);
  assert.match(html, /warn">Suma pomiarów z 3 z 5 sesji/);
  assert.match(weekChart(weeks(rows), 'load'), /<em>\*<\/em>[\s\S]*180,0<small>3 z 5 sesji/);
  assert.doesNotMatch(weekChart(weeks(rows), 'count'), /<em>\*/);
});

test('tydzień bez sesji i brak pomiaru nie są zerem, a jawne zero zostaje', () => {
  const result = weeks([row('2026-12-15', 'strength', { load: null }), row('2026-12-08', 'strength', { load: 0 })]);
  const read = (key, metric) => weekReading(result, metric, { key, date: key }).html;
  assert.match(read('2026-11-30', 'count'), /Brak ukończonych sesji[\s\S]*nie jest potwierdzony wynik zerowy/);
  assert.match(read('2026-12-14', 'load'), /<strong>—<\/strong>[\s\S]*z 0 z 1 sesji/);
  assert.match(read('2026-12-07', 'load'), /<strong>0,0<\/strong>/);
  assert.match(weekChart(weeks([]), 'count'), /Brak ukończonych sesji/);
  assert.match(weekChart(weeks([row('2026-12-15', 'strength', { load: null })]), 'load'), /Brak pomiarów/);
});

test('sesja częściowa i zaplanowana nie wchodzą do sumy, a częściowa jest wymieniona', () => {
  const result = weeks([row('2026-12-15'), row('2026-12-16', 'match', { status: 'partial' }), row('2026-12-17', 'speed', { status: 'planned' })]);
  assert.deepEqual([result.at(-2).total.count, result.at(-2).partial], [1, 1]);
  assert.match(weekReading(result, 'count', { key: '2026-12-14' }).html, /Poza sumą: 1 sesja/);
});

test('aktywność Garmin z raportem jest liczona raz', () => {
  const rows = sessions({ activities: [{ garmin_activity_id: 1, activity_type: 'running', started_at_utc: '2026-12-15T10:00:00Z', duration_s: 600, training_load: 5 }], sessions: [{ id: 'a', garmin_activity_id: 1, session_date: '2026-12-15', status: 'completed' }] });
  assert.equal(weeks(rows).at(-2).total.count, 1);
});

test('tygodnie sprzed najstarszego pobranego wpisu są oznaczone osobno dla każdego źródła', () => {
  const data = { activities: [{ started_at_utc: '2026-12-09T10:00:00Z' }], sessions: [{ session_date: '2026-11-30' }] };
  const result = weeks([row('2026-12-09')], 8, { data });
  assert.deepEqual(result.slice(-4).map(week => week.missing.map(item => item.key)), [['activities'], ['activities'], [], []]);
  assert.deepEqual(result[0].missing.map(item => item.key), ['activities', 'sessions']);
  assert.match(weekReading(result, 'count', { key: '2026-12-07', date: '2026-12-07' }).html, /pobrane aktywności Garmin zaczynają się 09\.12\.2026/);
  assert.match(weekChart(result, 'count'), /Dane mogą być niepełne/);
  assert.deepEqual(weeks([row('2026-12-09')])[0].missing, []);
});

test('wybór tygodnia dotykiem i krokiem nie wychodzi poza zakres', () => {
  const result = weeks([row('2026-12-15')]);
  assert.equal(weekAt(result, -.1).key, result[0].from);
  assert.equal(weekAt(result, 1.05).key, result[7].from);
  assert.equal(weekAt(result, .51).key, result[4].from);
  assert.equal(stepWeek(result, null, -1).key, result[6].from);
  assert.equal(stepWeek(result, null, 1).key, result[7].from);
  assert.equal(stepWeek(result, stepWeek(result, null, 'first'), -1).key, result[0].from);
  assert.match(weekReading(result, 'count', { key: '2026-10-05', date: '2026-10-05' }).html, /tygodnia od 05\.10\.2026 nie ma w tym widoku/);
});

const sharedRows = (durations, extra = {}) => sessions({
  activities: durations.map((duration_s, i) => ({ garmin_activity_id: i + 1, session_id: 'a', activity_type: 'running', started_at_utc: `2026-12-15T1${i}:00:00Z`, duration_s, training_load: 50 })),
  sessions: [{ id: 'a', session_date: '2026-12-15', session_type: 'match', status: 'completed' }],
  runs: [{ session_id: 'a', duration_seconds: 5400, distance_m: 10000 }],
}, extra);

test('raport wspólny dla dwóch aktywności nie zawyża czasu tygodnia ani 28 dni', () => {
  for (const [durations, duration, timed] of [[[2700, null], 2700, 1], [[null, null], null, 0], [[2700, 2760], 5460, 2], [[2700, 0], 2700, 2]]) {
    const rows = sharedRows(durations), week = weeks(rows).at(-2);
    for (const total of [volume(rows).total, week.total, week.categories.find(item => item.group === 'match')]) {
      assert.deepEqual([total.count, total.duration, total.timed, total.load, total.loaded], [2, duration, timed, 100, 2], String(durations));
    }
  }
  assert.match(weekReading(weeks(sharedRows([2700, null])), 'duration', { key: '2026-12-14' }).html, /<strong>45 min<\/strong>[\s\S]*warn">Suma pomiarów z 1 z 2 sesji/);
});

test('wspólny raport jest rozpoznany także przy różnych rodzajach aktywności', () => {
  const rows = sharedRows([2700, null], { classifications: { 'g:2': 'easy' } });
  const { categories, total } = volume(rows);
  assert.deepEqual(categories.filter(item => item.count).map(item => [item.group, item.duration, item.timed]), [['endurance', null, 0], ['match', 2700, 1]]);
  assert.equal(total.duration, 2700);
});

test('raport jednej aktywności i sam raport nadal uzupełniają czas, a wartości źródłowe zostają', () => {
  assert.equal(volume(sharedRows([null])).total.duration, 5400);
  assert.equal(volume(sharedRows([])).total.duration, 5400);
  assert.deepEqual(sharedRows([2700, null]).map(row => row.duration).sort(), [2700, 5400]);
});
