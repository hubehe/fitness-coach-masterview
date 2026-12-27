const workoutKinds = new Set(['easy', 'tempo', 'intervals', 'recovery', 'acceleration', 'sprints', 'cod', 'test']);

export function workoutStages(entry, prescription) {
  if (entry?.status !== 'pending' || !workoutKinds.has(entry.plan.kind) || prescription?.format !== 'v1') return [];
  return prescription.sections.filter(section => section.kind === 'stage');
}

export function workoutStagePreview(text) {
  return text.split('\n').find(line => line.trim())?.trim() ?? '';
}

export function workoutParameterView(sections) {
  const parameters = sections.filter(section => section.kind === 'parameters');
  if (!parameters.length) return null;
  return parameters.length === 1
    ? { contextual: false, sections: parameters }
    : { contextual: true, sections };
}

const initialProgress = () => ({ active: 0, done: [] });
const validIndex = (index, total) => Number.isInteger(index) && index >= 0 && index < total;

function restoreProgress(value, total) {
  return {
    active: validIndex(value?.active, total) ? value.active : 0,
    done: Array.isArray(value?.done) ? [...new Set(value.done.filter(index => validIndex(index, total)))] : [],
  };
}

export function updateWorkout(progress, total, action, index = progress.active) {
  if (action === 'reset') return initialProgress();
  if (!validIndex(index, total)) return progress;
  if (action === 'select') return { ...progress, active: index };
  if (action !== 'toggle') return progress;
  if (progress.done.includes(index)) {
    return { active: index, done: progress.done.filter(item => item !== index) };
  }
  const done = [...progress.done, index];
  const active = Array.from({ length: total - 1 }, (_, step) => (index + step + 1) % total)
    .find(next => !done.includes(next)) ?? index;
  return { active, done };
}

async function fingerprint(value) {
  try {
    const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

const instructionVersion = plan => fingerprint(JSON.stringify(['instructions', plan.instructions]));

// Sam odczyt. Rozpoczęty szkic ma oznaczenia lub wyniki w bieżącej wersji instrukcji.
export async function isWorkoutStarted(store, plan) {
  const [record, version] = await Promise.all([store.find(plan), instructionVersion(plan)]);
  return Boolean(version && record?.version === version && !record.save?.done && (record.report || record.done?.length || record.save?.pending));
}

// Trening, którego serie z bieżącej wersji instrukcji są już zapisane na koncie.
export async function savedWorkout(store, plan) {
  const [record, version] = await Promise.all([store.find(plan), instructionVersion(plan)]);
  return version && record?.version === version && record.save?.done ? record.save.target : null;
}

// Lokalny zapis przypisany do konta, jednostki i wersji instrukcji.
export function createUnitStore({
  storageKey, initial, restore, update, started, derive = () => ({}), revise = () => ({}),
}, getStorage = () => globalThis.sessionStorage) {
  let account = null;
  let suspended = null;
  let persisted = true;
  function read() {
    try { return JSON.parse(getStorage().getItem(storageKey)); }
    catch { return null; }
  }
  function write(value) {
    try {
      if (value) getStorage().setItem(storageKey, JSON.stringify(value));
      else getStorage().removeItem(storageKey);
      persisted = true;
    } catch {
      // Postęp pozostaje dostępny w pamięci aplikacji.
      persisted = false;
    }
  }

  function setAccount(id) {
    if (id && account?.id === id) return;
    if (id && suspended?.id === id) {
      account = suspended;
      suspended = null;
      return;
    }
    if (account || suspended || !id) write(null);
    suspended = null;
    account = id ? { id, units: new Map(), temporary: new WeakMap() } : null;
    if (!account) return;
    const current = account;
    current.ready = fingerprint(JSON.stringify(['account', id])).then(owner => {
      if (account !== current || !owner) return null;
      const saved = read();
      if (saved?.owner === owner && saved.units && typeof saved.units === 'object' && !Array.isArray(saved.units)) {
        current.units = new Map(Object.entries(saved.units));
      } else {
        write(null);
      }
      return owner;
    });
  }

  // Niepotwierdzone logowanie zamyka dostęp do zapisu. Odzyska go tylko to samo konto,
  // a każde inne konto lub wylogowanie usunie zapis.
  function suspend() {
    if (!account) return;
    suspended = account;
    account = null;
  }

  const unitKey = plan => fingerprint(JSON.stringify(['unit', plan.plan_date, String(plan.slot)]));

  async function open(plan, shape, isCurrent = () => true) {
    const current = account;
    if (!current) return null;
    const [owner, unit, version] = await Promise.all([
      current.ready,
      unitKey(plan),
      instructionVersion(plan),
    ]);
    if (account !== current || !isCurrent()) return null;
    // W niezabezpieczonym kontekście Web Crypto może być niedostępne.
    // Tymczasowy wpis jest wtedy powiązany z jednostką z bieżącego pobrania.
    const durable = owner && unit && version;
    const units = durable ? current.units : current.temporary;
    const key = durable ? unit : plan;
    let record = units.get(key);
    if (!record || record.version !== version) {
      record = { version, ...initial(), ...revise(record) };
      units.set(key, record);
      save();
    }

    function save() {
      if (!durable) return;
      const progress = [...units].filter(([, value]) => started(value));
      write(progress.length ? { owner, units: Object.fromEntries(progress) } : null);
    }

    return {
      get state() {
        return account === current && units.get(key) === record ? restore(record, shape) : initial();
      },
      get persisted() { return Boolean(durable) && persisted; },
      update(action, value) {
        if (account !== current || units.get(key) !== record) return;
        const state = update(restore(record, shape), shape, action, value);
        Object.assign(record, state, derive(plan, shape, state));
        save();
      },
    };
  }

  // Odczyt zapisu bez planu, np. gdy jednostka nie jest już dostępna.
  async function find(plan) {
    const current = account;
    if (!current) return null;
    const [, unit] = await Promise.all([current.ready, unitKey(plan)]);
    return account === current ? current.units.get(unit) ?? null : null;
  }

  return { setAccount, suspend, open, find };
}

export const createWorkoutProgress = getStorage => createUnitStore({
  storageKey: 'aph-workout-progress-v1',
  initial: initialProgress,
  restore: restoreProgress,
  update: updateWorkout,
  started: record => record?.active || record?.done?.length,
}, getStorage);
