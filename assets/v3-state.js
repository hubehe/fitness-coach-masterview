import { createArchive } from './v3-archive.js';

const basicCollections = ['sessions', 'activities', 'daily', 'sets', 'runs', 'imports'];
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCollection = value => Array.isArray(value) && value.every(isRecord);

class InvalidResponse extends Error {}

// Plan i podsumowania mogą być niedostępne niezależnie od pozostałych danych v3.
function validSection(rows, error, validate = isCollection) {
  if (error != null && typeof error !== 'boolean' && typeof error !== 'string') return false;
  return validate(rows) || (rows == null && Boolean(error));
}

const validFavorites = value => Array.isArray(value) && value.every(name => typeof name === 'string');
const validClassifications = value => isRecord(value) && Object.values(value).every(kind => typeof kind === 'string');

const planStatuses = new Set(['planned', 'completed', 'partial', 'cancelled', 'rest']);

export function isPlanDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validPlan(rows) {
  return Array.isArray(rows) && rows.every(item =>
    isRecord(item) && planStatuses.has(item.status) && isPlanDate(item.plan_date));
}

export function hasClassificationSources(meta) {
  return isCollection(meta?.metadata) && validClassifications(meta?.classifications);
}

export function classifiedCount(meta, count) {
  return count === 0 && !hasClassificationSources(meta) ? null : count;
}

function readExtensions(meta) {
  if (meta.main_parts != null && !isCollection(meta.main_parts)) {
    meta = { ...meta, main_parts: null, capabilities: { ...meta.capabilities, main_parts: 0 } };
  }
  const valid = {
    metadata: isCollection(meta.metadata),
    fit: isCollection(meta.fit),
    favorites: validFavorites(meta.favorites),
    classifications: validClassifications(meta.classifications),
    summaries: validSection(meta.summaries, meta.summaryError),
    plan: validSection(meta.plan, meta.planError, validPlan),
  };
  if (Object.values(valid).every(Boolean)) return { meta, partial: false };
  const available = { ...meta };
  for (const [field, ok] of Object.entries(valid)) {
    if (!ok) delete available[field];
  }
  if (!valid.plan) delete available.planError;
  if (!valid.summaries) delete available.summaryError;
  return { meta: available, partial: true };
}

export function availablePlan(meta) {
  return meta?.planError || !validPlan(meta?.plan) ? null : meta.plan;
}

export function planForDate(meta, date) {
  const plan = availablePlan(meta);
  if (!plan) return { status: 'unavailable', items: [] };
  const items = plan.filter(item => item.plan_date === date);
  const status = !items.length ? 'empty' : items.every(item => item.status === 'rest') ? 'rest' : 'planned';
  return { status, items };
}

export function canEditPreferences(meta) {
  return validFavorites(meta?.favorites) && validClassifications(meta?.classifications);
}

