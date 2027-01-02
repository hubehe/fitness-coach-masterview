import { createUnitStore } from './v3-workout.js';

const strengthKinds = new Set(['lower', 'upper', 'strength', 'power']);
const maxSets = 30;
const maxNote = 2000;
const maxInput = 20;
export const unnamedExercise = 'Ćwiczenie';

// Odczyt sekcji [ĆWICZENIE]. Interpretujemy wyłącznie zapis opisany w docs/training-plan-format.md.
// Wszystko inne zostaje tekstem trenera.

const number = '\\d+(?:[.,]\\d+)?';
const range = `(${number})(?:\\s*[–—-]\\s*(${number}))?`;
const words = '\\p{L}+(?:\\s+\\p{L}+)?';
const bodyweightPattern = /^(?:masa własna|masą własną|mas[aą] własnego ciała)$/iu;
const loadPattern = new RegExp(
  `^(\\d+\\s*×\\s*|\\d+\\s+\\p{L}+\\s+po\\s+|(?:masa własna\\s*)?\\+\\s*|(?:pomoc|odciążenie)\\s+)?${range}\\s*(kg|lbs?)(\\s+na\\s+${words}|\\s+łącznie)?$`, 'iu');
const workPattern = new RegExp(
  `^(?:${range}|max)(?:\\s*(s|sek\\.?|sekund\\p{L}*|m|min|minut\\p{L}*)|\\s*(?:powt\\.?|powtórze\\p{L}*))?(\\s+na\\s+${words}|\\s*/\\s*${words})?$`, 'iu');
const labels = new Map([
  ['ciężar', 'load'], ['obciążenie', 'load'],
  ['docelowe rpe', 'rpe'], ['rpe docelowe', 'rpe'], ['rpe', 'rpe'],
  ['przerwa', 'rest'], ['przerwy', 'rest'],
  ['technika', 'technique'], ['wskazówki', 'technique'], ['wskazówki techniczne', 'technique'],
  ['dostosowanie', 'adjustment'],
]);

const toNumber = text => Number(text.replace(',', '.'));
export const decimal = value => value.toLocaleString('pl-PL', { useGrouping: false, maximumFractionDigits: 3 });

function parseLoad(text) {
  if (bodyweightPattern.test(text)) return { text, kind: 'bodyweight', value: null };
  const match = loadPattern.exec(text);
  if (match) {
    const [, prefix = '', low, high, unit, suffix = ''] = match;
    const kind = /^(?:pomoc|odciążenie)/iu.test(prefix) ? 'assist' : prefix.includes('+') ? 'added' : 'external';
    return { text, kind, prefix, suffix, unit, value: high === undefined ? toNumber(low) : null };
  }
  // Sama liczba bez jednostki jest niejednoznaczna. Opis słowny pozostaje opisem.
  return /\p{L}/u.test(text) ? { text, kind: 'text', value: null } : null;
}

function parseWork(text) {
  const match = workPattern.exec(text);
  if (!match) return null;
  const [, low, high, unit, side = ''] = match;
  const kind = unit?.toLowerCase() === 'm' ? 'distance' : unit ? 'time' : 'reps';
  const values = [low, high].filter(Boolean).map(toNumber);
  if (values.some(value => value <= 0 || (kind === 'reps' && !Number.isInteger(value)))) return null;
  const amount = low === undefined ? 'max' : high === undefined ? low : `${low}–${high}`;
  const minutes = /^min/iu.test(unit ?? '');
  return {
    kind, side, amount, unit: kind === 'distance' ? 'm' : unit ? (minutes ? 'min' : 's') : '',
    // Czas wykonania zapisujemy w sekundach.
    value: values.length === 1 ? values[0] * (minutes ? 60 : 1) : null,
  };
}

function parseSet(body, type, setNumber) {
  const [main, ...extras] = body.split(';').map(part => part.trim());
  const split = main.lastIndexOf('×');
  const work = parseWork(main.slice(split + 1).trim());
  const load = split === -1 ? undefined : parseLoad(main.slice(0, split).trim());
  if (!work || load === null) return null;
  const set = { type, number: setNumber, work, load };
  for (const extra of extras) {
    const match = /^(?:docelowe\s+)?(RPE|przerwa):?\s+(.+)$/iu.exec(extra);
    const key = match?.[1].toLowerCase() === 'rpe' ? 'rpe' : 'rest';
    if (!match || set[key] !== undefined) return null;
    set[key] = match[2];
  }
  return set;
}

