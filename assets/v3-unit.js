import { esc, fmt, missingParts, num } from './v3-model.js';
import { formatCount, formatDuration } from './v3-format.js';
import { recordedScopes } from './v3-running.js';
import { targetParameters } from './v3-week-view.js';

const compact = text => text.replace(/\s/g, '').toLowerCase();
const filled = facts => facts.filter(([, value]) => value != null && String(value).trim());

export const factsView = facts => facts.length
  ? `<dl class="unit-facts">${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : '';

// Parametry planu w brzmieniu trenera. Tętno i RPE zapisane już w intensywności nie powtarzają się.
export function planFacts(plan, prescription) {
  const { heart, effort } = targetParameters(prescription), said = compact(String(plan.intensity ?? ''));
  const target = (found, label) => found && !said.includes(compact(found.value)) ? [found.whole ? label : found.label, found.value] : ['', null];
  return filled([
    ['Planowany czas', plan.duration_label], ['Intensywność', plan.intensity], target(heart, 'Zakres tętna'), target(effort, 'RPE'), ['Miejsce', plan.location],
  ]);
}

// Wyniki zapisane po treningu. Podpis mówi, skąd pochodzą i jaki mają zakres. Brakująca wartość nie jest uzupełniana.
export function executionFacts(row) {
  const effort = ['RPE sesji', row.rpe === null ? null : fmt(row.rpe, 1)];
  if (row.group === 'strength') {
    const seconds = num(row.a?.duration_s), exercises = new Set(row.sets.map(set => set.exercise_name)).size;
    return {
      scope: '', facts: filled([
        ['Zapisane serie', row.sets.length ? fmt(row.sets.length) : null], ['Ćwiczenia', exercises ? fmt(exercises) : null], effort,
        ['Czas całego zapisu', seconds === null ? null : formatDuration(seconds)],
      ]),
    };
  }
  const { duration, distance } = recordedScopes(row)[0], heart = num(row.a?.average_hr_bpm);
  const facts = filled([
    ['Dystans', distance === null ? null : `${fmt(distance / 1000, 2)} km`], ['Czas', duration === null ? null : formatDuration(duration)],
    ['Średnie HR', heart === null ? null : `${fmt(heart)} bpm`], effort,
  ]);
  const measured = distance !== null || duration !== null || heart !== null, missing = row.a ? missingParts(row.a) : 0;
  const running = ['endurance', 'speed', 'match'].includes(row.group);
  const scope = row.a ? missing ? `Garmin · zapis niepełny, brakuje: ${formatCount(missing, 'part')}` : measured ? 'Garmin · cały zapis' : ''
    : !measured ? '' : running ? 'Z raportu · zakres niepewny' : row.source;
  return { scope, facts };
}

// Status może pochodzić z samego planu, a sesji nie ma w pobranych danych. To nie jest zerowy wynik ani brak wykonania.
export function executionSection({ plan, status, session }, { formatDate, text, comparable, open }) {
  const section = body => `<section class="unit-execution"><h4>Rzeczywiste wykonanie</h4>${body}</section>`;
  if (!session) return section('<p>Szczegóły wykonania są niedostępne w pobranych danych.</p>');
  const { scope, facts } = executionFacts(session), notes = session.report?.values.notes;
  const moved = session.date && session.date !== plan.plan_date ? `Wykonano ${formatDate(session.date)}` : '';
  const caption = [moved, scope].filter(Boolean).join(' · ');
  return section(`${caption ? `<p class="small">${esc(caption)}</p>` : ''}
   ${factsView(facts) || '<p class="small">Raport potwierdza wykonanie, ale nie zawiera wyników liczbowych.</p>'}
   ${status === 'partial' && notes?.trim() ? `<p class="small">Notatka z raportu</p>${text(notes)}` : ''}
   ${comparable ? '<p class="small">Plan obok zapisanych serii znajdziesz w szczegółach wykonania.</p>' : ''}
   ${open()}`);
}
