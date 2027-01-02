import { scopeNotLoaded } from './v3-run-pages.js';
import { num } from './v3-model.js';
import { formatCount, formatDuration } from './v3-format.js';
import { limits } from './v3-coverage.js';
import { shapeOf } from './v3-run-structure.js';
import { fitAnalysis, fitReasons, lapName, soleMatch } from './v3-running.js';
import { isFull } from './v3-segments.js';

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

// Pełny czas odcinka, także bez próbek. Podsumowanie okrążenia ma tylko seconds.
const fullLength = own => num(own.length ?? own.seconds);
// Jaką część pełnego czasu obejmuje tętno. null oznacza, że nie wiadomo, a nie że całość.
const hrCover = own => { const length = fullLength(own); return { length, share: num(own.hrSeconds) === null || !(length > 0) ? null : Math.min(1, own.hrSeconds / length) }; };

// Zegarek mierzy dystans na zewnątrz, a na bieżni tylko go szacuje. Podejrzany zapis prędkości nie daje dystansu.
function watchValues(own, environment) {
  const distance = own.invalid ? none : environment === 'treadmill' ? reading(own.distance, 'estimated', 'szacunek zegarka') : reading(own.distance, 'measured', 'Garmin');
  const seconds = reading(own.seconds, 'measured', 'Garmin');
  return { seconds, distance, pace: paceOf(seconds, distance), hr: { ...reading(own.hr, 'measured', 'Garmin'), ...hrCover(own) }, maxHr: reading(own.maxHr, 'measured', 'Garmin'), cadence: reading(own.cadence, 'measured', 'Garmin') };
}

const distanceFields = ['distance_m', 'pace_s_per_km', 'speed_kmh'];
const given = correction => distanceFields.filter(field => num(correction[field]) !== null);

// Korekta zmienia tylko swój parametr. Prędkość z raportu daje tempo wprost, a dystans jest z niej oszacowany.
function correct(values, correction) {
  const next = { ...values }, hr = num(correction.hr_bpm), [field] = given(correction);
  if (hr !== null) next.hr = { ...reading(hr, 'reported', 'raport'), share: 1 };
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
  scopesError: ['błąd odczytu zakresów', 'Nie udało się sprawdzić potwierdzenia i ewentualnych korekt. Nie używamy pomiaru zegarka w ich miejsce.'],
  ambiguous: ['do raportu może pasować kilka okrążeń', 'Czas i dystans z raportu pasują do więcej niż jednego okrążenia albo nie da się tego wykluczyć. Nie wiadomo, które było częścią główną.'],
  unconfirmed: ['część główna bez potwierdzenia', 'Okrążenie wybrano automatycznie, a dane nie potwierdzają, że to część główna.'],
  treadmillReport: ['raport z bieżni bez potwierdzonego zakresu', 'Raport podaje własny czas i dystans z bieżni, ale dane nie mówią, której części treningu dotyczą.'],
  singleLap: ['zapis z jednym okrążeniem', 'Zapis ma jedno okrążenie, więc nie da się oddzielić części głównej od rozgrzewki i schłodzenia.'],
  noScope: ['brak zapisanych odcinków pracy', 'Dane nie wskazują, które okrążenia były częścią główną.'],
  proposal: ['zakres czeka na potwierdzenie', 'Zapisano propozycję części głównej, ale nikt jej nie potwierdził.'],
  conflict: ['sprzeczne wartości w raporcie', 'Raport podaje tę samą wartość na dwa różne sposoby. Nie wiadomo, która jest prawidłowa.'],
  mismatch: ['zakres nie pasuje do zapisu FIT', 'Zapisane odcinki wskazują okrążenie, którego nie ma w pliku FIT.'],
  limit: ['poza limitem odczytanych zapisów FIT', 'Serwer analizuje zapisy FIT tylko w najnowszych biegach, a ten jest starszy.'],
  overlap: ['odcinki zachodzą na siebie', 'Zapisane odcinki obejmują ten sam czas dwa razy, więc suma byłaby błędna.'],
};

const unmeasured = { no_activity: 'manual', no_fit: 'noFile', limit: 'limit', error: 'summaryError' };
const excluded = (reason, environment, more = {}) => ({ status: 'none', reason, name: '', environment, values: null, ...more });

