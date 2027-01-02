import { esc, fmt, num, pace } from './v3-model.js';
import { formatDuration, sessionStatusLabel } from './v3-format.js';
import { rpeText } from './v3-run-progress.js';
import { columnChart } from './v3-chart.js';
import { alike } from './v3-run-structure.js';
import { briefSource, environments, fullHr, hrLimit, mainPart, partGaps, partReasons, trendCoverage } from './v3-main-part.js';

const hrCell = hr => `${esc(shown(hr, bpm))}${hrLimit(hr) && `<small class="warn">${hrLimit(hr)}</small>`}`;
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
    cell('Czas', esc(shown(values.seconds, formatDuration)))}${cell('Dystans', esc(shown(values.distance, km)))}${cell('Tempo', esc(shown(values.pace, pace)))}${cell('Średnie HR', hrCell(values.hr))}${cell('Maks. HR', esc(shown(values.maxHr, bpm)))}</tr>`);
  return `<table class="table run-table segment-table"><thead><tr>${['Odcinek', 'Czas', 'Dystans', 'Tempo', 'Średnie HR', 'Maks. HR'].map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${
    rest ? `<p class="small">Przerwy trwały ${esc(shown(rest.seconds, formatDuration))} i nie wchodzą do czasu, dystansu, tempa ani tętna części głównej.</p>` : ''}${
    correctedWhole ? '<p class="small">Korekta z raportu dotyczy całej części głównej. Pojedyncze odcinki mają wartości z zegarka.</p>' : ''}`;
}

// Tempo i tętno kolejnych odcinków pracy. Przerw na wykresie nie ma, więc numery są numerami odcinków.
export function segmentCharts({ segments, environment }) {
  const works = segments?.filter(x => x.role === 'work') ?? [];
  if (works.length < 2) return '';
  const chart = (key, title, options) => `<div><h3>${title}</h3>${columnChart(works.map(({ values }, i) => ({ name: `Odcinek ${i + 1}`, mark: i + 1, value: key === 'hr' && !fullHr(values.hr) ? null : num(values[key].value), reason: key === 'hr' && values.hr.value !== null ? 'niepełny pomiar' : 'brak pomiaru' })), { label: `${title} w odcinkach pracy`, axis: 'Numer odcinka', ...options })}</div>`;
  return `<div class="run-trends segment-charts">${chart('pace', 'Tempo odcinków', { text: pace, unit: 'pace', caption: 'min/km', reverse: true, note: 'Wyżej znaczy szybciej.' })}${
    chart('hr', 'Średnie HR odcinków', { text: bpm, unit: 'bpm', caption: 'bpm' })}</div>${
    environment === 'treadmill' && works.some(x => x.values.pace.origin === 'estimated') ? '<p class="small">Tempo na bieżni to szacunek zegarka.</p>' : ''}`;
}

// Sama różnica liczb między pierwszym a ostatnim odcinkiem, tylko przy tej samej długości i tym samym źródle.
export function firstToLast({ segments }) {
  const works = segments?.filter(x => x.role === 'work') ?? [], first = works[0]?.values, last = works.at(-1)?.values;
  if (works.length < 2) return '';
  const same = key => first[key].value !== null && last[key].value !== null && alike(first[key].value, last[key].value);
  if (!same('seconds') && !same('distance')) return '<p class="small">Pierwszy i ostatni odcinek mają różną długość, więc nie podajemy różnicy między nimi.</p>';
  const difference = (key, unit) => {
    if (first[key].value === null || last[key].value === null || first[key].source !== last[key].source || key === 'hr' && !(fullHr(first.hr) && fullHr(last.hr))) return null;
    const value = Math.round(last[key].value) - Math.round(first[key].value);
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmt(Math.abs(value))} ${unit}`;
  };
  const texts = [['Tempo', difference('pace', 's/km')], ['Średnie HR', difference('hr', 'bpm')]].filter(([, text]) => text);
  return texts.length ? `<p class="first-last"><strong>Ostatni odcinek wobec pierwszego:</strong> ${texts.map(([name, text]) => `${name} ${text}`).join(' · ')}. <span class="small">Plus przy tempie oznacza wolniej. To różnica liczb, a nie ocena.</span></p>` : '';
}

