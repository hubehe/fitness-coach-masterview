import { esc } from './v3-model.js';
import { describe } from './v3-manual.js';
import { setColumns } from './v3-sets.js';
import { sentSets, saveOverview } from './v3-strength-save.js';
import {
  actualText, decimal, draftProgress, previousSet, rowInput, rowStatus, itemOrder, itemProgress,
  plannedText, positions, setLabel, setRecord, strengthReport, strengthSummary, workingCount, workingLabel,
} from './v3-strength.js';

const button = (action, label, { value, primary = false, id = '', attributes = '' } = {}) =>
  `<button type="button" class="${primary ? 'primary' : 'plain'}" data-action="strength-${action}"${
    value === undefined ? '' : ` data-value="${esc(value)}"`}${id ? ` id="${id}"` : ''}${attributes}>${label}</button>`;

function details(key, title, content, open) {
  return `<details class="workout-notes" data-detail="${key}"${open.has(key) ? ' open' : ''}><summary>${title}</summary>${content}</details>`;
}

function setPanel(item, state, errors, helpers) {
  return item.sets.map((set, index) => {
    const record = setRecord(state, state.item, index);
    const input = rowInput(set, record);
    const id = `set-${index}`;
    const name = esc(`${item.title}, ${setLabel(set)}`);
    const done = record.status === 'done' && !record.input;
    const skipped = record.status === 'skipped';
    const messages = index === state.set ? errors : {};
    const field = (key, label, mode = 'decimal') => `<label>${esc(label)}
      <input id="${id}-${key}" aria-label="${name}, ${esc(label)}" data-strength-field="${key}" inputmode="${mode}" autocomplete="off" maxlength="20"
      value="${esc(input[key] ?? '')}"${messages[key] ? ` aria-invalid="true" aria-describedby="${id}-${key}-error"` : ''}></label>`;
    const weight = set.load?.kind === 'assist' ? 'Pomoc' : ['bodyweight','added'].includes(set.load?.kind) ? '+' : '';
    const unit = { distance: 'm', time: 's', reps: 'Powt.' }[set.work.kind];
    const measure = unit + (/stron|str\./i.test(set.work.side) ? '/str.' : '');
    const action = (op, label, options = {}) => button('row-' + op, label, { value: index, ...options });
    const previous = previousSet(state, item, index);
    const copy = previous && !record.input && !record.status
      ? action('copy', `Użyj poprzedniej serii · dziś S${previous.index + 1}`) : '';
    const prior = !record.input && !record.status ? helpers.historyCopy?.(item,set) : null;
    const historyCopy = prior ? action('history-copy', 'Użyj serii z ' + helpers.date(prior.date)) : '';
    const target = [plannedText(set), set.rpe && 'RPE ' + set.rpe, set.rest && 'przerwa ' + set.rest].filter(Boolean).join(' · ');
    return `<div class="set-row" data-index="${index}" id="${id}" tabindex="-1">
      <div class="small">${set.extra ? 'Seria dodatkowa · poza planem' : 'Plan · ' + esc(target)}</div>
      ${skipped ? '' : `<div class="set-grid">
       <strong>${set.extra ? '+' : set.type === 'warmup' ? 'R' : ''}${set.number}</strong>
       ${set.load?.kind === 'text' ? '<span aria-label="Opór opisowy">—</span>' : field('load', `${weight} ${set.load?.unit || 'kg'}`.trim())}
       ${field('work', measure, set.work.kind === 'reps' ? 'numeric' : 'decimal')}
       ${field('rpe', 'RPE')}
       ${action('confirm', done ? '✓' : 'OK', { primary: !done, attributes: ` aria-label="Zatwierdź: ${name}"${done ? ' disabled' : ''}` })}
      </div>`}
      <div role="alert">${Object.entries(messages).map(([key,message])=>`<p class="negative" id="${id}-${key}-error">${esc(message)}</p>`).join('')}</div>
      <div class="set-tools"><span class="small" data-row-status>${rowStatus(record)}</span>
       ${skipped || done ? action('undo', 'Cofnij') : action('skip', 'Pomiń')}</div>
      ${set.extra ? button('remove', 'Usuń dodatkową serię', { value: index }) : ''}
      ${done && !Object.keys(record.actual).length ? '<p>Wykonano bez wyniku</p>' : ''}
      ${!skipped && !done ? details('options-'+index, 'Opcje serii', copy + historyCopy + action('empty', 'Wykonano bez wyniku'), new Set()) : ''}
    </div>`;
  }).join('');
}

