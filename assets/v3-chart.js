import { esc, fmt, num, pace, sleep, time } from './v3-model.js';
import { formatDuration } from './v3-format.js';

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

export const valueText = (value, unit) => unit === 'pace' ? pace(value) : unit === 'h' ? sleep(value * 3600) : unit === 'min' ? formatDuration(value * 60)
  : `${value.toLocaleString('pl-PL', { maximumFractionDigits: 2 })} ${unit}`;

const fullDate = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const pointKey = point => String(point.key ?? point.date);

// Miejsca pomiarów na wykresie w procentach. Punkty bez wartości nie mają miejsca, tylko przerwę.
function layout(points, { unit = '', lo = null, reverse = false }) {
  const measured = points.flatMap((point, i) => num(point.y) === null ? [] : [i]);
  if (!measured.length) return null;
  const x = timeAxis(points.map(point => point.date));
  const y = valueAxis(measured.map(i => num(points[i].y)), { unit, lo, include: points.flatMap(point => point.band ?? []) });
  const top = value => round((reverse ? value - y.min : y.max - value) / (y.max - y.min) * 100);
  return { measured, x, y, top, left: i => round(x.positions[i] * 100) };
}

// Bez wyboru czytamy najnowszy pomiar. Wybór, którego nie ma w tym widoku, jest nazwany, a nie po cichu zamieniony.
export function pickedPoint(points, pick) {
  const measured = points.filter(point => num(point.y) !== null);
  const found = pick ? measured.findIndex(point => pointKey(point) === pick.key) : -1;
  const index = found < 0 ? measured.length - 1 : found;
  return { index, total: measured.length, point: measured[index] ?? null, missing: pick && found < 0 ? pick.date : null, unmeasured: Boolean(pick) && found < 0 && points.some(point => pointKey(point) === pick.key) };
}

export function stepPick(points, pick, step) {
  const measured = points.filter(point => num(point.y) !== null);
  if (!measured.length) return null;
  const { index } = pickedPoint(points, pick);
  const point = measured[Math.max(0, Math.min(measured.length - 1, step === 'first' ? 0 : step === 'last' ? measured.length - 1 : index + step))];
  return { key: pointKey(point), date: point.date };
}

// x i y to udziały szerokości i wysokości wykresu. O wyborze decyduje data, a przy tej samej dacie wysokość.
export function nearestPick(points, options, x, y) {
  const place = layout(points, options);
  if (!place) return null;
  const distance = i => [Math.abs(place.x.positions[i] - x), Math.abs(place.top(num(points[i].y)) / 100 - y)];
  const [best] = place.measured.map(i => ({ i, d: distance(i) })).sort((a, b) => Math.abs(a.d[0] - b.d[0]) > 1e-9 ? a.d[0] - b.d[0] : a.d[1] - b.d[1]);
  return { key: pointKey(points[best.i]), date: points[best.i].date };
}

// Części, które zmienia wybór pomiaru. Reszta wykresu zostaje na miejscu, więc nie traci fokusu.
export function readingParts(points, options, pick) {
  const { index, total, point, missing, unmeasured } = pickedPoint(points, pick);
  const place = layout(points, options);
  // Wykres towarzyszący nie zastępuje brakującego pomiaru wartością innego treningu.
  if (unmeasured && options.brief) {
    const at = points.findIndex(own => pointKey(own) === pick.key), text = `${fullDate(points[at].date)}, ${points[at].missing ?? 'brak pomiaru'}`;
    return { index, total, left: place.left(at), top: null, text, html: `<p><strong>—</strong> <span>${esc(text)}</span></p>` };
  }
  const i = points.indexOf(point);
  const value = valueText(num(point.y), options.unit);
  return {
    index, total, left: place.left(i), top: place.top(num(point.y)), text: `${fullDate(point.date)}, ${value}`,
    html: `${unmeasured ? `<p class="small warn">Trening z ${esc(missing.split('-').reverse().join('.'))} nie ma tego pomiaru. Pokazano najnowszy.</p>` : missing ? `<p class="small warn">Wybranego wcześniej pomiaru z ${esc(missing.split('-').reverse().join('.'))} nie ma w tym widoku.</p>` : ''}
     <p><strong>${esc(value)}</strong> <span>${esc(fullDate(point.date))}</span></p>
     ${options.brief ? '' : `<p class="small">Pomiar ${index + 1} z ${total}${point.source ? ` · ${esc(point.source)}` : ''}</p>`}${point.about && !options.brief ? `<p class="small">${esc(point.about)}</p>` : ''}${
      point.href && !options.brief ? `<p><a href="${esc(point.href)}">Zobacz trening →</a></p>` : ''}`,
  };
}

