// Łączenie treningu dodanego ręcznie z aktywnością Garmin. Parę zawsze wskazuje użytkownik.
import { date as shortDate, esc, fmt } from './v3-model.js';
import { formatDuration, sessionStatusLabel } from './v3-format.js';
import { isManual } from './v3-manual.js';
import { hasReport, reportFields, valueText } from './v3-report.js';
import { startTime } from './v3-running.js';

export const canLink = row => Boolean(row) && isManual(row) && !row.a && ['completed', 'partial'].includes(row.s.status);

// Aktywność z raportem spoza aplikacji albo połowa meczu należy już do innego treningu.
export const linkCandidates = (rows, row) => rows
  .filter(other => other.a && !other.s && other.a.session_id == null && !other.a.segments?.length && other.date === row.date)
  .toSorted((a, b) => String(a.a.started_at_utc).localeCompare(String(b.a.started_at_utc)));

// Po połączeniu trening ma klucz aktywności, a wcześniejszy adres nadal do niego prowadzi.
export const isSession = (row, id) => row.key === id || (row.s != null && `s:${row.s.id}` === id);

export const linkBody = (row, other) => ({ action: 'link', target: `s:${row.s.id}`, activity: `g:${other.a.garmin_activity_id}` });

const measures = row => [row.duration === null ? '' : formatDuration(row.duration), row.distance === null ? '' : `${fmt(row.distance / 1000, 2)} km`].filter(Boolean).join(' · ');
const fullDate = value => `${shortDate(value)}.${String(value).slice(0, 4)}`;

export function candidateList(row, candidates, { limited = false } = {}) {
  const intro = `<p>${esc(row.name)}, ${esc(fullDate(row.date))}. Wskaż zapis z zegarka, który dotyczy tego samego treningu.</p>`;
  const note = limited ? '<p class="small warn">Widać tylko pobrane aktywności. Tego dnia może ich być więcej.</p>' : '';
  if (!candidates.length) return `${intro}${note}<p class="empty">Nie ma wolnej aktywności Garmin z tego dnia. Jeżeli zegarek jeszcze jej nie przesłał, wróć tu po synchronizacji.</p>`;
  return `${intro}${note}<ul class="link-list">${candidates.map((other, i) => `<li><button type="button" data-link-choice="${i}">
    <strong>${esc([startTime(other), other.a.activity_name || other.name].filter(Boolean).join(' · '))}</strong>
    <span>${esc([other.name, measures(other) || 'bez czasu i dystansu'].join(' · '))}</span></button></li>`).join('')}</ul>`;
}

const facts = (title, rows) => `<h3>${title}</h3><dl class="report-saved link-facts">${rows.filter(([, value]) => value).map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
const reportSummary = ({ report }) => hasReport(report) ? reportFields.filter(field => report.values[field] !== null)
  .map(field => field === 'notes' ? 'notatka' : `${{ session_rpe: 'RPE sesji', pain_level: 'ból', pain_location: 'miejsce bólu' }[field]} ${valueText(field, report.values[field])}`).join(', ') : '';

export function linkSummary(row, other) {
  // Rodzaj wybrany przez użytkownika przy aktywności ma pierwszeństwo.
  const kind = other.classification === 'użytkownik' ? other : row;
  return `${facts('Twój zapis', [['Trening', row.name], ['Data', fullDate(row.date)], ['Status', sessionStatusLabel(row.status)], ['Wpisane ręcznie', measures(row)],
    ['Raport', reportSummary(row)], ['Zapisane serie', row.sets.length ? String(row.sets.length) : '']])}
   ${facts('Aktywność Garmin', [['Nazwa', other.a.activity_name], ['Początek', [fullDate(other.date), startTime(other)].filter(Boolean).join(', godz. ')], ['Rodzaj', other.name], ['Pomiary', measures(other)], ['Raport', reportSummary(other)]])}
   <p><strong>Po połączeniu to będzie jeden trening: ${esc(kind.name)}.</strong> Pomiary będą z Garmina, a status, raport i serie z obu zapisów zostaną.${measures(row) ? ' Czas i dystans wpisane ręcznie zostaną w bazie, ale na ekranie pokażą się tylko tam, gdzie zegarek nie ma pomiaru.' : ''}</p>
   <p class="small warn">Połączenia nie da się cofnąć w aplikacji.</p>`;
}

// `refresh` oznacza, że na serwerze jest już inaczej niż na ekranie.
export function linkFailure({ status, body } = {}) {
  const known = {
    activity_taken: { text: 'Nie połączono. Ta aktywność należy już do innego treningu.', refresh: true },
    session_linked: { text: 'Nie połączono. Ten trening jest już połączony z inną aktywnością.', refresh: true },
    session_not_found: { text: 'Nie połączono. Tego treningu nie ma już w bazie.', refresh: true },
    activity_not_found: { text: 'Nie połączono. Tej aktywności nie ma już w bazie.', refresh: true },
    other_date: { text: 'Nie połączono. Aktywność jest z innego dnia albo nie ma godziny rozpoczęcia.' },
    not_manual: { text: 'Nie połączono. Ten trening nie został dodany ręcznie w aplikacji.' },
    report_conflict: { text: 'Nie połączono, nic się nie zmieniło. Oba zapisy mają własne raporty i aplikacja nie wybierze za Ciebie, który jest właściwy. Zostają dwa osobne treningi.' },
  }[body?.error];
  if (known) return known;
  if (status === 401 || status === 403) return { text: 'Nie połączono. Zaloguj się ponownie i spróbuj jeszcze raz.', signedOut: true };
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return { text: 'Nie połączono. Serwer nie przyjął tej pary.' };
  return { text: 'Nie wiadomo, czy udało się połączyć. Sprawdź połączenie z internetem i zatwierdź ponownie. Powtórka niczego nie zepsuje.' };
}