export function parseExercise(text) {
  // Litera „x” pełni rolę znaku mnożenia tylko przy odstępie lub cyfrze.
  const lines = text.split('\n').map(line => line.trim());
  const first = lines.findIndex(Boolean);
  const title = lines[first] ?? '';
  const normalize = line => line.replace(/(?<=[\s\d])[xX](?=[\s\d])/gu, '×');
  const seriesPattern = /^seria(?:\s+(rozgrzewkowa|robocza))?\s+(\d+):\s*(.+)$/iu;
  const sharedPattern = /^(?:serie(\s+robocze)?:\s*)?(\d+)\s*×\s*([^×;]+)$/iu;
  const labelOf = line => {
    const match = /^([^:]+):\s*(.*)$/u.exec(line);
    const key = labels.get(match?.[1].trim().toLowerCase());
    return key ? { key, value: match[2].trim() } : null;
  };
  const isSeries = line => /^seri[ae]\b[^:]*:/iu.test(line);
  const description = { type: 'block', exercise: true, title: unnamedExercise, text };
  const problem = reason => ({ ...description, reason });
  if (!title || isSeries(title) || sharedPattern.test(normalize(title)) || labelOf(title)) return problem('Brak nazwy ćwiczenia.');
  description.title = title;
  description.text = lines.slice(first + 1).join('\n').trim();

  const common = {};
  const prose = { technique: [], adjustment: [], notes: [] };
  const sets = [];
  let shared = null;
  let target = 'notes';
  for (const line of lines.slice(first + 1)) {
    const normalized = normalize(line);
    const series = seriesPattern.exec(normalized);
    const sharedMatch = sharedPattern.exec(normalized);
    const label = labelOf(line);
    if (target !== 'notes' && !prose[label?.key]) {
      // Po „Technika:” lub „Dostosowanie:” następuje już tylko opis. Parametr w tym miejscu
      // mógłby oznaczać wariant modyfikacji, więc nie odczytujemy go jako planu.
      if (label?.value || isSeries(line)) return problem('Zapis serii lub parametru we wskazówkach. Przenieś go przed wskazówki, jeśli dotyczy planu.');
      prose[target].push(line);
    } else if (series) {
      const type = { rozgrzewkowa: 'warmup', robocza: 'working' }[series[1]?.toLowerCase()] ?? null;
      const set = parseSet(series[3], type, Number(series[2]));
      // Numeracja musi być kolejna, osobno dla serii rozgrzewkowych.
      if (!set) return problem('Nieczytelna miara, ciężar lub parametry pojedynczej serii.');
      if (set.number !== sets.filter(item => item.type === type).length + 1) return problem('Numeracja serii musi zaczynać się od 1 i być kolejna.');
      sets.push(set);
    } else if (sharedMatch) {
      const count = Number(sharedMatch[2]);
      const work = parseWork(sharedMatch[3].trim());
      if (shared) return problem('Dwa zapisy wspólnej liczby serii.');
      if (!work || count < 1 || count > maxSets) return problem('Nieobsługiwana miara lub liczba serii.');
      shared = { type: sharedMatch[1] ? 'working' : null, count, work };
    } else if (isSeries(line)) {
      return problem('Brak numeru lub miary serii albo nieobsługiwany zapis serii.');
    } else if (label && prose[label.key]) {
      target = label.key;
      if (label.value) prose[target].push(label.value);
    } else if (label?.value) {
      if (common[label.key] !== undefined) return problem('Powtórzony parametr ćwiczenia.');
      common[label.key] = label.key === 'load' ? parseLoad(normalize(label.value)) : label.value;
      if (common[label.key] === null) return problem('Nieczytelny ciężar lub jednostka.');
    } else {
      prose.notes.push(line);
    }
  }
  const individual = new Set(sets.filter(set => set.type !== 'warmup').map(set => set.type));
  if (individual.size > 1 || (individual.size && shared)) return problem('Niejednoznaczny zapis serii roboczych. Użyj jednego sposobu zapisu.');
  for (let i = 1; i <= (shared?.count ?? 0); i++) sets.push({ type: shared.type, number: i, work: shared.work });
  if (!sets.length) return problem('Brak rozpisanych serii.');
  if (sets.length > maxSets) return problem('Za dużo serii w jednym ćwiczeniu.');
  return {
    type: 'sets', exercise: true, title, text: description.text,
    // Wspólne parametry nie obejmują serii rozgrzewkowych.
    sets: sets.map(set => ({
      type: set.type, number: set.number, work: set.work,
      load: set.load ?? (set.type === 'warmup' ? null : common.load ?? null),
      rpe: set.rpe ?? (set.type === 'warmup' ? null : common.rpe ?? null),
      rest: set.rest ?? (set.type === 'warmup' ? null : common.rest ?? null),
    })),
    ...Object.fromEntries(Object.entries(prose).map(([key, value]) => [key, value.join('\n').trim()])),
  };
}

