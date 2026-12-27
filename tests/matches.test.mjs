import test from 'node:test';
import assert from 'node:assert/strict';
import { sessions } from '../assets/v3-model.js';
import { describeMatch, filterMatches, isMatchFiltered, matchDefaults, matchRole, matchRoles, matchView, meetings, noRole, orderUnknown } from '../assets/v3-matches.js';

const half = (extra = {}) => ({ duration_s: 2760, distance_m: 5000, average_hr_bpm: 150, max_hr_bpm: 180, training_load: 60, ...extra });
const activity = (id, started_at_utc, extra = {}) => ({ garmin_activity_id: id, activity_type: 'running', started_at_utc, duration_s: 5520, distance_m: 10000, average_hr_bpm: 151, max_hr_bpm: 182, training_load: 120, segments: [half(), half()], ...extra });
const report = (id, session_date, extra = {}) => ({ id, session_date, session_type: 'match', status: 'completed', ...extra });
const find = (activities, reports) => meetings(sessions({ activities, sessions: reports }));
const one = (extra, reportExtra) => describeMatch(find([activity(1, '2026-12-20T12:00:00Z', extra)], [report('a', '2026-12-20', { garmin_activity_id: 1, ...reportExtra })])[0]);

test('dwie połowy to jedno spotkanie z podstawowym obciążeniem', () => {
  const match = one({ activity_name: 'Mecz syntetyczny' });
  assert.deepEqual(match.values, { duration: 5520, distance: 10000, hr: 151, maxHr: 182, load: 120 });
  assert.deepEqual([match.name, match.time, match.record], ['Mecz syntetyczny', '13:00', { complete: true, text: 'Kompletny zapis: obie połowy' }]);
});

test('jedna połowa, brak podziału i sam raport nie są kompletnym meczem', () => {
  assert.match(one({ segments: [half()] }).record.text, /niepełny: dostępna 1 z 2 części/);
  for (const segments of [[], undefined, null]) assert.match(one({ segments }).record.text, /niepotwierdzona/);
  const [manual] = find([], [report('a', '2026-12-20')]);
  assert.match(describeMatch(manual).record.text, /Tylko raport/);
  for (const match of [one({ segments: [half()] }), one({ segments: [] }), describeMatch(manual)]) assert.equal(match.record.complete, false);
});

test('brak dystansu jednej połowy daje nieznany wynik meczu i wskazuje połowę, z obu wersji serwera', () => {
  // Starszy serwer podaje 5000 m jako całość, nowszy null.
  for (const distance_m of [5000, null]) {
    const match = one({ distance_m, segments: [half(), half({ distance_m: null })] });
    assert.equal(match.values.distance, null);
    assert.equal(match.values.duration, 5520);
    assert.deepEqual(match.notes, { distance: ['Połowa 1: 5,00 km', 'Połowa 2: brak'] });
    assert.deepEqual(match.record, { complete: false, text: 'Są obie połowy, ale bez kompletu pomiarów' });
  }
  const none = one({ distance_m: 0, segments: [half({ distance_m: null }), half({ distance_m: null })] });
  assert.deepEqual([none.values.distance, none.notes, none.record.complete], [null, {}, false]);
  assert.equal(one({ distance_m: 5000, segments: [half(), half({ distance_m: 0 })] }).values.distance, 5000);
});

test('jedna dostępna połowa nie jest wynikiem całego meczu', () => {
  for (const extra of [{}, { segments_expected: 2 }]) {
    const match = one({ duration_s: 2760, distance_m: 5000, average_hr_bpm: null, training_load: 60, segments: [half()], ...extra });
    assert.deepEqual([match.values.duration, match.values.distance, match.values.load], [null, null, null]);
    assert.deepEqual(match.notes.distance, ['Dostępna część: 5,00 km']);
  }
  const three = one({ segments_expected: 3 });
  assert.equal(three.record.text, 'Zapis niepełny: brakuje 1 z 3 części');
  assert.deepEqual(three.notes.duration, ['Dostępna część 1: 46 min', 'Dostępna część 2: 46 min']);
  assert.equal(three.values.distance, null);
});

test('brak tętna jednej połowy to brak, a nie 0 bpm', () => {
  const match = one({ average_hr_bpm: null, segments: [half(), half({ average_hr_bpm: null })] });
  assert.deepEqual(match.notes.hr, ['Połowa 1: 150 bpm', 'Połowa 2: brak']);
  const html = matchView(find([activity(1, '2026-12-20T12:00:00Z', { average_hr_bpm: null, segments: [half(), half({ average_hr_bpm: null })] })], [report('a', '2026-12-20', { garmin_activity_id: 1 })])[0]);
  assert.doesNotMatch(html, />0 bpm|: 0 bpm/);
});

test('raport nie wypełnia pomiarów Garmin i stoi osobno', () => {
  const rows = extra => sessions({ activities: [activity(1, '2026-12-20T12:00:00Z', extra)], sessions: [report('a', '2026-12-20', { garmin_activity_id: 1 })], runs: [{ session_id: 'a', duration_seconds: 5400, distance_m: 10000 }] });
  const match = describeMatch(meetings(rows({ duration_s: null, distance_m: null, segments: [] }))[0]);
  assert.deepEqual([match.values.duration, match.values.distance], [null, null]);
  assert.equal(match.report, 'Według raportu, osobno od pomiarów Garmin: 1 h 30 min · 10,00 km');
  assert.equal(describeMatch(meetings(rows({}))[0]).report, '');
  const [manual] = meetings(sessions({ sessions: [report('a', '2026-12-20')], runs: [{ session_id: 'a', duration_seconds: 5400, distance_m: 10000 }] }));
  const only = describeMatch(manual);
  assert.deepEqual([only.values.duration, only.notes, only.report], [5400, { duration: ['z raportu'], distance: ['z raportu'] }, '']);
});

