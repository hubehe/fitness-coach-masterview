import { esc, fmt, missingParts, num } from './v3-model.js';
import { partNames } from './v3-detail.js';
import { activityStatusLabel, formatDuration } from './v3-format.js';
import { describeMatch, knownRoles, matchFields } from './v3-matches.js';
import { startTime } from './v3-running.js';

export const matchPairDefaults = { open: false, picks: [null, null] };

const matchRoleOf = meeting => describeMatch(meeting).role;

// Bez wyboru drugi (B) jest najnowszy, a pierwszy to poprzedni mecz w tej samej roli, o ile jest.
// Wybrany mecz, którego nie ma na liście, zostaje brakiem. Nic nie zajmuje jego miejsca.
export function matchPair(list, picks = [null, null]) {
  const wanted = picks.map(pick => pick ? list.find(meeting => meeting.key === pick.key) ?? null : undefined);
  const second = wanted[1] === undefined ? list.find(meeting => meeting !== wanted[0]) ?? null : wanted[1];
  if (wanted[0] !== undefined) return [wanted[0], second];
  const others = list.filter(meeting => meeting !== second), earlier = second ? list.slice(list.indexOf(second) + 1) : others;
  return [(second && earlier.find(meeting => matchRoleOf(meeting) === matchRoleOf(second))) ?? earlier[0] ?? others[0] ?? null, second];
}

// Wszystkie części potwierdza tylko powiązanie w danych, czyli jeden zapis złożony z połów.
const allParts = ({ parts: [row, ...more] }) => !more.length && Boolean(row.a?.segments?.length) && missingParts(row.a) === 0;

// RPE sesji opisuje cały mecz tylko wtedy, gdy raport dotyczy całego spotkania, a nie jego części.
export function matchEffort(meeting) {
  const { parts } = meeting, values = new Set(parts.map(({ rpe }) => num(rpe)));
  const [value] = values;
  if (values.size > 1 || value === null) return { value: null, note: '' };
  if (parts.some(({ status }) => status === 'partial')) return { value: null, note: 'raport części meczu' };
  if (parts.length === 1 && parts[0].a && !parts[0].a.segments?.length) return { value: null, note: 'nie wiadomo, czy dotyczy całego meczu' };
  return { value, note: '' };
}

