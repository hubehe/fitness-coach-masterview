import { date as shortDate, esc, fmt, missingParts, num } from './v3-model.js';
import { formatCount, formatDuration } from './v3-format.js';
import { recordedScopes } from './v3-running.js';

// Tylko nazwa rodzaju zapisu z zegarka albo raportu. Nie wpływa na klasyfikację.
const sourceTypes = new Map([
  ['running', 'Bieg'], ['trail_running', 'Bieg w terenie'], ['treadmill_running', 'Bieg na bieżni'], ['track_running', 'Bieg na stadionie'],
  ['walking', 'Marsz'], ['hiking', 'Wędrówka'], ['cycling', 'Rower'], ['indoor_cycling', 'Rower stacjonarny'], ['lap_swimming', 'Pływanie'],
  ['open_water_swimming', 'Pływanie'], ['strength_training', 'Trening siłowy'], ['strength', 'Trening siłowy'], ['soccer', 'Piłka nożna'], ['yoga', 'Joga'],
]);
const setKind = 'określ rodzaj';

// Nazwa na ekranie: tytuł powiązanego planu, nazwa z Garmina, rozpoznany rodzaj, typ źródłowy. Rodzaj do analiz zostaje w row.kind.
export function displayName(row, plans = []) {
  const title = plans.length === 1 ? String(plans[0].title ?? '').trim() : '';
  if (title) return title;
  const recorded = String(row.a?.activity_name ?? '').trim();
  if (recorded) return recorded;
  if (row.kind !== 'unknown') return row.name;
  return `${sourceTypes.get(row.a?.activity_type) ?? sourceTypes.get(row.s?.session_type) ?? 'Aktywność'} · ${setKind}`;
}

const km = value => `${fmt(value / 1000, 2)} km`;
// Przy biegu i meczu brak dystansu lub czasu jest widoczny jako „—”, także zanim rodzaj zostanie ustalony.
const measured = row => ['endurance', 'speed', 'match'].includes(row.group) || /running$/.test(row.a?.activity_type ?? '');

// Dwa wyniki wiersza. Garmin podaje tylko cały zapis, a wartość z raportu nigdy nie wypełnia luki w pomiarze.
export function rowResults(row) {
  if (row.group === 'strength') {
    const seconds = num(row.a?.duration_s);
    return {
      main: row.sets.length ? formatCount(row.sets.length, 'set') : '—',
      side: row.rpe !== null ? `RPE ${fmt(row.rpe, 1)}` : seconds === null ? '' : formatDuration(seconds), note: '',
    };
  }
  const { distance, duration } = recordedScopes(row)[0], missing = measured(row) ? '—' : '';
  const main = distance === null ? missing : km(distance), side = duration === null ? missing : formatDuration(duration);
  if (row.a) return { main, side, note: missingParts(row.a) > 0 ? 'zapis niepełny' : '' };
  // Raport nie mówi, czy biegowy czas i dystans obejmują całość, czy część główną.
  return { main, side, note: missing && (distance !== null || duration !== null) ? 'zakres niepewny' : '' };
}

export function recentRow(row, { name, href }) {
  const { main, side, note } = rowResults(row), unnamed = row.kind === 'unknown' && !name.endsWith(setKind);
  return `<a class="recent-row" href="${esc(href)}"><span class="recent-date">${esc(shortDate(row.date))}</span>
   <span class="recent-name"><strong>${esc(name)}</strong>${unnamed ? ' <em>Określ rodzaj</em>' : ''}</span>
   <span class="recent-source">${esc(row.source)}${row.fit ? ' · FIT' : ''}</span>
   <span class="recent-main">${esc(main)}</span><span class="recent-side">${esc(side)}${note ? `<small>${esc(note)}</small>` : ''}</span><span class="recent-go" aria-hidden="true">›</span></a>`;
}

export const recentHead = '<div class="recent-row recent-head" aria-hidden="true"><span>Data</span><span>Trening</span><span>Źródło</span><span class="recent-main">Dystans / serie</span><span class="recent-side">Czas / RPE sesji</span><span></span></div>';