test('nieznana suma połów nie zostaje w wierszu sesji, a źródłowe dane się nie zmieniają', () => {
  const source = Object.freeze(activity(1, '2026-12-20T12:00:00Z', { duration_s: 2760, segments: [half(), half({ duration_s: null })] }));
  const [row] = sessions({ activities: [source], sessions: [] });
  assert.deepEqual([row.duration, row.distance], [null, 10000]);
  assert.equal(source.duration_s, 2760);
  const whole = activity(2, '2026-12-20T12:00:00Z');
  assert.equal(sessions({ activities: [whole], sessions: [] })[0].a, whole);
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
  assert.deepEqual([match.time, match.values.duration, match.values.distance, match.values.hr, match.values.maxHr], ['13:00', 11040, null, null, 184]);
  assert.deepEqual(match.notes.distance, ['Zapis 1: 10,00 km', 'Zapis 2: brak']);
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
  assert.deepEqual([match.values.duration, match.values.distance], [null, null]);
  assert.deepEqual([match.notes.duration, match.notes.distance], [['Zapis 1: 45 min', 'Zapis 2: brak'], ['Zapis 1: 5,00 km', 'Zapis 2: brak']]);
  assert.match(html, /Według raportu, osobno od pomiarów Garmin: 1 h 30 min · 10,00 km/);
  assert.doesNotMatch(html, /2 h 15|15,00 km/);
});

test('przy dwóch brakach wspólny raport nie jest podwajany', () => {
  const { match, html } = sharedMatch([null, null], [null, null]);
  assert.deepEqual([match.values.duration, match.values.distance], [null, null]);
  assert.equal(html.match(/1 h 30 min/g).length, 1);
  assert.doesNotMatch(html, /3 h|20,00 km/);
});

test('dwa pełne zapisy sumują się bez raportu, a zero pozostaje pomiarem', () => {
  const full = sharedMatch([2700, 5000], [2760, 5100]).match;
  assert.deepEqual([full.values.duration, full.values.distance, full.report], [5460, 10100, '']);
  const zero = sharedMatch([2700, 5000], [0, 0]).match;
  assert.deepEqual([zero.values.duration, zero.values.distance, zero.notes.distance], [2700, 5000, undefined]);
});

const today = '2026-12-26';
const season = find([
  activity(1, '2026-12-20T12:00:00Z', { activity_name: 'Łódź: Mecz A' }), activity(2, '2026-12-20T16:00:00Z', { activity_name: 'Mecz B' }),
  activity(3, '2026-11-02T12:00:00Z', { activity_name: 'Bieg', segments: [half()] }), activity(4, '2025-10-02T12:00:00Z', { activity_name: 'Mecz D' }),
], [report('a', '2026-12-20', { garmin_activity_id: 1, match_role: 'main' }), report('b', '2026-12-20', { garmin_activity_id: 2, match_role: 'technical' }),
  report('c', '2026-11-02', { garmin_activity_id: 3 }), report('d', '2025-10-02', { garmin_activity_id: 4, match_role: 'main' })]);
const filtered = (filter, options) => filterMatches(season, { ...matchDefaults, ...filter }, { today, ...options });
const ids = result => result.found.map(({ key }) => key);

test('okres, rola i tekst ograniczają listę, a połowy pozostają jednym meczem', () => {
  assert.deepEqual([ids(filtered({})), filtered({}).outside, filtered({}).narrowed], [['g:2', 'g:1', 'g:3'], 1, false]);
  assert.deepEqual(ids(filtered({ period: 3650 })), ['g:2', 'g:1', 'g:3', 'g:4']);
  const main = filtered({ role: 'Sędzia główny' });
  assert.deepEqual([ids(main), main.outside, main.narrowed], [['g:1'], 1, true]);
  assert.deepEqual(ids(filtered({ search: 'lodz mecz' })), ['g:1']);
  assert.deepEqual(ids(filtered({ period: 'custom', from: '2026-11-01', to: '2026-11-30' })), ['g:3']);
});

test('brak roli to osobna kategoria, a lista ról pochodzi z danych', () => {
  assert.deepEqual(matchRoles(season, 'all'), ['all', 'Sędzia główny', 'Sędzia techniczny', noRole]);
  assert.deepEqual(ids(filtered({ role: noRole })), ['g:3']);
  assert.deepEqual(matchRoles([], 'Sędzia asystent'), ['all', 'Sędzia asystent']);
});

test('wyszukiwanie obejmuje tytuł planu, który widać przy meczu', () => {
  const planTitle = ({ key }) => key === 'g:3' ? 'Sparing <syntetyczny>' : '';
  assert.deepEqual(ids(filtered({ search: 'sparing' }, { planTitle })), ['g:3']);
  assert.match(matchView(season[2], { planTitle: planTitle(season[2]) }), /Plan: Sparing &lt;syntetyczny&gt;/);
  assert.doesNotMatch(matchView(season[2], { planTitle: 'Bieg' }), /Plan:/);
});

test('błędne daty nie pokazują meczów ani liczby spoza okresu', () => {
  const wrong = filtered({ period: 'custom', from: '2026-12-02', to: '2026-12-01' });
  assert.deepEqual([wrong.found, wrong.outside], [[], 0]);
  assert.match(wrong.range.error, /późniejsza/);
  assert.equal(isMatchFiltered(matchDefaults), false);
  assert(isMatchFiltered({ ...matchDefaults, search: 'a' }) && isMatchFiltered({ ...matchDefaults, period: 90 }) && isMatchFiltered({ ...matchDefaults, role: noRole }));
});
