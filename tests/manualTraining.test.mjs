import test from 'node:test';
import assert from 'node:assert/strict';
import { createBody, createManualDraft, describe, isManual, kindGroups, manualFailure, manualForm, readManual, sameDayNote } from '../assets/v3-manual.js';
import { sessions, types } from '../assets/v3-model.js';
import { matchRole } from '../assets/v3-matches.js';
import { buildSchedule } from '../assets/v3-plan.js';

const today = '2026-12-27', id = n => `00000000-0000-4000-7000-${String(n).padStart(12, '0')}`;
const fields = (more = {}) => ({ date: today, kind: 'lower', status: 'completed', role: '', minutes: '', km: '', ...more });
const counter = () => { let n = 0; return () => id(++n); };
const drafts = () => { const store = createManualDraft(counter()); store.setAccount('a'); return store; };

test('podstawowy trening wymaga tylko rodzaju, a puste pola nie trafiają do zapisu', () => {
  const { session, errors } = readManual(fields(), today);
  assert.deepEqual(errors, {});
  assert.deepEqual(createBody(id(1), session), { action: 'create', request_id: id(1), session: { date: today, kind: 'lower', status: 'completed' } });
  assert.deepEqual(Object.keys(readManual(fields({ kind: '' }), today).errors), ['kind']);
  assert.deepEqual(kindGroups.flatMap(group => group.kinds.map(([kind]) => kind)).toSorted(), Object.keys(types).filter(kind => kind !== 'unknown').toSorted());
});

test('data z przyszłości, nieistniejąca lub pusta jest odrzucana, a dawna przyjęta', () => {
  for (const date of ['2026-12-28', '2026-02-30', '', '1999-12-31']) assert.ok(readManual(fields({ date }), today).errors.date, date);
  assert.deepEqual(readManual(fields({ date: '2025-01-05' }), today).errors, {});
});

test('czas i dystans są przeliczane tylko tam, gdzie mają miejsce w bazie', () => {
  const run = readManual(fields({ kind: 'tempo', minutes: '42,5', km: ' 7.25 ' }), today).session;
  assert.deepEqual([run.duration_seconds, run.distance_m], [2550, 7250]);
  assert.equal(readManual(fields({ kind: 'easy', minutes: '33,33' }), today).session.duration_seconds, 1999.8);
  assert.deepEqual(readManual(fields({ kind: 'lower', minutes: '60', km: 'x' }), today), { session: { date: today, kind: 'lower', status: 'completed' }, errors: {} });
  for (const wrong of ['0', '-5', '1:30', 'abc', '1e2', '1441']) assert.ok(readManual(fields({ kind: 'easy', minutes: wrong }), today).errors.minutes, wrong);
  assert.ok(readManual(fields({ kind: 'easy', km: '301' }), today).errors.km);
});

test('rola trafia do zapisu tylko przy meczu i ma nazwę w zakładce Sędzia', () => {
  assert.equal(readManual(fields({ kind: 'match', role: 'referee' }), today).session.match_role, 'referee');
  assert.ok(!('match_role' in readManual(fields({ kind: 'match' }), today).session));
  assert.ok(!('match_role' in readManual(fields({ kind: 'easy', role: 'referee' }), today).session));
  assert.equal(matchRole({ kind: 'match', s: { match_role: 'referee' } }), 'Sędzia główny');
});

test('jeden formularz ma jeden numer zapisu, także po zmianie treści', () => {
  const store = drafts(), draft = store.open(today);
  assert.equal(store.started(), false);
  draft.fields.kind = 'easy';
  assert.equal(store.started(), true);
  draft.sent = true;
  draft.fields.kind = 'tempo';
  assert.equal(store.open('2026-12-28'), draft);
  assert.equal(draft.id, id(1));
  store.renew(draft);
  assert.deepEqual([draft.id, draft.sent, draft.fields.kind], [id(2), false, 'tempo']);
  store.clear();
  assert.deepEqual([store.started(), store.open(today).id], [false, id(3)]);
});

