import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { describeMatch, matchRole, matchView, meetings, orderUnknown } from '../assets/v3-matches.js';

const half = (extra = {}) => ({ duration_s: 2760, distance_m: 5000, average_hr_bpm: 150, training_load: 60, ...extra });
const activity = (id, started_at_utc, extra = {}) => ({ garmin_activity_id: id, activity_type: 'running', started_at_utc, duration_s: 5520, distance_m: 10000, average_hr_bpm: 151, max_hr_bpm: 182, training_load: 120, segments: [half(), half()], ...extra });
const report = (id, session_date, extra = {}) => ({ id, session_date, session_type: 'match', status: 'completed', ...extra });
const find = (activities, reports) => meetings(sessions({ activities, sessions: reports }));
const one = (extra, reportExtra) => describeMatch(find([activity(1, '2026-12-20T12:00:00Z', extra)], [report('a', '2026-12-20', { garmin_activity_id: 1, ...reportExtra })])[0]);

test('dwie połowy to jedno spotkanie z podstawowym obciążeniem', () => {
  const match = one({ activity_name: 'Mecz syntetyczny' });
  assert.deepEqual(match.values, { duration: 5520, distance: 10000, hr: 151, maxHr: 182, load: 120 });
  assert.deepEqual([match.name, match.time, match.record], ['Mecz syntetyczny', '13:00', { complete: true, text: 'Zapis obu połów' }]);
});

test('jedna połowa, brak podziału i sam raport nie są kompletnym meczem', () => {
  assert.match(one({ segments: [half()] }).record.text, /niepełny: tylko jedna część/);
  for (const segments of [[], undefined, null]) assert.match(one({ segments }).record.text, /niepotwierdzona/);
  const [manual] = find([], [report('a', '2026-12-20')]);
  assert.match(describeMatch(manual).record.text, /Tylko raport/);
  for (const match of [one({ segments: [half()] }), one({ segments: [] }), describeMatch(manual)]) assert.equal(match.record.complete, false);
});

test('brak dystansu jednej połowy oznacza sumę jako częściową', () => {
  const match = one({ distance_m: 5000, segments: [half(), half({ distance_m: null })] });
  assert.equal(match.notes.distance, 'tylko 1 z 2 części');
  assert.deepEqual(match.record, { complete: false, text: 'Zapis obu połów, bez części pomiarów' });
  const noTotal = one({ distance_m: null, segments: [half(), half({ distance_m: null })] });
  assert.equal(noTotal.values.distance, null);
  assert.equal(noTotal.notes.distance, '1 z 2 części w szczegółach');
});

test('brak pomiaru to kreska, a jawne zero zostaje zerem', () => {
  const [match] = find([activity(1, '2026-12-20T12:00:00Z', { average_hr_bpm: null, max_hr_bpm: undefined, training_load: 0, segments: [] })], [report('a', '2026-12-20', { garmin_activity_id: 1 })]);
  const html = matchView(match);
  assert.match(html, /Średnie HR<\/dt><dd>—/);
  assert.match(html, /Maks\. HR<\/dt><dd>—/);
  assert.match(html, /Obciążenie Garmin<\/dt><dd>0,0/);
});

test('rola pochodzi z danych, a sędzia techniczny nie jest głównym', () => {
  assert.equal(one({}, { match_role: 'technical' }).role, 'Sędzia techniczny');
  assert.equal(one({}, { match_role: 'main' }).role, 'Sędzia główny');
  assert.equal(one({}, {}).role, '');
  assert.equal(matchRole({ kind: 'technical', s: null }), 'Sędzia techniczny');
  assert.equal(matchRole({ kind: 'match', s: { match_role: 'technical' } }), 'Rola niejednoznaczna w danych');
  assert.equal(matchRole({ kind: 'technical', s: { match_role: 'main' } }), 'Rola niejednoznaczna w danych');
  assert.equal(matchRole({ kind: 'match', s: { match_role: 'var' } }), 'Rola w raporcie: var');
});

test('dwa mecze jednego dnia pozostają osobne, od najnowszego', () => {
  const found = find([activity(1, '2026-12-20T09:00:00Z'), activity(2, '2026-12-20T15:00:00Z')], [report('a', '2026-12-20', { garmin_activity_id: 1 }), report('b', '2026-12-20', { garmin_activity_id: 2 })]);
  assert.deepEqual(found.map(match => match.key), ['g:2', 'g:1']);
  assert.equal(orderUnknown(found), false);
  assert.equal(orderUnknown(find([activity(1, '2026-12-20T09:00:00Z')], [report('a', '2026-12-20', { garmin_activity_id: 1 }), report('b', '2026-12-20')])), true);
});