function blockPanel(item, state, { text }) {
  const { status } = setRecord(state, state.item, 0);
  const actions = status ? button('undo', status === 'done' ? 'Cofnij oznaczenie' : 'Cofnij pominięcie')
    : `<div class="strength-pair">${button('save', 'Oznacz jako wykonane', { primary: true })}${button('skip', 'Pomiń')}</div>`;
  return `${text(item.text)}
   ${item.exercise ? '<p class="small">Plan nie ma serii w zapisie, który aplikacja odczytuje. Widzisz opis trenera. Wynik możesz wpisać w notatce w podsumowaniu.</p>' : ''}
   ${status ? `<p class="strength-result">${status === 'done' ? 'Wykonane' : 'Pominięte'}</p>` : ''}
   <div class="strength-actions">${actions}</div>`;
}

function itemStatus(state, items, index) {
  const { total, done, skipped, todo } = itemProgress(state, items, index);
  if (done === total) return 'Wykonane';
  if (skipped === total) return 'Pominięte';
  if (todo === total) return 'Pozostało';
  return `Wykonane ${done}/${total}${skipped ? ` · pominięte ${skipped}` : ''}`;
}

function itemList(state, items, reordering, exercise) {
  const order = itemOrder(state, items);
  const rows = order.map((index, place) => {
    const item = items[index];
    const current = index === state.item;
    const { done, total } = itemProgress(state, items, index);
    const select = button('item', `<span class="workout-step-label"><span>${place + 1}. ${esc(item.title)}</span>
     <span class="small workout-step-preview">${esc(item.type === 'sets' ? [...new Set(item.sets.map(plannedText))].join(' · ') : item.text.split('\n').find(line => line.trim())?.trim() ?? '')}</span></span>
     <span class="small">${item.sets ? `${done}/${total} · ` : ''}${itemStatus(state, items, index)}</span>`,
    { value: index, attributes: current ? ' aria-current="step"' : '' });
    const move = (step, label, sign, disabled) => button('move', sign, {
      value: `${index}:${step}`, id: `strength-move-${index}-${step}`,
      attributes: ` aria-label="${esc(`${label}: ${item.title}`)}"${disabled ? ' disabled' : ''}`,
    });
    return `<li${reordering ? ' class="strength-reorder"' : ''}>${current && !reordering ? exercise : select}${reordering
      ? move(-1, 'Przesuń wyżej', '↑', place === 0) + move(1, 'Przesuń niżej', '↓', place === order.length - 1) : ''}</li>`;
  }).join('');
  return `<section class="strength-list" aria-labelledby="strength-list"><div class="section-title"><h2 id="strength-list" tabindex="-1">Cały trening</h2>
   ${items.length > 1 ? button('reorder', reordering ? 'Zakończ zmianę kolejności' : 'Zmień kolejność', { id: 'strength-reorder' }) : ''}</div>
   ${reordering || state.order ? '<p class="small">Kolejność zmieniasz tylko w tym szkicu. Plan trenera pozostaje bez zmian.</p>' : ''}
   <ol class="workout-steps exercise-order">${rows}</ol></section>`;
}

const noData = '<span aria-label="brak danych">—</span>';
function historyTable({ name, sets }, title, several) {
  const columns = setColumns(sets);
  const cell = (value, i) => i ? `<td>${value === null ? noData : esc(value)}</td>` : `<th scope="row">${value === null ? noData : esc(value)}</th>`;
  const rows = sets.map(set => `<tr>${columns.map((column, i) => cell(column.value(set), i)).join('')}</tr>${
    set.reported_notes ? `<tr class="history-note"><td colspan="${columns.length}">Notatka: ${esc(set.reported_notes)}</td></tr>` : ''}`).join('');
  // Inna nazwa w raporcie pokazuje, co połączyła dotychczasowa normalizacja.
  const named = several || name.toLowerCase() !== title.trim().toLowerCase();
  return `${named ? `<p class="small">Nazwa w raporcie: ${esc(name)}</p>` : ''}<table class="history-table">
   <thead><tr>${columns.map(({ label }) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
   <tbody>${rows}</tbody></table>`;
}

