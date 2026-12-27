import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { createDashboard } from '../assets/v3-state.js';
import { recentPain } from '../assets/v3-today.js';
import { buildSchedule } from '../assets/v3-plan.js';
import {
  canReport, createReportDrafts, fieldState, missingFields, readField, reportAction, reportForm, reportNotes, reportTarget, saveFailure, submission, valueText, withReports,
} from '../assets/v3-report.js';

const day = '2026-12-24';
const session = (id, extra = {}) => ({ id, session_date: day, session_type: 'strength', status: 'completed', source: 'user_report', ...extra });
const activity = (id, extra = {}) => ({ garmin_activity_id: id, activity_name: 'Próba', activity_type: 'running', started_at_utc: `${day}T16:00:00Z`, duration_s: 1800, ...extra });
const report = (values = {}, extra = {}) => ({ values: { session_rpe: null, pain_level: null, pain_location: null, notes: null, ...values }, pain_report: null, saved_at: null, version: 0, ...extra });
const rows = (data, saved) => withReports(sessions(data, { metadata: [] }), saved);
const fields = (extra = {}) => ({ session_rpe: '', pain_level: '', pain_location: '', notes: '', ...extra });

test('pusta wartość to brak danych, a wpisane zero jest zerem', () => {
  assert.deepEqual(readField('session_rpe', '  '), { value: null });
  assert.deepEqual(readField('session_rpe', '0'), { value: 0 });
  assert.deepEqual(readField('session_rpe', ' 6,5 '), { value: 6.5 });
  assert.deepEqual(readField('pain_level', '10'), { value: 10 });
  for (const wrong of ['10,1', '11', '-1', '6,55', 'siedem', '7/10', ',5']) assert.ok(readField('session_rpe', wrong).error, wrong);
  assert.ok(readField('notes', 'x'.repeat(20001)).error);
  assert.deepEqual([fieldState('pain_level', '').text, fieldState('pain_level', '0').text], ['Nie podano.', 'Wpisano 0/10. To zero, a nie brak danych.']);
  assert.deepEqual([valueText('session_rpe', 6.5), valueText('session_rpe', 7), valueText('session_rpe', null)], ['6,5/10', '7/10', 'Brak danych']);
});

test('raport trafia do sesji, a do aktywności tylko wtedy, gdy sesji nie ma', () => {
  const [linked, alone] = rows({ sessions: [session('a', { garmin_activity_id: 1 })], activities: [activity(1), activity(2)] }).sort((a, b) => a.key.localeCompare(b.key));
  assert.deepEqual([reportTarget(linked), reportTarget(alone)], ['s:a', 'g:2']);
  assert.deepEqual([canReport(linked), canReport(alone), canReport(null)], [true, true, false]);
  for (const [status, expected] of [['partial', true], ['planned', false], ['cancelled', false]]) assert.equal(canReport(rows({ sessions: [session('a', { status })] })[0]), expected, status);
  const match = rows({ sessions: [session('m', { session_type: 'match', garmin_activity_id: 1 })], activities: [activity(1, { session_id: 'm', segments: [activity(1), activity(3)] })] });
  assert.deepEqual(match.map(reportTarget), ['s:m'], 'obie połowy mają jeden raport');
});

test('akcja zależy od istniejących danych i niezapisanego szkicu', () => {
  const action = (values, draft) => reportAction(rows({ sessions: [session('a', { report: report(values) })] })[0], draft);
  assert.equal(action({}), 'Dodaj raport');
  assert.equal(action({ session_rpe: 0 }), 'Uzupełnij raport');
  assert.equal(action({ session_rpe: 7, pain_level: 0, notes: 'Ok' }), '', 'bólu 0/10 nie trzeba lokalizować');
  assert.equal(action({ session_rpe: 7 }, true), 'Dokończ raport');
  assert.equal(reportAction(rows({ sessions: [session('a', { status: 'planned' })] })[0], true), '');
  assert.deepEqual(missingFields(report({ pain_level: 3 })), ['session_rpe', 'pain_location', 'notes']);
});

test('wysyłane są tylko wypełnione pola, których raport jeszcze nie ma', () => {
  const known = report({ session_rpe: 7 });
  assert.deepEqual(submission(fields({ session_rpe: '6', pain_level: '0', notes: ' Ok ' }), known), { values: { pain_level: 0, notes: 'Ok' }, errors: {}, left: { session_rpe: '6' } });
  assert.deepEqual(submission(fields({ session_rpe: '7' }), known), { values: {}, errors: {}, left: {} });
  assert.deepEqual(Object.keys(submission(fields({ pain_level: '12' }), known).errors), ['pain_level']);
});

test('zapisany raport widać od razu, a nowsze dane z serwera mają pierwszeństwo', () => {
  const saved = new Map([['g:2', report({ session_rpe: 6, pain_level: 0 }, { pain_report: '0/10', version: 3 })]]), data = { sessions: [], activities: [activity(2)] };
  const [row] = rows(data, saved);
  assert.deepEqual([row.rpe, row.report.pain_report, row.source, row.duration, row.status], [6, '0/10', 'Garmin + raport', 1800, 'completed']);
  assert.equal(rows({ ...data, activities: [activity(2, { report: report({ session_rpe: 8 }, { version: 4 }) })] }, saved)[0].rpe, 8);
  assert.equal(rows(data, saved).length, 1);
});

