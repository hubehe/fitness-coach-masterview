// Trwały zapis treningu z trybu siłowego. Wysyłane są tylko serie oznaczone jako wykonane, nigdy sam plan.
import { day, esc, types } from './v3-model.js';
import { formatCount } from './v3-format.js';
import { describe, statuses } from './v3-manual.js';
import { isPlanDate } from './v3-state.js';
import { startTime } from './v3-running.js';
import { actualLoadText, actualText, decimal, itemOrder, loadBounds, pendingInput, plannedText, positions, setRecord, shortLabel, workBounds } from './v3-strength.js';

const performed = row => ['completed', 'partial'].includes(row.s?.status);

// Tabela serii ma tylko kilogramy, bez sposobu liczenia. Zapis trenera i strony trafiają do notatki, nic nie jest przeliczane.
function setPayload(set, actual) {
  const { load, work } = set, notes = [], values = {};
  const loadText = actualLoadText(load, actual), kilograms = !load?.unit || /^kg$/i.test(load.unit);
  if (set.type === 'warmup') notes.push('seria rozgrzewkowa');
  if (loadText && (load?.kind === 'bodyweight' || load?.kind === 'text' || load?.prefix || load?.suffix || !kilograms)) {
    notes.push(load.kind === 'text' ? `${loadText}, ciężar w planie: ${load.text}` : loadText);
  }
  if (actual.load != null && load?.kind !== 'assist' && kilograms) values.load_kg = actual.load;
  if (actual.work != null) {
    values[work.kind === 'time' ? 'duration_seconds' : 'repetitions'] = actual.work;
    const side = work.side.trim().replace(/^\/\s*/, 'na ');
    if (side) notes.push(`${decimal(actual.work)}${work.kind === 'time' ? ' s' : ' powt.'} ${side}`);
  }
  if (actual.rpe != null) values.rpe = actual.rpe;
  if (!Object.keys(values).length && !loadText) notes.push('wykonano bez podanego wyniku');
  return { ...values, ...(notes.length ? { reported_notes: notes.join('; ') } : {}) };
}

const outside = (value, bounds) => value != null && bounds !== null && (value < bounds[0] || value > bounds[1]);
const differs = ({ load, work }, actual) => outside(actual.work, workBounds(work)) || outside(actual.load, loadBounds(load)) ||
  (load?.kind === 'bodyweight' && actual.load != null);
const places = (value, count) => value == null || Math.abs(value * 10 ** count - Math.round(value * 10 ** count)) < 1e-6;

// Co trafi do bazy, a co nie. Kolejność ćwiczeń to kolejność wykonania ze szkicu.
export function saveOverview(state, items) {
  const result = { sets: [], exercises: [], changed: [], missing: [], skipped: [], unconfirmed: [], unsaved: [], blocks: [], problems: [] };
  itemOrder(state, items).forEach((index, place) => {
    const item = items[index], groups = { done: [], skipped: [], todo: [] }, missing = new Map();
    for (let i = 0; i < positions(item); i++) {
      const record = setRecord(state, index, i), status = record.status ?? 'todo';
      groups[status].push(i);
      if (item.type !== 'sets') continue;
      const set = item.sets[i], label = `${item.title}, ${shortLabel(set)}`;
      if (status !== 'skipped' && pendingInput(set, record)) result.unsaved.push(`${label}: ${pendingInput(set, record)}`);
      if (status !== 'done') continue;
      const { actual } = record;
      result.sets.push({ exercise_order: place + 1, set_number: i + 1, exercise_name: item.title, ...setPayload(set, actual) });
      if (differs(set, actual)) result.changed.push(`${label}: plan ${plannedText(set)}, wykonanie ${actualText(set, actual)}`);
      if (!places(actual.load, 2) || !places(actual.rpe, 1) || !places(actual.work, 2)) result.problems.push(`${label}: skróć wynik do dwóch miejsc po przecinku, a RPE do jednego.`);
      const lacks = [actual.work == null && (set.work.kind === 'time' ? 'czas' : 'powtórzenia'),
        set.load && set.load.kind !== 'text' && actual.load == null && !actual.bodyweight && 'ciężar', actual.rpe == null && 'RPE'].filter(Boolean);
      for (const name of lacks) missing.set(name, [...(missing.get(name) ?? []), shortLabel(set)]);
    }
    if (item.type !== 'sets') {
      result.blocks.push(`${item.title}: ${{ done: 'wykonane', skipped: 'pominięte', todo: 'bez potwierdzenia' }[groups.done.length ? 'done' : groups.skipped.length ? 'skipped' : 'todo']}`);
      return;
    }
    if (item.title.length > 160) result.problems.push(`${item.title.slice(0, 60)}…: nazwa ćwiczenia ma ponad 160 znaków.`);
    const names = list => list.map(i => shortLabel(item.sets[i])).join(', '), whole = list => list.length === positions(item) ? 'całe ćwiczenie' : names(list);
    if (groups.done.length) result.exercises.push({ title: item.title, sets: groups.done.map(i => `${shortLabel(item.sets[i])}: ${actualText(item.sets[i], setRecord(state, index, i).actual)}`) });
    if (groups.skipped.length) result.skipped.push(`${item.title}: ${whole(groups.skipped)}`);
    if (groups.todo.length) result.unconfirmed.push(`${item.title}: ${whole(groups.todo)}`);
    if (missing.size) result.missing.push(`${item.title}: ${[...missing].map(([name, sets]) => `${name} (${sets.join(', ')})`).join('; ')}`);
  });
  return result;
}

