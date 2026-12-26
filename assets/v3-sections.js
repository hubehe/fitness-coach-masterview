import { esc } from './v3-model.js';

// Pięć obszarów menu. Moduły Postępów mają własne adresy i wspólny obszar.
export const modules = [
  { page: 'strength', label: 'Siła i moc', short: 'Siła', about: 'Ćwiczenia, serie i ciężary' },
  { page: 'running', label: 'Bieganie', short: 'Bieganie', about: 'Spokojne biegi i tempo przy podobnym tętnie' },
  { page: 'speed', label: 'Szybkość', short: 'Szybkość', about: 'Sprinty i technika' },
  { page: 'recovery', label: 'Regeneracja', short: 'Regeneracja', about: 'Sen, HRV i tętno spoczynkowe' },
  { page: 'analytics', label: 'Analityka', short: 'Analityka', about: 'Objętość, źródła i ograniczenia danych' },
];

export const sections = [
  { page: 'overview', label: 'Dziś', icon: '<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>' },
  { page: 'planner', label: 'Plan', icon: '<rect x="4" y="5.5" width="16" height="14.5" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>' },
  { page: 'training', label: 'Dziennik', icon: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>' },
  { page: 'progress', label: 'Postępy', icon: '<path d="M4 4v16h16M8 15l4-4.5 3 2.5 5-6"/>', modules },
  { page: 'referee', label: 'Sędzia', icon: '<circle cx="9" cy="14.5" r="5.5"/><path d="M9 9h11v4h-5.7M9 5.5V3.5M5.5 6 4.5 4.5M12.5 6l1-1.5"/>' },
];

export const pages = new Set([...sections, ...modules].map(item => item.page));

const areaOf = page => sections.find(item => item.page === page || item.modules?.some(module => module.page === page));

// Szczegóły sesji należą do obszaru, z którego je otwarto. Bez znanego wejścia jest to Dziennik.
export function activePlace(page, origin) {
  const place = page === 'workout' ? 'planner' : page === 'detail' ? origin : page;
  const area = areaOf(place) ?? sections.find(item => item.page === (page === 'detail' ? 'training' : 'overview'));
  return { area: area.page, module: area.modules?.some(module => module.page === place) ? place : null };
}

const icon = body => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

function menuLink(item, page, active, content) {
  const current = item.page === page ? ' aria-current="page"' : active ? ' aria-current="true"' : '';
  return `<a href="#${item.page}"${active ? ' class="active"' : ''}${current}>${content}</a>`;
}

export function menu(page, origin) {
  const place = activePlace(page, origin);
  return `<ul>${sections.map(item => {
    const active = item.page === place.area;
    const inner = item.modules?.map(module =>
      `<li>${menuLink(module, page, module.page === place.module, esc(module.label))}</li>`).join('');
    return `<li${inner && place.module ? ' class="open"' : ''}>${menuLink(item, page, active, `${icon(item.icon)}<span>${esc(item.label)}</span>`)}${
      inner ? `<ul class="nav-modules" aria-label="Moduły Postępów">${inner}</ul>` : ''}</li>`;
  }).join('')}</ul>`;
}

// Na telefonie przełącznik modułów stoi nad widokiem. Na komputerze moduły są w menu bocznym.
export function moduleSwitch(page) {
  return modules.some(module => module.page === page)
    ? modules.map(module => menuLink(module, page, module.page === page, esc(module.short))).join('') : '';
}

export function moduleList() {
  return `<ul class="module-list">${modules.map(module =>
    `<li><a href="#${module.page}"><span><strong>${esc(module.label)}</strong><small>${esc(module.about)}</small></span><span class="muted" aria-hidden="true">›</span></a></li>`).join('')}</ul>`;
}
