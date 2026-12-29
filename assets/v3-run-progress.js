import { num } from './v3-model.js';
import { newestFirst } from './v3-running.js';
import { mainPart } from './v3-main-part.js';

// Cztery analizy według zapisanego rodzaju treningu, nigdy według samego tętna.
export const runViews = [['recovery', 'Regeneracja'], ['easy', 'Baza tlenowa'], ['tempo', 'Tempo'], ['intervals', 'Interwały']];
export const runDefaults = 'easy';
const many = { recovery: 'biegów regeneracyjnych', easy: 'spokojnych biegów', tempo: 'biegów tempowych', intervals: 'treningów interwałowych' };
export const runsMany = view => many[view];

const performed = row => row.group === 'endurance' && ['completed', 'partial'].includes(row.status);
export const runsOf = (rows, view) => newestFirst(rows.filter(row => performed(row) && row.kind === view));

// Ostatni trening rodzaju oraz wcześniejszy, który ma potwierdzoną część główną, gdy ostatni jej nie ma.
export function latestRun(runs, meta) {
  const run = runs[0] ?? null, confirmed = row => mainPart(row, meta).status === 'confirmed';
  return { run, part: run && mainPart(run, meta), analyzed: run && !confirmed(run) ? runs.find(confirmed) ?? null : null };
}

// Bez zbędnego zera po przecinku: 3, ale 6,5.
export const rpeText = value => num(value) === null ? '—' : num(value).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
