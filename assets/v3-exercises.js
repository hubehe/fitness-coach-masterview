import { day, esc, inRange } from './v3-model.js';
import { formatCount } from './v3-format.js';

const visibleFavorites = 4;
const year = 365;
export const wholeHistory = 3650;

export const strengthRanges = [[28, '28 dni'], [90, '3 mies.'], [180, '6 mies.'], [year, 'Rok']];

const lower = text => String(text).toLocaleLowerCase('pl');

export function sortExercises(names, favorites) {
  const pinned = new Set(favorites);
  return [...names].sort((a, b) => Number(pinned.has(b)) - Number(pinned.has(a)) || a.localeCompare(b, 'pl'));
}

// shown to ćwiczenie, którego wynik wolno teraz pokazać. Wyszukiwanie nie zmienia zatwierdzonego wyboru.
export function exerciseSelection(names, chosen, search) {
  const phrase = search.trim();
  const selected = names.includes(chosen) ? chosen : names[0] ?? '';
  const matches = phrase ? names.filter(name => lower(name).includes(lower(phrase))) : names;
  const only = phrase && matches.length === 1 ? matches[0] : null;
  return { phrase, selected, matches, only, shown: only ?? (matches.includes(selected) ? selected : '') };
}

// Zakres wszystkich pobranych danych pojawia się dopiero, gdy istnieją serie starsze niż rok.
export function availableRanges(groups, current, today = day()) {
  const older = [...groups.values()].flat().some(({ row }) => row.date < day(1 - year, today));
  return older || current === wholeHistory ? [...strengthRanges, [wholeHistory, 'Wszystkie pobrane']] : strengthRanges;
}

// Najkrótszy zakres, w którym widać ostatnie wykonanie.
export function widerRange(date, ranges, today = day()) {
  return ranges.find(([days]) => inRange(date, days, today)) ?? null;
}

export function favoriteButton(name, favorites, label = false) {
  const on = favorites.includes(name);
  const text = label ? ` <span>${on ? 'Przypięte' : 'Przypnij'}</span>` : '';
  return `<button class="star ${on ? 'on' : ''}" data-action="favorite" data-name="${esc(name)}" aria-label="${on ? 'Odepnij' : 'Przypnij'}: ${esc(name)}">${on ? '★' : '☆'}${text}</button>`;
}

export function exerciseStatus({ phrase, matches, only }) {
  if (!phrase) return '';
  if (only) return 'Znaleziono 1 ćwiczenie.';
  return matches.length ? `Znaleziono ${formatCount(matches.length, 'exercise')}. Wybierz jedno, aby zobaczyć jego wynik.` : 'Nie znaleziono ćwiczeń';
}

function choices({ matches, selected }, favorites, editable) {
  return `<ul id="exerciseChoices" class="exercise-grid" aria-label="Ćwiczenia do wyboru">${matches.map(name => `<li class="exercise-choice ${name === selected ? 'selected' : ''}"><button class="select-ex" data-action="exercise" data-name="${esc(name)}" aria-pressed="${name === selected}">${esc(name)}</button>${editable ? favoriteButton(name, favorites) : ''}</li>`).join('')}</ul>`;
}

function favoriteList(names, selected, { favorites, editable, expanded }) {
  if (!favorites) return '<p class="small">Ulubione są chwilowo niedostępne.</p>';
  const pinned = names.filter(name => favorites.includes(name));
  if (!pinned.length) return editable ? '<p class="small">Brak ulubionych. Przypnij ćwiczenie gwiazdką, aby mieć je tutaj.</p>' : '';
  // Przycisk zajmuje miejsce ostatniego ulubionego, dlatego skrót ma zawsze najwyżej cztery pola.
  const hidden = pinned.length > visibleFavorites ? pinned.length - visibleFavorites + 1 : 0;
  const chips = (expanded ? pinned : pinned.slice(0, pinned.length - hidden))
    .map(name => `<button class="favorite" data-action="exercise" data-source="favorite" data-name="${esc(name)}" aria-pressed="${name === selected}">${esc(name)}</button>`).join('');
  const more = hidden > 0 ? `<button class="plain" data-action="favorites-more" aria-label="${expanded ? 'Zwiń ulubione' : `Więcej ulubionych (${hidden})`}" aria-expanded="${expanded}">${expanded ? 'Zwiń' : `Więcej (${hidden})`}</button>` : '';
  return `<div class="favorites ${expanded ? 'expanded' : ''}" role="group" aria-label="Ulubione ćwiczenia">${chips}${more}</div>`;
}

// Lista ćwiczeń pojawia się tylko na żądanie albo przy kilku dopasowaniach.
export function pickerBody(selection, { open, ...favorites }) {
  const { phrase, matches, only, selected } = selection;
  if (phrase && !matches.length) return '<div class="actions"><button class="primary" data-action="exercise-clear">Wyczyść wyszukiwanie</button><button data-action="exercise-browse">Wszystkie ćwiczenia</button></div>';
  if (only) return '';
  if (phrase || open) return choices(selection, favorites.favorites ?? [], favorites.editable);
  return favoriteList(matches, selected, favorites);
}

export function pickerToggle({ phrase }, open, count) {
  const picking = Boolean(open || phrase);
  return { action: picking ? 'exercise-cancel' : 'exercise-browse', label: picking ? 'Anuluj' : `Wszystkie (${count})`, picking };
}
