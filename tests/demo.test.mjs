import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemo, demoStorage } from '../assets/v3-demo.js';
import { compareExercise, day, exerciseGroups, sessions, unconfirmedLoads } from '../assets/v3-model.js';
import { buildSchedule, scheduleDay } from '../assets/v3-plan.js';
import { parsePrescription } from '../assets/v3-prescription.js';
import { createWorkoutProgress, isWorkoutStarted, workoutStages } from '../assets/v3-workout.js';
import { createStrengthDrafts, strengthItems } from '../assets/v3-strength.js';
import { describeMatch, meetings } from '../assets/v3-matches.js';
import { latestRun, runsOf, runViews } from '../assets/v3-run-progress.js';
import { mainPart } from '../assets/v3-main-part.js';
import { fitParts } from '../assets/v3-detail.js';
import { latestMeasure, selectToday } from '../assets/v3-today.js';
import { weeklyVolume } from '../assets/v3-weeks.js';
import { comparePlan } from '../assets/v3-plan-sets.js';
import { availablePlan, hasClassificationSources } from '../assets/v3-state.js';

const read = today => {
  const demo = createDemo(today), rows = sessions(demo.data, demo.meta);
  return { ...demo, today, rows, schedule: buildSchedule(demo.meta, rows, today) };
};
// Poniedziałek, niedziela, przełom roku, dzień przestępny i doba zmiany czasu.
const dates = ['2026-12-21', '2026-12-27', '2027-01-01', '2028-02-29', '2026-10-25'];
const [base] = dates.map(read);
const kinds = (rows, kind) => rows.filter(row => row.kind === kind);

test('demo ma pełny plan, mecze, biegi i ćwiczenia niezależnie od dnia otwarcia', () => {
  for (const { today, data, meta, rows, schedule } of [base, ...dates.slice(1).map(read)]) {
    assert(availablePlan(meta) && hasClassificationSources(meta), today);
    assert(rows.every(row => row.date < today), today);
    const { entries } = scheduleDay(schedule, today);
    assert.deepEqual(entries.map(entry => entry.status), ['pending', 'pending']);
    assert.equal(selectToday(entries).main, entries[0]);
    // Bieg ma etapy, a siła ćwiczenia, więc oba tryby da się otworzyć z karty dnia.
    const [easy, lower] = entries.map(entry => [entry, parsePrescription(entry.plan.instructions)]);
    assert.equal(workoutStages(...easy).length, 3);
    assert.equal(strengthItems(...lower).filter(item => item.type === 'sets').length, 4);
    const statuses = new Set(schedule.entries.map(entry => entry.status));
    for (const status of ['pending', 'completed', 'partial', 'unconfirmed', 'cancelled', 'rest']) assert(statuses.has(status), `${today} ${status}`);
    assert(schedule.entries.some(({ plan }) => plan.instructions.startsWith('[APH PLAN V1]') === false && plan.kind === 'match'));
    // Dwa zakończone tygodnie do porównania mają komplet kategorii i obciążenia.
    const closed = weeklyVolume(rows, 8, { data: null, today }).filter(week => !week.current).slice(-2);
    assert(closed.every(week => week.total.count >= 4 && week.total.loaded > 0 && week.total.timed === week.total.count), today);
    assert(data.activities.every(activity => activity.activity_name.startsWith('Przykład · ')));
    assert(meta.plan.every(unit => unit.title.startsWith('Przykład · ')));
  }
});

test('każde uruchomienie w tym samym dniu daje te same dane', () => {
  const again = createDemo(dates[0]);
  assert.deepEqual([again.data, again.meta], [base.data, base.meta]);
});

test('identyfikatory są jednoznaczne, a raport nie tworzy drugiej sesji', () => {
  const { data, rows } = base, reports = new Set(data.sessions.map(session => session.id));
  assert.equal(reports.size, data.sessions.length);
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
  const linked = data.sessions.filter(session => session.garmin_activity_id !== null).length;
  assert.equal(rows.length, data.sessions.length + data.activities.length - linked);
  assert(data.sets.every(set => reports.has(set.session_id)));
});