test('starszy serwer: dawny raport pozostaje widoczny bez zgadywania liczb', () => {
  const [row] = rows({ sessions: [session('a', { session_rpe: 7, pain_report: 'kolano 3/10', user_notes: 'Zapis' })] });
  assert.deepEqual(row.report, { values: { session_rpe: 7, pain_level: null, pain_location: 'kolano 3/10', notes: 'Zapis' }, pain_report: 'kolano 3/10', saved_at: null, version: 0 });
  assert.equal(row.rpe, 7);
});

test('ból z aplikacji trafia na ekran Dziś w tym samym oknie 14 dni i nie rozlicza planu', () => {
  const [row] = rows({ sessions: [], activities: [activity(2, { report: report({ pain_level: 3 }, { pain_report: '3/10', version: 1 }) })] });
  assert.equal(recentPain([row], '2026-12-26').reports[0].text, '3/10');
  assert.equal(recentPain([row], '2027-01-07'), null);
  const plan = [{ plan_date: day, slot: 1, kind: row.kind, status: 'planned' }];
  assert.equal(buildSchedule({ plan, metadata: [], classifications: {} }, [row], '2026-12-26').entries[0].session, null);
});

test('szkic należy do konta: wygaśnięcie go ukrywa, a wylogowanie i inne konto usuwają', () => {
  let n = 0;
  const drafts = createReportDrafts(() => `id-${++n}`);
  assert.equal(drafts.open('g:1'), null);
  const type = () => { drafts.open('g:1').fields.notes = 'Zmyślone'; };
  drafts.setAccount('a'); type();
  drafts.suspend();
  assert.deepEqual([drafts.started('g:1'), drafts.open('g:1')], [false, null]);
  drafts.setAccount('a');
  assert.equal(drafts.started('g:1'), true);
  drafts.suspend(); drafts.setAccount('b'); assert.equal(drafts.started('g:1'), false);
  drafts.setAccount('a'); assert.equal(drafts.started('g:1'), false);
  type(); drafts.setAccount(null); drafts.setAccount('a'); assert.equal(drafts.started('g:1'), false);
});

test('ponowienie tej samej treści zachowuje numer zapisu, a zmieniona treść dostaje nowy', () => {
  let n = 0;
  const drafts = createReportDrafts(() => `id-${++n}`);
  drafts.setAccount('a');
  const draft = drafts.open('g:1'), body = values => ({ action: 'report', target: 'g:1', values });
  assert.equal(drafts.request(draft, body({ session_rpe: 7 })).request_id, 'id-1');
  assert.equal(drafts.request(draft, body({ session_rpe: 7 })).request_id, 'id-1');
  assert.equal(drafts.request(draft, body({ session_rpe: 8 })).request_id, 'id-2');
});

test('komunikat nie udaje zapisu ani odmowy, gdy wynik jest nieznany', () => {
  for (const error of [new TypeError('offline'), { name: 'TimeoutError' }, { status: 500 }, { status: 504 }, undefined]) assert.match(saveFailure(error).text, /^Nie wiadomo, czy/);
  for (const [status, error] of [[400, 'invalid_values'], [404, 'not_found'], [409, 'not_performed'], [409, 'already_reported'], [409, 'busy'], [401], [403]]) assert.match(saveFailure({ status, body: { error, report: report() } }).text, /^Nie zapisano/);
});

test('formularz nie podstawia wartości, pokazuje istniejące i zabezpiecza treść', () => {
  const empty = reportForm(fields(), report());
  assert.ok(!/value="[^"]+"[^>]*aria-describedby/.test(empty));
  assert.ok(!empty.includes('aria-pressed="true"'));
  const html = reportForm(fields({ session_rpe: '5' }), report({ session_rpe: 7, notes: '<img src=x>' }));
  assert.ok(html.includes('7/10') && html.includes('Twój niezapisany wpis: 5') && html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('id="report-session_rpe"') && html.includes('id="report-pain_level"'));
  assert.ok(!reportNotes(report({ notes: '<b>x</b>' }, { version: 1 }), '1 akapit').includes('<b>'));
});

test('odmowa zapisu przekazuje odpowiedź serwera, a 401 ukrywa dane i przekazuje status', async () => {
  const accounts = [];
  let next = null;
  const dashboard = createDashboard({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'a' }, access_token: 't' } } }), onAuthStateChange() {} },
    request: async (endpoint, token, options) => options.method === 'POST' ? next
      : { ok: true, status: 200, json: async () => endpoint.includes('-v3') ? {} : { sessions: [], activities: [], daily: [], sets: [], runs: [], imports: [] } },
    setWorkoutAccount: (...args) => accounts.push(args), demoData: () => ({}), reset() {}, render() {},
  });
  await dashboard.start();
  const post = () => dashboard.api('fitness-dashboard/api', { method: 'POST' });
  next = { ok: false, status: 409, json: async () => ({ error: 'already_reported', report: { version: 2 } }) };
  await assert.rejects(post(), error => error.status === 409 && error.body.report.version === 2);
  next = { ok: false, status: 502, json: async () => { throw new SyntaxError(); } };
  await assert.rejects(post(), error => error.status === 502 && error.body === null);
  next = { ok: false, status: 401 };
  await assert.rejects(post(), error => error.status === 401);
  assert.deepEqual(accounts.at(-1), [null, 401]);
  assert.equal(dashboard.state.data, null);
});
