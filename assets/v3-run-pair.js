import { esc, fmt, missingParts, num, pace } from './v3-model.js';
import { formatDuration, sessionStatusLabel } from './v3-format.js';
import { newestFirst, recordedScopes, startTime, wholeRecord } from './v3-running.js';
import { environments, mainPart, partGaps, partReasons } from './v3-main-part.js';

export const pairModes = [['main', 'Część główna'], ['whole', 'Cały zapis']];
export const pairDefaults = { picks: [null, null], mode: 'main' };

// Bieg wykonany w całości lub częściowo. Plan i odwołana jednostka nie mają czego porównywać.
export const comparableRuns = rows =>
  newestFirst(rows.filter(row => row.group === 'endurance' && ['completed', 'partial'].includes(row.status)));

// Zawsze dwa różne treningi. Bez wyboru drugi (B) jest najnowszy z oglądanego rodzaju, a pierwszy to poprzedni bieg tego samego rodzaju, o ile jest.
export function runPair(list, picks = [null, null], kind = null) {
  if (list.length < 2) return null;
  const wanted = picks.map(pick => pick && list.find(row => row.key === pick.key));
  const second = wanted[1] ?? list.find(row => row !== wanted[0] && row.kind === kind) ?? list.find(row => row !== wanted[0]);
  const others = list.filter(row => row !== second), earlier = list.slice(list.indexOf(second) + 1);
  const first = wanted[0] && wanted[0] !== second ? wanted[0]
    : earlier.find(row => row.kind === second.kind) ?? earlier[0] ?? others[0];
  return { first, second, missing: picks.filter((pick, i) => pick && !wanted[i]) };
}

