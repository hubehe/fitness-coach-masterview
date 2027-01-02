import test from 'node:test';
import assert from 'node:assert/strict';
import { missingRuns, readRunPages, supportsPages } from '../assets/v3-run-pages.js';
import { mainPart } from '../assets/v3-main-part.js';

const runs=Array.from({ length:45 }, (_,i)=>({
  key:'g:'+i, kind:'easy', s:{id:'r'+i}, a:{garmin_activity_id:String(i)},
  date:new Date(Date.UTC(2032,0,20-Math.max(0,i-1))).toISOString().slice(0,10),
}));
const meta=()=>({ capabilities:{run_history:1,main_parts:1}, metadata:runs.map(r=>r.s), main_parts:[], summaries:[] });
const page=keys=>({
  keys, missing_fit:[],
  summaries:keys.map(k=>({id:k.slice(3),quality:'candidate'})),
  main_parts:keys.map(k=>({session_id:k.slice(2),version:1,confirmed:true,segments:[{role:'work',lap:1}]})),
});

test('Pozycje 21 i 45, ten sam dzień i granica roku, bez duplikatów po ponowieniu',async()=>{
  let state=meta(),calls=0;
  const rows=runs.map((r,i)=>i<20?{...r,summary:{lap:{}}}:r);
  const next=()=>missingRuns(rows,state);
  assert.equal(next().size,25);
  assert.equal(missingRuns(rows.filter(r=>r.date>="2032-01-01"),state).size,1);
  const options={current:()=>true,meta:()=>state,accept:s=>{state=s;},read:async keys=>{
    if (++calls===2) throw Error('network');
    return page(keys);
  }};
  await assert.rejects(readRunPages(next(),options));
  assert.equal(state.summaries.length,5);
  await readRunPages(next(),options);
  assert.equal(next().size,0);
  assert.equal(state.summaries[0].id,'20');
  assert.equal(state.main_parts.at(-1).session_id,'r44');
  assert.equal(state.main_parts.length,25);
});
test('Stary serwer, brak FIT i zmiana filtra albo utrata dostępu',async()=>{
  assert.equal(supportsPages({}),false);
  assert.equal(missingRuns(runs,{}).size,0);
  let current=true,state=meta();
  const pending=missingRuns(runs,state);
  const options={current:()=>current,meta:()=>state,accept:s=>{state=s;},read:async keys=>{current=false;return page(keys);}};
  await readRunPages(pending,options);
  assert.equal(state.summaries.length,0);
  current=true;
  await assert.rejects(readRunPages(pending,{...options,read:async()=>({})}));
  assert.equal(mainPart(runs[0],state).reason,'limit');
  await readRunPages(missingRuns([runs[0]],state),{...options,read:async keys=>({keys,missing_fit:['0'],main_parts:[],summaries:[]})});
  assert.equal(mainPart(runs[0],state).reason,'noFile');
});
test('Potwierdzone zakresy spoza limitu wymagają odczytu nawet przy dostępnym podsumowaniu',async()=>{
  const rows=runs.map((r,i)=>({...r,summary:{lap:{}},main:{version:1,unmeasured:i>=20?'limit':null}}));
  const pending=missingRuns(rows,meta());
  assert.equal(pending.size,25);
  let state=meta();
  await readRunPages(pending,{current:()=>true,meta:()=>state,accept:s=>{state=s;},read:async keys=>({...page(keys),summaries:[]})});
  assert.equal(state.main_parts.length,25);
  assert.equal(missingRuns(rows,state).size,0);
});

test('Metadane ze starszej historii nie potwierdzają odczytu zakresu ani surowego tempa',async()=>{
  const row = {...runs[44],kind:'tempo'};
  let state={...meta(),initialRunSessions:new Set(runs.slice(0,20).map(run=>run.s.id))};
  assert.equal(mainPart(row,state).reason,'limit');
  const pending=missingRuns([row],state);
  assert.equal(pending.size,1);
  await readRunPages(pending,{current:()=>true,meta:()=>state,accept:s=>{state=s;},
    read:async keys=>({keys,main_parts:[],summaries:[],missing_fit:[]})});
  assert.equal(missingRuns([row],state).size,0);
  assert.notEqual(mainPart(row,state).reason,'limit');
});
