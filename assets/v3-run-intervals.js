import { esc, fmt, pace } from './v3-model.js';
import { formatDuration } from './v3-format.js';
import { valueAxis } from './v3-chart.js';
import { lengthText } from './v3-run-structure.js';
import { fullHr, hrLimit } from './v3-main-part.js';

// Interwały: fazy szybkie i wolne osobno. Tętno w przerwie pokazujemy tak, jak zostało zmierzone, także gdy rośnie.
const known = values => values.filter(value => value !== null && value !== undefined);
const mean = values => values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
const signed = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmt(Math.abs(value))}`;
// Średnia z części czasu ma podpis, a zmiana tętna w takiej przerwie nie powstaje.
const average = hr => hr?.value == null ? '—' : [bpm(hr.value), hrLimit(hr)].filter(Boolean).join(', ');
const bpm = value => value === null || value === undefined ? '—' : `${fmt(value)} bpm`;
const speed = values => values.pace.value === null ? '—' : `${fmt(3600 / values.pace.value, 1)} km/h`;
const meters = ({ value }) => value === null ? '—' : value < 1000 ? `${fmt(value)} m` : `${fmt(value / 1000, 2)} km`;
const clock = seconds => seconds === null ? '—' : seconds < 60 ? `${fmt(seconds)} s` : formatDuration(seconds);

// Powtórzenie i przerwa, która następuje bezpośrednio po nim. Ostatnie może jej nie mieć.
export function repetitions({ segments = [] }) {
  return segments.flatMap((work, i) => {
    if (work.role !== 'work') return [];
    const rest = segments[i + 1]?.role === 'rest' ? segments[i + 1] : null, own = rest?.measured, next = segments[i + 2]?.role === 'work';
    const from = own?.hrStart ?? null, to = own?.hrEnd ?? null;
    return [{ work, rest, hrFrom: from, hrTo: to, change: from === null || to === null || !fullHr(rest.values.hr) ? null : to - from, beforeNext: next ? to : null }];
  });
}

export function phaseSummary(part) {
  const reps = repetitions(part), rests = reps.filter(x => x.rest), changes = known(rests.map(x => x.change));
  return {
    works: reps.length, rests: rests.length,
    workLength: mean(known(reps.map(x => x.work.values.seconds.value))), restLength: mean(known(rests.map(x => x.rest.values.seconds.value))),
    hrFrom: mean(known(rests.map(x => x.hrFrom))), hrTo: mean(known(rests.map(x => x.hrTo))),
    changes: changes.length ? [Math.min(...changes), Math.max(...changes), changes.length] : null,
  };
}

export function phasesTable(part) {
  const { values, rest } = part, own = phaseSummary(part), [low, high, count] = own.changes ?? [];
  const rows = [
    ['Liczba', fmt(own.works), fmt(own.rests)],
    ['Łączny czas', formatDuration(values.seconds.value), rest ? formatDuration(rest.seconds.value) : '—'],
    ['Średnia długość', own.workLength === null ? '—' : lengthText(own.workLength), own.restLength === null ? '—' : lengthText(own.restLength)],
    ['Dystans', meters(values.distance), rest ? meters(rest.distance) : '—'],
    ['Prędkość', speed(values), rest ? speed(rest) : '—'],
    ['Średnie HR', average(values.hr), average(rest?.hr)],
    ['Maks. HR', bpm(values.maxHr.value), bpm(rest?.maxHr.value)],
    ['HR na początku przerwy, średnio', '', bpm(own.hrFrom)],
    ['HR na końcu przerwy, średnio', '', bpm(own.hrTo)],
    ['Zmiana HR w przerwie', '', own.changes ? `${low === high ? signed(low) : `od ${signed(low)} do ${signed(high)}`} bpm` : '—'],
  ];
  return `<table class="table phases-table"><thead><tr><td></td><th scope="col">Fazy szybkie</th><th scope="col">Fazy wolne</th></tr></thead><tbody>${
    rows.map(([name, work, pause]) => `<tr><th scope="row">${name}</th><td>${esc(work)}</td><td>${esc(pause)}</td></tr>`).join('')}</tbody></table>${
    own.rests ? `<p class="small">Zmianę HR zmierzono w ${fmt(count ?? 0)} z ${fmt(own.rests)} przerw. Tętno reaguje z opóźnieniem, więc może rosnąć jeszcze w przerwie. To nie jest test spadku tętna.</p>`
      : '<p class="small">Raport nie opisuje przerw, więc nie ma ich wyników.</p>'}`;
}

const readout = values => `<div class="readout rep-readout">${values.map(([name, value]) => `<div><small>${name}</small><strong>${esc(value)}</strong></div>`).join('')}</div>`;

// Jedno powtórzenie i przerwa po nim. chosen to numer od 0, a bez wyboru pierwsze.
export function repetitionView(part, chosen = 0) {
  const reps = repetitions(part), index = Math.max(0, Math.min(reps.length - 1, chosen)), { work, rest, hrFrom, hrTo, change, beforeNext } = reps[index];
  const { values } = work;
  return `<div class="lapbuttons rep-buttons" role="group" aria-label="Wybór powtórzenia">${reps.map((_, i) =>
    `<button data-action="run-rep" data-value="${i}" aria-pressed="${i === index}" aria-label="Powtórzenie ${i + 1}">${i + 1}</button>`).join('')}</div>
   <h4>Powtórzenie ${index + 1}</h4>${readout([['Czas', clock(values.seconds.value)], ['Dystans', meters(values.distance)], ['Prędkość', speed(values)], ['Tempo', pace(values.pace.value)], ['Średnie HR', average(values.hr)], ['Maks. HR', bpm(values.maxHr.value)]])}
   ${rest ? `<h4>Przerwa po powtórzeniu ${index + 1}</h4>${readout([['Czas', clock(rest.values.seconds.value)], ['HR na początku', bpm(hrFrom)], ['HR na końcu', bpm(hrTo)], ['Zmiana HR', change === null ? '—' : `${signed(change)} bpm`],
    ['Maks. HR', bpm(rest.values.maxHr.value)], ['HR przed następnym', bpm(beforeNext)]])}` : '<p class="small">Po tym powtórzeniu nie ma zapisanej przerwy.</p>'}`;
}

export function repetitionsTable(part) {
  const rows = repetitions(part).map(({ work: { values }, rest, hrFrom, hrTo, change }, i) => `<tr><th scope="row">${i + 1}</th><td>${esc(clock(values.seconds.value))}</td><td>${esc(speed(values).replace(' km/h', ''))}</td><td>${fmt(values.hr.value)}${hrLimit(values.hr) && ` <small class="warn">${hrLimit(values.hr)}</small>`}</td><td>${
    rest ? esc(clock(rest.values.seconds.value)) : '—'}</td><td>${rest ? `${hrFrom ?? '—'} → ${hrTo ?? '—'}${change === null ? '' : ` <small>(${signed(change)})</small>`}` : '—'}</td></tr>`).join('');
  return `<details class="original" data-view-key="run-reps"><summary>Tabela wszystkich powtórzeń</summary><table class="table reps-table"><thead><tr>${
    [['Nr'], ['Praca'], ['Prędkość', 'km/h'], ['Śr. HR', 'bpm'], ['Przerwa'], ['HR w przerwie', 'bpm']].map(([name, unit]) => `<th scope="col">${name}${unit ? `<small>${unit}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></details>`;
}

// Rzeczywiste próbki tętna od początku pierwszej do końca ostatniej fazy. Luka dłuższa niż 10 s albo brak pomiaru przerywa linię.
export function hrLines(records, from, to) {
  const lines = [];
  let previous = null;
  for (const { t, h } of records) {
    if (t < from || t >= to) continue;
    if (h !== null) { if (previous === null || t - previous > 10000) lines.push([]); lines.at(-1).push([t, h]); previous = t; }
    else previous = null;
  }
  return lines;
}

export function hrCurve(part, fit, chosen = 0) {
  const phases = (part.segments ?? []).filter(x => x.measured), from = phases[0]?.measured.start, to = phases.at(-1)?.measured.end;
  if (!phases.length || !fit?.records?.length) return '';
  const lines = hrLines(fit.records, from, to), beats = lines.flat().map(([, h]) => h);
  if (!beats.length) return '<h3>Tętno w części głównej</h3><p class="small">Zapis FIT nie ma pomiarów tętna w tej części.</p>';
  const y = valueAxis(beats, { unit: 'bpm' }), left = t => ((t - from) / (to - from) * 100).toFixed(2), top = h => ((y.max - h) / (y.max - y.min) * 100).toFixed(2);
  let number = -1;
  const areas = phases.map(({ role, measured, values }) => {
    if (role === 'work') number++;
    return role === 'work' ? `<rect class="${number === chosen ? 'chosen' : ''}" x="${left(measured.start)}" width="${(left(measured.end) - left(measured.start)).toFixed(2)}" y="0" height="100"><title>Powtórzenie ${number + 1}: średnie HR ${bpm(values.hr.value)}</title></rect>` : '';
  }).join('');
  const ticks = [0, .5, 1].map(share => `<span class="${share === 0 ? 'first' : share === 1 ? 'last' : ''}" style="left:${share * 100}%">${formatDuration((to - from) / 1000 * share)}</span>`).join('');
  return `<h3>Tętno w części głównej</h3><div class="time-chart phase-chart" role="img" aria-label="${esc(`Tętno od ${fmt(Math.min(...beats))} do ${fmt(Math.max(...beats))} bpm w ${number + 1} powtórzeniach i przerwach. Wartości są w tabeli powtórzeń.`)}"><div class="chart-unit">bpm</div>
    <div class="chart-values" aria-hidden="true">${y.ticks.map(value => `<span style="top:${top(value)}%">${fmt(value)}</span>`).join('')}</div>
    <div class="phase-area"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${areas}${y.ticks.map(value => `<line class="axis" x1="0" x2="100" y1="${top(value)}" y2="${top(value)}"/>`).join('')}${
    lines.map(line => `<polyline points="${line.map(([t, h]) => `${left(t)},${top(h)}`).join(' ')}"/>`).join('')}</svg></div>
    <div class="chart-dates" aria-hidden="true">${ticks}</div></div>
   <p class="legend phase-legend"><span class="phase-work">Faza szybka</span><span class="phase-chosen">Wybrane powtórzenie</span></p>`;
}
