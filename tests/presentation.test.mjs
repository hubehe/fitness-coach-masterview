import test from 'node:test';
import assert from 'node:assert/strict';
import { pace, time, sessions } from '../assets/v3-model.js';
import {
  activityStatusLabel, countedUnit, formatCount, formatDuration, formatSegmentDuration, hrvStatusLabel, sessionStatusLabel,
} from '../assets/v3-format.js';

test('czas treningu i podsumowania ma polskie jednostki, także na progach', () => {
  for (const [seconds, expected] of [
    [0, '0 s'], [45, '45 s'], [59, '59 s'], [60, '1 min'], [61, '1 min 1 s'],
    [300, '5 min'], [2550, '42 min 30 s'], [3599, '59 min 59 s'], [3600, '1 h'],
    [3601, '1 h 1 s'], [6900, '1 h 55 min'], [29600, '8 h 13 min 20 s'],
    [90005, '25 h 5 s'], ['300', '5 min'],
  ]) assert.equal(formatDuration(seconds), expected);
});

test('brak czasu i jawne zero pozostają rozróżnialne dla treningu i odcinka', () => {
  for (const format of [formatDuration, formatSegmentDuration]) {
    for (const value of [null, undefined, '', NaN, Infinity, -1]) assert.equal(format(value), '—');
    assert.equal(format(0), '0 s');
  }
  assert.equal(formatCount(null, 'session'), '—');
  assert.equal(formatCount(0, 'session'), '0 sesji');
});

test('czas odcinka zachowuje ułamki sekundy i polski przecinek', () => {
  assert.equal(formatSegmentDuration(0.125), '0,125 s');
  assert.equal(formatSegmentDuration(12.375), '12,375 s');
  assert.equal(formatSegmentDuration(59.999), '59,999 s');
  assert.equal(formatSegmentDuration(60.125), '1 min 0,125 s');
  assert.equal(formatSegmentDuration(61.2), '1 min 1,2 s');
  assert.equal(formatSegmentDuration(3600.01), '1 h 0,01 s');
});

test('tempo oraz zegar osi i suwaków FIT używają dotychczasowego zapisu', () => {
  assert.equal(pace(315), '5:15/km');
  assert.equal(pace(314.8), '5:15/km');
  assert.equal(pace(359.8), '6:00/km');
  assert.equal(pace(null), '—');
  assert.equal(pace(0), '—');
  assert.equal(time(0), '0:00');
  assert.equal(time(59), '0:59');
  assert.equal(time(60), '1:00');
  assert.equal(time(3599), '59:59');
  assert.equal(time(3600), '60:00');
  assert.equal(time(null), '—');
});

test('odmiana liczebników uwzględnia wyjątki 12–14 oraz liczby powyżej 20', () => {
  for (const [value, expected] of [
    [1, '1 seria'], [2, '2 serie'], [5, '5 serii'], [12, '12 serii'],
    [14, '14 serii'], [21, '21 serii'], [22, '22 serie'], [112, '112 serii'],
  ]) assert.equal(formatCount(value, 'set'), expected);
  for (const [value, expected] of [[1, '1 sesja'], [3, '3 sesje'], [5, '5 sesji']]) {
    assert.equal(formatCount(value, 'session'), expected);
  }
  assert.equal(countedUnit(1, 'day'), 'dzień');
  assert.equal(countedUnit(2, 'day'), 'dni');
  assert.equal(formatCount(3, 'qualifyingSession'), '3 kwalifikujące się sesje');
});

test('statusy i rodzaje sesji mają polskie etykiety, a wartości zapisane pozostają dostępne', () => {
  for (const [status, label] of [
    ['completed', 'Wykonano'], ['planned', 'Zaplanowano'], ['partial', 'Wykonano częściowo'],
    ['cancelled', 'Odwołano'], ['rest', 'Odpoczynek'], ['skipped', 'Pominięto'],
  ]) assert.equal(sessionStatusLabel(status), label);
  assert.equal(hrvStatusLabel('BALANCED'), 'W równowadze');
  assert.equal(hrvStatusLabel('UNBALANCED'), 'Poza równowagą');
  assert.equal(hrvStatusLabel('LOW'), 'Niski');
  assert.equal(hrvStatusLabel('NONE'), 'Brak statusu');
  assert.equal(hrvStatusLabel(null), 'Brak statusu');
  assert.equal(hrvStatusLabel('OTHER_CODE'), 'Nierozpoznany status');
  assert.equal(sessionStatusLabel('constructor'), 'Nierozpoznany status');
  assert.equal(sessionStatusLabel(null), 'Brak statusu');

  const activity = {
    garmin_activity_id: 1, started_at_utc: '2026-12-25T10:00:00Z', activity_name: 'Synthetic Run',
  };
  const report = { garmin_activity_id: 1, id: 'synthetic', status: 'partial', user_notes: 'Synthetic Notes' };
  const set = { session_id: 'synthetic', exercise_name: 'Synthetic Squat' };
  const [row] = sessions({ activities: [activity], sessions: [report], sets: [set] }, {
    classifications: { 'g:1': 'easy' },
  });
  assert.equal(row.name, 'Baza tlenowa · spokojny bieg');
  assert.equal(row.kind, 'easy');
  assert.equal(row.status, 'partial');
  assert.equal(row.a.activity_name, activity.activity_name);
  assert.equal(row.s.user_notes, report.user_notes);
  assert.equal(row.sets[0].exercise_name, set.exercise_name);
});

test('etykieta wykonania odróżnia status raportu, raport bez statusu i sam zapis Garmin', () => {
  const activities = [{
    garmin_activity_id: 7, activity_type: 'running', started_at_utc: '2026-12-25T10:00:00Z',
  }];
  const reports = [
    { id: 'without-status', session_date: '2026-12-25' },
    { id: 'complete', session_date: '2026-12-25', status: 'completed' },
    { id: 'partial', session_date: '2026-12-25', status: 'partial' },
  ];
  const byKey = new Map(sessions({ activities, sessions: reports }).map(row => [row.key, row]));
  assert.equal(byKey.get('g:7').status, 'completed');
  assert.equal(byKey.get('s:without-status').status, 'completed');
  assert.equal(activityStatusLabel(byKey.get('g:7')), 'Zarejestrowano');
  assert.equal(activityStatusLabel(byKey.get('s:without-status')), 'Brak statusu wykonania');
  assert.equal(activityStatusLabel(byKey.get('s:complete')), 'Wykonano');
  assert.equal(activityStatusLabel(byKey.get('s:partial')), 'Wykonano częściowo');
});
