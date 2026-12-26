import { esc, num, time } from './v3-model.js';

const dayMs = 86400000;
const dayNumber = date => Date.parse(`${date}T00:00:00Z`) / dayMs;
const dateOf = number => new Date(number * dayMs).toISOString().slice(0, 10);
const round = value => Math.round(value * 1000) / 1000;

// Położenie zależy od liczby dni między datami, a nie od kolejności pomiaru.
export function timeAxis(dates) {
  const days = dates.map(dayNumber);
  const start = Math.min(...days), span = Math.max(...days) - start;
  const at = number => span ? (number - start) / span : .5;
  const years = new Set([start, start + span].map(number => dateOf(number).slice(0, 4))).size > 1;
  const ticks = [];
  // Skrajne daty i środek są zawsze, dwie pośrednie tylko na szerokim ekranie.
  for (const [share, wide] of [[0, false], [1, false], [.5, false], [.25, true], [.75, true]]) {
    const number = start + Math.round(span * share);
    // Pośredni podpis pomijamy, gdy zaokrąglenie do dnia zbliża go do sąsiada albo podpisy mają rok.
    if (ticks.some(tick => tick.number === number) || (wide && (years || Math.abs(at(number) - share) > .02))) continue;
    const date = dateOf(number);
    ticks.push({ number, at: at(number), wide, label: `${date.slice(8)}.${date.slice(5, 7)}${years ? '.' + date.slice(0, 4) : ''}` });
  }
  return { positions: days.map(at), ticks: ticks.sort((a, b) => a.number - b.number) };
}

// Podziałka co równy krok, żeby zaokrąglone podpisy się nie powtarzały.
export function valueAxis(values, { unit = '', lo = null, include = [] } = {}) {
  const low = lo ?? Math.min(...values, ...include), high = Math.max(...values, ...include);
  const pad = Math.max((high - low) * .12, unit === 'bpm' ? 3 : 1);
  const min = lo ?? Math.max(0, low - pad), max = high + pad;
  const rough = (max - min) / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = unit === 'pace' ? [5, 10, 15, 30, 60, 120, 300, 600].find(value => value >= rough) ?? 1200
    : [1, 2, 2.5, 5, 10].find(value => value * power >= rough * .999) * power;
  const from = Math.floor(min / step + 1e-9), to = Math.ceil(max / step - 1e-9);
  const ticks = Array.from({ length: to - from + 1 }, (_, i) => round((from + i) * step));
  return { min: ticks[0], max: ticks.at(-1), ticks };
}

export const valueText = (value, unit) => unit === 'pace' ? `${time(value)} /km`
  : `${value.toLocaleString('pl-PL', { maximumFractionDigits: 2 })} ${unit}`;

export function timeChart(points, { unit = '', title = '', color = '#cce38a', lo = null, reverse = false, band = null } = {}) {
  const measured = points.filter(point => num(point.y) !== null);
  if (!measured.length) return '<p class="empty">Brak pomiarów do wykresu.</p>';
  const x = timeAxis(points.map(point => point.date));
  const y = valueAxis(measured.map(point => num(point.y)), { unit, lo, include: band ?? [] });
  const left = i => round(x.positions[i] * 100);
  const top = value => round((reverse ? value - y.min : y.max - value) / (y.max - y.min) * 100);
  const known = i => num(points[i]?.y) !== null && points[i] !== undefined;
  // Odcinek łączy tylko sąsiednie pomiary. Brak wartości pomiędzy nimi przerywa linię.
  const lines = points.map((point, i) => i && known(i - 1) && known(i)
    ? `<line x1="${left(i - 1)}" y1="${top(num(points[i - 1].y))}" x2="${left(i)}" y2="${top(num(point.y))}" stroke="${color}"/>` : '').join('');
  const dense = measured.length > 40;
  // Przy wielu pomiarach zostają punkty bez sąsiadów, bo linia by ich nie pokazała.
  const dots = points.map((point, i) => known(i) && (!dense || (!known(i - 1) && !known(i + 1)))
    ? `<i style="left:${left(i)}%;top:${top(num(point.y))}%;background:${color}"></i>` : '').join('');
  const bandTop = band && Math.min(top(band[0]), top(band[1]));
  const label = `${title}. Pomiary: ${measured.length}, od ${measured[0].date} do ${measured.at(-1).date}.`;
  return `<div class="time-chart" role="img" aria-label="${esc(label)}"><div class="chart-unit">${unit === 'pace' ? 'min/km' : esc(unit)}</div>
   <div class="chart-values">${y.ticks.map(value => `<span style="top:${top(value)}%">${unit === 'pace' ? time(value) : value.toLocaleString('pl-PL', { useGrouping: false })}</span>`).join('')}</div>
   <div class="chart-area"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${
    band ? `<rect x="0" y="${bandTop}" width="100" height="${round(Math.abs(top(band[0]) - top(band[1])))}" fill="#809c66" opacity=".14"/>` : ''}${
    y.ticks.map(value => `<line class="axis" x1="0" x2="100" y1="${top(value)}" y2="${top(value)}"/>`).join('')}${lines}</svg>${dots}</div>
   <div class="chart-dates">${x.ticks.map(tick => `<span class="${tick.at === 0 ? 'first' : tick.at === 1 ? 'last' : ''}${tick.wide ? ' wide' : ''}" style="left:${round(tick.at * 100)}%">${tick.label}</span>`).join('')}</div></div>`;
}
