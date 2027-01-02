import { canonical, exerciseGroups, num } from './v3-model.js';
import { actualLoadText, decimal, unnamedExercise } from './v3-strength.js';
import { sameBasis } from './v3-load.js';

const sessionLimit = 3;

// Osobne wystąpienia i nazwy w jednym treningu zachowują własną numerację serii.
export function reportedBlocks(sets) {
  const blocks = new Map();
  for (const set of sets) {
    const name = String(set.exercise_name ?? '').trim();
    const key = JSON.stringify([set.exercise_order ?? null, name]);
    if (!blocks.has(key)) blocks.set(key, { order: set.exercise_order ?? 0, name, sets: [] });
    blocks.get(key).sets.push(set);
  }
  return [...blocks.values()].sort((a, b) => a.order - b.order);
}

// Ostatnie wykonania nie są porównaniem. Metodologia compareExercise pozostaje osobno.
export function exerciseHistory(title, rows, before) {
  if (!title || title === unnamedExercise) return null;
  const name = canonical(title);
  const earlier = rows.filter(row => row.date && row.date < before);
  const reports = new Set();
  const sessions = (exerciseGroups(earlier).get(name) ?? []).filter(({ row }) => {
    // Kilka aktywności Garmin może wskazywać ten sam raport.
    const id = String(row.s?.id ?? row.key);
    return !reports.has(id) && reports.add(id);
  }).slice(0, sessionLimit).map(({ row, sets }) => ({
    date: row.date, garmin: Boolean(row.a), blocks: reportedBlocks(sets),
  }));
  const partial = earlier.some(row => row.status === 'partial' && row.sets.some(set => canonical(set.exercise_name) === name));
  return { title, sessions, partial };
}

const fields = { reps: 'repetitions', time: 'duration_seconds', distance: 'distance_m' };
const sideKey = side => side.toLowerCase().trim().replace(/^\/\s*/, 'na ').replace(/str\.$/, 'stronę');

// Kopia jest propozycją z ostatniego pełnego wykonania tej samej wersji ćwiczenia.
export function priorTrainingSet(history, exercise, set) {
  const latest = history?.sessions[0];
  const block = latest?.blocks.length === 1 ? latest.blocks[0] : null;
  if (!block || block.name !== exercise || set.type === 'warmup' || set.extra) return null;
  if (block.sets.some(row => /rozgrzewk/i.test(row.reported_notes ?? ''))) return null;
  const matching = block.sets.filter(row => Number(row.set_number) === set.number);
  if (matching.length !== 1) return null;
  const [before] = matching, measured = fields[set.work.kind], work = num(before[measured]);
  const notes = String(before.reported_notes ?? '').toLowerCase();
  if (work === null || work <= 0 || /seria dodatkowa/i.test(notes) ||
      Object.values(fields).some(field => field !== measured && num(before[field]) !== null)) return null;
  const side = sideKey(set.work.side);
  const marker = notes.match(/(?:powt\.|s|m)(?:\s*\/\s*str\.|\s+na\s+(?:(?:jedn|każd)\p{L}+\s+)?(?:nogę|rękę|stronę))/iu);
  if ((marker ? sideKey(marker[0].replace(/^(?:powt\.|s|m)/u, '')) : '') !== side) return null;
  const load = num(before.load_kg);
  const currentLoad = set.load;
  if (!currentLoad && load === null && !notes.trim()) return { date:latest.date, values:{work:decimal(work)} };
  if (currentLoad?.kind === 'bodyweight' && load === null && /^(?:masa własna|masa własnego ciała)(?:;|$)/i.test(notes)) {
    return { date:latest.date, values:{work:decimal(work),bodyweight:true} };
  }
  if (load === null || !['external','added'].includes(currentLoad?.kind) || currentLoad.unit.toLowerCase() !== 'kg' ||
      !sameBasis(before, { load_kg:load, reported_notes:actualLoadText(currentLoad,{load}) })) return null;
  return { date:latest.date, values:{load:decimal(load),work:decimal(work)} };
}
