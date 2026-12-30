// Budowa treningu: ile odcinków pracy, jak długich i z jaką przerwą. Tylko podobna budowa daje wspólny wykres.
const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
// 7:02 i 6:58 to ten sam odcinek, a 15 i 18 sekund już nie. Różnica do 5%, bez stałego zapasu dla krótkich odcinków.
export const alike = (a, b) => Math.abs(a - b) <= .05 * Math.max(a, b) + 1e-9;
const even = values => values.every(value => value !== null) && alike(Math.min(...values), Math.max(...values));
const spread = values => (Math.max(...values) - Math.min(...values)) / Math.max(...values);

// Przerwy między odcinkami. known: opisano każdą. meters: przerwa odmierzana dystansem, czyli równiejsza w metrach niż w sekundach.
function breaksOf(items, { gaps }) {
  const rests = items.filter(x => x.role === 'rest'), works = items.length - rests.length, times = rests.map(x => x.values.seconds.value), distances = rests.map(x => x.values.distance.value);
  if (gaps || rests.length < works - 1 || times.includes(null)) return { known: false, seconds: null, meters: null };
  const byDistance = even(distances) && Math.min(...distances) > 0 && spread(distances) <= spread(times);
  return { known: true, seconds: even(times) ? mean(times) : null, meters: byDistance ? mean(distances) : null };
}

// Dokładny czas jest w tabeli. Nazwa budowy zaokrągla odcinki od minuty do 5 sekund.
export function lengthText(seconds) {
  const value = seconds < 60 ? Math.round(seconds) : Math.round(seconds / 5) * 5;
  return value < 60 ? `${value} s` : value % 60 ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')} min` : `${value / 60} min`;
}

// unit: time albo distance, gdy równe są czasy albo dystanse. mixed: odcinki różnej długości.
export function shapeOf(items, structure) {
  const works = items.filter(x => x.role === 'work'), pick = (list, key) => list.map(x => x.values[key].value);
  if (structure.continuous || works.length === 1) return { type: 'continuous', label: 'Bieg ciągły' };
  const times = pick(works, 'seconds'), distances = pick(works, 'distance'), { known, seconds: rest, meters } = breaksOf(items, structure);
  const unit = even(times) ? 'time' : even(distances) ? 'distance' : 'mixed', size = unit === 'mixed' ? null : mean(unit === 'time' ? times : distances);
  const length = unit === 'time' ? lengthText(size) : unit === 'distance' ? `${Math.round(size / 10) * 10} m` : '';
  const pause = !known ? ', brak danych o przerwach' : rest !== null ? ` / ${lengthText(rest)}` : meters !== null && unit === 'distance' ? ` / ${Math.round(meters)} m` : ', różne przerwy';
  // Trening o nierównych odcinkach albo przerwach da się otworzyć, ale nie łączymy go z żadnym innym.
  return { type: 'segments', works: works.length, unit, size, rest, meters, comparable: known && (unit === 'time' ? rest !== null : unit === 'distance' && (rest !== null || meters !== null)),
    label: unit === 'mixed' ? `${works.length} odc. różnej długości` : `${works.length} × ${length}${pause}` };
}

export function sameShape(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  if (a === b || a.type === 'continuous') return true;
  if (!a.comparable || !b.comparable || a.unit !== b.unit || a.works !== b.works || !alike(a.size, b.size)) return false;
  // Czas i dystans przerwy porównujemy tam, gdzie oba treningi go mają. Musi się zgadzać każdy z nich i co najmniej jeden.
  const both = ['rest', 'meters'].filter(key => a[key] !== null && b[key] !== null);
  return both.length > 0 && both.every(key => alike(a[key], b[key]));
}

// Parts są od najnowszego, więc grupa bierze nazwę od najnowszego treningu, a pierwsza grupa jest domyślna.
export function shapeGroups(parts) {
  const groups = [];
  for (const [index, part] of parts.entries()) {
    if (part.status !== 'confirmed') continue;
    const own = groups.find(group => sameShape(group.shape, part.shape));
    if (own) own.members.push(index); else groups.push({ shape: part.shape, label: part.shape.label, members: [index] });
  }
  // Ta sama nazwa przy innym dystansie przerw wymaga dopisania metrów.
  for (const group of groups) if (group.shape.meters && group.shape.rest !== null && groups.some(x => x !== group && x.shape.label === group.shape.label)) group.label += `, ${Math.round(group.shape.meters)} m`;
  return groups;
}
