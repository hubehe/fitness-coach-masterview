import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrescription } from '../assets/v3-prescription.js';
import { planListView, planTotalsText, rangeText, repeatsStatus, shortWeekday, targetParameters, unitParameters, weekView } from '../assets/v3-week-view.js';

const v1 = rows => parsePrescription(`[APH PLAN V1]\n[PARAMETRY]\n${rows}`);
const lines = (plan, rows) => unitParameters(plan, v1(rows)).lines;

test('zakres tygodnia jest czytelny także na przełomie miesiąca i roku', () => {
  assert.equal(rangeText('2026-12-21', '2026-12-27'), '21–27 grudnia');
  assert.equal(rangeText('2026-12-21', '2026-12-27', true), '21–27 grudnia 2026');
  assert.equal(rangeText('2026-11-30', '2026-12-06', true), '30 listopada – 6 grudnia 2026');
  assert.equal(rangeText('2026-12-28', '2027-01-03'), '28 grudnia – 3 stycznia');
  assert.equal(rangeText('2026-12-28', '2027-01-03', true), '28 grudnia 2026 – 3 stycznia 2027');
  assert.deepEqual(['2026-12-21', '2026-12-27'].map(shortWeekday), ['Pon.', 'Niedz.']);
});

test('tętno i RPE pochodzą tylko z jednoznacznych wierszy sekcji parametrów', () => {
  assert.deepEqual(lines({ intensity: 'Niska' }, 'HR: 130–145 bpm\nRPE docelowe: 3/10'), ['Niska', '130–145 bpm', 'RPE 3/10']);
  assert.deepEqual(lines({}, 'HR odcinków: 165–175 bpm'), ['HR odcinków: 165–175 bpm']);
  // Dwa wiersze o tętnie: nie wybieramy jednego z nich.
  assert.deepEqual(lines({}, 'HR odcinków: 165–175 bpm\nHR przerw: 120 bpm'), []);
  assert.deepEqual(lines({}, 'HR: swobodnie\nHRV: 80 ms\nTempo: 5:10/km'), []);
  assert.equal(targetParameters(parsePrescription('HR: 130–145 bpm, RPE 3')).heart, null);
});

test('wartość zapisana już w intensywności nie powtarza się', () => {
  assert.deepEqual(lines({ intensity: '135–145 bpm · RPE 2–3' }, 'HR: 135–145 bpm\nRPE: 2–3'), ['135–145 bpm', 'RPE 2–3']);
});

test('brak czasu i intensywności pozostaje pusty', () => {
  assert.deepEqual(unitParameters({ duration_label: null, intensity: '  ' }, parsePrescription(null)), { time: '', lines: [] });
});

const unit = (values = {}) => ({ status: 'pending', title: 'Bieg', href: '#planner/2026-12-21/1', time: '45 min', lines: [], link: null, ...values });

test('dzień z dwiema jednostkami rezerwuje wiersze dla wszystkich kolumn', () => {
  const html = weekView([{ date: '2026-12-21', today: false, units: [unit(), unit({ title: 'Siła' })] }, { date: '2026-12-22', today: true, units: [], message: 'Brak ustalonego planu' }]);
  assert.match(html, /--slots:2/);
  assert.equal(html.match(/class="day-unit /g).length, 2);
  assert.match(html, /data-date="2026-12-22">\s*<h3 class="day-head">Wt\. 22\.12 <span>Dziś<\/span>[^]*Brak ustalonego planu/);
});

test('odpoczynek nie powtarza nazwy statusu, ale nadal otwiera plan', () => {
  assert.equal(repeatsStatus({ status: 'rest', title: 'Dzień odpoczynku' }), true);
  assert.equal(repeatsStatus({ status: 'rest', title: 'Spacer i sen' }), false);
  assert.equal(repeatsStatus({ status: 'pending', title: 'Odpoczynek' }), false);
  const html = weekView([{ date: '2026-12-21', units: [unit({ status: 'rest', title: 'Odpoczynek', time: '0–25 min' })] }]);
  assert.equal(html.match(/>Odpoczynek</g).length, 1);
  assert.match(html, /unit-status"><a href="#planner\/2026-12-21\/1"/);
});

test('treść planu nie jest wykonywana jako HTML', () => {
  const html = weekView([{ date: '2026-12-21', units: [unit({ title: '<img src=x>', time: '<b>1</b>', lines: ['<i>x</i>'], link: { href: '#session/"x', text: 'Garmin' } })] }]);
  assert.doesNotMatch(html, /<img|<b>|<i>|"x"/);
});

test('lista planu: data raz na dzień, wybrana jednostka oznaczona, odwołana bez czasu', () => {
  const html = planListView([
    { date: '2026-12-21', today: true, units: [unit({ selected: true }), unit({ title: 'Siła', status: 'cancelled' })] },
    { date: '2026-12-22', units: [unit({ status: 'rest', title: 'Odpoczynek', time: '0–25 min', lines: ['RPE ≤ 2'] })] },
    { date: '2026-12-23', units: [], message: 'Brak ustalonego planu' },
  ]);
  assert.equal(html.match(/class="plan-date"/g).length, 3);
  assert.equal(html.match(/class="plan-row /g).length, 3);
  assert.equal(html.match(/aria-current="true"/g).length, 1);
  assert.match(html, /<small>Zaplanowano · 45 min<\/small>[^]*<small>Odwołano<\/small>[^]*<small>0–25 min · RPE ≤ 2<\/small>[^]*Brak ustalonego planu/);
  assert.doesNotMatch(planListView([{ date: '2026-12-21', units: [unit({ title: '<img src=x>' })] }]), /<img/);
});

test('podsumowanie planu pomija zera, ale zawsze pokazuje nieustaloną realizację', () => {
  const totals = { planned: 5, completed: 3, partial: 1, pending: 0, unconfirmed: 1, uncertain: 0, restDays: 2 };
  assert.deepEqual(planTotalsText(totals).map(([, text]) => text), ['5 zaplanowanych', '3 w całości', '1 częściowo', '1 bez potwierdzenia', '2 dni odpoczynku']);
  assert.deepEqual(planTotalsText({ ...totals, planned: 1, completed: 0, partial: 0, unconfirmed: 0, uncertain: 1, restDays: 0 }).map(([, text]) => text), ['1 zaplanowany', '1 z nieustaloną realizacją']);
  assert.deepEqual(planTotalsText({ planned: 0, completed: 0, partial: 0, pending: 0, unconfirmed: 0, uncertain: 0, restDays: 0 }).map(([, text]) => text), ['Brak zaplanowanych treningów']);
});
