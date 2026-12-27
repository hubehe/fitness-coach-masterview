import { esc, fmt, num, pace, time } from './v3-model.js';
import { formatSegmentDuration } from './v3-format.js';
import { valueAxis } from './v3-chart.js';
import { lapName } from './v3-running.js';
import { runningSamples, sampleStats, selectSamples } from './v3-samples.js';

const sameLap = (a, b) => a.start === b.start && a.end === b.end;
const lapKey = (lap, index) => ({ start: lap.start, end: lap.end, index });

// Wybór wskazuje okrążenia ich czasem, więc po odświeżeniu nie przeskakuje na inne o tym samym numerze.
export function chosenLaps(laps, chosen = []) {
  const indexes = laps.flatMap((lap, i) => chosen.some(key => sameLap(key, lap)) ? [i] : []);
  return { indexes, lost: chosen.filter(key => !laps.some(lap => sameLap(key, lap))).map(key => lapName(key.index)) };
}

const keysOf = (laps, indexes) => indexes.map(i => lapKey(laps[i], i));

export function toggleLap(laps, chosen, index) {
  if (!laps[index]) return chosen;
  const { indexes } = chosenLaps(laps, chosen);
  return keysOf(laps, indexes.includes(index) ? indexes.filter(i => i !== index) : [...indexes, index].sort((a, b) => a - b));
}

export const allLaps = laps => keysOf(laps, laps.map((_, i) => i));

// Skrót do ręcznego wyboru przy wielu okrążeniach. Początek wskazuje użytkownik, a aplikacja niczego nie rozpoznaje.
export function everySecondLap(laps, chosen) {
  const [first] = chosenLaps(laps, chosen).indexes;
  return first === undefined ? [] : keysOf(laps, laps.flatMap((_, i) => i >= first && (i - first) % 2 === 0 ? [i] : []));
}

// Wykluczone okrążenie nie ma wyników próbek, tak samo jak w analizie jednego okrążenia.
export function lapResult({ laps, records }, index, group) {
  const lap = laps[index];
  const result = { index, lap, invalid: Boolean(lap.invalid), qualified: null, total: null, hr: null, pace: null, cadence: null };
  if (result.invalid) return result;
  const samples = selectSamples(records, lap), running = runningSamples(samples, group);
  return { ...result, qualified: running.length, total: samples.length, ...sampleStats(running) };
}

const bpm = value => `${fmt(value, 1)} bpm`;
export const lapMetrics = {
  pace: { label: 'Tempo · próbki biegu', of: x => x.pace, text: pace, unit: 'pace', caption: 'min/km', note: 'Wyżej znaczy szybciej.' },
  hr: { label: 'Średnie HR · próbki biegu', of: x => x.hr, text: bpm, unit: 'bpm', caption: 'bpm' },
  cadence: { label: 'Kadencja · próbki biegu', of: x => x.cadence, text: value => `${fmt(value)} kroków/min`, unit: 'kroków/min', caption: 'kroków/min' },
  // Czas wykluczonego okrążenia zostaje w tabeli z ostrzeżeniem, ale nie jest prawidłowym wynikiem do zestawienia.
  time: { label: 'Czas · całe okrążenie', of: x => x.invalid ? null : num(x.lap.seconds), text: formatSegmentDuration, unit: 'pace', caption: 'min:s' },
};

const gapReason = (x, metric) => x.invalid ? 'podejrzany zapis'
  : metric !== 'time' && !x.total ? 'brak próbek'
    : metric !== 'time' && !x.qualified ? 'brak zakwalifikowanych próbek' : 'brak pomiaru';

// Punkty bez linii: okrążenia mogą nie sąsiadować, a brak wartości zostaje pustym miejscem.
export function lapChart(results, metric) {
  const { label, of, text, unit, caption, note = '' } = lapMetrics[metric];
  const measured = results.filter(x => of(x) !== null), missing = results.filter(x => of(x) === null);
  const gaps = missing.length ? `<p class="small">Bez wartości: ${missing.map(x => `${lapName(x.index).toLowerCase()} (${gapReason(x, metric)})`).join(', ')}.</p>` : '';
  if (!measured.length) return `<p class="empty">Brak wartości do pokazania.</p>${gaps}`;
  const values = measured.map(of), y = valueAxis(values, { unit });
  const top = value => Math.round((unit === 'pace' && metric === 'pace' ? value - y.min : y.max - value) / (y.max - y.min) * 1e5) / 1e3;
  const share = 100 / results.length, every = Math.ceil(results.length / 12), short = value => unit === 'pace' ? time(value) : fmt(value);
  const low = text(Math.min(...values)), high = text(Math.max(...values));
  const columns = results.map((x, i) => {
    const value = of(x), name = lapName(x.index);
    return `<span class="lap-point" style="left:${share * i}%;width:${share}%" title="${esc(`${name}: ${value === null ? gapReason(x, metric) : text(value)}`)}">${
      value === null ? '' : `<i style="top:${top(value)}%"></i>${results.length <= 8 ? `<b style="top:${top(value)}%">${esc(short(value))}</b>` : ''}`}${
      i % every ? '' : `<small>${x.index + 1}</small>`}</span>`;
  }).join('');
  return `<div class="lap-chart${results.length > 20 ? ' many' : ''}" role="img" aria-label="${esc(`${label} w wybranych okrążeniach. Dokładne wartości są w tabeli.`)}"><div class="chart-unit">${caption}</div>
    <div class="chart-values">${y.ticks.map(value => `<span style="top:${top(value)}%">${unit === 'pace' ? time(value) : value.toLocaleString('pl-PL', { useGrouping: false })}</span>`).join('')}</div>
    <div class="lap-plot">${y.ticks.map(value => `<hr style="top:${top(value)}%">`).join('')}${columns}</div><div class="lap-axis">Numer okrążenia</div></div>
   <p class="small">${low === high ? `Wynik: ${esc(low)}.` : `Od ${esc(low)} do ${esc(high)}.`} ${note} Oś nie zaczyna się od zera.</p>${gaps}`;
}

