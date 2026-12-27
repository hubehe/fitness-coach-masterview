import { esc, fmt, missingParts, num, sum } from './v3-model.js';
import { partNames } from './v3-detail.js';
import { customPeriod, journalRange, plain } from './v3-journal.js';
import { activityStatusLabel, formatDuration } from './v3-format.js';
import { earliest } from './v3-archive.js';
import { wholeHistory } from './v3-exercises.js';
import { newestFirst, startTime, startedAt } from './v3-running.js';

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

const roles = new Map([['main', 'Sędzia główny'], ['referee', 'Sędzia główny'], ['assistant', 'Sędzia asystent'], ['technical', 'Sędzia techniczny']]);

// Rodzaj „Mecz sędziowski” nie mówi, w jakiej roli, dlatego brak zapisu pozostaje brakiem.
export function matchRole({ kind, s }) {
  const saved = String(s?.match_role ?? '').trim();
  if (kind === 'technical') return saved && saved !== 'technical' ? 'Rola niejednoznaczna w danych' : roles.get('technical');
  if (saved === 'technical') return 'Rola niejednoznaczna w danych';
  return saved ? roles.get(saved) ?? `Rola w raporcie: ${saved}` : '';
}

export const matchPeriods = [[90, '90 dni'], [180, '6 mies.'], [365, 'Rok'], [wholeHistory, 'Całość'], [customPeriod, 'Własny zakres']];
export const matchDefaults = { period: 365, from: '', to: '', role: 'all', search: '' };
export const noRole = 'Brak roli w danych';
const roleOrder = [...new Set(roles.values())];
export { roleOrder as knownRoles };

const roleOf = ({ parts }) => matchRole(parts[0]) || noRole;

// Tylko role obecne w danych i aktualny wybór. Brak roli jest osobną kategorią, na końcu.
export function matchRoles(found, selected) {
  const labels = new Set(found.map(roleOf));
  if (selected !== 'all') labels.add(selected);
  const rank = label => label === noRole ? roleOrder.length + 1 : (roleOrder.indexOf(label) + 1 || roleOrder.length + 1) - 1;
  return ['all', ...[...labels].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'pl'))];
}

export function matchRange({ period, from, to }, today) {
  if (period === customPeriod) return journalRange({ period, from, to }, today);
  return { from: period === wholeHistory ? earliest : journalRange({ period }, today).from, to: '', error: '' };
}

export const isMatchFiltered = filter => Boolean(filter.search.trim()) || filter.period !== matchDefaults.period || filter.role !== 'all';

