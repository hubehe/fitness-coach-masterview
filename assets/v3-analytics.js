import { num, sum } from './v3-model.js';
import { groups } from './v3-journal.js';

const totals = rows => ({
  count: rows.length,
  duration: sum(rows.map(row => row.duration)),
  load: sum(rows.map(row => row.load)),
  timed: rows.filter(row => num(row.duration) !== null).length,
  loaded: rows.filter(row => num(row.load) !== null).length,
});

// Te same kategorie co w Dzienniku. Każda sesja należy do jednej z nich, więc suma zgadza się z liczbą sesji.
export function volume(rows) {
  const categories = groups.filter(([group]) => group !== 'all').map(([group, label]) => {
    const own = rows.filter(row => row.group === group);
    return { group, label, ...totals(own), unknown: own.filter(row => row.kind === 'unknown').length };
  });
  return { categories, total: totals(rows) };
}
