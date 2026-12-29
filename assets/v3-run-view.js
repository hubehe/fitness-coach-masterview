import { esc, fmt, num, pace } from './v3-model.js';
import { formatDuration } from './v3-format.js';
import { briefSource, mainPart, partReasons, trendCoverage } from './v3-main-part.js';

const km = value => `${fmt(value / 1000, 2)} km`, bpm = value => `${fmt(value)} bpm`;
export const shown = ({ value }, text) => num(value) === null ? '—' : text(value);

// Punkt wykresu istnieje tylko dla potwierdzonej części głównej. Brak pomiaru zostaje przerwą, a nie zerem.
export function trendPoints(runs, meta, { metric, href }) {
  return runs.map(run => ({ run, part: mainPart(run, meta) })).filter(({ part }) => part.status === 'confirmed').map(({ run, part }) => ({
    key: run.key, date: run.date, href: href(run), y: part.values[metric].value,
    source: `${part.name} · ${briefSource(part)}`,
  }));
}

// Ile treningów jest w trendzie i dlaczego pozostałych w nim nie ma. Żaden trening nie znika z listy.
export function coverageText(runs, meta) {
  const { total, included, excluded } = trendCoverage(runs, meta);
  if (!total) return '';
  return `<p class="small run-coverage">W trendzie: <strong>${fmt(included)} z ${fmt(total)}</strong> pobranych treningów.${excluded.length ?
    ` Pominięte: ${excluded.map(([reason, count]) => `${esc(partReasons[reason][0])} (${fmt(count)})`).join(', ')}.` : ''}</p>`;
}

const cell = (label, text) => `<td data-label="${label}">${text}</td>`;

// Runs są od najnowszego. Trening bez potwierdzonej części głównej ma wiersz z przyczyną zamiast liczb.
export function historyTable(runs, meta, { link }) {
  const rows = runs.map(run => {
    const part = mainPart(run, meta), { values } = part;
    const head = `<th scope="row">${link(run)}${part.name ? `<small>${esc(part.name)}</small>` : ''}</th>`;
    if (part.status !== 'confirmed') return `<tr>${head}<td class="run-out" colspan="5">Poza trendem: ${esc(partReasons[part.reason][0])}</td></tr>`;
    return `<tr>${head}${cell('Czas', esc(shown(values.seconds, formatDuration)))}${cell('Dystans', esc(shown(values.distance, km)))}${
      cell('Tempo', esc(shown(values.pace, pace)))}${cell('Średnie HR', esc(shown(values.hr, bpm)))}<td class="run-source">${esc(briefSource(part))}</td></tr>`;
  });
  return `<table class="table run-table"><thead><tr>${['Trening', 'Czas', 'Dystans', 'Tempo', 'Średnie HR', 'Źródło'].map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