// Wykonane treningi siłowe z tygodnia przed datą planu i po niej. Trening z seriami jest widoczny, ale nie do wyboru.
export const saveTargets = (rows, plan) => rows.filter(row => performed(row) && row.s.session_type === 'strength' &&
  row.date >= day(-7, plan.plan_date) && row.date <= day(7, plan.plan_date));

// Cel poprzedniej, niepotwierdzonej próby. `made` oznacza trening utworzony przez ten szkic.
export function previousTarget(save, rows) {
  if (!save || save.done) return null;
  const own = `s:${save.id}`, target = save.target ?? own, row = rows.find(item => item.s && `s:${item.s.id}` === target);
  if (row) return { target, date: row.date, kind: row.kind, status: row.status, made: target === own };
  return save.target && save.session ? { target, ...save.session, made: target === own } : null;
}

export const newSession = (fields, plan) => ({ date: fields.date, kind: plan.kind, status: fields.status });
export const setsBody = (target, sets) => ({ action: 'save_sets', target, sets });

export function saveProblem({ choice, date, status }, today) {
  if (!choice) return { text: 'Wybierz, do którego treningu zapisać serie.', field: 'choice' };
  if (choice !== 'new') return null;
  if (!isPlanDate(date) || date < '2000-01-01') return { text: 'Podaj datę treningu.', field: 'date' };
  if (date > today) return { text: 'Data nie może być z przyszłości.', field: 'date' };
  return statuses.some(([value]) => value === status) ? null : { text: 'Wybierz, czy trening jest wykonany w całości, czy częściowo.', field: 'status' };
}