export function historyView(history, incomplete, open, formatDate) {
  if (!history) return '';
  const { title, sessions, partial } = history;
  const session = ({ date, garmin, blocks }) => `<div class="history-session"><p><strong>${formatDate(date)}</strong>
    <span class="small">Źródło: raport${garmin ? ' powiązany z Garmin' : ''}</span></p>
   ${blocks.map(block => historyTable(block, title, blocks.length > 1)).join('')}</div>`;
  const [latest, ...older] = sessions;
  const notes = [
    latest && 'Wartości z raportów, bez przeliczania. Warunki treningów mogły się różnić. „—” oznacza brak danych.',
    partial && 'Historia nie obejmuje treningów wykonanych częściowo.',
  ].filter(Boolean).join(' ');
  return `<h3 id="strength-history-title">Poprzednie wykonanie</h3>
   ${latest ? session(latest) : `<p class="small">${`Brak wcześniejszych serii tego ćwiczenia w pobranych raportach.${incomplete ? ' To nie potwierdza pierwszego wykonania.' : ''}`}</p>`}
   ${older.length ? details('history', `Wcześniejsze treningi (${older.length})`, older.map(session).join(''), open) : ''}
   ${incomplete ? '<p class="small warn">Historia może być niepełna. Aplikacja pobiera ograniczoną liczbę raportów i serii.</p>' : ''}
   ${notes ? `<p class="small">${notes}</p>` : ''}`;
}

export function reportCopy(text, value, label, primary = value === 'current') {
  return `<div class="strength-copy">${button('copy', label, { value, primary })}
   <textarea readonly hidden rows="8" aria-label="Tekst do skopiowania">${esc(text)}</textarea></div>`;
}

function previousDrafts(previous) {
  if (!previous.length) return '';
  return `<section class="notice"><p>Plan zmienił się po rozpoczęciu treningu. Odhaczone serie nie przeszły na nową wersję. Wcześniejsze wykonanie możesz skopiować.</p>
   ${previous.map((text, index) => reportCopy(text, index, previous.length > 1 ? `Skopiuj poprzedni szkic ${index + 1}` : 'Skopiuj poprzedni szkic')).join('')}
   ${button('forget', 'Usuń poprzedni szkic')}</section>`;
}

function storageNote(persisted, saving, demo = false) {
  if (demo) return '<p class="small">Demo: szkic zniknie po odświeżeniu strony lub zalogowaniu. Nie trafi na żadne konto.</p>';
  const now = saving ? 'Zapisz trening' : 'Skopiuj podsumowanie';
  return persisted
    ? `<p class="small">Szkic istnieje tylko w tej karcie przeglądarki. Zniknie po jej zamknięciu lub wylogowaniu. Gdy logowanie wygaśnie, wróci po zalogowaniu na to samo konto. ${now} zaraz po treningu.</p>`
    : `<p class="notice">Przeglądarka nie pozwala zapisać szkicu. Odświeżenie strony usunie wpisane dane. ${now} przed odświeżeniem.</p>`;
}

function progressText({ sets, blocks }) {
  const parts = [];
  const group = (label, { total, done, skipped }) => total &&
    parts.push(`${label}: ${done}/${total}${skipped ? ` (pominięte: ${skipped})` : ''}`);
  group('Wykonane serie', sets);
  group(sets.total ? 'bloki opisowe' : 'Wykonane bloki', blocks);
  return parts.join(' · ');
}

