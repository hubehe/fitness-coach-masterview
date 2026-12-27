// Dwa tygodnie obok siebie. Sumy są te same co na wykresie tygodni, a różnica to tylko odejmowanie.
import { esc, fmt } from './v3-model.js';
import { formatCount, formatDuration } from './v3-format.js';
import { isPartly, measuredIn, missingText, span, textOf, valueOf, weekMetrics } from './v3-weeks.js';

// Bez wyboru porównujemy dwa ostatnie zakończone tygodnie. Tydzień spoza zakresu wykresu wraca do domyślnego.
export function weekPair(weeks, { a = null, b = null } = {}) {
  const at = from => weeks.find(week => week.from === from) ?? null;
  const chosen = { a: at(a), b: at(b) }, free = other => weeks.filter(week => !week.current && week !== other);
  const second = chosen.b ?? free(chosen.a).at(-1), first = chosen.a ?? free(second).filter(week => week.from < second.from).at(-1) ?? free(second).at(-1);
  return { a: first, b: second, lost: Boolean((a && !chosen.a) || (b && !chosen.b)) };
}

// Zero sesji danego rodzaju jest liczbą tylko wtedy, gdy tydzień ma pobrane sesje.
const valueIn = (week, item, metric) => metric === 'count' && week.total.count ? item.count : valueOf(item, metric);
const textIn = (week, item, metric) => metric === 'count' && week.total.count ? fmt(item.count) : textOf(item, metric);

// Tydzień w trakcie albo z lukami nie jest równoważny pełnemu, więc nie odejmujemy.
export function pairLimits({ a, b }) {
  const named = [['A', a], ['B', b]];
  return named.flatMap(([name, week]) => [
    week.current ? `tydzień ${name} jeszcze trwa` : '',
    !week.total.count ? `w tygodniu ${name} nie ma pobranych sesji` : week.missing.length ? `dane tygodnia ${name} mogą być niepełne` : '',
  ]).filter(Boolean);
}

const amount = { count: value => fmt(value), duration: formatDuration, load: value => fmt(value, 1) };

export function difference(pair, pick, metric) {
  if (pairLimits(pair).length) return { value: null, text: '—' };
  const items = [pair.a, pair.b].map(pick), [before, after] = [pair.a, pair.b].map((week, i) => valueIn(week, items[i], metric));
  if (before === null || after === null) return { value: null, text: '—' };
  if (metric !== 'count' && items.some(item => isPartly(item, metric))) return { value: null, text: '—', partly: true };
  const value = after - before, shown = amount[metric](Math.abs(value));
  return { value, text: shown === amount[metric](0) ? 'bez różnicy' : `${value > 0 ? '+' : '−'}${shown}` };
}

function row(pair, label, pick, metric) {
  const cell = week => `${esc(textIn(week, pick(week), metric))}${isPartly(pick(week), metric) ? `<small>${esc(measuredIn(pick(week), metric))}</small>` : ''}`;
  const result = difference(pair, pick, metric);
  return `<tr><th scope="row">${esc(label)}</th><td>${cell(pair.a)}</td><td>${cell(pair.b)}</td><td>${esc(result.text)}${result.partly ? '<small>brak części pomiarów</small>' : ''}</td></tr>`;
}

const table = (head, rows) => `<table class="table pair-table"><thead><tr><th scope="col">${head}</th><th scope="col">Tydzień A</th><th scope="col">Tydzień B</th><th scope="col">Różnica B − A</th></tr></thead><tbody>${rows}</tbody></table>`;

function about(name, week) {
  const unknown = week.categories.reduce((sum, item) => sum + item.unknown, 0), { total } = week;
  const measured = [['timed', 'czas'], ['loaded', 'obciążenie Garmin']].map(([key, label]) => `${label} z ${fmt(total[key])} z ${fmt(total.count)} sesji`).join(', ');
  const notes = [
    [total.count ? `Pomiary: ${measured}.` : 'W pobranych danych nie ma ukończonych sesji. To nie jest potwierdzony wynik zerowy.', false],
    week.partial && [`Poza sumą: ${formatCount(week.partial, 'session')} ze statusem „Wykonano częściowo”.`, false],
    unknown && [`Nieustalony rodzaj, liczony jako „Inne”: ${formatCount(unknown, 'session')}.`, false],
    week.missing.length && [missingText(week), true],
  ].filter(Boolean);
  return `<div><h3>Tydzień ${name} <span>${esc(span(week))}</span>${week.current ? ' <span class="week-now">W trakcie</span>' : ''}</h3>${
    notes.map(([text, warn]) => `<p class="small${warn ? ' warn' : ''}">${esc(text)}</p>`).join('')}</div>`;
}

export function pairView(weeks, pick, metric, metricChoice = '') {
  const pair = weekPair(weeks, pick), { a, b } = pair, limits = pairLimits(pair);
  const select = (side, name, week, other) => `<label for="week-${side}">Tydzień ${name}</label><select id="week-${side}" data-week-side="${side}">${weeks.slice().reverse().map(item =>
    `<option value="${item.from}"${item === week ? ' selected' : ''}${item === other ? ' disabled' : ''}>${esc(span(item))}${item.current ? ' · trwa' : ''}</option>`).join('')}</select>`;
  const groups = a.categories.map((item, i) => ({ label: item.label, pick: week => week.categories[i] })).filter(group => group.pick(a).count || group.pick(b).count);
  return `<div class="pair-choice"><div>${select('a', 'A', a, b)}</div><div>${select('b', 'B', b, a)}</div></div>
   ${pair.lost ? '<p class="small warn">Wybranego wcześniej tygodnia nie ma w tym zakresie. Pokazano inny.</p>' : ''}
   <div class="pair-about">${about('A', a)}${about('B', b)}</div>
   ${limits.length ? `<p class="small warn">Różnica nie jest liczona: ${esc(limits.join(', '))}. Widzisz tylko dostępne sumy.</p>` : ''}
   ${table('Razem', weekMetrics.map(([key, label]) => row(pair, label, week => week.total, key)).join(''))}
   ${groups.length ? `<h3 class="pair-split">Podział na rodzaje</h3>${metricChoice}${table('Rodzaj', groups.map(group => row(pair, group.label, group.pick, metric)).join(''))}` : ''}`;
}