export function strengthItems(entry, prescription) {
  if (entry?.status !== 'pending' || !strengthKinds.has(entry.plan.kind) || prescription?.format !== 'v1') return [];
  return prescription.sections
    .filter(section => section.kind === 'stage' || section.kind === 'exercise')
    .map(section => section.kind === 'exercise'
      ? parseExercise(section.text)
      : { type: 'block', exercise: false, title: section.title, text: section.text });
}

// Zapis wartości. Plan i wykonanie zachowują notację trenera, np. „2 hantle po 14 kg”.

function workText({ kind, side }, amount, unit, withLoad) {
  const suffix = side.trim().startsWith('/') ? side.trim() : side.trim() && ` ${side.trim()}`;
  return `${amount}${kind === 'distance' ? ' m' : kind === 'time' ? ` ${unit}` : withLoad ? '' : ' powt.'}${suffix}`;
}

export function plannedText({ load, work }) {
  return (load ? `${load.text} × ` : '') + workText(work, work.amount, work.unit, Boolean(load));
}

// Granice planu do porównania z wykonaniem. Opis słowny, „max” i masa własna ich nie mają.
const bounds = (low, high, factor = 1) => low === undefined ? null : [toNumber(low) * factor, toNumber(high ?? low) * factor];
export function loadBounds(load) {
  const match = load?.unit ? loadPattern.exec(load.text) : null;
  return match ? bounds(match[2], match[3]) : null;
}
export function workBounds({ amount, unit }) {
  const [low, high] = amount.split('–');
  return amount === 'max' ? null : bounds(low, high, unit === 'min' ? 60 : 1);
}

export const shortLabel = set => set.extra ? `Dodatkowa ${set.number}` : `${set.type === 'warmup' ? 'Rozgrzewkowa ' : 'S'}${set.number}${set.type === 'working' ? ' (robocza)' : ''}`;

export function setLabel({ type, number: setNumber }) {
  if (type === 'extra') return `Seria dodatkowa ${setNumber}`;
  return `${type === 'warmup' ? 'Seria rozgrzewkowa' : type === 'working' ? 'Seria robocza' : 'Seria'} ${setNumber}`;
}

export function actualLoadText(load, { load: value, bodyweight }) {
  if (load?.kind === 'bodyweight') {
    if (value == null) return bodyweight ? load.text : '';
    return bodyweight ? `${load.text} + ${decimal(value)} kg` : `dodatkowo ${decimal(value)} kg`;
  }
  if (value == null) return '';
  return load?.unit ? `${load.prefix}${decimal(value)} ${load.unit}${load.suffix}` : `${decimal(value)} kg`;
}

export function actualText(set, actual) {
  const load = actualLoadText(set.load, actual) || (set.load?.kind === 'text' && actual.work != null ? set.load.text : '');
  const work = actual.work == null ? '' : workText(set.work, decimal(actual.work), 's', Boolean(load));
  if (!load && !work && actual.rpe == null) return 'bez podanych parametrów';
  const parts = load && work ? [`${load} × ${work}`] : [load || work].filter(Boolean);
  if (!work) parts.push(`${set.work.kind === 'distance' ? 'dystans' : set.work.kind === 'time' ? 'czas' : 'powtórzenia'}: nie podano`);
  if (!load && set.load) parts.push('ciężar: nie podano');
  parts.push(actual.rpe == null ? 'RPE: nie podano' : `RPE ${decimal(actual.rpe)}`);
  return parts.join(', ');
}

// Wartości dokładne. Zakresy, „max” i opisy słowne nigdy nie stają się wynikiem.
export function exactPlan({ load, work }) {
  const actual = {};
  if (work.value !== null) actual.work = work.value;
  if (load?.kind === 'bodyweight') actual.bodyweight = true;
  else if (load && load.value !== null) actual.load = load.value;
  const complete = actual.work !== undefined && (!load || actual.load !== undefined || actual.bodyweight === true);
  return { actual, complete };
}

export function fieldValues(record = {}) {
  if (record.input) return record.input;
  const values = {};
  for (const [key, value] of Object.entries(record.actual ?? {})) values[key] = value === true ? value : decimal(value);
  return values;
}

const filled = value => value === true || (typeof value === 'string' && value.trim() !== '');
export const hasResult = input => ['load', 'work', 'bodyweight'].some(key => filled(input[key]));

