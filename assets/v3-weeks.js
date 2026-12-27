import { date as shortDate, day, esc, fmt, num } from './v3-model.js';
import { volume } from './v3-analytics.js';
import { valueAxis } from './v3-chart.js';
import { sourceCoverage } from './v3-coverage.js';
import { formatCount, formatDuration } from './v3-format.js';

export const weekPeriods = [[8, '8 tygodni'], [12, '12 tygodni']];
export const weekMetrics = [['count', 'Sesje'], ['duration', 'Czas'], ['load', 'Obciążenie Garmin']];

const colors = { endurance: '#3987e5', speed: '#d95926', strength: '#199e70', match: '#c98500', recovery: '#d55181', other: '#7d868c' };

// Tydzień zaczyna się w poniedziałek. Daty sesji są już datami w strefie Europe/Warsaw.
export const weekStart = date => day(-((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7), date);

// Te same sesje i sumy co w objętości z 28 dni. Tydzień sprzed najstarszego pobranego wpisu może być niepełny.
export function weeklyVolume(rows, count, { data = null, today = day() } = {}) {
  const monday = weekStart(today);
  const sources = data ? ['activities', 'sessions'].map(key => sourceCoverage(data, null, key)).filter(source => source.oldest) : [];
  return Array.from({ length: count }, (_, i) => {
    const from = day(7 * (i - count + 1), monday), to = day(6, from);
    const own = rows.filter(row => row.date >= from && row.date <= to && row.date <= today);
    return {
      from, to, current: from === monday, ...volume(own.filter(row => row.status === 'completed')),
      partial: own.filter(row => row.status === 'partial').length,
      missing: sources.filter(source => source.oldest > from).map(({ key, oldest }) => ({ key, oldest })),
    };
  });
}

const known = { count: 'count', duration: 'timed', load: 'loaded' };
// Tydzień bez pobranych sesji to brak danych, a nie zerowy wynik.
export const valueOf = (item, metric) => item.count ? num(item[metric]) : null;
export const textOf = (item, metric) => {
  const value = valueOf(item, metric);
  return value === null ? '—' : metric === 'count' ? fmt(value) : metric === 'duration' ? formatDuration(value) : fmt(value, 1);
};
export const isPartly = (item, metric) => item.count > 0 && item[known[metric]] < item.count;
export const measuredIn = (item, metric) => `${fmt(item[known[metric]])} z ${fmt(item.count)} sesji`;
export const span = ({ from, to }) => `${shortDate(from)}${from.slice(0, 4) === to.slice(0, 4) ? '' : `.${from.slice(0, 4)}`}–${shortDate(to)}.${to.slice(0, 4)}`;
const oldestText = { activities: 'aktywności Garmin', sessions: 'raporty' };
export const missingText = ({ missing }) => `Dane mogą być niepełne: ${missing.map(({ key, oldest }) => `pobrane ${oldestText[key]} zaczynają się ${shortDate(oldest)}.${oldest.slice(0, 4)}`).join(', ')}.`;

const position = (weeks, pick) => {
  const found = pick ? weeks.findIndex(week => week.from === pick.key) : -1;
  return found < 0 ? weeks.length - 1 : found;
};
const pickOf = week => ({ key: week.from, date: week.from });

export function stepWeek(weeks, pick, step) {
  const index = step === 'first' ? 0 : step === 'last' ? weeks.length - 1 : position(weeks, pick) + step;
  return pickOf(weeks[Math.max(0, Math.min(weeks.length - 1, index))]);
}

export const weekAt = (weeks, x) => pickOf(weeks[Math.max(0, Math.min(weeks.length - 1, Math.floor(x * weeks.length)))]);

export function weekReading(weeks, metric, pick) {
  const index = position(weeks, pick), week = weeks[index], { total } = week;
  const gone = pick && week.from !== pick.key;
  const used = week.categories.filter(item => item.count);
  const value = !total.count ? 'Brak ukończonych sesji' : metric === 'count' ? formatCount(total.count, 'session') : textOf(total, metric);
  const unknown = week.categories.reduce((sum, item) => sum + item.unknown, 0);
  const notes = [
    total.count && metric !== 'count' ? [`Suma pomiarów z ${measuredIn(total, metric)}.`, isPartly(total, metric)] : null,
    !total.count ? ['W pobranych danych nie ma ukończonych sesji z tego tygodnia. To nie jest potwierdzony wynik zerowy.', false] : null,
    week.partial ? [`Poza sumą: ${formatCount(week.partial, 'session')} ze statusem „Wykonano częściowo”.`, false] : null,
    unknown ? [`Nieustalony rodzaj, liczony jako „Inne”: ${formatCount(unknown, 'session')}.`, false] : null,
    week.missing.length ? [missingText(week), true] : null,
  ].filter(Boolean);
  return {
    index, total: weeks.length, left: index / weeks.length * 100,
    text: [`Tydzień ${span(week)}`, week.current ? 'w trakcie' : '', value, ...used.map(item => `${item.label} ${textOf(item, metric)}`), ...notes.map(([text]) => text)].filter(Boolean).join(', '),
    html: `${gone ? `<p class="small warn">Wybranego wcześniej tygodnia od ${esc(shortDate(pick.date))}.${esc(pick.date.slice(0, 4))} nie ma w tym widoku.</p>` : ''}
     <p><strong>${esc(value)}</strong> <span>${esc(span(week))}</span>${week.current ? ' <span class="week-now">W trakcie</span>' : ''}</p>
     ${used.length ? `<ul class="week-parts">${used.map(item => `<li><i style="background:${colors[item.group]}"></i>${esc(item.label)} <b>${esc(textOf(item, metric))}</b>${isPartly(item, metric) ? ` <small>(${esc(measuredIn(item, metric))})</small>` : ''}</li>`).join('')}</ul>` : ''}
     ${notes.map(([text, warn]) => `<p class="small${warn ? ' warn' : ''}">${esc(text)}</p>`).join('')}`,
  };
}

function weekTable(weeks, metric) {
  const cell = item => `${esc(textOf(item, metric))}${isPartly(item, metric) ? `<small>${esc(measuredIn(item, metric))}</small>` : ''}`;
  const { categories } = weeks[0];
  return `<details class="original value-table"><summary>Tabela tygodni</summary><div class="tablewrap"><table class="table week-table"><thead><tr><th scope="col">Tydzień</th><th scope="col">Razem</th>${
    categories.map(item => `<th scope="col">${esc(item.label)}</th>`).join('')}</tr></thead><tbody>${weeks.slice().reverse().map(week =>
    `<tr><th scope="row">${esc(span(week))}${week.current ? '<small class="week-now">W trakcie</small>' : ''}${week.missing.length ? '<small class="warn">Dane mogą być niepełne</small>' : ''}</th><td data-label="Razem">${cell(week.total)}</td>${
      week.categories.map(item => `<td data-label="${esc(item.label)}"${item.count ? '' : ' class="none"'}>${cell(item)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}

export function weekChart(weeks, metric, { id = 'weeks', pick = null } = {}) {
  const scale = value => metric === 'duration' ? value / 3600 : value;
  const totals = weeks.map(week => valueOf(week.total, metric));
  const measured = totals.filter(value => value !== null).map(scale);
  if (!weeks.some(week => week.total.count)) return '<p class="empty">Brak ukończonych sesji w pobranych danych z tego okresu.</p>';
  if (!measured.length) return `<p class="empty">Brak pomiarów w tym okresie.</p>${weekTable(weeks, metric)}`;
  const axis = valueAxis(measured, { lo: 0 }), height = value => Math.round(scale(value) / axis.max * 1e5) / 1e3;
  const ticks = axis.ticks.filter(value => metric !== 'count' || Number.isInteger(value));
  const reading = weekReading(weeks, metric, pick), width = 100 / weeks.length;
  const present = weeks[0].categories.filter((_, i) => weeks.some(week => week.categories[i].count));
  const step = (value, label, sign, end) => `<button class="plain" data-action="chart-step" data-target="${id}" data-value="${value}" aria-label="${label}" aria-disabled="${end}">${sign}</button>`;
  const names = { count: 'Liczba ukończonych sesji', duration: 'Czas sesji', load: 'Obciążenie Garmin' };
  return `<ul class="week-legend">${present.map(item => `<li><i style="background:${colors[item.group]}"></i>${esc(item.label)}</li>`).join('')}${
    weeks.some(week => week.missing.length) ? '<li><i class="week-gap"></i>Dane mogą być niepełne</li>' : ''}${weeks.some(week => totals[weeks.indexOf(week)] !== null && isPartly(week.total, metric)) ? '<li>* pomiar nie ze wszystkich sesji</li>' : ''}</ul>
   <div class="time-chart week-chart" data-chart="${id}"><div class="chart-unit"><span>${{ count: 'sesje', duration: 'godziny', load: 'obciążenie Garmin' }[metric]}</span><span class="week-now">W trakcie</span></div>
   <div class="chart-values" aria-hidden="true">${ticks.map(value => `<span style="top:${100 - value / axis.max * 100}%">${value.toLocaleString('pl-PL', { useGrouping: false })}</span>`).join('')}</div>
   <div class="chart-area" id="chart-${id}" role="slider" tabindex="0" aria-label="${names[metric]} w kolejnych tygodniach. Wybór tygodnia" aria-valuemin="1" aria-valuemax="${weeks.length}" aria-valuenow="${reading.index + 1}" aria-valuetext="${esc(reading.text)}">${
    ticks.map(value => `<span class="week-line" style="top:${100 - value / axis.max * 100}%"></span>`).join('')}<b class="chart-guide" style="left:${reading.left}%;width:${width}%"></b>${
    weeks.map((week, i) => `<div class="week-bar${week.missing.length ? ' week-gap' : ''}" style="left:${i * width}%;width:${width}%">${totals[i] === null ? '<em>—</em>' : week.categories.map(item => [item, valueOf(item, metric)]).filter(([, value]) => value > 0)
      .map(([item, value]) => `<span style="height:${height(value)}%;background:${colors[item.group]}"></span>`).join('') + (isPartly(week.total, metric) ? '<em>*</em>' : '')}</div>`).join('')}</div>
   <div class="chart-dates" aria-hidden="true">${weeks.map((week, i) => `<span${(weeks.length - 1 - i) % 2 ? ' class="wide"' : (weeks.length - 1 - i) % 4 ? ' class="mid"' : ''} style="left:${(i + .5) * width}%">${shortDate(week.from)}</span>`).join('')}</div>
   <div class="chart-reading"><div class="chart-reading-text">${reading.html}</div><div class="chart-steps">${
    step(-1, 'Poprzedni tydzień', '←', reading.index === 0)}${step(1, 'Następny tydzień', '→', reading.index === weeks.length - 1)}</div></div></div>${weekTable(weeks, metric)}`;
}