// Liczba dokładnie taka, jaką widać na ekranie, żeby różnica zgadzała się z obiema wartościami.
const asShown = (value, digits = 0) => Number(value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: digits }));
const signed = (value, text) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${text(Math.abs(value))}`;
const steps = {
  duration: [Math.round, formatDuration], distance: [value => asShown(value / 1000, 2), value => `${fmt(value, 2)} km`],
  hr: [asShown, value => `${fmt(value)} bpm`], maxHr: [asShown, value => `${fmt(value)} bpm`],
  load: [value => asShown(value, 1), value => fmt(value, 1)], rpe: [value => asShown(value, 1), value => fmt(value, 1)],
};

export function compareMatches(meetings) {
  const matches = meetings.map(meeting => describeMatch(meeting)), efforts = meetings.map(matchEffort);
  const [first, second] = matches.map(match => match.role), known = role => knownRoles.includes(role);
  const reasons = [
    !known(first) || !known(second) ? 'Rola w co najmniej jednym meczu jest nieznana lub niejednoznaczna.' : first !== second && 'Role w tych meczach są różne.',
    !meetings.every(allParts) && 'Co najmniej jeden mecz nie ma potwierdzonego zapisu wszystkich części.',
    matches.some(match => match.partial) && 'Co najmniej jeden mecz wykonano częściowo.',
  ].filter(Boolean);
  const row = (name, label, format, values, notes) => {
    const [round, text] = steps[name], measured = values.every(value => value !== null);
    // Pomiar niepełny w jednej z części nie jest wynikiem całego meczu.
    const whole = notes.every(items => !items.length);
    return {
      name, label, values: values.map((value, i) => ({ text: format(value), notes: notes[i] })), measured,
      difference: measured && whole && !reasons.length ? signed(asShown(round(values[1]) - round(values[0]), 3), text) : null,
    };
  };
  return { reasons, rows: [
    ...Object.entries(matchFields).map(([name, [label, format]]) => row(name, label, format, matches.map(match => match.values[name]), matches.map(match => match.notes[name] ?? []))),
    row('rpe', 'RPE sesji', value => fmt(value, 1), efforts.map(({ value }) => value), efforts.map(({ note }) => note ? [note] : [])),
  ] };
}

const partText = values => {
  const text = Object.entries({ duration: 'duration_s', distance: 'distance_m', hr: 'average_hr_bpm', maxHr: 'max_hr_bpm', load: 'training_load' })
    .map(([name, field]) => [name, num(values[field])]).filter(([, value]) => value !== null)
    .map(([name, value]) => `${{ hr: 'średnie HR ', maxHr: 'maks. HR ', load: 'obciążenie Garmin ' }[name] ?? ''}${matchFields[name][1](value)}`);
  return text.join(' · ') || 'brak pomiarów';
};

// Połowy jednego zapisu albo osobne zapisy z jednym raportem.
export function matchParts({ parts }) {
  if (parts.length > 1) return parts.map((part, i) => `Zapis ${i + 1}: ${partText(part.a)}`);
  const [row] = parts, segments = row.a?.segments ?? [];
  if (!segments.length) return [];
  const names = partNames(row), missing = missingParts(row.a);
  return [...segments.map((segment, i) => `${names[i]}: ${partText(segment)}`), ...(missing ? [`Brak zapisu ${missing === 1 ? 'jednej części' : `części (${missing})`}`] : [])];
}

const fullDate = date => date.split('-').reverse().join('.');
const nameOf = (meeting, planTitle) => describeMatch(meeting, planTitle(meeting)).name || 'Mecz bez nazwy w danych';

// Godzina tylko tam, gdzie odróżnia mecze z jednego dnia. Gdy to nie wystarcza, dochodzi numer.
export function matchLabels(list, planTitle = () => '') {
  const days = new Map(), used = new Map();
  for (const { date } of list) days.set(date, (days.get(date) ?? 0) + 1);
  return new Map(list.map(meeting => {
    const time = days.get(meeting.date) > 1 && startTime(meeting.parts[0]);
    const label = `${[fullDate(meeting.date), time].filter(Boolean).join(', ')} · ${nameOf(meeting, planTitle)}`;
    const seen = (used.get(label) ?? 0) + 1;
    used.set(label, seen);
    return [meeting.key, seen > 1 ? `${label} · mecz ${seen}` : label];
  }));
}

function side(meeting, planTitle, href) {
  const match = describeMatch(meeting, planTitle(meeting)), { parts } = meeting;
  const links = parts.map((part, i) => `<a href="${esc(href(part))}">${parts.length > 1 ? `Zapis ${i + 1}` : 'Szczegóły'} →</a>`).join('');
  return `<strong>${esc(nameOf(meeting, planTitle))}</strong><span class="small">${esc([fullDate(match.date), match.time].filter(Boolean).join(', '))}</span>
   <span>${esc(match.role || 'Brak roli w danych')}</span>
   <span class="small">${esc(activityStatusLabel(match.partial ? { s: { status: 'partial' } } : parts[0]))} · ${esc(parts[0].source)}</span>
   <span class="small${match.record.complete ? '' : ' warn'}">${esc(match.record.text)}</span>${match.report ? `<span class="small">${esc(match.report)}</span>` : ''}<span class="match-links">${links}</span>`;
}

export function matchPairView(list, { open, picks }, { planTitle = () => '', href = row => `#session/${encodeURIComponent(row.key)}`, count = list.length } = {}) {
  const button = `<div class="actions"><button data-action="match-pair" aria-expanded="${open}" aria-controls="match-pair-view">${open ? 'Zamknij porównanie' : 'Porównaj mecze'}</button></div>`;
  if (!open) return count > 1 ? button : '';
  const pair = matchPair(list, picks), labels = matchLabels(list, planTitle), letters = ['A', 'B'];
  const lost = picks.map((pick, i) => pick && !pair[i] ? pick : null);
  const select = i => `<div class="match-pair-side"><label for="matchPair${i}">Mecz ${letters[i]}</label><select id="matchPair${i}" data-match-pair>${
    lost[i] ? `<option value="${esc(lost[i].key)}" data-date="${esc(lost[i].date)}" selected>${esc(fullDate(lost[i].date))} · poza listą</option>` : pair[i] ? '' : '<option value="" selected>Wybierz mecz</option>'}${list.map(meeting =>
    `<option value="${esc(meeting.key)}" data-date="${esc(meeting.date)}"${meeting === pair[i] ? ' selected' : ''}${meeting === pair[1 - i] ? ' disabled' : ''}>${esc(labels.get(meeting.key))}</option>`).join('')}</select>${
    pair[i] ? side(pair[i], planTitle, href) : ''}</div>`;
  const notes = lost.map((pick, i) => pick && `<p class="small warn">Mecz ${letters[i]} z ${esc(fullDate(pick.date))} nie pasuje do obecnych filtrów. Zmień filtry albo wybierz inny mecz.</p>`).filter(Boolean).join('');
  let result = '';
  if (pair.every(Boolean)) {
    const { reasons, rows } = compareMatches(pair), parts = pair.map(matchParts);
    result = `<table class="table"><thead><tr><td></td><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead><tbody>${rows.map(row =>
      `<tr><th scope="row">${row.label}</th>${row.values.map(({ text, notes: items }) => `<td>${esc(text)}${items.map(item => `<small>${esc(item)}</small>`).join('')}</td>`).join('')}<td>${
        row.difference === null ? `<span class="muted">${row.measured ? 'bez różnicy' : '—'}</span>` : esc(row.difference)}</td></tr>`).join('')}</tbody></table>
     ${reasons.length ? `<p class="small warn">Bez różnic. ${reasons.map(esc).join(' ')}</p>` : ''}
     ${parts.some(items => items.length) ? `<details class="original" data-view-key="match-pair-parts"><summary>Części zapisu</summary><div class="note">${parts.map((items, i) =>
        `<p><strong>Mecz ${letters[i]}</strong></p>${(items.length ? items : ['Zapis bez podziału na części.']).map(item => `<p>${esc(item)}</p>`).join('')}`).join('')}</div></details>` : ''}
     <p class="small">Pomiary Garmin całego zapisu, a RPE sesji z raportu. Czas aktywności nie jest oficjalnym czasem meczu. B − A to różnica obciążenia, a nie ocena sędziowania.</p>`;
  } else if (!notes) result = '<p class="empty">Do porównania potrzeba dwóch meczów pasujących do filtrów.</p>';
  return `${button}<div id="match-pair-view" class="match-pair"><div class="match-pair-picks">${select(0)}${select(1)}</div>${notes}${result}</div>`;
}
