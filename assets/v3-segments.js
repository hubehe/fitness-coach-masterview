import { num } from './v3-model.js';

// Pomiary jednego odcinka z zapisu FIT. Ta sama reguła działa na serwerze (main-part.ts), więc po zmianie popraw oba miejsca.
// Dłuższy odstęp między próbkami to przerwa w zapisie, a nie czas z ostatnim pomiarem. Gdy dystans w niej stoi, zegarek był zatrzymany.
const longestStep = 10000, edge = 5000, standing = .5, dense = 2000;
// Tyle czasu odcinka musi leżeć między próbkami z jego wnętrza, żeby podać dystans i tempo.
export const fullShare = .98;
export const isFull = share => share !== null && share !== undefined && share >= fullShare - 1e-9;

export function measureSegment(segment, laps, records) {
  const byLap = segment.lap !== undefined, lap = byLap ? laps[segment.lap] : null, origin = laps[0]?.start ?? records[0]?.t;
  if (byLap ? !lap : segment.from === undefined || segment.to === undefined || origin === undefined) return null;
  const start = lap ? lap.start : origin + segment.from * 1000, end = lap ? lap.end : origin + segment.to * 1000;
  let time = 0, inside = 0, paused = 0, distance = 0, beats = 0, beatTime = 0, steps = 0, stepTime = 0, max = null, first = null, last = null;
  for (let i = 0; i < records.length; i++) {
    const own = records[i], next = records[i + 1];
    if (own.t >= end) break;
    if (own.t >= start && own.h !== null) { max = Math.max(max ?? 0, own.h); first ??= own; last = own; }
    // Czas i dystans istnieją tylko między dwiema próbkami. Ostatnia próbka nie mówi, co było po niej.
    if (!next || next.t <= start || next.t <= own.t) continue;
    const span = next.t - own.t, step = Math.min(next.t, end) - Math.max(own.t, start), gain = own.d === null || next.d === null ? null : Math.max(0, next.d - own.d);
    if (span > longestStep) {
      if (gain !== null && gain / (span / 1000) < standing) paused += step;
      continue;
    }
    time += step;
    // Przy zapisie co sekundę granica między próbkami jest pewna. Przy rzadszym nie wiadomo, kiedy zmieniła się prędkość.
    if (step === span || span <= dense) inside += step;
    distance = distance === null || gain === null ? null : distance + gain * step / span;
    // Pomiar sprzed początku należy do poprzedniej fazy, więc nie daje ani tętna, ani czasu jego pomiaru. Po końcu żaden nie jest czytany.
    if (own.t < start) continue;
    if (own.h !== null) { beats += own.h * step; beatTime += step; }
    if (own.c !== null) { steps += own.c * step; stepTime += step; }
  }
  // Zegarek podaje czas pracy każdego okrążenia. Gdy nie wynika z niego zatrzymanie, stojący dystans jest zwykłym brakiem danych.
  const near = laps.filter(x => x.end > start && x.start < end);
  if (near.length && near.every(x => num(x.seconds) !== null)) paused = Math.min(paused, near.reduce((sum, x) => sum + Math.max(0, x.end - x.start - x.seconds * 1000), 0));
  // length to pełny czas odcinka bez zatrzymań, także tam, gdzie brakuje próbek. Od niego liczymy pokrycie tętna.
  // Dystans z części odcinka przy czasie całości dałby fałszywe tempo. Dlatego oba pochodzą z tego samego czasu albo dystansu nie ma.
  const seen = records.length > 0, length = num(lap?.seconds) ?? (end - start - paused) / 1000, covered = inside / 1000 >= fullShare * length - 1e-9;
  return {
    start, end, seconds: lap ? lap.seconds : !time ? null : covered ? time / 1000 : length, length, invalid: Boolean(lap?.invalid),
    distance: lap ? lap.distance : time && covered ? distance : null, complete: Boolean(lap) || time > 0 && covered && distance !== null,
    hr: lap ? lap.hr : beatTime ? beats / beatTime : null,
    maxHr: lap ? lap.maxHr : max,
    cadence: lap ? lap.cadence : stepTime ? steps / stepTime : null,
    // null: bez próbek nie wiadomo, jaką część czasu obejmuje tętno i zapis.
    hrSeconds: seen ? beatTime / 1000 : null,
    gap: seen ? Math.max(0, length - time / 1000) : null, paused: seen ? paused / 1000 : null,
    hrStart: first && first.t - start <= edge ? first.h : null,
    hrEnd: last && end - last.t <= edge ? last.h : null,
  };
}
