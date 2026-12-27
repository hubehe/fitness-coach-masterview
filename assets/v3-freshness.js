import { earliest } from './v3-archive.js';
import { limits, sourceCoverage } from './v3-coverage.js';
import { formatCount } from './v3-format.js';
import { esc, fmt, local, num } from './v3-model.js';
import { availablePlan, hasClassificationSources } from './v3-state.js';

const succeeded = new Set(['succeeded', 'success']);
const time = value => Date.parse(value ?? '') || 0;

// Wpisy importu opisują pobranie z Garmina na serwer. To inna chwila niż pobranie danych przez aplikację.
export function syncState(imports) {
  const runs = (imports ?? []).filter(run => run?.started_at || run?.finished_at)
    .sort((a, b) => time(b.started_at ?? b.finished_at) - time(a.started_at ?? a.finished_at));
  const success = runs.filter(run => succeeded.has(run.status) && run.finished_at)
    .sort((a, b) => time(b.finished_at) - time(a.finished_at))[0];
  return { known: runs.length, success: success?.finished_at ?? null, last: runs[0] ?? null };
}

function attemptText({ status, resources_succeeded: ok, resources_failed: failed }) {
  if (succeeded.has(status)) return ['udana', false];
  if (status === 'partial') {
    const all = num(ok) === null || num(failed) === null ? null : num(ok) + num(failed);
    return [all ? `częściowa, pobrano ${fmt(ok)} z ${fmt(all)} zestawów danych` : 'częściowa, bez części danych', true];
  }
  if (status === 'failed') return ['nieudana', true];
  return [status === 'running' ? 'rozpoczęta, bez zapisanego wyniku' : 'wynik nieznany', true];
}

const newest = dates => dates.filter(Boolean).sort().at(-1) ?? null;
const measures = ['sleep_seconds', 'hrv_last_night_ms', 'resting_hr_bpm'];
const sourceDates = {
  activities: rows => rows.map(row => row.started_at_utc && local(row.started_at_utc)),
  sessions: rows => rows.map(row => row.session_date),
  // Dzień bez żadnego pomiaru nie świadczy o świeżości danych.
  daily: rows => rows.filter(row => measures.some(key => num(row[key]) !== null)).map(row => row.calendar_date),
};

// Każdy wiersz: nazwa, co jest dostępne i czy wymaga uwagi.
export function sourceRows(data, meta, historyStatus, { formatDate = value => value } = {}) {
  const list = (key, label, noun, last) => {
    const rows = data[key], { limited, oldest } = sourceCoverage(data, meta, key), latest = newest(sourceDates[key]?.(rows) ?? []);
    if (!rows.length) return { label, text: 'Brak wpisów w pobranych danych.', warn: false };
    return {
      label, warn: limited,
      text: `${formatCount(rows.length, noun)}${latest ? `, ${last} ${formatDate(latest)}` : ''}.${limited
        ? ` Osiągnięto limit ${limits[key]}${oldest ? `, dane sięgają ${formatDate(oldest)}` : ''}.` : ''}`,
    };
  };
  const plan = availablePlan(meta), dates = (plan ?? []).map(item => item.plan_date).sort();
  const { history } = data;
  const older = history
    ? { text: `Wszystkie treningi zapisane w bazie ${history.from <= earliest ? 'od początku' : `od ${formatDate(history.from)}`}.${historyStatus === 'error' ? ' Wcześniejszych nie udało się pobrać.' : ''}`, warn: historyStatus === 'error' }
    : { unsupported: { text: 'Pobieranie nie jest jeszcze włączone na serwerze.', warn: true }, error: { text: 'Nie udało się pobrać.', warn: true }, loading: { text: 'Trwa pobieranie…', warn: false } }[historyStatus]
      ?? { text: 'Pobierze się po wybraniu dłuższego okresu w widoku, który z niej korzysta.', warn: false };
  const reports = list('sessions', 'Raporty treningów', 'entry', 'ostatni z');
  if (data.capabilities?.reports === 0) Object.assign(reports, { warn: true, text: `${reports.text} Nie udało się odczytać raportów zapisanych w aplikacji.` });
  return [
    list('activities', 'Aktywności Garmin', 'entry', 'ostatnia z'),
    { label: 'Starsza historia', ...older },
    reports,
    list('sets', 'Serie siłowe', 'set'),
    list('daily', 'Sen, HRV i tętno', 'day', 'ostatni pomiar z'),
    { label: 'Plan', warn: !plan, text: !plan ? 'Nie udało się pobrać.' : plan.length ? `${formatCount(plan.length, 'entry')}, od ${formatDate(dates[0])} do ${formatDate(dates.at(-1))}.` : 'Brak ustalonego planu.' },
    { label: 'Zapisy FIT', warn: meta.fit == null, text: meta.fit == null ? 'Nie udało się pobrać listy zapisów.' : meta.fit.length ? `${formatCount(meta.fit.length, 'entry')}.` : 'Brak wpisów w pobranych danych.' },
    ...(meta.summaries == null || meta.summaryError ? [{ label: 'Analiza spokojnych biegów', text: 'Odczyt niepełny.', warn: true }] : []),
    ...(hasClassificationSources(meta) ? [] : [{ label: 'Rodzaje sesji', text: 'Odczyt niepełny, część sesji może być w złej kategorii.', warn: true }]),
  ];
}

const row = ({ label, text, warn }) => `<div><dt>${esc(label)}</dt><dd${warn ? ' class="warn"' : ''}>${esc(text)}</dd></div>`;

export function freshnessView({ phase, stale, fetchedAt, data, meta }, historyStatus, { formatTime = String, formatDate } = {}) {
  if (!data) return '';
  if (phase === 'demo') return '<p>Oglądasz demo. Dane są przykładowe, a aplikacja niczego nie pobiera ani nie synchronizuje.</p>';
  const { known, success, last } = syncState(data.imports), busy = phase === 'refreshing';
  const attempt = last && attemptText(last);
  const times = [
    { label: 'Pobranie danych przez aplikację', text: formatTime(fetchedAt) },
    ...(known ? [
      { label: 'Ostatnia udana synchronizacja z Garminem', text: success ? formatTime(success) : 'Brak udanej w pobranych wpisach', warn: !success },
      { label: 'Ostatnia próba synchronizacji', text: `${formatTime(last.started_at ?? last.finished_at)}, ${attempt[0]}`, warn: attempt[1] },
    ] : [{ label: 'Synchronizacja z Garminem', text: 'Brak informacji o synchronizacji' }]),
  ];
  return `<div role="status">${stale ? '<p class="warn">Ostatnie odświeżenie się nie powiodło. Widzisz dane pobrane wcześniej.</p>' : ''}</div>
   <dl class="freshness-times">${times.map(row).join('')}</dl>
   <p class="small">Godziny w czasie warszawskim. Odświeżenie pobiera do aplikacji to, co jest już na serwerze, i nie uruchamia synchronizacji zegarka.</p>
   <div class="actions"><button class="primary" type="button" data-action="refresh-data" aria-disabled="${busy}">${busy ? 'Odświeżanie…' : 'Odśwież dane'}</button></div>
   <h3>Co jest dostępne</h3>
   <dl class="freshness-sources">${sourceRows(data, meta, historyStatus, { formatDate }).map(row).join('')}</dl>`;
}