const distance = value => num(value) === null ? '—' : `${fmt(value / 1000, 2)} km`;
const cells = values => values.map(value => `<td>${esc(value)}</td>`).join('');
const headings = names => names.map(([name, unit]) => `<th scope="col">${name}${unit ? `<small>${unit}</small>` : ''}</th>`).join('');

// Dwie tabele, bo całe okrążenie i zakwalifikowane próbki to różne zakresy danych.
function lapTables(results, label) {
  const about = x => label(x.lap, x.index).slice(1).map(text => `<small>${esc(text)}</small>`).join('');
  const table = (title, names, row) => `<div><h4>${title}</h4><table class="table"><thead><tr>${headings([['Okrążenie'], ...names])}</tr></thead><tbody>${
    results.map(x => `<tr${x.invalid ? ' class="excluded"' : ''}>${row(x)}</tr>`).join('')}</tbody></table></div>`;
  return `<div class="lap-tables">${
    table('Całe okrążenie', [['Czas'], ['Dystans'], ['Średnie HR', 'bpm']], x => `<th scope="row"><button data-action="lap" data-target="table" data-value="${x.index}" aria-label="Pokaż szczegóły: ${esc(lapName(x.index))}">${esc(lapName(x.index))}</button>${about(x)}</th>${
      cells([formatSegmentDuration(x.lap.seconds), distance(x.lap.distance), fmt(x.lap.hr)])}`)}${
    table('Próbki biegu', [['Tempo', 'min/km'], ['Średnie HR', 'bpm'], ['Kadencja', 'kroków/<wbr>min'], ['Próbki', 'biegu / wszystkie']], x => `<th scope="row"><span>${esc(lapName(x.index))}</span>${about(x)}</th>${
      x.invalid ? '<td colspan="4">⚠ Wykluczone</td>' : cells([time(x.pace), fmt(x.hr, 1), fmt(x.cadence), `${fmt(x.qualified)} z ${fmt(x.total)}`])}`)}</div>`;
}

// label(lap, index) daje nazwę i istniejące oznaczenie okrążenia, wspólne z tabelą wszystkich okrążeń.
export function lapCompareView(fit, { group, chosen, metric = 'pace', label, part = '' }) {
  const { laps } = fit, { indexes, lost } = chosenLaps(laps, chosen), second = indexes.length ? everySecondLap(laps, chosen) : [];
  const results = indexes.map(i => lapResult(fit, i, group));
  const chips = laps.map((lap, i) => `<button data-action="lap-pick" data-value="${i}" aria-pressed="${indexes.includes(i)}" aria-label="${esc(lapName(i))}, ${formatSegmentDuration(lap.seconds)}${lap.invalid ? ', podejrzany zapis' : ''}"><strong>${i + 1}${lap.invalid ? ' ⚠' : ''}</strong><small>${time(lap.seconds)}</small></button>`).join('');
  return `${part ? `<p class="small">Porównanie dotyczy tylko tej części: ${esc(part)}.</p>` : ''}
   ${lost.length ? `<p class="small warn" role="status">W nowych danych nie ma już wybranych wcześniej okrążeń: ${lost.map(esc).join(', ')}.</p>` : ''}
   <p class="small">Zaznacz okrążenia do porównania. Pod numerem jest czas okrążenia.</p>
   <div class="lap-picks" role="group" aria-label="Okrążenia do porównania">${chips}</div>
   <div class="lap-pick-tools"><span role="status">Wybrano ${indexes.length} z ${laps.length}</span>${
    indexes.length < laps.length ? '<button class="plain" data-action="lap-all">Wszystkie</button>' : ''}${
    second.length > 1 ? `<button class="plain" data-action="lap-second">Co drugie od nr ${indexes[0] + 1}</button>` : ''}${
    indexes.length ? '<button class="plain" data-action="lap-none">Wyczyść</button>' : ''}</div>
   ${results.length < 2 ? '<p class="empty">Wybierz co najmniej dwa okrążenia.</p>' : `<div class="filters"><label for="lapMetric">Parametr na wykresie</label><select id="lapMetric">${
    Object.entries(lapMetrics).map(([key, { label: name }]) => `<option value="${key}"${key === metric ? ' selected' : ''}>${name}</option>`).join('')}</select></div>
   ${lapChart(results, metric)}${lapTables(results, label)}
   <p class="small">Próbki biegu są kwalifikowane tak samo jak w analizie jednego całego okrążenia.${group === 'speed' ? ' Przy sprintach te wyniki nie zastępują czasu 40 m.' : ''}</p>`}`;
}
