import { num } from './v3-model.js';
import { fitAnalysis, fitReasons, lapName } from './v3-running.js';

// Część główna biegu: jedyne źródło liczb do analizy postępów. Każda wartość niesie pochodzenie i kompletność.
// Rozgrzewka, schłodzenie i cały zapis nigdy tu nie trafiają.

const outdoorTypes = ['running', 'street_running', 'track_running', 'trail_running', 'ultra_run'];
export const environments = { outdoor: 'Na zewnątrz', treadmill: 'Bieżnia mechaniczna', unknown: 'Środowisko nieustalone' };

// Środowisko wynika z typu aktywności Garmin. Raport bez zegarka i inne typy zostają nieustalone.
export function environmentOf(row) {
  const type = row.a?.activity_type;
  return type === 'treadmill_running' ? 'treadmill' : outdoorTypes.includes(type) ? 'outdoor' : 'unknown';
}

export const origins = { measured: 'zmierzone', reported: 'raportowane', computed: 'wyliczone', estimated: 'szacowane' };

const none = { value: null, origin: null, source: '' };
const reading = (value, origin, source) => num(value) === null ? none : { value: num(value), origin, source };

// Zegarek mierzy dystans na zewnątrz, a na bieżni tylko go szacuje.
const watchDistance = environment => environment === 'treadmill' ? ['estimated', 'szacunek zegarka'] : ['measured', 'Garmin'];

function lapValues(lap, environment) {
  const [origin, source] = watchDistance(environment), measurable = num(lap.seconds) > 0 && num(lap.distance) > 0;
  return {
    seconds: reading(lap.seconds, 'measured', 'Garmin'),
    distance: reading(lap.distance, origin, source),
    pace: measurable ? reading(lap.seconds / (lap.distance / 1000), origin === 'estimated' ? 'estimated' : 'computed',
      origin === 'estimated' ? source : 'czas i dystans Garmin') : none,
    hr: reading(lap.hr, 'measured', 'Garmin'),
    cadence: reading(lap.cadence, 'measured', 'Garmin'),
  };
}

export const partReasons = {
  ...fitReasons,
  unconfirmed: ['część główna bez potwierdzenia', 'Okrążenie wybrano automatycznie, a dane nie potwierdzają, że to część główna.'],
  singleLap: ['zapis z jednym okrążeniem', 'Zapis ma jedno okrążenie, więc nie da się oddzielić części głównej od rozgrzewki i schłodzenia.'],
  noScope: ['brak zapisanych odcinków pracy', 'Dane nie wskazują, które okrążenia były częścią główną.'],
};

// Podsumowania FIT serwer przygotowuje tylko dla spokojnych biegów, więc inne rodzaje nie mają okrążenia do sprawdzenia.
function missingReason(row, meta) {
  const reason = fitAnalysis(row, meta);
  return reason === 'noSummary' && row.kind !== 'easy' ? 'noScope' : reason;
}

// status: confirmed – wchodzi do trendu; candidate – liczby widać w treningu, ale nie w trendzie; none – brak części głównej.
export function mainPart(row, meta = {}) {
  const environment = environmentOf(row), summary = row.summary, lap = summary?.lap;
  if (!lap) return { status: 'none', reason: missingReason(row, meta), name: '', environment, values: null };
  const confirmed = summary.quality === 'reported_segment', single = summary.lapCount === 1;
  return {
    status: confirmed && !single ? 'confirmed' : 'candidate',
    reason: single ? 'singleLap' : confirmed ? null : 'unconfirmed',
    name: lapName(lap.index), environment, values: lapValues(lap, environment),
  };
}

// W tabeli i na wykresie: „Garmin”, gdy wszystko pochodzi z zegarka, a inaczej źródło każdej wartości osobno.
export function briefSource({ values: { pace, hr } }) {
  const say = ({ value, origin, source }) => value === null ? 'brak pomiaru' : origin === 'computed' ? 'Garmin' : source;
  return say(pace) === say(hr) ? say(pace) : `Tempo: ${say(pace)} · HR: ${say(hr)}`;
}

// W szczegółach także sposób powstania: zmierzone, raportowane, wyliczone albo szacowane.
export function provenance({ values }) {
  if (!values) return '';
  const say = ({ origin, source }) => `${origins[origin]} (${source})`;
  return [['Tempo', values.pace], ['HR', values.hr]].map(([label, value]) => `${label}: ${value.value === null ? 'brak pomiaru' : say(value)}`).join(' · ');
}

// Każda sesja jest liczona raz: albo jest w trendzie, albo ma jedną przyczynę pominięcia.
export function trendCoverage(runs, meta = {}) {
  const parts = runs.map(run => mainPart(run, meta)), counts = new Map();
  for (const { reason } of parts.filter(part => part.status !== 'confirmed')) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return { total: runs.length, included: parts.filter(part => part.status === 'confirmed').length, excluded: [...counts].sort((a, b) => b[1] - a[1]) };
}
