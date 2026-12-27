import { date as shortDate, esc } from './v3-model.js';
import { formatCount } from './v3-format.js';
import { statusIcon, statusLabels, statusMark } from './v3-status.js';

const weekdays = ['Niedz.', 'Pon.', 'Wt.', 'Śr.', 'Czw.', 'Pt.', 'Sob.'];
const noon = date => new Date(`${date}T12:00:00Z`);
export const shortWeekday = date => weekdays[noon(date).getUTCDay()];

// 21–27 grudnia, a na przełomie miesięcy 28 grudnia – 3 stycznia.
export function rangeText(start, end, withYear = false) {
  const text = (date, options) => noon(date).toLocaleDateString('pl-PL', { timeZone: 'UTC', day: 'numeric', ...options });
  const year = withYear ? ` ${end.slice(0, 4)}` : '';
  if (start.slice(0, 7) === end.slice(0, 7)) return `${text(start)}–${text(end, { month: 'long' })}${year}`;
  const first = withYear && start.slice(0, 4) !== end.slice(0, 4) ? ` ${start.slice(0, 4)}` : '';
  return `${text(start, { month: 'long' })}${first} – ${text(end, { month: 'long' })}${year}`;
}

const heart = /^(?:zakres\s+|docelowe\s+)?(?:HR|tętno|tętna)(?=\s|$)/iu, effort = /^(?:docelowe\s+)?RPE(?=\s|$)/iu;
const wholeHeart = /^(?:(?:zakres|docelowe)\s+)?(?:HR|tętno|tętna)(?:\s+docelowe)?$/iu, wholeEffort = /^(?:docelowe\s+)?RPE(?:\s+docelowe)?$/iu;

// Tylko pary „Etykieta: wartość” z [PARAMETRY]. Gdy pasuje kilka wierszy, nie wybieramy żadnego.
// Etykieta wskazująca część treningu, np. „HR odcinków”, zostaje przy wartości.
export function targetParameters(prescription) {
  const rows = prescription.sections.filter(section => section.kind === 'parameters').flatMap(section => section.blocks).flatMap(block => block.rows ?? []);
  const pick = (pattern, whole) => {
    const found = rows.filter(row => pattern.test(row.label) && /\d/.test(row.value));
    return found.length === 1 ? { ...found[0], whole: whole.test(found[0].label) } : null;
  };
  return { heart: pick(heart, wholeHeart), effort: pick(effort, wholeEffort) };
}

const compact = text => text.replace(/\s/g, '').toLowerCase();

// Intensywność w brzmieniu trenera oraz tętno i RPE, o ile nie powtarzają tej samej wartości.
export function unitParameters(plan, prescription) {
  const intensity = String(plan.intensity ?? '').trim(), said = compact(intensity), target = targetParameters(prescription);
  const lines = intensity.split(/\s+·\s+/).filter(Boolean);
  for (const [found, prefix] of [[target.heart, ''], [target.effort, 'RPE ']]) {
    if (found && !said.includes(compact(found.value))) lines.push(found.whole ? prefix + found.value : `${found.label}: ${found.value}`);
  }
  return { time: String(plan.duration_label ?? '').trim(), lines };
}

// „Odpoczynek” nie potrzebuje drugi raz tej samej nazwy pod statusem.
export const repeatsStatus = ({ status, title }) => status === 'rest' && ['odpoczynek', 'dzień odpoczynku'].includes(title.trim().toLowerCase());

function unitView(unit) {
  const mark = statusMark(unit.status, unit.label), hidden = repeatsStatus(unit);
  const open = (body, name = '') => `<a href="${esc(unit.href)}"${name ? ` aria-label="${esc(name)}"` : ''}>${body}</a>`;
  return `<div class="day-unit unit-${esc(unit.status)}"><p class="unit-status">${hidden ? open(mark, unit.title) : mark}</p>
   ${hidden ? '' : `<p class="unit-title">${open(esc(unit.title))}</p>`}
   ${unit.time ? `<p class="unit-time">${esc(unit.time)}</p>` : ''}
   ${unit.lines?.length ? `<p class="unit-lines">${unit.lines.map(line => `<span>${esc(line)}</span>`).join(' ')}</p>` : ''}
   ${unit.link ? `<p class="unit-link"><a href="${esc(unit.link.href)}" aria-label="${esc(`${unit.link.text}: ${unit.title}`)}">${esc(unit.link.text)} →</a></p>` : ''}</div>`;
}

// Kolumny dni mają wspólne wiersze, więc brak parametru w jednym dniu nie przesuwa pozostałych.
export function weekView(days) {
  const slots = Math.max(1, ...days.map(day => day.units.length));
  return `<div class="week-box"><ol class="week schedule-week" style="--slots:${slots}">${days.map(day => `<li class="day${day.today ? ' today' : ''}" data-date="${day.date}">
   <h3 class="day-head">${shortWeekday(day.date)} ${esc(shortDate(day.date))}${day.today ? ' <span>Dziś</span>' : ''}</h3>
   ${day.message ? `<p class="day-message">${esc(day.message)}</p>` : ''}${day.units.map(unitView).join('')}</li>`).join('')}</ol></div>`;
}

// Krótki opis pod tytułem: status i czas z planu. Odwołana jednostka nie podaje czasu, bo nie jest już do wykonania.
function unitNote(unit) {
  if (unit.status === 'cancelled') return statusLabels.cancelled;
  const label = unit.label ?? statusLabels[unit.status];
  return (repeatsStatus(unit) ? [unit.time, ...(unit.lines ?? [])] : [label, unit.time]).filter(Boolean).join(' · ');
}

// Lista tygodnia w Planie: jeden wiersz na jednostkę, data raz na dzień.
export function planListView(days) {
  return `<ol class="plan-list">${days.map(day => `<li class="plan-day${day.today ? ' today' : ''}" data-date="${day.date}">
   <h3 class="plan-date">${shortWeekday(day.date)}<span>${esc(shortDate(day.date))}</span>${day.today ? '<em>Dziś</em>' : ''}</h3>
   <div class="plan-units">${day.units.map(unit => `<a class="plan-row status-${esc(unit.status)}" href="${esc(unit.href)}"${unit.selected ? ' aria-current="true"' : ''}>${statusIcon(unit.status)}
    <span><strong>${esc(unit.title)}</strong>${unitNote(unit) ? `<small>${esc(unitNote(unit))}</small>` : ''}</span><span class="plan-go" aria-hidden="true">›</span></a>`).join('') || `<p class="plan-empty">${esc(day.message)}</p>`}</div></li>`).join('')}</ol>`;
}

// Jeden wiersz podsumowania. Zerowe pozycje są pomijane, a nieustalone zawsze widoczne.
export function planTotalsText(totals) {
  const planned = totals.planned ? formatCount(totals.planned, 'planned') : 'Brak zaplanowanych treningów';
  return [
    ['planned', planned], ['completed', totals.completed && `${totals.completed} w całości`], ['partial', totals.partial && `${totals.partial} częściowo`],
    ['pending', totals.pending && `${totals.pending} do wykonania`], ['unconfirmed', totals.unconfirmed && `${totals.unconfirmed} bez potwierdzenia`],
    ['uncertain', totals.uncertain && `${totals.uncertain} z nieustaloną realizacją`], ['rest', totals.restDays && `${formatCount(totals.restDays, 'day')} odpoczynku`],
  ].filter(([, text]) => text);
}
