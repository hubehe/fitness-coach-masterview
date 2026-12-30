import { esc, fmt, pace } from './v3-model.js';
import { formatDuration } from './v3-format.js';
import { isFull, measureSegment } from './v3-segments.js';

// Wyniki, które wymagają próbek FIT z jednego treningu. Zawsze w granicach potwierdzonej części głównej.
export const partActivity = row => row.main ? row.main.activity_id : row.a ? String(row.a.garmin_activity_id) : null;

const rangeOf = ({ segments, structure }, row) => {
  const first = segments?.[0]?.measured ?? row.summary?.lap, last = segments?.at(-1)?.measured ?? row.summary?.lap;
  return structure?.continuous && first?.start != null && last?.end != null ? [first.start, last.end] : null;
};

// Dwie połowy tego samego czasu. Przerwa w zapisie albo luka w tętnie daje przyczynę zamiast liczb.
export function halves(part, row, fit) {
  const range = part.status === 'confirmed' && rangeOf(part, row);
  if (!range || !fit?.records?.length) return null;
  const origin = (fit.laps[0]?.start ?? fit.records[0].t), [from, to] = range.map(time => (time - origin) / 1000), middle = (from + to) / 2;
  const both = [[from, middle], [middle, to]].map(([a, b]) => measureSegment({ from: a, to: b }, fit.laps, fit.records));
  if (both.some(half => !half || half.gap + half.paused >= 10)) return { reason: 'W części głównej brakuje fragmentu zapisu, więc nie dzielimy jej na połowy.' };
  // Tempo z raportu jest jedno dla odcinka, więc zegarek nie może pokazać różnicy między połowami.
  const own = part.values.pace.source === 'czas i dystans Garmin' && !part.segments?.some(({ measured }) => measured?.invalid);
  return {
    paceReason: own ? '' : part.environment === 'treadmill' ? 'Na bieżni zegarek tylko szacuje prędkość, więc połowy pokazują samo tętno.' : 'Tempo pochodzi z raportu i dotyczy całego odcinka, więc połowy pokazują samo tętno.',
    values: both.map(half => ({ seconds: half.seconds, pace: own && half.distance > 0 ? half.seconds / (half.distance / 1000) : null, hr: isFull(half.hrSeconds / half.length) ? half.hr : null })),
  };
}

export function halvesView(part, row, fit) {
  const result = halves(part, row, fit);
  if (!result) return '';
  if (result.reason) return `<h3>Dwie połowy części głównej</h3><p class="small">${result.reason}</p>`;
  const rows = result.values.map(({ seconds, pace: value, hr }, i) => `<tr><th scope="row">${['Pierwsza', 'Druga'][i]}</th><td>${esc(formatDuration(seconds))}</td>${
    result.paceReason ? '' : `<td>${esc(pace(value))}</td>`}<td>${hr === null ? '—' : `${fmt(hr)} bpm`}</td></tr>`).join('');
  return `<h3>Dwie połowy części głównej</h3><table class="table halves-table"><thead><tr><td></td><th scope="col">Czas</th>${result.paceReason ? '' : '<th scope="col">Tempo</th>'}<th scope="col">Średnie HR</th></tr></thead><tbody>${rows}</tbody></table>${
    result.paceReason ? `<p class="small">${result.paceReason}</p>` : ''}`;
}
