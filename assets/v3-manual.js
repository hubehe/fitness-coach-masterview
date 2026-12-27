// Trening dodany ręcznie: formularz, sprawdzenie wartości i szkic do czasu potwierdzenia zapisu.
import { date as shortDate, esc, types } from './v3-model.js';
import { isPlanDate } from './v3-state.js';
import { activityStatusLabel, sessionStatusLabel } from './v3-format.js';
import { groups } from './v3-journal.js';
import { accountMemory } from './v3-report.js';
import { startTime } from './v3-running.js';

export const isManual = row => row.s?.source === 'manual';
const kinds = Object.entries(types).filter(([kind]) => kind !== 'unknown');
export const kindGroups = groups.map(([group, label]) => ({ label, kinds: kinds.filter(([, type]) => type[1] === group) })).filter(({ kinds }) => kinds.length);
export const statuses = [['completed', 'Wykonany w całości'], ['partial', 'Wykonany częściowo']];
const roles = [['', 'Nie podaję'], ['referee', 'Sędzia główny'], ['assistant', 'Sędzia asystent']];
const oldest = '2000-01-01';

// Czas i dystans mają miejsce w bazie tylko przy biegach i meczach.
export const hasMeasures = kind => ['endurance', 'speed', 'match'].includes(types[kind]?.[1]);

const number = (written, places) => new RegExp(`^\\d{1,4}([.,]\\d{1,${places}})?$`).test(written) ? Number(written.replace(',', '.')) : NaN;
function readMeasure(input, places, max) {
  const written = input.trim();
  if (!written) return { value: null };
  const value = number(written, places);
  return value > 0 && value <= max ? { value } : { error: `Wpisz liczbę większą od 0, najwyżej ${max}, albo zostaw puste.` };
}

// Puste pole nie trafia do zapisu. Pola ukryte dla danego rodzaju też nie.
export function readManual(fields, today) {
  const errors = {}, session = { date: fields.date, kind: fields.kind, status: fields.status };
  if (!isPlanDate(fields.date) || fields.date < oldest) errors.date = 'Podaj datę treningu.';
  else if (fields.date > today) errors.date = 'Data nie może być z przyszłości.';
  if (!types[fields.kind] || fields.kind === 'unknown') errors.kind = 'Wybierz rodzaj treningu.';
  if (!statuses.some(([status]) => status === fields.status)) errors.status = 'Wybierz status.';
  if (fields.kind === 'match' && fields.role) session.match_role = fields.role;
  if (hasMeasures(fields.kind)) {
    const minutes = readMeasure(fields.minutes, 2, 1440), km = readMeasure(fields.km, 3, 300);
    if (minutes.error) errors.minutes = minutes.error;
    else if (minutes.value !== null) session.duration_seconds = Math.round(minutes.value * 6000) / 100;
    if (km.error) errors.km = km.error;
    else if (km.value !== null) session.distance_m = Math.round(km.value * 1000);
  }
  return { session, errors };
}

// Jeden formularz to jeden numer zapisu, także po poprawce. Nieznany wynik poprzedniej próby nie może dać drugiego treningu.
export function createManualDraft(newId = () => crypto.randomUUID()) {
  const memory = accountMemory(() => ({ draft: null }));
  const blank = date => ({ date, kind: '', status: 'completed', role: '', minutes: '', km: '' });
  return {
    setAccount: memory.setAccount,
    suspend: memory.suspend,
    open(date) {
      if (!memory.current) return null;
      return memory.current.draft ??= { id: newId(), fields: blank(date), opened: date, sent: false, saved: null };
    },
    started() {
      const draft = memory.current?.draft;
      return Boolean(draft) && (draft.sent || JSON.stringify(draft.fields) !== JSON.stringify(blank(draft.opened)));
    },
    // Świadomy zapis osobnego treningu po tym, jak poprzednia próba okazała się udana.
    renew(draft) { Object.assign(draft, { id: newId(), sent: false, saved: null }); },
    clear() { if (memory.current) memory.current.draft = null; },
  };
}
export const createBody = (id, session) => ({ action: 'create', request_id: id, session });

