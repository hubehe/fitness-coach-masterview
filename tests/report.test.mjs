import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { createDashboard } from '../assets/v3-state.js';
import { recentPain } from '../assets/v3-today.js';
import { buildSchedule } from '../assets/v3-plan.js';
import {
  canReport, confirmView, createReportDrafts, editAction, fieldState, isCorrection, missingFields, readField, rebase, reportAction, reportForm, reportHistory, reportNotes, reportTarget, saveBody, saveFailure, submission, valueText, withReports,
} from '../assets/v3-report.js';

const day = '2026-12-24';
const session = (id, extra = {}) => ({ id, session_date: day, session_type: 'strength', status: 'completed', source: 'user_report', ...extra });
const activity = (id, extra = {}) => ({ garmin_activity_id: id, activity_name: 'Próba', activity_type: 'running', started_at_utc: `${day}T16:00:00Z`, duration_s: 1800, ...extra });
const report = (values = {}, extra = {}) => ({ values: { session_rpe: null, pain_level: null, pain_location: null, notes: null, ...values }, pain_report: null, saved_at: null, version: 0, ...extra });
const rows = (data, saved, fetched) => withReports(sessions(data, { metadata: [] }), saved, fetched);
// Szkic po otwarciu formularza i wpisaniu podanych pól.
const draftOf = (base, typed = {}) => {
  const drafts = createReportDrafts(() => 'id');
  drafts.setAccount('a');
  const draft = drafts.open('s:a', base);
  Object.assign(draft.fields, typed);
  return draft;
};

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

test('uzupełnienie wysyła tylko pola, których raport jeszcze nie ma', () => {
  const known = report({ session_rpe: 7 }), draft = draftOf(known, { session_rpe: '6', pain_level: '0', notes: ' Ok ' }), sent = submission(draft, false);
  assert.deepEqual(sent, { before: { pain_level: null, notes: null }, values: { pain_level: 0, notes: 'Ok' }, errors: {}, left: { session_rpe: '6' } });
  assert.deepEqual(saveBody('s:a', draft, sent), { action: 'report', target: 's:a', values: { pain_level: 0, notes: 'Ok' } });
  assert.deepEqual(submission(draftOf(known), false), { before: {}, values: {}, errors: {}, left: {} });
  assert.deepEqual(Object.keys(submission(draftOf(known, { pain_level: '12' }), false).errors), ['pain_level']);
});

test('korekta wysyła tylko zmienione pola razem z wersją i poprzednią wartością', () => {
  const known = report({ session_rpe: 7, pain_level: 0, notes: 'Długa\r\nnotatka ' }, { version: 4 }), draft = draftOf(known, { session_rpe: '6,5' }), sent = submission(draft, true);
  assert.equal(isCorrection(sent), true);
  assert.deepEqual(saveBody('s:a', draft, sent), { action: 'correct', target: 's:a', version: 4, before: { session_rpe: 7 }, values: { session_rpe: 6.5 } });
  assert.deepEqual(submission(draftOf(known, { session_rpe: '7,0', notes: 'Długa\nnotatka' }), true).values, {}, 'inny zapis tej samej treści nie jest zmianą');
  assert.equal(isCorrection(submission(draftOf(known, { pain_location: 'kolano' }), true)), false, 'dopisanie pustego pola nie jest korektą');
});

test('wyczyszczenie pola to brak danych, a zero pozostaje zerem', () => {
  const known = report({ session_rpe: 7, pain_level: 3 }, { version: 1 });
  assert.deepEqual(submission(draftOf(known, { session_rpe: '', pain_level: '0' }), true).values, { session_rpe: null, pain_level: 0 });
  assert.equal(fieldState('session_rpe', '', 7).text, 'Zapisane: 7/10. Po zapisaniu będzie tu brak danych.');
  assert.equal(fieldState('pain_level', '0', 3).text, 'Zapisane: 3/10. Wpisano 0/10. To zero, a nie brak danych.');
  const view = confirmView(submission(draftOf(known, { session_rpe: '', pain_level: '0' }), true));
  assert.ok(view.includes('7/10 → <strong>Brak danych</strong>') && view.includes('3/10 → <strong>0/10</strong>') && !view.includes('Notatka'));
});

