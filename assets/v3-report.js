// Raport zawodnika: odczyt, formularz, korekta i niezapisany szkic. Zapis nie zmienia treningu ani planu.
import { esc, fmt, num } from './v3-model.js';

const labels = {
  session_rpe: 'Odczuwany wysiłek (RPE sesji)', pain_level: 'Ból', pain_location: 'Lokalizacja bólu', notes: 'Notatka',
};
export const reportFields = Object.keys(labels);
const scales = new Set(['session_rpe', 'pain_level']);
const limits = { pain_location: 500, notes: 20000 };
const text = value => String(value ?? '').trim() || null;

// Starszy serwer zna tylko tekst o bólu. Nie zgadujemy, która jego część jest liczbą.
function sourceReport(session) {
  return {
    values: { session_rpe: num(session?.session_rpe), pain_level: null, pain_location: text(session?.pain_report), notes: text(session?.user_notes) },
    pain_report: session?.pain_report ?? null, saved_at: null, version: 0,
  };
}

export const reportTarget = row => row.s ? `s:${row.s.id}` : row.a ? `g:${row.a.garmin_activity_id}` : null;
// Zapis z Garmina to wykonany trening. O sesji rozstrzyga jej status.
export const canReport = row => Boolean(row) && (row.s ? ['completed', 'partial'].includes(row.s.status) : Boolean(row.a));

// Wersja 0 to domyślny pusty raport. Zapisany raport ma wersję także po wyczyszczeniu pól.
export const isReportSaved = report => Boolean(report?.version);

// Zapis z tej karty jest widoczny od razu, dopóki dane z serwera nie będą nowsze.
export function withReports(rows, saved = new Map(), fetched = null) {
  return rows.map(row => {
    const loaded = row.s?.report ?? row.a?.report ?? sourceReport(row.s), local = saved.get(reportTarget(row));
    const newer = local && (local.report.version > loaded.version || (local.report.version === loaded.version && local.fetched === fetched));
    const report = newer ? local.report : loaded;
    return { ...row, report, rpe: num(report.values.session_rpe), ...(!row.s && isReportSaved(report) ? { source: 'Garmin + raport' } : {}) };
  });
}

export const hasReport = report => reportFields.some(field => report.values[field] !== null);
// Przy bólu 0/10 nie ma czego lokalizować.
export const missingFields = ({ values }) => reportFields.filter(field =>
  values[field] === null && !(field === 'pain_location' && values.pain_level === 0));

export function reportAction(row, draft) {
  if (!canReport(row)) return '';
  if (draft) return 'Dokończ raport';
  if (!hasReport(row.report)) return 'Dodaj raport';
  return missingFields(row.report).length ? 'Uzupełnij raport' : '';
}
export const editAction = (row, draft) => !canReport(row) || !hasReport(row.report) ? '' : draft ? 'Dokończ raport' : 'Edytuj raport';

// Puste pole to brak danych, a wpisane zero jest zerem.
export function readField(field, input) {
  const written = input.trim();
  if (!written) return { value: null };
  if (scales.has(field)) {
    const value = Number(written.replace(',', '.'));
    return /^\d{1,2}([.,]\d)?$/.test(written) && value <= 10 ? { value } : { error: 'Wpisz liczbę od 0 do 10, najwyżej z jednym miejscem po przecinku.' };
  }
  return written.length <= limits[field] ? { value: written } : { error: `Skróć tekst do ${fmt(limits[field])} znaków.` };
}

export const valueText = (field, value) => value === null ? 'Brak danych' : scales.has(field) ? `${fmt(value, Number.isInteger(value) ? 0 : 1)}/10` : value;

const plain = value => value === null ? '' : typeof value === 'number' ? String(value).replace('.', ',') : value;
const tidy = value => value.replace(/\r\n?/g, '\n').trim();
const touched = ({ fields, base }, field) => tidy(fields[field]) !== tidy(plain(base.values[field]));

// Zmiany względem raportu, który widzi użytkownik. Bez korekt zapisane pola zostają nietknięte.
export function submission(draft, editable) {
  const before = {}, values = {}, errors = {}, left = {};
  for (const field of reportFields.filter(name => touched(draft, name))) {
    const { value, error } = readField(field, draft.fields[field]), known = draft.base.values[field];
    if (known !== null && !editable) left[field] = draft.fields[field].trim();
    else if (error) errors[field] = error;
    else if (value !== known) { values[field] = value; before[field] = known; }
  }
  return { before, values, errors, left };
}

// Samo dopisanie pustych pól nie jest korektą i nie wymaga dodatkowego potwierdzenia.
export const isCorrection = ({ before }) => Object.values(before).some(value => value !== null);
export function saveBody(target, draft, { before, values }) {
  return isCorrection({ before }) ? { action: 'correct', target, version: draft.base.version, before, values } : { action: 'report', target, values };
}