test('wpisane wartości wracają po wygaśnięciu tylko do tego samego konta', () => {
  const store = drafts();
  store.open(today).fields.kind = 'easy';
  store.suspend();
  assert.deepEqual([store.open(today), store.started()], [null, false]);
  store.setAccount('a');
  assert.equal(store.open(today).fields.kind, 'easy');
  store.suspend(); store.setAccount('b');
  assert.equal(store.started(), false);
  store.setAccount('a');
  assert.equal(store.started(), false);
  store.open(today).fields.kind = 'easy'; store.setAccount(null); store.setAccount('a');
  assert.equal(store.started(), false);
});

test('nieudany zapis nigdy nie brzmi jak sukces', () => {
  const unknown = manualFailure();
  assert.match(unknown.text, /Nie wiadomo/);
  assert.equal(manualFailure({ status: 500, body: { error: 'save_failed' } }).text, unknown.text);
  assert.match(manualFailure({ status: 400, body: { error: 'invalid_session' } }).text, /^Nie zapisano/);
  assert.equal(manualFailure({ status: 401 }).signedOut, true);
  assert.equal(manualFailure({ status: 409, body: { error: 'request_reused' } }).renew, true);
  const saved = { error: 'already_created', target: `s:${id(1)}`, date: today, kind: 'tempo', status: 'partial' };
  assert.equal(manualFailure({ status: 409, body: saved }).saved, saved);
  assert.equal(describe(saved), 'Bieg tempowy / progowy, 27.12.2026, wykonano częściowo');
});

const row = (n, more = {}) => ({ id: id(n), session_date: today, session_type: 'strength', status: 'completed', source: 'manual', garmin_activity_id: null, ...more });

test('ręczny trening jest odróżniony od Garmina i liczony raz', () => {
  const activity = { garmin_activity_id: 5, started_at_utc: `${today}T10:00:00Z`, activity_type: 'running', duration_s: 1800 };
  const rows = sessions({ sessions: [row(1), row(2, { garmin_activity_id: 5 }), row(3, { source: 'user_report' })], activities: [activity] }, {});
  const source = Object.fromEntries(rows.map(item => [item.s.id, item.source]));
  assert.deepEqual(source, { [id(1)]: 'Dodany ręcznie', [id(2)]: 'Garmin + zapis ręczny', [id(3)]: 'Raport' });
  assert.deepEqual(rows.filter(isManual).length, 2);
  assert.equal(rows.length, 3);
});

test('formularz uprzedza o innych treningach tego dnia', () => {
  const rows = sessions({ sessions: [row(1, { status: 'partial' }), row(2, { status: 'planned' }), row(3, { session_date: '2026-12-20' })] }, {});
  const note = sameDayNote(rows, today);
  assert.match(note, /^Tego dnia masz już: [^;]+, częściowo\. Dodaj tylko inny trening\.$/);
  assert.equal(sameDayNote(rows, '2026-12-21'), '');
});

test('ręczny trening nie zmienia rozliczenia planu', () => {
  const meta = { metadata: [{ id: id(1), kind: 'lower' }], classifications: {}, plan: [{ plan_date: today, slot: 1, kind: 'lower', status: 'planned' }] };
  const schedule = buildSchedule(meta, sessions({ sessions: [row(1)] }, meta), today);
  assert.deepEqual([schedule.entries[0].status, schedule.entries[0].session, schedule.activities.length], ['pending', null, 1]);
});

test('formularz pokazuje błędy przy polach i zabezpiecza treść', () => {
  const draft = { fields: fields({ kind: 'easy', minutes: '"><b>' }) }, { errors } = readManual(draft.fields, today);
  const html = manualForm(draft, { today, note: '<i>x</i>', errors });
  assert.match(html, /id="manual-minutes"[^>]*aria-invalid="true"/);
  assert.ok(!html.includes('<b>') && !html.includes('<i>x'));
  assert.ok(!manualForm({ fields: fields() }, { today }).includes('manual-minutes'));
});