export function segmentName(segment) {
  return segment.lap !== undefined ? lapName(segment.lap) : segment.from !== undefined ? `${formatDuration(segment.from)}–${formatDuration(segment.to)} zapisu` : 'Zakres z raportu';
}

const sum = values => values.reduce((total, value) => total + value, 0);
const only = values => new Set(values).size === 1 ? values[0] : null;
// Pełna suma albo jej brak: wynik bez jednego odcinka udawałby cały zakres.
function total(items) {
  if (items.some(({ value }) => value === null)) return none;
  const origin = only(items.map(x => x.origin)), source = only(items.map(x => x.source));
  return reading(sum(items.map(x => x.value)), origin ?? (items.some(x => x.origin === 'estimated') ? 'estimated' : 'computed'), source ?? 'raport i Garmin');
}

// Średnia ważona czasem pomiaru, a nie liczbą próbek ani odcinków. share mówi, jaką część czasu obejmuje tętno.
// Odcinek bez zapisu też liczy się do pełnego czasu. Jeden odcinek o nieznanym pokryciu albo czasie wystarcza, żeby pokrycie całości było nieznane.
function heartRate(items) {
  const lengthOf = x => x.measured ? fullLength(x.measured) : x.values.seconds.value, lengths = items.map(lengthOf), all = lengths.every(value => value > 0) ? sum(lengths) : null, known = items.filter(x => x.values.hr.value !== null);
  const weight = x => x.values.hr.origin === 'reported' ? lengthOf(x) ?? 0 : Math.min(x.hrSeconds ?? Infinity, lengthOf(x) ?? 0);
  const time = sum(known.map(weight));
  if (!time) return none;
  const sources = new Set(known.map(x => x.values.hr.origin)), unknown = known.some(x => x.values.hr.origin !== 'reported' && num(x.hrSeconds) === null);
  return { ...reading(sum(known.map(x => x.values.hr.value * weight(x))) / time, sources.has('reported') ? sources.size > 1 ? 'computed' : 'reported' : 'measured',
    sources.has('reported') ? sources.size > 1 ? 'raport i Garmin' : 'raport' : 'Garmin'), length: all, share: all && !unknown ? Math.min(1, time / all) : null };
}

const highest = items => items.map(x => x.values.maxHr).filter(({ value }) => value !== null).sort((a, b) => b.value - a.value)[0] ?? none;

// Tempo to cały czas przez cały dystans tych samych odcinków, nigdy średnia temp.
export function combine(items) {
  if (!items.length) return null;
  const seconds = total(items.map(x => x.values.seconds)), distance = total(items.map(x => x.values.distance)), paces = items.map(x => x.values.pace);
  let pace = items.length === 1 ? paces[0] : paceOf(seconds, distance);
  if (items.length > 1 && pace.value !== null && paces.every(x => x.origin === 'reported')) pace = reading(pace.value, 'computed', 'raport');
  const steps = items.filter(x => x.values.cadence.value !== null && x.values.seconds.value);
  return {
    seconds, distance, pace, hr: heartRate(items), maxHr: highest(items),
    cadence: steps.length ? reading(sum(steps.map(x => x.values.cadence.value * x.values.seconds.value)) / sum(steps.map(x => x.values.seconds.value)), 'measured', 'Garmin') : none,
  };
}

// Sąsiednie odcinki bez przerwy to jeden wysiłek, nawet gdy zegarek podzielił go na okrążenia.
const follows = (previous, next) => next.lap !== undefined ? next.lap === previous.lap + 1 : next.from === undefined || next.from === previous.to;

function structureOf(segments) {
  const works = segments.filter(x => x.role === 'work'), gaps = segments.slice(1).filter((next, i) => !follows(segments[i], next)).length;
  return { works: works.length, rests: segments.length - works.length, gaps, continuous: works.length === segments.length && !gaps };
}

function scopeName(segments, { works, continuous }, shape) {
  const first = segments.find(x => x.role === 'work');
  if (works === 1) return segmentName(first);
  return continuous && first.lap !== undefined ? `Okrążenia ${first.lap + 1}–${segments.at(-1).lap + 1}` : continuous && first.from !== undefined ?
    segmentName({ from: first.from, to: segments.at(-1).to }) : shape?.label ?? formatCount(works, 'workSegment');
}