export const gapNotes = part => partGaps(part).map(text => `<p class="small warn">${esc(text)}</p>`).join('');

// Korekta nie ukrywa pomiaru zegarka.
export function watchNote({ values, original }) {
  if (!original) return '';
  const texts = [['distance', km], ['pace', pace], ['hr', bpm]].filter(([key]) => values[key].value !== original[key].value).map(([key, text]) => shown(original[key], text));
  return `<p class="small watch-note">Wartości poprawiono na podstawie raportu. Zegarek zapisał: ${esc(texts.join(', '))}.</p>`;
}

const cell = (label, text) => `<td data-label="${label}">${text}</td>`;
// Najpierw to, co ważne w danym rodzaju: w Regeneracji czas i tętno, a tempo na końcu, bo nie jest celem.
const orders = {
  recovery: ['Czas', 'Średnie HR', 'RPE sesji', 'Tempo', 'Dystans'],
  easy: ['Tempo', 'Średnie HR', 'Czas', 'RPE sesji', 'Dystans'],
  tempo: ['Tempo', 'Średnie HR', 'Odcinki', 'Czas pracy', 'Dystans', 'RPE sesji'], intervals: ['Tempo', 'Średnie HR', 'Odcinki', 'Czas pracy', 'Dystans', 'RPE sesji'] };
export function runHeadline(part, rpe, view) {
  if (part.status !== 'confirmed') return '';
  const { pace, distance, hr } = part.values;
  const treadmill = part.environment === 'treadmill' && pace.value !== null &&
    ['raport', 'dystans z raportu'].includes(pace.source);
  const source = treadmill ? ['Tempo z raportu bieżni', hr.origin === 'measured' && 'HR z FIT',
    distance.origin === 'estimated' && 'Dystans szacowany'].filter(Boolean).join(' · ') : '';
  const metrics = summaryMetrics(part, rpe, view).map(([name,value,unit]) =>
    `<div><small>${name}</small><strong>${name === 'Średnie HR' && !fullHr(hr) ? '—' : esc([value, unit].filter(Boolean).join(' '))}</strong></div>`);
  return `<div class="readout run-readout">${metrics.join('')}</div>${source ? `<p>${source}</p>` : ''}`;
}

export function summaryMetrics(part, rpe, view) {
  const all = [...partMetrics(part), ['RPE sesji', rpeText(rpe), num(rpe) === null ? '' : '/ 10'], ['Czas pracy', formatDuration(part.values.seconds.value), ''], ['Odcinki', String(part.structure?.works ?? 1), '']];
  return orders[view]?.map(name => all.find(([label]) => label === name)) ?? all;
}

// Wykresy jednego widoku mają tę samą oś dat i wspólny wybór treningu.
export const trendCharts = {
  recovery: [['hr', 'Średnie HR', { unit: 'bpm' }], ['minutes', 'Czas części głównej', { unit: 'min' }]],
  easy: [['pace', 'Tempo', { unit: 'pace', reverse: true }], ['hr', 'Średnie HR', { unit: 'bpm' }], ['minutes', 'Czas części głównej', { unit: 'min' }]],
  tempo: [['pace', 'Tempo', { unit: 'pace', reverse: true }], ['hr', 'Średnie HR', { unit: 'bpm' }]],
  intervals: [['pace', 'Tempo pracy', { unit: 'pace', reverse: true }], ['hr', 'Średnie HR pracy', { unit: 'bpm' }]],
};

export const shown = ({ value }, text) => num(value) === null ? '—' : text(value);

// Punkt wykresu istnieje tylko dla potwierdzonej części głównej. Brak pomiaru zostaje przerwą, a nie zerem.
export function trendPoints(runs, meta, { metric, href }) {
  return runs.map(run => ({ run, part: mainPart(run, meta) })).filter(({ part }) => part.status === 'confirmed').map(({ run, part }) => ({
    key: run.key, date: run.date, href: href(run), y: metric === 'minutes' ? num(part.values.seconds.value) === null ? null : part.values.seconds.value / 60
      : metric !== 'hr' ? part.values[metric].value : fullHr(part.values.hr) ? Math.round(part.values.hr.value) : null,
    missing: metric === 'hr' && hrLimit(part.values.hr) ? `niepełny pomiar (${hrLimit(part.values.hr)})` : undefined, mark: part.environment, source: `${part.name} · ${briefSource(part)}`, about: `${run.name} · ${environments[part.environment]}`,
  }));
}

