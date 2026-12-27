import { esc, num } from './v3-model.js';
import { formatCount } from './v3-format.js';
import { reportedBlocks } from './v3-history.js';
import { startTime } from './v3-running.js';
import { setText } from './v3-sets.js';

const decimal = value => value.toLocaleString('pl-PL', { useGrouping: false, maximumFractionDigits: 3 });
const fullDate = date => date.split('-').reverse().join('.');

// Kilka aktywności Garmin może wskazywać ten sam raport. To nadal jedno wykonanie.
export function performances(groups) {
  const reports = new Set(), labels = new Map();
  return groups.filter(({ row }) => {
    const id = String(row.s?.id ?? row.key);
    return !reports.has(id) && reports.add(id);
  }).map(({ row, sets }) => {
    // To, co rozróżnia wykonania, stoi na początku, bo telefon ucina długie pozycje listy.
    const when = [fullDate(row.date), startTime(row)].filter(Boolean).join(' · ');
    const seen = (labels.get(when) ?? 0) + 1;
    labels.set(when, seen);
    return { key: row.key, row, sets, label: [when, seen > 1 && `zapis ${seen}`, formatCount(sets.length, 'set'), row.name].filter(Boolean).join(' · ') };
  });
}

// Zawsze dwa różne wykonania. Bez ważnego wyboru są to dwa ostatnie, starsze jako pierwsze.
export function comparedPair(list, choice) {
  if (list.length < 2) return null;
  const find = key => list.find(item => item.key === key);
  const second = find(choice?.second) ?? list.find(item => item.key !== choice?.first);
  const kept = find(choice?.first);
  const first = kept && kept !== second ? kept : list[list.indexOf(second) + 1] ?? list.find(item => item !== second);
  return { first, second };
}

// Zapis serii bez uzupełniania i bez przeliczania. Zero jest wynikiem, a brak jest nazwany.
export function setLine(set, { weighted = false } = {}) {
  const load = setText(set, 'load_kg'), time = setText(set, 'duration_seconds');
  const reps = setText(set, 'repetitions'), distance = num(set.distance_m), rir = num(set.rir);
  const work = [reps && `${reps} powt.`, time, distance === null ? null : `${decimal(distance)} m`].filter(Boolean).join(' · ');
  const missing = [
    !load && !work ? 'bez podanego wyniku' : !work ? 'powtórzeń ani czasu nie podano' : '',
    !load && work && weighted ? 'ciężaru nie podano' : '',
  ].filter(Boolean);
  return {
    result: [load, work].filter(Boolean).join(' × '),
    effort: `RPE ${setText(set, 'rpe') ?? 'nie podano'}${rir === null ? '' : ` · RIR ${decimal(rir)}`}`,
    missing: missing.join(', '),
  };
}

function column({ row, sets, label }, weighted, link) {
  const blocks = reportedBlocks(sets).map(({ name, sets: own }) => {
    const notes = own.filter(set => set.reported_notes);
    return `<p class="compare-name">${esc(name || 'Bez nazwy')}</p><ol class="compare-sets">${own.map(set => {
      const { result, effort, missing } = setLine(set, { weighted });
      return `<li><span class="small">Seria ${esc(set.set_number ?? '—')}</span>${result ? `<strong>${esc(result)}</strong>` : ''}${missing ? `<span class="small">${esc(missing)}</span>` : ''}<span class="small">${esc(effort)}</span></li>`;
    }).join('')}</ol>${notes.length ? `<div class="note">${notes.map(set => `<p><strong>Seria ${esc(set.set_number ?? '—')}:</strong> ${esc(set.reported_notes)}</p>`).join('')}</div>` : ''}`;
  }).join('');
  return `<div class="compare-column" role="group" aria-label="${esc(label)}"><h3>${esc(fullDate(row.date))}</h3><p class="small">${esc([startTime(row), row.name].filter(Boolean).join(' · '))}</p>${blocks}<p class="small">${link(row)}</p></div>`;
}

export function comparisonView(groups, choice, { open = false, link = () => '' } = {}) {
  const list = performances(groups), pair = comparedPair(list, choice);
  if (!pair) return '<p class="small compare-none">Do porównania potrzeba dwóch wykonań w wybranym okresie.</p>';
  const button = `<button data-action="exercise-compare" aria-expanded="${open}" aria-controls="exercise-compare">${open ? 'Zamknij porównanie' : 'Porównaj wykonania'}</button>`;
  if (!open) return `<div class="actions compare-open">${button}</div>`;
  const select = (id, text, own, other) => `<div><label for="${id}">${text}</label><select id="${id}">${list.map(item =>
    `<option value="${esc(item.key)}"${item === own ? ' selected' : ''}${item === other ? ' disabled' : ''}>${esc(item.label)}</option>`).join('')}</select></div>`;
  const both = [...pair.first.sets, ...pair.second.sets];
  const names = new Set(both.map(set => String(set.exercise_name ?? '').trim().toLocaleLowerCase('pl')));
  const weighted = both.some(set => num(set.load_kg) !== null);
  return `<div class="actions compare-open">${button}</div><div id="exercise-compare" class="exercise-compare">
   <div class="compare-choice">${select('compareFirst', 'Pierwsze wykonanie', pair.first, pair.second)}${select('compareSecond', 'Drugie wykonanie', pair.second, pair.first)}</div>
   ${names.size > 1 ? '<p class="small warn">Nazwy ćwiczenia w raportach się różnią. Mogą oznaczać inne warianty.</p>' : ''}
   <div class="compare-columns">${column(pair.first, weighted, link)}${column(pair.second, weighted, link)}</div>
   <p class="chart-caption">Wszystkie zapisane serie tego ćwiczenia z ukończonych treningów. Zestawienie nie ocenia, które wykonanie było lepsze.</p></div>`;
}
