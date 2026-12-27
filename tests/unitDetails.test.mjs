import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { parsePrescription } from '../assets/v3-prescription.js';
import { executionFacts, factsView, planFacts } from '../assets/v3-unit.js';

const plan = { duration_label: '50–65 min', intensity: 'Niska', location: 'Park' };
const v1 = rows => parsePrescription(`[APH PLAN V1]\n[PARAMETRY]\n${rows}`);
const row = (data, meta = {}) => sessions({ activities: [], sessions: [], runs: [], sets: [], ...data }, meta)[0];
const run = { garmin_activity_id: 1, activity_type: 'running', started_at_utc: '2026-12-21T07:00:00Z', duration_s: 2100, distance_m: 5740, average_hr_bpm: 144 };
const report = { id: 'r', session_date: '2026-12-21', session_type: 'running', status: 'completed', garmin_activity_id: 1, session_rpe: 8 };
const easy = { classifications: { 'g:1': 'easy', 's:r': 'easy' } };

test('parametry planu nie powtarzają intensywności i pomijają puste pola', () => {
  assert.deepEqual(planFacts(plan, v1('HR: 130–145 bpm\nRPE docelowe: 3/10')), [['Planowany czas', '50–65 min'], ['Intensywność', 'Niska'], ['Zakres tętna', '130–145 bpm'], ['RPE', '3/10'], ['Miejsce', 'Park']]);
  assert.deepEqual(planFacts({ intensity: '130–145 bpm · RPE 3' }, v1('HR: 130–145 bpm\nRPE: 3')), [['Intensywność', '130–145 bpm · RPE 3']]);
  assert.deepEqual(planFacts({ duration_label: ' ' }, v1('HR odcinków: 165–175 bpm')), [['HR odcinków', '165–175 bpm']]);
  assert.deepEqual(planFacts({}, parsePrescription('Biegnij 45 min, HR: 130')), []);
});

test('bieg z Garmina pokazuje cały zapis, a brak pomiaru nie jest uzupełniany raportem', () => {
  assert.deepEqual(executionFacts(row({ activities: [run], sessions: [report] }, easy)), { scope: 'Garmin · cały zapis', facts: [['Dystans', '5,74 km'], ['Czas', '35:00'], ['Średnie HR', '144 bpm'], ['RPE sesji', '8,0']] });
  const gap = row({ activities: [{ ...run, distance_m: null, average_hr_bpm: null }], sessions: [{ ...report, session_rpe: null }], runs: [{ session_id: 'r', distance_m: 5000, duration_seconds: 1500 }] }, easy);
  assert.deepEqual(executionFacts(gap).facts, [['Czas', '35:00']]);
});

test('sam raport biegu ma niepewny zakres, a raport bez liczb niczego nie dopisuje', () => {
  const own = { ...report, garmin_activity_id: null };
  assert.deepEqual(executionFacts(row({ sessions: [own], runs: [{ session_id: 'r', distance_m: 5000, duration_seconds: 1500 }] }, easy)), { scope: 'Z raportu · zakres niepewny', facts: [['Dystans', '5,00 km'], ['Czas', '25:00'], ['RPE sesji', '8,0']] });
  assert.deepEqual(executionFacts(row({ sessions: [{ ...own, session_rpe: null }] }, easy)), { scope: '', facts: [] });
});

test('jawne zero w RPE pozostaje wynikiem', () => {
  assert.deepEqual(executionFacts(row({ sessions: [{ ...report, garmin_activity_id: null, session_rpe: 0 }] }, easy)).facts, [['RPE sesji', '0,0']]);
});

test('siła pokazuje zapisane serie bez wniosku o pominiętych, a mecz bez połowy jest oznaczony', () => {
  const strength = row({ sessions: [{ id: 's', session_date: '2026-12-21', session_type: 'strength', status: 'partial', session_rpe: 6 }], sets: ['Back squat', 'Back squat', 'Hip thrust'].map((exercise_name, i) => ({ session_id: 's', exercise_name, set_number: i + 1 })) });
  assert.deepEqual(executionFacts(strength), { scope: '', facts: [['Zapisane serie', '3'], ['Ćwiczenia', '2'], ['RPE sesji', '6,0']] });
  const half = { garmin_activity_id: 1, duration_s: 2700, distance_m: 5000 };
  const match = row({ activities: [{ ...run, segments: [half], segments_expected: 2 }] }, { classifications: { 'g:1': 'match' } });
  assert.match(executionFacts(match).scope, /zapis niepełny, brakuje: 1 część/);
  assert(!executionFacts(match).facts.some(([label]) => ['Dystans', 'Czas'].includes(label)));
});

test('wartości planu nie są wykonywane jako HTML', () => {
  assert.doesNotMatch(factsView([['Miejsce', '<img src=x>']]), /<img/);
  assert.equal(factsView([]), '');
});
