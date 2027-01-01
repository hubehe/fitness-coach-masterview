// Zestawienie ćwiczeń z planu trenera z zapisanymi seriami. Pokazuje obie strony i niczego nie ocenia.
import { canonical, esc, num } from './v3-model.js';
import { formatCount, formatSegmentDuration } from './v3-format.js';
import { reportedBlocks } from './v3-history.js';
import { decimal, parseExercise, plannedText, setLabel, unnamedExercise } from './v3-strength.js';

const plain = name => name.toLowerCase().replace(/[-_\s]+/g, ' ').trim();
const has = (set, key) => num(set[key]) !== null;

// Dlaczego serii nie wolno zestawić numer do numeru. Pusty tekst oznacza jednoznaczne dopasowanie.
function mismatch(plans, records, moved) {
  const [plan] = plans, [record] = records;
  if (plans.length > 1 || records.length > 1) return 'To ćwiczenie występuje kilka razy.';
  if (plan.type !== 'sets') return 'Plan tego ćwiczenia jest opisem bez rozpisanych serii.';
  if (plain(plan.title) !== plain(record.name)) return `W zapisie ćwiczenie ma inną nazwę: ${record.name}.`;
  if (moved) return 'Kolejność ćwiczeń w zapisie jest inna niż w planie.';
  const { sets } = record, numbers = sets.map(set => num(set.set_number));
  if (plan.sets.some(set => set.type === 'warmup') || sets.some(set => /rozgrzewk/i.test(set.reported_notes ?? ''))) {
    return 'Są tu serie rozgrzewkowe, a numer w zapisie nie mówi, która to seria robocza.';
  }
  if (new Set(numbers).size < numbers.length || numbers.some(value => !Number.isInteger(value) || value < 1 || value > plan.sets.length)) {
    return 'Numery zapisanych serii nie odpowiadają seriom z planu.';
  }
  for (const set of sets) {
    const { load, work } = plan.sets[num(set.set_number) - 1];
    if (work.kind === 'distance' || has(set, 'distance_m')) {
      if (work.kind !== 'distance' || has(set, 'duration_seconds') || has(set, 'repetitions')) return 'Plan i zapis używają innych miar pracy.';
    }
    const own = work.kind === 'time' ? 'duration_seconds' : 'repetitions', other = work.kind === 'time' ? 'repetitions' : 'duration_seconds';
    if (!has(set, own) && has(set, other)) return 'Plan i zapis używają innej miary: powtórzeń i czasu.';
    if (work.side) return 'Plan liczy pracę na stronę, a zapis nie mówi, jak ją policzono.';
    const kilograms = load?.kind === 'external' && !load.prefix && !load.suffix && /^kg$/i.test(load.unit);
    if (load && !kilograms && has(set, 'load_kg')) return 'Plan i zapis mogą inaczej liczyć ciężar, np. jeden hantel albo suma.';
  }
  return '';
}

// Ćwiczenia łączy tylko nazwa, według tej samej reguły co w historii ćwiczeń.
export function comparePlan(parsed, sets) {
  const planned = parsed.format === 'v1' ? parsed.sections.filter(section => section.kind === 'exercise').map(section => parseExercise(section.text)) : [];
  if (!planned.length) return null;
  const items = new Map();
  const add = (key, side, value) => {
    if (!items.has(key)) items.set(key, { plans: [], records: [] });
    items.get(key)[side].push(value);
  };
  planned.forEach((plan, i) => add(plan.title === unnamedExercise ? `?${i}` : `=${canonical(plan.title)}`, 'plans', plan));
  const blocks = reportedBlocks(sets).map(({ sets: own, ...block }) => ({ ...block, sets: own.slice().sort((a, b) => a.set_number - b.set_number) }));
  for (const block of blocks) add(`=${canonical(block.name)}`, 'records', block);

  const all = [...items.values()], common = all.filter(item => item.plans.length && item.records.length);
  const recordedOrder = common.slice().sort((a, b) => blocks.indexOf(a.records[0]) - blocks.indexOf(b.records[0]));
  return all.map(item => {
    const { plans, records } = item;
    const reason = plans.length && records.length ? mismatch(plans, records, common.indexOf(item) !== recordedOrder.indexOf(item)) : '';
    return { title: plans[0]?.title ?? (records[0].name || 'Bez nazwy'), plans, records, reason, aligned: Boolean(plans.length && records.length && !reason) };
  });
}