export function timeChart(points, options = {}, pick = null) {
  const { id = 'chart', unit = '', title = '', color = '#cce38a' } = options;
  const place = layout(points, options);
  if (!place) return '<p class="empty">Brak pomiarów do wykresu.</p>';
  const { measured, x, y, top, left } = place;
  const known = i => points[i] !== undefined && num(points[i].y) !== null;
  // Odcinek łączy tylko sąsiednie pomiary. Brak wartości pomiędzy nimi przerywa linię.
  const lines = points.map((point, i) => known(i - 1) && known(i)
    ? `<line x1="${left(i - 1)}" y1="${top(num(points[i - 1].y))}" x2="${left(i)}" y2="${top(num(point.y))}" stroke="${points.some(({ mark }) => mark) ? 'var(--muted)' : color}"/>` : '').join('');
  const dense = measured.length > 40;
  // Przy wielu pomiarach zostają punkty bez sąsiadów, bo linia by ich nie pokazała.
  const dots = points.map((point, i) => known(i) && (point.mark || !dense || (!known(i - 1) && !known(i + 1)))
    ? `<i${point.mark ? ` class="env-mark ${point.mark}"` : ''} style="left:${left(i)}%;top:${top(num(point.y))}%${point.mark ? '' : `;background:${color}`}"></i>` : '').join('');
  // Pasmo zakresu należy do swojego dnia i sięga połowy odległości do sąsiednich dni.
  const edge = (i, j) => points[j] ? (left(i) + left(j)) / 2 : i < j ? 100 : 0;
  const bands = points.map(({ band }, i) => {
    if (!band) return '';
    const tops = band.map(top), from = edge(i, i - 1);
    return `<rect x="${round(from)}" y="${Math.min(...tops)}" width="${round(edge(i, i + 1) - from)}" height="${round(Math.abs(tops[0] - tops[1]))}" fill="#809c66" opacity=".14" shape-rendering="crispEdges"/>`;
  }).join('');
  const reading = readingParts(points, options, pick);
  const step = (value, label, sign, end) => `<button class="plain" data-action="chart-step" data-target="${id}" data-value="${value}" aria-label="${label}" aria-disabled="${end}">${sign}</button>`;
  return `<div class="time-chart" data-chart="${id}"><div class="chart-unit">${unit === 'pace' ? 'min/km' : unit === 'h' ? 'godziny' : esc(unit)}</div>
   <div class="chart-values" aria-hidden="true">${y.ticks.map(value => `<span style="top:${top(value)}%">${unit === 'pace' ? time(value) : value.toLocaleString('pl-PL', { useGrouping: false })}</span>`).join('')}</div>
   <div class="chart-area" id="chart-${id}" role="slider" tabindex="0" aria-label="${esc(title)}. Wybór pomiaru" aria-valuemin="1" aria-valuemax="${measured.length}" aria-valuenow="${reading.index + 1}" aria-valuetext="${esc(reading.text)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${bands}${
    y.ticks.map(value => `<line class="axis" x1="0" x2="100" y1="${top(value)}" y2="${top(value)}"/>`).join('')}${lines}</svg>${dots}<b class="chart-guide" style="left:${reading.left}%"></b><b class="chart-pick"${reading.top === null ? ' hidden' : ''} style="left:${reading.left}%;top:${reading.top ?? 0}%;border-color:${color}"></b></div>
   <div class="chart-dates" aria-hidden="true">${x.ticks.map(tick => `<span class="${tick.at === 0 ? 'first' : tick.at === 1 ? 'last' : ''}${tick.wide ? ' wide' : ''}" style="left:${round(tick.at * 100)}%">${tick.label}</span>`).join('')}</div>
   <div class="chart-reading"><div class="chart-reading-text">${reading.html}</div>${measured.length > 1 && !options.brief ? `<div class="chart-steps">${
    step(-1, 'Poprzedni pomiar', '←', reading.index === 0)}${step(1, 'Następny pomiar', '→', reading.index === measured.length - 1)}</div>` : ''}</div></div>`;
}

// Punkty bez linii: kolejne odcinki albo okrążenia jednego treningu. Brak wartości zostaje pustym miejscem.
export function columnChart(items, { label, text, unit, caption, note = '', axis, reverse = false }) {
  const measured = items.filter(x => x.value !== null), missing = items.filter(x => x.value === null);
  const gaps = missing.length ? `<p class="small">Bez wartości: ${missing.map(x => `${x.name.toLowerCase()} (${x.reason})`).join(', ')}.</p>` : '';
  if (!measured.length) return `<p class="empty">Brak wartości do pokazania.</p>${gaps}`;
  const values = measured.map(x => x.value), y = valueAxis(values, { unit });
  const top = value => Math.round((reverse ? value - y.min : y.max - value) / (y.max - y.min) * 1e5) / 1e3;
  const share = 100 / items.length, every = Math.ceil(items.length / 12), short = value => unit === 'pace' ? time(value) : fmt(value);
  const low = text(Math.min(...values)), high = text(Math.max(...values));
  const columns = items.map(({ name, mark, value, reason }, i) =>
    `<span class="lap-point" style="left:${share * i}%;width:${share}%" title="${esc(`${name}: ${value === null ? reason : text(value)}`)}">${
      value === null ? '' : `<i style="top:${top(value)}%"></i>${items.length <= 8 ? `<b style="top:${top(value)}%">${esc(short(value))}</b>` : ''}`}${
      i % every ? '' : `<small>${mark}</small>`}</span>`).join('');
  return `<div class="lap-chart${items.length > 20 ? ' many' : ''}" role="img" aria-label="${esc(`${label}. Dokładne wartości są w tabeli.`)}"><div class="chart-unit">${caption}</div>
    <div class="chart-values">${y.ticks.map(value => `<span style="top:${top(value)}%">${unit === 'pace' ? time(value) : value.toLocaleString('pl-PL', { useGrouping: false })}</span>`).join('')}</div>
    <div class="lap-plot">${y.ticks.map(value => `<hr style="top:${top(value)}%">`).join('')}${columns}</div><div class="lap-axis">${axis}</div></div>
   <p class="small">${low === high ? `Wynik: ${esc(low)}.` : `Od ${esc(low)} do ${esc(high)}.`} ${note} Oś nie zaczyna się od zera.</p>${gaps}`;
}