export function readInput(set, input) {
  const actual = {};
  const errors = {};
  const rules = {
    load: [value => value <= 9999, 'Wpisz ciężar jako liczbę, np. 72,5.', 2],
    work: set.work.kind === 'distance'
      ? [value => value > 0 && value <= 300000, 'Wpisz dodatni dystans w metrach.', 2]
      : set.work.kind === 'time'
      ? [value => value <= 9999, 'Wpisz czas w sekundach, np. 20.', 2]
      : [value => value <= 999 && Number.isInteger(value), 'Wpisz całkowitą liczbę powtórzeń.', 2],
    rpe: [value => value <= 10, 'Wpisz RPE od 0 do 10, np. 6,5.', 1],
  };
  for (const [key, [valid, message, places]] of Object.entries(rules)) {
    if (!filled(input[key])) continue;
    const text = input[key].trim();
    // Dokładność jest taka jak w bazie, żeby zapis niczego nie zaokrąglał.
    const value = new RegExp(`^\\d+(?:[.,]\\d{1,${places}})?$`).test(text) ? toNumber(text) : NaN;
    if (valid(value)) actual[key] = value;
    else errors[key] = message;
  }
  if (input.bodyweight === true) actual.bodyweight = true;
  return { actual, errors, valid: !Object.keys(errors).length };
}

// Szkic wykonania. Brak wpisu serii oznacza brak potwierdzenia.

export const positions = item => item.type === 'sets' ? item.sets.length : 1;
const keyOf = (item, set) => `${item}:${set}`;
export const setRecord = (state, item, set) => state.sets[keyOf(item, set)] ?? {};
const statusOf = (state, item, set) => {
  const record = setRecord(state, item, set);
  return record.status === 'done' && record.input ? 'todo' : record.status ?? 'todo';
};
const initialDraft = () => ({ item: 0, set: 0, order: null, sets: {}, extras: {}, removed: null, note: '', previous: [], save: null });
const validPosition = (items, item, set = 0) => Number.isInteger(item) && item >= 0 && item < items.length &&
  Number.isInteger(set) && set >= 0 && set < positions(items[item]);

export const itemOrder = (state, items) => state.order ?? items.map((_, index) => index);

export function itemProgress(state, items, item) {
  const total = positions(items[item]);
  const count = status => Array.from({ length: total }, (_, set) => statusOf(state, item, set)).filter(s => s === status).length;
  return { total, done: count('done'), skipped: count('skipped'), todo: count('todo') };
}

export function workingLabel(work) {
  return `${work.done} z ${work.planned} serii roboczych · pominięte: ${work.skipped} · dodatkowe: ${work.extra}` +
    (work.missing ? ` · bez wyniku: ${work.missing}` : '') + (work.pending ? ` · do decyzji: ${work.pending}` : '');
}

export function workingCount(state, items) {
  const count = { planned: 0, done: 0, skipped: 0, extra: 0, missing: 0, pending: 0 };
  draftItems(items, state).forEach((item, index) => item.sets?.forEach((set, i) => {
    if (set.type === 'warmup') return;
    const record = setRecord(state, index, i);
    if (!set.extra) count.planned++;
    if (record.status === 'done' && !record.input) {
      count[set.extra ? 'extra' : 'done']++;
      if (!Object.keys(record.actual).length) count.missing++;
    } else if (record.status === 'skipped') {
      if (!set.extra) count.skipped++;
    } else count.pending++;
  }));
  return count;
}

export function draftProgress(state, items) {
  const totals = { sets: { total: 0, done: 0, skipped: 0 }, blocks: { total: 0, done: 0, skipped: 0 }, todo: 0 };
  items.forEach((item, index) => {
    const progress = itemProgress(state, items, index);
    const group = totals[item.type === 'sets' ? 'sets' : 'blocks'];
    for (const key of ['total', 'done', 'skipped']) group[key] += progress[key];
    totals.todo += progress.todo;
  });
  return totals;
}

function nextPosition(state, items, item, set) {
  const findIn = (index, start = 0) => {
    const total = positions(items[index]);
    for (let step = 0; step < total; step++) {
      const candidate = (start + step) % total;
      if (statusOf(state, index, candidate) === 'todo') return { item: index, set: candidate };
    }
    return null;
  };
  const order = itemOrder(state, items);
  const place = order.indexOf(item);
  const later = [...order.slice(place + 1), ...order.slice(0, place)];
  return findIn(item, set + 1) ?? later.reduce((found, index) => found ?? findIn(index), null) ?? { item, set };
}

