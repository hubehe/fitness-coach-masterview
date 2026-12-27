import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { displayName, recentRow, rowResults } from '../assets/v3-recent.js';

const activity = (id, values = {}) => ({ garmin_activity_id: id, activity_type: 'running', started_at_utc: '2026-12-21T06:00:00Z', duration_s: 1974, distance_m: 5600, ...values });
const row = (data, meta = {}) => sessions({ activities: [], sessions: [], runs: [], sets: [], ...data }, meta)[0];

test('nazwa: tytuł planu, potem nazwa z Garmina, rozpoznany rodzaj i typ źródłowy', () => {
  const named = row({ activities: [activity(1, { activity_name: 'Miasto – bieg' })] });
  assert.equal(displayName(named, [{ title: 'Bieg ciągły' }]), 'Bieg ciągły');
  // Dwa plany do jednej sesji albo plan bez tytułu nie dają jednoznacznej nazwy.
  assert.equal(displayName(named, [{ title: 'A' }, { title: 'B' }]), 'Miasto – bieg');
  assert.equal(displayName(named, [{ title: ' ' }]), 'Miasto – bieg');
  assert.equal(displayName(row({ activities: [activity(1)] }, { classifications: { 'g:1': 'easy' } })), 'Baza tlenowa · spokojny bieg');
  assert.equal(displayName(row({ activities: [activity(1)] })), 'Bieg · określ rodzaj');
  assert.equal(displayName(row({ activities: [activity(1, { activity_type: 'nieznany_typ' })] })), 'Aktywność · określ rodzaj');
  assert.equal(displayName(row({ sessions: [{ id: 'r', session_date: '2026-12-21', session_type: 'running', status: 'completed' }] })), 'Bieg · określ rodzaj');
});

test('słowo w nazwie aktywności ani tytuł planu nie zmieniają klasyfikacji', () => {
  const named = row({ activities: [activity(1, { activity_name: 'Tempo aerobowe' })] });
  assert.equal(displayName(named, [{ title: 'Interwały' }]), 'Interwały');
  assert.deepEqual([named.kind, named.group], ['unknown', 'other']);
  assert.match(recentRow(named, { name: 'Tempo aerobowe', href: '#session/g%3A1' }), /Tempo aerobowe<\/strong> <em>Określ rodzaj<\/em>[^]*Garmin/);
});

test('zapisany rodzaj obowiązuje po ponownym odczycie tych samych danych', () => {
  const data = { activities: [activity(1, { activity_name: 'Tempo aerobowe' })] }, meta = JSON.parse(JSON.stringify({ metadata: [], classifications: { 'g:1': 'tempo' } }));
  for (const read of [row(data, meta), row(JSON.parse(JSON.stringify(data)), meta)]) assert.deepEqual([read.kind, read.classification], ['tempo', 'użytkownik']);
});

test('bieg pokazuje cały zapis, a brak pomiaru nie jest zerem ani wartością z raportu', () => {
  const report = { id: 'r', garmin_activity_id: 1, session_date: '2026-12-21', session_type: 'running', status: 'completed' };
  assert.deepEqual(rowResults(row({ activities: [activity(1)], sessions: [report] }, { classifications: { 'g:1': 'easy' } })), { main: '5,60 km', side: '32:54', note: '' });
  assert.deepEqual(rowResults(row({ activities: [activity(1, { distance_m: null })] })), { main: '—', side: '32:54', note: '' });
  const gap = row({ activities: [activity(1, { distance_m: null })], sessions: [report], runs: [{ session_id: 'r', distance_m: 5000, duration_seconds: 1500 }] }, { classifications: { 'g:1': 'easy' } });
  assert.deepEqual(rowResults(gap), { main: '—', side: '32:54', note: '' });
  const own = row({ sessions: [{ ...report, garmin_activity_id: null }], runs: [{ session_id: 'r', distance_m: 5000, duration_seconds: 1500 }] }, { classifications: { 's:r': 'easy' } });
  assert.deepEqual(rowResults(own), { main: '5,00 km', side: '25:00', note: 'zakres niepewny' });
});

test('siła pokazuje liczbę serii i RPE sesji, a mecz bez połowy nie ma wyniku całości', () => {
  const strength = { id: 's', session_date: '2026-12-21', session_type: 'strength', status: 'completed', session_rpe: 6 };
  assert.deepEqual(rowResults(row({ sessions: [strength], sets: [1, 2].map(set_number => ({ session_id: 's', exercise_name: 'Back squat', set_number })) })), { main: '2 serie', side: 'RPE 6,0', note: '' });
  assert.deepEqual(rowResults(row({ sessions: [{ ...strength, session_rpe: null }] })), { main: '—', side: '', note: '' });
  const match = row({ activities: [activity(2, { segments: [{ garmin_activity_id: 2, duration_s: 2700, distance_m: 5000 }], segments_expected: 2 })] }, { classifications: { 'g:2': 'match' } });
  assert.deepEqual(rowResults(match), { main: '—', side: '—', note: 'zapis niepełny' });
});

test('wiersz jest jednym linkiem i nie wykonuje treści jako HTML', () => {
  const html = recentRow(row({ activities: [activity(1, { activity_name: '<img src=x>' })] }), { name: '<img src=x>', href: '#session/g%3A1' });
  assert.equal(html.match(/<a /g).length, 1);
  assert.doesNotMatch(html, /<img/);
});
