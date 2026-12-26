import test from 'node:test';
import assert from 'node:assert/strict';
import { byMonth, isFiltered, journalCoverage, journalDefaults, journalRange, journalResult, portion, statusOptions } from '../assets/v3-journal.js';
import { day, sessions } from '../assets/v3-model.js';

const today = '2026-12-26';
const ago = n => day(-n, today);
const report = (id, n, kind, extra = {}) => ({ id, session_date: ago(n), session_type: kind === 'match' ? 'match' : 'running', status: 'completed', kind, ...extra });
const activity = (id, n, name, extra = {}) => ({ garmin_activity_id: id, activity_name: name, activity_type: 'running', started_at_utc: ago(n) + 'T16:00:00Z', duration_s: 3600, ...extra });
const build = (reports, activities) => sessions({ sessions: reports, activities }, { metadata: reports });
const find = (rows, change = {}) => journalResult(rows, { ...journalDefaults, ...change }, today);
const keys = result => result.shown.map(row => row.key);

const rows = build(
  [report('m', 60, 'match', { garmin_activity_id: 1 }), report('e', 3, 'easy', { garmin_activity_id: 2 }),
    report('p', 5, 'easy', { status: 'partial' }), report('l', 8, 'lower')],
  [activity(1, 60, 'Liga okręgowa'), activity(2, 3, 'Łódź · Bieg'), activity(3, 4, 'Poranny ruch')],
);

test('wyszukiwanie obejmuje nazwę, nazwę z Garmina i rodzaj, bez znaków diakrytycznych', () => {
  assert.deepEqual(keys(find(rows, { search: 'lodz' })), ['g:2']);
  assert.deepEqual(keys(find(rows, { search: '  BIEG spokojny ' })), ['g:2', 's:p']);
  assert.deepEqual(keys(find(rows, { search: 'mecze', period: 90 })), ['g:1']);
  assert.deepEqual(keys(find(rows, { search: 'okregowa mecz', period: 90 })), ['g:1']);
});

test('treść raportu nie bierze udziału w wyszukiwaniu', () => {
  const noted = build([report('n', 1, 'easy', { user_notes: 'syntetyczna notatka', pain_report: 'kolano' })], []);
  assert.equal(find(noted, { search: 'kolano' }).total, 0);
  assert.equal(find(noted, { search: 'notatka' }).total, 0);
});

test('mecz sprzed ponad 28 dni jest wskazany poza okresem i mieści się w proponowanym zakresie', () => {
  const result = find(rows, { group: 'match' });
  assert.equal(result.reason, 'noMatch');
  assert.deepEqual(result.outside, { count: 1, from: ago(60), to: today });
  assert.deepEqual(keys(find(rows, { group: 'match', period: 'custom', from: result.outside.from, to: result.outside.to })), ['g:1']);
});

test('filtry rodzaju, statusu i tekstu działają razem', () => {
  assert.deepEqual(keys(find(rows, { group: 'endurance', status: 'Wykonano częściowo' })), ['s:p']);
  assert.deepEqual(keys(find(rows, { group: 'endurance', status: 'Wykonano częściowo', search: 'lodz' })), []);
  assert.deepEqual(keys(find(rows, { status: 'Zarejestrowano' })), ['g:3']);
});

test('statusy pochodzą z danych, a bieżący wybór nie znika', () => {
  assert.deepEqual(statusOptions(rows, 'all'), ['all', 'Wykonano', 'Wykonano częściowo', 'Zarejestrowano']);
  assert.deepEqual(statusOptions([], 'Wykonano'), ['all', 'Wykonano']);
});

test('dwa treningi jednego dnia porządkuje godzina Garmina, a nie godzina zapisania raportu', () => {
  const same = build([report('r', 1, 'easy', { recorded_at: ago(1) + 'T22:00:00Z' })],
    [activity(8, 1, 'Rano', { started_at_utc: ago(1) + 'T06:00:00Z' }), activity(9, 1, 'Wieczór', { started_at_utc: ago(1) + 'T18:00:00Z' })]);
  assert.deepEqual(keys(find(same)), ['g:9', 'g:8', 's:r']);
});

test('aktywność z raportem to jedna sesja, a raport ręczny pozostaje na liście', () => {
  assert.equal(find(rows).total, 4);
  assert(keys(find(rows)).includes('s:l'));
});

test('własny zakres obejmuje obie daty, a puste pole znosi granicę', () => {
  assert.deepEqual(keys(find(rows, { period: 'custom', from: ago(5), to: ago(4) })), ['g:3', 's:p']);
  assert.deepEqual(keys(find(rows, { period: 'custom', from: '', to: ago(8) })), ['s:l', 'g:1']);
});

test('nieprawidłowy zakres ma własny komunikat i nie udaje braku wyników', () => {
  for (const range of [{ from: ago(1), to: ago(5) }, { from: '', to: '' }, { from: '2026-02-31', to: '' }]) {
    const result = find(rows, { period: 'custom', ...range });
    assert.equal(result.reason, 'invalid');
    assert.notEqual(result.range.error, '');
    assert.equal(result.outside, null);
  }
  assert.deepEqual(journalRange({ period: 7 }, today), { from: ago(6), to: today, error: '' });
});

test('brak danych, brak dopasowań i pusty okres to różne sytuacje', () => {
  assert.equal(find([]).reason, 'noData');
  assert.equal(find(rows, { search: 'pływanie' }).reason, 'noMatch');
  const quiet = find(rows, { period: 'custom', from: ago(2), to: today });
  assert.equal(quiet.reason, 'emptyPeriod');
  assert.equal(quiet.outside.count, 5);
});

test('kolejne porcje dochodzą do wszystkich wyników', () => {
  const many = build(Array.from({ length: portion * 2 + 5 }, (_, i) => report('x' + String(i).padStart(3, '0'), i, 'easy')), []);
  const first = find(many, { period: 365 });
  assert.equal(first.shown.length, portion);
  assert.equal(first.total, portion * 2 + 5);
  assert.equal(find(many, { period: 365, count: portion * 3 }).shown.length, first.total);
});

test('domyślne ustawienia nie są filtrem, a każda zmiana nim jest', () => {
  assert(!isFiltered(journalDefaults));
  assert(!isFiltered({ ...journalDefaults, search: '  ', count: 90 }));
  for (const change of [{ search: 'a' }, { period: 7 }, { group: 'match' }, { status: 'Wykonano' }]) assert(isFiltered({ ...journalDefaults, ...change }));
});

test('osiągnięty limit pobierania jest nazwany', () => {
  assert.deepEqual(journalCoverage({ activities: Array(299), sessions: Array(150) }, rows), { limited: ['150 raportów'], oldest: ago(60) });
  assert.deepEqual(journalCoverage({ activities: Array(300), sessions: [] }, []), { limited: ['300 aktywności'], oldest: null });
  assert.deepEqual(journalCoverage({}, []).limited, []);
});

test('miesiące rozdzielają także ten sam miesiąc w różnych latach', () => {
  const months = byMonth([{ date: '2026-12-01' }, { date: '2026-11-30' }, { date: '2025-12-01' }]);
  assert.deepEqual(months.map(item => item.month), ['2026-12', '2026-11', '2025-12']);
});