// Rozpoczęty zapis wiąże szkic z jednym treningiem, dopóki serwer nie rozstrzygnie wyniku. `target` to null, gdy nie wiadomo, czy nowy trening powstał.
export function boundSave(save) {
  if (!save || save.done) return null;
  const made = save.target ? save.target === `s:${save.id}` : save.pending === 'create';
  return save.pending || made ? { target: save.target, session: save.session, made } : null;
}

export function rowInput(set, record) {
  const proposal = record.actual || set.extra ? {} : fieldValues({ actual: exactPlan(set).actual });
  return { ...proposal, ...fieldValues(record) };
}

export function rowResult(set, record) {
  const result = readInput(set, rowInput(set, record));
  if (result.actual.work == null && !result.errors.work) result.errors.work = 'Wpisz wykonanie.';
  if (set.load?.unit && result.actual.load == null && !result.errors.load) result.errors.load = 'Wpisz ciężar.';
  return { ...result, valid: !Object.keys(result.errors).length };
}

export function previousSet(state, item, index) {
  const set = item.sets[index];
  const signature = ({ work, load, type }) => [work.kind, work.side.trim(), load?.kind, load?.prefix, load?.suffix, load?.unit, type === 'warmup'];
  if (set.load?.kind === 'text') return null;
  for (let i = index - 1; i >= 0; i--) {
    const record = setRecord(state, state.item, i);
    if (record.status !== 'done' || record.input || record.actual.work == null) continue;
    if (JSON.stringify(signature(item.sets[i])) !== JSON.stringify(signature(set))) return null;
    const { rpe, ...values } = fieldValues(record);
    return { index: i, values };
  }
  return null;
}

export function rowStatus(record) {
  if (record.status === 'skipped') return 'Pominięto';
  if (record.status === 'done') return record.input ? 'Zmieniono po zatwierdzeniu' : 'Wykonano';
  return record.input ? 'Wpisano, nie zatwierdzono' : 'Do wykonania';
}

// Dodatkowe wiersze zawsze po planie. Kolejność ćwiczeń nie zmienia kluczy szkicu.
export function draftItems(items, state) {
  return items.map((item, index) => {
    if (!item.sets) return item;
    const planned = item.sets.filter(set => !set.extra);
    const model = planned.findLast(set => set.type !== 'warmup');
    const count = state.extras?.[index];
    if (!model || !Number.isInteger(count) || count < 1 || count > maxSets) return { ...item, sets: planned };
    const extra = Array.from({ length: count }, (_, i) => ({
      ...model, type: 'extra', extra: true, number: i + 1, rpe: null, rest: null,
    }));
    return { ...item, sets: [...planned, ...extra] };
  });
}

function resizeDraft(state, item, sets, op, index) {
  const offset = sets.filter(set => !set.extra).length;
  const records = sets.slice(offset).map((_, i) => setRecord(state, item, offset + i));
  let removed = state.removed;
  if (op === 'remove' && sets[index]?.extra) {
    removed = { item, index, record: records.splice(index - offset, 1)[0] };
  } else if (op === 'restore' && removed?.item === item && records.length < maxSets) {
    index = removed.index;
    records.splice(index - offset, 0, removed.record);
    removed = null;
  } else if (op === 'add' && records.length < maxSets && sets.some(set => set.type !== 'warmup')) {
    index = sets.length;
    records.push({});
  } else return state;
  const updated = { ...state.sets };
  if (op === 'remove') delete updated[keyOf(item, sets.length - 1)];
  records.forEach((record, i) => { updated[keyOf(item, offset + i)] = record; });
  return { ...state, sets: updated, extras: { ...state.extras, [item]: records.length },
    set: Math.min(index, offset + records.length - 1), removed };
}

