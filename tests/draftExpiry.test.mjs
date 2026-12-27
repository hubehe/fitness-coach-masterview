import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashboard } from '../assets/v3-state.js';
import { createWorkoutProgress } from '../assets/v3-workout.js';
import { createStrengthDrafts, strengthItems } from '../assets/v3-strength.js';
import { parsePrescription } from '../assets/v3-prescription.js';

const plan = Object.freeze({
  plan_date: '2026-12-27', slot: 1, kind: 'lower', status: 'planned',
  instructions: '[APH PLAN V1]\n[ĆWICZENIE]\nBack Squat\nSerie: 3 × 4\nCiężar: 70 kg',
});
const items = strengthItems({ plan, status: 'pending' }, parsePrescription(plan.instructions));
// Odnowiona sesja nie ma terminu, aby zegar wygaśnięcia nie przedłużał testów.
let tokens = 0;
const session = (id, expires) => ({ user: { id }, access_token: `synthetic-${++tokens}`, expires_at: expires });

async function fixture({ blocked = false } = {}) {
  const contents = new Map();
  const storage = () => {
    if (blocked) throw new Error('Zablokowany zapis');
    return {
      getItem: key => contents.get(key) ?? null,
      setItem: (key, value) => contents.set(key, value),
      removeItem: key => contents.delete(key),
    };
  };
  const f = { contents, time: 1000, status: 200, answer: { data: { session: session('a', 10) } } };
  let listener;
  function start() {
    f.strength = createStrengthDrafts(storage);
    f.stages = createWorkoutProgress(storage);
    const stores = [f.strength, f.stages];
    f.dashboard = createDashboard({
      auth: {
        getSession: async () => f.answer,
        signOut: async () => ({}),
        onAuthStateChange: callback => { listener = callback; },
      },
      request: async endpoint => new Response(JSON.stringify(endpoint.includes('-v3')
        ? { metadata: [], fit: [], favorites: [], classifications: {}, summaries: [], plan: [plan] }
        : { activities: [], sessions: [], sets: [], runs: [], imports: [], daily: [] }), { status: f.status }),
      reset() {}, render() {}, now: () => f.time,
      setWorkoutAccount: id => stores.forEach(store => store.setAccount(id)),
      suspendWorkout: () => stores.forEach(store => store.suspend()),
    });
    return f.dashboard.start();
  }
  f.reload = start;
  f.emit = async (event, next) => { listener(event, next); await new Promise(resolve => setTimeout(resolve, 5)); };
  f.open = () => f.strength.open(plan, items);
  f.expire = async () => {
    f.time = 11000;
    await assert.rejects(f.dashboard.api('fitness-dashboard/api'));
    assert.equal(f.dashboard.state.phase, 'authError');
  };
  await start();
  (await f.open()).update('confirm');
  (await f.stages.open(plan, 3)).update('toggle');
  return f;
}
const done = handle => handle.state.sets['0:0']?.status;

test('wygaśnięcie ukrywa szkic, a to samo konto odzyskuje go po odnowieniu sesji', async () => {
  const f = await fixture();
  const old = await f.open();
  await f.expire();
  assert.equal(await f.open(), null);
  assert.equal(await f.strength.find(plan), null);
  assert.equal(done(old), undefined);
  old.update('confirm');
  await f.emit('TOKEN_REFRESHED', session('a'));
  const restored = await f.open();
  assert.equal(done(restored), 'done');
  assert.equal(restored.state.sets['0:1'], undefined);
  assert.deepEqual((await f.stages.open(plan, 3)).state, { active: 1, done: [0] });
});

test('szkic przetrwa wygaśnięcie z błędem połączenia i odświeżeniem strony', async () => {
  const f = await fixture();
  await f.expire();
  f.answer = { data: {}, error: new Error('Brak sieci') };
  await f.dashboard.load();
  assert.equal(f.dashboard.state.phase, 'authError');
  await f.reload();
  assert.equal(await f.open(), null);
  f.answer = { data: { session: session('a') } };
  await f.dashboard.load();
  assert.equal(done(await f.open()), 'done');
});

test('przy zablokowanym zapisie szkic przetrwa wygaśnięcie w pamięci karty', async () => {
  const f = await fixture({ blocked: true });
  await f.expire();
  await f.emit('SIGNED_IN', session('a'));
  assert.equal(done(await f.open()), 'done');
});

test('inne konto po wygaśnięciu usuwa szkic bezpowrotnie, także po odświeżeniu', async () => {
  for (const reload of [false, true]) {
    const f = await fixture();
    await f.expire();
    f.answer = { data: { session: session('b') } };
    if (reload) await f.reload();
    else await f.dashboard.load();
    assert.equal(done(await f.open()), undefined);
    assert.equal(f.contents.size, 0);
    await f.emit('SIGNED_IN', session('a'));
    assert.equal(done(await f.open()), undefined);
  }
});

test('wylogowanie, brak sesji i odmowa dostępu nadal usuwają szkic, także po wygaśnięciu', async () => {
  for (const expired of [false, true]) {
    for (const leave of [
      f => f.dashboard.logout(),
      f => f.emit('SIGNED_OUT', null),
      f => { f.answer = { data: { session: null } }; return f.dashboard.load(); },
      f => { f.status = 403; f.answer = { data: { session: session('a') } }; return f.dashboard.load(); },
    ]) {
      const f = await fixture();
      if (expired) await f.expire();
      await leave(f);
      assert.equal(f.contents.size, 0);
      f.status = 200;
      await f.emit('SIGNED_IN', session('a'));
      assert.equal(done(await f.open()), undefined);
    }
  }
});

test('odrzucone przez serwer logowanie (401) przy zapisie ukrywa szkic, a nie usuwa go', async () => {
  const f = await fixture();
  f.status = 401;
  await assert.rejects(f.dashboard.api('fitness-dashboard/api', { method: 'POST' }), error => error.status === 401);
  assert.equal(await f.open(), null);
  assert.equal(f.dashboard.state.data, null);
  f.status = 200;
  await f.dashboard.load();
  assert.equal(done(await f.open()), 'done');
  f.status = 401;
  await f.dashboard.load();
  f.answer = { data: { session: session('b') } };
  f.status = 200;
  await f.dashboard.load();
  assert.equal(done(await f.open()), undefined);
  assert.equal(f.contents.size, 0);
});
