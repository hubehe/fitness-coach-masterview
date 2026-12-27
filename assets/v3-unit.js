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
