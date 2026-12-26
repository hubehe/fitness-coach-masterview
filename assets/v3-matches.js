import { esc, fmt, num, sum } from './v3-model.js';
import { activityStatusLabel, formatDuration } from './v3-format.js';
import { fromReport, newestFirst, recordedScopes, startTime, startedAt } from './v3-running.js';

export const matchPortion = 10;

// Mecz to sesja z grupy meczowej, wykonana w całości lub częściowo. Kilka zapisów Garmin łączy tylko
// wspólny raport, czyli powiązanie istniejące w danych. Sama data ani godzina niczego nie łączy.
export function meetings(rows) {
  const found = new Map();
  for (const row of newestFirst(rows.filter(row => row.group === 'match' && row.date && ['completed', 'partial'].includes(row.status)))) {
    const id = row.a && row.s?.id != null ? `report:${row.s.id}` : row.key;
    if (!found.has(id)) found.set(id, []);
    found.get(id).unshift(row);
  }
  return [...found.values()].map(parts => ({ key: parts[0].key, date: parts.at(-1).date, parts }));
}

// Mecz z tego samego dnia, który mógł odbyć się później, bo brakuje godziny.
export function orderUnknown([latest, next]) {
  if (!latest || latest.date !== next?.date) return false;
  const [a, b] = [latest, next].map(({ parts }) => startedAt(parts.at(-1)));
  return a === null || b === null || a === b;
}

const roles = new Map([['main', 'Sędzia główny'], ['assistant', 'Sędzia asystent'], ['technical', 'Sędzia techniczny']]);

// Rodzaj „Mecz sędziowski” nie mówi, w jakiej roli, dlatego brak zapisu pozostaje brakiem.
export function matchRole({ kind, s }) {
  const saved = String(s?.match_role ?? '').trim();
  if (kind === 'technical') return saved && saved !== 'technical' ? 'Rola niejednoznaczna w danych' : roles.get('technical');
  if (saved === 'technical') return 'Rola niejednoznaczna w danych';
  return saved ? roles.get(saved) ?? `Rola w raporcie: ${saved}` : '';
}

const fields = [['duration', 'duration_s'], ['distance', 'distance_m'], ['hr', 'average_hr_bpm'], ['maxHr', 'max_hr_bpm'], ['load', 'training_load']];
const halvesOf = row => row.a?.segments ?? [];

function single(row) {
  const whole = recordedScopes(row);
  const values = {
    duration: row.duration, distance: row.distance, hr: num(row.a?.average_hr_bpm), maxHr: num(row.a?.max_hr_bpm), load: row.load,
  };
  const halves = halvesOf(row), notes = {};
  for (const [name, field] of fields) {
    const known = halves.filter(half => num(half[field]) !== null).length;
    if (known && known < halves.length) notes[name] = values[name] === null ? `${known} z ${halves.length} części w szczegółach` : `tylko ${known} z ${halves.length} części`;
  }
  // Wartość z raportu nie jest częścią zapisu Garmin.
  for (const name of ['duration', 'distance']) {
    if (whole.at(-1).label === fromReport && whole.at(-1)[name] !== null) notes[name] = 'z raportu';
  }
  return { values, notes };
}

// Wspólny raport opisuje całość, więc nie zastępuje pomiaru brakującego w jednym z zapisów.
function joined(parts) {
  const all = parts.map(part => ({ ...single(part).values, duration: num(part.a.duration_s), distance: num(part.a.distance_m) })), notes = {};
  const known = name => all.filter(values => values[name] !== null).length;
  for (const [name] of fields) if (known(name) && known(name) < parts.length) notes[name] = `tylko ${known(name)} z ${parts.length} zapisów`;
  const peaks = all.map(values => values.maxHr).filter(value => value !== null);
  // Średnich z osobnych zapisów nie łączymy w jedną liczbę.
  notes.hr = known('hr') ? 'osobno w każdym zapisie' : undefined;
  return { values: {
    duration: sum(all.map(values => values.duration)), distance: sum(all.map(values => values.distance)),
    hr: null, maxHr: peaks.length ? Math.max(...peaks) : null, load: sum(all.map(values => values.load)),
  }, notes };
}

