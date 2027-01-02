import {sameBasis} from './v3-load.js';
const {types,num,fmt,mean,sum,time,pace,sleep,date,day,local,inRange,esc,canonical,sessions,missingParts,exerciseGroups,bestSet,compareExercise,unconfirmedLoads}=(function makeModel(){
 const types={easy:["Baza tlenowa · spokojny bieg","endurance"],tempo:["Bieg tempowy / progowy","endurance"],intervals:["Interwały","endurance"],recovery:["Bieg regeneracyjny","endurance"],acceleration:["Przyspieszenia i technika","speed"],sprints:["Sprinty / 40 m","speed"],cod:["Zmiany kierunku · COD","speed"],test:["Test sędziowski","speed"],lower:["Siła · dolna część ciała i stabilizacja","strength"],upper:["Siła · górna część ciała i stabilizacja","strength"],power:["Siła i moc","strength"],strength:["Trening siłowy","strength"],match:["Mecz sędziowski","match"],technical:["Mecz · sędzia techniczny","match"],mobility:["Mobilność / regeneracja","recovery"],other:["Inna aktywność","other"],unknown:["Niesklasyfikowana","other"]};
 const num=v=>v===null||v===undefined||v===""?null:Number.isFinite(Number(v))?Number(v):null;
 const fmt=(v,d=0)=>num(v)===null?"—":Number(v).toLocaleString("pl-PL",{minimumFractionDigits:d,maximumFractionDigits:d});
 const mean=xs=>{const a=xs.map(num).filter(x=>x!==null);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null};
 const sum=xs=>{const a=xs.map(num).filter(x=>x!==null);return a.length?a.reduce((x,y)=>x+y,0):null};
 const time=v=>{if(num(v)===null)return "—";const s=Math.round(v);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
 const pace=v=>num(v)!==null&&v>0?time(v)+"/km":"—";
 const sleep=v=>num(v)===null?"—":Math.floor(v/3600)+" h "+String(Math.round(v/60)%60).padStart(2,"0")+" min";
 const date=v=>v?String(v).slice(8,10)+"."+String(v).slice(5,7):"—";
 const local=v=>v?new Date(v).toLocaleDateString("sv-SE",{timeZone:"Europe/Warsaw"}):null;
 const day=(offset=0,base=local(Date.now()))=>new Date(Date.parse(base+"T12:00:00Z")+offset*86400000).toISOString().slice(0,10);
 const inRange=(d,n,base=day())=>d>=day(1-n,base)&&d<=base;
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function canonical(v){const t=String(v||"").trim().toLowerCase().replace(/[-_]/g," ").replace(/\s+/g," ");
  if(/back squat|przysiad tylny/.test(t))return "Back squat";
  if(/front squat|przysiad przedni/.test(t))return "Front squat";
  if(/^(squat|przysiad)$/.test(t))return "Przysiad (wariant nieokreślony)";
  if(/romanian deadlift|^rdl$/.test(t))return "Romanian deadlift";
  if(/bulgarian split squat|przysiad bułgarski/.test(t))return "Bulgarian split squat";
  if(/^(pull ?ups?|podciąganie)$/.test(t))return "Pull-ups";
  if(/^(dips?|poręcze)$/.test(t))return "Dips";
  if(/copenhagen.*long lever|copenhagen.*długa/.test(t))return "Copenhagen plank · long lever";
  if(/landmine.*push press/.test(t))return "Landmine push press";
  if(/landmine.*strict press/.test(t))return "Landmine strict press";
  if(/landmine.*press/.test(t))return "Landmine press";
  return String(v||"Bez nazwy").trim();
 }
 // Części jednego zapisu łączy powiązanie w bazie. Pojedyncza część oznacza, że brakuje pozostałych.
 const missingParts=a=>{const n=a?.segments?.length??0;return n?Math.max((a.segments_expected??(n===1?2:n))-n,0):0;};
 // Wynik całości istnieje tylko przy komplecie pomiarów z każdej części, niezależnie od wersji serwera.
 function wholeActivity(a){
  if(!a?.segments?.length)return a;
  const unknown=["duration_s","distance_m","training_load"].filter(field=>a[field]!=null&&(missingParts(a)||a.segments.some(part=>num(part[field])===null)));
  return unknown.length?{...a,...Object.fromEntries(unknown.map(field=>[field,null]))}:a;
 }
 function sessions(data,meta={}){
  const metadata=new Map((meta.metadata||[]).map(s=>[String(s.id),s]));
  const labels=meta.classifications||{};
  const runs=new Map((data.runs||[]).map(r=>[String(r.session_id),r]));
  const sets=new Map();for(const x of data.sets||[]){const k=String(x.session_id);if(!sets.has(k))sets.set(k,[]);sets.get(k).push(x);}
  const fits=new Set((meta.fit||[]).map(x=>String(x.garmin_activity_id)));
  const summaries=new Map((meta.summaries||[]).map(x=>[String(x.id),x]));
  const mainParts=new Map((meta.main_parts||[]).map(x=>[String(x.session_id),x]));
  const byGarmin=new Map((data.sessions||[]).filter(s=>s.garmin_activity_id!=null).map(s=>[String(s.garmin_activity_id),s]));
  const byId=new Map((data.sessions||[]).map(s=>[String(s.id),s]));
  const used=new Set();
  const reportOf=a=>byGarmin.get(String(a.garmin_activity_id))||byId.get(String(a.session_id));
  const shares=new Map();for(const a of data.activities||[]){const s=reportOf(a);if(s)shares.set(s,(shares.get(s)||0)+1);}
  function build(a,s){
   const key=a?"g:"+a.garmin_activity_id:"s:"+s.id;
   const md=s?metadata.get(String(s.id)):null;
   const r=s?runs.get(String(s.id)):null;
   let kind=labels[key]||md?.kind;
   if(!kind||!types[kind]){
    if(s?.session_type==="match")kind=s.match_role==="technical"?"technical":"match";
    else if(s?.session_type==="strength"||a?.activity_type==="strength_training")kind="strength";
    else if(r?.effort_category&&types[r.effort_category]&&r.effort_category!=="other")kind=r.effort_category;
    else if(a?.activity_type==="referee_technical")kind="technical";
    else if(s?.session_type==="mobility")kind="mobility";
    else if(s?.session_type==="recovery")kind="recovery";else kind="unknown";
   }
   // Zakres części głównej dotyczy jednego zapisu. Druga aktywność ze wspólnym raportem go nie dostaje.
   const main=s?mainParts.get(String(s.id)):null, own=a?(a.segments?.length?a.segments:[a]).map(x=>String(x.garmin_activity_id)):[];
   const display=types[kind]||types.unknown, fitIds=a?(a.segments?.length?a.segments:[a]).map(x=>String(x.garmin_activity_id)).filter(id=>fits.has(id)):[];
   return {key,kind,name:display[0],group:display[1],a,s,r,sharedReport:Boolean(a&&shares.get(s)>1),fit:fitIds.length>0,fitIds,summary:a?summaries.get(String(a.garmin_activity_id)):null,main:main&&(main.activity_id===null?!(shares.get(s)>1):own.includes(String(main.activity_id)))?main:null,sets:s?(sets.get(String(s.id))||[]):[],date:s?.session_date||local(a?.started_at_utc),status:s?.status||"completed",source:a?(s?s.source==="manual"?"Garmin + zapis ręczny":"Garmin + raport":"Garmin"):s.source==="manual"?"Dodany ręcznie":"Raport",rpe:num(s?.session_rpe),duration:num(a?.duration_s??r?.duration_seconds),distance:num(a?.distance_m??r?.distance_m),load:num(a?.training_load),classification:labels[key]?"użytkownik":md?.kind&&md.kind!=="unknown"?"raport / typ":"typ podstawowy"};
  }
  const out=[];
  for(const a of data.activities||[]){const s=reportOf(a);if(s)used.add(String(s.id));out.push(build(wholeActivity(a),s));}
  for(const s of data.sessions||[])if(!used.has(String(s.id)))out.push(build(null,s));
  return out.sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.a?.started_at_utc||b.s?.recorded_at||"").localeCompare(String(a.a?.started_at_utc||a.s?.recorded_at||"")));
 }
 function exerciseGroups(rows){const out=new Map();for(const row of rows.filter(x=>x.status==="completed")){for(const s of row.sets){const name=canonical(s.exercise_name);if(!out.has(name))out.set(name,new Map());const group=out.get(name);if(!group.has(row.key))group.set(row.key,{row,sets:[]});group.get(row.key).sets.push(s);}}return new Map([...out].map(([n,g])=>[n,[...g.values()].map(x=>({...x,sets:x.sets.slice().sort((a,b)=>a.set_number-b.set_number)})).sort((a,b)=>b.row.date.localeCompare(a.row.date))]));}
 function bestSet(g){return g?.sets.filter(s=>num(s.load_kg)!==null&&num(s.repetitions)>0).sort((a,b)=>Number(b.load_kg)-Number(a.load_kg)||Number(b.repetitions)-Number(a.repetitions))[0]||null;}
 // Najbliższa wcześniejsza sesja z serią o tym samym numerze i liczbie powtórzeń oraz RPE do 0,5.
 function matchSets(groups,accept){
  const [latest,...earlier]=groups;
  const ambiguous = group => group.sets.some(set => /rozgrzewk/i.test(set.reported_notes ?? '')) ||
   new Set(group.sets.map(set => set.set_number)).size !== group.sets.length;
  if(!latest||ambiguous(latest))return null;
  for(const group of earlier){
   if(ambiguous(group))continue;
   let best=null, bestLoad=-Infinity;
   for(const current of latest.sets){
    const load=num(current.load_kg), reps=num(current.repetitions), rpe=num(current.rpe);
    if(load===null||!(reps>0)||rpe===null)continue;
    for(const previous of group.sets){
     if([current,previous].some(set=>/seria dodatkowa/i.test(set.reported_notes??"")))continue;
     const side=set=>set.reported_notes?.match(/powt\.\s+na\s+\p{L}+/iu)?.[0]??"";
     if(side(current)!==side(previous))continue;
     if(previous.set_number!==current.set_number||num(previous.repetitions)!==reps)continue;
     const priorLoad=num(previous.load_kg), priorRpe=num(previous.rpe);
     if(priorLoad===null||priorRpe===null||Math.abs(rpe-priorRpe)>0.5||!accept(current,previous))continue;

     const peak=Math.max(load,priorLoad), delta=load-priorLoad;
     if(peak>bestLoad ||
        (peak===bestLoad && Math.abs(delta)>Math.abs(best.delta)) ||
        (peak===bestLoad && Math.abs(delta)===Math.abs(best.delta) && Number(current.set_number)<Number(best.current.set_number))){
      best={current,previous,date:group.row.date,latest:latest.row.date,delta};
      bestLoad=peak;
     }
    }
   }
   if(best)return best;
  }
  return null;
 }
 const compareExercise=groups=>matchSets(groups,sameBasis);
 // Serie zgodne poza sposobem liczenia ciężaru: do pokazania obok siebie, bez różnicy i oceny.
 function unconfirmedLoads(groups){
  const match=compareExercise(groups)?null:matchSets(groups,(a,b)=>!sameBasis(a,b));
  if(!match)return null;
  const {delta,...pair}=match;
  return pair;
 }
 return {types,num,fmt,mean,sum,time,pace,sleep,date,day,local,inRange,esc,canonical,sessions,missingParts,exerciseGroups,bestSet,compareExercise,unconfirmedLoads};
})();
export {types,num,fmt,mean,sum,time,pace,sleep,date,day,local,inRange,esc,canonical,sessions,missingParts,exerciseGroups,bestSet,compareExercise,unconfirmedLoads};