test('osobne zapisy łączy tylko wspólny raport', () => {
  const parts = [activity(1, '2026-12-20T12:00:00Z', { session_id: 'a', segments: [], max_hr_bpm: 175 }), activity(2, '2026-12-20T13:05:00Z', { session_id: 'a', segments: [], distance_m: null, max_hr_bpm: 184 })];
  const found = find(parts, [report('a', '2026-12-20')]);
  assert.equal(found.length, 1);
  const match = describeMatch(found[0]);
  assert.deepEqual([match.time, match.values.duration, match.values.distance, match.values.hr, match.values.maxHr], ['13:00', 11040, 10000, null, 184]);
  assert.equal(match.notes.distance, 'tylko 1 z 2 zapisów');
  assert.equal(match.record.complete, false);
  const html = matchView(found[0]);
  assert(html.indexOf('g%3A1') < html.indexOf('g%3A2') && html.includes('g%3A2'));
  // Bez raportu dwie aktywności z jednego dnia nie są łączone.
  assert.equal(meetings(sessions({ activities: parts.map(part => ({ ...part, session_id: null, activity_type: 'referee_technical' })), sessions: [] })).length, 2);
});

test('mecz bez nazwy, wykonany częściowo lub niewykonany', () => {
  const [match] = find([], [report('a', '2026-12-20', { status: 'partial' }), report('b', '2026-12-21', { status: 'planned' }), report('c', '2026-12-19', { session_type: 'running' })]);
  assert.match(matchView(match), /Mecz bez nazwy w danych[\s\S]*Wykonano częściowo/);
  assert.equal(describeMatch(match, 'Mecz z planu').name, 'Mecz z planu');
  assert.equal(find([], [report('b', '2026-12-21', { status: 'planned' })]).length, 0);
});

test('nazwa i rola z danych nie wstawiają kodu', () => {
  const [match] = find([activity(1, '2026-12-20T12:00:00Z', { activity_name: '<img src=x>' })], [report('a', '2026-12-20', { garmin_activity_id: 1, match_role: '<b>' })]);
  assert.doesNotMatch(matchView(match), /<img|<b>/);
});

const sharedMatch = (first, second) => {
  const activities = [first, second].map(([duration_s, distance_m], i) => activity(i + 1, `2026-12-20T1${2 + i}:00:00Z`, { session_id: 'a', segments: [], duration_s, distance_m }));
  const rows = sessions({ activities, sessions: [report('a', '2026-12-20')], runs: [{ session_id: 'a', duration_seconds: 5400, distance_m: 10000 }] });
  assert.equal(rows.length, 2);
  const [meeting] = meetings(rows);
  return { match: describeMatch(meeting), html: matchView(meeting) };
};

test('wspólny raport nie jest dodawany do zapisu Garmin jako brakująca część', () => {
  const { match, html } = sharedMatch([2700, 5000], [null, null]);
  assert.deepEqual([match.values.duration, match.values.distance], [2700, 5000]);
  assert.deepEqual([match.notes.duration, match.notes.distance], ['tylko 1 z 2 zapisów', 'tylko 1 z 2 zapisów']);
  assert.deepEqual(match.report, { duration: 5400, distance: 10000 });
  assert.match(html, /Według wspólnego raportu, poza sumą zapisów: 1 h 30 min · 10,00 km/);
});

test('przy dwóch brakach wspólny raport nie jest podwajany', () => {
  const { match, html } = sharedMatch([null, null], [null, null]);
  assert.deepEqual([match.values.duration, match.values.distance], [null, null]);
  assert.deepEqual(match.report, { duration: 5400, distance: 10000 });
  assert.equal(html.match(/1 h 30 min/g).length, 1);
  assert.doesNotMatch(html, /3 h|20,00 km/);
});

test('dwa pełne zapisy sumują się bez raportu, a zero pozostaje pomiarem', () => {
  const full = sharedMatch([2700, 5000], [2760, 5100]).match;
  assert.deepEqual([full.values.duration, full.values.distance, full.report], [5460, 10100, null]);
  const zero = sharedMatch([2700, 5000], [0, 0]).match;
  assert.deepEqual([zero.values.duration, zero.values.distance, zero.notes.distance], [2700, 5000, undefined]);
});