const group = (title, lines, className = '') => lines.length ? `<h3${className && ` class="${className}"`}>${title}</h3><ul class="save-list">${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : '';

export function saveForm(plan, overview, targets, fields, { tried, today, watch = [], note = '', reports = false }) {
  const { sets, exercises } = overview;
  const option = (value, label, detail) => `<label class="save-option"><input type="radio" name="save-target" value="${esc(value)}"${
    fields.choice === value ? ' checked' : ''}><span><strong>${esc(label)}</strong><span class="small">${esc(detail)}</span></span></label>`;
  const others = targets.filter(row => `s:${row.s.id}` !== tried?.target), full = others.filter(row => row.sets.length);
  const extra = fields.choice === 'new' && !tried?.made ? `<div class="save-new"><div class="report-field"><label for="save-date">Data wykonania</label><input id="save-date" type="date" min="2000-01-01" max="${esc(today)}" value="${esc(fields.date)}"></div>
    <div class="report-field"><span class="manual-label" id="save-status-label">Status</span><div class="manual-status" role="group" aria-labelledby="save-status-label">${statuses.map(([status, label]) =>
    `<button type="button" data-save-status="${status}" aria-pressed="${fields.status === status}">${label}</button>`).join('')}</div></div>
    ${watch.length ? `<p class="small warn">Zegarek ma już tego dnia trening siłowy (${esc(watch.map(row => startTime(row) || 'bez godziny').join(', '))}). Po zapisie połącz oba w szczegółach treningu, inaczej policzą się osobno.</p>` : ''}</div>` : '';
  return `<p><strong>${esc(plan.title || 'Trening siłowy')}</strong></p>
   ${group('Popraw przed zapisem', overview.problems, 'warn')}
   <h3>Zapisze się: ${esc(formatCount(sets.length, 'set'))}</h3>
   ${exercises.map(({ title, sets: lines }) => `<div class="save-exercise"><strong>${esc(title)}</strong><ul class="save-list">${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul></div>`).join('')}
   ${group('Inaczej niż w planie', overview.changed)}${group('Brakuje', overview.missing)}
   ${group('Nie zapisze się: pominięte', overview.skipped)}${group('Nie zapisze się: bez potwierdzenia', overview.unconfirmed)}
   ${group('Nie zapisze się: wpisane, ale niezatwierdzone', overview.unsaved, 'warn')}
   ${group('Nie zapisze się: bloki opisowe', overview.blocks)}
   ${note ? `<p class="small">${reports ? 'Notatka trafi do formularza raportu, który otworzy się po zapisie.' : 'Notatka zostanie w szkicu, bo serwer nie przyjmuje jeszcze raportów.'}</p>` : ''}
   <fieldset class="save-targets"><legend>Do którego treningu?</legend>
   ${tried ? option(tried.target, describe(tried), `${tried.made ? 'Utworzony' : 'Wybrany'} w poprzedniej próbie. Zapis serii jest niepotwierdzony.`) : ''}
   ${others.filter(row => !row.sets.length).map(row => option(`s:${row.s.id}`, [describe(row), startTime(row)].filter(Boolean).join(', '),
    `${row.source}${row.a?.activity_name ? ` · ${row.a.activity_name}` : ''}`)).join('')}
   ${tried?.made ? '' : option('new', 'Nowy trening', `${types[plan.kind]?.[0] ?? 'Trening siłowy'}, dodany ręcznie`)}
   ${full.length ? `<p class="small">Mają już zapisane serie, więc nie można ich wybrać: ${esc(full.map(describe).join('; '))}.</p>` : ''}</fieldset>${extra}`;
}

export function strengthFailure({ status, body } = {}, step) {
  const code = body?.error;
  if (code === 'sets_exist') return { text: 'Nie zapisano. Ten trening ma już inne serie i aplikacja ich nie nadpisze. Sprawdź je, bo mogą pochodzić z poprzedniej próby.', show: true, refused: true };
  if (code === 'not_strength') return { text: 'Nie zapisano. Wybrany trening nie jest treningiem siłowym.', refused: true };
  if (code === 'not_performed') return { text: 'Nie zapisano. Wybrany trening nie jest oznaczony jako wykonany.', refused: true };
  if (code === 'session_not_found') return { text: 'Nie zapisano. Tego treningu nie ma już w bazie. Wybierz inny.', refused: true };
  if (code === 'already_created') return { text: 'Poprzednia próba utworzyła już ten trening. Sprawdź jego datę i status, a potem zapisz ponownie.', created: body };
  if (code === 'request_reused') return { text: 'Nie zapisano. Spróbuj ponownie.', renew: true };
  if (status === 401 || status === 403) return { text: `Nie zapisano serii. ${status === 401 ? 'Zaloguj się ponownie na to samo konto, a szkic wróci.' : 'To konto nie ma dostępu do danych.'}`, signedOut: true };
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return { text: step === 'create' ? 'Nie zapisano. Serwer nie przyjął treningu.' : 'Nie zapisano. Serwer nie przyjął serii. Szkic zostaje bez zmian.' };
  return { text: 'Nie wiadomo, czy wszystko się zapisało. Szkic zostaje. Sprawdź połączenie i zapisz ponownie, nic się nie zdubluje.' };
}