// Czego nie ma w zapisie. To brak danych, a nie stwierdzenie, że czegoś nie wykonano.
export function missingRecords(items) {
  const planned = items.filter(item => item.plans.length);
  const missing = planned.flatMap(({ title, plans, records }) => {
    if (!records.length) return [title];
    // Sama liczba serii nie wymaga ich dopasowania. Rozgrzewkowych mogło nie być w zapisie.
    const countable = plans.length === 1 && records.length === 1 && plans[0].sets?.every(set => set.type !== 'warmup');
    const gap = countable ? plans[0].sets.length - records[0].sets.length : 0;
    return gap > 0 ? [`${title} (${formatCount(gap, 'set')} z ${plans[0].sets.length})`] : [];
  });
  const sets = items.flatMap(item => item.records.flatMap(record => record.sets)), rpe = sets.filter(set => !has(set, 'rpe')).length;
  return [
    missing.length ? `Brak w zapisie: ${missing.join(', ')}. To nie musi oznaczać pominięcia.` : '',
    rpe ? `Brak RPE w zapisie: ${formatCount(rpe, 'set')} z ${sets.length}.` : '',
  ].filter(Boolean);
}

// Liczba po znaku mnożenia zostaje w tym samym wierszu.
const joined = text => esc(text.replaceAll(' × ', '\u00a0×\u00a0'));
const plannedCell = set => `${joined(plannedText(set))}${set.rpe ? `<small>Docelowe RPE ${esc(set.rpe)}</small>` : ''}`;

function recordedCell(set, plan = null) {
  const load = has(set, 'load_kg') ? `${decimal(num(set.load_kg))} kg` : '';
  const work = [has(set, 'repetitions') && `${decimal(num(set.repetitions))}${load ? '' : ' powt.'}`,
    has(set, 'duration_seconds') && formatSegmentDuration(set.duration_seconds), has(set, 'distance_m') && `${decimal(num(set.distance_m))} m`].filter(Boolean).join(', ');
  const missing = [!load && plan?.load?.unit && 'ciężaru', !work && 'powtórzeń i czasu'].filter(Boolean);
  return `${joined([load, work].filter(Boolean).join(' × ') || '—')}<small>${has(set, 'rpe') ? `RPE ${esc(decimal(num(set.rpe)))}` : 'Brak RPE'}${
    missing.length ? `, brak ${missing.join(' oraz ')}` : ''}</small>${set.reported_notes ? `<small>${esc(set.reported_notes)}</small>` : ''}`;
}

function pairedSets({ plans: [plan], records: [record] }) {
  const saved = new Map(record.sets.map(set => [num(set.set_number), set]));
  return `<table class="table plan-table"><thead><tr><th scope="col">Seria</th><th scope="col">Plan</th><th scope="col">Zapisano</th></tr></thead><tbody>${plan.sets.map((set, i) =>
    `<tr><th scope="row">${i + 1}${set.type === 'working' ? '<small>robocza</small>' : ''}</th><td>${plannedCell(set)}</td><td>${
      saved.has(i + 1) ? recordedCell(saved.get(i + 1), set) : '<span class="muted">Brak zapisu</span>'}</td></tr>`).join('')}</tbody></table>`;
}

const setList = lines => `<ul class="plan-side">${lines.map(([label, cell]) => `<li><span class="small">${esc(label)}</span>${cell}</li>`).join('')}</ul>`;

function separateSets({ title, plans, records, reason }) {
  const planned = plans.map(plan => plan.type === 'sets' ? setList(plan.sets.map(set => [setLabel(set), plannedCell(set)]))
    : `<p class="plan-text">${esc(plan.text || 'Bez opisu serii.')}</p>`).join('');
  const saved = records.map(({ name, sets }) => (name !== title ? `<p class="small">${esc(name || 'Bez nazwy')}</p>` : '') +
    setList(sets.map(set => [`Seria ${set.set_number}`, recordedCell(set)]))).join('');
  return `${reason ? `<p class="small">${esc(reason)} Obie listy są osobne.</p>` : ''}<div class="plan-pair"><div><h4>Plan</h4>${planned || '<p class="muted">Nie ma w planie</p>'}</div>
    <div><h4>Zapisano</h4>${saved || '<p class="muted">Brak zapisu</p>'}</div></div>`;
}

export const planSetsView = items => `<div class="plan-sets">${items.map(item =>
  `<article><h3>${esc(item.title)}</h3>${item.aligned ? pairedSets(item) : separateSets(item)}</article>`).join('')}</div>`;
