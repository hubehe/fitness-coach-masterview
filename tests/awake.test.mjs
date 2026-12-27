import assert from 'node:assert/strict';
import test from 'node:test';
import { awakeText, createAwake } from '../assets/v3-awake.js';

const settled = () => new Promise(done => setTimeout(done, 0));

function phone({ refuse = false } = {}) {
  const locks = [], device = { visible: true, refuse, gate: null, requests: 0 };
  const wakeLock = {
    async request(kind) {
      assert.equal(kind, 'screen');
      device.requests++;
      await device.gate;
      if (device.refuse || !device.visible) throw Object.assign(new Error(), { name: 'NotAllowedError' });
      const target = new EventTarget();
      target.released = false;
      target.release = async () => { if (!target.released) { target.released = true; target.dispatchEvent(new Event('release')); } };
      locks.push(target);
      return target;
    },
  };
  const awake = createAwake({ wakeLock, isVisible: () => device.visible, changed() {} });
  return { awake, device, held: () => locks.filter(lock => !lock.released), system: () => Promise.all(locks.map(lock => lock.release())) };
}

test('włączenie i wyłączenie odpowiadają blokadzie w przeglądarce', async () => {
  const { awake, held } = phone();
  assert.deepEqual(awake.state, { active: false, note: '' });
  awake.toggle();
  assert.deepEqual(awake.state, { active: false, note: 'pending' });
  await settled();
  assert.equal(awake.state.active, true);
  assert.equal(held().length, 1);
  awake.toggle();
  await settled();
  assert.deepEqual(awake.state, { active: false, note: '' });
  assert.equal(held().length, 0);
});

test('wyjście z treningu przed odpowiedzią przeglądarki nie zostawia blokady', async () => {
  const { awake, device, held } = phone();
  let go;
  device.gate = new Promise(resolve => { go = resolve; });
  awake.toggle();
  awake.off();
  go();
  await settled();
  assert.equal(held().length, 0);
  assert.equal(awake.state.active, false);
});

test('szybkie wyłączenie i ponowne włączenie daje jedną blokadę', async () => {
  const { awake, held } = phone();
  awake.toggle(); awake.toggle(); awake.toggle();
  await settled();
  assert.equal(held().length, 1);
  assert.equal(awake.state.active, true);
});

test('wyjście do innej aplikacji wstrzymuje, a powrót włącza ponownie', async () => {
  const { awake, device, held, system } = phone();
  awake.toggle();
  await settled();
  device.visible = false;
  await system();
  assert.deepEqual(awake.state, { active: false, note: 'waiting' });
  awake.returned();
  await settled();
  assert.equal(device.requests, 1);
  device.visible = true;
  awake.returned();
  await settled();
  assert.equal(awake.state.active, true);
  assert.equal(held().length, 1);
});

test('zwolnienie przez telefon na widocznej stronie nie wraca samo', async () => {
  const { awake, device, system } = phone();
  awake.toggle();
  await settled();
  await system();
  assert.deepEqual(awake.state, { active: false, note: 'lost' });
  awake.returned();
  await settled();
  assert.equal(device.requests, 1);
  awake.toggle();
  await settled();
  assert.equal(awake.state.active, true);
});

test('odmowa jest nazwana i można spróbować ponownie', async () => {
  const { awake, device } = phone({ refuse: true });
  awake.toggle();
  await settled();
  assert.deepEqual(awake.state, { active: false, note: 'denied' });
  assert.match(awakeText(awake.state), /nie pozwoliło/);
  device.refuse = false;
  awake.toggle();
  await settled();
  assert.match(awakeText(awake.state), /^Włączone/);
});

test('brak obsługi jest rozpoznany, a wyłączenie bezpieczne', () => {
  const awake = createAwake({ wakeLock: undefined, isVisible: () => true, changed() {} });
  assert.equal(awake.supported, false);
  assert.doesNotThrow(() => awake.off());
});