// Dane żyją tylko w tej instancji aplikacji. Każde pobranie ma własny zakres
// ważności, wspólny dla obu źródeł, szczegółów FIT i zapisów preferencji.
export function createDashboard({ auth, request, demoData, reset, render, setWorkoutAccount = () => {}, suspendWorkout = () => {}, renderHistory = render, now = Date.now }) {
  const empty = { data: null, meta: null, fetchedAt: null, partial: false, stale: false };
  const state = { phase: 'checking', signedIn: false, expired: false, email: null, ...empty };
  let session = null;
  let scope = new AbortController();
  let expiryTimer;
  let signingOut = false;
  let loaded = null;
  const archive = createArchive({
    load: query => api(`fitness-dashboard/api?${query}`),
    changed() { compose(); renderHistory(); },
  });

  // Starsza historia uzupełnia dane podstawowe. Preferencje zmieniane na ekranie zostają.
  function compose() {
    state.data = archive.data(loaded.data);
    if (state.data === loaded.data) return;
    state.meta = { ...state.meta, ...archive.meta(loaded.lists) };
  }

  function invalidate() {
    archive.pause();
    scope.abort();
    scope = new AbortController();
  }

  function show(phase) {
    state.phase = phase;
    state.signedIn = !!session;
    state.email = session?.user.email || null;
    if (session) state.expired = false;
    render();
  }

  function clear() {
    Object.assign(state, empty);
    loaded = null;
    archive.clear();
    reset();
  }

  function unavailable() {
    invalidate();
    clear();
    show('error');
  }

  function leave(phase) {
    invalidate();
    clearTimeout(expiryTimer);
    // Tylko powód do pokazania na ekranie. Nie zmienia zasad dostępu.
    state.expired = phase !== 'signingOut' && (state.expired || expired());
    session = null;
    // Wygaśnięcie lub brak potwierdzenia sesji ukrywa lokalny szkic do ponownego logowania.
    if (phase === 'checking' || phase === 'authError') suspendWorkout();
    else setWorkoutAccount(null);
    clear();
    show(phase);
  }

  function expired() {
    return session?.expires_at != null && session.expires_at * 1000 <= now();
  }

  function current(signal) {
    if (signal.aborted) return false;
    if (expired()) {
      leave('authError');
      return false;
    }
    return true;
  }

  // Odmowa dostępu unieważnia widok od razu, nawet gdy drugie API jeszcze odpowiada.
  async function api(endpoint, options = {}) {
    const { signal } = scope;
    if (!session || !current(signal)) throw new Error();
    const response = await request(endpoint, session.access_token, { ...options, signal });
    if (!current(signal)) throw new Error();
    if (response.status === 401 || response.status === 403) {
      // Wygasłe logowanie ukrywa szkice do powrotu tego samego konta. Odebrany dostęp je usuwa.
      if (response.status === 401) suspendWorkout();
      else setWorkoutAccount(null);
      unavailable();
      throw Object.assign(new Error(), { status: response.status });
    }
    if (!response.ok) {
      // Odmowa zapisu mówi, co się nie zgadza. Przy odczycie wystarcza status.
      const refusal = options.method === 'POST' ? await response.json().catch(() => null) : null;
      if (!current(signal)) throw new Error();
      throw Object.assign(new Error(), { status: response.status, body: refusal });
    }
    const body = await response.json();
    if (!current(signal)) throw new Error();
    if (!isRecord(body) || body.error) throw new InvalidResponse();
    return body;
  }

  async function loadHistory() {
    const history = await api('fitness-dashboard/api');
    if (!basicCollections.every(key => isCollection(history[key]))) throw new InvalidResponse();
    return history;
  }

  async function load(confirmedSession) {
    if (signingOut) return;
    const checkSession = confirmedSession === undefined;
    if (checkSession && (!session || expired())) {
      leave('checking');
    } else invalidate();
    const { signal } = scope;
    if (checkSession) {
      if (session) show(state.data ? 'refreshing' : 'loading');
      try {
        const { data, error } = await auth.getSession();
        if (signal.aborted) return;
        if (error) return leave('authError');
        confirmedSession = data.session;
      } catch {
        if (!signal.aborted) leave('authError');
        return;
      }
    }
    if (!confirmedSession) return leave('signedOut');
    if (!confirmedSession.access_token || !confirmedSession.user?.id) return leave('authError');
    const changed = session?.user.id !== confirmedSession.user.id;
    if (changed) clear();
    session = confirmedSession;
    clearTimeout(expiryTimer);
    if (!current(signal)) return;
    setWorkoutAccount(session.user.id);
    if (session.expires_at != null) {
      expiryTimer = setTimeout(() => {
        if (expired()) leave('authError');
      }, session.expires_at * 1000 - now());
    }

    if (changed || !checkSession) show(state.data ? 'refreshing' : 'loading');
    const [basic, extra] = await Promise.allSettled([
      loadHistory(), api('fitness-dashboard-v3/api'),
    ]);
    if (!current(signal)) return;
    if (basic.status === 'rejected') {
      const error = basic.reason;
      const invalid = error instanceof InvalidResponse || error instanceof SyntaxError;
      const transient = error instanceof TypeError || error.name === 'TimeoutError' ||
        error.status === 408 || error.status === 429 || error.status >= 500;
      if ((invalid || transient) && state.fetchedAt !== null) {
        state.stale = true;
        archive.resume(false);
        return show('stale');
      }
      return unavailable();
    }
    state.stale = false;
    const extensions = extra.status === 'fulfilled' ? readExtensions(extra.value) : { meta: {}, partial: true };
    const { metadata, fit } = extensions.meta;
    state.meta = extensions.meta.capabilities?.run_history === 1 ?
      { ...extensions.meta, initialRunSessions: new Set((metadata ?? []).map(row => String(row.id))) } : extensions.meta;
    loaded = { data: basic.value, lists: { ...(metadata && { metadata }), ...(fit && { fit }) } };
    archive.resume(true, basic.value.capabilities?.history === 1);
    compose();
    state.partial = extensions.partial;
    state.fetchedAt = now();
    show('ready');
  }

  function start() {
    auth.onAuthStateChange((event, next) => {
      // getSession obsługuje start. Nie czekaj na Supabase wewnątrz jego callbacku.
      if (event === 'INITIAL_SESSION' || signingOut) return;
      if (event === 'SIGNED_OUT' || !next) return leave('signedOut');
      if (state.phase === 'logoutError') return;
      if (next.access_token !== session?.access_token || next.user?.id !== session?.user.id) {
        void load(next);
      }
    });
    return load();
  }

  function demo() {
    if (state.phase !== 'signedOut') return;
    invalidate();
    Object.assign(state, demoData());
    show('demo');
  }

  async function logout() {
    if (signingOut) return;
    signingOut = true;
    leave('signingOut');
    try {
      const { error } = await auth.signOut();
      show(error ? 'logoutError' : 'signedOut');
    } catch {
      show('logoutError');
    } finally {
      signingOut = false;
    }
  }

  return { state, history: archive, start, demo, load, logout, api, current, get signal() { return scope.signal; }, get account() { return session?.user.id ?? null; } };
}