export function updateStrength(state, items, action, value) {
  // Zapisany trening nie jest już szkicem do edycji. Serie wysłane bez odpowiedzi muszą zostać takie same do ponowienia.
  if (state.save?.done && !['reset', 'forget'].includes(action)) return state;
  if (state.save?.pending === 'sets' && !['saving', 'item', 'set', 'note', 'forget'].includes(action)) return state;
  if (action === 'saving') return { ...state, save: restoreSave(value) };
  items = draftItems(items, state);
  const { item, set } = state;
  if (['add', 'remove', 'restore'].includes(action) && items[item].sets) {
    return resizeDraft(state, item, items[item].sets, action, value);
  }
  const plan = items[item].type === 'sets' ? items[item].sets[set] : null;
  const record = setRecord(state, item, set);
  const status = record.status ?? 'todo';
  const put = (next, entries = [[keyOf(item, set), next]]) => ({ ...state, sets: { ...state.sets, ...Object.fromEntries(entries) } });
  const advance = next => status === 'todo' ? { ...next, ...nextPosition(next, items, item, set) } : next;

  if (action === 'row' && validPosition(items, item, value.index) && plan) {
    const index = value.index, selected = items[item].sets[index];
    const current = setRecord(state, item, index);
    const write = (entry, focus = index) => ({ ...put(null, [[keyOf(item, index), entry]]), set: focus });
    if (value.op === 'undo') return write(current.status === 'skipped' && !current.input ? {} : { input: fieldValues(current) });
    if (current.status === 'skipped') return state;
    if (value.op === 'copy' && !current.input && !current.status) {
      const previous = previousSet(state, items[item], index);
      return previous ? write({ input: previous.values }) : state;
    }
    if (value.op === 'history-copy' && !current.input && !current.status && value.values) {
      return write({ input: value.values });
    }
    if (value.op === 'input') return write({ ...current, input: { ...rowInput(selected, current), [value.field]: value.value } });
    if (current.status === 'done' && !current.input) return state;
    const next = items[item].sets.findIndex((_, i) => i > index && statusOf(state, item, i) === 'todo');
    const focus = next < 0 ? index : next;
    if (value.op === 'skip') return write({ ...current, status: 'skipped' }, focus);
    if (value.op === 'empty') return write({ status: 'done', actual: {} }, focus);
    const result = rowResult(selected, current);
    if (value.op === 'confirm' && result.valid) return write({ status: 'done', actual: result.actual }, focus);
    return state;
  }
  if (action === 'item' && validPosition(items, value)) {
    const total = positions(items[value]);
    const first = Array.from({ length: total }, (_, i) => i).find(i => statusOf(state, value, i) === 'todo') ?? 0;
    return { ...state, item: value, set: first };
  }
  if (action === 'set' && validPosition(items, item, value)) return { ...state, set: value };
  if (action === 'input' && plan) return put({ ...record, input: { ...fieldValues(record), [value.field]: value.value } });
  if (action === 'fill' && plan) {
    const exact = fieldValues({ actual: exactPlan(plan).actual });
    return put({ ...record, input: { ...fieldValues(record), ...exact } });
  }
  if (action === 'confirm' && plan && status === 'todo' && exactPlan(plan).complete && !hasResult(fieldValues(record))) {
    const { actual, valid } = readInput(plan, fieldValues(record));
    return valid ? advance(put({ status: 'done', planned: true, actual: { ...exactPlan(plan).actual, ...actual } })) : state;
  }
  if (action === 'save' && status !== 'skipped') {
    if (!plan) return advance(put({ status: 'done', actual: {} }));
    const { actual, valid } = readInput(plan, fieldValues(record));
    return valid ? advance(put({ status: 'done', actual })) : state;
  }
  if (action === 'skip' && status === 'todo') return advance(put({ ...record, status: 'skipped' }));
  if (action === 'undo' && status !== 'todo') {
    const values = fieldValues(record);
    // Wartości potwierdzone jednym dotknięciem nie wracają jako wpisane przez użytkownika.
    const input = status === 'done' && record.planned && !record.input ? (values.rpe ? { rpe: values.rpe } : {}) : values;
    return put(plan ? { input } : {});
  }
  if (action === 'skip-item' || action === 'restore-item') {
    const [from, to] = action === 'skip-item' ? ['todo', 'skipped'] : ['skipped', undefined];
    const entries = Array.from({ length: positions(items[item]) }, (_, i) => i)
      .filter(i => (setRecord(state, item, i).status ?? 'todo') === from)
      .map(i => [keyOf(item, i), { ...setRecord(state, item, i), status: to }]);
    const next = put(null, entries);
    return { ...next, ...(action === 'skip-item'
      ? nextPosition(next, items, item, set)
      : { set: Number(entries[0]?.[0].split(':')[1] ?? set) }) };
  }
  if (action === 'move' && validPosition(items, value?.item)) {
    const order = [...itemOrder(state, items)];
    const from = order.indexOf(value.item);
    const to = from + value.step;
    if (to < 0 || to >= order.length) return state;
    [order[from], order[to]] = [order[to], order[from]];
    return { ...state, order: order.every((index, i) => index === i) ? null : order };
  }
  if (action === 'note' && typeof value === 'string') return { ...state, note: value.slice(0, maxNote) };
  if (action === 'reset') return { ...initialDraft(), previous: state.previous, save: boundSave(state.save) ? state.save : null };
  if (action === 'forget') return { ...state, previous: [] };
  return state;
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const texts = value => Array.isArray(value) ? value.filter(text => typeof text === 'string' && text) : [];

// Numer zapisu, cel i wysłane serie przetrwają odświeżenie, więc ponowienie jest dokładnie tą samą próbą.
function restoreSave(value) {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id) return null;
  const session = isRecord(value.session) && ['date', 'kind', 'status'].every(key => typeof value.session[key] === 'string')
    ? { date: value.session.date, kind: value.session.kind, status: value.session.status } : null;
  const target = typeof value.target === 'string' && value.target.startsWith('s:') ? value.target : null;
  const sets = target && Array.isArray(value.sets) && value.sets.length && value.sets.every(isRecord) ? value.sets : null;
  const done = value.done === true && target !== null;
  const pending = done ? null : value.pending === 'sets' && sets ? 'sets' : value.pending === 'create' && !target ? 'create' : null;
  return {
    id: value.id, target, session, done, ...(pending && { pending }), ...(sets && (done || pending) && { sets }),
    ...(pending === 'sets' && value.conflict === true && { conflict: true }), ...(sets && value.earlier === true && { earlier: true }),
  };
}

