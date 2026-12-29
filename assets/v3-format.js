import { fmt, num } from './v3-model.js';

const missing = '—';

function durationParts(seconds, fraction) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const parts = [];
  if (hours) parts.push(`${fmt(hours)} h`);
  if (minutes) parts.push(`${fmt(minutes)} min`);
  if (remainder || fraction || !parts.length) {
    parts.push(fraction ? `${remainder},${fraction} s` : `${remainder} s`);
  }
  return parts.join(' ');
}

// Czas wykonanego treningu: MM:SS, a od godziny HH:MM:SS. Zaokrąglenie przed wyborem zapisu, więc 3599,6 s to 01:00:00.
export function formatDuration(value) {
  const seconds = num(value);
  if (seconds === null || seconds < 0) return missing;
  const total = Math.round(seconds), hours = Math.floor(total / 3600);
  return [...(hours ? [hours] : []), Math.floor(total / 60) % 60, total % 60].map(part => String(part).padStart(2, '0')).join(':');
}

// Serie i krótkie odcinki zachowują dokładność pomiaru, z ułamkami sekundy.
export function formatSegmentDuration(value) {
  const seconds = num(value);
  if (seconds === null || seconds < 0) return missing;
  // Rozdziel część ułamkową przed wyznaczeniem reszty sekund.
  const [whole, fraction] = seconds.toLocaleString('pl-PL', {
    useGrouping: false, maximumFractionDigits: 20,
  }).split(',');
  return durationParts(Number(whole), fraction);
}

const plurals = new Intl.PluralRules('pl-PL');
const countForms = {
  match: ['mecz', 'mecze', 'meczów'],
  session: ['sesja', 'sesje', 'sesji'],
  matchingSession: ['pasująca sesja', 'pasujące sesje', 'pasujących sesji'],
  qualifyingSession: ['kwalifikująca się sesja', 'kwalifikujące się sesje', 'kwalifikujących się sesji'],
  exercise: ['ćwiczenie', 'ćwiczenia', 'ćwiczeń'],
  set: ['seria', 'serie', 'serii'],
  recordedSet: ['zapisana seria', 'zapisane serie', 'zapisanych serii'],
  day: ['dzień', 'dni', 'dni'],
  part: ['część', 'części', 'części'],
  planned: ['zaplanowany', 'zaplanowane', 'zaplanowanych'],
  lap: ['okrążenie', 'okrążenia', 'okrążeń'],
  workSegment: ['odcinek pracy', 'odcinki pracy', 'odcinków pracy'],
  entry: ['wpis', 'wpisy', 'wpisów'],
  record: ['rekord', 'rekordy', 'rekordów'],
  summary: ['podsumowanie', 'podsumowania', 'podsumowań'],
  paragraph: ['akapit', 'akapity', 'akapitów'],
};

export function countedUnit(value, noun) {
  const count = num(value);
  if (!Number.isInteger(count) || count < 0) return '';
  const category = plurals.select(count);
  return countForms[noun][category === 'one' ? 0 : category === 'few' ? 1 : 2];
}

export function formatCount(value, noun) {
  const unit = countedUnit(value, noun);
  return unit ? `${fmt(value)} ${unit}` : missing;
}

const sessionStatuses = new Map([
  ['completed', 'Wykonano'],
  ['planned', 'Zaplanowano'],
  ['partial', 'Wykonano częściowo'],
  ['cancelled', 'Odwołano'],
  ['rest', 'Odpoczynek'],
  ['skipped', 'Pominięto'],
  ['in_progress', 'W trakcie'],
]);

const hrvStatuses = new Map([
  ['BALANCED', 'W równowadze'],
  ['UNBALANCED', 'Poza równowagą'],
  ['LOW', 'Niski'],
  ['POOR', 'Bardzo niski'],
  ['NONE', 'Brak statusu'],
]);

export function sessionStatusLabel(status) {
  return status ? sessionStatuses.get(status) ?? 'Nierozpoznany status' : 'Brak statusu';
}

export function activityStatusLabel({ s: report }) {
  if (!report) return 'Zarejestrowano';
  return report.status ? sessionStatusLabel(report.status) : 'Brak statusu wykonania';
}

export function hrvStatusLabel(status) {
  return status ? hrvStatuses.get(status) ?? 'Nierozpoznany status' : 'Brak statusu';
}
