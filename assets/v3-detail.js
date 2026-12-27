import { missingParts } from './v3-model.js';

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
export function partNames(row) {
  const count = row.a?.segments?.length ?? 0;
  const name = missingParts(row.a) ? 'Dostępna część' : row.group === 'match' && count === 2 ? 'Połowa' : 'Część';
  return Array.from({ length: count }, (_, i) => count === 1 ? name : `${name} ${i + 1}`);
}

// Zapisy, z których można czytać FIT. Każdy dotyczy tylko swojej części, nigdy całego meczu.
export function fitParts(row) {
  const parts = row.a?.segments?.length ? row.a.segments : row.a ? [row.a] : [], names = partNames(row);
  return parts.map((part, i) => {
    const id = String(part.garmin_activity_id);
    return { id, name: names[i] ?? '', started: part.started_at_utc, fit: row.fitIds.includes(id) };
  });
}

// Wybrana część zostaje także bez FIT, bo wtedy trzeba pokazać brak. Domyślnie pierwsza z FIT.
export function fitPartFor(row, chosen) {
  const parts = fitParts(row);
  return parts.find(({ id }) => id === chosen) ?? parts.find(({ fit }) => fit) ?? parts[0] ?? null;
}

export function halvesNote(row) {
  const count = row.a?.segments?.length ?? 0, missing = missingParts(row.a);
  if (missing) return `W danych ${count === 1 ? 'jest tylko 1' : `są tylko ${count}`} z ${count + missing} części. Nie wiadomo, której brakuje, więc nie ma wyniku całości.`;
  return row.kind === 'match' && !count ? 'Dane nie zawierają podziału na połowy. Nie wiadomo, czy zapis obejmuje cały mecz.' : '';
}

// Ćwiczenia w kolejności wykonania. Powtórzona nazwa pozostaje jednym ćwiczeniem.
export function recordedExercises(sets) {
  const exercises = new Map();
  for (const set of sets.slice().sort((a, b) => a.exercise_order - b.exercise_order || a.set_number - b.set_number)) {
    if (!exercises.has(set.exercise_name)) exercises.set(set.exercise_name, []);
    exercises.get(set.exercise_name).push(set);
  }
  return [...exercises].map(([name, sets]) => ({ name, sets }));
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
