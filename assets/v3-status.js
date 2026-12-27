import { esc } from './v3-model.js';

// Jeden znak i podpis dla każdego statusu realizacji. Znak opisuje kategorię, nigdy procent wykonania.
// review dotyczy tylko prezentacji: możliwy zapis Garmin bez potwierdzenia.
export const statusLabels = {
  completed: 'Wykonano', partial: 'Częściowo', pending: 'Zaplanowano', unconfirmed: 'Brak potwierdzenia',
  uncertain: 'Realizacja nieustalona', review: 'Do sprawdzenia', rest: 'Odpoczynek', cancelled: 'Odwołano',
};

const ring = '<circle cx="10" cy="10" r="8"/>';
const marks = {
  completed: '<circle class="solid" cx="10" cy="10" r="9"/><path class="cut" d="m6 10.4 2.7 2.7L14.2 7.4"/>',
  partial: `${ring}<path class="solid" d="M10 2a8 8 0 0 0 0 16z"/>`,
  pending: ring,
  unconfirmed: '<circle cx="10" cy="10" r="8" stroke-dasharray="3.1 3.18"/>',
  uncertain: `${ring}<path d="M5.8 11.2c1.3-2.6 2.8-2.6 4.2-1.2s2.9 1.4 4.2-1.2"/>`,
  review: `${ring}<path d="M7.6 7.9a2.45 2.45 0 1 1 3.7 2.1c-.8.5-1.3.9-1.3 1.8"/><circle class="solid dot" cx="10" cy="14.3" r=".6"/>`,
  rest: '<path class="solid" d="M8.2 2.2a8 8 0 1 0 9.7 10.2A7 7 0 0 1 8.2 2.2z"/>',
  cancelled: `${ring}<path d="m7 7 6 6m0-6-6 6"/>`,
  // Aktywność z zegarka bez raportu nie jest jednostką planu.
  recorded: `${ring}<circle class="solid dot" cx="10" cy="10" r="2.4"/>`,
};

export const statusIcon = status => `<svg class="status-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${marks[status] ?? marks.uncertain}</svg>`;
export const statusMark = (status, label = statusLabels[status]) => `<span class="status-mark status-${esc(status)}">${statusIcon(status)}<span>${esc(label)}</span></span>`;

// Sesja spoza planu ma ten sam znak co jednostka o tym samym wyniku.
export const sessionStatus = session => ({ completed: 'completed', partial: 'partial', cancelled: 'cancelled' })[session?.status] ?? (session ? 'uncertain' : 'recorded');
export const sessionMark = (session, label) => statusMark(sessionStatus(session), label);