const manualValues = segment => ({ seconds: reading(segment.seconds, 'reported', 'raport'), distance: none, pace: none, hr: none, maxHr: none, cadence: none });

function scopedPart({ main }, environment) {
  const corrections = main.corrections ?? {}, { segments } = main, structure = structureOf(segments), name = scopeName(segments, structure);
  const out = reason => excluded(reason, environment, { name, structure });
  if (contradictory({ segments, corrections })) return out('conflict');
  if (main.activity_id !== null && main.unmeasured) return out(unmeasured[main.unmeasured] ?? 'summaryError');
  if (main.activity_id !== null && segments.some(segment => !segment.measured)) return out('mismatch');
  if (segments.some((segment, i) => i && segment.measured?.start < segments[i - 1].measured?.end)) return out('overlap');
  const items = segments.map(segment => {
    const watch = segment.measured ? watchValues(segment.measured, environment) : manualValues(segment);
    return { ...segment, name: segmentName(segment), watch, values: correct(watch, segment), hrSeconds: segment.measured?.hrSeconds ?? null, gap: segment.measured?.gap ?? null, complete: segment.measured?.complete ?? true };
  });
  const shape = shapeOf(items, structure), works = items.filter(x => x.role === 'work'), watch = combine(works.map(x => ({ ...x, values: x.watch }))), values = correct(combine(works), corrections);
  // Pomiar zegarka zostaje widoczny obok wartości, która go zastąpiła.
  const corrected = main.activity_id !== null && ['distance', 'pace', 'hr'].some(key => values[key].value !== watch[key].value);
  return {
    status: main.confirmed ? 'confirmed' : 'candidate', reason: main.confirmed ? null : 'proposal', name: scopeName(segments, structure, shape), shape, environment, values, original: corrected ? watch : null, scope: 'report',
    segments: items, structure, rest: combine(items.filter(x => x.role === 'rest')), gap: sum(works.map(x => x.gap ?? 0)), cut: works.filter(x => !x.complete).length, correctedWhole: works.length > 1 && (given(corrections).length > 0),
  };
}

// Podsumowania FIT serwer przygotowuje tylko dla spokojnych biegów, więc inne rodzaje nie mają okrążenia do sprawdzenia.
function missingReason(row, meta) {
  if (meta.summaryError && row.kind === 'easy' && !row.summary) return 'summaryError';
  if (meta.capabilities?.run_history===1 && row.kind==='easy' && row.a && !row.summary &&
      !meta.checkedRuns?.has(row.s?'s:'+row.s.id:row.key)) return 'limit';
  const reason = fitAnalysis(row, meta);
  if (reason !== 'noSummary') return reason;
  return row.kind !== 'easy' ? 'noScope' : meta.summaryFrom && row.date < meta.summaryFrom ? 'limit' : reason;
}

// Pełna lista podsumowań oznacza, że serwer pominął starsze spokojne biegi. summaryFrom to data najstarszego odczytanego.
export function summaryLimit(rows, meta) {
  if (!Array.isArray(meta?.summaries) || meta.summaries.length < limits.summaries) return null;
  return rows.filter(row => row.summary && row.date).map(row => row.date).sort()[0] ?? null;
}

// Biegi z Garmina bez ustalonego rodzaju nie należą do żadnego widoku, więc trzeba je pokazać osobno.
export const unsortedRuns = rows => rows.filter(row => row.kind === 'unknown' && row.a && environmentOf(row) !== 'unknown');

// Starszy serwer nie podaje pokrycia tętna. Zna je tylko z liczby zakwalifikowanych próbek: gdy jest ich prawie tyle co sekund, tętno jest pełne.
function summaryLap({ lap, timeInRange }) {
  const valid = num(timeInRange?.valid);
  return num(lap.hrSeconds) === null && valid !== null && isFull(valid / lap.seconds) ? { ...lap, hrSeconds: valid } : lap;
}

