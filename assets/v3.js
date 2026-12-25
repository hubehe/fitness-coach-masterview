import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {types,num,fmt,mean,sum,time as formatClock,pace,sleep,date,day,local,inRange,esc,canonical,sessions,exerciseGroups,bestSet,compareExercise} from './v3-model.js';
import {createDashboard,planForDate,canEditPreferences,hasClassificationSources,classifiedCount} from './v3-state.js';
import {formatDuration,formatSegmentDuration,formatCount,countedUnit,sessionStatusLabel,hrvStatusLabel} from './v3-format.js';
(async function app(){
 const $=id=>document.getElementById(id);
 const client=createClient("https://ajleirrusjtxsalisfqq.supabase.co", "sb_publishable_MvRqqPL872YpNFSErDcVOw_sAMMldgM",{auth:{detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
 const base="https://ajleirrusjtxsalisfqq.supabase.co/functions/v1/";
 const key="sb_publishable_MvRqqPL872YpNFSErDcVOw_sAMMldgM";
 const nav=[["overview","Przegląd"],["planner","Plan treningowy"],["training","Trening"],["running","Bieganie"],["speed","Szybkość i mecze"],["strength","Siła i moc"],["recovery","Regeneracja"],["analytics","Analityka"]];
 const demoData=()=>{
  const daily=Array.from({length:28},(_,i)=>({calendar_date:day(i-27),hrv_last_night_ms:[76,80,74,78,83,84,81][i%7],hrv_weekly_avg_ms:79,hrv_baseline_low_ms:70,hrv_baseline_high_ms:95,hrv_status:"BALANCED",sleep_seconds:[26400,28500,28200,30600,28800,25100,29100][i%7],resting_hr_bpm:[49,48,50,48,47,51,48][i%7]}));
  const activities=[{garmin_activity_id:101,activity_name:"Przykład · bieg",activity_type:"running",started_at_utc:day(-1)+"T16:30:00Z",duration_s:2520,distance_m:5600,average_hr_bpm:142,training_load:30},{garmin_activity_id:102,activity_name:"Przykład · siła",activity_type:"strength_training",started_at_utc:day(-2)+"T16:00:00Z",duration_s:3600,training_load:26},{garmin_activity_id:103,activity_name:"Przykład · sprint",activity_type:"running",started_at_utc:day(-3)+"T16:00:00Z",duration_s:2700,training_load:52},{garmin_activity_id:104,activity_name:"Przykład · siła",activity_type:"strength_training",started_at_utc:day(-9)+"T16:00:00Z",duration_s:3300,training_load:23}];
  const sessions=activities.map((a,i)=>({id:"demo"+i,garmin_activity_id:a.garmin_activity_id,session_date:local(a.started_at_utc),session_type:a.activity_type==="strength_training"?"strength":"running",status:"completed",session_rpe:[3,7,5,7][i],user_notes:"Dane przykładowe do prezentacji interfejsu.",source:"demo"}));
  const sets=[70,67.5].flatMap((w,i)=>[0,1,2].map(n=>({session_id:i?"demo3":"demo1",exercise_name:"Back squat",exercise_order:1,set_number:n+1,load_kg:w,repetitions:4,rpe:7}))).concat([{session_id:"demo1",exercise_name:"Romanian deadlift",exercise_order:2,set_number:1,load_kg:55,repetitions:6,rpe:7},{session_id:"demo1",exercise_name:"Copenhagen plank long lever",exercise_order:3,set_number:1,duration_seconds:25}]);
  return {data:{daily,activities,sessions,sets,runs:[],imports:[]},meta:{metadata:sessions.map((s,i)=>({...s,kind:["easy","lower","acceleration","lower"][i]})),fit:[],summaries:[],favorites:["Back squat"],classifications:{}}};
 };
 let planOffset=0,planRolling=false,selectedPlan=null,selectedPlanDate=null;
 const dialog=$("accountDialog");
 const dashboard=createDashboard({
  auth:client.auth,demoData,reset:resetAccount,render,
  request:(endpoint,token,options)=>fetch(base+endpoint,{
   ...options,cache:"no-store",signal:AbortSignal.any ? AbortSignal.any([options.signal,AbortSignal.timeout(30000)]) : options.signal,
   headers:{Authorization:"Bearer "+token,apikey:key,...options.headers}
  })
 });
 const {state}=dashboard;
 const knownPages=new Set(nav.map(n=>n[0]));
 let data=null,meta=null,rows=[],page="overview",activeSession=null,exercise="",search="",trainingFilter="all",strengthDays=180,runDays=90,recDays=28,overviewDays=7,band=140,fitState=null,fitCache=new Map(),toastTimer=null;
 function loadChange(delta){
  if(delta===0)return "Ciężar bez zmian (0 kg)";
  const amount=Math.abs(delta).toLocaleString("pl-PL");
  return delta>0?`Wzrost ciężaru (+${amount} kg)`:`Spadek ciężaru (−${amount} kg)`;
 }
 const renderDate=d=>d?date(d)+"."+String(d).slice(0,4):"—";
 const titleText=(name,sub,extra="")=>`<div class="page-head"><div><div class="eyebrow">Athlete Performance Hub / 03</div><h1>${esc(name)}</h1><p>${esc(sub)}</p></div>${extra}</div>`;
 const range=(name,opts,value)=>`<div class="range" role="group" aria-label="Zakres dat">${opts.map(([n,l])=>`<button data-action="range" data-target="${name}" data-value="${n}" aria-pressed="${n===value}">${esc(l)}</button>`).join("")}</div>`;
 const section=(name,body,aside="")=>`<section class="section"><div class="section-title"><h2>${esc(name)}</h2>${aside}</div>${body}</section>`;
 const box=(body)=>`<div class="block">${body}</div>`;
 const empty=(v)=>`<p class="empty">${esc(v)}</p>`;
 const metrics=(values)=>`<div class="metrics">${values.map(([l,v,u,f])=>`<div class="metric"><div class="eyebrow">${esc(l)}</div><span class="value">${esc(v)}${u?` <span class="unit">${esc(u)}</span>`:""}</span><div class="foot">${esc(f||"")}</div></div>`).join("")}</div>`;
 const table=(headers,trs)=>`<div class="tablewrap"><table class="table"><thead><tr>${headers.map(x=>`<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${trs}</tbody></table></div>`;
 const tr=cells=>`<tr>${cells.map(c=>`<td>${c}</td>`).join("")}</tr>`;
 const link=(r,txt)=>`<a href="#session/${encodeURIComponent(r.key)}">${esc(txt||r.name)}</a>`;
 const rpeSessionLabel="Odczuwany wysiłek (RPE sesji)";
 const sessionRow=r=>{
  const lap=r.summary?.lap;
  const duration=formatDuration(r.duration);
  let right=duration;
  if(r.group==="endurance"){
   const distance=lap?num(lap.distance):r.distance;
   const recordedDuration=lap?formatSegmentDuration(lap.seconds):duration;
   right=distance===null?recordedDuration:`${fmt(distance/1000,2)} km · ${recordedDuration}`;
  }else if(r.group==="strength"&&r.sets.length){
   right=formatCount(r.sets.length,"set")+(r.rpe===null?"":" · RPE sesji "+fmt(r.rpe,1));
  }
  return `<a class="sessionrow" href="#session/${encodeURIComponent(r.key)}"><div><div class="mono">${esc(date(r.date))}</div><span class="type ${esc(r.group)}">${esc(r.group==="endurance"?"TLEN":r.group==="speed"?"SZYBKOŚĆ":r.group==="strength"?"SIŁA":r.group==="match"?"MECZ":"INNE")}</span></div><div><strong>${esc(r.name)}</strong><span class="meta">${esc(r.source)}${r.fit?" · FIT":""}${r.status!=="completed"?" · "+esc(sessionStatusLabel(r.status)):""}</span></div><div class="data">${esc(right)} <span class="muted">›</span></div></a>`;
 };
 const list=(rs,msg="Brak sesji w tym zakresie.")=>rs.length?rs.map(sessionRow).join(""):empty(msg);
 const classificationPartial=()=>!hasClassificationSources(meta);
 const classificationMessage="Niepełna klasyfikacja sesji.";
 const classificationNotice=()=>classificationPartial()?'<p class="notice">'+classificationMessage+' Zestawienie obejmuje dostępne dane.</p>':"";
 const categoryCount=count=>fmt(classifiedCount(meta,count));
 const categoryList=(rs,msg)=>classificationNotice()+list(rs,classificationPartial()?"Brak sesji w dostępnej klasyfikacji.":msg);
 const labels=()=>rows.filter(r=>r.status==="completed");
 const period=n=>labels().filter(r=>inRange(r.date,n));
 const daily=n=>(data.daily||[]).filter(r=>inRange(r.calendar_date,n)).slice().sort((a,b)=>a.calendar_date.localeCompare(b.calendar_date));
 const lastDaily=(data0=data)=> (data0.daily||[]).slice().sort((a,b)=>b.calendar_date.localeCompare(a.calendar_date))[0];
 const stamp=x=>x?new Date(x).toLocaleString("pl-PL",{timeZone:"Europe/Warsaw",dateStyle:"short",timeStyle:"short"}):"—";
 function plot(points,{unit="",title="",color="#cce38a",lo=null,hi=null,reverse=false,bandRange=null}={}){
  const valid=points.map(p=>num(p.y)).filter(v=>v!==null);
  if(!valid.length)return empty("Brak pomiarów do wykresu.");
  const W=690,H=220,L=51,R=18,T=15,B=38;
  let ymin=lo??Math.min(...valid),ymax=hi??Math.max(...valid);
  if(bandRange){ymin=Math.min(ymin,bandRange[0]);ymax=Math.max(ymax,bandRange[1]);}
  const pad=Math.max((ymax-ymin)*.12,unit==="bpm"?3:1);
  if(lo===null)ymin=Math.max(0,ymin-pad);if(hi===null)ymax+=pad;
  if(ymax<=ymin)ymax=ymin+1;
  const X=i=>L+i*(W-L-R)/Math.max(1,points.length-1);
  const Y=v=>T+(reverse?(v-ymin):(ymax-v))/(ymax-ymin)*(H-T-B);
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`;
  if(bandRange)svg+=`<rect x="${L}" y="${Math.min(Y(bandRange[0]),Y(bandRange[1]))}" width="${W-L-R}" height="${Math.abs(Y(bandRange[0])-Y(bandRange[1]))}" fill="#809c66" opacity=".14"/>`;
  for(let i=0;i<5;i++){let val=ymin+(ymax-ymin)*i/4;svg+=`<line class="axis" x1="${L}" x2="${W-R}" y1="${Y(val)}" y2="${Y(val)}"/><text x="${L-8}" y="${Y(val)+4}" text-anchor="end">${esc(unit==="pace"?formatClock(val):fmt(val,unit==="h"?1:0))}</text>`}
  for(let i=1;i<points.length;i++){let a=num(points[i-1].y),b=num(points[i].y);if(a!==null&&b!==null)svg+=`<line x1="${X(i-1)}" y1="${Y(a)}" x2="${X(i)}" y2="${Y(b)}" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`;}
  if(points.length<=40)points.forEach((p,i)=>{const y=num(p.y);if(y!==null)svg+=`<circle cx="${X(i)}" cy="${Y(y)}" r="3" fill="${color}"><title>${esc(p.label)}: ${esc(unit==="pace"?formatClock(y):fmt(y,1))} ${esc(unit==="pace"?"/km":unit)}</title></circle>`;});
  for(const i of [...new Set([0,Math.floor((points.length-1)/2),points.length-1])])svg+=`<text x="${X(i)}" y="${H-10}" text-anchor="${i===0?"start":i===points.length-1?"end":"middle"}">${esc(points[i].label)}</text>`;
  svg+="</svg>";
  return `<div class="chart">${svg}</div>`;
 }
 function dataTable(points,unit){return `<details class="original"><summary>Tabela wartości</summary>${table(["Data / odcinek","Wartość"],points.map(p=>tr([esc(p.label),esc(num(p.y)===null?"—":unit==="pace"?pace(p.y):fmt(p.y,unit==="h"?1:0)+" "+unit)])).join(""))}</details>`;}
 function getInsights(){
  const o=[],d3=daily(3),current=lastDaily(),groups=exerciseGroups(rows),latestDate=day();
  if(d3.length){const s=mean(d3.map(x=>x.sleep_seconds));if(s!==null&&s<7*3600)o.push({title:"Krótki sen w ostatnich 3 nocach",evidence:`Średnia ${sleep(s)} · ${d3.filter(x=>num(x.sleep_seconds)!==null).length}/3 pomiarów.`,action:"Uwzględnij świeżość i samopoczucie przed intensywną jednostką."});}
  const latestPain=labels().find(x=>x.s?.pain_report);
  if(latestPain)o.push({title:"Ostatni raport bólu",evidence:`${renderDate(latestPain.date)} · ${String(latestPain.s.pain_report).split(/[.\n]/)[0]}.`,action:"Sprawdź aktualne objawy; zapis historyczny nie oznacza gotowości.",row:latestPain});
  const comparisons=[...groups].map(([n,g])=>({n,c:compareExercise(g),g})).filter(x=>x.c);
  const changes=comparisons.filter(x=>x.c.delta!==0)
   .sort((a,b)=>b.c.latest.localeCompare(a.c.latest)||Math.abs(b.c.delta)-Math.abs(a.c.delta));
  for(const x of changes.slice(0,2)){const c=x.c;const currentRpe=fmt(c.current.rpe,1),prevRpe=fmt(c.previous.rpe,1);o.push({title:x.n+" · "+loadChange(c.delta),evidence:`${date(c.date)}: ${fmt(c.previous.load_kg,1)} kg × ${c.previous.repetitions} @${prevRpe}; ${date(c.latest)}: ${fmt(c.current.load_kg,1)} kg × ${c.current.repetitions} @${currentRpe}.`,action:"Sprawdź, czy w obu seriach technika i zakres ruchu były podobne.",row:x.g[0].row});}
  const easy=period(28).filter(r=>r.kind==="easy"&&r.summary?.timeInRange);
  if(easy.length){const a=easy[0],t=a.summary.timeInRange;if(t.valid)o.push({title:"Intensywność spokojnego biegu",evidence:`${date(a.date)} · ${Math.round(100*t.inside/t.valid)}% zakwalifikowanych próbek w 130–145 bpm.`,action:"Utrzymuj cel orientacyjny i oceniaj wysiłek. Porównuj odcinki biegowe.",row:a});}
  if(!o.length&&comparisons.length)return empty("Brak nowych obserwacji.");
  if(!o.length)o.push({title:"Za mało danych do wniosków",evidence:"Brak porównywalnych serii lub odpowiednich pomiarów.",action:"Uzupełnij raporty treningowe i zsynchronizuj Garmin."});
  return o.slice(0,3).map(x=>`<article class="insight"><div><strong>${esc(x.title)}</strong><p>${esc(x.evidence)}</p>${x.row?`<p>${link(x.row,"Źródło · "+date(x.row.date))}</p>`:""}</div><div class="next"><div class="eyebrow">Kolejny krok</div><p>${esc(x.action)}</p></div></article>`).join("");
 }
 function week(){const names=["Nd","Pn","Wt","Śr","Cz","Pt","So"];const now=day();const wd=(new Date(now+"T12:00:00Z").getUTCDay()+6)%7;return `<div class="week">${Array.from({length:7},(_,i)=>{const d=day(i-wd);const rs=rows.filter(r=>r.date===d);return `<div class="day ${d===now?"today":""}"><small>${names[new Date(d+"T12:00:00Z").getUTCDay()]}</small><div class="day-num">${Number(d.slice(8))}</div>${rs.length?rs.map(r=>`<a href="#session/${encodeURIComponent(r.key)}"><span class="type ${esc(r.group)}">${esc(sessionStatusLabel(r.status))}</span><br>${esc(r.name)}</a>`).join(""):`<span class="small">—</span>`}</div>`;}).join("")}</div>`;}
 function planRows(){return !meta.planError&&Array.isArray(meta.plan)?meta.plan:[];}
 const planMessages={unavailable:"Nie udało się pobrać planu",empty:"Brak ustalonego planu",rest:"Odpoczynek"};
 const retryButton='<button data-action="retry">Spróbuj ponownie</button>';
 function planMatch(p){
  if(p.linked_session_id)return rows.find(r=>String(r.s?.id)===String(p.linked_session_id))||null;
  if(p.status!=="planned")return null;
  const same=planRows().filter(x=>x.plan_date===p.plan_date&&x.kind===p.kind&&x.status==="planned");
  if(same.length!==1)return null;
  const matches=rows.filter(r=>r.date===p.plan_date&&r.kind===p.kind&&r.status==="completed"&&r.s?.id&&r.s?.source==="user_report"&&!planRows().some(x=>x.linked_session_id===r.s.id));
  return matches.length===1?matches[0]:null;
 }
 function planStatus(p){
  if(["rest","cancelled","partial"].includes(p.status))return sessionStatusLabel(p.status);
  if(p.status==="completed"||planMatch(p))return sessionStatusLabel("completed");
  return p.plan_date<day()?"Brak potwierdzenia":sessionStatusLabel(p.status);
 }
 function planKey(p){return p.plan_date+":"+p.slot;}
 function planToday(){
  if(state.phase==="demo")return "";
  const {status,items:p}=planForDate(meta,day());
  if(status==="unavailable"||status==="empty"){
   const retry=status==="unavailable"&&state.phase!=="refreshing"?retryButton:"";
   return section("Plan na dziś",box(empty(planMessages[status])+retry));
  }
  return section("Plan na dziś",box(p.map(x=>'<div class="sessionrow" style="grid-template-columns:minmax(0,1fr) auto"><div><strong>'+esc(x.title)+'</strong><span class="meta">'+esc([x.duration_label,x.intensity,planStatus(x)].filter(Boolean).join(" · "))+'</span></div><a href="#planner" class="small">Plan →</a></div>').join("")),'<a class="small" href="#planner">Pełny tydzień →</a>');
 }
 function planner(){
  const today=day(),wd=(new Date(today+"T12:00:00Z").getUTCDay()+6)%7;
  const start=day((planRolling?0:-wd)+planOffset*7),end=day(6,start);
  const names=["Niedziela","Poniedziałek","Wtorek","Środa","Czwartek","Piątek","Sobota"];
  const ps=planRows().filter(p=>p.plan_date>=start&&p.plan_date<=end);
  const fallback=ps.find(p=>p.plan_date===today)||ps.find(p=>p.plan_date>=today)||ps[0];
  const chosenDate=selectedPlanDate||(start<=today&&today<=end?today:fallback?.plan_date||start);
  const chosen=planForDate(meta,chosenDate);
  const active=chosen.items.find(p=>planKey(p)===selectedPlan)||chosen.items[0];
  const training=ps.filter(p=>p.status!=="rest"&&p.status!=="cancelled");
  const completed=training.filter(p=>p.status==="completed"||planMatch(p)).length;
  const completionPartial=classificationPartial()&&training.some(p=>p.status==="planned"&&!p.linked_session_id);
  const completedCount=completionPartial?categoryCount(completed):String(completed);
  const remainingCount=completionPartial?"—":String(training.length-completed);
  const controls='<div class="actions"><button data-action="plan-week" data-value="-1" aria-label="Poprzedni tydzień">←</button><button data-action="plan-current">Dzisiaj</button><button data-action="plan-week" data-value="1" aria-label="Następny tydzień">→</button></div>';
  const switcher='<div class="range" role="group" aria-label="Widok planu"><button data-action="plan-mode" data-value="week" aria-pressed="'+(!planRolling)+'">Tydzień</button><button data-action="plan-mode" data-value="rolling" aria-pressed="'+planRolling+'">Najbliższe 7 dni</button></div>';
  let html=titleText("Plan treningowy","Zatwierdzony mikrocykl i jego wykonanie. Plan jest niezależny od historii Garmin.",switcher);
  if(state.phase==="demo")return html+box(empty("Zaloguj się, aby zobaczyć swój prywatny plan treningowy."));
  html+='<div class="section-title"><h2>'+esc(renderDate(start))+' – '+esc(renderDate(end))+'</h2>'+controls+'</div>';
  if(chosen.status==="unavailable"){
   const retry=state.phase==="refreshing"?"":retryButton;
   return html+box('<p class="small">'+esc(renderDate(chosenDate))+'</p>'+empty(planMessages.unavailable)+retry);
  }
  const restDays=ps.filter(p=>p.status==="rest").length;
  html+=metrics([["Zaplanowano",fmt(training.length),countedUnit(training.length,"session"),"W wybranym okresie"],["Wykonano",completedCount,"",completionPartial?classificationMessage:"Potwierdzone raporty"],["Pozostałe",remainingCount,"",completionPartial?classificationMessage:"Nie oznaczają zaległości do odrobienia"],["Odpoczynek",fmt(restDays),countedUnit(restDays,"day"),"Dni oznaczone w planie"]]);
  html+='<div class="section layout"><section><div class="section-title"><h2>Rozkład tygodnia</h2></div>'+box(Array.from({length:7},(_,i)=>{
   const d=day(i,start),{status,items}=planForDate(meta,d),name=names[new Date(d+"T12:00:00Z").getUTCDay()];
   return '<div style="padding:12px 0;border-bottom:1px solid var(--line)"><button class="plain" data-action="plan-day" data-value="'+d+'" aria-pressed="'+(d===chosenDate)+'">'+esc(name+" · "+date(d))+(d===today?' · Dziś':'')+'</button>'+
    (items.length?items.map(p=>'<button data-action="plan-select" data-target="'+esc(d)+'" data-value="'+esc(planKey(p))+'" aria-pressed="'+(active&&planKey(p)===planKey(active))+'" style="width:100%;text-align:left;margin-top:8px;display:block;'+(active&&planKey(p)===planKey(active)?'border-color:var(--accent);':'')+'"><strong>'+esc(p.title)+'</strong><span class="meta" style="display:block;color:var(--muted);font-size:12px">'+esc([p.duration_label,planStatus(p)].filter(Boolean).join(" · "))+'</span></button>').join(""):'<p class="small" style="margin-top:5px">'+esc(planMessages[status])+'</p>')+'</div>';
  }).join(""))+'</section><section><div class="section-title"><h2>Szczegóły jednostki</h2></div>'+box(active?'<div class="eyebrow">'+esc(renderDate(active.plan_date)+" · "+planStatus(active))+'</div><h2 style="margin:10px 0">'+esc(active.title)+'</h2><p class="small">'+esc([active.location,active.duration_label,active.intensity].filter(Boolean).join(" · "))+'</p><div class="original"><h3>Plan wykonania</h3><div style="white-space:pre-wrap;line-height:1.75;margin-top:12px;overflow-wrap:anywhere">'+esc(active.instructions)+'</div></div>'+(planMatch(active)?'<div class="original"><h3>Rzeczywiste wykonanie</h3><p style="margin-top:8px">'+link(planMatch(active),"Otwórz raport i dane Garmin →")+'</p></div>':"")+'<p class="chart-caption">Aktualizacja: '+esc(stamp(active.updated_at))+'</p>':'<p class="small">'+esc(renderDate(chosenDate))+'</p>'+empty(planMessages[chosen.status]))+'</section></div>';
  return html+'<p class="small section">Brak planu nie oznacza odpoczynku. Zaplanowane jednostki nie są doliczane do statystyk wykonanych treningów. Powiązanie automatyczne wymaga jednoznacznego raportu o tym samym typie i dacie.</p>';
 }
 
 function overview(){
  if(!rows.length&&!data.daily?.length)return titleText("Przegląd","Brak zapisanych treningów i pomiarów regeneracji.")+planToday();
  const p=period(overviewDays),r=daily(3),last=lastDaily();const current=rows.filter(x=>x.date===day()),planned=current.filter(x=>x.status==="planned"),complete=current.filter(x=>x.status==="completed");const freshness=last&&inRange(last.calendar_date,2);
  const todayPlan=planRows().filter(p=>p.plan_date===day());
  const planUnavailable=planForDate(meta,day()).status==="unavailable";
  const decision=todayPlan.length?todayPlan.map(p=>p.title).join(" · "):planned.length?planned.map(x=>x.name).join(" · "):complete.length?"Dzisiejszy trening zarejestrowany":state.phase==="demo"?"Brak dzisiejszego planu w demo":planMessages[planUnavailable?"unavailable":"empty"];
  const evidence=freshness?"Dane regeneracyjne są dostępne. Dobór obciążeń zależy także od samopoczucia i planu.":"Brak świeżych pomiarów regeneracji — nie wyznaczamy automatycznej gotowości.";
  return titleText("Przegląd","Bieżący mikrocykl, wykonanie oraz zmiany wyników.",range("overview",[[7,"7 dni"],[14,"14 dni"],[28,"28 dni"]],overviewDays))
   +`<div class="focus"><div><div class="eyebrow">Dzisiaj · ${esc(renderDate(day()))}</div><h2>${esc(decision)}</h2><p>${esc(evidence)}</p>${planned.length||complete.length?current.map(x=>`<p>${link(x)}</p>`).join(""):todayPlan.length?'<p><a href="#planner">Otwórz dzisiejszy plan →</a></p>':planUnavailable?"":"<p>Brak zapisanej jednostki na dziś.</p>"}</div><aside><div><small>Ostatni pomiar HRV</small><br><strong>${fmt(last?.hrv_last_night_ms)} ms · ${esc(last?.calendar_date?date(last.calendar_date):"—")}</strong></div><div><small>Ostatnia noc</small><br><strong>${esc(sleep(last?.sleep_seconds))}</strong></div></aside></div>`
   +planToday()+section("Stan treningowy",metrics([["Sesje",String(p.length),"",`${overviewDays} dni · bez duplikatów`],["Obciążenie Garmin",fmt(sum(p.map(x=>x.load)),1),"",`Z pomiarem · ${p.filter(x=>x.load!==null).length}/${p.length}`],["Sen · 3 noce",esc(sleep(mean(r.map(x=>x.sleep_seconds)))),"",`${r.filter(x=>num(x.sleep_seconds)!==null).length}/3 pomiarów`],["HRV · 7 nocy",fmt(mean(daily(7).map(x=>x.hrv_last_night_ms))),"ms","Trend krótkoterminowy"]]))
   +section("Tydzień treningowy",week(),`<a class="small" href="#training">Dziennik →</a>`)
   +`<div class="section layout"><section><div class="section-title"><h2>Co się zmieniło</h2><span class="small">Obserwacja / dowód / działanie</span></div>${box(classificationNotice()+getInsights())}</section><section><div class="section-title"><h2>Ostatnie sesje</h2><a href="#training" class="small">Wszystkie →</a></div>${box(list(labels().slice(0,6)))}</section></div>`;
 }
 function training(){const opts=[["all","Wszystkie"],["endurance","Biegi"],["speed","Szybkość"],["strength","Siła"],["match","Mecze"],["other","Inne"]];const rs=rows.filter(r=>inRange(r.date,overviewDays)&&(trainingFilter==="all"||r.group===trainingFilter));return titleText("Trening","Wspólny dziennik Garmina i raportów zawodnika.",range("overview",[[7,"7 dni"],[14,"14 dni"],[28,"28 dni"]],overviewDays))+week()+section("Historia sesji",box(`<div class="filters"><label for="trainingFilter">Rodzaj treningu</label><select id="trainingFilter">${opts.map(([v,t])=>`<option value="${v}" ${v===trainingFilter?"selected":""}>${esc(t)}</option>`).join("")}</select><span class="small">${formatCount(trainingFilter==="all"?rs.length:classifiedCount(meta,rs.length),"session")}</span></div>${trainingFilter==="all"?list(rs):categoryList(rs)}`));}
 function running(){
  const rs=period(runDays).filter(x=>x.group==="endurance");
  const e=rs.filter(x=>x.kind==="easy");const s=e.filter(x=>x.summary?.lap).map(x=>({r:x,s:x.summary})).sort((a,b)=>a.r.date.localeCompare(b.r.date));
  const p=s.map(x=>{const b=x.s.bands?.find(b=>b.lo===band);return {label:date(x.r.date),y:b?.pace??null,n:b?.n??0,hr:b?.hr,cadence:b?.cadence,r:x.r};});
  const qualified=p.filter(x=>x.y!==null);
  const newest=s[s.length-1];const t=newest?.s.timeInRange;const last=newest?.s.lap;
  const summariesUnavailable=meta.summaries==null||Boolean(meta.summaryError);
  const comp=p.length?table(["Data","Tempo przy HR","HR","Kadencja","Próbki"],p.slice().reverse().map(x=>tr([link(x.r,date(x.r.date)),esc(pace(x.y)),fmt(x.hr,1),fmt(x.cadence,0),fmt(x.n)])).join("")):empty(classificationPartial()?"Brak spokojnych biegów z FIT w dostępnej klasyfikacji.":"Potrzebne sklasyfikowane spokojne biegi z FIT.");
  return titleText("Bieganie i wydolność","Baza tlenowa i porównania przy podobnym HR. Sprinty i mecze analizowane osobno.",range("running",[[28,"28 dni"],[90,"90 dni"],[180,"6 mies."]],runDays))
   +metrics([["Spokojne biegi",categoryCount(e.length),"",classificationPartial()?classificationMessage:"Tylko sklasyfikowane sesje"],["Część biegowa",last?formatSegmentDuration(last.seconds):"—","",last?date(newest.r.date):summariesUnavailable?"Analiza FIT niedostępna":classificationPartial()?classificationMessage:"Brak FIT"],["Ostatnie HR",fmt(last?.hr),"bpm","Z wybranego okrążenia"],["Czas w zakresie",t?.valid?fmt(t.inside/t.valid*100)+"%":"—","","130–145 bpm · próbki biegowe"]])
   +section("Tempo przy porównywalnym tętnie",box(classificationNotice()+`<div class="filters"><label for="hrBand">Zakres HR</label><select id="hrBand">${[120,125,130,135,140,145,150,155,160].map(n=>`<option value="${n}" ${band===n?"selected":""}>${n}–${n+4} bpm</option>`).join("")}</select><span class="small">${summariesUnavailable?"Odczyt podsumowań FIT niepełny":formatCount(classifiedCount(meta,qualified.length),"qualifyingSession")}</span></div>${qualified.length>=2?plot(p,{title:"Tempo przy porównywalnym HR",unit:"pace",reverse:true}):empty("Trend wymaga co najmniej dwóch sesji z ≥60 próbkami w wybranym zakresie.")}${comp}<p class="chart-caption">Metoda v3.1: Dla spokojnych biegów uwzględniamy wybrane okrążenie po pominięciu pierwszych 5 minut, przy prędkości 1,5–5,5 m/s i kadencji 120–220 kroków/min. Średnia prędkość przeliczona na tempo. Dopasowanie odcinka może być kandydatem, nie ręcznym potwierdzeniem. Warunki, teren i czujnik tętna wpływają na wynik.</p>`))
   +`<div class="section layout"><section><div class="section-title"><h2>Ostatni spokojny bieg</h2></div>${box(classificationNotice()+(last?`<div class="readout"><div><small>Tempo</small><strong>${esc(pace(last.seconds/(last.distance/1000)))}</strong></div><div><small>HR</small><strong>${fmt(last.hr)} bpm</strong></div><div><small>Kadencja</small><strong>${fmt(last.cadence)} kroków/min</strong></div></div>${t?.valid?`<div class="barline" aria-label="Rozkład tętna"><span style="width:${t.below/t.valid*100}%;background:#687b8f"></span><span style="width:${t.inside/t.valid*100}%;background:#cce38a"></span><span style="width:${t.above/t.valid*100}%;background:#c9a06e"></span></div><p class="small">Poniżej ${fmt(t.below/t.valid*100)}% · w celu ${fmt(t.inside/t.valid*100)}% · powyżej ${fmt(t.above/t.valid*100)}%</p>`:""}<p class="chart-caption">${newest.s.quality==="reported_segment"?"Okrążenie zgodne z zapisanym odcinkiem.":"Najdłuższe prawdopodobne okrążenie; wymaga potwierdzenia."}</p><p>${link(newest.r,"Otwórz szczegóły FIT →")}</p>`:empty(summariesUnavailable?"Nie udało się pobrać podsumowań FIT.":classificationPartial()?"Brak spokojnych biegów z FIT w dostępnej klasyfikacji.":"Brak kwalifikującego się biegu z FIT.")))}</section><section><div class="section-title"><h2>Progi i strefy HR</h2></div>${box(`<div class="readout"><div><small>Orientacyjny cel spokojnego biegu</small><strong>130–145</strong><small>bpm</small></div><div><small>LT1 / VT1</small><strong>—</strong><small>Brak testu</small></div><div><small>LT2 / VT2</small><strong>—</strong><small>Brak testu</small></div></div><p class="small">Strefa robocza, nie zmierzony próg. Nie wyznaczamy LT1/LT2 automatycznie ze spokojnego biegu.</p>`)}</section></div>`
   +section("Sesje tlenowe",box(categoryList(rs)));
 }
 function speed(){const rs=period(90).filter(x=>x.group==="speed"||x.group==="match");
  return titleText("Szybkość i sędziowanie","Oddzielne metryki sprintów, zmian kierunku oraz meczów.")
   +metrics([["Szybkość",categoryCount(rs.filter(x=>x.group==="speed").length),"",classificationPartial()?classificationMessage:"90 dni"],["Mecze",categoryCount(rs.filter(x=>x.group==="match").length),"",classificationPartial()?classificationMessage:"Bez podwójnych połów"],["FIT",meta.fit==null?"—":categoryCount(rs.filter(x=>x.fit).length),"",meta.fit==null?"Analiza FIT niedostępna":classificationPartial()?classificationMessage:"Sesje z zapisem"],["Czas 40 m","—","","Brak wiarygodnych czasów"]])
   +section("Sprinty i technika",box(categoryList(rs.filter(x=>x.group==="speed"),"Brak sklasyfikowanych sprintów.")))
   +section("Mecze",box(categoryList(rs.filter(x=>x.group==="match"),"Brak zapisanych meczów.")))
   +section("Testy sędziowskie",box(`<div class="readout"><div><small>Sprint</small><strong>6 × 40 m</strong><small>Wyniki pomiarowe nieuzupełnione</small></div><div><small>Interwały</small><strong>48 × 75 m</strong><small>15 s biegu / 18 s marszu na 25 m · protokół roboczy</small></div></div><p class="small">Nie wyliczamy oficjalnych czasów sprintów z chwilowych odczytów GPS. Rejestracja poszczególnych prób i konfiguracja norm zaliczenia należą do kolejnego etapu.</p>`));
 }
 function strengthChoices(groups){
  const fav=meta.favorites||[];const names=[...groups.keys()].sort((a,b)=>Number(fav.includes(b))-Number(fav.includes(a))||a.localeCompare(b,"pl"));
  return names.filter(n=>n.toLowerCase().includes(search.toLowerCase())).map(n=>`<div class="exercise-choice ${n===exercise?"selected":""}"><button class="select-ex" data-action="exercise" data-name="${esc(n)}" aria-pressed="${n===exercise}">${esc(n)}</button>${canEditPreferences(meta)?`<button class="star ${fav.includes(n)?"on":""}" data-action="favorite" data-name="${esc(n)}" aria-label="${fav.includes(n)?"Odepnij":"Przypnij"} ${esc(n)}" aria-pressed="${fav.includes(n)}">${fav.includes(n)?"★":"☆"}</button>`:""}</div>`).join("")||empty("Brak pasujących ćwiczeń.");
 }
 function strength(){
  const groups=exerciseGroups(rows);const names=[...groups.keys()].sort((a,b)=>Number((meta.favorites||[]).includes(b))-Number((meta.favorites||[]).includes(a))||a.localeCompare(b,"pl"));if(!groups.has(exercise))exercise=names[0]||"";
  const gs=(groups.get(exercise)||[]).filter(g=>inRange(g.row.date,strengthDays)),latest=gs[0],best=bestSet(latest),compare=compareExercise(gs);
  const chartPoints=gs.slice().reverse().map(g=>({label:date(g.row.date),y:bestSet(g)?.load_kg??null}));
  let hist=gs.length?gs.map(g=>`<details class="original" ${g===latest?"open":""}><summary><strong>${esc(renderDate(g.row.date))}</strong> · ${esc(g.row.name)} · ${formatCount(g.sets.length,"set")}</summary>${table(["Seria","Powt.","Ciężar","RPE serii","Czas"],g.sets.map(s=>tr([esc(s.set_number),fmt(s.repetitions),num(s.load_kg)===null?"—":esc(fmt(s.load_kg,1)+" kg"),fmt(s.rpe,1),esc(formatSegmentDuration(s.duration_seconds))])).join(""))}${g.sets.some(s=>s.reported_notes)?`<div class="note">${g.sets.filter(s=>s.reported_notes).map(s=>`<p><strong>Seria ${esc(s.set_number)}:</strong> ${esc(s.reported_notes)}</p>`).join("")}</div>`:""}<p class="small">${link(g.row,"Pełny trening →")}</p></details>`).join(""):empty("Brak zapisów w wybranym okresie.");
  return titleText("Siła i moc","Historia wykonanych serii, priorytetowe ćwiczenia i porównania obciążenia.",range("strength",[[28,"28 dni"],[90,"3 mies."],[180,"6 mies."],[365,"Rok"]],strengthDays))
  +section("Ćwiczenia",`<div class="filters"><label for="exerciseSearch">Szukaj</label><input id="exerciseSearch" type="search" value="${esc(search)}" placeholder="Nazwa ćwiczenia"><span class="small">${canEditPreferences(meta)?"★ przypnij do konta":"Preferencje niedostępne"}</span></div><div id="exerciseChoices" class="exercise-grid">${strengthChoices(groups)}</div>`)
  +section(exercise||"Historia",box(latest?`<div class="readout"><div><small>Ostatni ciężar maks.</small><strong>${best?esc(fmt(best.load_kg,1)+" kg"):"—"}</strong></div><div><small>Powtórzenia / RPE serii</small><strong>${best?`${fmt(best.repetitions)} / ${fmt(best.rpe,1)}`:"—"}</strong></div><div><small>Ostatnia data</small><strong>${esc(date(latest.row.date))}</strong></div></div>${compare?`<div class="note"><strong>${loadChange(compare.delta)}</strong><p>${date(compare.date)} → ${date(compare.latest)} · seria nr ${esc(compare.current.set_number)} w obu sesjach, tyle samo powtórzeń i różnica RPE do 0,5.</p></div>`:""}${chartPoints.filter(x=>num(x.y)!==null).length>=2?plot(chartPoints,{unit:"kg",title:"Najcięższa seria w dacie"}):empty("Wykres ciężaru wymaga co najmniej dwóch sesji z podanym ciężarem.")}<p class="chart-caption">Wykres pokazuje zapisany ciężar maksymalny, nie wynik 1RM. Dla hantli jednostka zależy od raportu; sprawdź notatki. Serie bez ciężaru pozostają bez wartości.</p>${hist}`:empty("Brak historii ćwiczenia w wybranym zakresie.")))
  +section("Sesje siłowe",box(categoryList(period(strengthDays).filter(x=>x.group==="strength"))));
 }
 function recovery(){
  const rs=daily(recDays),r3=daily(3),latest=lastDaily();const days=Array.from({length:recDays},(_,i)=>day(i-recDays+1));const dm=new Map(rs.map(d=>[d.calendar_date,d]));
  const series=(f,scale=1)=>days.map(d=>({label:date(d),y:num(dm.get(d)?.[f])===null?null:Number(dm.get(d)[f])/scale}));
  const h=series("hrv_last_night_ms"),s=series("sleep_seconds",3600),r=series("resting_hr_bpm");const b0=num(latest?.hrv_baseline_low_ms),b1=num(latest?.hrv_baseline_high_ms);
  return titleText("Regeneracja","Ostatnie trzy noce do bieżących decyzji. Dłuższy kontekst HRV, snu i RHR.",range("recovery",[[7,"7 dni"],[14,"14 dni"],[28,"28 dni"],[90,"90 dni"]],recDays))
   +metrics([["Sen · 3 noce",sleep(mean(r3.map(x=>x.sleep_seconds))),"",`${r3.filter(x=>num(x.sleep_seconds)!==null).length}/3 pomiarów`],["HRV ostatnie",fmt(latest?.hrv_last_night_ms),"ms",hrvStatusLabel(latest?.hrv_status)],["RHR ostatnie",fmt(latest?.resting_hr_bpm),"bpm",latest?.calendar_date?date(latest.calendar_date):"Brak pomiaru"],["HRV · 7 dni",fmt(mean(daily(7).map(x=>x.hrv_last_night_ms))),"ms","Średnia dostępnych pomiarów"]])
   +section("Ostatnie 72 godziny",box(r3.length?table(["Noc","Sen","HRV","RHR"],r3.slice().reverse().map(x=>tr([esc(renderDate(x.calendar_date)),esc(sleep(x.sleep_seconds)),fmt(x.hrv_last_night_ms)+" ms",fmt(x.resting_hr_bpm)+" bpm"])).join("")):empty("Brak aktualnych pomiarów.")))
   +`<div class="section layout"><section><div class="section-title"><h2>HRV · ms</h2></div>${box(plot(h,{unit:"ms",title:"HRV nocne",color:"#8eb8d3",bandRange:b0!==null&&b1!==null?[b0,b1]:null})+`<p class="chart-caption">Zakres bazowy Garmin ${fmt(b0)}–${fmt(b1)} ms. Zielone pasmo przedstawia ostatni dostępny zakres, nie historyczne zakresy każdego dnia.</p>`+dataTable(h,"ms"))}</section><section><div class="section-title"><h2>Sen · godziny</h2></div>${box(plot(s,{unit:"h",title:"Czas snu",color:"#cce38a",lo:0})+dataTable(s,"h"))}</section></div>`
   +section("Tętno spoczynkowe",box(plot(r,{unit:"bpm",title:"RHR",color:"#8eb8d3"})+dataTable(r,"bpm")))
   +section("Kompletność danych",box(`<p class="small">Sen: ${rs.filter(x=>num(x.sleep_seconds)!==null).length}/${recDays} nocy. HRV: ${rs.filter(x=>num(x.hrv_last_night_ms)!==null).length}/${recDays}. Brak pomiaru nie oznacza zera. Same HRV i RHR nie rozstrzygają o gotowości ani ryzyku urazu.</p>`));
 }
 function analytics(){
  const rs=period(28),groups=["endurance","speed","strength","match","other"];return titleText("Analityka","Objętość w porównywalnych kategoriach oraz kompletność źródeł.")
   +section("Objętość · 28 dni",box(classificationNotice()+table(["Rodzaj","Sesje","Czas zapisu","Obciążenie Garmin"],groups.map(g=>{const a=rs.filter(x=>x.group===g);return tr([esc({endurance:"Biegi tlenowe",speed:"Szybkość",strength:"Siła",match:"Mecze",other:"Inne"}[g]),categoryCount(a.length),esc(formatDuration(sum(a.map(x=>x.duration)))),fmt(sum(a.map(x=>x.load)),1)]);}).join(""))+`<p class="chart-caption">Czas i obciążenie Garmin pochodzą z zapisu urządzenia. Nie porównuj całkowitego dystansu sprintów i spokojnego biegu jako równoważnego bodźca. Sesje z nieprawidłowym GPS mogą zawierać czas/dystans poza właściwym treningiem.</p>`))
   +section("Źródła i ograniczenia",box(table(["Źródło","Status"],[tr(["Garmin",esc(state.phase==="demo"?"Przykładowe dane":"Dane prywatne")]),tr(["FIT",meta.fit==null?"Niedostępny":formatCount(meta.fit.length,"record")]),tr(["Analiza spokojnych biegów",meta.summaryError||meta.summaries==null?"Odczyt niepełny":`${formatCount(meta.summaries.length,"summary")} · maks. 20`]),tr(["Ostatnia udana synchronizacja",esc(stamp((data.imports||[]).find(x=>["succeeded","success"].includes(x.status))?.finished_at))]),tr(["Historia API","Do 300 aktywności, 150 raportów, 1000 serii, 90 dni metryk dziennych"]),tr(["Wersja metody","3.1 · kwalifikowane odcinki FIT"])] .join(""))));
 }
 function noteView(r){
  const n=r.s?.user_notes||"",pain=r.s?.pain_report;const fragments=n.split(/\n+/).filter(Boolean);
  return `<div class="note"><p><strong>${rpeSessionLabel}</strong> · ${r.rpe!==null?fmt(r.rpe,1)+"/10":"Brak pomiaru"}</p><p><strong>Ból / ograniczenia:</strong> ${pain?esc(pain):"Nie zgłoszono danych (nie oznacza 0/10)."}</p><p><strong>Wykonanie:</strong> ${esc(sessionStatusLabel(r.status))}${r.sets.length?` · ${formatCount(r.sets.length,"recordedSet")}`:""}.</p><p><strong>Źródło:</strong> ${esc(r.source)}.</p></div>${n?`<details class="original"><summary>Oryginalny raport i analiza trenera (${formatCount(fragments.length,"paragraph")})</summary><pre>${esc(n)}</pre></details>`:empty("Brak dodatkowych notatek.")}`;
 }
 function detail(r){
  const a=r.a,s=r.summary?.lap;
  const classOptions=Object.entries(types).map(([v,t])=>`<option value="${v}" ${v===r.kind?"selected":""}>${esc(t[0])}</option>`).join("");
  const gs=new Map();for(const x of r.sets.slice().sort((a,b)=>a.exercise_order-b.exercise_order||a.set_number-b.set_number)){const k=x.exercise_name;if(!gs.has(k))gs.set(k,[]);gs.get(k).push(x);}
  let html=`<div class="detail-head"><div><a href="#training" class="small">← Dziennik</a><div class="eyebrow" style="margin-top:12px">${esc(renderDate(r.date))} · ${esc(r.source)}</div><h1>${esc(r.name)}</h1><p class="small">${esc(a?.activity_name||"Raport treningowy")} · klasyfikacja: ${esc(r.classification)}</p></div><div class="detail-actions"><label class="small" for="classification">Rodzaj sesji</label><select id="classification">${classOptions}</select><button data-action="classification" class="primary">Zapisz rodzaj</button></div></div>`;
  html+=metrics([["Czas zapisu",formatDuration(r.duration),"","Cała aktywność"],["Dystans zapisu",r.distance===null?"—":fmt(r.distance/1000,2),"km","Nie zawsze część główna"],["HR zapisu",fmt(a?.average_hr_bpm),"bpm","Nie uśredniaj z odpoczynkiem"],[rpeSessionLabel,fmt(r.rpe,1),r.rpe===null?"":"/10","Raport zawodnika"]]);
  if(s)html+=section("Część biegowa",box(`<div class="readout"><div><small>Okrążenie ${s.index+1}</small><strong>${esc(formatSegmentDuration(s.seconds))}</strong></div><div><small>Tempo</small><strong>${esc(pace(s.seconds/(s.distance/1000)))}</strong></div><div><small>HR</small><strong>${fmt(s.hr)} bpm</strong></div></div><p class="small">${r.summary.quality==="reported_segment"?"Zgodne z zapisanym odcinkiem.":"Kandydat na część główną."} Nie łączymy ze schłodzeniem.</p>`));
  if(a?.segments?.length)html+=section("Zapis meczu · połowy",box(table(["Połowa","Czas","Dystans","HR","Obciążenie Garmin"],a.segments.map((x,i)=>tr([String(i+1),esc(formatDuration(x.duration_s)),num(x.distance_m)===null?"—":fmt(x.distance_m/1000,2)+" km",fmt(x.average_hr_bpm),fmt(x.training_load,1)])).join(""))));
  if(r.fit)html+=section("Analiza FIT",box(`<div id="fitContent">${empty("Pobieranie szczegółowego zapisu…")}</div>`));
  else if(r.a&&meta.fit==null)html+=section("Analiza FIT",box(empty("Nie udało się pobrać informacji o FIT.")+retryButton));
  else if(r.group==="endurance"||r.group==="speed")html+=section("Analiza FIT",box(empty("Brak pliku FIT w bieżącym imporcie. Nie wyznaczamy metryk odcinków z całej aktywności.")));
  if(gs.size)html+=section("Wykonanie treningu siłowego",box([...gs].map(([n,ss])=>`<div class="section-title" style="margin-top:15px"><h3>${esc(n)}</h3><span class="small">${formatCount(ss.length,"set")}</span></div>${table(["Seria","Powt.","Ciężar","RPE serii","Czas"],ss.map(x=>tr([esc(x.set_number),fmt(x.repetitions),num(x.load_kg)===null?"—":fmt(x.load_kg,1)+" kg",fmt(x.rpe,1),esc(formatSegmentDuration(x.duration_seconds))])).join(""))}${ss.some(x=>x.reported_notes)?`<details class="original"><summary>Notatki do ćwiczenia</summary><div class="note">${ss.filter(x=>x.reported_notes).map(x=>`<p><strong>${esc(x.set_number)}.</strong> ${esc(x.reported_notes)}</p>`).join("")}</div></details>`:""}`).join("")));
  html+=section("Raport zawodnika",box(noteView(r)));
  return html;
 }
 function fitSelection(){
  const el=$("fitContent");if(!el||!fitState||!activeSession)return;
  const f=fitState.fit,lap=f.laps[fitState.lap];if(!lap){el.innerHTML=empty("Brak okrążeń w FIT.");return;}
  const rec=f.records.filter(x=>x.t>=lap.start&&x.t<lap.end);const max=Math.max(0,Math.floor((lap.end-lap.start)/1000));
  const from=Math.min(fitState.from,max),to=Math.min(fitState.to,max);
  const selected=rec.filter(x=>x.t>=lap.start+from*1000&&x.t<lap.start+to*1000);
  const running=activeSession.group==="endurance"?selected.filter(x=>num(x.v)!==null&&x.v>=1.5&&x.v<=5.5&&num(x.c)!==null&&x.c>=120&&x.c<=220):selected.filter(x=>num(x.v)!==null&&x.v>=1.5&&x.v<=12&&num(x.c)!==null&&x.c>=100&&x.c<=300);
  const step=Math.max(1,Math.ceil(selected.length/120)),points=Array.from({length:Math.ceil(selected.length/step)},(_,i)=>{const batch=selected.slice(i*step,(i+1)*step);return{label:formatClock((batch[0].t-lap.start)/1000),hr:mean(batch.map(x=>x.h)),speed:mean(batch.map(x=>x.v)),cadence:mean(batch.map(x=>x.c)),power:mean(batch.map(x=>x.p))}});
  const hr=running.filter(x=>num(x.h)!==null),inside=hr.filter(x=>x.h>=130&&x.h<=145).length;
  const lapLabel=(l,i)=>{
   if(l.invalid)return "Podejrzany zapis";
   const main=activeSession.summary?.lap;
   if(main?.index===i)return "Część biegowa";
   if(main&&activeSession.kind==="easy"&&i<main.index)return "Rozgrzewka / etap wstępny (kandydat)";
   if(main&&activeSession.kind==="easy"&&i>main.index&&num(l.cadence)!==null&&l.cadence<120)return "Schłodzenie / marsz (kandydat)";
   return "Okrążenie "+(i+1);
  };
  // Only short contiguous, plausible running records; never present the duration as official sprint time.
  const detected=[];
  if(activeSession.group==="speed"){
   let burst=[];
   const flush=()=>{if(burst.length>=2){const a=burst[0],z=burst[burst.length-1];detected.push({offset:(a.t-lap.start)/1000,samples:burst.length,max:Math.max(...burst.map(x=>x.v)),distance:num(a.d)!==null&&num(z.d)!==null?Math.max(0,z.d-a.d):null});}burst=[];};
   for(const x of selected){const good=num(x.v)!==null&&x.v>=5&&x.v<=12&&num(x.c)!==null&&x.c>=120&&x.c<=300;if(!good||(burst.length&&x.t-burst[burst.length-1].t>1500))flush();if(good)burst.push(x);}flush();
  }
  const sprintHtml=activeSession.group==="speed"&&!lap.invalid?'<h3>Wykryte szybkie fragmenty</h3>'+ (detected.length?table(["Od początku okrążenia","Próbki ≥5 m/s","Szczyt GPS","Dystans fragmentu"],detected.map(x=>tr([esc(formatSegmentDuration(x.offset)),fmt(x.samples),fmt(x.max*3.6,1)+" km/h",x.distance===null?"—":fmt(x.distance,1)+" m"])).join("")):empty("Brak kwalifikujących się fragmentów."))+'<p class="chart-caption">To fragmenty wykryte algorytmicznie, nie pełne powtórzenia. Dystans pomiędzy próbkami nie odpowiada odcinkowi od startu do mety. Nie używaj jako czasu testu 40 m.</p>':"";
  const stats=`<div class="readout"><div><small>Śr. HR · próbki biegu</small><strong>${fmt(mean(hr.map(x=>x.h)),1)} bpm</strong></div><div><small>Tempo · próbki biegu</small><strong>${running.length?esc(pace(1000/mean(running.map(x=>x.v)))):"—"}</strong></div><div><small>Kadencja · próbki biegu</small><strong>${fmt(mean(running.map(x=>x.c)))} kroków/min</strong></div></div>`;
  el.innerHTML=`<div class="small">${formatCount(f.recordCount,"record")} · ${formatCount(f.laps.length,"lap")} · bez danych o pozycji GPS</div>${table(["Etap","Czas","Dystans","HR","Jakość"],f.laps.map((l,i)=>tr([esc(lapLabel(l,i)),esc(formatSegmentDuration(l.seconds)),num(l.distance)===null?"—":fmt(l.distance/1000,2)+" km",fmt(l.hr),l.invalid?"⚠ Wykluczone":"FIT"])).join(""))}<div class="lapbuttons">${f.laps.map((l,i)=>`<button data-action="lap" data-value="${i}" aria-pressed="${fitState.lap===i}">${esc(lapLabel(l,i))}</button>`).join("")}</div>${lap.invalid?`<div class="notice">Prędkość maksymalna przekracza 43,2 km/h. Okrążenie wykluczone z metryk jakości biegu; możliwy błąd lub transport.</div>`:`<div class="selection"><label>Od ${formatClock(from)}<input type="range" id="fitFrom" min="0" max="${max}" step="1" value="${from}"></label><label>Do ${formatClock(to)}<input type="range" id="fitTo" min="0" max="${max}" step="1" value="${to}"></label></div><p class="chart-caption">Zaznacz zakres suwakiem. Próbki biegu · ${fmt(running.length)} z ${fmt(selected.length)} w zaznaczonym zakresie. Przy sprintach te metryki nie zastępują czasu 40 m.</p>${stats}${sprintHtml}${activeSession.kind==="easy"&&hr.length?`<p class="small">HR 130–145 bpm: ${fmt(inside/hr.length*100)}% próbek biegowych.</p>`:""}<h3>Tętno · bpm</h3>${plot(points.map(p=>({label:p.label,y:p.hr})),{title:"HR w zaznaczonym odcinku",unit:"bpm",color:"#8eb8d3",bandRange:activeSession.kind==="easy"?[130,145]:null})}<h3>Prędkość · km/h</h3>${plot(points.map(p=>({label:p.label,y:p.speed===null?null:p.speed*3.6})),{title:"Prędkość",unit:"km/h",lo:0})}<h3>Kadencja · kroków/min</h3>${plot(points.map(p=>({label:p.label,y:p.cadence})),{title:"Kadencja",unit:"kroków/min",color:"#8eb8d3",lo:0})}<h3>Moc · W (jeśli dostępna)</h3>${plot(points.map(p=>({label:p.label,y:p.power})),{title:"Moc",unit:"W",lo:0})}<details class="original"><summary>Tabela zagregowanych próbek</summary>${table(["Czas","HR","km/h","kroków/min","W"],points.map(p=>tr([esc(p.label),fmt(p.hr,1),p.speed===null?"—":fmt(p.speed*3.6,1),fmt(p.cadence),fmt(p.power)])).join(""))}</details>`}`;
 }
 async function loadFit(r){
  if(!state.signedIn||!r?.fit||!r.a)return;
  const id=String(r.a.garmin_activity_id),signal=dashboard.signal;
  try{
   const fit=fitCache.get(id)||await dashboard.api("fitness-dashboard-v3/api?activity="+encodeURIComponent(id));
   if(!dashboard.current(signal)||activeSession!==r)return;
   fitCache.set(id,fit);
   const index=r.summary?.lap?.index??(fit.laps||[]).findIndex(l=>!l.invalid);const i=Math.max(0,index);
   if(!fitState||fitState.id!==id){const l=fit.laps[i];fitState={id,fit,lap:i,from:0,to:l?Math.floor((l.end-l.start)/1000):0};}
   fitSelection();
  }catch(e){if(dashboard.current(signal)&&activeSession===r&&$("fitContent"))$("fitContent").innerHTML=empty("Nie udało się pobrać FIT.")+retryButton;}
 }
 function route(){let h=location.hash.replace(/^#\/?/,"");if(h.startsWith("session/")){try{return{page:"detail",id:decodeURIComponent(h.slice(8))}}catch{return{page:"training"}}}return{page:knownPages.has(h)?h:"overview"};}
 function resetAccount(){
  if((data||meta)&&route().page==="detail")history.replaceState(null,"",location.pathname+location.search+"#overview");
  data=null;meta=null;rows=[];activeSession=null;
  fitCache.clear();fitState=null;
  planOffset=0;planRolling=false;selectedPlan=null;selectedPlanDate=null;
  exercise="";search="";trainingFilter="all";strengthDays=180;runDays=90;recDays=28;overviewDays=7;band=140;
  clearTimeout(toastTimer);$("toast").hidden=true;$("toast").textContent="";
  if(dialog.open)dialog.close();
  $("loginForm").reset();$("otp").value="";$("authMessage").textContent="";
 }
 function entry(phase){
  const login='<button class="primary" data-action="login">Zaloguj się</button>';
  const demo='<button data-action="demo">Wypróbuj demo</button>';
  const retry='<button class="primary" data-action="retry">Spróbuj ponownie</button>';
  const [title,description,actions]={
   checking:["Sprawdzanie sesji…"],
   signedOut:["Twoje treningi i regeneracja","Zaloguj się, aby zobaczyć swoje wyniki. W demo znajdziesz wyłącznie przykładowe dane.",login+demo],
   loading:["Pobieranie Twoich danych…"],
   signingOut:["Wylogowywanie…"],
   authError:["Nie udało się potwierdzić sesji.","Sprawdź połączenie i spróbuj ponownie.",retry],
   logoutError:["Nie udało się zakończyć sesji.","Dane są ukryte. Ponów wylogowanie.",'<button class="primary" data-action="logout">Spróbuj ponownie</button>'],
   error:["Nie udało się pobrać Twoich danych.","Sprawdź połączenie i upewnij się, że masz dostęp do konta.",retry],
  }[phase];
  const failed=phase.toLowerCase().endsWith("error");
  return `<section class="entry${failed?" error":""}"${failed?' role="alert"':""}><div class="eyebrow">Athlete Performance Hub</div><h1>${title}</h1>${description?`<p>${description}</p>`:""}${actions?`<div class="actions">${actions}</div>`:""}</section>`;
 }
 function render(){
  const {phase,signedIn,fetchedAt,partial}=state;
  const demo=phase==="demo",busy=["checking","loading","signingOut"].includes(phase);
  const status={
   checking:"Sprawdzanie sesji…",signedOut:"Brak aktywnej sesji",demo:"DEMO · przykłady",
   loading:"Pobieranie…",ready:"Prywatne dane",refreshing:"Odświeżanie…",stale:"Dane nieaktualne",
   error:"Dane niedostępne",authError:"Sesja niepotwierdzona",signingOut:"Wylogowywanie…",logoutError:"Błąd wylogowania",
  };
  if(data!==state.data){fitCache.clear();fitState=null;}
  ({data,meta}=state);
  $("status").className="status "+(phase==="ready"?"live":"");
  $("status").textContent=status[phase];
  $("refresh").hidden=!signedIn||!data;
  $("refresh").disabled=phase==="refreshing";
  $("account").hidden=!signedIn&&!demo;
  $("account").textContent=signedIn?"Konto":"Zaloguj się";
  $("view").setAttribute("aria-busy",String(busy));
  const banner=$("banner");
  if(!data){
   $("nav").replaceChildren();$("footer").textContent="";
   banner.hidden=true;banner.replaceChildren();
   $("view").innerHTML=entry(phase);
   return;
  }
  const warnings=[];
  if(demo)warnings.push("Tryb demonstracyjny. Wszystkie wyniki są przykładowe. Zmiany pozostaną tylko w demo.");
  if(state.stale)warnings.push("Nie udało się odświeżyć danych. Wyświetlam ostatnie dostępne wyniki.","Ostatnie udane pobranie (Warszawa) · "+stamp(fetchedAt));
  if(partial)warnings.push("Część danych rozszerzonych jest chwilowo niedostępna.");
  if(meta.planError)warnings.push(planMessages.unavailable);
  if(meta.summaryError)warnings.push("Podsumowania spokojnych biegów są niepełne.");
  banner.hidden=!warnings.length;
  banner.innerHTML=warnings.map(w=>`<p>${esc(w)}</p>`).join("")+(phase==="stale"?'<button data-action="retry">Spróbuj ponownie</button>':"");
  rows=sessions(data,meta);const rt=route();page=rt.page;activeSession=rt.id?rows.find(r=>r.key===rt.id):null;
  $("nav").innerHTML=nav.map(([k,n],i)=>`<a href="#${k}" class="${k===page||(page==="detail"&&k==="training")?"active":""}" ${k===page?'aria-current="page"':""}><span class="number">${String(i+1).padStart(2,"0")}</span>${esc(n)}</a>`).join("");
  $("view").innerHTML=page==="detail"?(activeSession?detail(activeSession):titleText("Szczegóły niedostępne","Nie znaleziono sesji w dostępnej historii.")+`<a href="#training">Wróć do dziennika</a>`):({overview,planner,training,running,speed,strength,recovery,analytics}[page]||overview)();
  if(activeSession&&!canEditPreferences(meta))$("view").querySelector(".detail-actions")?.remove();
  $("footer").textContent="Athlete Performance Hub 3.0 · "+(demo?"Tryb demonstracyjny":"Prywatne dane · Pobrano (Warszawa) "+stamp(fetchedAt))+" · "+(data.as_of?"Stan "+stamp(data.as_of):"Garmin + raporty")+" · wersja metody FIT 3.1";
  if(activeSession?.fit&&(phase!=="refreshing"||fitCache.has(String(activeSession.a?.garmin_activity_id))))loadFit(activeSession);
 }
 function toast(msg){$("toast").textContent=msg;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,4200);}
 async function savePref(body){
  if(state.phase==="demo"){if(body.action==="favorite"){let a=meta.favorites||[];meta.favorites=body.value?[...new Set([...a,body.name])]:a.filter(x=>x!==body.name);}else meta.classifications={...meta.classifications,[body.key]:body.value};render();toast("Tryb demonstracyjny · zmiana tylko w tej sesji.");return;}
  if(!state.signedIn||!data||!canEditPreferences(meta))return;
  const signal=dashboard.signal;
  try{
   const result=await dashboard.api("fitness-dashboard-v3/api",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   if(!dashboard.current(signal))return;
   if(!canEditPreferences(result))throw new Error();
   meta.favorites=result.favorites;meta.classifications=result.classifications;
   render();toast("Zapisano na koncie.");
   if(body.action==="classify")await dashboard.load();
  }catch{
   if(dashboard.current(signal))toast("Nie zapisano zmiany. Sprawdź połączenie i spróbuj ponownie.");
  }
 }
 $("view").addEventListener("click",async ev=>{
  const b=ev.target.closest("button[data-action]");if(!b)return;const {action,target,value,name}=b.dataset;
  if(action==="login")return openAccount();
  if(action==="demo")return dashboard.demo();
  if(action==="retry")return dashboard.load();
  if(action==="logout")return dashboard.logout();
  if(!data)return;
  if(action==="plan-week"){planOffset=Math.max(-24,Math.min(24,planOffset+Number(value)));selectedPlan=null;selectedPlanDate=null;render();}
  if(action==="plan-current"){planOffset=0;selectedPlan=null;selectedPlanDate=null;render();}
  if(action==="plan-mode"){planRolling=value==="rolling";planOffset=0;selectedPlan=null;selectedPlanDate=null;render();}
  if(action==="plan-day"){selectedPlanDate=value;selectedPlan=null;render();}
  if(action==="plan-select"){selectedPlan=value;selectedPlanDate=target;render();}
  if(action==="range"){if(target==="overview")overviewDays=Number(value);if(target==="running")runDays=Number(value);if(target==="strength")strengthDays=Number(value);if(target==="recovery")recDays=Number(value);render();}
  if(action==="exercise"){exercise=name;render();}
  if(action==="favorite"){b.disabled=true;await savePref({action:"favorite",name,value:!(meta.favorites||[]).includes(name)});b.disabled=false;}
  if(action==="classification"&&activeSession){b.disabled=true;await savePref({action:"classify",key:activeSession.key,value:$("classification").value});b.disabled=false;}
  if(action==="lap"&&fitState){const l=fitState.fit.laps[Number(value)];if(l){fitState.lap=Number(value);fitState.from=0;fitState.to=Math.max(0,Math.floor((l.end-l.start)/1000));fitSelection();}}
 });
 $("view").addEventListener("change",ev=>{const id=ev.target.id,v=ev.target.value;if(id==="hrBand"){band=Number(v);render();}if(id==="trainingFilter"){trainingFilter=v;render();}if(id==="fitFrom"&&fitState){fitState.from=Math.min(Number(v),fitState.to);fitSelection();}if(id==="fitTo"&&fitState){fitState.to=Math.max(Number(v),fitState.from);fitSelection();}});
 $("view").addEventListener("input",ev=>{if(ev.target.id==="exerciseSearch"){search=ev.target.value;$("exerciseChoices").innerHTML=strengthChoices(exerciseGroups(rows));}});
 window.addEventListener("hashchange",()=>{fitState=null;render();window.scrollTo(0,0);});
 $("refresh").addEventListener("click",()=>dashboard.load());
 $("banner").addEventListener("click",ev=>{
  if(ev.target.closest('[data-action="retry"]'))dashboard.load();
 });
 function openAccount(){
  $("logout").hidden=!state.signedIn;$("setPassword").hidden=!state.signedIn;
  dialog.showModal();
 }
 $("account").addEventListener("click",openAccount);
 $("closeAccount").addEventListener("click",()=>dialog.close());
 const msg=x=>$("authMessage").textContent=x;
 async function signIn(attempt,failure){
  const signal=dashboard.signal;
  msg("Logowanie…");
  try{
   const result=await attempt();
   if(signal.aborted)return;
   if(result.error)return msg(failure);
   $("password").value="";$("otp").value="";
   await dashboard.load();
  }catch{if(!signal.aborted)msg(failure);}
 }
 $("loginForm").addEventListener("submit",e=>{
  e.preventDefault();
  signIn(()=>client.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value}),"Nie udało się zalogować. Sprawdź adres i hasło.");
 });
 $("otpSend").addEventListener("click",async()=>{
  if(!$("email").value.trim())return msg("Podaj adres e-mail.");
  const signal=dashboard.signal;
  const r=await client.auth.signInWithOtp({email:$("email").value.trim(),options:{emailRedirectTo:location.origin+location.pathname}}).catch(()=>({error:true}));
  if(!signal.aborted)msg(r.error?"Nie wysłano wiadomości.":"Sprawdź e-mail (link lub kod).");
 });
 $("otpVerify").addEventListener("click",()=>{
  signIn(()=>client.auth.verifyOtp({email:$("email").value.trim(),token:$("otp").value.trim(),type:"email"}),"Nieprawidłowy kod.");
 });
 $("setPassword").addEventListener("click",async()=>{
  if($("password").value.length<10)return msg("Wpisz nowe hasło (min. 10 znaków).");
  const signal=dashboard.signal;
  const r=await client.auth.updateUser({password:$("password").value}).catch(()=>({error:true}));
  if(signal.aborted)return;
  $("password").value="";msg(r.error?"Nie zmieniono hasła.":"Hasło ustawione.");
 });
 $("logout").addEventListener("click",()=>dashboard.logout());
 await dashboard.start();
})().catch(err=>{document.getElementById("banner").hidden=false;document.getElementById("banner").textContent="Błąd inicjalizacji. Odśwież stronę.";console.error(err);});
