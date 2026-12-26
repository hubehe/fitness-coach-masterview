import { canonical, exerciseGroups } from './v3-model.js';
import { unnamedExercise } from './v3-strength.js';

// Limity pobierania po stronie API. Po ich osiągnięciu historia może być niepełna.
const reportLimit = 150;
const setLimit = 1000;
const sessionLimit = 3;

export function historyIncomplete({ sessions = [], sets = [] }) {
  if (sessions.length >= reportLimit || sets.length >= setLimit) return true;
  // Serie bez swojego raportu również oznaczają niepełne pobranie.
  const known = new Set(sessions.map(session => String(session.id)));
  return sets.some(set => !known.has(String(set.session_id)));
}

// Osobne wystąpienia i nazwy w jednym treningu zachowują własną numerację serii.
function reportedBlocks(sets) {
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
