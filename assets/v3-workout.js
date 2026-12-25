const workoutKinds = new Set(['easy', 'tempo', 'intervals', 'recovery', 'acceleration', 'sprints', 'cod', 'test']);
const storageKey = 'aph-workout-progress-v1';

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

export function createWorkoutProgress(getStorage = () => globalThis.sessionStorage) {
  let account = null;
  function read() {
    try { return JSON.parse(getStorage().getItem(storageKey)); }
    catch { return null; }
  }
  function write(value) {
    try {
      if (value) getStorage().setItem(storageKey, JSON.stringify(value));
      else getStorage().removeItem(storageKey);
    } catch { /* Postęp pozostaje dostępny w pamięci aplikacji. */ }
  }

  function setAccount(id) {
    if (id && account?.id === id) return;
    if (account || !id) write(null);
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

  async function open(plan, total, isCurrent = () => true) {
    const current = account;
    if (!current || total < 1) return null;
    const [owner, unit, version] = await Promise.all([
      current.ready,
      fingerprint(JSON.stringify(['unit', plan.plan_date, String(plan.slot)])),
      fingerprint(JSON.stringify(['instructions', plan.instructions])),
    ]);
    if (account !== current || !isCurrent()) return null;
    // W niezabezpieczonym kontekście Web Crypto może być niedostępne.
    // Tymczasowy wpis jest wtedy powiązany z jednostką z bieżącego pobrania.
    const durable = owner && unit && version;
    const units = durable ? current.units : current.temporary;
    const key = durable ? unit : plan;
    let record = units.get(key);
    if (!record || record.version !== version) {
      record = { version, ...initialProgress() };
      units.set(key, record);
      save();
    }

    function save() {
      if (!durable) return;
      const progress = [...units].filter(([, value]) => value?.active || value?.done?.length);
      write(progress.length ? { owner, units: Object.fromEntries(progress) } : null);
    }

    return {
      get state() {
        return account === current && units.get(key) === record ? restoreProgress(record, total) : initialProgress();
      },
      update(action, index) {
        if (account !== current || units.get(key) !== record) return;
        Object.assign(record, updateWorkout(restoreProgress(record, total), total, action, index));
        save();
      },
    };
  }

  return { setAccount, open };
}
