import { bestSet, num } from './v3-model.js';
import { basisLabel } from './v3-load.js';
import { formatCount, formatSegmentDuration } from './v3-format.js';

const exact = value => value.toLocaleString('pl-PL', { useGrouping: false, maximumFractionDigits: 3 });
const formats = {
  load_kg: value => `${exact(value)} kg`,
  repetitions: exact,
  duration_seconds: formatSegmentDuration,
  distance_m: value => `${exact(value)} m`,
  rpe: exact,
};
const text = (set, key) => num(set[key]) === null ? null : formats[key](num(set[key]));
export { text as setText };
const recorded = (sets, key) => sets.some(set => num(set[key]) !== null);

// Jedna kolejność w całej aplikacji. Kolumna czasu lub powtórzeń znika tylko wtedy, gdy żadna seria jej nie ma.
export function setColumns(sets) {
  const timed = recorded(sets, 'duration_seconds'), distance = recorded(sets, 'distance_m');
  const unitText = (set, key) => {
    const value = text(set, key);
    return value && /(?:m|s) na stronę/i.test(set.reported_notes ?? '') ? value + '/str.' : value;
  };
  return [
    ['Seria', set => num(set.set_number) === null ? null : exact(num(set.set_number))],
    // Podpis przenosi się do nowego wiersza w całości.
    ['Ciężar', set => [text(set, 'load_kg'), basisLabel(set).replace(' ', '\u00a0')].filter(Boolean).join(' ') || null],
    ...(!timed && !distance || recorded(sets, 'repetitions') ? [['Powt.', set => text(set, 'repetitions')]] : []),
    ...(timed ? [['Czas', set => unitText(set, 'duration_seconds')]] : []),
    ...(distance ? [['Dystans', set => unitText(set, 'distance_m')]] : []),
    ['RPE serii', set => text(set, 'rpe')],
  ].map(([label, value]) => ({ label, value }));
}

// Przy różnych wynikach pokazujemy zakres i wszystkie serie, bez wskazywania najlepszej.
function spread(sets, label, key) {
  const values = sets.map(set => num(set[key])).filter(value => value !== null);
  if (!values.length) return null;
  const low = Math.min(...values), high = Math.max(...values);
  const foot = low !== high ? `Kolejno: ${sets.map(set => text(set, key) ?? '—').join(', ')}`
    : values.length < sets.length ? `Podano w ${values.length} z ${sets.length} serii` : formatCount(sets.length, 'set');
  return { label, value: low === high ? formats[key](low) : `${formats[key](low)} – ${formats[key](high)}`, foot };
}

// Podsumowanie wykonania. Ciężar maksymalny nadal wybiera bestSet, reszta to zapisane wartości.
export function resultSummary(group) {
  const { sets } = group;
  const best = bestSet(group);
  const missingRpe = { label: 'RPE serii', value: '—', foot: 'Nie podano' };
  if (best) {
    // Kilka serii z tym samym ciężarem i powtórzeniami opisujemy razem, bo wybór jednej byłby przypadkowy.
    const equal = sets.filter(set => num(set.load_kg) === num(best.load_kg) && num(set.repetitions) === num(best.repetitions));
    const single = item => item && equal.length === 1 ? { ...item, foot: '' } : item;
    const labels = [...new Set(equal.map(basisLabel))], number = equal.length === 1 ? `Seria nr ${best.set_number}` : `Serie nr ${equal.map(set => set.set_number).join(', ')}`;
    return [
      { label: 'Ostatni ciężar maks.', value: text(best, 'load_kg'), foot: [labels.length === 1 && labels[0], number].filter(Boolean).join(' · ') },
      { label: 'Powtórzenia', value: text(best, 'repetitions'), foot: '' },
      single(spread(equal, 'Czas serii', 'duration_seconds')),
      single(spread(equal, 'RPE serii', 'rpe')) ?? missingRpe,
    ].filter(Boolean);
  }
  const work = [spread(sets, 'Ciężar', 'load_kg'), spread(sets, 'Powtórzenia', 'repetitions'), spread(sets, 'Czas serii', 'duration_seconds'), spread(sets, 'Dystans', 'distance_m')].filter(Boolean);
  return [
    ...(work.length ? work : [{ label: 'Zapisano', value: formatCount(sets.length, 'set'), foot: 'Bez podanych wyników' }]),
    spread(sets, 'RPE serii', 'rpe') ?? missingRpe,
  ];
}
