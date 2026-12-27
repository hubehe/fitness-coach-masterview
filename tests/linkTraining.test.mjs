import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateList, canLink, isSession, linkBody, linkCandidates, linkFailure, linkSummary } from '../assets/v3-link.js';
import { sessions } from '../assets/v3-model.js';
import { withReports } from '../assets/v3-report.js';

const date = '2026-12-20', id = n => `00000000-0000-4000-7000-${String(n).padStart(12, '0')}`;
const manual = (more = {}) => ({ id: id(1), session_date: date, session_type: 'running', status: 'partial', source: 'manual', garmin_activity_id: null, session_rpe: 7, ...more });
const activity = (n, hour, more = {}) => ({ garmin_activity_id: n, started_at_utc: `${date}T${hour}:00:00Z`, activity_type: 'running', activity_name: `Bieg ${n}`, duration_s: 1800, distance_m: 5000, ...more });
const model = (data, meta = {}) => withReports(sessions(data, meta));
const own = rows => rows.find(row => row.s?.id === id(1));

test('połączyć można tylko wykonany ręczny trening bez aktywności', () => {
  const can = more => canLink(own(model({ sessions: [manual(more)], activities: [activity(5, '10')] })));
  assert.equal(can(), true);
  assert.equal(can({ source: 'user_report' }), false);
  assert.equal(can({ status: 'planned' }), false);
  assert.equal(can({ garmin_activity_id: 5 }), false);
  assert.equal(canLink(undefined), false);
});

test('lista zawiera tylko wolne aktywności z tego samego dnia w Warszawie, od najwcześniejszej', () => {
  const rows = model({
    sessions: [manual(), manual({ id: id(2), source: 'user_report', garmin_activity_id: 7 })],
    activities: [activity(6, '17'), activity(5, '08'), activity(7, '09'), activity(8, '10', { session_id: id(9) }),
      activity(9, '11', { segments: [activity(9, '11'), activity(10, '12')] }),
      activity(11, '23'), { ...activity(12, '10'), started_at_utc: '2026-12-19T23:30:00Z' }, { ...activity(13, '10'), started_at_utc: null }],
  });
  assert.deepEqual(linkCandidates(rows, own(rows)).map(row => row.a.garmin_activity_id), [12, 5, 6]);
});

test('podobne aktywności odróżnia godzina, nazwa, czas i dystans, a brak pomiaru nie jest zerem', () => {
  const rows = model({ sessions: [manual()], activities: [activity(5, '08'), activity(6, '17', { duration_s: null, distance_m: null, activity_name: '<b>x</b>' })] });
  const html = candidateList(own(rows), linkCandidates(rows, own(rows)));
  assert.match(html, /09:00 · Bieg 5<\/strong>\s*<span>[^<]*30 min · 5,00 km/);
  assert.match(html, /18:00 · &lt;b&gt;x.*\s*<span>[^<]*bez czasu i dystansu/);
  assert.match(candidateList(own(rows), []), /Nie ma wolnej aktywności.*po synchronizacji/);
  assert.match(candidateList(own(rows), [], { limited: true }), /tylko pobrane/);
});

test('podsumowanie pokazuje oba zapisy, wynik i brak możliwości cofnięcia', () => {
  const data = { sessions: [manual()], activities: [activity(5, '08')], runs: [{ session_id: id(1), duration_seconds: 1900, distance_m: null, effort_category: 'tempo' }] };
  const rows = model(data), row = own(rows), [other] = linkCandidates(rows, row), html = linkSummary(row, other);
  assert.match(html, /Twój zapis.*tempowy.*Wykonano częściowo.*31 min 40 s.*RPE sesji 7\/10.*Aktywność Garmin.*Bieg 5.*20\.12\.2026, godz\. 09:00.*30 min · 5,00 km/s);
  assert.match(html, /jeden trening: Bieg tempowy.*nie da się cofnąć/s);
  assert.deepEqual(linkBody(row, other), { action: 'link', target: `s:${id(1)}`, activity: 'g:5' });
  const chosen = model(data, { classifications: { 'g:5': 'easy' } });
  assert.match(linkSummary(own(chosen), linkCandidates(chosen, own(chosen))[0]), /jeden trening: Baza tlenowa/);
});

test('po połączeniu jest jeden trening, a wcześniejszy adres nadal działa', () => {
  const rows = model({ sessions: [manual({ garmin_activity_id: 5 })], activities: [activity(5, '08')] });
  assert.deepEqual(rows.map(row => [row.key, row.source, row.duration, row.rpe, row.status]), [['g:5', 'Garmin + zapis ręczny', 1800, 7, 'partial']]);
  assert.ok(isSession(rows[0], `s:${id(1)}`) && isSession(rows[0], 'g:5') && !isSession(rows[0], 'g:6'));
  assert.equal(isSession(model({ activities: [activity(6, '08')] })[0], 's:undefined'), false);
});

test('każda odmowa mówi, że nie połączono, a nieznany wynik tego nie udaje', () => {
  for (const error of ['activity_taken', 'session_linked', 'session_not_found', 'activity_not_found', 'other_date', 'not_manual', 'report_conflict']) {
    assert.match(linkFailure({ status: 409, body: { error } }).text, /^Nie połączono/, error);
  }
  assert.match(linkFailure({ status: 409, body: { error: 'report_conflict' } }).text, /dwa osobne treningi/);
  assert.equal(linkFailure({ status: 409, body: { error: 'activity_taken' } }).refresh, true);
  assert.equal(linkFailure({ status: 401 }).signedOut, true);
  for (const error of [undefined, { status: 500, body: { error: 'save_failed' } }]) assert.match(linkFailure(error).text, /^Nie wiadomo/);
});
