import { num } from './v3-model.js';

// Kolejność sekcji zależy od rodzaju sesji: najpierw to, co rozstrzyga o ocenie wykonania.
export function detailSections(row) {
  const halves = row.a?.segments?.length || (row.kind === 'match' && row.a) ? ['halves'] : [];
  const sets = row.sets.length || row.group === 'strength' ? ['sets'] : [];
  const lead = row.group === 'strength' ? ['sets', 'record']
    : row.summary?.lap ? ['lap', 'record']
      : row.group === 'speed' && row.fit ? ['fit', 'record'] : ['record'];
  return [...new Set([...lead, ...halves, 'fit', ...sets, 'report'])];
}

// Zapis Garmin nie mówi, której połowy brakuje, więc nie zgadujemy.
export function halvesNote(row) {
  if (row.kind !== 'match') return '';
  const count = row.a?.segments?.length ?? 0;
  if (!count) return 'Dane nie zawierają podziału na połowy. Nie wiadomo, czy zapis obejmuje cały mecz.';
  return count === 1 ? 'W danych jest zapis tylko jednej części meczu. Wyniki mogą nie obejmować całego spotkania.' : '';
}

// Ćwiczenia w kolejności wykonania. Powtórzona nazwa pozostaje jednym ćwiczeniem.
export function recordedExercises(sets) {
  const exercises = new Map();
  for (const set of sets.slice().sort((a, b) => a.exercise_order - b.exercise_order || a.set_number - b.set_number)) {
    if (!exercises.has(set.exercise_name)) exercises.set(set.exercise_name, []);
    exercises.get(set.exercise_name).push(set);
  }
  return [...exercises].map(([name, items]) => {
    const timed = items.some(set => num(set.duration_seconds) !== null);
    return { name, sets: items, timed, repeated: !timed || items.some(set => num(set.repetitions) !== null) };
  });
}

export const lapLength = lap => lap ? Math.max(0, Math.floor((lap.end - lap.start) / 1000)) : 0;

// Wybór okrążenia i fragmentu przechodzi do nowych danych tylko wtedy, gdy to samo okrążenie nadal istnieje.
export function fitSelectionFor(laps, choice, suggested) {
  const kept = choice ? laps.findIndex(lap => lap.start === choice.start && lap.end === choice.end) : -1;
  const index = kept >= 0 ? kept : Math.max(0, suggested ?? laps.findIndex(lap => !lap.invalid));
  const length = lapLength(laps[index]);
  const to = kept >= 0 ? Math.min(choice.to, length) : length;
  return { lap: index, from: kept >= 0 ? Math.min(choice.from, to) : 0, to, lost: Boolean(choice) && kept < 0 };
}

// Odpowiedź bez okrążeń nie daje wyboru do zapamiętania i nie może zatrzymać przejścia do innego widoku.
export function fitChoiceFrom(state) {
  const lap = state?.fit?.laps?.[state.lap];
  return lap ? { id: state.id, from: state.from, to: state.to, start: lap.start, end: lap.end } : null;
}
