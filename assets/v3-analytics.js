import { num, sum } from './v3-model.js';
import { groups } from './v3-journal.js';

// Raport wspólny dla kilku aktywności opisuje je razem, więc nie jest pomiarem żadnej z nich.
const ownDuration = row => num(row.sharedReport ? row.a?.duration_s : row.duration);

const totals = rows => ({
  count: rows.length,
  duration: sum(rows.map(ownDuration)),
  load: sum(rows.map(row => row.load)),
  timed: rows.filter(row => ownDuration(row) !== null).length,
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
