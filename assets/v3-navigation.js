// Miejsca wejścia żyją tylko w pamięci karty. W historii przeglądarki zostaje sam numer wpisu.
const isSession = hash => hash.startsWith('#session/');

export function createNavigation(history, location, createRun = () => Math.random().toString(36).slice(2)) {
  let run = createRun();
  let lastId = 0;
  let current = null;
  let moving = false;
  const entries = new Map();

  function readState() {
    const saved = history.state?.aph;
    return Number.isInteger(saved?.position) ? saved : null;
  }

  function writeState(entry) {
    history.replaceState({ ...history.state, aph: { run, id: entry.id, position: entry.position } }, '');
  }

  // Dopasowuje wpis do adresu. leave zapisuje opuszczany widok, zanim zastąpi go nowy.
  function sync(leave = () => null) {
    const saved = readState();
    const known = saved?.run === run ? entries.get(saved.id) : null;
    if (current && (known === current || (!saved && location.hash === current.hash))) {
      if (!saved) writeState(current);
      current.hash = location.hash;
      return { entry: current, arrival: null };
    }
    moving = false;
    const previous = current;
    if (previous) previous.view = leave(previous) ?? previous.view;
    if (known) {
      current = known;
      return { entry: current, arrival: 'return' };
    }
    // Wpis bez numeru to nowe przejście. Obcy numer pochodzi sprzed odświeżenia lub zmiany konta.
    const opened = !saved && previous;
    const position = opened ? previous.position + 1 : saved?.position ?? 0;
    if (opened) {
      for (const entry of entries.values()) if (entry.position >= position) entries.delete(entry.id);
    }
    current = { id: ++lastId, position, hash: location.hash, source: opened ? previous.id : null, opened: opened ? previous.view : null, view: null };
    entries.set(current.id, current);
    writeState(current);
    return { entry: current, arrival: previous ? 'new' : 'start' };
  }

  // Ekran, z którego otwarto szczegóły. anchor to miejsce tego wejścia, także gdy ekran później się zmienił.
  function origin() {
    let entry = current;
    let source = entries.get(entry?.source);
    while (source && isSession(source.hash)) {
      entry = source;
      source = entries.get(entry.source);
    }
    return source?.view ? { hash: source.hash, position: source.position, view: source.view, anchor: entry.opened?.anchor ?? null } : null;
  }

  // Powrót cofa historię, aby kolejne Wstecz nie otwierało zamkniętych szczegółów.
  // Bez znanego miejsca wejścia zastępuje bieżący wpis.
  function back(fallback) {
    if (moving) return true;
    const source = origin();
    if (source) {
      moving = true;
      history.go(source.position - current.position);
      return true;
    }
    history.replaceState({ aph: { run, id: null, position: current?.position ?? 0 } }, '', fallback);
    return false;
  }

  // Cofa do poprzedniego wpisu tylko wtedy, gdy to z niego otwarto bieżący ekran.
  function backTo(matches) {
    if (moving) return true;
    const source = entries.get(current?.source);
    if (!source || source.position !== current.position - 1 || !matches(source.hash)) return false;
    moving = true;
    history.go(-1);
    return true;
  }

  // Przejście między wpisami o tym samym adresie nie wywołuje hashchange.
  function movedSilently() {
    const saved = readState();
    return Boolean(current && saved && location.hash === current.hash && (saved.run !== run || saved.id !== current.id));
  }

  function reset() {
    run = createRun();
    current = null;
    moving = false;
    entries.clear();
  }

  return { sync, origin, back, backTo, movedSilently, reset };
}

const labels = {
  overview: 'Wróć do ekranu Dziś',
  training: 'Wróć do Dziennika',
  planner: 'Wróć do planu',
  running: 'Wróć do biegania',
  speed: 'Wróć do szybkości',
  strength: 'Wróć do siły i mocy',
  recovery: 'Wróć do regeneracji',
  analytics: 'Wróć do analityki',
  referee: 'Wróć do meczów',
};

export function returnLabel({ view, anchor } = {}) {
  // Przy jedynym dopasowaniu wyszukiwania widać inne ćwiczenie niż zatwierdzone.
  const exercise = view?.page === 'strength' && (view.settings?.shown || view.settings?.exercise);
  if (exercise && anchor?.region === exercise) return `Wróć do historii ćwiczenia: ${exercise}`;
  return labels[view?.page] ?? labels.training;
}

// Ta sama sesja może mieć kilka linków, więc liczy się też sekcja i kolejność w niej.
export function findAnchor(anchor, links) {
  if (!anchor) return null;
  const same = links.filter(link => link.href === anchor.href && link.region === anchor.region);
  return same[Math.min(anchor.index, same.length - 1)] ?? null;
}

// Element wraca na swoją wysokość, ale zawsze mieści się w oknie, także po obrocie telefonu.
export function anchorScroll({ scroll, top, height, savedTop, viewport }) {
  return scroll + top - Math.max(0, Math.min(savedTop, viewport - height));
}
