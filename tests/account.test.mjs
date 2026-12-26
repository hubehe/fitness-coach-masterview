import test from 'node:test';
import assert from 'node:assert/strict';
import { accountView, passwordFailure, passwordProblem, signInFailure } from '../assets/v3-account.js';
import { createDashboard } from '../assets/v3-state.js';

const history = { sessions: [], activities: [], daily: [], sets: [], runs: [], imports: [] };
const session = (id, extra = {}) => ({ user: { id, email: `${id}@example.com` }, access_token: `synthetic-${id}`, ...extra });

function setup(answer) {
  const c = { answer, time: 1000, status: 200, suspended: 0, accounts: [] };
  c.app = createDashboard({
    auth: {
      getSession: async () => c.answer,
      onAuthStateChange: fn => { c.emit = fn; },
      signOut: async () => ({}),
    },
    now: () => c.time,
    request: async endpoint => new Response(JSON.stringify(endpoint.includes('-v3') ? {} : history), { status: c.status }),
    demoData: () => ({ data: history, meta: {} }), reset() {}, render() {},
    setWorkoutAccount: id => c.accounts.push(id), suspendWorkout: () => c.suspended++,
  });
  return c;
}

test('okno konta nie pokazuje logowania osobie zalogowanej', () => {
  for (const phase of ['loading', 'ready', 'refreshing', 'stale', 'error']) {
    assert.equal(accountView({ phase, signedIn: true, data: phase === 'ready' ? {} : null }).view, 'account', phase);
  }
  assert.match(accountView({ phase: 'error', signedIn: true }).status, /nie udało się pobrać/);
});

test('demo, brak sesji i wygaśnięcie mają różne opisy', () => {
  const views = [{ phase: 'demo' }, { phase: 'signedOut' }, { phase: 'authError', expired: true }, { phase: 'authError' }].map(accountView);
  assert(views.every(view => view.view === 'signIn'));
  assert.equal(new Set(views.map(view => view.status)).size, 4);
  assert.match(views[0].status, /demo/);
  assert.match(views[2].status, /wygasła/);
});

test('błąd logowania rozróżnia hasło, połączenie i limit prób', () => {
  assert.match(signInFailure({ code: 'invalid_credentials', status: 400 }, 'password'), /Nieprawidłowy adres lub hasło/);
  assert.match(signInFailure({ name: 'AuthRetryableFetchError', status: 0 }, 'password'), /Brak połączenia/);
  assert.match(signInFailure(new TypeError('network'), 'send'), /Brak połączenia/);
  assert.match(signInFailure({ status: 429 }, 'send'), /Zbyt wiele prób/);
  assert.match(signInFailure({ status: 403 }, 'code'), /Kod/);
  assert.match(signInFailure(true, 'password'), /Nie udało się zalogować/);
});

test('zmiana hasła sprawdza długość i powtórzenie', () => {
  assert.match(passwordProblem('123456789', '123456789'), /10 znaków/);
  assert.match(passwordProblem('1234567890', '1234567891'), /różnią/);
  assert.equal(passwordProblem('1234567890', '1234567890'), '');
});

test('nieudana zmiana hasła nie zgaduje wyniku po zerwaniu połączenia', () => {
  assert.match(passwordFailure(new TypeError('network')), /Nie wiadomo/);
  assert.match(passwordFailure({ code: 'same_password' }), /bez zmian.*różnić/);
  assert.match(passwordFailure({ code: 'reauthentication_needed' }), /zaloguj ponownie/);
  assert.match(passwordFailure({ code: 'inny' }), /^Hasło bez zmian/);
});

test('wygaśnięcie jest oznaczone, a adres konta znika razem z danymi', async () => {
  const c = setup({ data: { session: session('a', { expires_at: 10 }) } });
  await c.app.start();
  assert.equal(c.app.state.email, 'a@example.com');
  assert.equal(c.app.account, 'a');
  c.time = 10_001;
  c.answer = { error: true };
  await c.app.load();
  assert.equal(c.app.state.phase, 'authError');
  assert.equal(c.app.state.expired, true);
  assert.equal(c.app.state.email, null);
  assert.equal(c.app.account, null);
  assert.equal(c.suspended > 0, true);
  await c.app.load(session('a'));
  assert.equal(c.app.state.expired, false);
  assert.equal(c.accounts.includes(null), false);
});

test('niepotwierdzona sesja i zwykłe wylogowanie nie są wygaśnięciem', async () => {
  const c = setup({ error: true });
  await c.app.start();
  assert.deepEqual([c.app.state.phase, c.app.state.expired], ['authError', false]);
  await c.app.load(session('a'));
  c.emit('SIGNED_OUT', null);
  assert.deepEqual([c.app.state.phase, c.app.state.expired, c.app.state.email], ['signedOut', false, null]);
  await c.app.load(session('b'));
  await c.app.logout();
  assert.deepEqual([c.app.state.phase, c.app.state.expired], ['signedOut', false]);
});
