import { num } from './v3-model.js';
import { formatDuration } from './v3-format.js';
import { fitAnalysis, fitReasons, lapName } from './v3-running.js';

// Część główna biegu: jedyne źródło liczb do analizy postępów. Każda wartość niesie pochodzenie i kompletność.
// Rozgrzewka, schłodzenie i cały zapis nigdy tu nie trafiają.

const outdoorTypes = ['running', 'street_running', 'track_running', 'trail_running', 'ultra_run'];
export const environments = { outdoor: 'Na zewnątrz', treadmill: 'Bieżnia mechaniczna', unknown: 'Środowisko nieustalone' };

// Środowisko podane w zakresie, a bez niego typ aktywności Garmin. Raport bez zegarka i inne typy zostają nieustalone.
export function environmentOf(row) {
  const type = row.a?.activity_type;
  return row.main?.environment ?? (type === 'treadmill_running' ? 'treadmill' : outdoorTypes.includes(type) ? 'outdoor' : 'unknown');
}

export const origins = { measured: 'zmierzone', reported: 'raportowane', computed: 'wyliczone', estimated: 'szacowane' };

const none = { value: null, origin: null, source: '' };
const reading = (value, origin, source) => num(value) === null ? none : { value: num(value), origin, source };

// Tempo wymaga czasu i dystansu tego samego odcinka. Szacowany składnik daje szacowane tempo.
function paceOf(seconds, distance) {
  if (!(seconds.value > 0 && distance.value > 0)) return none;
  const estimated = distance.origin === 'estimated';
  return reading(seconds.value / (distance.value / 1000), estimated ? 'estimated' : 'computed',
    estimated ? distance.source : distance.origin === 'reported' ? 'dystans z raportu' : 'czas i dystans Garmin');
}

// Zegarek mierzy dystans na zewnątrz, a na bieżni tylko go szacuje. Podejrzany zapis prędkości nie daje dystansu.
function watchValues(own, environment) {
  const distance = own.invalid ? none : environment === 'treadmill' ? reading(own.distance, 'estimated', 'szacunek zegarka') : reading(own.distance, 'measured', 'Garmin');
  const seconds = reading(own.seconds, 'measured', 'Garmin');
  return { seconds, distance, pace: paceOf(seconds, distance), hr: reading(own.hr, 'measured', 'Garmin'), cadence: reading(own.cadence, 'measured', 'Garmin') };
}

const distanceFields = ['distance_m', 'pace_s_per_km', 'speed_kmh'];
const given = correction => distanceFields.filter(field => num(correction[field]) !== null);

// Korekta zmienia tylko swój parametr. Prędkość z raportu daje tempo wprost, a dystans jest z niej oszacowany.
function correct(values, correction) {
  const next = { ...values }, hr = num(correction.hr_bpm), [field] = given(correction);
  if (hr !== null) next.hr = reading(hr, 'reported', 'raport');
  if (field === 'distance_m') {
    next.distance = reading(correction.distance_m, 'reported', 'raport');
    next.pace = paceOf(next.seconds, next.distance);
  } else if (field) {
    const pace = field === 'speed_kmh' ? 3600 / correction.speed_kmh : num(correction.pace_s_per_km);
    next.pace = reading(pace, 'reported', 'raport');
    next.distance = next.seconds.value === null ? none : reading(next.seconds.value / pace * 1000, 'estimated', 'z tempa z raportu');
  }
  return next;
}

// Ta sama wartość podana na dwa sposoby nie pozwala wybrać prawidłowej.
const contradictory = ({ segments, corrections }) => [...segments, corrections].some(item => given(item).length > 1) ||
  segments.some(item => given(item).length && given(corrections).length || num(item.hr_bpm) !== null && num(corrections.hr_bpm) !== null);

export const partReasons = {
  ...fitReasons,
  unconfirmed: ['część główna bez potwierdzenia', 'Okrążenie wybrano automatycznie, a dane nie potwierdzają, że to część główna.'],
  treadmillReport: ['raport z bieżni bez potwierdzonego zakresu', 'Raport podaje własny czas i dystans z bieżni, ale dane nie mówią, której części treningu dotyczą.'],
  singleLap: ['zapis z jednym okrążeniem', 'Zapis ma jedno okrążenie, więc nie da się oddzielić części głównej od rozgrzewki i schłodzenia.'],
  noScope: ['brak zapisanych odcinków pracy', 'Dane nie wskazują, które okrążenia były częścią główną.'],
  proposal: ['zakres czeka na potwierdzenie', 'Zapisano propozycję części głównej, ale nikt jej nie potwierdził.'],
  conflict: ['sprzeczne wartości w raporcie', 'Raport podaje tę samą wartość na dwa różne sposoby. Nie wiadomo, która jest prawidłowa.'],
  mismatch: ['zakres nie pasuje do zapisu FIT', 'Zapisane odcinki wskazują okrążenie, którego nie ma w pliku FIT.'],
  limit: ['poza limitem odczytanych zapisów FIT', 'Serwer mierzy części główne tylko w najnowszych biegach. Ten jest starszy.'],
  segments: ['część główna z wielu odcinków', 'Zakres składa się z kilku odcinków.'],
};

