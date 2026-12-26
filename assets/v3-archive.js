import { day } from './v3-model.js';

// Pełna historia zakresu dat, pobierana częściami od najnowszych dni. Zakres sięga zawsze do dzisiaj,
// więc o kompletności rozstrzyga jedna data początkowa.
export const earliest = '2000-01-01';
const lists = ['sessions', 'activities', 'sets', 'runs'];
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');

function validPart(part) {
  const history = part?.history;
  return isRecord(history) && isDate(history.covered?.from) && (history.next === null || typeof history.next === 'string') &&
    isRecord(history.sources) && lists.every(key => Array.isArray(part[key]) && part[key].every(isRecord) && history.sources[key] === true);
}

// Pierwsze źródło jest najnowsze. Sesja pochodzi w całości z jednego źródła, razem ze wszystkimi seriami.
export function mergeHistory(sources) {
  const merged = Object.fromEntries(lists.map(key => [key, []]));
  const owned = new Set(), recorded = new Set(), orphans = [];
  for (const source of sources) {
    const own = new Set(source.sessions.map(({ id }) => String(id)));
    merged.sessions.push(...source.sessions.filter(({ id }) => !owned.has(String(id))));
    for (const key of ['sets', 'runs']) {
      for (const row of source[key]) {
        const id = String(row.session_id);
        if (!own.has(id)) orphans.push([key, row]);
        else if (!owned.has(id)) merged[key].push(row);
      }
    }
    for (const id of own) owned.add(id);
    const added = source.activities.map(row => [row, [row.garmin_activity_id, ...(row.segments ?? []).map(part => part.garmin_activity_id)].map(String)])
      .filter(([, ids]) => !ids.some(id => recorded.has(id)));
    for (const [row, ids] of added) {
      merged.activities.push(row);
      for (const id of ids) recorded.add(id);
    }
  }
  for (const [key, row] of orphans) if (!owned.has(String(row.session_id))) merged[key].push(row);
  return merged;
}

function firstById(sources, id) {
  const rows = new Map();
  for (const row of sources.flat()) if (!rows.has(String(row[id]))) rows.set(String(row[id]), row);
  return [...rows.values()];
}

const blank = () => ({ parts: [], from: null, to: null, cursor: null, partTo: null });

export function createArchive({ load, changed, today = day }) {
  let supported = false, paused = true, status = 'idle', wanted = null, failed = null, run = 0;
  let fresh = blank(), old = null;

  const covers = from => fresh.from !== null && fresh.from <= from;
  // Po odświeżeniu wraca co najmniej to, co było już pobrane.
  const goal = () => old?.from && old.from < wanted ? old.from : wanted;

  function restart() {
    run++;
    if (fresh.parts.length) old = fresh;
    fresh = blank();
    status = 'idle';
    failed = null;
  }

  async function pump() {
    const current = ++run;
    status = 'loading';
    try {
      while (!covers(goal())) {
        const from = goal();
        fresh.to ??= today();
        fresh.partTo = fresh.cursor ? fresh.partTo : fresh.from === null ? fresh.to : day(-1, fresh.from);
        const query = new URLSearchParams({ from, to: fresh.partTo, ...(fresh.cursor ? { cursor: fresh.cursor } : {}) });
        const part = await load(query);
        if (current !== run) return;
        if (!validPart(part) || (part.history.next !== null && part.history.next === fresh.cursor)) throw new Error('invalid history');
        fresh.parts.push(part);
        fresh.cursor = part.history.next;
        fresh.from = part.history.next === null ? from : part.history.covered.from;
        if (old?.from && covers(old.from)) old = null;
        if (!covers(goal())) changed();
        if (current !== run) return;
      }
      status = 'ready';
    } catch {
      if (current !== run) return;
      status = 'error';
      failed = wanted;
    }
    changed();
  }

  return {
    // Wywoływane przez widok przed narysowaniem. Kolejne wywołania tylko przesuwają cel trwającego pobierania.
    want(from) {
      if (!supported || paused) return;
      wanted = from && from > earliest ? from : earliest;
      if (fresh.to && fresh.to < today()) restart();
      if (status === 'loading' || covers(goal()) || (status === 'error' && failed === wanted)) return;
      void pump();
    },
    retry() {
      if (supported && !paused && status === 'error') void pump();
    },
    // Nowe pobranie danych podstawowych unieważnia trwające części.
    pause() {
      run++;
      paused = true;
    },
    resume(refreshed, available = supported) {
      paused = false;
      if (refreshed) {
        supported = available;
        if (supported) restart();
        else { fresh = blank(); old = null; status = 'idle'; }
      } else if (status === 'loading') {
        status = 'error';
        failed = wanted;
      }
    },
    clear() {
      run++;
      supported = false; paused = true; status = 'idle'; wanted = failed = null;
      fresh = blank(); old = null;
    },
    get status() { return supported ? status : 'unsupported'; },
    data(base) {
      if (!fresh.parts.length && !old) return base;
      const history = fresh.from === null || fresh.from > fresh.to ? null : {
        from: fresh.from, to: fresh.to,
        undated: Math.max(0, ...fresh.parts.map(part => Number(part.history.undated_activities) || 0)),
        gaps: ['metadata', 'fit'].filter(key => fresh.parts.some(part => part.history.sources[key] !== true || !Array.isArray(part[key]))),
      };
      return { ...base, ...mergeHistory([...fresh.parts, base, ...(old?.parts ?? [])]), base, history };
    },
    // Brak listy w danych rozszerzonych pozostaje brakiem. Starsza historia go nie ukrywa.
    meta(base) {
      const parts = [...fresh.parts, null, ...(old?.parts ?? [])], result = { ...base };
      for (const [key, id] of [['metadata', 'id'], ['fit', 'garmin_activity_id']]) {
        if (Array.isArray(base[key])) result[key] = firstById(parts.map(part => part ? part[key] ?? [] : base[key]), id);
      }
      return result;
    },
  };
}
