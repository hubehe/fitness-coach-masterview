// Historia sesji ustala daty i klasyfikację. Dodatkowe strony przynoszą tylko pomiary.
export const runKey = row => row.s ? 's:' + row.s.id : row.key;
export const supportsPages = meta => meta.capabilities?.run_history === 1 && meta.capabilities?.main_parts === 1;

// Metadane historii mogą zawierać sesję, której nie obejmował pierwszy odczyt zakresów.
export function scopeNotLoaded(row, meta) {
  const id = row.s?.id;
  return supportsPages(meta) && id != null && !meta.checkedRuns?.has(runKey(row)) &&
    (meta.capabilities.main_truncated || meta.initialRunSessions?.has(String(id)) === false);
}

export function missingRuns(rows, meta) {
  const keys = new Map();
  if (!supportsPages(meta)) return keys;
  for (const row of rows) {
    const key = runKey(row);
    if (meta.checkedRuns?.has(key)) continue;
    if (['limit','error','no_fit'].includes(row.main?.unmeasured) ||
        (!row.main && (scopeNotLoaded(row, meta) || (row.kind === 'easy' && row.a && !row.summary)))) {
      const current = keys.get(key);
      if (!current || row.main || !current.main && String(row.s?.garmin_activity_id) === String(row.a?.garmin_activity_id)) {
        keys.set(key, row);
      }
    }
  }
  return keys;
}

function applyPage(meta, requested, page) {
  const ids = new Set(requested.flatMap(row => [row.a?.garmin_activity_id, row.s?.garmin_activity_id, row.main?.activity_id])
    .filter(id => id != null).map(String));
  const keys = requested.map(runKey);
  if (JSON.stringify(page?.keys) !== JSON.stringify(keys) ||
      !Array.isArray(page.summaries) || !Array.isArray(page.main_parts) || !Array.isArray(page.missing_fit) ||
      !page.summaries.every(s => s && ids.has(String(s.id)) && ['candidate','reported_segment'].includes(s.quality)) ||
      !page.main_parts.every(s => s && keys.includes('s:'+s.session_id) && typeof s.confirmed==='boolean' &&
        Number.isSafeInteger(s.version) && s.version > 0 &&
        (s.activity_id == null || ids.has(String(s.activity_id))) &&
        Array.isArray(s.segments) && s.segments.some(segment => segment?.role==='work') &&
        s.segments.every(segment => ['work','rest'].includes(segment?.role))) ||
      !page.missing_fit.every(id=>ids.has(String(id)))) throw new Error('invalid page');
  for (const row of requested) {
    const part = page.main_parts.find(s => s.session_id===row.s?.id);
    if (row.main && (!part || part.version < row.main.version)) throw new Error('missing version');
    const activityId = row.s?.garmin_activity_id ?? row.a?.garmin_activity_id;
    if (row.kind==='easy' && activityId != null && !part &&
        ![...page.missing_fit,...page.summaries.map(s=>s.id)].map(String).includes(String(activityId))) throw new Error('missing summary');
  }
  const merge = (field,id) => [...new Map([...(meta[field]??[]), ...page[field]].map(s=>[String(s[id]),s])).values()];
  return { ...meta, summaries:merge('summaries','id'), main_parts:merge('main_parts','session_id'),
    checkedRuns:new Set([...(meta.checkedRuns??[]), ...keys]), missingFit:new Set([...(meta.missingFit??[]), ...page.missing_fit]) };
}

// Publikuj tylko pełną porcję. Po zmianie konta, zakresu lub widoku spóźniona odpowiedź przepada.
export async function readRunPages(pending, {read, current, meta, accept}) {
  const rows = [...pending.values()];
  for (let i=0; i<rows.length && current(); i+=5) {
    const requested = rows.slice(i,i+5);
    const page = await read(requested.map(runKey));
    if (!current()) return;
    accept(applyPage(meta(),requested,page));
  }
}