function restoreDraft(saved, items) {
  const state = initialDraft();
  items.forEach((item, i) => {
    const count = saved?.extras?.[i];
    if (item.sets && Number.isInteger(count) && count > 0 && count <= maxSets) state.extras[i] = count;
  });
  items = draftItems(items, state);
  const removed = saved?.removed;
  if (removed && isRecord(removed.record) && Number.isInteger(removed.index) && items[removed.item]?.sets &&
      removed.index >= items[removed.item].sets.filter(set => !set.extra).length && removed.index <= positions(items[removed.item])) state.removed = removed;
  if (validPosition(items, saved?.item, saved?.set)) Object.assign(state, { item: saved.item, set: saved.set });
  if (Array.isArray(saved?.order) && saved.order.length === items.length &&
      items.every((_, index) => saved.order.includes(index))) state.order = [...saved.order];
  if (typeof saved?.note === 'string') state.note = saved.note.slice(0, maxNote);
  state.previous = texts(saved?.previous);
  state.save = restoreSave(saved?.save);
  items.forEach((item, index) => {
    for (let set = 0; set < positions(item); set++) {
      const source = saved?.sets?.[keyOf(index, set)];
      if (!isRecord(source)) continue;
      const record = {};
      if (source.status === 'done' || source.status === 'skipped') record.status = source.status;
      if (item.type === 'sets' && isRecord(source.input)) {
        record.input = {};
        for (const key of ['load', 'work', 'rpe']) {
          if (typeof source.input[key] === 'string') record.input[key] = source.input[key].slice(0, maxInput);
        }
        if (source.input.bodyweight === true) record.input.bodyweight = true;
      }
      if (record.status === 'done') {
        record.actual = {};
        for (const key of ['load', 'work', 'rpe']) {
          if (Number.isFinite(source.actual?.[key])) record.actual[key] = source.actual[key];
        }
        if (source.actual?.bodyweight === true) record.actual.bodyweight = true;
        if (source.planned === true) record.planned = true;
      }
      state.sets[keyOf(index, set)] = record;
    }
  });
  return state;
}

// Podsumowanie jest wspólnym źródłem ekranu i tekstu do skopiowania.

export function pendingInput(set, record) {
  if (!record.input) return '';
  const values = fieldValues({ actual: record.actual });
  const changed = ['load', 'work', 'rpe', 'bodyweight'].some(key =>
    filled(record.input[key]) !== filled(values[key]) || (filled(record.input[key]) && record.input[key] !== values[key]));
  if (!changed) return '';
  const { actual, errors } = readInput(set, record.input);
  const names = { load: 'ciężar', work: set.work.kind === 'distance' ? 'dystans' : set.work.kind === 'time' ? 'czas' : 'powtórzenia', rpe: 'RPE' };
  const invalid = Object.keys(errors).map(key => `${names[key]}: nieczytelny wpis „${record.input[key].trim()}”`);
  const readable = Object.keys(actual).length ? [actualText(set, actual)] : [];
  return [...readable, ...invalid].join('; ') || 'usunięto wartości';
}