// Co wiadomo o kompletności. Bez potwierdzenia suma nigdy nie jest wynikiem całego meczu.
export function matchRecord(parts, notes = {}) {
  const [row] = parts;
  if (parts.length > 1) return { complete: false, text: `Kompletność niepotwierdzona: osobne zapisy z jednego raportu (${parts.length})` };
  if (!row.a) return { complete: false, text: 'Tylko raport, bez zapisu Garmin' };
  const count = halvesOf(row).length;
  if (!count) return { complete: false, text: 'Kompletność niepotwierdzona: zapis bez podziału na połowy' };
  if (count === 1) return { complete: false, text: 'Zapis niepełny: tylko jedna część meczu' };
  const text = count === 2 ? 'Zapis obu połów' : `Zapis ${count} części meczu`;
  const missing = fields.some(([name]) => /części/.test(notes[name] ?? ''));
  return { complete: !missing, text: missing ? `${text}, bez części pomiarów` : text };
}

// Wartości całego raportu stoją obok sumy zapisów Garmin i nigdy do niej nie wchodzą.
function sharedReport(parts) {
  if (parts.length < 2 || parts.every(({ a }) => num(a.duration_s) !== null && num(a.distance_m) !== null)) return null;
  const duration = num(parts[0].r?.duration_seconds), distance = num(parts[0].r?.distance_m);
  return duration === null && distance === null ? null : { duration, distance };
}

export function describeMatch({ parts, date }, planTitle = '') {
  const [row] = parts;
  const { values, notes } = parts.length > 1 ? joined(parts) : single(row);
  const record = matchRecord(parts, notes);
  return {
    date, time: startTime(row), values, notes, record, report: sharedReport(parts),
    name: parts.map(part => part.a?.activity_name).find(Boolean) || planTitle || '',
    role: matchRole(row), partial: parts.some(part => part.status === 'partial'),
  };
}

const shown = {
  duration: ['Czas aktywności', formatDuration],
  distance: ['Dystans', value => value === null ? '—' : `${fmt(value / 1000, 2)} km`],
  hr: ['Średnie HR', value => value === null ? '—' : `${fmt(value)} bpm`],
  maxHr: ['Maks. HR', value => value === null ? '—' : `${fmt(value)} bpm`],
  load: ['Obciążenie Garmin', value => fmt(value, 1)],
};

export function matchView(meeting, { planTitle = '', formatDate = value => value, href = row => `#session/${encodeURIComponent(row.key)}` } = {}) {
  const match = describeMatch(meeting, planTitle), { parts } = meeting;
  const about = [match.role, match.partial ? activityStatusLabel({ s: { status: 'partial' } }) : ''].filter(Boolean).join(' · ');
  const links = parts.length > 1
    ? parts.map((part, i) => `<a href="${esc(href(part))}">Zapis ${i + 1}${startTime(part) ? ` · ${startTime(part)}` : ''} →</a>`).join('')
    : `<a href="${esc(href(parts[0]))}">${halvesOf(parts[0]).length > 1 ? 'Szczegóły i połowy' : 'Szczegóły'} →</a>`;
  return `<article class="match"><div class="match-head"><p class="mono">${esc([formatDate(match.date), match.time].filter(Boolean).join(' · '))}</p>
   <h4>${esc(match.name || 'Mecz bez nazwy w danych')}</h4>${about ? `<p class="small">${esc(about)}</p>` : ''}</div>
   <dl class="match-values">${Object.entries(shown).map(([name, [label, text]]) =>
    `<div><dt>${label}</dt><dd>${esc(text(match.values[name]))}${match.notes[name] ? `<small>${esc(match.notes[name])}</small>` : ''}</dd></div>`).join('')}</dl>
   ${match.report ? `<p class="small">Według wspólnego raportu, poza sumą zapisów: ${esc(['duration', 'distance'].filter(name => match.report[name] !== null).map(name => shown[name][1](match.report[name])).join(' · '))}</p>` : ''}
   <div class="match-foot"><p class="small${match.record.complete ? '' : ' warn'}">${esc(match.record.text)}</p><div class="match-links">${links}</div></div></article>`;
}
