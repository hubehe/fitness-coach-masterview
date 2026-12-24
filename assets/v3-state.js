// Dane żyją tylko w tej instancji aplikacji. Każde pobranie ma własny zakres
// ważności, wspólny dla obu źródeł, szczegółów FIT i zapisów preferencji.
export function createDashboard({ auth, request, demoData, reset, render, now = Date.now }) {
  const empty = { data: null, meta: null, fetchedAt: null, partial: false, stale: false };
  const state = { phase: 'checking', signedIn: false, ...empty };
  let session = null;
  let scope = new AbortController();
  let expiryTimer;
  let signingOut = false;

  function invalidate() {
    scope.abort();
    scope = new AbortController();
  }

  function show(phase) {
    state.phase = phase;
    state.signedIn = !!session;
    render();
  }

  function clear() {
    Object.assign(state, empty);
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
    session = null;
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
      unavailable();
      throw new Error();
    }
    if (!response.ok) throw Object.assign(new Error(), { status: response.status });
    const body = await response.json();
    if (!current(signal) || !body || typeof body !== 'object' || Array.isArray(body) || body.error) {
      throw new Error();
    }
    return body;
  }

  async function load(confirmedSession) {
    if (signingOut) return;
    const checkSession = confirmedSession === undefined;
    if (checkSession && (!session || expired())) leave('checking');
    else invalidate();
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
    if (session.expires_at != null) {
      expiryTimer = setTimeout(() => {
        if (expired()) leave('authError');
      }, session.expires_at * 1000 - now());
    }

    if (changed || !checkSession) show(state.data ? 'refreshing' : 'loading');
    const [basic, extra] = await Promise.allSettled([
      api('fitness-dashboard/api'), api('fitness-dashboard-v3/api'),
    ]);
    if (!current(signal)) return;
    if (basic.status === 'rejected') {
      const error = basic.reason;
      const transient = error instanceof TypeError || error.name === 'TimeoutError' ||
        error.status === 408 || error.status === 429 || error.status >= 500;
      if (transient && state.fetchedAt !== null) {
        state.stale = true;
        return show('stale');
      }
      return unavailable();
    }
    const fields = ['sessions', 'activities', 'daily', 'sets', 'runs', 'imports'];
    if (!fields.some(k => Array.isArray(basic.value[k])) ||
        fields.some(k => basic.value[k] != null && !Array.isArray(basic.value[k]))) {
      return unavailable();
    }
    state.data = basic.value;
    state.stale = false;
    state.partial = extra.status === 'rejected' ||
      ['metadata', 'fit', 'summaries', 'favorites'].some(k => extra.value[k] != null && !Array.isArray(extra.value[k]));
    state.meta = state.partial ? {} : extra.value;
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

  return { state, start, demo, load, logout, api, current, get signal() { return scope.signal; } };
}