// status: confirmed – wchodzi do trendu; candidate – liczby widać w treningu, ale nie w trendzie; none – brak części głównej.
export function mainPart(row, meta = {}) {
  const environment = environmentOf(row), { summary } = row, lap = summary?.lap;
  if (meta.capabilities?.main_parts === 0 || meta.main_parts === null ||
      meta.capabilities?.main_parts === 1 && !Array.isArray(meta.main_parts)) return excluded('scopesError', environment);
  if (row.main && (!Array.isArray(row.main.segments) || !row.main.segments.some(s => s?.role === 'work') ||
      row.main.segments.some(s => !['work','rest'].includes(s?.role)))) return excluded('scopesError', environment);
  if (row.main) return scopedPart(row, environment);
  if (meta.missingFit?.has(String(row.a?.garmin_activity_id))) return excluded('noFile', environment);
  if (scopeNotLoaded(row, meta)) return excluded('limit', environment);
  if (!lap) return excluded(missingReason(row, meta), environment);
  const confirmed = soleMatch(summary, row.a), several = !confirmed && (summary.quality === 'reported_segment' || summary.matches > 1), single = summary.lapCount === 1;
  const reported = environment === 'treadmill' && num(row.r?.distance_m) !== null;
  return {
    status: confirmed && !single ? 'confirmed' : 'candidate',
    reason: single ? 'singleLap' : confirmed ? null : several ? 'ambiguous' : reported ? 'treadmillReport' : 'unconfirmed',
    name: lapName(lap.index), environment, values: watchValues(summaryLap(summary), environment), original: null, scope: 'lap', gap: num(lap.gap) ?? 0,
    structure: { works: 1, rests: 0, gaps: 0, continuous: true }, shape: { type: 'continuous', label: 'Bieg ciągły' },
  };
}

export const partTitle = ({ name, status }) => [name, status === 'confirmed' ? 'część główna' : 'kandydat na część główną'].filter(Boolean).join(' · ');
export const scopeProof = ({ status, reason, scope }) => status !== 'confirmed' ? `${partReasons[reason][1]} Poza trendem postępów.`
  : scope === 'report' ? 'Zakres potwierdzony w raporcie.' : 'Zgodne z zapisanym odcinkiem.';

// Tętno z części czasu zostaje w treningu z podpisem, ale nie trafia na wykres ani do różnic. Próg to 98% czasu.
export const fullHr = hr => hr.value !== null && isFull(hr.share);
export const hrLimit = hr => hr.value === null || fullHr(hr) ? '' : num(hr.share) === null ? 'pokrycie nieznane' : `z ${Math.floor(hr.share * 100)}% czasu`;

// Czego brakuje w pomiarze.
export function partGaps({ values, gap = 0, cut = 0, structure }) {
  if (!values) return [];
  const { hr } = values;
  return [
    hrLimit(hr) && `${num(hr.share) === null ? 'Nie wiadomo, jaką część czasu obejmuje tętno' : `Tętno zmierzono przez ${formatDuration(hr.share * hr.length)} z ${formatDuration(hr.length)}`}, więc nie ma go na wykresie ani w różnicach.`,
    cut > 0 && values.pace.value === null && `Bez dystansu i tempa: w ${structure.works > 1 ? `${cut} z ${structure.works} odcinków` : 'odcinku'} brakuje próbek FIT albo są zbyt rzadkie, także na początku lub końcu. Nie uzupełniamy ich.`,
    gap >= 10 && `W zapisie odcinków brakuje ${formatDuration(gap)}: zegarek był zatrzymany albo dane się nie zapisały.`,
    structure?.gaps > 0 && 'Między odcinkami jest część zapisu, której raport nie opisuje. Nie ma jej w wynikach.',
  ].filter(Boolean);
}

// Rola każdego okrążenia według potwierdzonego zakresu, do analizy FIT.
export function lapRoles({ main }) {
  const own = main?.confirmed ? main.segments.filter(x => x.lap !== undefined) : [];
  if (!own.length) return null;
  const last = own.at(-1).lap;
  return index => own.find(x => x.lap === index)?.role === 'work' ? 'część główna' : own.some(x => x.lap === index) ? 'przerwa'
    : index < own[0].lap ? 'przed częścią główną' : index > last ? 'po części głównej' : 'nieopisane w raporcie';
}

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