export function strengthSummary(state, items) {
  items = draftItems(items, state);
  return itemOrder(state, items).map(index => {
    const item = items[index];
    const rows = Array.from({ length: positions(item) }, (_, i) => {
      const record = setRecord(state, index, i);
      const status = statusOf(state, index, i);
      const set = item.type === 'sets' ? item.sets[i] : null;
      const result = { done: 'wykonano', skipped: 'pominięto', todo: 'brak potwierdzenia' }[status];
      const detail = record.status === 'done' && set ? actualText(set, record.actual) : '';
      return {
        status, changed: record.status === 'done' && Boolean(record.input), label: set ? setLabel(set) : 'Całość',
        short: set ? shortLabel(set) : 'Całość',
        result: !set && status === 'done' ? 'wykonano (opis bez rozpisanych serii)'
          : !detail ? result : detail === 'bez podanych parametrów' ? `wykonano, ${detail}` : detail,
        plan: set && !set.extra ? plannedText(set) + (set.rpe ? `, docelowe RPE ${set.rpe}` : '') : '',
        unsaved: set && status !== 'skipped' ? pendingInput(set, record) : '',
      };
    });
    return { title: item.title, rows };
  });
}

export function strengthReport(plan, items, state) {
  const date = plan.plan_date.split('-').reverse().join('.');
  const lines = [
    state.save?.done ? 'Wykonanie zapisane w APH. Odczytaj istniejące serie i uzupełnij tylko kontekst raportu. Nie dodawaj ponownie serii.'
      : boundSave(state.save) ? 'Szkic wykonania z APH. Zapis w aplikacji jest rozpoczęty i niepotwierdzony. Sprawdź Dziennik, zanim zapiszesz te serie inną drogą.'
        : 'Szkic wykonania z APH. Zapis lokalny, nie jest raportem w bazie.',
    `Jednostka: ${plan.title || 'Trening siłowy'}`,
    `Data w planie: ${date}`,
    'Po myślniku: wykonanie podane przeze mnie. W nawiasie: plan trenera.',
  ];
  if (state.order) lines.push('Kolejność ćwiczeń zmieniona względem planu.');
  for (const { title, rows } of strengthSummary(state, items)) {
    lines.push('', title);
    for (const row of rows) {
      lines.push(`${row.short} — ${row.changed ? 'przed niezatwierdzoną zmianą: ' : ''}${row.result}${row.plan ? ` (plan: ${row.plan})` : ''}`);
      if (row.unsaved) lines.push(`   Wpisane, niezatwierdzone: ${row.unsaved}`);
    }
  }
  if (state.note.trim()) lines.push('', 'Notatka:', state.note.trim());
  return lines.join('\n');
}

const hasResults = state => Boolean(state.removed || Object.values(state.extras ?? {}).some(Boolean) || state.note.trim() ||
  Object.values(state.sets).some(record => record.status || Object.values(record.input ?? {}).some(filled)));

export const savedReports = record => ({ previous: texts([...texts(record?.previous), record?.report]) });

export const createStrengthDrafts = getStorage => createUnitStore({
  storageKey: 'aph-strength-draft-v1',
  initial: initialDraft,
  restore: restoreDraft,
  update: updateStrength,
  started: record => Boolean(record?.removed || Object.values(record?.extras ?? {}).some(Boolean) || record?.item || record?.set || record?.order || record?.report || record?.previous?.length || record?.save),
  // Gotowy tekst pozwala odzyskać wykonanie także po zmianie instrukcji.
  derive: (plan, items, state) => ({ report: hasResults(state) ? strengthReport(plan, items, state) : null }),
  // Po zmianie planu nieznany wynik poprzedniej próby nadal ma ten sam numer, cel i serie.
  revise: record => ({ ...savedReports(record), save: record?.save && !record.save.done
    ? { ...record.save, ...(record.save.pending === 'sets' && { earlier: true }) } : null }),
}, getStorage);

export function strengthCheck(entry, parsed) {
  if (entry.status !== 'pending' || !strengthKinds.has(entry.plan.kind)) return null;
  const items = strengthItems(entry, parsed);
  const exercises = items.filter(item => item.sets);
  const warnings = items.filter(item => item.type === 'block' && (item.exercise || item.title === 'Część główna'))
    .map(item => ({ title: item.title, preview: item.text.slice(0, 100),
      reason: item.reason ?? 'Opis bez struktury ćwiczenia.' }));
  if (!items.length && parsed.original.trim()) warnings.push({
    title: 'Instrukcja', preview: parsed.original.slice(0, 100), reason: 'Brak rozpisanych ćwiczeń.',
  });
  return { exercises: exercises.length, working: exercises.flatMap(item => item.sets).filter(set => set.type !== 'warmup').length, warnings };
}