test('spokojne biegi: porównywalne, bez FIT, bez tętna i tylko z raportu', () => {
  const easy = kinds(base.rows, 'easy'), latest = latestRun(runsOf(easy, 'easy'), base.meta);
  assert.equal(latest.part.status, 'confirmed');
  assert(easy.some(row => row.summary?.quality === 'candidate'));
  assert(easy.some(row => row.a && !row.fit));
  assert(easy.some(row => !row.a && row.distance > 0));
  assert(easy.some(row => row.fit && row.a.average_hr_bpm === null && row.summary.timeInRange.valid === 0));
  const recent = easy.filter(row => row.date > day(-28, base.today) && mainPart(row, base.meta).status === 'confirmed');
  assert(recent.length >= 2, 'dwie potwierdzone części główne w ostatnich 28 dniach');
});

test('zapis FIT, jego okrążenia i podsumowania wynikają z tych samych próbek', () => {
  for (const { garmin_activity_id: id, fit_lap_count: laps, fit_record_count: count } of base.meta.fit) {
    const fit = base.fit(id);
    assert.equal(fit.laps.length, laps);
    assert.equal(fit.records.length, count);
    for (const lap of fit.laps) {
      const own = fit.records.filter(x => x.t >= lap.start && x.t < lap.end);
      assert.equal(own.length, lap.seconds);
      assert(Math.abs(own.reduce((sum, x) => sum + x.v, 0) - lap.distance) < 0.01);
    }
    const activity = base.data.activities.flatMap(a => a.segments ?? [a]).find(a => a.garmin_activity_id === id);
    assert.equal(activity.duration_s, count);
    assert(Math.abs(activity.distance_m - fit.records.at(-1).d) <= 0.5);
  }
  for (const { id, lap: { hrSeconds, gap, ...lap }, timeInRange: { valid, inside, below, above } } of base.meta.summaries) {
    const { records, laps } = base.fit(id);
    assert.deepEqual(laps[lap.index], lap);
    const beats = records.filter(x => x.t >= lap.start && x.t < lap.end && x.h !== null).map(x => x.h);
    assert.deepEqual([valid, inside], [beats.length, beats.filter(h => h >= 130 && h <= 145).length]);
    assert.equal(inside + below + above, valid);
    assert.deepEqual([hrSeconds, gap], [beats.length, 0]);
  }
  assert.equal(base.fit(1), null);
});

test('interwały mają odcinki robocze, marsz bez próbek biegu i podejrzane okrążenie', () => {
  const runs = kinds(base.rows, 'intervals').map(row => base.fit(row.fitIds[0]));
  const latest = runs.at(-1), running = lap => latest.records.filter(x => x.t >= lap.start && x.t < lap.end && x.v >= 1.5 && x.v <= 5.5 && x.c >= 120).length;
  assert.deepEqual(latest.laps.map(lap => lap.seconds), [600, 180, 120, 180, 120, 180, 120, 180, 420]);
  assert.deepEqual(latest.laps.map(lap => running(lap) === 0), [false, false, true, false, true, false, true, false, false]);
  assert(runs.some(run => run.laps.some(lap => lap.invalid && lap.maxSpeed > 12)));
  assert(!latest.laps.some(lap => lap.invalid));
  // Najnowszy trening ma krótkie powtórzenia wewnątrz jednego okrążenia.
  assert.deepEqual(runs[0].laps.map(lap => lap.seconds), [600, 330, 420]);
});

test('mecze: dwa ostatnie kompletne, niepełny zapis, inna rola i mecz tylko z raportu', () => {
  const found = meetings(base.rows), views = found.map(meeting => describeMatch(meeting));
  assert.deepEqual(views.slice(0, 2).map(view => [view.role, view.record.complete]), [['Sędzia główny', true], ['Sędzia główny', true]]);
  assert.deepEqual(fitParts(found[0].parts[0]).map(part => part.fit), [true, true]);
  assert.deepEqual(fitParts(found[1].parts[0]).map(part => part.fit), [true, false]);
  assert.match(views[3].record.text, /dostępna 1 z 2/);
  assert.equal(views[3].values.distance, null);
  const roles = new Set(views.map(view => view.role));
  assert(roles.has('Sędzia asystent') && roles.has('Sędzia techniczny'));
  assert(found.some(({ parts: [row] }) => !row.a));
});