// Szukamy tylko w nazwie z zegarka i tytule planu, czyli w opisach widocznych przy meczu.
export function filterMatches(found, filter, { today, planTitle = () => '' } = {}) {
  const range = matchRange(filter, today), words = plain(filter.search).split(/\s+/).filter(Boolean);
  const matching = found.filter(meeting => {
    if (filter.role !== 'all' && roleOf(meeting) !== filter.role) return false;
    const text = plain([...meeting.parts.map(part => part.a?.activity_name), planTitle(meeting)].filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  });
  const inside = range.error ? [] : matching.filter(({ date }) => (!range.from || date >= range.from) && (!range.to || date <= range.to));
  return {
    range, found: inside, outside: range.error ? 0 : matching.length - inside.length,
    // Najnowszy z zawężonej listy nie musi być ostatnim meczem.
    narrowed: Boolean(words.length) || filter.role !== 'all' || Boolean(range.to),
  };
}

const shown = {
  duration: ['Czas aktywności', formatDuration],
  distance: ['Dystans', value => value === null ? '—' : `${fmt(value / 1000, 2)} km`],
  hr: ['Średnie HR', value => value === null ? '—' : `${fmt(value)} bpm`],
  maxHr: ['Maks. HR', value => value === null ? '—' : `${fmt(value)} bpm`],
  load: ['Obciążenie Garmin', value => fmt(value, 1)],
};
export { shown as matchFields };
const fields = Object.entries({ duration: 'duration_s', distance: 'distance_m', hr: 'average_hr_bpm', maxHr: 'max_hr_bpm', load: 'training_load' });
const garminValues = activity => Object.fromEntries(fields.map(([name, field]) => [name, num(activity[field])]));

// Przy niepełnym pomiarze każda część mówi, co w niej jest, a czego brakuje. O braku całej części mówi matchRecord.
function partNotes(names, parts, incomplete = false) {
  const notes = {};
  for (const [name] of fields) {
    const known = parts.filter(values => values[name] !== null).length;
    if (known && (incomplete || known < parts.length)) notes[name] = parts.map((values, i) => `${names[i]}: ${values[name] === null ? 'brak' : shown[name][1](values[name])}`);
  }
  return notes;
}

function single(row) {
  // Bez zapisu Garmin jedynym źródłem jest raport.
  if (!row.a) {
    const values = { duration: row.duration, distance: row.distance, hr: null, maxHr: null, load: null };
    return { values, notes: Object.fromEntries(['duration', 'distance'].filter(name => values[name] !== null).map(name => [name, [row.s?.source === 'manual' ? 'wpisane ręcznie' : 'z raportu']])) };
  }
  return { values: garminValues(row.a), notes: partNotes(partNames(row), (row.a.segments ?? []).map(garminValues), missingParts(row.a) > 0) };
}

// Osobne zapisy z jednym raportem. Suma powstaje tylko wtedy, gdy każdy zapis ma pomiar.
function joined(parts) {
  const all = parts.map(part => garminValues(part.a)), notes = partNotes(parts.map((_, i) => `Zapis ${i + 1}`), all);
  const total = name => all.every(values => values[name] !== null) ? sum(all.map(values => values[name])) : null;
  const peaks = all.map(values => values.maxHr).filter(value => value !== null);
  // Średnich z osobnych zapisów nie łączymy w jedną liczbę.
  if (!notes.hr && all[0].hr !== null) notes.hr = all.map((values, i) => `Zapis ${i + 1}: ${shown.hr[1](values.hr)}`);
  return { values: { duration: total('duration'), distance: total('distance'), hr: null, maxHr: peaks.length ? Math.max(...peaks) : null, load: total('load') }, notes };
}

// Co wiadomo o kompletności. Bez potwierdzenia suma nigdy nie jest wynikiem całego meczu.
export function matchRecord(parts, { values, notes }) {
  const [row] = parts;
  if (parts.length > 1) return { complete: false, text: `Kompletność niepotwierdzona: osobne zapisy z jednego raportu (${parts.length})` };
  if (!row.a) return { complete: false, text: 'Tylko raport, bez zapisu Garmin' };
  const count = row.a.segments?.length ?? 0, missing = missingParts(row.a);
  if (!count) return { complete: false, text: 'Kompletność niepotwierdzona: zapis bez podziału na połowy' };
  if (missing) return { complete: false, text: count === 1 ? `Zapis niepełny: dostępna 1 z ${count + missing} części` : `Zapis niepełny: brakuje ${missing} z ${count + missing} części` };
  const text = count === 2 ? 'obie połowy' : `${count} części`;
  // Pomiar nieznany w całości lub w jednej z części nie nadaje się do porównania.
  const partial = fields.some(([name]) => values[name] === null || notes[name]);
  return partial ? { complete: false, text: `Są ${text}, ale bez kompletu pomiarów` } : { complete: true, text: `Kompletny zapis: ${text}` };
}

// Wartości raportu stoją obok zapisu Garmin i nigdy nie wypełniają brakującego pomiaru.
export function matchReport(parts) {
  if (!parts[0].a || parts.every(({ a }) => num(a.duration_s) !== null && num(a.distance_m) !== null)) return '';
  const report = { duration: num(parts[0].r?.duration_seconds), distance: num(parts[0].r?.distance_m) };
  const text = ['duration', 'distance'].filter(name => report[name] !== null).map(name => shown[name][1](report[name])).join(' · ');
  return text && `Według raportu, osobno od pomiarów Garmin: ${text}`;
}

export function describeMatch({ parts, date }, planTitle = '') {
  const [row] = parts;
  const { values, notes } = parts.length > 1 ? joined(parts) : single(row);
  const name = parts.map(part => part.a?.activity_name).find(Boolean) || planTitle || '';
  return {
    plan: planTitle && planTitle !== name ? planTitle : '',
    date, time: startTime(row), values, notes, record: matchRecord(parts, { values, notes }), report: matchReport(parts),
    name,
    role: matchRole(row), partial: parts.some(part => part.status === 'partial'),
  };
}

export function matchView(meeting, { planTitle = '', formatDate = value => value, href = row => `#session/${encodeURIComponent(row.key)}` } = {}) {
  const match = describeMatch(meeting, planTitle), { parts } = meeting;
  const about = [match.role, match.plan && `Plan: ${match.plan}`, match.partial ? activityStatusLabel({ s: { status: 'partial' } }) : ''].filter(Boolean).join(' · ');
  const links = parts.length > 1
    ? parts.map((part, i) => `<a href="${esc(href(part))}">Zapis ${i + 1}${startTime(part) ? ` · ${startTime(part)}` : ''} →</a>`).join('')
    : `<a href="${esc(href(parts[0]))}">${parts[0].a?.segments?.length ? 'Szczegóły i połowy' : 'Szczegóły'} →</a>`;
  return `<article class="match"><div class="match-head"><p class="mono">${esc([formatDate(match.date), match.time].filter(Boolean).join(' · '))}</p>
   <h4>${esc(match.name || 'Mecz bez nazwy w danych')}</h4>${about ? `<p class="small">${esc(about)}</p>` : ''}</div>
   <dl class="match-values">${Object.entries(shown).map(([name, [label, text]]) =>
    `<div><dt>${label}</dt><dd>${esc(text(match.values[name]))}${(match.notes[name] ?? []).map(note => `<small>${esc(note.replace(/(?<=: .*) /g, '\u00a0'))}</small>`).join('')}</dd></div>`).join('')}</dl>
   ${match.report ? `<p class="small">${esc(match.report)}</p>` : ''}
   <div class="match-foot"><p class="small${match.record.complete ? '' : ' warn'}">${esc(match.record.text)}</p><div class="match-links">${links}</div></div></article>`;
}
