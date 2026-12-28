import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { withReports } from '../assets/v3-report.js';
import { meetings } from '../assets/v3-matches.js';
import { compareMatches, matchEffort, matchLabels, matchPair, matchPairView, matchParts } from '../assets/v3-match-pair.js';

const half = (extra = {}) => ({ duration_s: 2700, distance_m: 5100, average_hr_bpm: 150, max_hr_bpm: 180, training_load: 90, ...extra });
const activity = (id, day, extra = {}) => ({ garmin_activity_id: id, session_id: `m${id}`, activity_type: 'running', activity_name: `Mecz ${id}`, started_at_utc: `2026-12-${day}T12:00:00Z`, duration_s: 5400, distance_m: 10200, average_hr_bpm: 150, max_hr_bpm: 180, training_load: 180, segments: [half(), half()], ...extra });
const report = (id, day, extra = {}) => ({ id: `m${id}`, session_date: `2026-12-${day}`, session_type: 'match', match_role: 'main', status: 'completed', session_rpe: 6, ...extra });
const find = (activities, reports) => meetings(withReports(sessions({ activities, sessions: reports })));
const pair = (a = {}, b = {}, ra = {}, rb = {}) => find([activity(1, '10', a), activity(2, '20', b)], [report(1, '10', ra), report(2, '20', rb)]).reverse();
const differences = result => Object.fromEntries(result.rows.map(row => [row.name, row.difference]));
const none = { duration: null, distance: null, hr: null, maxHr: null, load: null, rpe: null };
const value = (result, name, i) => result.rows.find(row => row.name === name).values[i].text;

test('kompletne mecze w tej samej roli mają różnice B − A', () => {
  const result = compareMatches(pair({}, { distance_m: 11100, training_load: 210, max_hr_bpm: 178 }));
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(differences(result), { duration: '00:00', distance: '+0,90 km', hr: '0 bpm', maxHr: '−2 bpm', load: '+30,0', rpe: '0,0' });
});

test('inna, nieznana lub niejednoznaczna rola zostawia pomiary bez różnic', () => {
  for (const [roles, text] of [[['main', 'assistant'], /są różne/], [['main', null], /nieznana/], [[null, null], /nieznana/], [['obserwator', 'obserwator'], /nieznana/]]) {
    const result = compareMatches(pair({}, {}, { match_role: roles[0] }, { match_role: roles[1] }));
    assert.deepEqual(differences(result), none);
    assert.match(result.reasons.join(), text);
    assert.equal(value(result, 'distance', 0), '10,20 km');
  }
});

test('zapis bez potwierdzenia wszystkich części nie jest porównywany jako mecz', () => {
  for (const extra of [{ segments: [half()] }, { segments: [] }, { segments: null }]) {
    const result = compareMatches(pair(extra));
    assert.deepEqual(differences(result), none);
    assert.match(result.reasons.join(), /wszystkich części/);
  }
  const [manual, full] = find([activity(2, '20')], [report(1, '10'), report(2, '20')]).reverse();
  assert.match(compareMatches([manual, full]).reasons.join(), /wszystkich części/);
  assert.deepEqual(differences(compareMatches(pair({}, {}, { status: 'partial' }))), none);
});

test('brak HR jednej połowy blokuje tylko różnice HR', () => {
  const result = compareMatches(pair({ average_hr_bpm: null, segments: [half(), half({ average_hr_bpm: null, max_hr_bpm: null })] }, { distance_m: 10300 }));
  assert.deepEqual(differences(result), { duration: '00:00', distance: '+0,10 km', hr: null, maxHr: null, load: '0,0', rpe: '0,0' });
  assert.deepEqual(result.rows.find(row => row.name === 'hr').values[0], { text: '—', notes: ['Połowa 1: 150 bpm', 'Połowa 2: brak'] });
});

test('RPE sesji pojawia się tylko dla całego meczu', () => {
  const effort = (extra, saved) => matchEffort(find([activity(1, '10', extra)], [report(1, '10', saved)])[0]);
  assert.equal(effort().value, 6);
  assert.equal(effort({}, { session_rpe: 0 }).value, 0);
  assert.deepEqual(effort({}, { session_rpe: null }), { value: null, note: '' });
  assert.equal(effort({}, { status: 'partial' }).note, 'raport części meczu');
  assert.match(effort({ segments: [] }).note, /nie wiadomo/);
  assert.equal(matchEffort(find([], [report(1, '10')])[0]).value, 6);
});

test('dwa zapisy ze wspólnym raportem to jeden mecz z opisanymi zapisami', () => {
  const found = find([activity(1, '10', { segments: undefined }), activity(3, '10', { segments: undefined, session_id: 'm1', started_at_utc: '2026-12-10T13:00:00Z', average_hr_bpm: null }), activity(2, '20')], [report(1, '10'), report(2, '20')]);
  assert.equal(found.length, 2);
  assert.equal(matchParts(found[1]).length, 2);
  assert.doesNotMatch(matchParts(found[1])[1], /średnie HR/);
  assert.deepEqual(differences(compareMatches([found[1], found[0]])), none);
  assert.deepEqual(matchParts(find([activity(1, '10', { segments: [half()] })], [report(1, '10')])[0]), ['Dostępna część: 45:00 · 5,10 km · średnie HR 150 bpm · maks. HR 180 bpm · obciążenie Garmin 90,0', 'Brak zapisu jednej części']);
});

test('domyślna para to ostatni mecz i poprzedni w tej samej roli, a ukryty wybór nie jest podmieniany', () => {
  const list = find([1, 2, 3].map((id, i) => activity(id, String(10 + i * 5))), [report(1, '10'), report(2, '15', { match_role: 'assistant' }), report(3, '20')]);
  assert.deepEqual(matchPair(list).map(item => item.key), ['g:1', 'g:3']);
  const picks = [{ key: 'g:9', date: '2026-10-01' }, { key: 'g:2', date: '2026-12-15' }];
  assert.deepEqual(matchPair(list, picks).map(item => item?.key), [undefined, 'g:2']);
  const view = matchPairView(list, { open: true, picks });
  assert.match(view, /01\.10\.2026 nie pasuje do obecnych filtrów/);
  assert.doesNotMatch(view, /<table/);
  assert.deepEqual(matchPair(list.slice(0, 1)).map(item => item?.key), [undefined, 'g:3']);
  assert.match(matchPairView(list.slice(0, 1), { open: true, picks: [null, null] }), /potrzeba dwóch meczów/);
  assert.equal(matchPairView(list.slice(0, 1), { open: false, picks: [null, null] }), '');
});

test('mecze z jednego dnia mają różne etykiety, a nazwy są zabezpieczone', () => {
  const list = find([activity(1, '10', { activity_name: '<img src=x>' }), activity(2, '10', { activity_name: null, started_at_utc: '2026-12-10T08:00:00Z' })], [report(1, '10'), report(2, '10'), report(3, '10'), report(4, '10')]);
  const labels = [...matchLabels(list).values()];
  assert.equal(new Set(labels).size, 4);
  assert.match(labels[0], /^10\.12\.2026, 13:00 · /);
  const view = matchPairView(list, { open: true, picks: [null, null] });
  assert.doesNotMatch(view, /<img|lepsz|gorsz/);
});