// Nowsza wersja raportu: wpisy użytkownika zostają, a nieruszone pola pokazują aktualne wartości.
export function rebase(draft, report) {
  const same = (field, other) => draft.base.values[field] === other.values[field];
  if (draft.base.version === report.version && reportFields.every(field => same(field, report))) return false;
  draft.clash = reportFields.filter(field => touched(draft, field) && !same(field, report));
  for (const field of reportFields) if (!touched(draft, field)) draft.fields[field] = plain(report.values[field]);
  draft.base = report;
  draft.clash = draft.clash.filter(field => touched(draft, field));
  return true;
}

// Wpisane wartości żyją tylko w pamięci karty i należą do konta. Zasady są takie jak w szkicach treningu.
export function accountMemory(create) {
  let account = null, suspended = null;
  return {
    get current() { return account?.data ?? null; },
    setAccount(id) {
      if (id && account?.id === id) return;
      account = id ? suspended?.id === id ? suspended : { id, data: create() } : null;
      suspended = null;
    },
    suspend() {
      if (account) suspended = account;
      account = null;
    },
  };
}

export function createReportDrafts(newId = () => crypto.randomUUID()) {
  const memory = accountMemory(() => new Map());
  return {
    setAccount: memory.setAccount,
    suspend: memory.suspend,
    open(target, report) {
      const drafts = memory.current;
      if (!drafts) return null;
      if (!drafts.has(target)) {
        drafts.set(target, { base: report, fields: Object.fromEntries(reportFields.map(field => [field, plain(report.values[field])])), clash: [], request: null });
      }
      return drafts.get(target);
    },
    started(target) {
      const draft = memory.current?.get(target);
      return Boolean(draft) && reportFields.some(field => touched(draft, field));
    },
    remove(target) { memory.current?.delete(target); },
    // Ta sama treść zachowuje numer zapisu, więc ponowienie po zerwanym połączeniu niczego nie dubluje.
    request(draft, body) {
      const content = JSON.stringify(body);
      if (draft.request?.content !== content) draft.request = { content, id: newId() };
      return { ...body, request_id: draft.request.id };
    },
  };
}

// Co wiadomo po nieudanym zapisie. Bez odpowiedzi serwera wynik pozostaje nieznany.
export function saveFailure({ status, body } = {}) {
  const code = body?.error;
  if (code === 'already_reported') return { text: 'Nie zapisano. Część raportu jest już zapisana i pozostaje bez zmian. Sprawdź ją poniżej i zapisz pozostałe pola.', report: body.report };
  if (code === 'conflict') return { text: 'Nie zapisano. Raport zmienił się od otwarcia formularza. Formularz pokazuje teraz aktualną wersję, a Twoje wpisy zostały. Sprawdź je i zapisz ponownie.', report: body.report };
  if (code === 'no_report') return { text: 'Nie zapisano. Tego raportu nie ma już na serwerze. Zapisz go jeszcze raz.', report: body.report };
  if (code === 'not_found') return { text: 'Nie zapisano. Tego treningu nie ma już w bazie. Odśwież dane i sprawdź trening.' };
  if (code === 'not_performed') return { text: 'Nie zapisano. Ten trening nie jest oznaczony jako wykonany.', report: body.report };
  if (code === 'request_reused' || code === 'busy') return { text: 'Nie zapisano. Spróbuj ponownie.', renew: true, report: body.report };
  if (status === 401) return { text: 'Nie zapisano raportu. Zaloguj się ponownie na to samo konto, a wpisane wartości wrócą.', signedOut: true };
  if (status === 403) return { text: 'Nie zapisano raportu. To konto nie ma dostępu do danych.', signedOut: true };
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return { text: 'Nie zapisano. Serwer nie przyjął raportu. Sprawdź wpisane wartości.' };
  return { text: 'Nie wiadomo, czy raport został zapisany. Sprawdź połączenie i zapisz ponownie. Nic się nie zdubluje.' };
}

const change = (field, known, value) => `${esc(valueText(field, known))} → <strong>${esc(valueText(field, value))}</strong>`;

export function fieldState(field, input, known = null) {
  const { value, error } = readField(field, input);
  if (error) return { text: error, error: true };
  const saved = known === null ? '' : `Zapisane: ${valueText(field, known)}. `;
  if (known !== null && value === null) return { text: `${scales.has(field) ? saved : ''}Po zapisaniu będzie tu brak danych.` };
  if (!scales.has(field)) return { text: '' };
  if (value === known) return { text: saved.trim() || 'Nie podano.' };
  return { text: `${saved}Wpisano ${valueText(field, value)}.${value === 0 ? ' To zero, a nie brak danych.' : ''}` };
}