const positive = value => num(value) > 0;
const paceOf = (seconds, meters) => positive(seconds) && positive(meters) ? seconds / (meters / 1000) : null;
const signed = (value, text) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${text(Math.abs(value))}`;
// Liczba dokładnie taka, jaką widać na ekranie, żeby różnica zgadzała się z obiema wartościami.
const asShown = (value, digits) => Number(value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: digits }));
const unit = (name, digits = 0) => ({ round: value => asShown(value, digits), text: value => `${fmt(value, digits)}${name && ` ${name}`}` });

const formats = {
  duration: { round: Math.round, text: formatDuration },
  distance: { round: value => asShown(value / 1000, 2), text: value => `${fmt(value, 2)} km`, show: value => `${fmt(value / 1000, 2)} km` },
  pace: { round: Math.round, text: value => `${fmt(value)} s/km`, show: pace },
  bpm: unit('bpm'), cadence: unit(''), load: unit('', 1), rpe: unit('', 1),
};

// Wartość bez pomiaru nie ma źródła. blocked podaje, dlaczego widoczna wartość nie nadaje się do odejmowania.
const reading = (value, source, blocked = '') => ({ value: num(value), source, blocked });

// Raport nie ma pola z zakresem: jego czas i dystans mogą opisywać cały trening albo samą część główną.
// Zakresu nie zgadujemy z długości, tempa ani notatek, więc takiej wartości nie odejmujemy.
const unknownScope = 'zakres niepewny';

// Czas, dystans i tempo z jednego podpisanego zakresu. Tempo nie łączy czasu Garmin z dystansem z raportu.
function wholeValues(row) {
  const scopes = recordedScopes(row), broken = row.a && missingParts(row.a) > 0 ? 'niepełny zapis' : '';
  const shared = row.sharedReport ? 'wspólny raport' : '';
  const of = field => {
    const scope = scopes.find(item => item[field] !== null);
    return reading(scope?.[field], scope?.label, scope?.label === wholeRecord ? broken : unknownScope);
  };
  const paired = scopes.find(scope => paceOf(scope.duration, scope.distance) !== null);
  const garmin = value => reading(value, wholeRecord, broken);
  return {
    duration: of('duration'), distance: of('distance'),
    pace: reading(paired && paceOf(paired.duration, paired.distance), paired?.label, paired?.label === wholeRecord ? broken : unknownScope),
    hr: garmin(row.a?.average_hr_bpm), maxHr: garmin(row.a?.max_hr_bpm), load: garmin(row.a ? row.load : null),
    rpe: reading(row.rpe, 'raport', shared),
  };
}

// Część główna z tej samej funkcji co szczegóły i wykres. Tętno z części czasu nie nadaje się do odejmowania.
function mainValues(part) {
  const of = key => { const own = part.values?.[key]; return reading(own?.value ?? null, own?.source, key === 'hr' && own?.share < .98 ? 'niepełne tętno' : ''); };
  return { duration: of('seconds'), distance: of('distance'), pace: of('pace'), hr: of('hr'), cadence: of('cadence') };
}

const fields = {
  whole: [['duration', 'Czas', 'duration'], ['distance', 'Dystans', 'distance'], ['pace', 'Średnie tempo', 'pace'], ['hr', 'Średnie HR', 'bpm'],
    ['maxHr', 'Maks. HR', 'bpm'], ['load', 'Obciążenie Garmin', 'load'], ['rpe', 'RPE sesji', 'rpe']],
  main: [['duration', 'Czas', 'duration'], ['distance', 'Dystans', 'distance'], ['pace', 'Tempo', 'pace'], ['hr', 'Średnie HR', 'bpm'], ['cadence', 'Kadencja (kroków/min)', 'cadence']],
};

// Prosta różnica B − A. Powstaje tylko dla dwóch wartości z tego samego źródła i potwierdzonego zakresu.
export function comparePair(first, second, mode = 'whole', meta = {}) {
  const parts = mode === 'main' ? [first, second].map(row => mainPart(row, meta)) : [], values = mode === 'main' ? parts.map(mainValues) : [first, second].map(wholeValues);
  return fields[mode].map(([name, label, format]) => {
    const [a, b] = values.map(side => side[name]), { round, text, show = text } = formats[format];
    const known = a.value !== null && b.value !== null;
    const reason = !known ? '' : a.blocked || b.blocked || (parts[0]?.status !== parts[1]?.status ? 'różne dopasowanie' : a.source !== b.source ? 'różne źródło' : '');
    return {
      name, label, reason, values: [a, b].map(({ value, source, blocked }) => value === null ? { text: '—', source: '' }
        : { text: show(value), source: blocked === unknownScope ? `${source}, ${unknownScope}` : source }),
      difference: known && !reason ? signed(asShown(round(b.value) - round(a.value), 3), text) : null,
    };
  });
}

const fullDate = date => date.split('-').reverse().join('.');

// Godzina tylko tam, gdzie odróżnia treningi z jednego dnia. Gdy to nie wystarcza, dochodzi numer.
export function runLabels(list) {
  const days = new Map(), used = new Map();
  for (const { date } of list) days.set(date, (days.get(date) ?? 0) + 1);
  return new Map(list.map(row => {
    const label = [[fullDate(row.date), days.get(row.date) > 1 && startTime(row)].filter(Boolean).join(', '), row.name].join(' · ');
    const seen = (used.get(label) ?? 0) + 1;
    used.set(label, seen);
    return [row.key, seen > 1 ? `${label} · zapis ${seen}` : label];
  }));
}

function about(row, link) {
  const name = row.a?.activity_name, notes = String(row.report?.values.notes ?? row.s?.user_notes ?? '').trim();
  const warnings = [
    row.status === 'partial' && sessionStatusLabel('partial'),
    row.a && missingParts(row.a) > 0 && 'Zapis Garmin bez wszystkich części',
    row.sharedReport && 'Jeden raport dotyczy kilku zapisów Garmin',
  ].filter(Boolean);
  return { warnings, notes, head: `${name ? `<strong>${esc(name)}</strong>` : ''}<span>${esc(row.name)}</span><span class="small">${esc([startTime(row), row.source].filter(Boolean).join(' · '))}</span>${
    warnings.map(text => `<span class="small warn">${esc(text)}</span>`).join('')}${link(row)}` };
}

export function runPairView(rows, { picks, mode }, { meta = {}, modes = '', link = () => '', none = '', kind = null } = {}) {
  const list = comparableRuns(rows), pair = runPair(list, picks, kind);
  if (!pair) return `<p class="empty">${esc(none || 'Do porównania potrzeba dwóch biegów w wybranym okresie.')}</p>`;
  const labels = runLabels(list), chosen = [pair.first, pair.second], letters = ['A', 'B'], sides = chosen.map(row => about(row, link));
  const select = i => `<div class="run-pair-side"><label for="runPair${i}">Trening ${letters[i]}</label><select id="runPair${i}" data-run-pair>${list.map(row =>
    `<option value="${esc(row.key)}"${row === chosen[i] ? ' selected' : ''}${row === chosen[1 - i] ? ' disabled' : ''}>${esc(labels.get(row.key))}</option>`).join('')}</select>${sides[i].head}</div>`;
  const result = comparePair(...chosen, mode, meta), main = mode === 'main', parts = main ? chosen.map(row => mainPart(row, meta)) : [];
  const cell = ({ text, source }) => `<td>${esc(text)}${source && (main ? !source.includes('Garmin') : source !== wholeRecord && source !== 'raport') ? `<small>${esc(source)}</small>` : ''}</td>`;
  const absent = parts.map((part, i) => [part.status !== 'confirmed' && partReasons[part.reason][1], ...partGaps(part)].filter(Boolean)
    .map(text => `<p class="small warn">Trening ${letters[i]}: ${esc(text)}</p>`).join('')).join('');
  const described = [['Zakres', part => part.name], ['Dopasowanie', part => part.values && (part.status === 'confirmed' ? 'część główna' : 'kandydat')], ['Środowisko', part => environments[part.environment]]];
  const partRows = described.map(([label, text]) => `<tr><th scope="row">${label}</th>${parts.map(part => `<td>${esc(text(part) || '—')}</td>`).join('')}<td></td></tr>`).join('');
  const unconfirmed = result.some(row => row.values.some(({ source }) => source.endsWith(unknownScope)));
  const blocked = [...new Set(result.map(row => row.reason).filter(reason => reason && reason !== unknownScope))];
  const explained = {
    'niepełny zapis': 'Bez różnicy pomiarów Garmin, bo jeden z zapisów nie ma wszystkich części.',
    'wspólny raport': 'Bez różnicy wartości z raportu, który dotyczy kilku zapisów naraz.',
    'różne dopasowanie': 'Bez różnic, bo tylko jeden trening ma potwierdzoną część główną.',
    'różne źródło': 'Bez różnicy tam, gdzie wartości pochodzą z różnych źródeł, np. z zegarka i z raportu.',
    'niepełne tętno': 'Bez różnicy tętna, bo jeden z pomiarów nie obejmuje całej części głównej.',
  };
  const table = main && !parts.some(part => part.values) ? '' : `<table class="table"><thead><tr><td></td><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead><tbody>${main ? partRows : ''}${result.map(row =>
    `<tr><th scope="row">${row.label}</th>${row.values.map(cell).join('')}<td>${row.difference === null ? `<span class="muted">${row.reason ? 'bez różnicy' : '—'}</span>` : esc(row.difference)}</td></tr>`).join('')}</tbody></table>`;
  const notes = main ? '' : sides.map((side, i) => side.notes && `<details class="original" data-view-key="run-pair-notes-${i}"><summary>Notatki z raportu · trening ${letters[i]}</summary><div class="note">${
    side.notes.split(/\n+/).map(line => `<p>${esc(line)}</p>`).join('')}</div></details>`).join('');
  return `<div class="run-pair">${pair.missing.map(pick => `<p class="small warn">Wybrany wcześniej trening z ${esc(fullDate(pick.date))} nie występuje w tym okresie. Pokazano inny.</p>`).join('')}
   <div class="run-pair-picks">${select(0)}${select(1)}</div>${modes}
   ${pair.first.kind !== pair.second.kind ? '<p class="small warn">To różne rodzaje treningu.</p>' : ''}${absent}
   ${unconfirmed ? '<p class="small warn">Zakres raportu jest niepotwierdzony: czas i dystans mogą dotyczyć całego treningu albo tylko jego części. Dlatego nie liczymy różnicy czasu, dystansu i tempa.</p>' : ''}
   ${table}
   ${blocked.map(reason => `<p class="small warn">${explained[reason]}</p>`).join('')}
   <p class="small">${main ? 'Sama praca, bez rozgrzewki, przerw i schłodzenia.' : 'Pomiary Garmin obejmują cały zapis, razem z rozgrzewką. RPE sesji pochodzi z raportu.'} B − A to różnica liczb, a nie ocena. Przy tempie plus oznacza wolniej.</p>${notes}</div>`;
}