function summaryView(plan, items, state, persisted, saving, demo) {
  const overview = saveOverview(state, items);
  const { save } = state, saved = save?.done, locked = save?.pending === 'sets';
  // Wysłane serie mogą pochodzić z wcześniejszej wersji planu.
  const content = save?.earlier ? `<p class="small">Serie według wcześniejszej wersji planu.</p>${sentSets(save.sets)}` : strengthSummary(state, items).map(({ title, rows }, place) => `<section class="strength-summary"><h3>${esc(title)}</h3>
   <ul>${rows.map((row, i) => `<li data-status="${row.status}">${saved || locked ? '' : button('jump', row.short === 'Całość' ? 'Wróć do opisu' : 'Wróć do ' + esc(row.short), { value: `${itemOrder(state, items)[place]}:${i}`, attributes: ` aria-label="Wróć: ${esc(title)}, ${esc(row.label)}"` })}<strong>${esc(row.short)} — ${row.changed ? 'przed niezatwierdzoną zmianą: ' : ''}${esc(row.result)}</strong>${
    row.plan ? `<span class="small">Plan: ${esc(row.plan)}</span>` : ''}${
    row.unsaved ? `<span class="small warn">Wpisane, niezatwierdzone: ${esc(row.unsaved)}</span>` : ''}</li>`).join('')}</ul></section>`).join('');
  return `<section class="block workout-current" aria-labelledby="strength-summary">
   <h2 id="strength-summary" tabindex="-1">${saved ? 'Zapisane wykonanie' : locked ? 'Niepotwierdzony zapis' : 'Podsumowanie szkicu'}</h2>
   ${!saved && !locked && workingCount(state,items).planned ? `<p>${workingLabel(workingCount(state,items))}</p>` : ''}
   ${saved ? '' : locked ? '<p class="small">Serie zostały wysłane, ale nie wiadomo, czy się zapisały. Do czasu wyjaśnienia nie można ich zmienić ani zapisać do innego treningu.</p>' : `<p class="small">${demo ? 'Symulacja · wynik będzie dostępny tylko w bieżącym demo.' : saving ? 'Szkic w tej karcie. Na koncie zapisze go dopiero „Zapisz trening”.'
    : 'To lokalny szkic. Zapis z aplikacji nie jest jeszcze włączony na serwerze, więc raport zatwierdzasz osobno w czacie 02.'}</p>`}${content}
   ${saved ? state.note.trim() ? `<p><strong>Notatka:</strong> ${esc(state.note.trim())}</p>` : '' : `<label for="strength-note">Notatka o treningu (opcjonalnie)</label>
   <textarea id="strength-note" rows="3" maxlength="2000">${esc(state.note)}</textarea>`}
   ${!saved && !locked && overview.problems.length ? `<p class="notice">${esc(overview.problems[0])}</p>` : ''}
   ${!saved && !locked && !overview.sets.length ? '<p>Brak zatwierdzonych serii do zapisu.</p>' : ''}
   ${saving && !saved && (locked || (overview.sets.length && !overview.problems.length)) ? button('store', locked ? 'Dokończ zapis' : 'Zapisz trening', { primary: true }) : ''}
   ${reportCopy((demo ? 'Symulacja demo. Bez zapisu na koncie. ' : '') + strengthReport(plan, items, demo ? {...state, save:null} : state), 'current', 'Skopiuj podsumowanie do czatu 02', !saving && !saved)}
   ${saved ? button('reset', 'Wyczyść szkic z tej karty') : locked ? '' : button('summary', 'Wróć do ćwiczeń')}</section>${persisted || saved ? '' : storageNote(false, saving)}`;
}

