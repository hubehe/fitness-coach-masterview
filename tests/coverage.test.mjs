import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageNotes, historyIncomplete, limits, sourceCoverage } from '../assets/v3-coverage.js';

const today = '2026-12-26';
const many = (count, make) => Array.from({ length: count }, (_, index) => make(index));
const reports = (count, session_date = '2026-01-10') => many(count, id => ({ id, session_date }));
const activities = (count, date = '2026-02-10') => many(count, () => ({ started_at_utc: `${date}T10:00:00Z` }));
const sets = count => many(count, () => ({ session_id: 0 }));
const days = (count, date) => many(count, () => ({ calendar_date: date }));
const texts = (data, keys, period, meta = {}) => coverageNotes(data, meta, keys, { days: period, today }).map(note => `${note.warn ? '! ' : ''}${note.text}`);

test('limit jednego źródła ostrzega tylko o nim, z jego własną najstarszą datą', () => {
  assert.deepEqual(texts({ sessions: reports(150), activities: activities(299) }, ['activities', 'sessions'], 28),
    ['! Osiągnięto limit pobierania: 150 raportów (najstarszy z 2026-01-10). Części danych może tu nie być.']);
  assert.match(texts({ sessions: reports(1), activities: activities(300) }, ['activities', 'sessions'], 7)[0], /300 aktywności Garmin \(najstarsza z 2026-02-10\)/);
});

test('limit 1000 serii ostrzega w każdym okresie', () => {
  for (const period of [28, 90, 180, 365, 3650]) {
    assert.match(texts({ sessions: reports(1), sets: sets(1000) }, ['sessions', 'sets'], period)[0], /^! .*1000 serii/, String(period));
  }
  assert(!texts({ sessions: reports(1), sets: sets(999) }, ['sessions', 'sets'], 28).some(text => text.startsWith('!')));
});

test('rok przy krótszej historii pokazuje, od kiedy są dane każdego źródła', () => {
  const data = { sessions: reports(2, '2026-09-01'), activities: activities(3, '2026-10-05') };
  assert.deepEqual(texts(data, ['activities', 'sessions'], 365),
    ['Pobrane dane: aktywności Garmin od 2026-10-05, raporty od 2026-09-01. Wcześniejsze mogły nie zostać pobrane.']);
  assert.deepEqual(texts(data, ['activities', 'sessions'], 28), []);
});

test('wynik poniżej limitu nie jest dowodem kompletności', () => {
  assert.match(texts({ sessions: reports(149) }, ['sessions'], null)[0], /mogły nie zostać pobrane/);
  const all = [texts({ sessions: reports(149) }, ['sessions'], null), texts({ sessions: reports(150), sets: sets(1000) }, ['sessions', 'sets'], 365)].flat().join(' ');
  assert.doesNotMatch(all, /pełna historia|wszystkie dane|kompletn/i);
});

test('serie bez raportu są osobnym ostrzeżeniem', () => {
  const data = { sessions: reports(1), sets: [{ session_id: 9 }, { session_id: 0 }] };
  assert.match(texts(data, ['sessions', 'sets'], 365)[0], /^! Część pobranych serii nie ma swojego raportu/);
  assert.equal(historyIncomplete(data), true);
  assert.equal(historyIncomplete({ sessions: reports(1), sets: sets(1) }), false);
});

test('limit danych dziennych ostrzega dopiero, gdy okres sięga dalej niż pobrane dni', () => {
  assert.deepEqual(texts({ daily: days(90, '2026-09-28') }, ['daily'], 90), []);
  assert.match(texts({ daily: days(90, '2026-10-05') }, ['daily'], 90)[0], /^! .*90 rekordów dziennych/);
});

test('błąd, brak danych i zero rekordów są rozróżnione', () => {
  assert.equal(sourceCoverage({}, {}, 'summaries').count, null);
  assert.equal(sourceCoverage({}, { summaries: [], summaryError: true }, 'summaries').count, null);
  assert.equal(sourceCoverage({}, { summaries: [] }, 'summaries').count, 0);
  assert.deepEqual(sourceCoverage({}, { summaries: many(limits.summaries, id => ({ id })) }, 'summaries'), { key: 'summaries', count: 20, limited: true, oldest: null });
  assert.deepEqual(texts({ activities: [], sessions: [] }, ['activities', 'sessions'], 28), []);
});