test('siła: porównywalne serie, masa własna, różny sposób liczenia ciężaru i braki', () => {
  const groups = exerciseGroups(base.rows), { sets } = base.data;
  assert.equal(compareExercise(groups.get('Back squat')).delta, 2.5);
  assert(groups.get('Back squat').length >= 5);
  assert(groups.get('Pull-ups').every(group => group.sets.every(set => set.load_kg === undefined)));
  assert(unconfirmedLoads(groups.get('Bulgarian split squat')));
  assert(sets.some(set => set.duration_seconds && set.rpe === undefined));
  assert(sets.some(set => set.exercise_name === 'Landmine press' && set.load_kg === undefined));
  const lower = kinds(base.rows, 'lower')[0], { plan } = base.schedule.entries.find(entry => entry.session === lower);
  assert(comparePlan(parsePrescription(plan.instructions), lower.sets).some(item => item.aligned));
  assert(base.rows.some(row => row.status === 'partial' && row.sets.length));
});

test('regeneracja: brak jednej nocy i różne daty ostatnich pomiarów', () => {
  const { data: { daily }, today } = base;
  assert(!daily.some(row => row.calendar_date === day(-4, today)));
  assert.deepEqual(['sleep_seconds', 'hrv_last_night_ms', 'resting_hr_bpm'].map(key => latestMeasure(daily, key).date), [today, day(-1, today), day(-2, today)]);
});

test('szkic w demo żyje w pamięci i nie widzi szkicu konta', async () => {
  const saved = new Map(), storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) };
  const [unit, strength] = scheduleDay(base.schedule, base.today).entries.map(entry => entry.plan);
  const own = createWorkoutProgress(() => storage);
  own.setAccount('konto-syntetyczne');
  (await own.open(unit, 3)).update('toggle', 0);
  const before = JSON.stringify([...saved]);
  assert.notEqual(before, '[]');

  const demo = createWorkoutProgress(demoStorage), sets = createStrengthDrafts(demoStorage);
  for (const store of [demo, sets]) store.setAccount('demo');
  assert.equal(await isWorkoutStarted(demo, unit), false);
  (await demo.open(unit, 3)).update('toggle', 1);
  assert.equal(await isWorkoutStarted(demo, unit), true);
  assert.equal(await isWorkoutStarted(sets, strength), false);
  demo.setAccount(null);
  demo.setAccount('demo');
  assert.equal(await isWorkoutStarted(demo, unit), false, 'ponowne wejście zaczyna od nowa');
  assert.equal(JSON.stringify([...saved]), before);
});

test('każda z czterech analiz ma potwierdzoną część główną, a brak zakresu zostaje jawny', () => {
  const reasons = new Set();
  for (const [view] of runViews) {
    const parts = runsOf(base.rows, view).map(row => mainPart(row, base.meta));
    assert.equal(parts[0].status, 'confirmed', view);
    assert(parts.filter(part => part.status === 'confirmed').length >= 3, view);
    for (const { reason } of parts) reasons.add(reason);
  }
  assert(reasons.has('noScope') && reasons.has('unconfirmed'));
  const find = (kind, check) => runsOf(base.rows, kind).map(row => mainPart(row, base.meta)).find(check);
  const tempo = find('tempo', part => part.structure?.works === 3), short = find('intervals', part => part.structure?.works === 10);
  assert.deepEqual([tempo.values.seconds.value, tempo.rest.seconds.value], [1260, 240]);
  assert.deepEqual([short.values.seconds.value, short.rest.seconds.value], [150, 180]);
  assert.deepEqual([find('easy', part => part.structure?.works === 3).values.pace.source, find('easy', part => part.environment === 'treadmill').values.pace.source], ['raport', 'raport']);
});