export function strengthView({ plan, items, sections, back }, { state, persisted }, { summary, reordering, errors, open }, helpers) {
  const item = items[state.item], { saving = false } = helpers, { save } = state, locked = save?.pending === 'sets';
  const progress = draftProgress(state, items);
  const work = workingCount(state, items);
  const total = work.planned || progress.blocks.total;
  const done = work.planned ? work.done : progress.blocks.done;
  const counts = work.planned ? workingLabel(work) : progressText(progress);
  const texts = kind => sections.filter(section => section.kind === kind).map(section => helpers.text(section.text)).join('');
  const lead = (kind, title) => texts(kind) ? `<section class="workout-priority strength-${kind}"><h2>${title}</h2>${texts(kind)}</section>` : '';
  const { todo, skipped } = itemProgress(state, items, state.item);
  const place = itemOrder(state, items).indexOf(state.item) + 1;
  const extras = [['technique', 'Technika'], ['adjustment', 'Dostosowanie'], ['notes', 'Uwagi do ćwiczenia']]
    .filter(([key]) => item[key]).map(([key, title]) => details(key, title, helpers.text(item[key]), open)).join('');
  const history = item.exercise ? helpers.history(item) : '';
  const count = itemProgress(state, items, state.item);
  const next = itemOrder(state, items).find(index => index !== state.item && items[index].sets && itemProgress(state, items, index).todo);
  const exercise = `<section class="block workout-current" aria-labelledby="strength-current">
   <div><p class="eyebrow">Pozycja ${place} z ${items.length}</p><h2 id="strength-current" tabindex="-1">${esc(item.title)} ${item.sets ? `<small>${count.done}/${count.total}</small>` : ''}</h2></div>
   ${item.sets && helpers.recent ? helpers.recent(item) : ''}
   ${history ? details('exercise-history', 'Ostatnio · historia ćwiczenia', `<div id="strength-history" class="strength-history">${history}</div>`, open) : ''}
   ${item.type === 'sets' ? setPanel(item, state, errors, helpers) : blockPanel(item, state, helpers)}

   ${!todo && next != null ? button('item', `Następne: ${esc(items[next].title)}`, { value: next }) : ''}
   ${extras}
   ${item.sets?.some(set => set.type !== 'warmup') ? button('add', '+ Dodaj serię') : ''}
   ${state.removed?.item === state.item ? button('restore', 'Cofnij usunięcie serii') : ''}
   ${positions(item) > 1 && todo ? button('skip-item', 'Pomiń pozostałe serie ćwiczenia') : ''}
   ${positions(item) > 1 && skipped ? button('restore-item', 'Przywróć pominięte serie') : ''}</section>`;
  const started = state.removed || Object.values(state.extras ?? {}).some(Boolean) || done || progress.sets.skipped || progress.blocks.skipped || state.order || state.note || Object.keys(state.sets).length;
  return `<article class="workout strength">
   <header class="workout-heading"><p class="eyebrow">Trening siłowy · ${helpers.date(plan.plan_date)}</p>
    <h1 id="strength-title" tabindex="-1">${esc(plan.title || 'Zaplanowany trening')}</h1>
    <a class="workout-link plain" href="${esc(back)}">Wróć do pełnego planu</a>
    ${lead('goal', 'Cel')}${lead('priority', 'Priorytet')}
    <div class="workout-progress"><label for="strength-progress">${counts}</label>
     <progress id="strength-progress" value="${done}" max="${total}"></progress></div>
    <p class="strength-state" data-saved="${Boolean(save?.done)}">${save?.done ? helpers.demo ? 'Zapisano w demo · symulacja' : 'Zapisany na koncie' : save?.pending ? 'Szkic lokalny, zapis niepotwierdzony' : 'Szkic lokalny, niezapisany na koncie'}</p></header>
   ${save?.done ? `<section class="notice saved" id="strength-saved" tabindex="-1"><p>Serie są zapisane${save.session ? `: ${esc(describe(save.session))}` : ''}. Status jednostki w planie się nie zmienił. ${esc(helpers.planStatus ?? '')}</p>
    <a class="workout-link primary" href="#session/${encodeURIComponent(helpers.savedRow?.key ?? save.target)}">Pokaż zapisany trening w Dzienniku</a>
    ${helpers.savedRow?.status === 'partial' ? '<p>Częściowe wykonanie jest w Dzienniku. Porównanie obejmuje pełne wykonania.</p>' :
      [...new Set(helpers.savedRow?.sets.map(set => set.exercise_name))].map(name => button('analysis', `Postępy · ${esc(name)}`, { value: name })).join('')}
    </section>` : ''}
   ${previousDrafts(state.previous)}
   ${!progress.todo && !save?.done && !locked ? `<p class="notice" id="strength-finished" tabindex="-1">Wszystkie pozycje mają oznaczenie. ${saving ? 'Otwórz podsumowanie i zapisz trening.' : 'Skopiuj podsumowanie i zatwierdź raport. Status treningu zmieni dopiero raport.'}</p>` : ''}
   ${summary || save?.done || locked ? summaryView(plan, items, state, persisted, saving, helpers.demo) : `<div class="strength-side">${itemList(state, items, reordering, exercise)}
    ${button('summary', 'Zakończ trening', { primary: !progress.todo })}
    ${helpers.parameters(sections)}${helpers.notes(sections.filter(section => !['goal', 'exercise'].includes(section.kind)))}
    ${storageNote(persisted, saving, helpers.demo)}${started ? button('reset', 'Wyczyść szkic tej jednostki') : ''}</div>`}
  </article>`;
}
