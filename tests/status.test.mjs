import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionMark, statusIcon, statusLabels, statusMark } from '../assets/v3-status.js';
import { fulfillmentStatus } from '../assets/v3-plan.js';

const statuses = Object.keys(statusLabels);

test('każdy status ma własny znak i własny podpis, więc kolor nie jest jedyną informacją', () => {
  assert.equal(new Set(statuses.map(statusIcon)).size, statuses.length);
  assert.equal(new Set(Object.values(statusLabels)).size, statuses.length);
  for (const status of statuses) {
    assert.match(statusMark(status), new RegExp(`class="status-mark status-${status}"[^]*aria-hidden="true"[^]*<span>${statusLabels[status]}</span>`));
  }
});

test('podpisy nie mówią o procentach ani o pominiętym treningu', () => {
  for (const label of Object.values(statusLabels)) assert.doesNotMatch(label, /%|\d|[Pp]omini|[Nn]iewykona/);
  assert.equal(statusLabels.unconfirmed, 'Brak potwierdzenia');
});

test('wszystkie wyniki rozliczania planu mają znak', () => {
  const today = '2026-12-27', done = { s: { status: 'completed' } };
  const found = [
    fulfillmentStatus({ status: 'planned', plan_date: '2026-12-20', kind: 'easy' }, { ...done, kind: 'easy' }, today, true),
    fulfillmentStatus({ status: 'planned', plan_date: '2026-12-28', kind: 'easy' }, null, today, true),
    fulfillmentStatus({ status: 'planned', plan_date: '2026-12-20', kind: 'easy' }, null, today, true),
    fulfillmentStatus({ status: 'cancelled', plan_date: '2026-12-20' }, null, today, true),
    fulfillmentStatus({ status: 'rest', plan_date: '2026-12-20' }, null, today, true),
  ];
  for (const status of found) assert.ok(statusLabels[status], String(status));
});

test('sesja spoza planu ma znak swojego wyniku, a zapis bez raportu osobny znak', () => {
  assert.match(sessionMark({ status: 'completed' }, 'Wykonano'), /status-completed[^]*Wykonano/);
  assert.match(sessionMark({ status: 'partial' }, 'Wykonano częściowo'), /status-partial/);
  assert.match(sessionMark({ status: 'inny' }, 'Nierozpoznany status'), /status-uncertain/);
  assert.match(sessionMark(null, 'Zarejestrowano'), /status-recorded[^]*Zarejestrowano/);
  assert.ok(!statuses.map(statusIcon).includes(statusIcon('recorded')));
});

test('podpis z danych nie jest wykonywany jako HTML', () => {
  assert.doesNotMatch(statusMark('completed', '<img src=x>'), /<img/);
});