// Podpisane kształty, więc środowiska nie rozróżnia sam kolor. Legenda pokazuje tylko obecne na wykresie.
export const markOf = environment => `<i class="env-mark ${environment}" aria-hidden="true"></i>`;
export function environmentLegend(points) {
  const used = Object.keys(environments).filter(key => points.some(point => point.mark === key && num(point.y) !== null));
  return used.length ? `<p class="legend marks">${used.map(key => `<span>${markOf(key)} ${environments[key]}</span>`).join('')}</p>` : '';
}

// Ile treningów pobrano, ile ma pewny zakres i ile punktów widać na każdym wykresie. charts: [nazwa, liczba], grouped: treningi w wybranej budowie.
export function coverageText(runs, meta, { charts = [], grouped = null } = {}) {
  const { total, included, excluded } = trendCoverage(runs, meta);
  if (!total) return '';
  const partial = runs.map(run => mainPart(run, meta)).filter(part => part.status === 'confirmed' && hrLimit(part.values.hr)).length;
  const reasons = [...excluded.map(([reason, count]) => [partReasons[reason][0], count, partReasons[reason][1]]),
    ...(partial ? [['niepełny pomiar tętna', partial, 'Tętno obejmuje mniej niż 98% czasu albo nie wiadomo, jaką jego część. Brakuje tylko punktu tętna, a pozostałe wyniki zostają.']] : [])];
  return `<p class="small run-coverage">Pobrane treningi: <strong>${fmt(total)}</strong>. Z potwierdzoną częścią główną: <strong>${fmt(included)}</strong>.${grouped === null ? '' : ` W wybranej budowie: <strong>${fmt(grouped)}</strong>.`}${
    charts.length ? ` Punkty na wykresach: ${charts.map(([name, count]) => `${esc(name.toLowerCase().replace(' hr', ' HR'))} ${fmt(count)}`).join(', ')}.` : ''}</p>${
    reasons.length ? `<details class="original run-reasons" data-view-key="run-reasons"><summary>Czego nie ma na wykresach i dlaczego</summary><ul>${reasons.map(([name, count, text]) =>
      `<li><strong>${esc(name)} (${fmt(count)})</strong> ${esc(text)}</li>`).join('')}</ul></details>` : ''}${
    meta.capabilities?.main_parts === 0 ? '<p class="small warn">Nie udało się odczytać zakresów potwierdzonych w raportach, więc część treningów może być pominięta.</p>' : ''}`;
}

// Runs są od najnowszego. Trening bez potwierdzonej części głównej ma wiersz z przyczyną zamiast liczb.
export function historyTable(runs, meta, { link, nameOf = run => run.name }) {
  const rows = runs.map(run => {
    const part = mainPart(run, meta), { values } = part;
    const head = `<th scope="row">${link(run)}<small>${esc(nameOf(run))}${run.status === 'partial' ? ` · ${esc(sessionStatusLabel('partial'))}` : ''}</small><small>${markOf(part.environment)} ${[environments[part.environment], part.name].filter(Boolean).map(esc).join(' · ')}</small></th>`;
    if (part.status !== 'confirmed') return `<tr>${head}<td class="run-out" colspan="6">Poza trendem: ${esc(partReasons[part.reason][0])}</td></tr>`;
    return `<tr>${head}${cell('Czas', esc(shown(values.seconds, formatDuration)))}${cell('Dystans', esc(shown(values.distance, km)))}${
      cell('Tempo', esc(shown(values.pace, pace)))}${cell('Średnie HR', hrCell(values.hr))}${cell('RPE sesji', esc(rpeText(run.rpe)))}<td class="run-source">${esc(briefSource(part))}${partGaps(part).length ? '<small class="warn">Niepełny pomiar</small>' : ''}</td></tr>`;
  });
  return `<table class="table run-table run-history"><thead><tr>${['Trening', 'Czas', 'Dystans', 'Tempo', 'Średnie HR', 'RPE sesji', 'Źródło'].map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
