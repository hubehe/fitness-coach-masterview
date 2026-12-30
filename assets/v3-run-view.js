import { esc, fmt, num, pace } from './v3-model.js';
import { formatDuration } from './v3-format.js';
import { briefSource, environments, mainPart, partGaps, partReasons, trendCoverage } from './v3-main-part.js';

const km = value => `${fmt(value / 1000, 2)} km`, bpm = value => `${fmt(value)} bpm`;
// Tempo części głównej pokazują tylko te funkcje, więc szczegóły, karta, tabela i wykres mają tę samą liczbę.
export function partMetrics({ values }) {
  const split = text => text === '—' ? [text, ''] : [text.slice(0, text.lastIndexOf(' ')), text.slice(text.lastIndexOf(' ') + 1)];
  return [['Czas', formatDuration(values.seconds.value), ''], ['Dystans', ...split(shown(values.distance, km))], ['Tempo', shown(values.pace, pace), ''], ['Średnie HR', ...split(shown(values.hr, bpm))]];
}

// Każdy odcinek osobno, a przerwy poza sumą. Wartości mają to samo pochodzenie co w podsumowaniu.
export function segmentsTable({ segments, rest, correctedWhole }) {
  if (!(segments?.length > 1)) return '';
  let work = 0;
  const rows = segments.map(({ role, name, values, incline_pct: incline }) => `<tr${role === 'rest' ? ' class="rest"' : ''}><th scope="row">${role === 'work' ? `Odcinek ${++work}` : 'Przerwa'}<small>${esc(name)}${num(incline) === null ? '' : `, nachylenie ${fmt(incline, 1)}%`}</small></th>${
    cell('Czas', esc(shown(values.seconds, formatDuration)))}${cell('Dystans', esc(shown(values.distance, km)))}${cell('Tempo', esc(shown(values.pace, pace)))}${cell('Średnie HR', esc(shown(values.hr, bpm)))}</tr>`);
  return `<table class="table run-table segment-table"><thead><tr>${['Odcinek', 'Czas', 'Dystans', 'Tempo', 'Średnie HR'].map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${
    rest ? `<p class="small">Przerwy trwały ${esc(shown(rest.seconds, formatDuration))} i nie wchodzą do czasu, dystansu, tempa ani tętna części głównej.</p>` : ''}${
    correctedWhole ? '<p class="small">Korekta z raportu dotyczy całej części głównej. Pojedyncze odcinki mają wartości z zegarka.</p>' : ''}`;
}

export const gapNotes = part => partGaps(part).map(text => `<p class="small warn">${esc(text)}</p>`).join('');

// Korekta nie ukrywa pomiaru zegarka.
export function watchNote({ values, original }) {
  if (!original) return '';
  const texts = [['distance', km], ['pace', pace], ['hr', bpm]].filter(([key]) => values[key].value !== original[key].value).map(([key, text]) => shown(original[key], text));
  return `<p class="small watch-note">Wartości poprawiono na podstawie raportu. Zegarek zapisał: ${esc(texts.join(', '))}.</p>`;
}

const cell = (label, text) => `<td data-label="${label}">${text}</td>`;
export const shown = ({ value }, text) => num(value) === null ? '—' : text(value);

// Punkt wykresu istnieje tylko dla potwierdzonej części głównej. Brak pomiaru zostaje przerwą, a nie zerem.
export function trendPoints(runs, meta, { metric, href }) {
  return runs.map(run => ({ run, part: mainPart(run, meta) })).filter(({ part }) => part.status === 'confirmed').map(({ run, part }) => ({
    key: run.key, date: run.date, href: href(run), y: part.values[metric].value,
    mark: part.environment, source: `${part.name} · ${briefSource(part)}`, about: `${run.name} · ${environments[part.environment]}`,
  }));
}

// Podpisane kształty, więc środowiska nie rozróżnia sam kolor. Legenda pokazuje tylko obecne na wykresie.
export const markOf = environment => `<i class="env-mark ${environment}" aria-hidden="true"></i>`;
export function environmentLegend(points) {
  const used = Object.keys(environments).filter(key => points.some(point => point.mark === key && num(point.y) !== null));
  return used.length ? `<p class="legend marks">${used.map(key => `<span>${markOf(key)} ${environments[key]}</span>`).join('')}</p>` : '';
}

// Ile treningów jest w trendzie i dlaczego pozostałych w nim nie ma. Żaden trening nie znika z listy.
export function coverageText(runs, meta) {
  const { total, included, excluded } = trendCoverage(runs, meta);
  if (!total) return '';
  return `<p class="small run-coverage">W trendzie: <strong>${fmt(included)} z ${fmt(total)}</strong> pobranych treningów.${excluded.length ?
    ` Pominięte: ${excluded.map(([reason, count]) => `${esc(partReasons[reason][0])} (${fmt(count)})`).join(', ')}.` : ''}</p>${meta.capabilities?.main_parts === 0 ? '<p class="small warn">Nie udało się odczytać zakresów potwierdzonych w raportach, więc część treningów może być pominięta.</p>' : ''}`;
}

// Runs są od najnowszego. Trening bez potwierdzonej części głównej ma wiersz z przyczyną zamiast liczb.
export function historyTable(runs, meta, { link }) {
  const rows = runs.map(run => {
    const part = mainPart(run, meta), { values } = part;
    const head = `<th scope="row">${link(run)}<small>${markOf(part.environment)} ${environments[part.environment]}</small>${part.name ? `<small>${esc(part.name)}</small>` : ''}</th>`;
    if (part.status !== 'confirmed') return `<tr>${head}<td class="run-out" colspan="5">Poza trendem: ${esc(partReasons[part.reason][0])}</td></tr>`;
    return `<tr>${head}${cell('Czas', esc(shown(values.seconds, formatDuration)))}${cell('Dystans', esc(shown(values.distance, km)))}${
      cell('Tempo', esc(shown(values.pace, pace)))}${cell('Średnie HR', esc(shown(values.hr, bpm)))}<td class="run-source">${esc(briefSource(part))}${partGaps(part).length ? '<small class="warn">Niepełny pomiar</small>' : ''}</td></tr>`;
  });
  return `<table class="table run-table"><thead><tr>${['Trening', 'Czas', 'Dystans', 'Tempo', 'Średnie HR', 'Źródło'].map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
