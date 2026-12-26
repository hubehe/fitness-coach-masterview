// Raport zawodnika: odczyt, formularz i niezapisany szkic. Zapis nie zmienia treningu ani planu.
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

// Zapis z tej karty jest widoczny od razu, dopóki dane z serwera nie będą co najmniej tak samo nowe.
export function withReports(rows, saved = new Map()) {
  return rows.map(row => {
    const loaded = row.s?.report ?? row.a?.report ?? sourceReport(row.s), local = saved.get(reportTarget(row));
    const report = local && local.version > loaded.version ? local : loaded;
    return { ...row, report, rpe: num(report.values.session_rpe), ...(!row.s && report.version ? { source: 'Garmin + raport' } : {}) };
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

// Wysyłane są tylko pola, które nadal są puste w raporcie.
export function submission(fields, report) {
  const values = {}, errors = {}, left = {};
  for (const field of reportFields) {
    const { value, error } = readField(field, fields[field]);
    if (report.values[field] !== null) {
      if (error || (value !== null && value !== report.values[field])) left[field] = fields[field].trim();
    } else if (error) errors[field] = error;
    else if (value !== null) values[field] = value;
  }
  return { values, errors, left };
}

// Szkic żyje tylko w pamięci karty i należy do konta. Zasady są takie jak w szkicach treningu.
export function createReportDrafts(newId = () => crypto.randomUUID()) {
  let account = null, suspended = null;
  const blank = draft => reportFields.every(field => !draft.fields[field].trim());
  return {
    setAccount(id) {
      if (id && account?.id === id) return;
      account = id ? suspended?.id === id ? suspended : { id, drafts: new Map() } : null;
      suspended = null;
    },
    suspend() {
      if (account) suspended = account;
      account = null;
    },
    open(target) {
      if (!account) return null;
      if (!account.drafts.has(target)) account.drafts.set(target, { fields: Object.fromEntries(reportFields.map(field => [field, ''])), request: null });
      return account.drafts.get(target);
    },
    started(target) {
      const draft = account?.drafts.get(target);
      return Boolean(draft) && !blank(draft);
    },
    remove(target) { account?.drafts.delete(target); },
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
  if (code === 'not_found') return { text: 'Nie zapisano. Tego treningu nie ma już w bazie. Odśwież dane i sprawdź trening.' };
  if (code === 'not_performed') return { text: 'Nie zapisano. Ten trening nie jest oznaczony jako wykonany.', report: body.report };
  if (code === 'request_reused' || code === 'busy') return { text: 'Nie zapisano. Spróbuj ponownie.', renew: true, report: body.report };
  if (status === 401) return { text: 'Nie zapisano raportu. Zaloguj się ponownie na to samo konto, a wpisane wartości wrócą.', signedOut: true };
  if (status === 403) return { text: 'Nie zapisano raportu. To konto nie ma dostępu do danych.', signedOut: true };
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return { text: 'Nie zapisano. Serwer nie przyjął raportu. Sprawdź wpisane wartości.' };
  return { text: 'Nie wiadomo, czy raport został zapisany. Sprawdź połączenie i naciśnij „Zapisz raport” ponownie. Drugi raport nie powstanie.' };
}

function scaleField(field, value) {
  const { value: number } = readField(field, value);
  return `<div class="report-field"><div class="report-scale"><label for="report-${field}">${labels[field]}</label>
   <span><input id="report-${field}" data-report-field="${field}" type="text" inputmode="decimal" autocomplete="off" maxlength="4" value="${esc(value)}" aria-describedby="report-${field}-state">/10</span></div>
   <div class="report-picks" role="group" aria-label="${labels[field]}, szybki wybór">${Array.from({ length: 11 }, (_, n) =>
    `<button type="button" data-report-pick="${field}" data-value="${n}" aria-pressed="${number === n}">${n}</button>`).join('')}</div>
   <p class="small report-state" id="report-${field}-state">${esc(fieldState(field, value).text)}</p></div>`;
}

export function fieldState(field, input) {
  const { value, error } = readField(field, input);
  if (error) return { text: error, error: true };
  if (!scales.has(field)) return { text: '' };
  return { text: value === null ? 'Nie podano.' : `Wpisano ${valueText(field, value)}.${value === 0 ? ' To zero, a nie brak danych.' : ''}` };
}

const textField = (field, value) => `<div class="report-field"><label for="report-${field}">${labels[field]}</label>${field === 'notes'
  ? `<textarea id="report-${field}" data-report-field="${field}" rows="4" aria-describedby="report-${field}-state">${esc(value)}</textarea>`
  : `<input id="report-${field}" data-report-field="${field}" type="text" autocomplete="off" value="${esc(value)}" aria-describedby="report-${field}-state">`}
   <p class="small report-state" id="report-${field}-state">${esc(fieldState(field, value).text)}</p></div>`;

export function reportForm(fields, report) {
  const open = missingFields(report), { left } = submission(fields, report);
  const known = reportFields.filter(field => report.values[field] !== null);
  return `${known.length ? `<h3>Już zapisane</h3><dl class="report-saved">${known.map(field => `<div><dt>${labels[field]}</dt><dd>${esc(valueText(field, report.values[field]))}${
    left[field] ? `<span class="small warn">Twój niezapisany wpis: ${esc(left[field])}</span>` : ''}</dd></div>`).join('')}</dl>` : ''}
   ${open.length ? `<p class="small">Każde pole jest opcjonalne. Puste oznacza brak danych.</p>${open.map(field => (scales.has(field) ? scaleField : textField)(field, fields[field])).join('')}` : ''}`;
}

// Raport zapisany w aplikacji ma datę zapisu. Krótką notatkę widać bez rozwijania.
export function reportNotes(report, paragraphs) {
  const { notes } = report.values;
  if (!notes) return '<p class="empty">Brak dodatkowych notatek.</p>';
  if (report.version && notes.length <= 400) return `<p class="report-note"><strong>${labels.notes}:</strong> ${esc(notes)}</p>`;
  return `<details class="original"><summary>${report.version ? labels.notes : 'Oryginalny raport i analiza trenera'} (${paragraphs})</summary><pre>${esc(notes)}</pre></details>`;
}