export function manualFailure({ status, body } = {}) {
  if (body?.error === 'already_created') return { text: 'Poprzednia próba jednak się udała i ten trening jest już zapisany. Ostatnich zmian nie zapisano.', saved: body };
  if (body?.error === 'request_reused') return { text: 'Nie zapisano. Spróbuj ponownie.', renew: true };
  if (status === 401) return { text: 'Nie zapisano treningu. Zaloguj się ponownie na to samo konto, a wpisane wartości wrócą.', signedOut: true };
  if (status === 403) return { text: 'Nie zapisano treningu. To konto nie ma dostępu do danych.', signedOut: true };
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return { text: 'Nie zapisano. Serwer nie przyjął treningu. Sprawdź wpisane wartości.' };
  return { text: 'Nie wiadomo, czy trening został zapisany. Sprawdź połączenie i zapisz ponownie. Nic się nie zdubluje.' };
}

export const describe = ({ kind, date, status }) => `${types[kind]?.[0] ?? 'Trening'}, ${shortDate(date)}.${String(date).slice(0, 4)}, ${sessionStatusLabel(status).toLowerCase()}`;

// Zapisy z wybranego dnia, żeby nie dodać drugi raz tego, co przyszło już z zegarka.
export function sameDayNote(rows, date) {
  const found = rows.filter(row => row.date === date && row.status !== 'planned' && row.status !== 'cancelled');
  return found.length ? `Tego dnia masz już: ${found.map(row => [row.name, startTime(row), activityStatusLabel(row) === 'Wykonano częściowo' ? 'częściowo' : ''].filter(Boolean).join(', ')).join('; ')}. Dodaj tylko inny trening.` : '';
}

const field = (id, label, control, error = '') => `<div class="report-field"><label for="manual-${id}">${label}</label>${control}<p class="small report-state" id="manual-${id}-state">${esc(error)}</p></div>`;
const attributes = (id, errors) => `id="manual-${id}" data-manual-field="${id}" aria-describedby="manual-${id}-state"${errors[id] ? ' aria-invalid="true"' : ''}`;
const options = (list, value) => list.map(([key, label]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(label)}</option>`).join('');

export function manualForm({ fields }, { today, note = '', errors = {} }) {
  const measure = (id, label) => field(id, label, `<input ${attributes(id, errors)} type="text" inputmode="decimal" autocomplete="off" maxlength="8" value="${esc(fields[id])}">`, errors[id]);
  return `${field('date', 'Data', `<input ${attributes('date', errors)} type="date" min="${oldest}" max="${esc(today)}" value="${esc(fields.date)}">`, errors.date)}
   <p class="small warn" id="manual-same-day">${esc(note)}</p>
   ${field('kind', 'Rodzaj treningu', `<select ${attributes('kind', errors)}><option value="">Wybierz rodzaj</option>${kindGroups.map(({ label, kinds }) =>
    `<optgroup label="${esc(label)}">${options(kinds.map(([kind, [name]]) => [kind, name]), fields.kind)}</optgroup>`).join('')}</select>`, errors.kind)}
   <div class="report-field"><span class="manual-label" id="manual-status-label">Status</span><div class="manual-status" role="group" aria-labelledby="manual-status-label">${statuses.map(([status, label]) =>
    `<button type="button" data-manual-status="${status}" aria-pressed="${fields.status === status}">${label}</button>`).join('')}</div></div>
   ${fields.kind === 'match' ? field('role', 'Rola (opcjonalnie)', `<select ${attributes('role', errors)}>${options(roles, fields.role)}</select>`) : ''}
   ${hasMeasures(fields.kind) ? `<div class="manual-pair">${measure('minutes', 'Czas w minutach (opcjonalnie)')}${measure('km', 'Dystans w km (opcjonalnie)')}</div>` : ''}`;
}