// Przy konflikcie widać pełną aktualną treść pola, które użytkownik też zmieniał.
const clashNote = (field, { clash, base }) => clash.includes(field) ? `<p class="small warn report-clash">Aktualnie zapisane: ${esc(valueText(field, base.values[field]))}</p>` : '';

function scaleField(field, draft) {
  const value = draft.fields[field], { value: number } = readField(field, value);
  return `<div class="report-field"><div class="report-scale"><label for="report-${field}">${labels[field]}</label>
   <span><input id="report-${field}" data-report-field="${field}" type="text" inputmode="decimal" autocomplete="off" maxlength="4" value="${esc(value)}" aria-describedby="report-${field}-state">/10</span></div>
   <div class="report-picks" role="group" aria-label="${labels[field]}, szybki wybór">${Array.from({ length: 11 }, (_, n) =>
    `<button type="button" data-report-pick="${field}" data-value="${n}" aria-pressed="${number === n}">${n}</button>`).join('')}</div>
   ${clashNote(field, draft)}<p class="small report-state" id="report-${field}-state">${esc(fieldState(field, value, draft.base.values[field]).text)}</p></div>`;
}

function textField(field, draft) {
  const value = draft.fields[field], { text: state } = touched(draft, field) ? fieldState(field, value, draft.base.values[field]) : { text: '' };
  return `<div class="report-field"><label for="report-${field}">${labels[field]}</label>${field === 'notes'
    ? `<textarea id="report-${field}" data-report-field="${field}" rows="4" aria-describedby="report-${field}-state">\n${esc(value)}</textarea>`
    : `<input id="report-${field}" data-report-field="${field}" type="text" autocomplete="off" value="${esc(value)}" aria-describedby="report-${field}-state">`}
   ${clashNote(field, draft)}<p class="small report-state" id="report-${field}-state">${esc(state)}</p></div>`;
}

export function reportForm(draft, editable) {
  const { base } = draft, { left } = submission(draft, editable);
  const known = editable ? [] : reportFields.filter(field => base.values[field] !== null);
  const open = editable ? reportFields : missingFields(base);
  return `${known.length ? `<h3>Już zapisane</h3><dl class="report-saved">${known.map(field => `<div><dt>${labels[field]}</dt><dd>${esc(valueText(field, base.values[field]))}${
    left[field] ? `<span class="small warn">Twój niezapisany wpis: ${esc(left[field])}</span>` : ''}</dd></div>`).join('')}</dl>` : ''}
   ${open.length ? `<p class="small">Każde pole jest opcjonalne. Puste oznacza brak danych.</p>${open.map(field => (scales.has(field) ? scaleField : textField)(field, draft)).join('')}` : ''}`;
}

const changeList = (fields, before, values) => `<dl class="report-changes">${fields.map(field => `<div><dt>${labels[field]}</dt><dd>${change(field, before[field], values[field])}</dd></div>`).join('')}</dl>`;

// Korektę zatwierdza się po zobaczeniu, co się zmieni.
export const confirmView = ({ before, values }) => `<h3>Sprawdź zmiany</h3>${changeList(Object.keys(values), before, values)}
  <p class="small">Poprzednie wartości zostaną w historii zmian. Pozostałe pola się nie zmienią.</p>`;

export function reportHistory({ history = [], corrected_at: corrected }, formatTime) {
  if (!corrected && history.length < 2) return '';
  return `${corrected ? `<p class="small">Ostatnia korekta: ${esc(formatTime(corrected))}</p>` : ''}
   <details class="original" data-view-key="report-history"><summary>Historia zmian (${history.length})</summary><ol class="report-history">${history.slice().reverse().map((entry, i) =>
    `<li><strong>${esc(formatTime(entry.saved_at))}</strong>${i ? '' : ' <span class="small">aktualna wersja</span>'}${changeList(entry.changed, entry.previous, entry.values)}</li>`).join('')}</ol></details>`;
}

// Raport zapisany w aplikacji ma datę zapisu. Krótką notatkę widać bez rozwijania.
export function reportNotes(report, paragraphs) {
  const { notes } = report.values;
  if (!notes) return '<p class="empty">Brak dodatkowych notatek.</p>';
  const own = report.history ? report.history.some(({ changed }) => changed.includes('notes')) : report.version > 0;
  if (own && notes.length <= 400) return `<p class="report-note"><strong>${labels.notes}:</strong> ${esc(notes)}</p>`;
  return `<details class="original"><summary>${own ? labels.notes : 'Oryginalny raport i analiza trenera'} (${paragraphs})</summary><pre>${esc(notes)}</pre></details>`;
}