test('konflikt zachowuje wpisy, a nieruszone pola pokazują aktualną wersję', () => {
  const draft = draftOf(report({ session_rpe: 7, pain_level: 0 }, { version: 1 }), { session_rpe: '6' }), newer = report({ session_rpe: 8, pain_level: 2 }, { version: 2 });
  assert.equal(rebase(draft, newer), true);
  assert.deepEqual([draft.fields.session_rpe, draft.fields.pain_level, draft.clash], ['6', '2', ['session_rpe']]);
  assert.ok(reportForm(draft, true).includes('Aktualnie zapisane: 8/10'));
  const { version, before, values } = saveBody('s:a', draft, submission(draft, true));
  assert.deepEqual({ version, before, values }, { version: 2, before: { session_rpe: 8 }, values: { session_rpe: 6 } });
  assert.equal(rebase(draft, newer), false);
});

test('edycja jest dostępna tylko dla istniejącego raportu wykonanego treningu', () => {
  const row = (values, extra) => rows({ sessions: [session('a', { report: report(values), ...extra })] })[0], full = { session_rpe: 7, pain_level: 0, notes: 'Ok' };
  assert.deepEqual([editAction(row(full), false), editAction(row(full), true), editAction(row({}), false), editAction(row(full, { status: 'planned' }), false)], ['Edytuj raport', 'Dokończ raport', '', '']);
});

test('historia pokazuje datę korekty i poprzednie wartości, najnowsze najpierw', () => {
  const entry = (version, changed, previous, values) => ({ version, saved_at: `T${version}`, changed, previous, values });
  const first = entry(1, ['session_rpe', 'pain_level'], { session_rpe: null, pain_level: null }, { session_rpe: 7, pain_level: 0 });
  const second = entry(2, ['session_rpe'], { session_rpe: 7 }, { session_rpe: 6.5, pain_level: 0 });
  assert.equal(reportHistory(report({}, { history: [first], corrected_at: null }), String), '');
  assert.equal(reportHistory(report(), String), '', 'starszy serwer nie zna historii');
  const html = reportHistory(report({}, { history: [first, second], corrected_at: 'T2' }), String);
  assert.ok(html.includes('Ostatnia korekta: T2') && html.includes('Historia zmian (2)') && html.includes('7/10 → <strong>6,5/10</strong>') && html.includes('Brak danych → <strong>0/10</strong>'));
  assert.ok(html.indexOf('<strong>T2') < html.indexOf('<strong>T1') && !html.includes('<details open'));
  assert.ok(!reportHistory(report({}, { history: [entry(1, ['notes'], { notes: '<i>' }, { notes: '<b>' })], corrected_at: 'T1' }), String).match(/<[ib]>/));
});

test('zapisany raport widać od razu, a nowsze dane z serwera mają pierwszeństwo', () => {
  const saved = new Map([['g:2', { report: report({ session_rpe: 6, pain_level: 0 }, { pain_report: '0/10', version: 3 }), fetched: 1 }]]), data = { sessions: [], activities: [activity(2)] };
  const [row] = rows(data, saved, 1);
  assert.deepEqual([row.rpe, row.report.pain_report, row.source, row.duration, row.status], [6, '0/10', 'Garmin + raport', 1800, 'completed']);
  const server = version => ({ ...data, activities: [activity(2, { report: report({ session_rpe: 8 }, { version }) })] });
  assert.deepEqual([rows(server(4), saved, 1)[0].rpe, rows(server(3), saved, 2)[0].rpe, rows(server(2), saved, 2)[0].rpe], [8, 8, 6]);
  assert.equal(rows(data, saved, 1).length, 1);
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
  assert.equal(drafts.open('g:1', report()), null);
  const type = () => { drafts.open('g:1', report()).fields.notes = 'Zmyślone'; };
  drafts.setAccount('a'); type();
  drafts.suspend();
  assert.deepEqual([drafts.started('g:1'), drafts.open('g:1', report())], [false, null]);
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
  const draft = drafts.open('g:1', report()), body = values => ({ action: 'report', target: 'g:1', values });
  assert.equal(drafts.request(draft, body({ session_rpe: 7 })).request_id, 'id-1');
  assert.equal(drafts.request(draft, body({ session_rpe: 7 })).request_id, 'id-1');
  assert.equal(drafts.request(draft, body({ session_rpe: 8 })).request_id, 'id-2');
});

