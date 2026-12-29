// Budowa treningu: ile odcinków pracy, jak długich i z jaką przerwą. Tylko podobna budowa daje wspólny wykres.
const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
// Zawodnik naciska okrążenie ręcznie, więc 7:02 i 6:58 to ten sam odcinek. Różnica do 5% albo do 3 s.
export const alike = (a, b, floor = 3) => Math.abs(a - b) <= Math.max(floor, .05 * Math.max(a, b));
const even = (values, floor) => values.every(value => value !== null) && alike(Math.min(...values), Math.max(...values), floor);

// Dokładny czas jest w tabeli. Nazwa budowy zaokrągla odcinki od minuty do 5 sekund.
export function lengthText(seconds) {
  const value = seconds < 60 ? Math.round(seconds) : Math.round(seconds / 5) * 5;
  return value < 60 ? `${value} s` : value % 60 ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')} min` : `${value / 60} min`;
}

// unit: time albo distance, gdy równe są czasy albo dystanse. mixed: odcinki różnej długości.
export function shapeOf(items, structure) {
  const works = items.filter(x => x.role === 'work'), rests = items.filter(x => x.role === 'rest'), pick = (list, key) => list.map(x => x.values[key].value);
  if (structure.continuous || works.length === 1) return { type: 'continuous', label: 'Bieg ciągły' };
  const times = pick(works, 'seconds'), distances = pick(works, 'distance'), breaks = pick(rests, 'seconds');
  const unit = even(times) ? 'time' : even(distances, 10) ? 'distance' : 'mixed', size = unit === 'mixed' ? null : mean(unit === 'time' ? times : distances);
  const rest = rests.length && even(breaks) ? mean(breaks) : null;
  const length = unit === 'time' ? lengthText(size) : unit === 'distance' ? `${Math.round(size / 10) * 10} m` : '';
  return { type: 'segments', works: works.length, unit, size, rest, label: unit === 'mixed' ? `${works.length} odc. różnej długości` : `${works.length} × ${length}${rest === null ? '' : ` / ${lengthText(rest)}`}` };
}

export function sameShape(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'continuous') return true;
  return a.unit !== 'mixed' && a.unit === b.unit && a.works === b.works && alike(a.size, b.size, a.unit === 'distance' ? 10 : 3) && (a.rest === null ? b.rest === null : b.rest !== null && alike(a.rest, b.rest));
}

// Parts są od najnowszego, więc grupa bierze nazwę od najnowszego treningu, a pierwsza grupa jest domyślna.
export function shapeGroups(parts) {
  const groups = [];
  for (const [index, part] of parts.entries()) {
    if (part.status !== 'confirmed') continue;
    const own = groups.find(group => sameShape(group.shape, part.shape));
    if (own) own.members.push(index); else groups.push({ shape: part.shape, members: [index] });
  }
  return groups;
}