const unmeasured = { no_activity: 'manual', no_fit: 'noFile', limit: 'limit', error: 'summaryError' };
const excluded = (reason, environment, more = {}) => ({ status: 'none', reason, name: '', environment, values: null, ...more });

export function segmentName(segment) {
  return segment.lap !== undefined ? lapName(segment.lap) : segment.from !== undefined ? `${formatDuration(segment.from)}–${formatDuration(segment.to)} zapisu` : 'Zakres z raportu';
}

function scopedPart({ main }, environment) {
  const corrections = main.corrections ?? {}, segments = main.segments, name = segments.length === 1 ? segmentName(segments[0]) : '';
  if (contradictory({ segments, corrections })) return excluded('conflict', environment, { name });
  if (main.activity_id !== null && main.unmeasured) return excluded(unmeasured[main.unmeasured] ?? 'summaryError', environment, { name });
  if (main.activity_id !== null && segments.some(segment => !segment.measured)) return excluded('mismatch', environment, { name });
  if (segments.length > 1) return excluded('segments', environment);
  const [segment] = segments;
  const watch = segment.measured ? watchValues(segment.measured, environment)
    : { seconds: reading(segment.seconds, 'reported', 'raport'), distance: none, pace: none, hr: none, cadence: none };
  const values = correct(correct(watch, segment), corrections);
  // Pomiar zegarka zostaje widoczny obok wartości, która go zastąpiła.
  const original = segment.measured && ['distance', 'pace', 'hr'].some(key => values[key] !== watch[key]) ? watch : null;
  return { status: main.confirmed ? 'confirmed' : 'candidate', reason: main.confirmed ? null : 'proposal', name, environment, values, original, scope: 'report' };
}

// Podsumowania FIT serwer przygotowuje tylko dla spokojnych biegów, więc inne rodzaje nie mają okrążenia do sprawdzenia.
function missingReason(row, meta) {
  const reason = fitAnalysis(row, meta);
  return reason === 'noSummary' && row.kind !== 'easy' ? 'noScope' : reason;
}

// status: confirmed – wchodzi do trendu; candidate – liczby widać w treningu, ale nie w trendzie; none – brak części głównej.
export function mainPart(row, meta = {}) {
  const environment = environmentOf(row), { summary } = row, lap = summary?.lap;
  if (row.main) return scopedPart(row, environment);
  if (!lap) return excluded(missingReason(row, meta), environment);
  const confirmed = summary.quality === 'reported_segment', single = summary.lapCount === 1;
  const reported = environment === 'treadmill' && num(row.r?.distance_m) !== null;
  return {
    status: confirmed && !single ? 'confirmed' : 'candidate',
    reason: single ? 'singleLap' : confirmed ? null : reported ? 'treadmillReport' : 'unconfirmed',
    name: lapName(lap.index), environment, values: watchValues(lap, environment), original: null, scope: 'lap',
  };
}

export const partTitle = ({ name, status }) => [name, status === 'confirmed' ? 'część główna' : 'kandydat na część główną'].filter(Boolean).join(' · ');
export const scopeProof = ({ status, reason, scope }) => status !== 'confirmed' ? `${partReasons[reason][1]} Poza trendem postępów.`
  : scope === 'report' ? 'Zakres potwierdzony w raporcie.' : 'Zgodne z zapisanym odcinkiem.';

// W tabeli i na wykresie: „Garmin”, gdy wszystko pochodzi z zegarka, a inaczej źródło każdej wartości osobno.
export function briefSource({ values: { pace, hr } }) {
  const say = ({ value, origin, source }) => value === null ? 'brak pomiaru' : source === 'czas i dystans Garmin' ? 'Garmin' : source;
  return say(pace) === say(hr) ? say(pace) : `Tempo: ${say(pace)} · HR: ${say(hr)}`;
}

// W szczegółach także sposób powstania: zmierzone, raportowane, wyliczone albo szacowane.
export function provenance({ values }) {
  if (!values) return '';
  const say = ({ origin, source }) => `${origins[origin]} (${source})`;
  return [['Dystans', values.distance], ['Tempo', values.pace], ['HR', values.hr]].map(([label, value]) => `${label}: ${value.value === null ? 'brak pomiaru' : say(value)}`).join(' · ');
}

// Każda sesja jest liczona raz: albo jest w trendzie, albo ma jedną przyczynę pominięcia.
export function trendCoverage(runs, meta = {}) {
  const parts = runs.map(run => mainPart(run, meta)), counts = new Map();
  for (const { reason } of parts.filter(part => part.status !== 'confirmed')) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return { total: runs.length, included: parts.filter(part => part.status === 'confirmed').length, excluded: [...counts].sort((a, b) => b[1] - a[1]) };
}