test('komunikat nie udaje zapisu ani odmowy, gdy wynik jest nieznany', () => {
  for (const error of [new TypeError('offline'), { name: 'TimeoutError' }, { status: 500 }, { status: 504 }, undefined]) assert.match(saveFailure(error).text, /^Nie wiadomo, czy/);
  for (const [status, error] of [[400, 'invalid_values'], [404, 'not_found'], [409, 'not_performed'], [409, 'already_reported'], [409, 'busy'], [409, 'conflict'], [409, 'no_report'], [401], [403]]) assert.match(saveFailure({ status, body: { error, report: report() } }).text, /^Nie zapisano/);
});

test('formularz nie podstawia wartości, pokazuje istniejące i zabezpiecza treść', () => {
  const empty = reportForm(draftOf(report()), false);
  assert.ok(!/value="[^"]+"[^>]*aria-describedby/.test(empty));
  assert.ok(!empty.includes('aria-pressed="true"'));
  const html = reportForm(draftOf(report({ session_rpe: 7, notes: '<img src=x>' }), { session_rpe: '5' }), false);
  assert.ok(html.includes('7/10') && html.includes('Twój niezapisany wpis: 5') && html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('id="report-session_rpe"') && html.includes('id="report-pain_level"'));
  const edit = reportForm(draftOf(report({ session_rpe: 7, notes: '</textarea><b>' })), true);
  assert.ok(edit.includes('value="7"') && edit.includes('&lt;/textarea&gt;&lt;b&gt;') && !edit.includes('Już zapisane'));
  assert.ok(!reportNotes(report({ notes: '<b>x</b>' }, { version: 1 }), '1 akapit').includes('<b>'));
});

test('odmowa zapisu przekazuje odpowiedź serwera, a 401 ukrywa dane i szkice bez ich usuwania', async () => {
  const accounts = [];
  let next = null;
  const dashboard = createDashboard({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'a' }, access_token: 't' } } }), onAuthStateChange() {} },
    request: async (endpoint, token, options) => options.method === 'POST' ? next
      : { ok: true, status: 200, json: async () => endpoint.includes('-v3') ? {} : { sessions: [], activities: [], daily: [], sets: [], runs: [], imports: [] } },
    setWorkoutAccount: id => accounts.push(id), suspendWorkout: () => accounts.push('ukryte'), demoData: () => ({}), reset() {}, render() {},
  });
  await dashboard.start();
  const post = () => dashboard.api('fitness-dashboard/api', { method: 'POST' });
  next = { ok: false, status: 409, json: async () => ({ error: 'already_reported', report: { version: 2 } }) };
  await assert.rejects(post(), error => error.status === 409 && error.body.report.version === 2);
  next = { ok: false, status: 502, json: async () => { throw new SyntaxError(); } };
  await assert.rejects(post(), error => error.status === 502 && error.body === null);
  next = { ok: false, status: 401 };
  await assert.rejects(post(), error => error.status === 401);
  assert.deepEqual(accounts.slice(-2), ['a', 'ukryte']);
  assert.equal(dashboard.state.data, null);
});
