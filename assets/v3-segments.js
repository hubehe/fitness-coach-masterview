import { num } from './v3-model.js';

// Pomiary jednego odcinka z zapisu FIT. Ta sama reguła działa na serwerze (main-part.ts), więc po zmianie popraw oba miejsca.
// Dłuższy odstęp między próbkami to przerwa w zapisie, a nie czas z ostatnim pomiarem.
const longestStep = 10000, edge = 5000;

export function measureSegment(segment, laps, records) {
  const byLap = segment.lap !== undefined, lap = byLap ? laps[segment.lap] : null, origin = laps[0]?.start ?? records[0]?.t;
  if (byLap ? !lap : segment.from === undefined || segment.to === undefined || origin === undefined) return null;
  const start = lap ? lap.start : origin + segment.from * 1000, end = lap ? lap.end : origin + segment.to * 1000;
  let time = 0, distance = 0, beats = 0, beatTime = 0, steps = 0, stepTime = 0, max = null, first = null, last = null;
  for (let i = 0; i < records.length; i++) {
    const own = records[i];
    if (own.t < start) continue;
    if (own.t >= end) break;
    if (own.h !== null) { max = Math.max(max ?? 0, own.h); first ??= own; last = own; }
    const next = records[i + 1], step = Math.min(next?.t ?? end, end) - own.t;
    if (step > longestStep) continue;
    time += step;
    if (own.h !== null) { beats += own.h * step; beatTime += step; }
    if (own.c !== null) { steps += own.c * step; stepTime += step; }
    if (!next || next.t - own.t > longestStep) continue;
    distance = distance === null || own.d === null || next.d === null ? null : distance + Math.max(0, next.d - own.d) * step / (next.t - own.t);
  }
  const seen = records.length > 0;
  return {
    start, end, seconds: lap ? lap.seconds : time ? time / 1000 : null, invalid: Boolean(lap?.invalid),
    distance: lap ? lap.distance : time ? distance : null,
    hr: lap ? lap.hr : beatTime ? beats / beatTime : null,
    maxHr: lap ? lap.maxHr : max,
    cadence: lap ? lap.cadence : stepTime ? steps / stepTime : null,
    // null: bez próbek nie wiadomo, jaką część czasu obejmuje tętno i zapis.
    hrSeconds: seen ? beatTime / 1000 : null,
    gap: seen ? Math.max(0, (num(lap?.seconds) ?? (end - start) / 1000) - time / 1000) : null,
    hrStart: first && first.t - start <= edge ? first.h : null,
    hrEnd: last && end - last.t <= edge ? last.h : null,
  };
}
