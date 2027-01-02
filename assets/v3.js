import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {types,num,fmt,mean,sum,time as formatClock,pace,sleep,date,day,local,inRange,esc,canonical,sessions,missingParts,exerciseGroups,bestSet,compareExercise,unconfirmedLoads} from './v3-model.js';
import {loadBasis} from './v3-load.js';
import {createDashboard,canEditPreferences,hasClassificationSources,classifiedCount} from './v3-state.js';
import {offlineText,startEnded} from './v3-start.js';
import {formatDuration,formatSegmentDuration,formatCount,countedUnit,sessionStatusLabel,activityStatusLabel,hrvStatusLabel} from './v3-format.js';
import {buildSchedule,scheduleDay,suggestMatches,summarizePeriod,planPeriod,planHref,parsePlanTarget,findPlanEntry} from './v3-plan.js';
import {freshnessView} from './v3-freshness.js';
import {parsePrescription} from './v3-prescription.js';
import {boundSave,createStrengthDrafts,draftItems,draftProgress,itemProgress,workingCount,workingLabel,rowResult,rowStatus,savedReports,setRecord,strengthCheck,strengthItems,strengthReport} from './v3-strength.js';
import {nearestPick,readingParts,stepPick,timeChart,valueText} from './v3-chart.js';
import {missingRuns,readRunPages,supportsPages} from './v3-run-pages.js';
import {latestRun,runDefaults,runViews,runsMany,runsOf} from './v3-run-progress.js';
import {environmentOf,environments,lapRoles,mainPart,partReasons,partTitle,provenance,scopeProof,summaryLimit,unsortedRuns} from './v3-main-part.js';
import {shapeGroups} from './v3-run-structure.js';
import {coverageText,environmentLegend,firstToLast,gapNotes,segmentCharts,historyTable,partMetrics,segmentsTable,runHeadline,trendCharts,trendPoints,watchNote} from './v3-run-view.js';
import {hrCurve,phasesTable,repetitionsTable,repetitionView} from './v3-run-intervals.js';
import {halvesView as partHalvesView,partActivity} from './v3-run-fit.js';
import {earliest} from './v3-archive.js';
import {coverageNotes,historyIncomplete,historyState,limits,responseCoverage} from './v3-coverage.js';
import {exerciseHistory,priorTrainingSet} from './v3-history.js';
import {comparePlan,missingRecords,planSetsView} from './v3-plan-sets.js';
import {historyView,reportCopy,strengthView} from './v3-strength-view.js';
import {availableRanges,exerciseSelection,exerciseStatus,favoriteButton,pickerBody,pickerToggle,sortExercises,wholeHistory,widerRange} from './v3-exercises.js';
import {byMonth,customPeriod,groups as journalGroups,isFiltered,journalDefaults,journalRange,journalResult,periods as journalPeriods,portion,statusOptions} from './v3-journal.js';
import {fragmentScope,lapName,lapRole,measured,newestFirst,recordedScopes,reportedLabel,startTime,wholeRecord} from './v3-running.js';
import {accountView,passwordFailure,passwordProblem,signInFailure} from './v3-account.js';
import {awakeText,createAwake} from './v3-awake.js';
import {anchorOrder,heldOffset,trackedElements} from './v3-focus.js';
import {detailSections,fitChoiceFrom,fitPartFor,fitParts,fitSelectionFor,halvesNote,lapLength,neighbourLap,partNames,readFragment,recordedExercises} from './v3-detail.js';
import {runningSamples,sampleStats,selectSamples} from './v3-samples.js';
import {allLaps,everySecondLap,lapCompareView,toggleLap} from './v3-lap-compare.js';
import {volume} from './v3-analytics.js';
import {pairView} from './v3-week-compare.js';
import {stepWeek,weekAt,weekChart,weekMetrics,weekPeriods,weekReading,weekStart,weeklyVolume} from './v3-weeks.js';
import {filterMatches,isMatchFiltered,matchDefaults,matchPeriods,matchPortion,matchReport,matchRoles,matchView,meetings,orderUnknown} from './v3-matches.js';
import {matchPair,matchPairDefaults,matchPairView} from './v3-match-pair.js';
import {resultSummary,setColumns,setText} from './v3-sets.js';
import {pairDefaults,runPairView} from './v3-run-pair.js';
import {comparisonView} from './v3-exercise-compare.js';
import {menu,moduleList,moduleSwitch,pages as knownPages} from './v3-sections.js';
import {anchorScroll,createNavigation,findAnchor,returnLabel} from './v3-navigation.js';
import {daySummary,isLongText,latestMeasure,painText,priorityText,recentPain,selectToday,unitActions} from './v3-today.js';
import {sessionMark,sessionStatus,statusLabels,statusMark} from './v3-status.js';
import {displayName,recentHead,recentRow} from './v3-recent.js';
import {executionSection,factsView,planFacts} from './v3-unit.js';
import {planListView,planTotalsText,rangeText,unitParameters,weekView} from './v3-week-view.js';
import {baselineOf,nightsView,recoveryView} from './v3-recovery.js';
import {confirmView,createReportDrafts,editAction,fieldState,isCorrection,rebase,reportAction,reportFields,reportForm,reportHistory,reportNotes,reportTarget,saveBody,saveFailure,submission,withReports} from './v3-report.js';
import {createBody,createManualDraft,describe,isManual,manualFailure,manualForm,readManual,sameDayNote} from './v3-manual.js';
import {candidateList,canLink,isSession,linkBody,linkCandidates,linkFailure,linkSummary} from './v3-link.js';
import {createStep,createdStep,doneStep,newSession,firstChoice,otherChoice,releasedSave,saveForm,saveOverview,saveProblem,saveTargets,setsBody,setsStep,settleSave,strengthFailure} from './v3-strength-save.js';
import {createDemo,demoStorage} from './v3-demo.js';
import {createWorkoutProgress,isWorkoutStarted,savedWorkout,workoutParameterView,workoutStagePreview,workoutStages} from './v3-workout.js';
(async function app(){
 const $=id=>document.getElementById(id);
 const client=createClient("https://ajleirrusjtxsalisfqq.supabase.co", "sb_publishable_MvRqqPL872YpNFSErDcVOw_sAMMldgM",{auth:{detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
 const base="https://ajleirrusjtxsalisfqq.supabase.co/functions/v1/";
 const key="sb_publishable_MvRqqPL872YpNFSErDcVOw_sAMMldgM";
 let planOffset=0,planRolling=false,schedule=null,suggestions=new Map(),lastPlanFocus=null,openedUnit=null;
 let workout=null;
 const navigation=createNavigation(history,location);
 let shown=null,openedLink=null,returning=null;
 history.scrollRestoration="manual";
 const workoutProgress=createWorkoutProgress();
 const strengthDrafts=createStrengthDrafts();
 // Demo ma własne szkice w pamięci i własne zapisy FIT, więc nie sięga do szkiców konta ani do serwera.
 const demoProgress=createWorkoutProgress(demoStorage),demoStrength=createStrengthDrafts(demoStorage);
 let demoFit=null;
 const inDemo=()=>state.phase==="demo";
 const demoData=()=>{const {data,meta,fit}=createDemo();demoFit=fit;for(const drafts of [demoProgress,demoStrength])drafts.setAccount("demo");return {data,meta};};
 const progressStore=()=>inDemo()?demoProgress:workoutProgress,strengthStore=()=>inDemo()?demoStrength:strengthDrafts;
 const reportDrafts=createReportDrafts();
 const manualDraft=createManualDraft();
 const dialog=$("accountDialog"),reportDialog=$("reportDialog"),manualDialog=$("manualDialog"),linkDialog=$("linkDialog"),saveDialog=$("saveDialog");
 // Raporty zapisane w tej karcie, zanim pokażą je kolejne pobrane dane.
 const sentReports=new Map();
 let reportOpen=null,reportBusy=false,manualOpen=null,linkOpen=null,saveOpen=null;
 const dashboard=createDashboard({
  auth:client.auth,demoData,reset:resetAccount,render,renderHistory,
  setWorkoutAccount:id=>{for(const drafts of [workoutProgress,strengthDrafts,reportDrafts,manualDraft])drafts.setAccount(id);},
  suspendWorkout:()=>{workoutProgress.suspend();strengthDrafts.suspend();reportDrafts.suspend();manualDraft.suspend();},
  request:(endpoint,token,options)=>fetch(base+endpoint,{
   ...options,cache:"no-store",signal:AbortSignal.any ? AbortSignal.any([options.signal,AbortSignal.timeout(30000)]) : options.signal,
   headers:{Authorization:"Bearer "+token,apikey:key,...options.headers}
  })
 });
 const {state}=dashboard;
 let data=null,meta=null,rows=[],page="overview",activeSession=null,exercise="",search="",exercisesOpen=false,favoritesOpen=false,journal={...journalDefaults},strengthDays=180,runDays=90,recDays=28,matchCount=matchPortion,weekCount=8,weekMetric="count",charts=new Map(),chartPicks={},fitState=null,fitChoice=null,fitPart="",fitCache=new Map(),missingExercise="",pressed=null,toastTimer=null,loadedAt=null,wantedSession="";
 function loadChange(delta){
  if(delta===0)return "Ciężar bez zmian (0 kg)";
  const amount=Math.abs(delta).toLocaleString("pl-PL");
  return delta>0?`Wzrost ciężaru (+${amount} kg)`:`Spadek ciężaru (−${amount} kg)`;
 }
 // Różne sposoby liczenia ciężaru: zapisane liczby dosłownie, bez różnicy i oceny.
 function loadNotes(groups){
  const pair=unconfirmedLoads(groups),mixed=new Set(groups.map(bestSet).filter(Boolean).map(loadBasis)).size>1;
  return (pair?loadPair(pair):"")+(mixed?'<p class="small warn">W tym okresie ciężar zapisywano na różne sposoby, np. łącznie i na jeden hantel. Różnica wysokości punktów na wykresie nie musi oznaczać zmiany ciężaru.</p>':"");
 }
 function loadPair({current,previous,date:before,latest}){
  const line=(day,set)=>`<li>${date(day)}: ${esc(num(set.load_kg).toLocaleString("pl-PL"))} kg × ${esc(set.repetitions)}, RPE ${esc(fmt(set.rpe,1))}. ${set.reported_notes?`Notatka: ${esc(set.reported_notes)}`:"Bez informacji, jak liczono ciężar."}</li>`;
  return `<div class="note"><strong>Bez oceny zmiany ciężaru</strong><p>Seria nr ${esc(current.set_number)}: nie można potwierdzić, że ciężar liczono tak samo.</p><ul>${line(before,previous)}${line(latest,current)}</ul></div>`;
 }
 const renderDate=d=>d?date(d)+"."+String(d).slice(0,4):"—";
 const titleText=(name,sub,extra="")=>`<div class="page-head"><div><h1>${esc(name)}</h1><p>${esc(sub)}</p></div>${extra}</div>`;
 const range=(name,opts,value,label="Zakres dat")=>`<div class="range" role="group" aria-label="${label}">${opts.map(([n,l])=>`<button data-action="range" data-target="${name}" data-value="${n}" aria-pressed="${n===value}">${esc(l)}</button>`).join("")}</div>`;
 const section=(name,body,aside="")=>`<section class="section"><div class="section-title"><h2>${esc(name)}</h2>${aside}</div>${body}</section>`;
 const box=(body)=>`<div class="block">${body}</div>`;
 const empty=(v)=>`<p class="empty">${esc(v)}</p>`;
 const metrics=(values)=>`<div class="metrics">${values.map(([l,v,u,f])=>`<div class="metric"><div class="eyebrow">${esc(l)}</div><span class="value">${esc(v)}${u?` <span class="unit">${esc(u)}</span>`:""}</span><div class="foot">${esc(f||"")}</div></div>`).join("")}</div>`;
 const table=(headers,trs)=>`<div class="tablewrap"><table class="table"><thead><tr>${headers.map(x=>`<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${trs}</tbody></table></div>`;
 const tr=cells=>`<tr>${cells.map(c=>`<td>${c}</td>`).join("")}</tr>`;
 const setsTable=sets=>{const columns=setColumns(sets);return `<div class="set-list">${table(columns.map(x=>x.label),sets.map(s=>tr(columns.map(x=>esc(x.value(s)??"—")))).join(""))}</div>`;};
 const sessionHref=r=>"#session/"+encodeURIComponent(r.key);
 const link=(r,txt,className="")=>`<a${className?` class="${className}"`:""} href="${sessionHref(r)}">${esc(txt||r.name)}</a>`;
 const rpeSessionLabel="Odczuwany wysiłek (RPE sesji)";
 const scopeLine=(label,duration,distance)=>`<span class="scope"><small>${esc(label)}</small> <span>${esc((distance===null?"":fmt(distance/1000,2)+" km · ")+duration)}</span></span>`;
 // Każda para czasu i dystansu pochodzi z jednego, podpisanego zakresu.
 const scopeLines=(r,withDistance)=>recordedScopes(r).map(x=>({...x,distance:withDistance?x.distance:null}))
  .filter(x=>x.duration!==null||x.distance!==null).map(x=>scopeLine(x.label,formatDuration(x.duration),x.distance));
 // W Dzienniku wiersz ma też godzinę i nazwę z Garmina, bo po niej można szukać.
 const sessionRow=(r,{journal=false}={})=>{
  const part=r.group==="endurance"?mainPart(r,fitMeta()):null;
  const scopes=r.group==="strength"?[]:scopeLines(r,r.group==="endurance");
  if(part?.values)scopes.push(scopeLine(partTitle(part),formatDuration(part.values.seconds.value),part.values.distance.value));
  let right=scopes.join("")||"—";
  if(r.group==="strength")right=esc(r.sets.length?formatCount(r.sets.length,"set")+(r.rpe===null?"":" · RPE sesji "+fmt(r.rpe,1)):formatDuration(r.duration));
  return `<a class="sessionrow${scopes.length>1?" scoped":""}" href="#session/${encodeURIComponent(r.key)}"><div><div class="mono">${esc(date(r.date))}${journal&&startTime(r)?` <small>${esc(startTime(r))}</small>`:""}</div><span class="type ${esc(r.group)}">${esc(r.group==="endurance"?"TLEN":r.group==="speed"?"SZYBKOŚĆ":r.group==="strength"?"SIŁA":r.group==="match"?"MECZ":r.group==="recovery"?"MOBILN.":"INNE")}</span></div><div><strong>${esc(r.name)}</strong>${journal&&r.a?.activity_name?`<span class="meta">${esc(r.a.activity_name)}</span>`:""}<span class="meta">${isManual(r)?`<span class="manual-tag">${esc(r.source)}</span>`:esc(r.source)}${r.fit?" · FIT":""}${journal&&activityStatusLabel(r)!=="Wykonano"?" · "+esc(activityStatusLabel(r)):r.status!=="completed"?" · "+esc(sessionStatusLabel(r.status)):""}</span></div><div class="data"><div>${right}</div><span class="muted">›</span></div></a>`;
 };
 const list=(rs,msg="Brak sesji w tym zakresie.")=>rs.length?rs.map(r=>sessionRow(r)).join(""):empty(msg);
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
 // Czas wewnątrz jednej aktywności FIT. Wykresy z datami rysuje timeChart.
 function plot(points,{unit="",title="",color="#cce38a",lo=null,hi=null,reverse=false}={}){
  const valid=points.map(p=>num(p.y)).filter(v=>v!==null);
  if(!valid.length)return empty("Brak pomiarów do wykresu.");
  const W=690,H=220,L=51,R=18,T=15,B=38;
  let ymin=lo??Math.min(...valid),ymax=hi??Math.max(...valid);
  const pad=Math.max((ymax-ymin)*.12,unit==="bpm"?3:1);
  if(lo===null)ymin=Math.max(0,ymin-pad);if(hi===null)ymax+=pad;
  if(ymax<=ymin)ymax=ymin+1;
  const X=i=>L+i*(W-L-R)/Math.max(1,points.length-1);
  const Y=v=>T+(reverse?(v-ymin):(ymax-v))/(ymax-ymin)*(H-T-B);
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`;
  for(let i=0;i<5;i++){let val=ymin+(ymax-ymin)*i/4;svg+=`<line class="axis" x1="${L}" x2="${W-R}" y1="${Y(val)}" y2="${Y(val)}"/><text x="${L-8}" y="${Y(val)+4}" text-anchor="end">${esc(unit==="pace"?formatClock(val):fmt(val,unit==="h"?1:0))}</text>`}
  for(let i=1;i<points.length;i++){let a=num(points[i-1].y),b=num(points[i].y);if(a!==null&&b!==null)svg+=`<line x1="${X(i-1)}" y1="${Y(a)}" x2="${X(i)}" y2="${Y(b)}" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`;}
  if(points.length<=40)points.forEach((p,i)=>{const y=num(p.y);if(y!==null)svg+=`<circle cx="${X(i)}" cy="${Y(y)}" r="3" fill="${color}"><title>${esc(p.label)}: ${esc(unit==="pace"?formatClock(y):fmt(y,1))} ${esc(unit==="pace"?"/km":unit)}</title></circle>`;});
  for(const i of [...new Set([0,Math.floor((points.length-1)/2),points.length-1])])svg+=`<text x="${X(i)}" y="${H-10}" text-anchor="${i===0?"start":i===points.length-1?"end":"middle"}">${esc(points[i].label)}</text>`;
  svg+="</svg>";
  return `<div class="chart">${svg}</div>`;
 }
 // Wybór pomiaru należy do wykresu, a w sile także do ćwiczenia.
 const chart=(id,points,options,pickId=id)=>{charts.set(id,{pickId,reading:pick=>readingParts(points,options,pick),step:(pick,n)=>stepPick(points,pick,n),nearest:(x,y)=>nearestPick(points,options,x,y)});return timeChart(points,{...options,id},chartPicks[pickId]);};
 // Wykresy ze wspólnym wyborem pokazują ten sam trening.
 function pickOnChart(id,pick){
  const pickId=charts.get(id)?.pickId;
  if(!pickId||!pick)return;
  chartPicks={...chartPicks,[pickId]:pick};
  for(const [own,shown] of charts){
   const root=shown.pickId===pickId?$("view").querySelector(`[data-chart="${own}"]`):null;
   if(root)paintPick(root,$("chart-"+own),shown.reading(pick));
  }
 }
 function paintPick(root,area,reading){
  area.setAttribute("aria-valuenow",reading.index+1);area.setAttribute("aria-valuetext",reading.text);
  root.querySelector(".chart-guide").style.left=reading.left+"%";
  const dot=root.querySelector(".chart-pick");
  if(dot){dot.hidden=reading.top===null;Object.assign(dot.style,{left:reading.left+"%",top:(reading.top??0)+"%"});}
  root.querySelector(".chart-reading-text").innerHTML=reading.html;
  for(const b of root.querySelectorAll(".chart-steps button"))b.setAttribute("aria-disabled",Number(b.dataset.value)<0?reading.index===0:reading.index===reading.total-1);
 }
 function stepChart(id,step){const shown=charts.get(id);if(shown)pickOnChart(id,shown.step(chartPicks[shown.pickId],step));}
 function dataTable(points,unit){return `<details class="original value-table"><summary>Tabela wartości</summary>${table(["Data","Wartość",...(points.some(p=>p.href)?["Źródło"]:[])],points.map(p=>tr([esc(renderDate(p.date)),num(p.y)===null?"—":esc(valueText(num(p.y),unit)),...(p.href?[`<a href="${esc(p.href)}">Trening</a>`]:[])])).join(""))}</details>`;}
 function getInsights(){
  const o=[],d3=daily(3),current=lastDaily(),groups=exerciseGroups(rows),latestDate=day();
  if(d3.length){const s=mean(d3.map(x=>x.sleep_seconds));if(s!==null&&s<7*3600)o.push({title:"Krótki sen w ostatnich 3 nocach",evidence:`Średnia ${sleep(s)} · ${d3.filter(x=>num(x.sleep_seconds)!==null).length}/3 pomiarów.`,action:"Uwzględnij świeżość i samopoczucie przed intensywną jednostką."});}
  const pain=recentPain(rows,day());
  if(pain)o.push({title:pain.none?"Ostatni raport: 0/10 bólu":"Ostatni raport bólu",evidence:`${renderDate(pain.date)} · ${pain.reports.map(x=>`„${x.text.length>180?x.text.slice(0,180).trimEnd()+"…":x.text}”${x.partial?" (trening wykonany częściowo)":""}`).join(" · ")}`,action:"Sprawdź aktualne objawy. Ten zapis nie potwierdza gotowości do treningu.",rows:pain.reports.map(x=>x.row)});
  const comparisons=[...groups].map(([n,g])=>({n,c:compareExercise(g),g})).filter(x=>x.c);
  const changes=comparisons.filter(x=>x.c.delta!==0)
   .sort((a,b)=>b.c.latest.localeCompare(a.c.latest)||Math.abs(b.c.delta)-Math.abs(a.c.delta));
  for(const x of changes.slice(0,2)){const c=x.c;const currentRpe=fmt(c.current.rpe,1),prevRpe=fmt(c.previous.rpe,1);o.push({title:x.n+" · "+loadChange(c.delta),evidence:`${date(c.date)}: ${fmt(c.previous.load_kg,1)} kg × ${c.previous.repetitions} @${prevRpe}; ${date(c.latest)}: ${fmt(c.current.load_kg,1)} kg × ${c.current.repetitions} @${currentRpe}.`,action:"Sprawdź, czy w obu seriach technika i zakres ruchu były podobne.",row:x.g[0].row});}
  if(!o.length&&comparisons.length)return empty("Brak nowych obserwacji.");
  if(!o.length)o.push({title:"Za mało danych do wniosków",evidence:"Brak porównywalnych serii lub odpowiednich pomiarów.",action:"Uzupełnij raporty treningowe i zsynchronizuj Garmin."});
  return o.slice(0,3).map(x=>`<article class="insight"><div><strong>${esc(x.title)}</strong><p>${esc(x.evidence)}</p>${(x.rows??(x.row?[x.row]:[])).map((r,i,all)=>`<p>${link(r,"Źródło · "+date(r.date)+(all.length>1?" · "+r.name:""))}</p>`).join("")}</div><div class="next"><div class="eyebrow">Kolejny krok</div><p>${esc(x.action)}</p></div></article>`).join("");
 }
 const weekdayNames=["Niedziela","Poniedziałek","Wtorek","Środa","Czwartek","Piątek","Sobota"];
 const weekday=d=>weekdayNames[new Date(d+"T12:00:00Z").getUTCDay()];
 const planMessages={unavailable:"Nie udało się pobrać planu",empty:"Brak ustalonego planu"};
 // Uwaga o zakresie danych stoi przy wyniku, który z nich korzysta. Demo nie pobiera danych.
 const coverageNote=(keys,days=null)=>state.phase==="demo"?"":coverageNotes(data,meta,keys,{...(typeof days==="string"?{from:days}:{days}),formatDate:renderDate}).map(x=>`<p class="small coverage${x.warn?" warn":""}">${esc(x.text)}</p>`).join("");
 // Jedna informacja na widok: czy historia od podanej daty jest kompletna, w drodze czy niedostępna.
 const historyOf=from=>state.phase==="demo"?{kind:"demo",text:"",warning:""}:historyState(data,dashboard.history.status,from,{formatDate:renderDate});
 function historyLine(from){
  const {kind,text,warning}=historyOf(from);
  return (text?`<p class="small">${esc(text)}</p>`:"")+(warning?`<p class="small warn">${esc(warning)}</p>`:"")
   +(kind==="error"&&state.phase!=="refreshing"?'<button data-action="history-retry">Pobierz ponownie</button>':"");
 }
 const historyBox=(id,from)=>`<div class="history-state" id="${id}" role="status">${historyLine(from)}</div>`;
 const retryButton='<button data-action="retry">Spróbuj ponownie</button>';
 const confirmedReport=session=>["completed","partial"].includes(session?.s?.status);
 // Zapis działa tylko na prywatnych danych i na serwerze, który go obsługuje.
 const reportsEnabled=()=>state.signedIn&&data?.capabilities?.reports===1;
 const correctionsEnabled=()=>reportsEnabled()&&data.capabilities.corrections===1;
 const manualEnabled=()=>state.signedIn&&data?.capabilities?.manual_sessions===1;
 const manualAccess=()=>manualEnabled()?`<button class="primary" data-action="manual">${manualDraft.started()?"Dokończ dodawanie":"Dodaj trening"}</button>`
  :`<p class="small">${state.phase==="demo"?"W trybie demonstracyjnym nie dodasz treningu.":"Ręczne dodawanie treningów nie jest jeszcze włączone na serwerze."}</p>`;
 const savingEnabled=()=>inDemo()||manualEnabled()&&data.capabilities.sets===1;
 const linkEnabled=()=>state.signedIn&&data?.capabilities?.links===1;
 function reportButton(r,className="plain",action=reportAction){
  const target=r&&reportTarget(r),label=target&&reportsEnabled()?action(r,reportDrafts.started(target)):"";
  return label?`<button data-action="report" data-target="${esc(target)}" class="${className}">${label}</button>`:"";
 }
 function reportLink({plan,session},className=""){
  if(!session)return "";
  const reportDate=session.date&&session.date!==plan.plan_date?" z "+date(session.date):"";
  return link(session,(confirmedReport(session)?"Zobacz wykonanie":"Otwórz raport")+reportDate,className);
 }
 function planEntry(entry,{otherDate=false,report=false}={}){
  const {plan,status}=entry;
  const href=planHref(plan,schedule.entries);
  const title=planTitle(entry);
  const info=[plan.duration_label,plan.intensity].filter(Boolean).map(esc).join(" · ");
  return `<li class="agenda-item">${statusMark(status)}<a class="agenda-title" href="${esc(href)}" aria-label="${esc("Plan · "+title)}">${esc(title)}</a>
   ${otherDate?`<span class="small">Plan z ${esc(date(plan.plan_date))}</span>`:""}
   ${info?`<span class="small">${info}</span>`:""}${reportLink(entry)}${report?settledReport(entry):""}</li>`;
 }
 // Tylko jednoznacznie powiązany i wykonany trening.
 const settledReport=({status,session})=>["completed","partial"].includes(status)&&confirmedReport(session)?reportButton(session):"";
 function activityEntry(r){
  return `<li class="agenda-item">${sessionMark(r.s,activityStatusLabel(r))}
   <a class="agenda-title" href="#session/${encodeURIComponent(r.key)}">${esc(nameOf(r))}</a>
   ${r.duration!==null?`<span class="small">${r.group==="strength"?esc(formatDuration(r.duration)):scopeLines(r,false).join("")}</span>`:""}${reportButton(r)}</li>`;
 }
 const agenda=items=>items?`<ul class="agenda">${items}</ul>`:"";
 // „Do sprawdzenia” to tylko prezentacja. Rozliczenie planu nadal korzysta z entry.status.
 const shownStatus=entry=>suggestions.has(entry)?"review":entry.status;
 function candidateView(row,primary=false){
  const facts=[row.distance===null?"":`${fmt(row.distance/1000,2)} km`,row.duration===null?"":formatDuration(row.duration),row.fit?"FIT":""].filter(Boolean).join(" · ");
  return `<section class="plan-candidate"><h4>Zapis Garmina z tego dnia</h4><p><strong>${esc(nameOf(row))}</strong>${facts?`<br>${esc(facts)}`:""}</p>
   <p class="small">Brak potwierdzenia realizacji planu. Ten zapis może dotyczyć tej jednostki.</p>
   <a class="workout-link ${primary?"primary":"plain"}" href="${esc(sessionHref(row))}">Sprawdź zapis →</a></section>`;
 }
 const planUnit=(entry,extra=[])=>{
  const {plan,session}=entry,{time,lines}=unitParameters(plan,parsePrescription(plan.instructions)),candidate=suggestions.get(entry);
  const moved=session?.date&&session.date!==plan.plan_date?" z "+date(session.date):"";
  return {status:shownStatus(entry),title:planTitle(entry),href:planHref(plan,schedule.entries),time,lines:[...extra,...lines],
   link:candidate?recordLink(candidate)??{href:sessionHref(candidate),text:"Zapis Garmin"}:session&&{href:sessionHref(session),text:(confirmedReport(session)?"Wykonanie":"Raport")+moved}};
 };
 // Czas z raportu nie uchodzi za pomiar zegarka.
 const recordLink=r=>{const seconds=r.a?num(r.a.duration_s):r.duration;return seconds===null?null:{href:sessionHref(r),text:`${r.a?"Garmin":"Zapis"} ${formatDuration(seconds)}`};};
 const sessionUnit=r=>({status:sessionStatus(r.s),label:r.s?activityStatusLabel(r):"Zapis Garmin",title:nameOf(r),href:sessionHref(r),
  link:recordLink(r)});
 // Zapis pokazany przy jednostce nie powtarza się obok niej jako osobna aktywność.
 const unmatched=activities=>{const shown=new Set([...suggestions.values()].map(row=>row.key));return activities.filter(row=>!shown.has(row.key));};
 function week(today=day()){
  const {start,end}=planPeriod(today,false,0);
  const days=Array.from({length:7},(_,i)=>{
   const d=day(i,start);
   const {planStatus,entries,activities,otherDayEntries}=scheduleDay(schedule,d);
   const outsideWeek=otherDayEntries.filter(({plan})=>plan.plan_date<start||plan.plan_date>end);
   return {date:d,today:d===today,message:schedule.available&&planStatus==="empty"?planMessages.empty:"",
    units:[...entries.map(entry=>planUnit(entry)),...outsideWeek.map(entry=>planUnit(entry,["Plan z "+date(entry.plan.plan_date)])),...unmatched(activities).map(sessionUnit)]};
  });
  const warning=!schedule.available?`<p class="notice">${planMessages.unavailable}. Historia aktywności jest dostępna.</p>`:"";
  return warning+weekView(days);
 }
 const plansOf=r=>schedule.entries.filter(entry=>entry.session?.key===r.key);
 const nameOf=r=>displayName(r,plansOf(r).map(entry=>entry.plan));
 const planTitle=({plan,status})=>plan.title||(status==="rest"?"Dzień odpoczynku":"Trening bez nazwy");
 function planAttributes(plan){
  const attributes=[
   ["Przewidywany czas",plan.duration_label],["Miejsce",plan.location],["Intensywność",plan.intensity],
  ].filter(([,value])=>value!=null&&String(value).trim());
  return attributes.length?`<dl class="prescription-meta">${attributes.map(([name,value])=>
   `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`:"";
 }
 function workoutHref(entry,parsed){
  const href=planHref(entry.plan,schedule.entries);
  return parsePlanTarget(href.slice(1))?.slot!=null&&(workoutStages(entry,parsed).length||strengthItems(entry,parsed).length)?
   href.replace("#planner/","#workout/"):"";
 }
 function checkView(check,parsed){
  if(!check)return "";
  const {exercises,working,warnings}=check;
  const label=exercises ? 'Ćwiczenia: '+exercises+' · Serie robocze: '+working : 'Tylko opis · brak serii do wpisania';
  const issues=warnings.map(({title,preview,reason},i)=>`<li>${i+1}. ${esc(title)} · ${esc(preview)} — ${esc(reason)}</li>`).join("");
  return `<details class="workout-notes plan-check"><summary>${label}${issues?' · Opisy do sprawdzenia: '+warnings.length:''}</summary>
   ${parsed.sections.filter(s=>s.kind==="exercise").map(s=>`<p>${esc(s.text.split("\n")[0])}</p>`).join("")}
   ${issues?`<ul>${issues}</ul>`:""}</details>`+
   ((!working||issues)&&parsed.original.trim()?reportCopy("Przepisz ten plan do APH PLAN V1 z osobnymi sekcjami [ĆWICZENIE]. Zachowaj zalecenia i sprawdź liczbę serii.\n"+parsed.original,"plan","Skopiuj do poprawy w czacie 01",false):"");
 }
 function todayActions(entry,parsed){
  const workoutLink=workoutHref(entry,parsed);
  const check=strengthCheck(entry,parsed);
  const links=unitActions(entry,Boolean(workoutLink)).map(({kind,label,primary})=>{
   if(kind==="report")return reportLink(entry,`workout-link ${primary?"primary":"plain"}`);
   const workout=kind==="workout";
   return `<a class="workout-link ${primary?"primary":"plain"}" href="${esc(workout?workoutLink:planHref(entry.plan,schedule.entries))}"${
    workout&&(!check||check.working)?` data-draft="${schedule.entries.indexOf(entry)}"`:""}>${workout?(check&&!check.working?"Otwórz opis":"Rozpocznij trening"):check&&!check.working&&!workoutLink?"Otwórz opis":label}</a>`;
  });
  const report=settledReport(entry);
  if(report)links.push(report);
  return checkView(check,parsed)+(links.length?`<div class="today-actions">${links.join("")}</div>`:"");
 }
 function todayPriority(text){
  if(!text)return "";
  const body=prescriptionText(text);
  return isLongText(text)?`<details class="today-priority"><summary><strong>Priorytet</strong><span class="today-preview">${esc(text)}</span><span class="today-more"></span></summary>${body}</details>`:
   `<div class="today-priority"><strong>Priorytet</strong>${body}</div>`;
 }
 function todayUnit(entry){
  const {plan,status}=entry,candidate=suggestions.get(entry);
  const parsed=parsePrescription(plan.instructions);
  const instructions=status==="rest"?prescriptionView(parsed).content:"";
  return `<article class="today-unit" data-status="${status}">${statusMark(shownStatus(entry))}
   <h2>${esc(planTitle(entry))}</h2>${planAttributes(plan)}
   ${["cancelled","rest"].includes(status)?"":todayPriority(priorityText(parsed))}
   ${instructions?`<details class="workout-notes"><summary>Instrukcje trenera</summary>${instructions}</details>`:""}
   ${todayActions(entry,parsed)}
   ${candidate?candidateView(candidate):""}
   ${reportsEnabled()&&!entry.session&&!candidate&&["pending","unconfirmed"].includes(status)?'<p class="small">Raport dodasz, gdy trening pojawi się tu po synchronizacji z Garminem.'+(manualEnabled()?' Trening bez zegarka <a href="#training">dodasz w Dzienniku</a>.':"")+"</p>":""}</article>`;
 }
 function todayRow(entry){
  return `<li class="today-row" data-status="${entry.status}"><div>${statusMark(shownStatus(entry))}
   <strong>${esc(planTitle(entry))}</strong>${entry.plan.duration_label?` <span class="small">${esc(entry.plan.duration_label)}</span>`:""}</div>
   ${todayActions(entry,parsePrescription(entry.plan.instructions))}${suggestions.has(entry)?candidateView(suggestions.get(entry)):""}</li>`;
 }
 function todayCard(today){
  const {planStatus,entries,activities,otherDayEntries}=scheduleDay(schedule,today);
  const {main,others}=selectToday(entries);
  let lead="";
  if(main)lead=todayUnit(main);
  else if(entries.length){
   const {complete,counts}=daySummary(entries);
   lead=`<h2>${complete?"Wykonano wszystkie jednostki":"Podsumowanie dnia"}</h2>
    <p class="status-counts">${counts.map(([status,count])=>statusMark(status,`${statusLabels[status]}: ${fmt(count)}`)).join("")}</p>`;
  }else if(planStatus==="unavailable")lead=`<h2>${planMessages.unavailable}</h2>${state.phase==="refreshing"?"":retryButton}`;
  else lead=`<h2>${planMessages.empty}</h2><div class="today-actions"><a class="workout-link plain" href="#planner">Zobacz plan tygodnia</a></div>`;
  const rest=others.map(todayRow).join("");
  const records=agenda(otherDayEntries.map(e=>planEntry(e,{otherDate:true,report:true})).join("")+
   unmatched(activities).map(activityEntry).join(""));
  return `<section class="block today-card" aria-labelledby="today-heading">
   <header><h1 id="today-heading">Dzisiaj</h1><p><time datetime="${esc(today)}">${weekday(today)}, ${esc(renderDate(today))}</time></p></header>
   <div class="today-layout"><div class="today-main">${lead}</div>
   <div class="today-side">${rest?`<section><h3>${main?"Pozostałe jednostki":"Jednostki"}</h3><ul class="today-list">${rest}</ul></section>`:""}
   ${records?`<section><h3>Pozostałe zapisy z dzisiaj</h3>${records}</section>`:""}${recoverySummary()}</div></div></section>`;
 }
 // Etykieta zależy od lokalnego szkicu. Odczyt niczego w nim nie zmienia.
 async function markStartedWorkouts(){
  const current=schedule;
  await Promise.all([...$("view").querySelectorAll("a[data-draft]")].map(async link=>{
   const {plan}=current.entries[Number(link.dataset.draft)];
   const started=await Promise.all([progressStore(),strengthStore()].map(store=>isWorkoutStarted(store,plan)));
   const saved=await savedWorkout(strengthStore(),plan);
   if(!link.isConnected)return;
   if(started.some(Boolean))link.textContent="Kontynuuj trening";
   if(saved){link.textContent="Pokaż zapisany trening";link.href="#session/"+encodeURIComponent(saved);}
  }));
 }
 function recoverySummary(){
  const nights=daily(3),week=daily(7);
  const measured=(rs,key)=>rs.filter(r=>num(r[key])!==null).length;
  const measure=(label,key,format,average)=>{
   const latest=latestMeasure(data.daily||[],key);
   return `<div><dt>${label}</dt><dd><strong>${latest?esc(format(latest.value)):"Brak pomiaru"}</strong>${
    latest?`<span>Pomiar z ${esc(renderDate(latest.date))}</span>`:""}<span>${average}</span></dd></div>`;
  };
  const hrv=value=>fmt(value)+" ms";
  const average=(name,value,format,count,total)=>`${name}: ${value===null?"—":esc(format(value))} (pomiary: ${count}/${total})`;
  return `<section class="today-recovery" aria-labelledby="recovery-heading"><div class="section-title"><h3 id="recovery-heading">Regeneracja</h3><a class="small" href="#recovery">Szczegóły →</a></div>
   <dl>${measure("Sen","sleep_seconds",sleep,average("Średnia z 3 nocy",mean(nights.map(r=>r.sleep_seconds)),sleep,measured(nights,"sleep_seconds"),3))}
   ${measure("Nocne HRV","hrv_last_night_ms",hrv,average("Średnia z 7 nocy",mean(week.map(r=>r.hrv_last_night_ms)),hrv,measured(week,"hrv_last_night_ms"),7))}</dl></section>`;
 }
 function planSummary(totals){
  if(!totals)return "";
  return `<p class="plan-totals">${planTotalsText(totals).map(([kind,text])=>`<span class="status-${kind}">${esc(text)}</span>`).join(" ")}</p>
   ${totals.uncertain?'<p class="small">Podsumowanie obejmuje tylko jednostki o ustalonej realizacji.</p>':""}`;
 }

 function prescriptionText(text,className="prescription-text"){
  // Unikamy normalizacji CR przez parser HTML również w oryginalnym tekście.
  return `<div class="${className}">${esc(text).replace(/\r/g,"&#13;")}</div>`;
 }
 function prescriptionParameters(blocks){
  return blocks.map(block=>block.kind==="text"?prescriptionText(block.text):
   `<dl class="prescription-values">${block.rows.map(({label,value})=>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`).join("");
 }
 // Pierwszy wiersz sekcji [ĆWICZENIE] to nazwa. Reszta pozostaje zapisem trenera.
 function exercisePlan(text){
  const [name,...rest]=text.split("\n");
  return `<h4>${esc(name.trim())}</h4>${rest.length?prescriptionText(rest.join("\n")):""}`;
 }
 function prescriptionView({format,original,sections}){
  if(!original.trim())return {content:"",source:""};
  if(format!=="v1"){
   const message={
    unsupported:"Ta wersja formatu jest nierozpoznana. Poniżej znajduje się oryginalna instrukcja.",
    malformed:"Nie udało się odczytać sekcji. Poniżej znajduje się oryginalna instrukcja.",
   }[format];
   const content=`<section class="prescription-section"><h4>Plan wykonania</h4>
    ${message?`<p class="small">${message}</p>`:""}${prescriptionText(original)}</section>`;
   return {content,source:""};
  }
  const content=sections.map(({title,kind,text,blocks})=>`<section class="prescription-section prescription-${kind}"${kind==="priority"?' tabindex="-1" aria-label="Priorytet"':""}>
   ${kind==="exercise"?exercisePlan(text):`<h4>${esc(title)}</h4>${kind==="parameters"?prescriptionParameters(blocks):prescriptionText(text)}`}</section>`).join("");
  const source=`<details class="prescription-source"><summary>Oryginalna instrukcja</summary>${prescriptionText(original,"prescription-text prescription-source-text")}</details>`;
  return {content,source};
 }
 // Instrukcje z priorytetem na początku. Pełny tekst trenera jest pod „Oryginalna instrukcja”.
 function planInstructions({plan},parsed){
  const first=section=>section.kind==="priority"?0:1,ordered={...parsed,sections:[...parsed.sections].sort((a,b)=>first(a)-first(b))};
  const {content,source}=prescriptionView(ordered);
  return (content||'<p class="small">Plan nie zawiera instrukcji.</p>')+source+(plan.updated_at?`<p class="chart-caption">Aktualizacja planu · ${esc(stamp(plan.updated_at))}</p>`:"");
 }
 function executionView(entry){
  const {session}=entry;
  const comparable=session?.sets.length&&session.group==="strength"&&plansOf(session).length===1&&parsePrescription(entry.plan.instructions).sections.some(section=>section.kind==="exercise");
  return executionSection(entry,{formatDate:renderDate,text:prescriptionText,comparable,open:()=>link(session,"Szczegóły wykonania →","workout-link primary")});
 }
 // Pierwsze informacje i działania zależą od statusu. Status liczy wyłącznie rozliczanie planu.
 function planDetail(entry){
  const {plan,status,session}=entry,parsed=parsePrescription(plan.instructions),candidate=suggestions.get(entry);
  const facts=planFacts(plan,parsed),workoutLink=workoutHref(entry,parsed),upcoming=plan.plan_date>=day();
  const check=strengthCheck(entry,parsed);
  const start=checkView(check,parsed)+(workoutLink?`<a class="workout-link ${candidate?"plain":"primary"}" href="${esc(workoutLink)}" ${check&&!check.working?'':`data-draft="${schedule.entries.indexOf(entry)}"`}>${check&&!check.working?"Otwórz opis":"Rozpocznij trening"}</a>`:"");
  const record=session?`<p>${reportLink(entry,"workout-link plain")}</p>`:"";
  const original=(title,open=false,own=facts)=>`<details class="unit-plan" data-view-key="${esc(`unit-plan-${plan.plan_date}-${plan.slot}`)}"${open?" open":""}><summary>${title}</summary>${factsView(own)}${planInstructions(entry,parsed)}</details>`;
  const body={
   completed:()=>executionView(entry)+original("Pierwotny plan"),
   partial:()=>executionView(entry)+original("Pierwotny plan"),
   pending:()=>factsView(facts)+(candidate?candidateView(candidate,true)+start+original("Instrukcje treningu",false,[]):start+planInstructions(entry,parsed)),
   unconfirmed:()=>factsView(facts)+(candidate?candidateView(candidate,true):`<p>W dostępnych danych nie ma rozliczenia tej jednostki.${manualEnabled()?" Trening bez zegarka dodasz w Dzienniku.":""}</p><a class="workout-link plain" href="#training">Otwórz Dziennik</a>`)+original("Instrukcje treningu",false,[]),
   uncertain:()=>factsView(facts)+`<p>Dostępne dane nie pozwalają ustalić, czy ta jednostka została wykonana.</p>${record}`+original("Instrukcje treningu",upcoming,[]),
   cancelled:()=>`<p>Ta jednostka jest odwołana.</p>${record}`+original("Pierwotny plan"),
   rest:()=>factsView(facts)+(parsed.original.trim()?planInstructions(entry,parsed):"<p>Dzień odpoczynku. Plan nie zawiera dodatkowych zaleceń.</p>")+record,
  }[status]??(()=>factsView(facts)+record+planInstructions(entry,parsed));
  return `<article class="plan-detail" data-status="${esc(shownStatus(entry))}"><header class="prescription-header">
   <p class="plan-when"><time datetime="${esc(plan.plan_date)}">${weekday(plan.plan_date)}, ${esc(renderDate(plan.plan_date))}</time>${statusMark(shownStatus(entry))}</p>
   <h3>${esc(planTitle(entry))}</h3></header>${body()}</article>`;
 }

 function workoutNotes(sections){
  const notes=sections.filter(s=>!["stage","priority","parameters"].includes(s.kind));
  if(!notes.length)return "";
  return `<details class="workout-notes"><summary>Wskazówki trenera</summary>
   ${notes.map(({title,text})=>`<section class="workout-note"><h3>${esc(title)}</h3>${prescriptionText(text)}</section>`).join("")}</details>`;
 }
 function workoutParameters(sections){
  const view=workoutParameterView(sections);
  if(!view)return "";
  const content=view.contextual
   ? view.sections.map(({title,text,kind,blocks})=>`<section class="workout-note">
      <h3>${esc(title)}</h3>${kind==="parameters"?prescriptionParameters(blocks):prescriptionText(text)}</section>`).join("")
   : prescriptionParameters(view.sections[0].blocks);
  return `<details class="workout-notes">
   <summary>${view.contextual?"Parametry w kontekście planu":"Parametry całej jednostki"}</summary>
   <p class="small">${view.contextual?"Sekcje w kolejności z instrukcji trenera.":"Zakres stosowania wynika z opisu trenera."}</p>
   ${content}</details>`;
 }
 function paintWorkout(focusId){
  const {plan,stages,sections,back,progress}=workout;
  const {active,done}=progress.state;
  const current=stages[active],total=stages.length,finished=done.length===total;
  const priorities=sections.filter(s=>s.kind==="priority");
  const choices=stages.map(({title,text},i)=>{
   const state=[i===active?"Aktualny":"",done.includes(i)?"Wykonano":i===active?"":"Pozostał"].filter(Boolean).join(" · ");
   return `<li><button type="button" class="plain workout-step" data-action="workout-select" data-value="${i}"${i===active?' aria-current="step"':""}>
    <span class="workout-step-label"><span>${i+1}. ${esc(title)}</span>
     <span class="small workout-step-preview">${esc(workoutStagePreview(text))}</span></span>
    <span class="small">${state}</span></button></li>`;
  }).join("");
  $("view").innerHTML=`<article class="workout">
   <header class="workout-heading"><div class="eyebrow">Tryb treningowy</div>
    <h1 id="workout-title" tabindex="-1">${esc(plan.title||"Zaplanowany trening")}</h1>
    <a class="workout-link plain" href="${esc(back)}">Wróć do karty jednostki</a>
    ${priorities.length?`<section class="workout-priority"><h2>Priorytet</h2>${priorities.map(s=>prescriptionText(s.text)).join("")}</section>`:""}
    <div class="workout-progress"><label for="workout-progress">Wykonane etapy: ${done.length}/${total}</label>
    <progress id="workout-progress" value="${done.length}" max="${total}"></progress></div>
   </header>
   ${finished?'<p class="notice" id="workout-finished" tabindex="-1">Wszystkie etapy oznaczone jako wykonane. Pamiętaj o raporcie po treningu.</p>':""}
   <section class="block workout-current" aria-labelledby="workout-current">
    <h2 id="workout-current" tabindex="-1">${active+1}. ${esc(current.title)}</h2>
    ${workoutParameters(sections)}
    ${workoutNotes(sections)}
    ${prescriptionText(current.text)}
    <button type="button" class="${done.includes(active)?"plain":"primary"}" data-action="workout-toggle">${done.includes(active)?"Cofnij oznaczenie etapu":"Oznacz etap jako wykonany"}</button>
   </section>
   <section aria-labelledby="workout-steps"><h2 id="workout-steps">Etapy treningu</h2><ol class="workout-steps">${choices}</ol></section>
   ${done.length||active!==0?'<button type="button" class="plain" data-action="workout-reset">Wyzeruj lokalny postęp</button>':""}
  </article>`;
  focusSection($(focusId),"instant");
 }
 const awake=createAwake({wakeLock:navigator.wakeLock,isVisible:()=>document.visibilityState==="visible",changed:paintAwake});
 function paintAwake(){
  $("awakeToggle").setAttribute("aria-checked",String(awake.state.active));
  $("awakeState").textContent=awakeText(awake.state);
 }
 // Blokada działa tylko w otwartym trybie treningowym. Każde wyjście, także wylogowanie, ją zwalnia.
 function syncAwake(){
  const training=document.body.classList.contains("workout-mode");
  if(!training)awake.off();
  if($("awake").hidden!==!(training&&awake.supported)){$("awake").hidden=!(training&&awake.supported);paintAwake();}
 }
 $("awakeToggle").addEventListener("click",()=>awake.toggle());
 document.addEventListener("visibilitychange",()=>awake.returned());
 function renderWorkout(target){
  const entry=findPlanEntry(schedule.entries,target);
  const back=target?`#planner/${target.date}${target.slot==null?"":"/"+encodeURIComponent(target.slot)}`:"#planner";
  if(workout&&workout.plan===entry?.plan&&workout.back===back&&entry.status==="pending")return;
  // Odświeżenie danych bez zmiany planu siłowego nie przerywa wpisywania wyniku.
  const samePlan=["plan_date","slot","kind","title","instructions"].every(key=>workout?.plan[key]===entry?.plan[key]);
  if(workout?.items&&workout.back===back&&entry?.status==="pending"&&samePlan)return refreshHistory();
  const parsed=parsePrescription(entry?.plan.instructions);
  const open=state.signedIn||inDemo();
  const stages=open?workoutStages(entry,parsed):[];
  const items=open?strengthItems(entry,parsed):[];
  workout=null;
  document.body.classList.toggle("workout-mode",stages.length+items.length>0);
  syncAwake();
  if(!stages.length&&!items.length){
   $("view").innerHTML=titleText("Tryb treningowy niedostępny",state.signedIn&&!schedule.available?planMessages.unavailable+".":"Otwórz oczekującą jednostkę z instrukcją etapów.")+
    `<div class="actions"><a class="workout-link plain" href="${esc(back)}">Wróć do planu</a>
     ${state.signedIn&&!schedule.available&&state.phase!=="refreshing"?retryButton:""}</div><div id="strength-recovery"></div>`;
   if(state.signedIn&&target?.slot!=null)void recoverStrength(target);
   return;
  }
  const current={plan:entry.plan,stages,sections:parsed.sections,back};
  if(items.length)Object.assign(current,{items,ui:{summary:false,reordering:false,errors:{},open:new Set()}});
  workout=current;
  const hash=location.hash;
  const isCurrent=()=>workout===current&&location.hash===hash;
  $("view").innerHTML=empty("Odczytuję lokalny postęp…");
  const opening=items.length?strengthStore().open(current.plan,items,isCurrent):progressStore().open(current.plan,stages.length,isCurrent);
  void opening.then(progress=>{
   if(!isCurrent()||!progress)return;
   current.progress=progress;
   if(items.length){
    const {previous}=progress.state;
    const first=items.findIndex(item=>item.sets);
    if(first>0&&!Object.keys(progress.state.sets).length&&!progress.state.order&&!progress.state.item)progress.update("item",first);
    return paintStrength(previous.length?"strength-title":"strength-current");
   }
   paintWorkout("workout-title");
  });
 }
 async function recoverStrength(target){
  const place=$("strength-recovery"),hash=location.hash;
  const saved=await strengthDrafts.find({plan_date:target.date,slot:target.slot});
  const {previous}=savedReports(saved),stored=saved?.save?.done&&saved.save.target,unsure=saved?.save?.pending;
  if(!previous.length||location.hash!==hash||!place.isConnected)return;
  place.innerHTML=`<section class="section"><h2>${stored?"Zapisane wykonanie":"Zachowany szkic wykonania"}</h2>
   ${stored?`<p><a class="workout-link primary" href="#session/${encodeURIComponent(stored)}">Pokaż zapisany trening</a></p>`:`<p class="small">Szkic istnieje tylko w tej karcie przeglądarki. ${unsure?"Zapis na koncie był rozpoczęty, ale serwer go nie potwierdził. Sprawdź Dziennik, zanim zapiszesz te serie inną drogą.":"Możesz go skopiować do czatu 02."}</p>`}
   ${previous.map(text=>`<div class="block">${prescriptionText(text)}${reportCopy(text,"saved","Skopiuj szkic")}</div>`).join("")}</section>`;
 }
 function recentStrength(item){
  const latest=exerciseHistory(item.title,rows,workout.plan.plan_date)?.sessions[0];
  const block=latest?.blocks.length===1 && latest.blocks[0].name===item.title && latest.blocks[0];
  if(!block)return "";
  const results=block.sets.map(s=>[setText(s,"load_kg"),s.repetitions!=null&&"× "+s.repetitions,setText(s,"duration_seconds"),setText(s,"distance_m"),s.rpe!=null&&"@"+setText(s,"rpe"),s.reported_notes].filter(Boolean).join(" ")).filter(Boolean);
  return results.length?`<p class="small">Ostatnio · ${esc(renderDate(latest.date))} · ${esc(results.join(" · "))}</p>`:"";
 }
 function historyCopy(item,set){
  if(workout.items.filter(other=>other.exercise&&other.title===item.title).length!==1)return null;
  return priorTrainingSet(exerciseHistory(item.title,rows,workout.plan.plan_date),item.title,set);
 }
 const strengthHistory=({title})=>historyView(exerciseHistory(title,rows,workout.plan.plan_date),historyIncomplete(data),workout.ui.open,value=>esc(renderDate(value)));
 function refreshHistory(){
  const place=$("strength-history");
  if(place)place.innerHTML=strengthHistory(workout.items[workout.progress.state.item]);
 }
 function paintStrength(focusId,behavior="start"){
  const {ui,progress}=workout;
  workout.items=draftItems(workout.items,progress.state);
  $("view").innerHTML=strengthView(workout,progress,ui,{
   text:prescriptionText,date:value=>esc(renderDate(value)),notes:workoutNotes,parameters:workoutParameters,history:strengthHistory,historyCopy,planStatus:statusLabels[schedule.entries.find(e=>e.plan===workout.plan)?.status],savedRow:progress.state.save?.done?reportOf(progress.state.save.target):null,recent:recentStrength,saving:savingEnabled(),demo:inDemo(),
  });
  const target=$(focusId);
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:behavior,behavior:"instant"});
 }
 let strengthTap=-Infinity;
 function strengthAction(action,value,event){
  if(action==="copy")return copyReport(event.target.closest(".strength-copy"));
  if(!workout?.items||!workout.progress)return;
  const {progress,ui,items}=workout;
  // Po odhaczeniu w tym samym miejscu pojawia się przycisk kolejnej serii.
  if(["confirm","save","skip","row-confirm","row-skip"].includes(action)){
   if((!action.startsWith("row-")||event.detail>1)&&event.timeStamp-strengthTap<400)return;
   strengthTap=event.timeStamp;
  }
  if(action==="reset"&&!window.confirm("Usunąć szkic tej jednostki razem z wynikami i notatką?"))return;
  if(action==="forget"&&!window.confirm("Usunąć poprzedni szkic?"))return;
  if(action==="analysis"){
   exercise=canonical(value);search="";strengthDays=365;exercisesOpen=false;favoritesOpen=false;
   location.hash="#strength";
   return;
  }
  if(action==="store")return openSave();
  if(action==="item")ui.reordering=false;
  const before=progress.state;
  const item=items[before.item];
  ui.errors={};
  if(action==="jump"){
   const [index,set]=value.split(":").map(Number);
   progress.update("item",index);progress.update("set",set);
   ui.summary=false;ui.reordering=false;ui.open.clear();
   return paintStrength(items[index].sets?"set-"+set:"strength-current","center");
  }
  if(action==="summary"){
   ui.summary=!ui.summary;
   return paintStrength(ui.summary?"strength-summary":"strength-current");
  }
  if(action==="reorder"){
   ui.reordering=!ui.reordering;
   return paintStrength("strength-reorder","nearest");
  }
  if(action==="move"){
   const [moved,step]=value.split(":").map(Number);
   progress.update("move",{item:moved,step});
   paintStrength(`strength-move-${moved}-${step}`,"nearest");
   if(document.activeElement===document.body)$(`strength-move-${moved}-${-step}`)?.focus();
   return;
  }
  if(["add","remove","restore"].includes(action)){
   progress.update(action,Number(value));
   return paintStrength("set-"+progress.state.set,"nearest");
  }
  if(action.startsWith("row-")){
   const index=Number(value),op=action.slice(4);
   progress.update("set",index);
   if(op==="confirm"){
    const result=rowResult(item.sets[index],setRecord(before,before.item,index));
    if(!result.valid){
     ui.errors=result.errors;
     return paintStrength(`set-${index}-${Object.keys(result.errors)[0]}`,"nearest");
    }
   }
   const values=op==="history-copy"?historyCopy(item,item.sets[index])?.values:null;
   progress.update("row",{index,op,values});
   return paintStrength("set-"+progress.state.set,"nearest");
  }
  progress.update(action,value==null?undefined:Number(value));
  const after=progress.state;
  if(after.item!==before.item)ui.open.clear();
  if(action==="reset"||action==="forget")return paintStrength("strength-title");
  const changed=["confirm","save","skip","skip-item"].includes(action);
  const finished=changed&&!draftProgress(after,items).todo;
  if(finished)return paintStrength("strength-finished");
  if(action==="fill")return paintStrength("strength-work","nearest");
  if(after.item!==before.item||action==="item"||item.type!=="sets")return paintStrength("strength-current");
  paintStrength("strength-set","nearest");
 }
 async function copyReport(container){
  const area=container.querySelector("textarea");
  try{
   await navigator.clipboard.writeText(area.value);
   toast(container.querySelector("button").dataset.value==="plan"?"Skopiowano. Wklej tekst w czacie 01.":"Skopiowano. Wklej tekst w czacie 02.");
  }catch{
   area.hidden=false;area.focus();area.select();
   toast("Przeglądarka zablokowała kopiowanie. Skopiuj zaznaczony tekst.");
  }
 }
 // Po otwarciu klawiatury zmienia się widoczna część strony.
 function keepSetVisible(){
  const grid=document.activeElement?.closest(".set-grid");
  if(!grid)return;
  const rect=grid.getBoundingClientRect(),viewport=window.visualViewport;
  const top=viewport?.offsetTop??0,bottom=top+(viewport?.height??innerHeight);
  if(rect.bottom>bottom-16||rect.top<top+8)window.scrollBy({top:(rect.top+rect.bottom-top-bottom)/2,behavior:"instant"});
 }
 window.visualViewport?.addEventListener("resize",keepSetVisible);
 $("view").addEventListener("focusin",event=>{
  if(event.target.dataset.strengthField)requestAnimationFrame(keepSetVisible);
 });
 function strengthInput(field){
  if(!workout?.items||!workout.progress)return;
  const {progress,items}=workout;
  if(field.id==="strength-note"){
   progress.update("note",field.value);
   $("view").querySelector(".strength-copy textarea").value=(inDemo()?"Symulacja demo. ":"")+strengthReport(workout.plan,items,progress.state);
   return;
  }
  const row=field.closest(".set-row"),index=Number(row.dataset.index);
  progress.update("row",{op:"input",index,field:field.dataset.strengthField,value:field.value});
  const record=setRecord(progress.state,progress.state.item,index);
  row.querySelector("[data-row-status]").textContent=rowStatus(record);
  if(record.status==="done"){
   const count=workingCount(progress.state,items);
   if(count.planned){
    $("strength-progress").value=count.done;
    $("strength-progress").labels[0].textContent=workingLabel(count);
   }
   const current=itemProgress(progress.state,items,progress.state.item);
   $("strength-current").querySelector("small").textContent=`${current.done}/${current.total}`;
   $("strength-finished")?.remove();
  }
  for(const copy of row.querySelectorAll('[data-action="strength-row-copy"], [data-action="strength-row-history-copy"]'))copy.remove();
  const confirm=row.querySelector('[data-action="strength-row-confirm"]');
  confirm.disabled=false;confirm.textContent="OK";confirm.classList.add("primary");
 }
 $("view").addEventListener("focusout",event=>{
  const field=event.target;
  if(field.dataset.strengthField)field.value=field.value.replace(".",",");
 });
 function workoutAction(action,value){
  if(!workout?.progress)return;
  if(action==="reset"&&!window.confirm("Wyzerować postęp etapów tej jednostki?"))return;
  workout.progress.update(action,value==null?undefined:Number(value));
  const finished=action==="toggle"&&workout.progress.state.done.length===workout.stages.length;
  paintWorkout(finished?"workout-finished":"workout-current");
 }
 function planner(){
  const today=day();
  const target=route().target;
  const {start,end}=planPeriod(today,planRolling,planOffset,target?.date);
  const fallback=schedule.entries.find(e=>e.plan.plan_date>=start&&e.plan.plan_date<=end);
  const chosenDate=target?.date||(start<=today&&today<=end?today:fallback?.plan.plan_date||start);
  const chosen=scheduleDay(schedule,chosenDate).entries;
  const controls='<div class="actions"><button data-action="plan-week" data-value="-1" aria-label="Poprzedni tydzień">←</button><button data-action="plan-current">Dzisiaj</button><button data-action="plan-week" data-value="1" aria-label="Następny tydzień">→</button></div>';
  const switcher='<div class="range" role="group" aria-label="Widok planu"><button data-action="plan-mode" data-value="week" aria-pressed="'+(!planRolling)+'">Tydzień</button><button data-action="plan-mode" data-value="rolling" aria-pressed="'+planRolling+'">Najbliższe 7 dni</button></div>';
  const heading=`<div class="plan-head"><h1>Plan<span> treningowy</span></h1>${switcher}<h2>${esc(rangeText(start,end,true))}</h2>${controls}</div>`;
  if(!schedule.available){
   const retry=state.phase==="refreshing"?"":retryButton;
   return heading+box(empty(planMessages.unavailable)+retry+'<p><a href="#training">Otwórz historię aktywności</a></p>');
  }
  // Bez wskazanej jednostki: najbliższa do wykonania. Adres samego dnia pokazuje wszystkie jego jednostki.
  const selected=target?.slot!=null?[findPlanEntry(chosen,target)].filter(Boolean):target?chosen:[selectToday(chosen).main??chosen[0]].filter(Boolean);
  const days=Array.from({length:7},(_,i)=>{
   const d=day(i,start);
   return {date:d,today:d===today,message:planMessages.empty,units:scheduleDay(schedule,d).entries.map(entry=>({...planUnit(entry),selected:selected.includes(entry)}))};
  });
  const details=selected.length?selected.map(planDetail).join(""):
   `<p class="small">${esc(renderDate(chosenDate))}</p>${empty(target?.slot!=null?"Nie można wskazać tej jednostki. Wybierz pozycję z planu dnia.":planMessages.empty)}`;
  // Na wąskim ekranie widać albo listę tygodnia, albo wskazaną w adresie jednostkę.
  return `<div class="planner${target?" has-target":""}">`+heading+planSummary(summarizePeriod(schedule,start,end))+
   `<div class="planner-layout">
    <section id="plan-calendar" tabindex="-1" aria-labelledby="plan-calendar-heading">
     <h2 class="visually-hidden" id="plan-calendar-heading">Rozkład tygodnia</h2>${planListView(days)}
     <p class="chart-caption">Brak potwierdzenia: w dostępnych danych nie ma rozliczenia jednostki.</p>
    </section>
    <section id="plan-details" tabindex="-1" aria-labelledby="plan-details-heading">
     <a class="plan-back" href="#planner"><span aria-hidden="true">‹</span> Rozkład tygodnia</a><h2 class="visually-hidden" id="plan-details-heading">Szczegóły jednostki</h2>
     ${details}
    </section>
   </div></div>`;
 }
 function recentSessions(){
  const recent=labels().slice(0,6);
  return recent.length?`<div class="recent">${recentHead}${recent.map(r=>recentRow(r,{name:nameOf(r),href:sessionHref(r)})).join("")}</div>`:box(empty("Brak sesji w pobranych danych."));
 }
 function overview(){
  const today=day(),{start,end}=planPeriod(today,false,0);
  return todayCard(today)
   +section("Tydzień treningowy",week(today),`<span class="week-range">${rangeText(start,end)}</span><a class="section-link" href="#planner">Otwórz plan →</a>`)
   +section("Ostatnie sesje",recentSessions(),'<span class="week-range">Dystans i czas całego zapisu</span><a class="section-link" href="#training">Dziennik →</a>')
   +section("Co się zmieniło",box(classificationNotice()+getInsights()),'<span class="small">Obserwacja / dowód / działanie</span>');
 }
 const monthName=month=>{const name=new Date(month+"-15T12:00:00Z").toLocaleDateString("pl-PL",{month:"long",year:"numeric",timeZone:"UTC"});return name[0].toUpperCase()+name.slice(1);};
 const journalFrom=({from})=>from>earliest?from:earliest;
 function journalStatus({range,reason,total}){
  if(reason==="invalid")return range.error;
  const from=range.from?renderDate(range.from):"",to=range.to?renderDate(range.to):"";
  return `${historyOf(journalFrom(range)).kind==="loading"?"Dotąd ":""}${formatCount(journal.group==="all"?total:classifiedCount(meta,total),"session")} · ${from&&to?`${range.from.slice(0,4)===range.to.slice(0,4)?date(range.from):from} – ${to}`:from?`od ${from}`:`do ${to}`}`;
 }
 function journalList(result){
  const {reason,shown:visible,total,outside,range}=result;
  const missing={noData:"treningów",noMatch:"sesji pasujących do filtrów",emptyPeriod:"treningów"}[reason];
  const message=missing?missingText(missing,journalFrom(range)):"";
  const wider=outside?`<div class="journal-outside"><p>Poza wybranym okresem: ${formatCount(outside.count,"matchingSession")}.</p><button data-action="journal-wider" data-from="${outside.from}" data-to="${outside.to}">Pokaż wszystkie pasujące</button></div>`:"";
  const rest=total-visible.length;
  return (journal.group!=="all"||journal.search.trim()?classificationNotice():"")+(message?empty(message):"")
   +byMonth(visible).map(({month,rows})=>`<h3 class="journal-month">${esc(monthName(month))}</h3>${rows.map(r=>sessionRow(r,{journal:true})).join("")}`).join("")
   +(rest?`<div class="journal-more"><button data-action="journal-more">Pokaż kolejne ${fmt(Math.min(portion,rest))}</button><span class="small">Widoczne ${fmt(visible.length)} z ${fmt(total)}</span></div>`
    :wider);
 }
 // Zakres listy i zakres pobierania to ta sama data.
 function journalView(){
  const result=journalResult(rows,journal);
  if(!result.range.error)dashboard.history.want(journalFrom(result.range));
  return result;
 }
 const journalCoverage=({range,reason})=>reason==="invalid"?"":historyBox("journal-history",journalFrom(range))+(dashboard.history.status==="unsupported"||state.phase==="demo"?coverageNote(["activities","sessions","sets"],journalFrom(range)):"");
 function training(){
  const result=journalView(),custom=journal.period===customPeriod;
  const select=(id,key,label,options)=>`<div><label for="${id}">${label}</label><select id="${id}" data-journal="${key}">${options.map(([v,t])=>`<option value="${esc(v)}" ${v===journal[key]?"selected":""}>${esc(t)}</option>`).join("")}</select></div>`;
  const dateField=(key,label)=>`<div><label for="journal-${key}">${label}</label><input id="journal-${key}" type="date" data-journal="${key}" value="${esc(journal[key])}" aria-describedby="journal-status"></div>`;
  return titleText("Dziennik","Wykonane treningi z Garmina, raportów i dodane ręcznie.",manualAccess())
   +`<details class="block journal-week" data-view-key="journal-week"${window.matchMedia("(min-width:761px)").matches?" open":""}><summary><h2>Plan i wykonanie tygodnia</h2></summary>${week()}<p class="small"><a href="#planner">Pełny plan →</a></p></details>`
   +section("Historia wykonania",box(`<div class="journal-filters"><div class="journal-search"><label for="journalSearch">Szukaj po nazwie lub rodzaju</label><input id="journalSearch" type="search" data-journal="search" value="${esc(journal.search)}" placeholder="np. mecz" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></div>
     ${select("journalPeriod","period","Okres",journalPeriods)}${select("trainingFilter","group","Rodzaj",journalGroups)}${select("journalState","status","Status",statusOptions(rows,journal.status).map(v=>[v,v==="all"?"Wszystkie":v]))}
     <div class="journal-dates" id="journal-dates"${custom?"":" hidden"}>${dateField("from","Od")}${dateField("to","Do")}</div></div>
    <div class="journal-summary"><p id="journal-status" role="status" tabindex="-1"${result.reason==="invalid"?' class="warn"':""}>${esc(journalStatus(result))}</p><button class="plain" id="journal-clear" data-action="journal-clear"${isFiltered(journal)?"":" hidden"}>Wyczyść filtry</button></div>
    <div id="journal-coverage">${journalCoverage(result)}</div>
    <div id="journal-list">${journalList(result)}</div>`));
 }
 // Formularz zostaje na miejscu, więc pola nie tracą fokusu ani klawiatury telefonu.
 function paintJournal(){
  const result=journalView();
  const states=statusOptions(rows,journal.status),stateField=$("journalState");
  if(stateField!==document.activeElement&&stateField.options.length!==states.length)stateField.replaceChildren(...states.map(v=>new Option(v==="all"?"Wszystkie":v,v)));
  for(const field of $("view").querySelectorAll("[data-journal]")){
   const value=String(journal[field.dataset.journal]);
   if(field.value!==value&&field!==document.activeElement)field.value=value;
  }
  $("journal-dates").hidden=journal.period!==customPeriod;
  const status=$("journal-status"),text=journalStatus(result);
  if(status.textContent!==text)status.textContent=text;
  status.classList.toggle("warn",result.reason==="invalid");
  $("journal-clear").hidden=!isFiltered(journal);
  $("journal-coverage").innerHTML=journalCoverage(result);
  $("journal-list").innerHTML=journalList(result);
 }
 function changeJournal(change){
  if(change.period&&change.period!==customPeriod)change.period=Number(change.period);
  // Własny zakres zaczyna się od dat, które użytkownik właśnie ogląda.
  if(change.period===customPeriod&&!change.from){const {from,to}=journalRange(journal);Object.assign(change,{from,to});}
  journal={...journal,count:portion,...change};
  paintJournal();
 }
 function journalAction(action,{from,to}){
  if(action==="more"){
   const seen=journal.count;
   journal={...journal,count:seen+portion};
   paintJournal();
   return $("journal-list").querySelectorAll(".sessionrow")[seen]?.focus({preventScroll:true});
  }
  changeJournal(action==="clear"?{...journalDefaults}:{period:customPeriod,from,to});
  $("journal-status").focus({preventScroll:true});
 }
 // Bieganie, Szybkość i Sędzia dobierają starszą historię dla wybranego okresu.
 let speedDays=90,listCounts={};
 const longRanges=[[28,"28 dni"],[90,"90 dni"],[180,"6 mies."],[365,"Rok"],[wholeHistory,"Całość"]];
 const since=days=>days===wholeHistory?earliest:day(1-days);
 const rowsSince=days=>labels().filter(r=>r.date>=since(days)&&r.date<=day());
 // Tylko pełna historia pozwala stwierdzić, że treningu nie było.
 function missingText(what,from){
  const {kind}=historyOf(from);
  return kind==="complete"||kind==="demo"?`Brak ${what} w tym okresie.`:kind==="loading"?`Dotąd brak ${what}. Trwa pobieranie danych z tego okresu.`:`W pobranych danych brak ${what} w tym okresie.`;
 }
 function longList(name,rs,msg){
  const count=listCounts[name]??portion,rest=rs.length-count;
  return `<div data-list="${name}">${categoryList(rs.slice(0,count),msg)}</div>${rest>0?`<div class="journal-more"><button data-action="list-more" data-target="${name}">Pokaż kolejne ${fmt(Math.min(portion,rest))}</button><span class="small">Widoczne ${fmt(count)} z ${fmt(rs.length)}</span></div>`:""}`;
 }
 function moreRows(name){
  const seen=listCounts[name]??portion;
  listCounts={...listCounts,[name]:seen+portion};
  render();
  $("view").querySelectorAll(`[data-list="${name}"] :is(.sessionrow,tbody th a)`)[seen]?.focus({preventScroll:true});
 }
 const loadingPrefix=from=>historyOf(from).kind==="loading"?"Dotąd ":"";
 // Lista FIT starszych sesji mogła się nie pobrać. Wtedy brak pliku nie jest ustalony.
 // Wynik zależy tylko od pobranych danych, więc powstaje raz na odpowiedź.
 let fitInfo={};
 function fitMeta(){
  if(fitInfo.rows!==rows||fitInfo.meta!==meta)fitInfo={rows,meta,value:{...meta,fitGap:Boolean(data?.history?.gaps.includes("fit")),summaryFrom:summaryLimit(rows,meta)}};
  return fitInfo.value;
 }
 // Pierwszy blok widoku: ostatni trening wybranego rodzaju i tylko jego część główna.
 function pendingRun(part,run,failed){
  const check=part.status==="candidate"||["ambiguous","noScope","treadmillReport"].includes(part.reason);
  return `<div class="note"><strong>${check?"Zakres do potwierdzenia":"Brak części głównej do analizy"}</strong>
   <p>${esc(partReasons[part.reason][1])} Poza trendem postępów.</p>
   ${failed&&state.phase!=="refreshing"?retryButton:""}
   ${check&&run.fit?(activeSession?'<button class="plain" data-action="show-laps">Sprawdź okrążenia</button>':link(run,"Sprawdź okrążenia")):"" }</div>
   ${part.values?`<details><summary>Propozycja · ${esc(part.name)} · bez potwierdzenia</summary>${metrics(partMetrics(part))}${watchNote(part)}${gapNotes(part)}${segmentsPanel(part,run)}</details>`:""}`;
 }
 function latestRunCard({run,part,analyzed},view){
  if(!run)return classificationNotice()+empty(classificationPartial()?`Brak ${runsMany(view)} w dostępnej klasyfikacji.`:missingText(runsMany(view),since(runDays)));
  const failed=["scopesError","fitError","summaryError"].includes(part.reason),status=activityStatusLabel(run);
  return (classificationPartial()?`<p class="notice">${classificationMessage} Nowszy trening tego rodzaju może nie być widoczny.</p>`:"")+
   `<p class="run-date"><strong>${weekday(run.date)}, ${esc(renderDate(run.date))}${startTime(run)?", godz.&nbsp;"+esc(startTime(run)):""}</strong><span class="small">${esc([nameOf(run),environments[part.environment],status==="Wykonano"?"":status].filter(Boolean).join(" · "))}</span></p>
   ${meta.capabilities?.main_parts==null?'<p class="notice">Brak informacji o wersjach zakresów. Ewentualne korekty nie są dostępne.</p>':""}
   ${part.status==="confirmed"?`<h3>${esc(partTitle(part))}</h3>${runHeadline(part,run.rpe,view)}${gapNotes(part)}
   <p class="small">${esc(provenance(part))}</p><p class="chart-caption">${esc(scopeProof(part))}</p>
   <details><summary>Pomiar zegarka i odcinki</summary>${watchNote(part)}${metrics(partMetrics(part.original ? {values:part.original} : part))}${segmentsPanel(part,run)}${runFit(run,part)}
   ${link(run,"Zobacz cały zapis")}</details>`:pendingRun(part,run,failed)}
   <p>${link(run,"Zobacz szczegóły treningu →")}</p>
   ${analyzed?`<p>${link(analyzed,"Ostatni trening z potwierdzoną częścią główną · "+date(analyzed.date))}</p>`:""}`;
 }
 // Wszystkie biegi okresu, od najnowszego, także te poza trendem.
 function runHistory(runs){
  const count=listCounts.runTable??portion,rest=runs.length-count;
  return `<div data-list="runTable">${historyTable(runs.slice(0,count),fitMeta(),{link:r=>link(r,renderDate(r.date)),nameOf})}</div>${rest>0?`<div class="journal-more"><button data-action="list-more" data-target="runTable">Pokaż kolejne ${fmt(Math.min(portion,rest))}</button><span class="small">Widoczne ${fmt(count)} z ${fmt(runs.length)}</span></div>`:""}`;
 }
 let runPair={...pairDefaults},runView=runDefaults,runShape=null,runRep=null;
 $("view").addEventListener("change",ev=>{if("runPair" in ev.target.dataset)chooseRunPair();});
 const runPairBody=from=>runPairView(rows.filter(r=>r.date>=from&&r.date<=day()),runPair,{kind:runView,meta:fitMeta(),link:r=>link(r,"Szczegóły →"),
  none:loadingPrefix(from)?"Trwa pobieranie danych z tego okresu.":classificationPartial()?classificationMessage:""});
 function chooseRunPair(){
  runPair={...runPair,picks:[0,1].map(i=>{const key=$("runPair"+i).value;return {key,date:rows.find(r=>r.key===key)?.date};})};
  render();
 }
 const repOf=run=>runRep?.key===run.key?runRep.index:0,isIntervals=(run,part)=>run.kind==="intervals"&&part.segments?.length>1;
 // Fazy interwałów mają własny układ, bo przy wielu powtórzeniach zwykła tabela odcinków jest nieczytelna.
 const segmentsPanel=(part,run)=>isIntervals(run,part)?`<h3 class="segments-title">Fazy szybkie i wolne</h3>${phasesTable(part)}${firstToLast(part)}${segmentCharts(part)}<h3 class="segments-title">Pojedyncze powtórzenie</h3>${repetitionView(part,repOf(run))}${repetitionsTable(part)}`
  :part.segments?.length>1?`<h3 class="segments-title">Odcinki</h3>`+segmentsTable(part)+firstToLast(part)+segmentCharts(part):"";
 // Tempo i interwały porównujemy tylko w ramach jednej budowy treningu. Bez wyboru jest nią budowa ostatniego.
 function runShapes(runs){
  if(!["tempo","intervals"].includes(runView))return {runs,html:""};
  const groups=shapeGroups(runs.map(run=>mainPart(run,fitMeta())));
  if(!groups.length)return {runs,html:""};
  // Wybór wskazuje trening z grupy, a nie jej budowę, bo nierówny trening nie jest podobny do żadnego, nawet do siebie.
  const chosen=groups.find(group=>group.members.some(i=>runs[i].key===runShape))??groups[0],{comparable=true}=chosen.shape;
  const name=({label,shape,members})=>shape.comparable===false?`${label} · ${date(runs[members[0]].date)}`:`${label} (${members.length})`;
  return {runs:chosen.members.map(i=>runs[i]),html:(groups.length>1?`<div class="range run-shapes" role="group" aria-label="Budowa treningu">${groups.map((group,i)=>`<button data-action="run-shape" data-value="${i}" aria-pressed="${group===chosen}">${esc(name(group))}</button>`).join("")}</div>`:"")
   +`<p class="small">${comparable?`Na wykresie tylko treningi o tej samej budowie: ${esc(chosen.label)}. Pozostałe są w historii.`:`Na wykresie jest tylko ten trening: ${esc(chosen.label)}. Nie da się potwierdzić, że inny miał taką samą budowę.`}</p>`,groups,grouped:chosen.members.length};
 }
 // Pierwszy wykres ma pełny odczyt i przyciski, a pozostałe pokazują wartość tego samego treningu.
 const trendSet=runs=>(trendCharts[runView]??trendCharts.easy).map(([metric,title,options])=>[metric,title,options,trendPoints(runs.slice().reverse(),fitMeta(),{metric,href:sessionHref})]);
 // Liczniki pod historią opisują dokładnie te punkty, które są na wykresach wyżej.
 function runCoverage(all){
  const {runs,grouped=null}=runShapes(all);
  return coverageText(all,fitMeta(),{grouped,charts:trendSet(runs).map(([,title,,points])=>[title,points.filter(x=>x.y!==null).length])});
 }
 function runTrends(all){
  const {runs,html}=runShapes(all),set=trendSet(runs).filter(([,,,points])=>points.some(x=>x.y!==null));
  if(!set.length)return html+empty("Żaden trening z tego okresu nie ma potwierdzonej części głównej z pomiarem.");
  return `${html}<div class="run-trends">${set.map(([metric,title,options,points],i)=>`<div><h3>${title}</h3>${chart(`run-${runView}-${metric}`,points,{...options,title,brief:i>0},"run-"+runView)}</div>`).join("")}</div>${environmentLegend(set.flatMap(x=>x[3]))}
   <p class="chart-caption">${set.some(([metric])=>metric==="pace")?"Wyżej na wykresie tempa znaczy szybciej. ":""}Na wyniki wpływają też teren, pogoda i środowisko, a bieżni nie przeliczamy na teren.</p>`;
 }
 // Bieg bez rodzaju nie trafia do żadnej z czterech analiz. Rodzaj ustawia się w szczegółach.
 function unsortedNote(runs){
  return runs.length?section("Biegi bez ustalonego rodzaju",`<p class="small">Nie ma ich w żadnej z czterech analiz. Rodzaj ustawisz w szczegółach treningu.</p>${list(runs.slice(0,5))}${runs.length>5?`<p class="small">Widoczne 5 z ${fmt(runs.length)}. Pozostałe są w Dzienniku.</p>`:""}`):"";
 }
 let runRequest=null;
 function pageInfo(runs){
  if(inDemo()||!runs.length)return "";
  if(!supportsPages(meta))return `<p class="notice">Brak doczytywania pomiarów. Pierwszy odczyt obejmuje do 20 podsumowań bazy i do 20 pomiarów zakresów.</p>`;
  const missing=missingRuns(runs,meta),pending=runRequest?.signal===dashboard.signal&&runRequest.view===runView&&runRequest.days===runDays?runRequest:null;
  if(!missing.size)return "";
  const available=runs.filter(row=>mainPart(row,fitMeta()).values);
  const span=available.length?` · ${renderDate(available.at(-1).date)} – ${renderDate(available[0].date)}`:"";
  return `<div class="notice" role="status">Z pomiarami lub raportem: ${available.length} z ${runs.length}${span}. Do sprawdzenia: ${missing.size}.
   ${pending?.error?"Nie udało się pobrać kolejnej części. Zachowano wcześniejsze wyniki.":""}
   <button class="plain" data-action="run-pages"${pending&&!pending.error||state.phase==="refreshing"?" disabled":""}>${pending?pending.error?"Spróbuj ponownie":"Pobieranie…":"Pobierz starsze pomiary"}</button></div>`;
 }
 async function loadOlderRuns(){
  const pending=missingRuns(runsOf(rowsSince(runDays),runView),meta);
  if(!state.signedIn||!pending.size)return;
  const request=runRequest={signal:dashboard.signal,view:runView,days:runDays};
  const current=()=>runRequest===request&&page==="running"&&dashboard.current(request.signal);
  render();
  try{
   await readRunPages(pending,{
    current,meta:()=>state.meta,
    read:keys=>dashboard.api("fitness-dashboard-v3/api?runs="+encodeURIComponent(keys.join(","))),
    accept:next=>{state.meta=next;render();}
   });
   if(current()){runRequest=null;render();}
  }catch{if(current()){request.error=true;render();}}
 }
 function running(){
  const from=since(runDays);
  dashboard.history.want(from);
  const all=rowsSince(runDays).filter(x=>x.group==="endurance"),runs=runsOf(all,runView);
  return titleText("Bieganie i wydolność","Postępy liczone tylko z części głównej, bez rozgrzewki i schłodzenia.",range("running",longRanges,runDays))+historyBox("running-history",from)
   +`<div class="range run-views" role="group" aria-label="Rodzaj treningu">${runViews.map(([value,label])=>`<button data-action="run-view" data-value="${value}" aria-pressed="${value===runView}">${label}</button>`).join("")}</div>`
   +pageInfo(runs)+section("Ostatni trening",box(latestRunCard(latestRun(runs,fitMeta()),runView)))
   +(runs.length?section("Część główna w czasie",box(classificationNotice()+runTrends(runs))):"")
   +(runs.length?section("Historia",box(runCoverage(runs)+coverageNote(["activities","sessions",...(runView==="easy"&&!supportsPages(meta)?["summaries"]:[])],from)+runHistory(runs)
     +'<p class="chart-caption">Część główna jest potwierdzona, gdy wskazuje ją raport albo gdy czas i dystans z raportu zgadzają się z dokładnie jednym okrążeniem.</p>')):"")
   +unsortedNote(unsortedRuns(rowsSince(runDays)))
   +section("Porównaj treningi",box(runPairBody(from)));
 }
 function progress(){return titleText("Postępy","Wybierz moduł, aby zobaczyć wyniki.")+box(moduleList());}
 function speed(){
  const from=since(speedDays);
  dashboard.history.want(from);
  const rs=rowsSince(speedDays).filter(x=>x.group==="speed"),period=loadingPrefix(from)?"Dotąd pobrane":longRanges.find(([n])=>n===speedDays)[1];
  return titleText("Szybkość","Sprinty, przyspieszenia i zmiany kierunku.",range("speed",longRanges,speedDays))+historyBox("speed-history",from)
   +metrics([["Szybkość",categoryCount(rs.length),"",classificationPartial()?classificationMessage:period],["FIT",meta.fit==null?"—":categoryCount(rs.filter(x=>x.fit).length),"",meta.fit==null?"Analiza FIT niedostępna":classificationPartial()?classificationMessage:"Sesje z zapisem"],["Czas 40 m","—","","Brak wyników w APH"]])
   +section("Sprinty i technika",box(longList("speed",rs,missingText("sesji szybkości",from))+coverageNote(["activities","sessions"],from)))
   +'<p class="section"><a href="#referee">Mecze i testy sędziowskie →</a></p>';
 }
 let matchFilter={...matchDefaults};
 const planTitleOf=({parts})=>schedule.entries.find(e=>parts.some(r=>r.key===e.session?.key))?.plan.title??"";
 function matchResult(){
  const all=meetings(rows),result=filterMatches(all,matchFilter,{today:day(),planTitle:planTitleOf});
  if(!result.range.error)dashboard.history.want(journalFrom(result.range));
  return {...result,all};
 }
 function matchStatus({range,found}){
  if(range.error)return range.error;
  const from=journalFrom(range),since=range.from>earliest?`od ${renderDate(range.from)}`:"",until=range.to?`do ${renderDate(range.to)}`:"";
  return `${loadingPrefix(from)}${classificationPartial()&&!found.length?"—":formatCount(found.length,"match")} · ${[since,until].filter(Boolean).join(" ")||"cała dostępna historia"}`;
 }
 function matchList({range,found,outside,narrowed}){
  const shown=found.slice(0,matchCount),rest=found.length-shown.length,[latest,...earlier]=shown;
  const view=x=>matchView(x,{formatDate:renderDate,href:sessionHref,planTitle:planTitleOf(x)}),block=items=>`<div class="match-list">${items.map(view).join("")}</div>`;
  if(range.error)return "";
  return classificationNotice()+(!latest?empty(classificationPartial()?"Brak pasujących meczów w dostępnej klasyfikacji.":missingText(narrowed?"meczów pasujących do filtrów":"meczów",journalFrom(range)))
   :narrowed?block(shown):`<h3>Ostatni mecz</h3>${orderUnknown(found)?'<p class="small">Tego dnia był też inny mecz, a dane nie pozwalają ustalić, który był ostatni.</p>':""}${view(latest)}`
    +(earlier.length?`<h3>Wcześniejsze mecze</h3>${block(earlier)}`:""))
   +(rest?`<div class="journal-more"><button data-action="match-more">Pokaż kolejne ${fmt(Math.min(matchPortion,rest))}</button><span class="small">Widoczne ${fmt(shown.length)} z ${fmt(found.length)}</span></div>`
    :outside?`<div class="journal-outside"><p>Pasujące mecze poza wybranym okresem: ${fmt(outside)}.</p><button data-action="matches-wider">Pokaż wszystkie pasujące</button></div>`:"")
   +(latest?'<p class="chart-caption">Czas aktywności pochodzi z zegarka lub raportu i nie jest oficjalnym czasem meczu. „—” oznacza brak pomiaru.</p>':"");
 }
 const matchCoverage=({range})=>range.error?"":historyBox("matches-history",journalFrom(range))+coverageNote(["activities","sessions"],journalFrom(range));
 let comparedMatches={...matchPairDefaults};
 $("view").addEventListener("change",ev=>{if("matchPair" in ev.target.dataset)chooseMatches(ev.target.id);});
 const matchPairBody=({range,found,all})=>range.error?"":matchPairView(found,comparedMatches,{planTitle:planTitleOf,href:sessionHref,count:all.length});
 function chooseMatches(id){
  comparedMatches={...comparedMatches,picks:[0,1].map(i=>{const [option]=$("matchPair"+i).selectedOptions;return option?.value?{key:option.value,date:option.dataset.date}:null;})};
  paintMatches();
  $(id).focus({preventScroll:true});
 }
 // Otwarcie zapamiętuje pokazaną parę, więc późniejszy filtr nie podmieni jej po cichu.
 function toggleMatchPair(){
  const picks=comparedMatches.picks.some(Boolean)?comparedMatches.picks:matchPair(matchResult().found).map(m=>m&&{key:m.key,date:m.date});
  comparedMatches={open:!comparedMatches.open,picks:picks.every(Boolean)?picks:[null,null]};
  paintMatches();
  $("view").querySelector("[data-action=match-pair]").focus({preventScroll:true});
 }
 // Pola filtrów zostają na miejscu, więc wyszukiwanie nie traci fokusu ani klawiatury telefonu.
 function paintMatches(){
  const result=matchResult(),roles=matchRoles(result.all,matchFilter.role),roleField=$("matchRole");
  if(roleField!==document.activeElement&&[...roleField.options].map(o=>o.value).join("|")!==roles.join("|"))roleField.replaceChildren(...roles.map(v=>new Option(v==="all"?"Wszystkie":v,v)));
  for(const field of $("view").querySelectorAll("[data-match-filter]")){
   const value=String(matchFilter[field.dataset.matchFilter]);
   if(field.value!==value&&field!==document.activeElement)field.value=value;
  }
  $("match-dates").hidden=matchFilter.period!==customPeriod;
  const status=$("match-status"),text=matchStatus(result);
  if(status.textContent!==text)status.textContent=text;
  status.classList.toggle("warn",Boolean(result.range.error));
  $("match-clear").hidden=!isMatchFiltered(matchFilter);
  $("match-coverage").innerHTML=matchCoverage(result);
  $("match-pair").innerHTML=matchPairBody(result);
  $("match-list").innerHTML=matchList(result);
 }
 function changeMatches(change){
  if(change.period&&change.period!==customPeriod)change.period=Number(change.period);
  // Własny zakres zaczyna się od dat, które użytkownik właśnie ogląda.
  if(change.period===customPeriod)change={...change,from:matchFilter.period===wholeHistory?"":since(matchFilter.period),to:day()};
  matchFilter={...matchFilter,...change};matchCount=matchPortion;
  paintMatches();
 }
 function referee(){
  const result=matchResult(),{error}=result.range;
  const select=(id,key,label,options)=>`<div><label for="${id}">${label}</label><select id="${id}" data-match-filter="${key}">${options.map(([v,t])=>`<option value="${esc(v)}" ${v===matchFilter[key]?"selected":""}>${esc(t)}</option>`).join("")}</select></div>`;
  const dateField=(key,label)=>`<div><label for="match-${key}">${label}</label><input id="match-${key}" type="date" data-match-filter="${key}" value="${esc(matchFilter[key])}" aria-describedby="match-status"></div>`;
  return titleText("Sędzia","Mecze i testy sędziowskie z dostępnych danych.")
   +section("Mecze",box(`<div class="journal-filters match-filters"><div class="journal-search"><label for="matchSearch">Szukaj w nazwie meczu lub planu</label><input id="matchSearch" type="search" data-match-filter="search" value="${esc(matchFilter.search)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></div>
     ${select("matchPeriod","period","Okres",matchPeriods)}${select("matchRole","role","Rola",matchRoles(result.all,matchFilter.role).map(v=>[v,v==="all"?"Wszystkie":v]))}
     <div class="journal-dates" id="match-dates"${matchFilter.period===customPeriod?"":" hidden"}>${dateField("from","Od")}${dateField("to","Do")}</div></div>
    <div class="journal-summary"><p id="match-status" role="status" tabindex="-1"${error?' class="warn"':""}>${esc(matchStatus(result))}</p><button class="plain" id="match-clear" data-action="matches-clear"${isMatchFiltered(matchFilter)?"":" hidden"}>Wyczyść filtry</button></div>
    <div id="match-coverage">${matchCoverage(result)}</div>
    <div id="match-pair">${matchPairBody(result)}</div>
    <div id="match-list">${matchList(result)}</div>`))
   +section("Testy sędziowskie",box(`<div class="readout"><div><small>Sprint</small><strong>6 × 40 m</strong><small>Brak wyników w APH</small></div><div><small>Interwały</small><strong>48 × 75 m</strong><small>15 s biegu / 18 s marszu na 25 m · protokół roboczy</small></div></div><p class="small">Nie wyliczamy oficjalnych czasów sprintów z chwilowych odczytów GPS. Rejestracja poszczególnych prób i konfiguracja norm zaliczenia należą do kolejnego etapu.</p>`));
 }
 function strengthSelection(){
  const groups=exerciseGroups(rows),names=sortExercises(groups.keys(),meta.favorites||[]);
  const selection=exerciseSelection(names,exercise,search);
  if(names.includes(missingExercise))missingExercise="";
  if(exercise&&names.length&&selection.selected!==exercise)missingExercise=exercise;
  exercise=selection.selected;
  return {groups,names,selection};
 }
 // Wybór dotyczy jednego ćwiczenia, więc zmiana ćwiczenia zamyka porównanie.
 let compared=null;
 function exerciseResult(name,groups,{only,phrase}){
  const all=groups.get(name),gs=all.filter(g=>inRange(g.row.date,strengthDays)),latest=gs[0],compare=compareExercise(gs);
  const ranges=availableRanges(groups,strengthDays);
  const chartPoints=gs.slice().reverse().map(g=>({key:g.row.key,date:g.row.date,href:sessionHref(g.row),source:`raport · ${g.row.name}`,y:bestSet(g)?.load_kg??null}));
  const weighted=gs.some(g=>g.sets.some(s=>num(s.load_kg)!==null));
  const hist=gs.map(g=>`<details class="original" data-view-key="${esc(JSON.stringify([name,g.row.key]))}" ${g===latest?"open":""}><summary><strong>${esc(renderDate(g.row.date))}</strong> · ${esc(g.row.name)} · ${formatCount(g.sets.length,"set")}</summary>${setsTable(g.sets)}${g.sets.some(s=>s.reported_notes)?`<div class="note">${g.sets.filter(s=>s.reported_notes).map(s=>`<p><strong>Seria ${esc(s.set_number)}:</strong> ${esc(s.reported_notes)}</p>`).join("")}</div>`:""}<p class="small">${link(g.row,"Pełny trening →")}</p></details>`).join("");
  const coverage=loadNotes(gs)+coverageNote(["sessions","sets"],strengthDays);
  const wider=widerRange(all[0].row.date,ranges);
  const body=latest?`<div class="readout">${[...resultSummary(latest),{label:"Ostatnia data",value:date(latest.row.date),foot:""}].map(x=>`<div><small>${esc(x.label)}</small><strong>${esc(x.value)}</strong>${x.foot?`<small class="foot">${esc(x.foot)}</small>`:""}</div>`).join("")}</div>${compare?`<div class="note"><strong>${loadChange(compare.delta)}</strong><p>${date(compare.date)} → ${date(compare.latest)} · seria nr ${esc(compare.current.set_number)} w obu sesjach, tyle samo powtórzeń i różnica RPE do 0,5.</p></div>`:empty("Brak porównywalnej pary. Sprawdź wariant, numer serii roboczej, obciążenie, powtórzenia i RPE (różnica do 0,5).")}${coverage}${weighted?(chartPoints.filter(x=>num(x.y)!==null).length>=2?chart("strength",chartPoints,{unit:"kg",title:"Najcięższa seria w dacie"},"strength|"+name)+dataTable(chartPoints,"kg"):empty("Wykres ciężaru wymaga co najmniej dwóch sesji z podanym ciężarem."))+'<p class="chart-caption">Wykres pokazuje zapisany ciężar maksymalny, nie wynik 1RM. Linia łączy kolejne pomiary i nie pokazuje wartości między nimi. Sposób liczenia ciężaru, np. na hantel lub łącznie, stoi przy serii, jeżeli wynika z jej notatki. Serie bez ciężaru pozostają bez wartości.</p>':'<p class="chart-caption">W tym okresie serie nie mają podanego ciężaru. To nie oznacza 0 kg.</p>'}${comparisonView(gs,compared,{open:compared?.exercise===name,link:r=>link(r,"Pełny trening →")})}${hist}`
   :`<p><strong>Brak wykonań w wybranym okresie (${esc(ranges.find(([n])=>n===strengthDays)?.[1])}).</strong></p><p class="small">Ostatnie pobrane wykonanie: ${esc(renderDate(all[0].row.date))}.</p>${coverage}${wider?`<div class="actions exercise-wider"><button class="primary" data-action="range" data-target="strength" data-value="${wider[0]}">Rozszerz zakres: ${esc(wider[1])}</button></div>`:""}`;
  return `<section class="section" id="exercise-result"><div class="section-title exercise-title"><div><p class="small">${only?`Jedyne dopasowanie do „${esc(phrase)}”`:"Wybrane ćwiczenie"}</p><h2 id="exercise-title" tabindex="-1">${esc(name)}</h2></div><div class="actions">${only?`<button class="primary" data-action="exercise" data-name="${esc(name)}">Wybierz</button>`:""}${canEditPreferences(meta)?favoriteButton(name,meta.favorites,true):""}</div></div>${box(body)}<p class="exercise-more"><button data-action="exercise-browse">Inne ćwiczenia ↑</button></p></section>`;
 }
 const exercisePanel=({groups,selection})=>`<div id="exercise-options">${pickerBody(selection,{open:exercisesOpen,favorites:meta.favorites,editable:canEditPreferences(meta),expanded:favoritesOpen})}</div>${selection.shown?exerciseResult(selection.shown,groups,selection):""}`;
 const strengthFrom=()=>day(1-strengthDays);
 const strengthSessions=()=>categoryList(period(strengthDays).filter(x=>x.group==="strength"))+coverageNote(["activities","sessions"],strengthDays);
 function strength(){
  dashboard.history.want(strengthFrom());
  const view=strengthSelection(),{groups,names,selection}=view,toggle=pickerToggle(selection,exercisesOpen,names.length);
  return titleText("Siła i moc","",range("strength",availableRanges(groups,strengthDays),strengthDays))+historyBox("strength-history-state",strengthFrom())
  +(names.length?`<div class="exercise-picker"><label class="visually-hidden" for="exerciseSearch">Znajdź ćwiczenie</label><div class="exercise-search"><input id="exerciseSearch" type="search" value="${esc(search)}" placeholder="Znajdź ćwiczenie" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button id="exercise-toggle" data-action="${toggle.action}" aria-expanded="${toggle.picking}" aria-controls="exercise-options">${toggle.label}</button></div><p id="exercise-status" role="status">${esc(exerciseStatus(selection))}</p>${missingExercise?`<p class="notice exercise-missing">Ćwiczenia „${esc(missingExercise)}” nie ma już w pobranych danych. Wybierz inne.</p>`:""}</div><div id="exercise-panel">${exercisePanel(view)}</div>`
   :section("Ćwiczenia",box(`<p><strong>Brak ćwiczeń siłowych w pobranych danych.</strong></p><p class="small">Ćwiczenia pojawią się tutaj po zapisaniu ukończonego treningu z seriami.</p>${coverageNote(["sessions","sets"])}<p><a class="return-link" href="#training">Przejdź do Dziennika →</a></p>`)))
  +section("Sesje siłowe",`<div class="block" id="strength-sessions">${strengthSessions()}</div>`);
 }
 // Pole wyszukiwania zostaje na miejscu, dlatego nie traci fokusu ani klawiatury telefonu.
 function paintExercises(){
  const view=strengthSelection(),toggle=pickerToggle(view.selection,exercisesOpen,view.names.length),button=$("exercise-toggle");
  rememberDetails(shown);
  button.dataset.action=toggle.action;button.textContent=toggle.label;button.setAttribute("aria-expanded",toggle.picking);
  $("exercise-status").textContent=exerciseStatus(view.selection);
  $("exercise-panel").innerHTML=exercisePanel(view);
  $("strength-history-state").innerHTML=historyLine(strengthFrom());
  $("strength-sessions").innerHTML=strengthSessions();
  restoreDetails(shown);
 }
 const refocus=(...elements)=>{if(document.activeElement===document.body)elements.find(Boolean)?.focus({preventScroll:true});};
 const actionButton=wanted=>[...$("view").querySelectorAll("button[data-action]")].find(b=>Object.entries(wanted).every(([k,v])=>b.dataset[k]===v));
 // Przewija tylko wtedy, gdy najważniejszy wynik jest poza ekranem.
 function revealResult(){
  const result=$("exercise-result");if(!result)return;
  const {top}=result.getBoundingClientRect(),{bottom}=(result.querySelector(".readout")??result.querySelector(".block")).getBoundingClientRect();
  const move=top<0?top-12:Math.max(0,Math.min(bottom+12-visibleHeight(),top-12));
  if(move)window.scrollBy({top:move,behavior:"instant"});
 }
 function chooseExercise(name,source){
  exercise=name;missingExercise="";search="";exercisesOpen=false;favoritesOpen=false;
  render();
  if(source)refocus(actionButton({action:"exercise",source,name}),$("exercise-title"));
  else $("exercise-title")?.focus({preventScroll:true});
  revealResult();
 }
 function pickExercises({open=exercisesOpen,phrase=""}={}){
  search=phrase;exercisesOpen=open;
  $("exerciseSearch").value=search;
  paintExercises();
 }
 function browseExercises(){
  pickExercises({open:true});
  $("exercise-toggle").focus({preventScroll:true});
  if($("exerciseSearch").getBoundingClientRect().top<0)$("view").querySelector(".exercise-picker").scrollIntoView({block:"start",behavior:"instant"});
 }
 function recovery(){
  const rs=daily(recDays);const days=Array.from({length:recDays},(_,i)=>day(i-recDays+1));const dm=new Map(rs.map(d=>[d.calendar_date,d]));
  const series=(f,scale=1)=>days.map(d=>({date:d,source:"Garmin, dane dzienne",y:num(dm.get(d)?.[f])===null?null:Number(dm.get(d)[f])/scale}));
  // Każdy dzień ma własny zakres bazowy, więc dzisiejszy nie opisuje dawnych pomiarów.
  const h=series("hrv_last_night_ms").map(p=>({...p,band:baselineOf(dm.get(p.date))})),s=series("sleep_seconds",3600),r=series("resting_hr_bpm");
  return titleText("Regeneracja","Ostatnie pomiary, trzy noce i dłuższy kontekst snu, HRV i RHR.",range("recovery",[[7,"7 dni"],[14,"14 dni"],[28,"28 dni"],[90,"90 dni"]],recDays))
   +recoveryView(data.daily||[])
   +coverageNote(["daily"],recDays)
   +section("Ostatnie trzy noce",box(nightsView(data.daily||[])+'<p class="chart-caption">Brak pomiaru nie oznacza zera.</p>'))
   +`<div class="section layout"><section><div class="section-title"><h2>HRV · ms</h2></div>${box(chart("hrv",h,{unit:"ms",title:"HRV nocne",color:"#8eb8d3"})+`<p class="chart-caption">${h.some(p=>p.band)?"Zielone pasmo to zakres bazowy Garmin zapisany przy danym dniu. Dzień bez pasma nie ma zapisanego zakresu.":"Garmin nie podał zakresu bazowego dla żadnego dnia w tym okresie."}</p>`+dataTable(h,"ms"))}</section><section><div class="section-title"><h2>Sen · godziny</h2></div>${box(chart("sleep",s,{unit:"h",title:"Czas snu",color:"#cce38a",lo:0})+dataTable(s,"h"))}</section></div>`
   +section("Tętno spoczynkowe",box(chart("rhr",r,{unit:"bpm",title:"RHR",color:"#8eb8d3"})+dataTable(r,"bpm")))
   +section("Kompletność danych",box(`<p class="small">Sen: ${rs.filter(x=>num(x.sleep_seconds)!==null).length}/${recDays} nocy. HRV: ${rs.filter(x=>num(x.hrv_last_night_ms)!==null).length}/${recDays}. Brak pomiaru nie oznacza zera. Same HRV i RHR nie rozstrzygają o gotowości ani ryzyku urazu.</p>`));
 }
 function weekly(){
  const from=day(-7*(weekCount-1),weekStart(day()));
  dashboard.history.want(from);
  const weeks=weeklyVolume(rows,weekCount,{data:state.phase==="demo"?null:data}),metric=weekMetric;
  charts.set("weeks",{pickId:"weeks",reading:pick=>weekReading(weeks,metric,pick),step:(pick,n)=>stepWeek(weeks,pick,n),nearest:x=>weekAt(weeks,x)});
  return section("Tydzień do tygodnia",box(classificationNotice()+range("weekMetric",weekMetrics,weekMetric,"Analizowany parametr")+weekChart(weeks,metric,{pick:chartPicks.weeks})
   +historyBox("weeks-history",from)+coverageNote(["activities","sessions"],weekCount*7)
   +'<p class="chart-caption">Tygodnie od poniedziałku do niedzieli, tylko ukończone sesje z pobranych danych. Także tydzień bez ostrzeżenia może nie obejmować treningów, których nie zapisano. Liczba sesji, czas i obciążenie Garmin to różne miary i nie są równoważne. Obciążenie pochodzi tylko z zapisu urządzenia.</p>'),range("weeks",weekPeriods,weekCount));
 }
 // Tygodnie wybrane do porównania, zapisane jako daty poniedziałków.
 let comparedWeeks={};
 $("view").addEventListener("change",ev=>{const side=ev.target.dataset.weekSide;if(side){comparedWeeks={...comparedWeeks,[side]:ev.target.value};render();}});
 function weekComparison(){
  const weeks=weeklyVolume(rows,weekCount,{data:state.phase==="demo"?null:data});
  return section("Porównanie dwóch tygodni",box(pairView(weeks,comparedWeeks,weekMetric,range("weekMetric",weekMetrics,weekMetric,"Parametr podziału na rodzaje"))
   +'<p class="chart-caption">Te same sumy co na wykresie, tylko ukończone sesje. Różnica to odejmowanie dostępnych liczb, a nie ocena obciążenia. Sesje, czas i obciążenie Garmin to różne miary.</p>'));
 }
 function analytics(){
  const {categories,total}=volume(period(28));
  const sourceRows=[["activities","Aktywności Garmin"],["sessions","Raporty"],["sets","Serie siłowe"],["daily","Dane dzienne"]].map(([key,label])=>{
   const {count,limited,oldest}=responseCoverage(data.base??data,meta,key);
   return tr([label,`${fmt(count)} · limit ${limits[key]}${limited?' <span class="warn">osiągnięty</span>':""}${oldest?`<br><small>Najstarszy pobrany wpis: ${esc(renderDate(oldest))}</small>`:""}`]);
  });
  const partly=(known,count)=>known&&known<count?`<br><small>z ${fmt(known)} z ${fmt(count)} sesji</small>`:"";
  const row=({label,count,duration,timed,load,loaded,unknown},shown)=>tr([esc(label)+(unknown?`<br><small>w tym nieustalony rodzaj: ${fmt(unknown)}</small>`:""),shown,esc(formatDuration(duration))+partly(timed,count),fmt(load,1)+partly(loaded,count)]);
  return titleText("Analityka","Objętość w porównywalnych kategoriach oraz kompletność źródeł.")
   +weekly()
   +weekComparison()
   +section("Objętość · 28 dni",box(classificationNotice()+'<div class="volume">'+table(["Rodzaj","Sesje","Czas sesji","Obciążenie Garmin"],categories.map(x=>row(x,categoryCount(x.count))).join("")+row({label:"Razem",...total},fmt(total.count)).replace("<tr>",'<tr class="total">'))+'</div>'+coverageNote(["activities","sessions"],28)+`<p class="chart-caption">Czas sesji to suma z dostępnych źródeł: zapisu Garmin, a gdy go brak, z raportu. Raport wspólny dla kilku zapisów Garmin nie jest doliczany. Obciążenie Garmin pochodzi tylko z zapisu urządzenia. Nie porównuj całkowitego dystansu sprintów i spokojnego biegu jako równoważnego bodźca. Sesje z nieprawidłowym GPS mogą zawierać czas/dystans poza właściwym treningiem.</p>`))
   +section("Źródła i ograniczenia",box(table(["Źródło","Status"],[tr(["Garmin",esc(state.phase==="demo"?"Przykładowe dane":"Dane prywatne")]),tr(["FIT",meta.fit==null?"Niedostępny":formatCount(meta.fit.length,"record")]),tr(["Analiza spokojnych biegów",meta.summaryError||meta.summaries==null?"Odczyt niepełny":`${formatCount(meta.summaries.length,"summary")} · limit ${limits.summaries}`]),tr(["Ostatnia udana synchronizacja",esc(stamp((data.imports||[]).find(x=>["succeeded","success"].includes(x.status))?.finished_at))]),...sourceRows,...(data.history?[tr(["Starsza historia",`Wszystkie treningi z bazy od ${esc(renderDate(data.history.from))}`])]:[]),tr(["Wersja metody","3.1 · kwalifikowane odcinki FIT"])] .join(""))));
 }
 function noteView(r){
  const {report}=r,pain=painText(report),fragments=(report.values.notes??"").split(/\n+/).filter(Boolean);
  return `<div class="note"><p><strong>${rpeSessionLabel}</strong> · ${r.rpe!==null?fmt(r.rpe,1)+"/10":"Nie podano"}</p><p><strong>Ból / ograniczenia:</strong> ${pain?esc(pain):"Nie zgłoszono danych (nie oznacza 0/10)."}</p><p><strong>Wykonanie:</strong> ${esc(activityStatusLabel(r))}${r.sets.length?` · ${formatCount(r.sets.length,"recordedSet")}`:""}.</p><p><strong>Źródło:</strong> ${esc(r.source)}.</p>${report.saved_at?`<p><strong>Zapisano w aplikacji:</strong> ${esc(stamp(report.saved_at))}.</p>`:""}</div>${reportNotes(report,formatCount(fragments.length,"paragraph"))}${reportHistory(report,stamp)}${reportNote(r)}`;
 }
 function reportNote(r){
  if(state.phase==="demo")return '<p class="small">W trybie demonstracyjnym nie zapiszesz raportu.</p>';
  if(!reportsEnabled())return data.capabilities?.reports===0?"":'<p class="small">Dodawanie raportów nie jest jeszcze włączone na serwerze.</p>';
  return reportDrafts.started(reportTarget(r))?'<p class="small warn">Masz niezapisany raport tego treningu. Zniknie po odświeżeniu strony lub wylogowaniu.</p>':"";
 }
 // Gdy odpowiedź podstawowa ucięła serie, lista sesji jest pewna dopiero po pobraniu jej okresu.
 const setsUncertain=r=>r.s&&state.phase!=="demo"&&responseCoverage(data.base??data,meta,"sets").limited&&!(data.history?.from<=r.date);
 const setsNote=r=>setsUncertain(r)?`<p class="small warn">Lista serii może być niepełna.</p>${historyBox("sets-history",r.date)}`:"";
 function setsView(r,note=setsNote(r)){
  const exercises=recordedExercises(r.sets);
  if(!exercises.length)return section("Ćwiczenia i serie",box(empty(note?"W pobranych danych nie ma serii tego treningu.":"Brak zapisanych serii tego treningu.")+note));
  return section("Ćwiczenia i serie",note+`<div class="block exercise-log">${exercises.map(({name,sets})=>`<div><div class="section-title"><h3>${esc(name)}</h3><span class="small">${formatCount(sets.length,"set")}</span></div>${
   setsTable(sets)}${
   sets.some(x=>x.reported_notes)?`<details class="original"><summary>Notatki do ćwiczenia</summary><div class="note">${sets.filter(x=>x.reported_notes).map(x=>`<p><strong>${esc(x.set_number)}.</strong> ${esc(x.reported_notes)}</p>`).join("")}</div></details>`:""}</div>`).join("")}</div>`,
   `<span class="small">${formatCount(exercises.length,"exercise")} · ${formatCount(r.sets.length,"set")}</span>`);
 }
 // Plan i zapis stoją obok siebie, a tabela serii schodzi pod nie, żeby nie powtarzać tych samych liczb.
 function plannedSets(r){
  const linked=r.group==="strength"?schedule.entries.filter(({session})=>session?.key===r.key):[];
  if(!linked.length||(linked.length===1&&!String(linked[0].plan.instructions??"").trim()))return setsView(r);
  const view=(body,after=setsView(r))=>section("Plan a wykonanie",body)+after;
  if(linked.length>1)return view(box('<p class="small">Ten zapis jest powiązany z kilkoma jednostkami planu, więc nie wiadomo, z którą go zestawić. Plany otworzysz u góry.</p>'));
  const parsed=parsePrescription(linked[0].plan.instructions),items=comparePlan(parsed,r.sets);
  const original=`<details class="prescription-source" data-view-key="plan-original"><summary>Oryginalna instrukcja</summary>${prescriptionText(parsed.original,"prescription-text prescription-source-text")}</details>`;
  if(!items)return view(box(`<p class="small">Plan nie ma rozpisanych ćwiczeń w formacie, który można zestawić z zapisem.</p>${original}`));
  const gaps=r.sets.length?missingRecords(items):["W zapisie tego treningu nie ma serii. Poniżej jest tylko plan, a nie wykonanie."];
  return view(`<div class="block">${setsNote(r)}<p class="small">Plan trenera i zapisane serie. Ćwiczenia łączy nazwa. Różnice liczb nie są oceną treningu.</p>${
   gaps.map(x=>`<p class="small warn">${esc(x)}</p>`).join("")}${planSetsView(items)}${original}</div>`,
   r.sets.length?`<details class="block detail-kind detail-sets" data-view-key="detail-sets"><summary><strong>Zapisane serie w tabeli</strong> <span class="small">${formatCount(r.sets.length,"set")}</span></summary>${setsView(r,"")}</details>`:"");
 }
 function halvesView(r){
  const halves=r.a.segments??[],note=halvesNote(r),missing=missingParts(r.a);
  const row=(label,value)=>tr([esc(label),...halves.map(value),...Array(missing).fill("—")]);
  return section(r.group==="match"?"Zapis meczu · połowy":"Części zapisu",box((note?`<p class="small warn">${note}</p>`:"")+(halves.length?table(["",...partNames(r),...Array(missing).fill("Brak zapisu")],
   row("Czas",x=>esc(formatDuration(x.duration_s)))+row("Dystans",x=>num(x.distance_m)===null?"—":fmt(x.distance_m/1000,2)+" km")
   +row("Średnie HR",x=>measured(x.average_hr_bpm,v=>fmt(v)+" bpm"))+row("Maks. HR",x=>measured(x.max_hr_bpm,v=>fmt(v)+" bpm"))+row("Obciążenie Garmin",x=>fmt(x.training_load,1))):"")));
 }
 function classificationView(r){
  const options=Object.entries(types).map(([v,t])=>`<option value="${v}" ${v===r.kind?"selected":""}>${esc(t[0])}</option>`).join("");
  const unknown=r.kind==="unknown";
  return `<details class="block detail-kind" data-view-key="detail-kind"${unknown?" open":""}><summary><strong>Rodzaj sesji</strong> <span class="small">${esc(r.name)} · klasyfikacja: ${esc(r.classification)}</span></summary>
   ${unknown?'<p class="small">Rodzaj tej sesji nie jest ustalony. Wybierz go, aby trafiła do właściwego modułu.</p>':""}
   ${canEditPreferences(meta)?`<div class="detail-actions"><label class="visually-hidden" for="classification">Rodzaj sesji</label><select id="classification">${options}</select><button data-action="classification" class="primary">Zapisz rodzaj</button></div>`:'<p class="small">Zmiana rodzaju jest chwilowo niedostępna.</p>'}</details>`;
 }
 // Zapisany link może prowadzić do sesji starszej niż dane podstawowe.
 function missingDetail(){
  const searching=wantedSession===location.hash,older=!["unsupported"].includes(dashboard.history.status)&&state.phase!=="demo";
  if(searching)dashboard.history.want(earliest);
  const all=data.history?.from<=earliest;
  return titleText("Szczegóły niedostępne",all?"Nie znaleziono tej sesji w całej historii.":"Nie znaleziono sesji w pobranych danych.")+returnLink()
   +(searching?historyBox("detail-history",earliest):older&&!all?'<div class="actions"><button data-action="history-search">Szukaj w starszej historii</button></div>':"");
 }
 function detail(r){
  const a=r.a,time=startTime(r),status=activityStatusLabel(r);
  const linkedPlans=plansOf(r),name=nameOf(r);
  // Rodzaj do analiz i nazwa z zegarka zostają widoczne obok nazwy na ekranie.
  const about=[r.kind==="unknown"?"Rodzaj nieustalony":r.name,a?.activity_name||(isManual(r)?"Trening bez zapisu z zegarka":"Raport treningowy")].filter(text=>text!==name).join(" · ");
  const head=`<div class="detail-head">${returnLink()}<div class="eyebrow">${esc([renderDate(r.date),time,r.source].filter(Boolean).join(" · "))}</div><h1 tabindex="-1">${esc(name)}</h1>
   <p class="small">${esc(about)}${status==="Wykonano"?"":` · <strong>${esc(status)}</strong>`}</p>
   ${linkedPlans.map(({plan})=>`<p><a class="detail-plan" href="${esc(planHref(plan,schedule.entries))}">Plan · ${esc(plan.title||renderDate(plan.plan_date))}</a></p>`).join("")}${reportButton(r,"primary report-open")}${linkEnabled()&&canLink(r)?`<button class="report-open" data-action="link" data-target="${esc(r.key)}">Połącz z aktywnością Garmin</button>`:""}</div>`;
  // Wartość uzupełniona z raportu nie jest częścią zapisu Garmin.
  const reported=field=>a&&a[field]==null?reportedLabel(r):"",km=value=>value===null?["—",""]:[fmt(value/1000,2),"km"],bpm=value=>[fmt(value),num(value)===null?"":"bpm"];
  // Raport meczu nie zastępuje pomiaru, a suma bez jednej z części nie jest wynikiem meczu.
  const match=r.group==="match"&&a,duration=match?num(a.duration_s):r.duration,distance=match?num(a.distance_m):r.distance,report=match?matchReport([r]):"";
  const partly=field=>a?.segments?.some(x=>num(x[field])!==null)&&num(a[field])===null?"Tylko część pomiarów, patrz niżej":"";
  const origin=(field,value)=>partly(field)||(value===null?"":reported(field));
  const views={
   sets:()=>plannedSets(r),
   halves:()=>halvesView(r),
   record:()=>section(a?wholeRecord:reportedLabel(r),metrics([["Czas",formatDuration(duration),"",origin("duration_s",duration)],
    ...(r.group==="strength"&&distance===null?[]:[["Dystans",...km(distance),origin("distance_m",distance)||(distance!==null&&environmentOf(r)==="treadmill"?"Szacunek zegarka":"")]]),
    ["Średnie HR",...bpm(a?.average_hr_bpm),partly("average_hr_bpm")],[rpeSessionLabel,fmt(r.rpe,1),r.rpe===null?"":"/10",r.rpe===null?"Nie podano":"Raport zawodnika"]])+(report?`<p class="small coverage">${esc(report)}</p>`:""),a?'<span class="small">Cała aktywność, nie zawsze sama część główna</span>':""),
   main:()=>{
    const part=mainPart(r,fitMeta());
    if(part.status==="candidate")return section("Część główna",box(pendingRun(part,r,false)));
    if(!part.values)return section("Część główna",box(`<p class="small">${esc(partReasons[part.reason][1])} Poza trendem postępów.</p>`));
    return section(partTitle(part),(meta.capabilities?.main_parts==null?'<p class="notice">Brak informacji o wersjach zakresów. Ewentualne korekty nie są dostępne.</p>':"")+runHeadline(part,r.rpe,r.kind)+watchNote(part)+gapNotes(part)+segmentsPanel(part,r)+runFit(r,part)
     +`<p class="small detail-source">${esc(provenance(part))}</p>`,
     `<span class="small">${esc(scopeProof(part))}</span>`);
   },
   fit:()=>r.fit?section("Analiza FIT",`<div class="block" id="fit-section">${fitSection(r)}</div>`)
    :a&&meta.fit==null?section("Analiza FIT",box(empty("Nie udało się pobrać informacji o FIT.")+retryButton))
    :r.group==="match"&&a?section("Analiza FIT",box(empty(fitParts(r).length>1?`Brak plików FIT: ${esc(fitParts(r).map(x=>x.name).join(", "))}. Wyniki części z Garmina są wyżej.`:"Brak pliku FIT tego zapisu.")))
    :r.group==="endurance"||r.group==="speed"?section("Analiza FIT",box(empty("W pobranych danych nie ma pliku FIT tego treningu. Nie wyznaczamy metryk odcinków z całej aktywności."))):"",
   report:()=>section("Raport zawodnika",box(noteView(r)),correctionsEnabled()?reportButton(r,"plain",editAction):"").replace("<section","<section id=\"report-section\" tabindex=\"-1\""),
  };
  const kind=classificationView(r);
  return head+(r.kind==="unknown"?kind:"")+detailSections(r).map(name=>views[name]()).join("")+(r.kind==="unknown"?"":`<div class="section">${kind}</div>`);
 }
 // Wybór części stoi nad wynikami. Wszystko pod nim dotyczy tylko wybranego zapisu.
 function fitSection(r){
  const parts=fitParts(r),part=fitPartFor(r,fitPart),time=startTime({date:r.date,a:{started_at_utc:part.started}});
  const buttons=parts.length>1?`<div class="fit-parts" role="group" aria-label="Część zapisu">${parts.map(x=>`<button data-action="fit-part" data-value="${esc(x.id)}" aria-pressed="${x.id===part.id}">${esc(x.name)}${x.fit?"":"<small>brak FIT</small>"}</button>`).join("")}</div>`:"";
  const scope=part.name?`Dane FIT dotyczą tylko tej części: ${part.name}${time?`, start ${time}`:""}. To nie jest wynik całego ${r.group==="match"?"meczu":"zapisu"}.`:r.group==="match"?"Nie wiadomo, czy ten zapis obejmuje cały mecz.":"";
  const own=r.group==="endurance"&&mainPart(r,fitMeta()).original?'<p class="small">Tu są wartości z zegarka. Poprawki z raportu widać wyżej, w części głównej.</p>':"";
  return `${buttons}${own}${scope?`<p class="small" id="fit-scope">${esc(scope)}</p>`:""}<div id="fitContent"${part.fit?"":' data-painted="true"'}>${empty(part.fit?"Pobieranie szczegółowego zapisu…":`Brak pliku FIT: ${part.name}. Pozostałe wyniki tej części są w tabeli wyżej.`)}</div>`;
 }
 function chooseFitPart(id){
  if(!activeSession||fitPartFor(activeSession,fitPart).id===id)return;
  fitPart=id;fitState=null;fitChoice=null;
  if(shown)rememberDetails(shown);
  const release=holdView();
  $("fit-section").innerHTML=fitSection(activeSession);
  release?.();
  loadFit(activeSession);
 }
 function selectFragment(field){
  if(!fitState)return;
  const value=Number(field.value);
  if(field.id==="fitFrom")fitState.from=Math.min(value,fitState.to);else fitState.to=Math.max(value,fitState.from);
  fitSelection();
 }
 function chooseLap(index){
  const lap=fitState?.fit.laps[index];if(!lap)return false;
  Object.assign(fitState,{lap:index,from:0,to:lapLength(lap),lost:false});
  fitSelection();
  return true;
 }
 // Z tabeli przechodzimy do wyników tylko wtedy, gdy nie widać ich nazwy.
 function revealLap(){
  const bar=$("fit-lap");if(!bar)return;
  bar.focus({preventScroll:true});
  const {top,bottom}=bar.getBoundingClientRect();
  if(top<0||bottom>visibleHeight())bar.closest(".lap-bar").scrollIntoView({block:"start",behavior:"instant"});
 }
 // Wyniki zmienia dopiero zatwierdzony, poprawny zakres. Do tego czasu dotyczą poprzedniego.
 function applyFragment(){
  const lap=fitState?.fit.laps[fitState.lap];if(!lap||!$("fitFromTime"))return;
  const read=readFragment($("fitFromTime").value,$("fitToTime").value,lapLength(lap),formatClock);
  if(read.valid){Object.assign(fitState,{from:read.from,to:read.to});return fitSelection();}
  showFragmentErrors(read.errors);
  $("fitRangeNote").textContent=`Zakres nie został zmieniony. Wyniki nadal dotyczą ${formatClock(fitState.from)}–${formatClock(fitState.to)}.`;
  $(read.errors.from?"fitFromTime":"fitToTime").focus({preventScroll:true});
 }
 function showFragmentErrors({from="",to=""}={}){
  for(const [id,text] of [["fitFromTime",from],["fitToTime",to]]){$(id).setAttribute("aria-invalid",Boolean(text));$(id+"Error").textContent=text;}
  $("fitRangeNote").textContent="";
 }
 function wholeLap(){
  const lap=fitState?.fit.laps[fitState.lap];if(!lap)return;
  Object.assign(fitState,{from:0,to:lapLength(lap)});
  fitSelection();
 }
 // Wybór okrążeń do porównania należy do jednego zapisu FIT, więc każda połowa ma własny.
 let lapGroups={},lapMetric="pace",paintLapGroup=()=>"";
 function compareLaps(label){
  const {id,fit,part}=fitState,{group}=activeSession;
  paintLapGroup=()=>lapCompareView(fit,{group,chosen:lapGroups[id],metric:lapMetric,label,part});
  return fit.laps.length>1?`<details class="lap-group" data-view-key="lap-group"><summary><strong>Porównaj okrążenia</strong></summary><div id="lap-group">${paintLapGroup()}</div></details>`:"";
 }
 function changeLapGroup(action,value){
  if(!fitState||!$("lap-group"))return;
  const {id,fit:{laps}}=fitState,chosen=lapGroups[id]??[];
  lapGroups[id]=action==="lap-pick"?toggleLap(laps,chosen,Number(value)):action==="lap-all"?allLaps(laps):action==="lap-second"?everySecondLap(laps,chosen):[];
  $("lap-group").innerHTML=paintLapGroup();
  refocus(actionButton({action,value}),actionButton({action:"lap-pick"}));
 }
 // Przesuwany suwak zostaje w dokumencie. Zmieniają się tylko podpisy i wyniki pod nim.
 function fitSelection(){
  const el=$("fitContent");if(!el||!fitState||!activeSession)return;
  const f=fitState.fit,lap=f.laps[fitState.lap];if(!lap){el.innerHTML=empty("Brak okrążeń w FIT.");el.dataset.painted="true";return;}
  const max=lapLength(lap);
  const from=Math.min(fitState.from,max),to=Math.min(fitState.to,max),whole=from===0&&to===max;
  const selected=selectSamples(f.records,lap,from,to);
  const running=runningSamples(selected,activeSession.group),average=sampleStats(running);
  const step=Math.max(1,Math.ceil(selected.length/120)),points=Array.from({length:Math.ceil(selected.length/step)},(_,i)=>{const batch=selected.slice(i*step,(i+1)*step);return{label:formatClock((batch[0].t-lap.start)/1000),hr:mean(batch.map(x=>x.h)),speed:mean(batch.map(x=>x.v)),cadence:mean(batch.map(x=>x.c)),power:mean(batch.map(x=>x.p))}});
  // Podsumowanie biegu dotyczy pierwszego zapisu i nie opisuje okrążeń pozostałych części.
  const summary=fitState.id===String(activeSession.a.garmin_activity_id)?activeSession.summary:null,within=fitState.part?esc(fitState.part)+" · ":"";
  const roles=fitState.id===activeSession.main?.activity_id?lapRoles(activeSession):null;
  const lapLabel=(l,i)=>{
   const name=lapName(i),main=summary?.lap;
   if(l.invalid)return [name,"podejrzany zapis"];
   if(roles)return [name,roles(i)];
   if(main?.index===i)return [name,lapRole(summary,activeSession.a)];
   if(main&&activeSession.kind==="easy"&&i<main.index)return [name,"rozgrzewka / etap wstępny (kandydat)"];
   if(main&&activeSession.kind==="easy"&&i>main.index&&num(l.cadence)!==null&&l.cadence<120)return [name,"schłodzenie / marsz (kandydat)"];
   return [name];
  };
  const scope=within+esc(fragmentScope(fitState.lap,from,to,max,formatClock)).replace(/[\d:]+–[\d:]+/,'<span class="scope-range">$&</span>');
  // Only short contiguous, plausible running records; never present the duration as official sprint time.
  const detected=[],speed=activeSession.group==="speed";
  if(speed){
   let burst=[];
   const flush=()=>{if(burst.length>=2){const a=burst[0],z=burst[burst.length-1];detected.push({offset:(a.t-lap.start)/1000,samples:burst.length,max:Math.max(...burst.map(x=>x.v)),distance:num(a.d)!==null&&num(z.d)!==null?Math.max(0,z.d-a.d):null});}burst=[];};
   for(const x of selected){const good=num(x.v)!==null&&x.v>=5&&x.v<=12&&num(x.c)!==null&&x.c>=120&&x.c<=300;if(!good||(burst.length&&x.t-burst[burst.length-1].t>1500))flush();if(good)burst.push(x);}flush();
  }
  const sprintHtml=speed&&!lap.invalid?`<h3>${within}Wykryte szybkie fragmenty</h3>`+ (detected.length?table(["Od początku okrążenia","Próbki od 18 km/h","Maks. prędkość GPS","Dystans fragmentu"],detected.map(x=>tr([esc(formatSegmentDuration(x.offset)),fmt(x.samples),fmt(x.max*3.6,1)+" km/h",x.distance===null?"—":fmt(x.distance,1)+" m"])).join("")):empty("Brak kwalifikujących się fragmentów."))+'<p class="chart-caption">To fragmenty wykryte algorytmicznie, nie pełne powtórzenia. Dystans pomiędzy próbkami nie odpowiada odcinkowi od startu do mety. Nie używaj jako czasu testu 40 m.</p>':"";
  const stats=`<div class="readout"><div><small>Średnie HR</small><strong>${measured(average.hr,v=>fmt(v,1)+" bpm")}</strong></div><div><small>Tempo</small><strong>${esc(pace(average.pace))}</strong></div><div><small>Kadencja</small><strong>${measured(average.cadence,v=>fmt(v)+" kroków/min")}</strong></div></div>`;
  const chosen=i=>fitState.lap===i;
  const lapRow=(cells,i)=>tr(cells).replace("<tr>",`<tr class="lap-row${chosen(i)?" chosen":""}">`);
  const lapTable=`<h3>${within}Całe okrążenia</h3><p class="small">Wybierz okrążenie, aby zobaczyć jego wyniki.</p>${table(["Okrążenie","Czas","Dystans","Średnie HR","Jakość"],f.laps.map((l,i)=>lapRow([lapLabel(l,i).map((x,n)=>n?`<small>${esc(x)}</small>`:`<button data-action="lap" data-target="table" data-value="${i}" aria-pressed="${chosen(i)}">${esc(x)}</button>`).join("")+(chosen(i)?'<small class="accent">Wybrane</small>':""),esc(formatSegmentDuration(l.seconds)),num(l.distance)===null?"—":fmt(l.distance/1000,2)+" km",fmt(l.hr),l.invalid?"⚠ Wykluczone":"FIT"],i)).join(""))}`;
  const stepButton=(step,label,sign)=>`<button data-action="lap-step" data-value="${step}" aria-label="${label}" aria-describedby="fit-lap" aria-disabled="${neighbourLap(f.laps,fitState.lap,step)===null}">${sign}</button>`;
  // Pasek zostaje na ekranie podczas czytania wyników, więc zawsze widać, czego dotyczą.
  const lapBar=`<div class="lap-bar"><p id="fit-lap" tabindex="-1"><strong>${within}${esc(lapName(fitState.lap))} z ${fmt(f.laps.length)}</strong>${lapLabel(lap,fitState.lap).slice(1).map(x=>`<small>${esc(x)}</small>`).join("")}</p>${f.laps.length>1?`<div class="chart-steps">${stepButton(-1,"Poprzednie okrążenie","←")}${stepButton(1,"Następne okrążenie","→")}</div>`:""}</div>`;
  const lapGroup=compareLaps(lapLabel);
  const lapButtons=`<div class="lapbuttons${f.laps.length>8?" many":""}" role="group" aria-label="Wybór okrążenia">${f.laps.map((l,i)=>`<button data-action="lap" data-value="${i}" aria-pressed="${fitState.lap===i}">${esc(lapName(i))}</button>`).join("")}</div>`;
  const samples=`<h3>Próbki biegu · ${scope}</h3><p class="small">Obliczone na bieżąco dla zaznaczonego zakresu.</p><p class="small">Zakwalifikowano ${fmt(running.length)} z ${fmt(selected.length)} próbek. Przy sprintach te metryki nie zastępują czasu 40 m.</p>${stats}`;
  const charts=`<details class="original" data-view-key="fit-charts"${speed?"":" open"}><summary><strong>Wykresy · ${scope}</strong></summary><p class="small">Wszystkie próbki, także spoza biegu.</p><h3>Tętno · bpm</h3>${plot(points.map(p=>({label:p.label,y:p.hr})),{title:"HR w zaznaczonym odcinku",unit:"bpm",color:"#8eb8d3"})}<h3>Prędkość · km/h</h3>${plot(points.map(p=>({label:p.label,y:p.speed===null?null:p.speed*3.6})),{title:"Prędkość",unit:"km/h",lo:0})}<h3>Kadencja · kroków/min</h3>${plot(points.map(p=>({label:p.label,y:p.cadence})),{title:"Kadencja",unit:"kroków/min",color:"#8eb8d3",lo:0})}<h3>Moc · W (jeśli dostępna)</h3>${plot(points.map(p=>({label:p.label,y:p.power})),{title:"Moc",unit:"W",lo:0})}<details class="original"><summary>Tabela zagregowanych próbek</summary>${table(["Od początku","Średnie HR","km/h","kroków/min","W"],points.map(p=>tr([esc(p.label),fmt(p.hr,1),p.speed===null?"—":fmt(p.speed*3.6,1),fmt(p.cadence),fmt(p.power)])).join(""))}</details></details>`;
  const results=`${sprintHtml}${samples}${charts}`;
  if(fitState.painted===lap&&$("fit-results")){
   if(shown)rememberDetails(shown);
   $("fitFrom").value=from;$("fitTo").value=to;
   $("fitFromLabel").textContent="Od "+formatClock(from);$("fitToLabel").textContent="Do "+formatClock(to);
   $("fitFromTime").value=formatClock(from);$("fitToTime").value=formatClock(to);
   showFragmentErrors();
   $("fitWhole").setAttribute("aria-disabled",whole);
   $("fit-results").innerHTML=results;
   if(shown)restoreDetails(shown);
   return;
  }
  const timeField=(id,label,value)=>`<div><label for="${id}">${label}</label><input id="${id}" type="text" inputmode="decimal" autocomplete="off" maxlength="6" value="${formatClock(value)}" aria-describedby="${id}Error fitRangeHint"><p class="small warn" id="${id}Error"></p></div>`;
  const fragmentForm=`<form id="fitRange" class="fit-range" novalidate>${timeField("fitFromTime","Początek (min:s)",from)}${timeField("fitToTime","Koniec (min:s)",to)}
   <div class="actions"><button type="submit">Pokaż fragment</button><button type="button" class="plain" id="fitWhole" data-action="lap-whole" aria-disabled="${whole}">Całe okrążenie</button></div>
   <p class="chart-caption" id="fitRangeHint">Ustaw fragment suwakiem albo wpisz czas od początku okrążenia, np. 5:00 lub 5,00.</p><p class="small warn" id="fitRangeNote" role="status"></p></form>`;
  const measures=lap.invalid?`<div class="notice">Prędkość maksymalna przekracza 43,2 km/h. Okrążenie wykluczone z metryk jakości biegu; możliwy błąd lub transport.</div>`:`<div class="selection"><label><span id="fitFromLabel">Od ${formatClock(from)}</span><input type="range" id="fitFrom" min="0" max="${max}" step="1" value="${from}"></label><label><span id="fitToLabel">Do ${formatClock(to)}</span><input type="range" id="fitTo" min="0" max="${max}" step="1" value="${to}"></label></div>${fragmentForm}<div id="fit-results">${results}</div>`;
  // W treningu szybkości najpierw widać szybkie fragmenty, a tabelę okrążeń niżej.
  const release=returning?null:holdView();
  if(shown)rememberDetails(shown);
  el.innerHTML=`<div class="small">${formatCount(f.recordCount,"record")} · ${formatCount(f.laps.length,"lap")} · bez danych o pozycji GPS</div>${fitState.lost?`<p class="small warn" role="status">Wybranego wcześniej okrążenia nie ma w nowych danych. Pokazano: ${esc(lapName(fitState.lap))}.</p>`:""}${speed?lapButtons+lapBar+measures+lapTable+lapGroup:lapTable+lapGroup+lapButtons+lapBar+measures}`;
  const picked=el.querySelector(".lapbuttons [aria-pressed=true]");
  if(picked)picked.parentElement.scrollLeft=picked.offsetLeft-(picked.parentElement.clientWidth-picked.offsetWidth)/2;
  fitState.painted=lap;el.dataset.painted="true";
  if(shown)restoreDetails(shown);
  release?.();
 }
 // Trwające i zakończone pobrania są wspólne, więc ten sam zapis nie jest pobierany drugi raz.
 function fitOf(id){
  if(!fitCache.has(id)){
   const request=Promise.resolve(inDemo()?demoFit(id):dashboard.api("fitness-dashboard-v3/api?activity="+encodeURIComponent(id)));
   fitCache.set(id,request);
   request.then(fit=>{request.fit=fit;},()=>{if(fitCache.get(id)===request)fitCache.delete(id);});
  }
  return fitCache.get(id);
 }
 // Miejsce na wyniki z próbek FIT części głównej. Bez zapisu FIT nie powstaje.
 function runFit(run,part){
  const id=partActivity(run);
  if(!run.fit||!id||!runFitNeeded(run,part))return "";
  const fit=fitCache.get(id)?.fit;
  return `<div class="run-fit" data-run-fit="${esc(run.key)}"${fit?' data-painted="true"':""}>${fit?runFitBody(run,part,fit):'<p class="small">Pobieranie zapisu FIT części głównej…</p>'}</div>`;
 }
 const runFitNeeded=(run,part)=>part.status==="confirmed"&&(part.structure?.continuous||isIntervals(run,part));
 const runFitBody=(run,part,fit)=>isIntervals(run,part)?hrCurve(part,fit,repOf(run)):partHalvesView(part,run,fit);
 async function loadRunFit(){
  const slot=$("view").querySelector("[data-run-fit]:not([data-painted])"),run=slot&&rows.find(r=>r.key===slot.dataset.runFit),signal=dashboard.signal;
  if(!run||!state.signedIn&&!inDemo())return;
  let body;
  try{body=runFitBody(run,mainPart(run,fitMeta()),await fitOf(partActivity(run)));}
  catch{body='<p class="small warn">Nie udało się pobrać zapisu FIT części głównej.</p><button data-action="run-fit-retry">Pobierz ponownie</button>';}
  if(!dashboard.current(signal)||!slot.isConnected)return;
  const release=holdView();
  slot.innerHTML=body;slot.dataset.painted="true";
  release?.();
 }
 async function loadFit(r){
  if(!state.signedIn&&!inDemo()||!r?.fit||!r.a)return;
  const {id,name,fit:available}=fitPartFor(r,fitPart),signal=dashboard.signal,current=()=>dashboard.current(signal)&&activeSession===r&&fitPartFor(r,fitPart).id===id;
  if(!available)return;
  try{
   const fit=await fitOf(id);
   if(!current())return;
   if(!$("fitContent").dataset.painted||fitState?.fit!==fit){
    const choice=fitChoiceFrom(fitState)??fitChoice;
    fitState={id,fit,part:name,...fitSelectionFor(fit.laps||[],choice?.id===id?choice:null,id===r.main?.activity_id?r.main.segments.find(x=>x.role==="work").lap:id===String(r.a.garmin_activity_id)?r.summary?.lap?.index:undefined)};
    fitSelection();
   }
   settleView();
  }catch(e){if(current()&&$("fitContent")){fitChoice=fitChoiceFrom(fitState)??fitChoice;fitState=null;delete $("fitContent").dataset.painted;$("fitContent").innerHTML=empty(name?`Nie udało się pobrać FIT: ${esc(name)}.`:"Nie udało się pobrać FIT.")+'<button data-action="fit-retry">Pobierz ponownie</button>';}}
 }
 function route(){
  const h=location.hash.replace(/^#\/?/,"");
  if(h.startsWith("planner/"))return {page:"planner",target:parsePlanTarget(h)};
  if(h.startsWith("workout/"))return {page:"workout",target:parsePlanTarget(h.replace(/^workout/,"planner"))};
  if(h.startsWith("session/")){try{return{page:"detail",id:decodeURIComponent(h.slice(8))}}catch{return{page:"training"}}}
  return {page:knownPages.has(h)?h:"overview"};
 }
 function resetAccount(){
  const current=route();
  if((data||meta)&&(current.page==="detail"||current.page==="workout"||current.target))history.replaceState(history.state,"",location.pathname+location.search+"#overview");
  navigation.reset();shown=null;openedLink=null;returning=null;
  runPair={...pairDefaults};runView=runDefaults;runShape=null;runRep=null;
  data=null;meta=null;rows=[];activeSession=null;
  speedDays=90;listCounts={};matchFilter={...matchDefaults};
  comparedMatches={...matchPairDefaults};
  fitCache.clear();fitState=null;fitChoice=null;fitPart="";missingExercise="";pressed=null;loadedAt=null;wantedSession="";
  lapGroups={};lapMetric="pace";paintLapGroup=()=>"";
  compared=null;
  planOffset=0;planRolling=false;schedule=null;suggestions=new Map();lastPlanFocus=null;openedUnit=null;workout=null;
  comparedWeeks={};
  demoFit=null;for(const drafts of [demoProgress,demoStrength])drafts.setAccount(null);
  exercise="";search="";exercisesOpen=false;favoritesOpen=false;journal={...journalDefaults};strengthDays=180;runDays=90;recDays=28;matchCount=matchPortion;weekCount=8;weekMetric="count";charts.clear();chartPicks={};
  clearTimeout(toastTimer);$("toast").hidden=true;$("toast").textContent="";
  $("freshnessDialog").close();$("freshnessView").replaceChildren();
  if(dialog.open)dialog.close();
  sentReports.clear();closeReport();closeManual();closeLink();closeSave();
  $("loginForm").reset();clearAccountForms();
 }
 function entry(phase){
  const login='<button class="primary" data-action="login">Zaloguj się</button>';
  const demo='<button data-action="demo">Wypróbuj demo</button>';
  const retry='<button class="primary" data-action="retry">Spróbuj ponownie</button>';
  const again='<button class="primary" data-action="login">Zaloguj się ponownie</button>';
  const [title,description,actions]=state.expired&&phase==="authError"
   ?["Sesja wygasła. Zaloguj się ponownie.","Dane są ukryte. Niedokończony szkic treningu z tej karty wróci po zalogowaniu na to samo konto.",again+'<button data-action="retry">Spróbuj ponownie</button>']
   :state.expired&&phase==="signedOut"?["Sesja wygasła. Zaloguj się ponownie.","Dane są ukryte. W demo znajdziesz wyłącznie przykładowe dane.",again+demo]:{
   checking:["Sprawdzanie sesji…"],
   signedOut:["Twoje treningi i regeneracja","Zaloguj się, aby zobaczyć swoje wyniki. W demo znajdziesz wyłącznie przykładowe dane.",login+demo],
   loading:["Pobieranie Twoich danych…"],
   signingOut:["Wylogowywanie…"],
   authError:["Nie udało się potwierdzić sesji.","Sprawdź połączenie i spróbuj ponownie. Możesz też zalogować się od nowa.",retry+'<button data-action="login">Zaloguj się</button>'],
   logoutError:["Nie udało się zakończyć sesji.","Dane są ukryte. Ponów wylogowanie.",'<button class="primary" data-action="logout">Spróbuj ponownie</button>'],
   error:["Nie udało się pobrać Twoich danych.","Sprawdź połączenie i upewnij się, że masz dostęp do konta.",retry],
  }[phase];
  const failed=phase.toLowerCase().endsWith("error");
  const offline=navigator.onLine===false&&["error","authError"].includes(phase)?`<p>${offlineText}</p>`:"";
  return `<section class="entry${failed?" error":""}"${failed?' role="alert"':""}><div class="eyebrow">Athlete Performance Hub</div><h1>${title}</h1>${offline||(description?`<p>${description}</p>`:"")}${actions?`<div class="actions">${actions}</div>`:""}</section>`;
 }
 function setSchedule(){schedule=buildSchedule(meta,rows,day());suggestions=suggestMatches(schedule,rows);}
 function render(){
  const {phase,signedIn,fetchedAt,partial}=state;
  const demo=phase==="demo",busy=["checking","loading","signingOut"].includes(phase);
  const status={
   checking:"Sprawdzanie sesji…",signedOut:"Brak aktywnej sesji",demo:"DEMO · przykłady",
   loading:"Pobieranie…",ready:"Prywatne dane",refreshing:"Odświeżanie…",stale:"Dane nieaktualne",
   error:"Dane niedostępne",authError:state.expired?"Sesja wygasła":"Sesja niepotwierdzona",signingOut:"Wylogowywanie…",logoutError:"Błąd wylogowania",
  };
  // Doczytanie starszej historii nie unieważnia pobranych już zapisów FIT.
  if(loadedAt!==state.fetchedAt||!state.data){runRequest=null;fitCache.clear();fitChoice=fitChoiceFrom(fitState)??fitChoice;loadedAt=state.fetchedAt;}
  ({data,meta}=state);
  $("status").className="status "+(phase==="ready"?"live":"");
  $("status").textContent=status[phase];
  $("refresh").hidden=!signedIn||!data;
  $("refresh").disabled=phase==="refreshing";
  $("account").hidden=!signedIn&&!demo;
  $("account").textContent=signedIn?"Konto":"Zaloguj się";
  // Także przy zamkniętym oknie, aby po wylogowaniu nie został w nim adres konta.
  paintAccount();
  $("freshness").hidden=!data;
  paintFreshness();
  $("view").setAttribute("aria-busy",String(busy));
  const banner=$("banner");
  const rt=route();
  const entered=enterView();
  const release=shown===entered&&!returning&&page!=="workout"?holdView():null;
  if(!data||rt.page!=="workout"){
   workout=null;
   document.body.classList.remove("workout-mode");
   syncAwake();
  }
  if(!data){
   $("nav").replaceChildren();$("subnav").replaceChildren();$("footer").textContent="";
   banner.hidden=true;banner.replaceChildren();
   $("view").innerHTML=entry(phase);
   shown=null;
   return;
  }
  const warnings=[];
  if(demo)warnings.push("Tryb demonstracyjny. Wszystkie wyniki są przykładowe. Zmiany pozostaną tylko w demo.");
  if(state.stale)warnings.push("Nie udało się odświeżyć danych. Wyświetlam ostatnie dostępne wyniki.","Ostatnie udane pobranie (Warszawa) · "+stamp(fetchedAt));
  if(partial)warnings.push("Część danych rozszerzonych jest chwilowo niedostępna.");
  if(meta.planError)warnings.push(planMessages.unavailable);
  if(!demo&&data.capabilities?.reports===0)warnings.push("Nie udało się odczytać raportów zapisanych w aplikacji. Widzisz tylko dane źródłowe.");
  if(meta.summaryError)warnings.push("Podsumowania spokojnych biegów są niepełne.");
  banner.hidden=!warnings.length;
  banner.innerHTML=warnings.map(w=>`<p>${esc(w)}</p>`).join("")+(phase==="stale"?'<button data-action="retry">Spróbuj ponownie</button>':"");
  // Szczegóły FIT tej samej sesji zostają na ekranie do czasu pobrania nowych.
  const sameSession=shown===entered&&rt.page==="detail"&&Boolean(activeSession)&&isSession(activeSession,rt.id);
  const keptFit=sameSession&&fitState?$("fitContent"):null;
  const chosenKind=sameSession?$("classification")?.value:null,previousKind=activeSession?.kind;
  rows=withReports(sessions(data,meta),sentReports,state.fetchedAt);setSchedule();
  page=rt.page;activeSession=rt.id?rows.find(r=>r.key===rt.id)??rows.find(r=>isSession(r,rt.id)):null;
  if(activeSession&&setsUncertain(activeSession))dashboard.history.want(activeSession.date);
  $("nav").innerHTML=menu(page,navigation.origin()?.view.page);
  $("subnav").innerHTML=moduleSwitch(page);
  if(page==="workout")renderWorkout(rt.target);
  else $("view").innerHTML=page==="detail"?(activeSession?detail(activeSession):missingDetail()):({overview,planner,training,progress,running,speed,strength,recovery,analytics,referee}[page]||overview)();
  shown=entered;
  if(keptFit&&activeSession&&fitPartFor(activeSession,fitPart)?.id===fitState.id)$("fitContent")?.replaceWith(keptFit);
  if(chosenKind&&$("classification")&&activeSession.kind===previousKind)$("classification").value=chosenKind;
  if(page!=="workout")restoreDetails(entered);
  release?.();
  if(["overview","planner"].includes(page))void markStartedWorkouts();
  const planDetails=$("plan-details");
  if(page!=="planner"||!rt.target)lastPlanFocus=null;
  else if(returning)lastPlanFocus=location.hash;
  else if(planDetails&&lastPlanFocus!==location.hash){
   lastPlanFocus=location.hash;
   showPlanDetails();
  }
  settleView();
  if(returning&&page==="planner"&&!rt.target)focusUnit();
  $("footer").textContent="Athlete Performance Hub 3.0 · "+(demo?"Tryb demonstracyjny":"Prywatne dane · Pobrano (Warszawa) "+stamp(fetchedAt))+" · "+(data.as_of?"Stan "+stamp(data.as_of):"Garmin + raporty")+" · wersja metody FIT 3.1";
  if(page!=="running")runRequest=null;
  if(phase!=="refreshing")void loadRunFit();
  if(activeSession?.fit&&(phase!=="refreshing"||fitCache.has(fitPartFor(activeSession,fitPart).id)))loadFit(activeSession);
 }
 // Kolejna część historii. Pola, w których można właśnie pisać, zostają na miejscu.
 function renderHistory(){
  queueMicrotask(()=>{if(linkOpen&&!linkOpen.choice&&linkCandidates(rows,linkOpen.row).length!==linkOpen.candidates.length)listLinks();});
  const paint=page==="training"&&$("journal-list")?paintJournal:page==="strength"&&$("exercise-panel")&&document.activeElement===$("exerciseSearch")?paintExercises:null;
  const repaint=paint??(page==="referee"&&$("match-list")?paintMatches:null);
  if(!repaint||shown?.hash!==location.hash)return render();
  ({data,meta}=state);
  rows=withReports(sessions(data,meta),sentReports,state.fetchedAt);setSchedule();
  const release=returning?null:holdView();
  repaint();
  release?.();
  settleView();
  paintFreshness();
 }
 // Każdy moduł przywraca wyłącznie własne ustawienia.
 const viewSettings={
  detail:[()=>({fitChoice:fitChoiceFrom(fitState)??fitChoice,fitPart,runRep}),v=>{({fitChoice,fitPart,runRep=null}=v);}],
  training:[()=>({journal}),v=>{({journal}=v);}],
  strength:[()=>({chartPicks,exercise,search,strengthDays,exercisesOpen,favoritesOpen,shown:$("exercise-title")?.textContent}),v=>{({chartPicks,exercise,search,strengthDays,exercisesOpen,favoritesOpen}=v);}],
  running:[()=>({chartPicks,runDays,listCounts,runPair,runView,runShape,runRep}),v=>{({chartPicks,runDays,listCounts,runPair,runView=runDefaults,runShape=null,runRep=null}=v);}],
  speed:[()=>({speedDays,listCounts}),v=>{({speedDays,listCounts}=v);}],
  recovery:[()=>({chartPicks,recDays}),v=>{({chartPicks,recDays}=v);}],
  referee:[()=>({matchCount,matchFilter,comparedMatches}),v=>{({matchCount,matchFilter,comparedMatches}=v);}],
  planner:[()=>({planOffset,planRolling}),v=>{({planOffset,planRolling}=v);}],
 };
 // Ta sama sesja może mieć link w wykresie, tabeli i historii. Każde z tych miejsc jest osobne.
 const regionOf=el=>(el.closest("section")?.querySelector("h1,h2,h3")?.textContent??"")+(el.closest("[data-chart]")?"|wykres":el.closest(".value-table")?"|tabela":"");
 const sessionLinks=()=>[...$("view").querySelectorAll('a[href^="#session/"]')].map(el=>({el,href:el.getAttribute("href"),region:regionOf(el)}));
 // Zapamiętuje fokus i widoczne miejsce. Zwrócona funkcja przywraca je po narysowaniu widoku.
 function holdView(){
  const items=trackedElements($("view"),regionOf).map(item=>({...item,...(({top,bottom})=>({top,bottom}))(item.el.getBoundingClientRect())}));
  const active=document.activeElement,focused=items.find(item=>item.el===active)?.key;
  const range=active?.type==="search"?[active.selectionStart,active.selectionEnd]:null;
  // Rozwinięta sekcja na środku ekranu to miejsce czytania, nawet gdy wyżej widać jeszcze przyciski wykresu.
  const reading=document.elementFromPoint(window.innerWidth/2,visibleHeight()/2)?.closest("details[open]")?.querySelectorAll("summary,a[href]")??[];
  const anchors=window.scrollY>0?anchorOrder(items,visibleHeight(),[pressed,active,...reading]).map(({key,top})=>({key,top})):[];
  return ()=>{
   const after=new Map(trackedElements($("view"),regionOf).map(({key,el})=>[key,el]));
   if(document.activeElement===document.body&&focused){
    const el=after.get(focused);
    el?.focus({preventScroll:true});
    if(range&&el)el.setSelectionRange(...range);
   }
   const offset=heldOffset(anchors,new Map([...after].map(([key,el])=>[key,el.getBoundingClientRect().top])));
   if(Math.abs(offset)>1)window.scrollBy({top:offset,behavior:"instant"});
  };
 }
 function eachDetails(use){
  const seen=new Map();
  for(const el of $("view").querySelectorAll("details")){
   const name=el.dataset.viewKey??JSON.stringify([regionOf(el),el.querySelector("summary")?.textContent]);
   const count=seen.get(name)??0;
   seen.set(name,count+1);
   use(el,name+"#"+count);
  }
 }
 // Tryb treningowy sam pilnuje swojego układu i rozwinięć.
 function rememberDetails(entry){
  if(shown!==entry||page==="workout")return;
  entry.details??=new Map();
  eachDetails((el,key)=>entry.details.set(key,el.open));
 }
 function restoreDetails({details}){
  if(details)eachDetails((el,key)=>{if(details.has(key))el.open=details.get(key);});
 }
 // Wyjście bez kliknięcia sesji, np. przez Dalej, zachowuje wcześniejsze miejsce, jeśli nadal je widać.
 function visibleAnchor(anchor){
  const box=findAnchor(anchor,sessionLinks())?.el.getBoundingClientRect();
  return box?.height&&box.top>=0&&box.bottom<=visibleHeight()?{...anchor,top:box.top}:null;
 }
 function leaveView(entry){
  if(shown!==entry)return null;
  rememberDetails(entry);
  return {page,settings:viewSettings[page]?.[0](),scroll:window.scrollY,anchor:openedLink??visibleAnchor(entry.view?.anchor)};
 }
 function enterView(){
  const {entry,arrival}=navigation.sync(leaveView);
  if(!arrival){rememberDetails(entry);return entry;}
  openedLink=null;returning=null;fitState=null;fitChoice=null;fitPart="";
  if(arrival==="return"&&entry.view&&entry.view.page!=="workout"){
   viewSettings[entry.view.page]?.[1](entry.view.settings);
   returning={...entry.view,position:null};
  }else if(arrival!=="start")window.scrollTo({top:0,behavior:"instant"});
  return entry;
 }
 // Ponawiane po doczytaniu danych, dopóki użytkownik sam nie zacznie działać.
 function settleView(){
  if(!returning)return;
  const target=findAnchor(returning.anchor,sessionLinks())?.el;
  let top=returning.scroll;
  if(target){
   for(let el=target.closest("details");el;el=el.parentElement.closest("details"))el.open=true;
   target.focus({preventScroll:true});
   const box=target.getBoundingClientRect();
   top=anchorScroll({scroll:window.scrollY,top:box.top,height:box.height,savedTop:returning.anchor.top,viewport:visibleHeight()});
  }
  window.scrollTo({top,behavior:"instant"});
  returning.position=window.scrollY;
 }
 function returnLink(){
  const source=navigation.origin();
  return `<a class="return-link" data-return href="${esc(source?source.hash||"#overview":"#training")}">← ${esc(returnLabel(source??undefined))}</a>`;
 }
 // Dolne menu telefonu zasłania część okna.
 const visibleHeight=()=>{const menu=$("nav").closest("aside");return window.innerHeight-(getComputedStyle(menu).position==="fixed"?menu.offsetHeight:0);};
 const plainClick=ev=>ev.button===0&&!ev.ctrlKey&&!ev.metaKey&&!ev.shiftKey&&!ev.altKey;
 function followLink(ev){
  const el=ev.target.closest("a");
  if(!el||!plainClick(ev))return;
  if(el.matches(".plan-row")){
   openedUnit=el.getAttribute("href");
   if(openedUnit===location.hash)showPlanDetails();
  }
  if(el.matches(".plan-back")){
   ev.preventDefault();
   openedUnit=location.hash;
   if(navigation.backTo(hash=>hash==="#planner"))return;
   // Wejście spoza listy: pokazujemy tydzień tej jednostki, a Wstecz nadal prowadzi do ekranu źródłowego.
   planOffset=planPeriod(day(),planRolling,planOffset,route().target?.date).offset;
   history.replaceState(history.state,"","#planner");
   window.scrollTo({top:0,behavior:"instant"});
   render();
   focusUnit();
   return;
  }
  if(el.matches("[data-return]")){
   ev.preventDefault();
   if(!navigation.back("#training"))render();
   return;
  }
  const links=sessionLinks(),link=links.find(item=>item.el===el);
  if(!link)return;
  const index=links.filter(item=>item.href===link.href&&item.region===link.region).indexOf(link);
  openedLink={href:link.href,region:link.region,index,top:el.getBoundingClientRect().top};
 }
 function focusSection(section,behavior="auto"){
  section?.focus({preventScroll:true});
  section?.scrollIntoView({block:"start",behavior});
 }
 // Po powrocie do listy fokus wraca na otwarty wcześniej wiersz, a strona nie skacze, jeśli go widać.
 function focusUnit(){
  const row=openedUnit&&[...document.querySelectorAll(".plan-row")].find(el=>el.getAttribute("href")===openedUnit);
  if(!row)return;
  row.focus({preventScroll:true});
  const {top,bottom}=row.getBoundingClientRect();
  if(top<0||bottom>visibleHeight())row.scrollIntoView({block:"center",behavior:"instant"});
 }
 // Obok listy wystarczy fokus. Strona przewija się tylko wtedy, gdy początku szczegółów nie widać.
 function showPlanDetails(){
  const details=$("plan-details"),{top}=details.getBoundingClientRect();
  if(top>=0&&top<visibleHeight()/2)details.focus({preventScroll:true});
  else focusSection(details);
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
 // Okno raportu stoi poza widokiem, więc odświeżenie danych nie przerywa wpisywania.
 const reportOf=target=>rows.find(r=>reportTarget(r)===target);
 function openReport(target){
  const row=reportOf(target),draft=row&&reportsEnabled()?reportDrafts.open(target,row.report):null;
  if(!draft)return;
  if(reportBusy)return toast("Poprzedni raport jest jeszcze zapisywany. Poczekaj na wynik.");
  // Dane mogły się odświeżyć od czasu, gdy szkic powstał.
  const moved=row.report.version>=draft.base.version&&rebase(draft,row.report);
  reportOpen={target,draft,editable:correctionsEnabled(),confirming:false};
  const time=startTime(row),parts=row.a?.segments?.length,recorded=row.a?.activity_name,name=row.kind==="unknown"&&recorded?recorded:row.name;
  $("reportTitle").textContent=reportOpen.editable&&editAction(row,false)?"Raport zawodnika":reportAction(row,false)||"Raport zawodnika";
  $("reportContext").innerHTML=`<p class="report-context"><strong>${esc(name)}</strong><span>${esc([weekday(row.date)+", "+renderDate(row.date),time].filter(Boolean).join(" · "))}</span>${
   recorded&&recorded!==name?`<span class="small">${esc(recorded)}</span>`:""}${
   parts>1?`<span class="small">Jeden raport dla całego ${row.group==="match"?"meczu":"treningu"}, wszystkie części razem (${parts}).</span>`:""}</p>`;
  paintReport(moved&&reportDrafts.started(target)?"Raport zmienił się od czasu, gdy powstał ten szkic. Sprawdź aktualne wartości.":"");
  reportDialog.showModal();
  $("reportForm").querySelector("input,textarea")?.focus({preventScroll:true});
  reportDialog.scrollTop=0;
 }
 function paintReport(message=""){
  const {draft,editable,confirming}=reportOpen,known=reportFields.some(field=>draft.base.values[field]!==null);
  const body=confirming?confirmView(submission(draft,editable)):reportForm(draft,editable);
  const label=reportBusy?"Zapisywanie…":confirming?"Zatwierdź zmiany":editable&&known?"Zapisz zmiany":"Zapisz raport";
  $("reportForm").innerHTML=`<fieldset${reportBusy?" disabled":""}>${body}</fieldset>
   <div class="report-save"><p class="message" id="reportMessage" role="alert">${esc(message)}</p><button class="primary" type="submit"${reportBusy?" disabled":""}>${label}</button>${
   confirming?`<button type="button" id="reportBack"${reportBusy?" disabled":""}>Wróć do edycji</button>`:""}</div>`;
 }
 const focusSave=()=>reportDialog.querySelector(".report-save button").focus({preventScroll:true});
 function closeReport(){
  reportOpen=null;reportBusy=false;
  if(reportDialog.open)reportDialog.close();
  for(const id of ["reportTitle","reportContext","reportForm"])$(id).replaceChildren();
 }
 function reportInput(field,value){
  const {draft}=reportOpen,el=$("report-"+field),status=fieldState(field,value,draft.base.values[field]);
  draft.fields[field]=value;
  $(`report-${field}-state`).textContent=status.text;
  el.setAttribute("aria-invalid",String(Boolean(status.error)));
  for(const b of $("reportForm").querySelectorAll(`[data-report-pick="${field}"]`))b.setAttribute("aria-pressed",String(!status.error&&value.trim()!==""&&Number(value.replace(",","."))===Number(b.dataset.value)));
  $("reportMessage").textContent="";
 }
 const sendReport=(target,draft,changes)=>send(reportDrafts.request(draft,saveBody(target,draft,changes)));
 async function send(body){
  const account=dashboard.account;
  // Odświeżenie danych lub logowania przerywa zapytanie. Każdy zapis da się bezpiecznie powtórzyć.
  for(let attempt=0;;attempt++){
   const signal=dashboard.signal;
   try{return await dashboard.api("fitness-dashboard/api",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});}
   catch(error){if(attempt||error.status||!signal.aborted||!account||dashboard.account!==account)throw error;}
  }
 }
 async function saveReport(){
  if(!reportOpen||reportBusy)return;
  const {target,draft,editable}=reportOpen,account=dashboard.account,changes=submission(draft,editable),{values,errors}=changes;
  const wrong=reportFields.find(field=>errors[field]);
  if(wrong){reportInput(wrong,draft.fields[wrong]);$("reportMessage").textContent="Popraw zaznaczone pole.";return $("report-"+wrong).focus();}
  if(!Object.keys(values).length)return void($("reportMessage").textContent=reportFields.some(field=>draft.base.values[field]!==null)?"Nie ma nowych zmian do zapisania.":"Wypełnij co najmniej jedno pole.");
  if(isCorrection(changes)&&!reportOpen.confirming){reportOpen.confirming=true;paintReport();reportDialog.scrollTop=0;return focusSave();}
  reportBusy=true;paintReport();
  const still=()=>dashboard.account===account&&account;
  try{
   const answer=await sendReport(target,draft,changes);
   if(!still())return;
   if(!answer.report?.values)throw new Error();
   keepReport(target,answer);
   reportDrafts.remove(target);
   finishReport(target);
   if(answer.target!==target)await dashboard.load();
  }catch(error){
   if(!still())return void(state.expired&&toast("Sesja wygasła przed potwierdzeniem zapisu raportu. Zaloguj się na to samo konto i dokończ raport."));
   const failure=saveFailure(error),here=reportOpen?.target===target&&reportDialog.open;
   reportBusy=false;
   if(failure.signedOut)return toast(failure.text);
   if(failure.renew)draft.request=null;
   if(failure.report){
    keepReport(target,error.body);
    rebase(draft,failure.report);
    if(here)reportOpen.confirming=false;
    // Aktualny raport ma już wszystkie wpisane wartości.
    if(!reportDrafts.started(target)){reportDrafts.remove(target);return finishReport(target);}
   }
   if(!here&&reportOpen?.target===target)closeReport();
   render();
   if(here){paintReport(failure.text);if(failure.report)reportDialog.scrollTop=0;focusSave();}
   else toast(failure.text+" Wpisane wartości czekają w formularzu.");
  }
 }
 function keepReport(target,answer){for(const key of [target,answer.target])if(key)sentReports.set(key,{report:answer.report,fetched:state.fetchedAt});}
 function finishReport(target){
  if(reportOpen?.target===target)closeReport();
  reportBusy=false;
  render();
  const row=reportOf(target);
  toast(`Zapisano raport${row?`: ${row.name}, ${date(row.date)}`:""}.`);
  if(activeSession&&reportTarget(activeSession)===target)focusSection($("report-section"));
 }
 // Okno dodawania treningu. Wpisane wartości zostają do potwierdzenia zapisu.
 function openManual(){
  const draft=manualEnabled()?manualDraft.open(day()):null;
  if(!draft)return;
  manualOpen={draft,busy:false,errors:{}};
  paintManual();
  manualDialog.showModal();
  $("manualForm").querySelector(draft.saved?"button":"select")?.focus({preventScroll:true});
  manualDialog.scrollTop=0;
 }
 function paintManual(message=""){
  const {draft,busy,errors}=manualOpen,off=busy?" disabled":"";
  $("closeManual").disabled=busy;
  $("manualForm").innerHTML=draft.saved?`<p>Zapisany trening: <strong>${esc(describe(draft.saved))}</strong></p>
   <div class="report-save"><p class="message" id="manualMessage" role="alert">${esc(message)}</p><button class="primary" type="button" data-manual="show">Pokaż zapisany trening</button><button type="button" data-manual="separate">Zapisz moje wpisy jako osobny trening</button></div>`
   :`<fieldset${off}>${manualForm(draft,{today:day(),note:sameDayNote(rows,draft.fields.date),errors})}</fieldset>
   <div class="report-save"><p class="message" id="manualMessage" role="alert">${esc(message)}</p><button class="primary" type="submit"${off}>${busy?"Zapisywanie…":"Zapisz trening"}</button>${
   reportsEnabled()?`<button type="submit" data-with-report${off}>Zapisz i dodaj raport</button>`:""}</div>`;
 }
 function closeManual(){
  manualOpen=null;
  if(manualDialog.open)manualDialog.close();
  $("manualForm").replaceChildren();
 }
 function manualInput(field,value){
  const {draft,errors}=manualOpen;
  draft.fields[field]=value;
  // Rodzaj zmienia zestaw pól, a data listę treningów z tego dnia.
  if(field==="kind"||field==="status"){delete errors[field];paintManual();return manualDialog.querySelector(field==="kind"?"#manual-kind":`[data-manual-status="${value}"]`).focus({preventScroll:true});}
  if(field==="date")$("manual-same-day").textContent=sameDayNote(rows,value);
  if(errors[field]){delete errors[field];$("manual-"+field).removeAttribute("aria-invalid");$(`manual-${field}-state`).textContent="";}
  $("manualMessage").textContent="";
 }
 async function saveManual(withReport){
  if(!manualOpen||manualOpen.busy)return;
  const open=manualOpen,{draft}=open,account=dashboard.account,{session,errors}=readManual(draft.fields,day()),wrong=Object.keys(errors)[0];
  open.errors=errors;
  if(wrong){paintManual("Popraw zaznaczone pole.");return $("manual-"+wrong)?.focus();}
  open.busy=true;draft.sent=true;paintManual();
  try{
   const answer=await send(createBody(draft.id,session));
   if(dashboard.account!==account||!account)return;
   if(answer.target!=="s:"+draft.id)throw new Error();
   manualDraft.clear();closeManual();
   await showSaved(answer,"Zapisano trening",withReport);
  }catch(error){
   if(dashboard.account!==account||!account)return void(state.expired&&toast("Sesja wygasła przed potwierdzeniem zapisu treningu. Zaloguj się na to samo konto i dokończ dodawanie."));
   const failure=manualFailure(error);
   if(failure.signedOut)return toast(failure.text);
   if(failure.renew)manualDraft.renew(draft);
   if(failure.saved)draft.saved=failure.saved;
   open.busy=false;
   if(manualOpen!==open)return;
   render();paintManual(failure.text);
   manualDialog.querySelector(".report-save button").focus({preventScroll:true});
  }
 }
 // Zapis jest już potwierdzony. Brak świeżych danych nie może wyglądać jak nieudany zapis.
 async function showSaved({target,...session},done,withReport=false,note=""){
  toast(`${done}: ${describe(session)}.`);
  const account=dashboard.account;
  await dashboard.load();
  if(!account||dashboard.account!==account||!data)return;
  const row=reportOf(target);
  if(!row&&state.stale)return toast(`${done}, ale nie udało się odświeżyć danych. Trening pojawi się po kolejnym pobraniu.`);
  const hash="#session/"+encodeURIComponent(row?.key??target);
  // Trening z dawną datą może być poza danymi podstawowymi.
  if(!row)wantedSession=hash;
  location.hash=hash;
  if(!row||!withReport)return;
  // Istniejąca notatka zostaje. Nowa czeka w formularzu na zatwierdzenie razem z oceną wysiłku.
  const draft=note&&reportsEnabled()&&row.report.values.notes===null?reportDrafts.open(target,row.report):null;
  if(draft&&!draft.fields.notes.trim())draft.fields.notes=note;
  if(!note||draft)openReport(target);
  else toast(`${done}. Ten trening ma już notatkę, więc nowa została w szkicu.`);
 }
 $("closeManual").addEventListener("click",()=>manualDialog.close());
 manualDialog.addEventListener("cancel",ev=>{if(manualOpen?.busy)ev.preventDefault();});
 manualDialog.addEventListener("close",()=>{
  if(!manualOpen)return;
  if(!manualDraft.started())manualDraft.clear();
  closeManual();
  if(!data)return;
  if(manualDialog.contains(document.activeElement))document.activeElement.blur();
  render();refocus(actionButton({action:"manual"}));
 });
 $("manualForm").addEventListener("submit",ev=>{ev.preventDefault();void saveManual(ev.submitter?.hasAttribute("data-with-report"));});
 for(const type of ["input","change"])$("manualForm").addEventListener(type,ev=>{
  const field=ev.target.dataset.manualField;
  if(field&&manualOpen&&(type==="change")===(ev.target.tagName==="SELECT"))manualInput(field,ev.target.value);
 });
 $("manualForm").addEventListener("click",ev=>{
  const {manualStatus,manual}=ev.target.dataset;
  if(!manualOpen)return;
  if(manualStatus)return manualInput("status",manualStatus);
  if(manual==="separate"){manualDraft.renew(manualOpen.draft);return paintManual();}
  if(manual==="show"){const {saved}=manualOpen.draft;manualDraft.clear();closeManual();return void showSaved(saved,"Zapisany trening");}
 });
 // Łączenie z Garminem: wybór, podsumowanie obu zapisów i dopiero potem zapis.
 function openLink(key){
  const row=rows.find(r=>r.key===key);
  if(!linkEnabled()||!canLink(row))return;
  if(activitiesLimited(row.date))dashboard.history.want(row.date);
  linkOpen={row,candidates:[],choice:null,busy:false};
  listLinks();
  linkDialog.showModal();
  (linkDialog.querySelector("[data-link-choice]")??$("closeLink")).focus({preventScroll:true});
 }
 const activitiesLimited=date=>responseCoverage(data.base??data,meta,"activities").limited&&!(data.history?.from<=date);
 function listLinks(message=""){
  linkOpen.choice=null;
  linkOpen.candidates=linkCandidates(rows,linkOpen.row);
  $("closeLink").disabled=false;
  $("linkContent").innerHTML=`<p class="message" role="alert">${esc(message)}</p>`+candidateList(linkOpen.row,linkOpen.candidates,{limited:activitiesLimited(linkOpen.row.date)});
 }
 function paintLink(message=""){
  const {row,choice,busy}=linkOpen,off=busy?" disabled":"";
  $("closeLink").disabled=busy;
  $("linkContent").innerHTML=`${linkSummary(row,choice)}<div class="report-save"><p class="message" role="alert">${esc(message)}</p>
   <button class="primary" type="button" data-link="confirm"${off}>${busy?"Łączenie…":"Połącz w jeden trening"}</button><button type="button" data-link="back"${off}>Wybierz inną aktywność</button></div>`;
  if(!busy)linkDialog.querySelector("[data-link=confirm]").focus({preventScroll:true});
 }
 function closeLink(){
  linkOpen=null;
  if(linkDialog.open)linkDialog.close();
  $("linkContent").replaceChildren();
 }
 async function saveLink(){
  if(!linkOpen?.choice||linkOpen.busy)return;
  const open=linkOpen,{row,choice}=open,account=dashboard.account,here=()=>linkOpen===open&&account&&dashboard.account===account;
  open.busy=true;paintLink();
  try{
   await send(linkBody(row,choice));
   if(!here())return;
   closeLink();
   toast("Połączono. To teraz jeden trening.");
   await dashboard.load();
   if(state.stale)return toast("Połączono, ale nie udało się odświeżyć danych. Widok zmieni się po kolejnym pobraniu.");
   if(activeSession&&isSession(activeSession,row.key)){window.scrollTo({top:0,behavior:"instant"});$("view").querySelector("h1").focus({preventScroll:true});}
  }catch(error){
   const failure=linkFailure(error);
   if(!here())return void((failure.signedOut||state.expired)&&toast(failure.text));
   if(failure.refresh)await dashboard.load();
   if(!here())return;
   open.busy=false;
   if(!failure.refresh)return paintLink(failure.text);
   // Trening mógł się zmienić w innej karcie. Wybór zaczyna się od aktualnych danych.
   open.row=rows.find(r=>isSession(r,row.key));
   if(!canLink(open.row)){closeLink();return toast(failure.text);}
   listLinks(failure.text);
   $("linkTitle").focus({preventScroll:true});
  }
 }
 $("closeLink").addEventListener("click",()=>linkDialog.close());
 linkDialog.addEventListener("cancel",ev=>{if(linkOpen?.busy)ev.preventDefault();});
 linkDialog.addEventListener("close",()=>{
  if(!linkOpen)return;
  const target=linkOpen.row.key;
  closeLink();
  if(data)refocus(actionButton({action:"link",target}));
 });
 $("linkContent").addEventListener("click",ev=>{
  const choice=ev.target.closest("[data-link-choice]")?.dataset.linkChoice,{link}=ev.target.dataset;
  if(!linkOpen||linkOpen.busy)return;
  if(choice){linkOpen.choice=linkOpen.candidates[Number(choice)];paintLink();linkDialog.scrollTop=0;return;}
  if(link==="back"){listLinks();linkDialog.querySelector("[data-link-choice]")?.focus({preventScroll:true});}
  if(link==="confirm")void saveLink();
 });
 // Zapis z trybu siłowego: najpierw trening (gdy trzeba), potem komplet serii.
 // Szkic zapamiętuje każdą próbę przed wysłaniem. Bez odpowiedzi serwera można ją tylko powtórzyć.
 function openSave(){
  const {progress,items,plan}=workout,{save}=progress.state,bound=boundSave(save);
  if(!savingEnabled()||save?.done)return;
  const overview=saveOverview(progress.state,items),targets=saveTargets(rows,plan);
  if(overview.problems.length&&save?.pending!=="sets")return toast(overview.problems[0]);
  if(!overview.sets.length&&save?.pending!=="sets")return toast("Nie ma wykonanych serii do zapisania. Trening bez serii dodasz w Dzienniku.");
  saveOpen={workout,overview,targets,save,busy:false,show:save?.conflict?save.target:"",
   fields:{choice:bound?bound.target??"new":firstChoice(targets),date:save?.session?.date??day(),status:save?.session?.status??""}};
  workout.ui.summary=true;
  paintSave();
  saveDialog.showModal();
  $("saveTitle").focus({preventScroll:true});
  saveDialog.scrollTop=0;
 }
 function paintSave(message=""){
  const {workout:{plan,progress},overview,targets,save,busy,fields,show}=saveOpen,off=busy?" disabled":"",top=saveDialog.scrollTop,locked=save?.pending==="sets";
  const watch=rows.filter(r=>r.a&&!r.s&&r.group==="strength"&&r.date===fields.date);
  $("closeSave").disabled=busy;
  $("saveForm").innerHTML=`${inDemo()?'<p class="notice">Symulacja zapisu · tylko w demo</p>':""}<fieldset${off}>${saveForm(plan,overview,targets,fields,{save,today:day(),watch,note:progress.state.note.trim(),reports:reportsEnabled()})}</fieldset>
   <div class="report-save"><p class="message" role="alert">${esc(message)}</p>${save?.conflict?"":`<button class="primary" type="submit"${busy||!locked&&overview.problems.length?" disabled":""}>${busy?"Zapisywanie…":locked?"Dokończ zapis":"Zapisz trening"}</button>`}${
   show?`<button type="button" data-save-show="${esc(show)}">Pokaż ten trening</button>`:""}${save?.conflict?'<button type="button" data-save-release>Wybierz inny trening</button>':""}</div>`;
  saveDialog.scrollTop=top;
 }
 function closeSave(){
  saveOpen=null;
  if(saveDialog.open)saveDialog.close();
  $("saveForm").replaceChildren();
 }
 async function saveStrength(){
  if(!saveOpen||saveOpen.busy||saveOpen.save?.conflict)return;
  const open=saveOpen,{workout:{plan,progress},overview,fields,targets}=open,locked=open.save?.pending==="sets",problem=locked?null:saveProblem(fields,day());
  if(!locked&&overview.problems.length)return;
  if(problem){
   paintSave(problem.text);
   return $("saveForm").querySelector({choice:"[name=save-target]:not([disabled])",date:"#save-date",status:"[data-save-status]"}[problem.field])?.focus();
  }
  if(inDemo()){
   const id=crypto.randomUUID();
   const existing=targets.find(row=>"s:"+row.s.id===fields.choice);
   if(fields.choice!=="new"&&(!existing||existing.sets.length))return;
   const session=existing?{date:existing.date,status:existing.status,kind:existing.kind}:newSession(fields,plan);
   const target=existing?fields.choice:"s:"+id;
   if(!existing){
    data.sessions.unshift({id,session_date:session.date,session_type:"strength",status:session.status,source:"manual",recorded_at:new Date().toISOString()});
    meta.metadata.unshift({id,kind:session.kind});
   }
   data.sets.push(...overview.sets.map(set=>({...set,session_id:target.slice(2)})));
   progress.update("saving",doneStep(setsStep(id,{target,session},overview.sets)));
   closeSave();render();paintStrength("strength-saved");
   return;
  }
  const account=dashboard.account,here=()=>Boolean(account)&&dashboard.account===account;
  const id=open.save?.id??crypto.randomUUID();
  let step="create",before=open.save,save=before;
  const keep=next=>{save=next;progress.update("saving",next);};
  open.busy=true;open.show="";paintSave();
  try{
   if(!locked&&fields.choice==="new"){
    const session=newSession(fields,plan);
    keep(createStep(id,session));
    const answer=await send(createBody(id,session));
    if(!here())return;
    if(answer.target!=="s:"+id)throw new Error();
    keep(createdStep(id,session));before=save;
   }
   step="sets";
   if(!locked){
    const row=targets.find(row=>"s:"+row.s.id===fields.choice);
    keep(setsStep(id,save?.target?save:{target:fields.choice,session:{date:row.date,kind:row.kind,status:row.status}},overview.sets));
   }
   const {target,sets}=save,answer=await send(setsBody(target,sets));
   if(!here())return;
   if(answer.target!==target||answer.sets!==sets.length)throw new Error();
   keep(doneStep(save));
  }catch(error){
   const failure=strengthFailure(error,step),{target}=save;
   if(!here())return void((failure.signedOut||state.expired)&&toast(failure.text));
   keep(settleSave(save,failure,before));
   if(saveOpen!==open)return toast(failure.text);
   // Odrzucony cel znika z listy, a potwierdzony lub niepewny zostaje jedynym możliwym.
   const bound=boundSave(save);
   if(bound){fields.choice=bound.target??"new";if(bound.target)Object.assign(fields,{date:bound.session.date,status:bound.session.status});}
   else if(failure.refused||failure.gone){open.targets=targets.filter(row=>"s:"+row.s.id!==target);fields.choice="";}
   // Wysłane serie mogły pochodzić z wcześniejszej wersji planu, a bieżący szkic nie musi mieć żadnych.
   if(save?.pending!=="sets"&&!overview.sets.length){closeSave();if(workout===open.workout)paintStrength("strength-title");return toast(failure.text);}
   if(failure.show)open.show=target;
   open.save=save;open.busy=false;
   paintSave(failure.text);
   return (saveDialog.querySelector(".report-save button")??$("saveTitle")).focus({preventScroll:true});
  }
  const {target}=save,note=progress.state.note.trim();
  if(saveOpen===open)closeSave();
  if(workout===open.workout)paintStrength("strength-saved");
  await dashboard.load();
  if(!here()||!data)return;
  if(state.stale||!reportOf(target)?.sets.length)return toast("Serwer potwierdził zapis. Odśwież Dziennik, aby pobrać wyniki.");
  if(workout===open.workout)paintStrength("strength-saved");
  if(note&&reportsEnabled()){
   const row=reportOf(target);
   if(row?.report?.values.notes===null){
    const draft=reportDrafts.open(target,row.report);
    if(!draft.fields.notes.trim())draft.fields.notes=note;
    openReport(target);
   }
  }
 }
 $("closeSave").addEventListener("click",()=>saveDialog.close());
 saveDialog.addEventListener("cancel",ev=>{if(saveOpen?.busy)ev.preventDefault();});
 saveDialog.addEventListener("close",()=>{
  if(!saveOpen)return;
  const {workout:opened}=saveOpen;
  closeSave();
  if(workout===opened)paintStrength();
  refocus(actionButton({action:"strength-store"}));
 });
 $("saveForm").addEventListener("submit",ev=>{ev.preventDefault();void saveStrength();});
 $("saveForm").addEventListener("change",ev=>{
  if(!saveOpen||saveOpen.busy)return;
  if(ev.target.name==="save-target"){
   saveOpen.fields.choice=ev.target.value;paintSave();
   return [...$("saveForm").querySelectorAll("[name=save-target]")].find(x=>x.checked)?.focus({preventScroll:true});
  }
  if(ev.target.id==="save-date"){saveOpen.fields.date=ev.target.value;paintSave();$("save-date").focus({preventScroll:true});}
 });
 $("saveForm").addEventListener("click",ev=>{
  const {saveStatus,saveShow,saveRelease}=ev.target.dataset;
  if(!saveOpen||saveOpen.busy)return;
  if(saveRelease!==undefined){
   if(!window.confirm("Zapisać to wykonanie do innego treningu? Jeżeli serie we wskazanym treningu pochodzą z tego szkicu, policzą się dwa razy."))return;
   const {workout:{progress},overview,save,targets}=saveOpen;
   if(!overview.sets.length){
    progress.update("saving",releasedSave(save));
    closeSave();paintStrength("strength-title");
    return toast("Nie ma wykonanych serii do zapisania.");
   }
   // Treść zmienia się w otwartym oknie: zdarzenie „close” przychodzi z opóźnieniem i zamknęłoby okno otwarte od nowa.
   Object.assign(saveOpen,otherChoice(save,targets),{show:""});
   saveOpen.fields={choice:firstChoice(saveOpen.targets),date:day(),status:""};
   paintSave();
   saveDialog.scrollTop=0;
   return ($("saveForm").querySelector("[name=save-target]")??$("saveTitle")).focus();
  }
  if(saveStatus){saveOpen.fields.status=saveStatus;paintSave();$("saveForm").querySelector(`[data-save-status="${saveStatus}"]`).focus({preventScroll:true});}
  if(saveShow){closeSave();location.hash="#session/"+encodeURIComponent(saveShow);void dashboard.load();}
 });
 $("closeReport").addEventListener("click",()=>reportDialog.close());
 reportDialog.addEventListener("close",()=>{
  if(!reportOpen)return;
  const {target}=reportOpen;
  if(!reportDrafts.started(target))reportDrafts.remove(target);
  if(reportBusy)return;
  closeReport();
  if(!data)return;
  // Przycisk mógł zostać narysowany od nowa, a fokus bywa jeszcze w zamkniętym oknie.
  if(reportDialog.contains(document.activeElement))document.activeElement.blur();
  render();refocus(actionButton({action:"report",target}));
 });
 $("reportForm").addEventListener("submit",ev=>{ev.preventDefault();void saveReport();});
 $("reportForm").addEventListener("input",ev=>{const field=ev.target.dataset.reportField;if(field&&reportOpen)reportInput(field,ev.target.value);});
 $("reportForm").addEventListener("click",ev=>{
  if(ev.target.id==="reportBack"&&reportOpen){reportOpen.confirming=false;paintReport();return $("reportForm").querySelector("input,textarea").focus();}
  const pick=ev.target.closest("[data-report-pick]");
  if(!pick||!reportOpen)return;
  const field=pick.dataset.reportPick,value=pick.getAttribute("aria-pressed")==="true"?"":pick.dataset.value;
  $("report-"+field).value=value;reportInput(field,value);
 });
 document.querySelector(".skip").addEventListener("click",ev=>{ev.preventDefault();$("view").focus();});
 $("view").addEventListener("click",async ev=>{
  const area=ev.target.closest(".chart-area");
  if(area){
   const id=area.closest("[data-chart]").dataset.chart,shown=charts.get(id),box=area.getBoundingClientRect();
   return shown&&pickOnChart(id,shown.nearest((ev.clientX-box.left)/box.width,(ev.clientY-box.top)/box.height));
  }
  if(ev.target.closest(".chart-reading a")){
   // Po powrocie zostaje ten sam pomiar, także gdy w międzyczasie doszedł nowszy.
   const shown=charts.get(ev.target.closest("[data-chart]").dataset.chart);
   if(shown)chartPicks={...chartPicks,[shown.pickId]:shown.step(chartPicks[shown.pickId],0)};
   return;
  }
  const b=ev.target.closest("button[data-action]");if(!b)return;const {action,target,value,name}=b.dataset;
  if(action==="show-laps"){
   const target=$("fit-section")?.querySelector(".lapbuttons button")??$("fit-section");
   if(target){target.tabIndex=target.tagName==="BUTTON"?0:-1;target.focus({preventScroll:true});target.scrollIntoView({block:"center",behavior:"instant"});}
   return;
  }
  if(action==="login")return openAccount();
  if(action==="demo")return dashboard.demo();
  if(action==="retry")return dashboard.load();
  if(action==="logout")return dashboard.logout();
  if(!data)return;
  if(action==="report")return openReport(target);
  if(action==="manual")return openManual();
  if(action==="link")return openLink(target);
  if(action.startsWith("workout-"))return workoutAction(action.slice(8),value);
  if(action.startsWith("strength-"))return strengthAction(action.slice(9),value,ev);
  if(action==="plan-week"||action==="plan-current"||action==="plan-mode"){
   if(action==="plan-week"){
    const current=planPeriod(day(),planRolling,planOffset,route().target?.date);
    planOffset=Math.max(-24,Math.min(24,current.offset+Number(value)));
   }else{
    planOffset=0;
    if(action==="plan-mode")planRolling=value==="rolling";
   }
   history.replaceState(history.state,"","#planner");
   render();
  }
  if(action==="range"){
   if(target==="speed")speedDays=Number(value);
   listCounts={...listCounts,[target]:portion};
  }
  if(action==="run-pages")return loadOlderRuns();
  if(action==="run-view"||action==="range"&&target==="running")runRequest=null;
  if(action==="range"){if(target==="running")runDays=Number(value);if(target==="strength")strengthDays=Number(value);if(target==="recovery")recDays=Number(value);if(target==="weeks")weekCount=Number(value);if(target==="weekMetric")weekMetric=value;render();}
  if(action==="run-fit-retry"){delete $("view").querySelector("[data-run-fit]").dataset.painted;return void loadRunFit();}
  if(action==="run-rep"){
   const run=activeSession??runsOf(rowsSince(runDays),runView)[0];if(!run)return;
   runRep={key:run.key,index:Number(value)};render();
   $("view").querySelector(`[data-action="run-rep"][data-value="${value}"]`)?.focus({preventScroll:true});return;
  }
  if(action==="run-shape"){
   const runs=runsOf(rowsSince(runDays),runView);
   const {groups}=runShapes(runs);runShape=runs[groups?.[Number(value)]?.members[0]]?.key??null;render();
   $("view").querySelector('[data-action="run-shape"][aria-pressed="true"]')?.focus({preventScroll:true});return;
  }
  if(action==="run-view"){runView=value;runShape=null;listCounts={...listCounts,runTable:portion};render();$("view").querySelector(`[data-action="run-view"][data-value="${value}"]`)?.focus({preventScroll:true});return;}
  if(action==="chart-step")return stepChart(target,Number(value));
  if(action==="list-more")return moreRows(target);
  if(action==="matches-clear"||action==="matches-wider"){
   changeMatches(action==="matches-clear"?{...matchDefaults}:{period:wholeHistory,from:"",to:""});
   return $("match-status").focus({preventScroll:true});
  }
  if(action==="match-pair")return toggleMatchPair();
  if(action==="match-more"){const seen=matchCount;matchCount+=matchPortion;render();return $("view").querySelectorAll(".match")[seen]?.querySelector("a").focus({preventScroll:true});}
  if(action==="history-retry"){dashboard.history.retry();return render();}
  if(action==="history-search"){wantedSession=location.hash;return render();}
  if(action.startsWith("journal-"))return journalAction(action.slice(8),b.dataset);
  if(action==="exercise")return chooseExercise(name,b.dataset.source);
  if(action==="exercise-compare"){const own=$("exercise-title").textContent;compared=compared?.exercise===own?null:{exercise:own};paintExercises();return refocus(actionButton({action}));}
  if(action==="exercise-browse")return browseExercises();
  if(action==="exercise-clear"){pickExercises();return $("exerciseSearch").focus({preventScroll:true});}
  if(action==="exercise-cancel")return pickExercises({open:false});
  if(action==="favorites-more"){favoritesOpen=!favoritesOpen;paintExercises();return refocus(actionButton({action}));}
  if(action==="favorite"){const inList=Boolean(b.closest("#exerciseChoices"));pressed=b;b.disabled=true;await savePref({action:"favorite",name,value:!(meta.favorites||[]).includes(name)});b.disabled=false;if(page==="strength")refocus(inList&&[...$("view").querySelectorAll("#exerciseChoices .star")].find(x=>x.dataset.name===name),actionButton({action,name}));pressed=null;}
  if(action==="classification"&&activeSession){b.disabled=true;await savePref({action:"classify",key:activeSession.key,value:$("classification").value});b.disabled=false;refocus(actionButton({action}));}
  if(action==="fit-part"){chooseFitPart(value);return refocus(actionButton({action,value}));}
  if(action==="fit-retry"&&activeSession){$("fitContent").innerHTML=empty("Pobieranie szczegółowego zapisu…");return loadFit(activeSession);}
  if(action==="lap-whole")return wholeLap();
  if(["lap-pick","lap-all","lap-second","lap-none"].includes(action))return changeLapGroup(action,value);
  if(action==="lap"&&chooseLap(Number(value)))return target==="table"?revealLap():refocus(actionButton({action,value,target:undefined}));
  if(action==="lap-step"&&fitState){const next=neighbourLap(fitState.fit.laps,fitState.lap,Number(value));if(next!==null&&chooseLap(next))refocus(actionButton({action,value}));}
 });
 $("view").addEventListener("change",ev=>{const id=ev.target.id,v=ev.target.value;if(ev.target.dataset.journal&&id!=="journalSearch")changeJournal({[ev.target.dataset.journal]:v});if(id==="fitFrom"||id==="fitTo")selectFragment(ev.target);});
 $("view").addEventListener("change",ev=>{if(ev.target.id==="lapMetric"){lapMetric=ev.target.value;$("lap-group").innerHTML=paintLapGroup();refocus($("lapMetric"));}});
 $("view").addEventListener("toggle",ev=>{
  const key=ev.target.dataset.detail;
  if(key&&workout?.items)workout.ui.open[ev.target.open?"add":"delete"](key);
 },true);
 $("view").addEventListener("input",ev=>{
  if(ev.target.dataset.strengthField||ev.target.id==="strength-note")return strengthInput(ev.target);
  if(ev.target.id==="fitFrom"||ev.target.id==="fitTo")return selectFragment(ev.target);
  if(ev.target.id==="journalSearch")return changeJournal({search:ev.target.value});
  if(ev.target.id==="exerciseSearch"){search=ev.target.value;paintExercises();}});
 $("view").addEventListener("submit",ev=>{if(ev.target.id==="fitRange"){ev.preventDefault();applyFragment();}});
 $("view").addEventListener("keydown",ev=>{
  if(ev.target.matches(".chart-area")){
   const step={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,Home:"first",End:"last"}[ev.key];
   if(step&&!ev.ctrlKey&&!ev.metaKey&&!ev.altKey){ev.preventDefault();stepChart(ev.target.closest("[data-chart]").dataset.chart,step);}
   return;
  }
  if(!$("exercise-panel")||ev.isComposing)return;
  const field=ev.target.id==="exerciseSearch";
  if(ev.key==="Escape"&&(search||exercisesOpen)&&(field||ev.target.closest("#exercise-options,#exercise-toggle"))){
   ev.preventDefault();
   pickExercises({open:false});
   $("exerciseSearch").focus({preventScroll:true});
  }
  if(ev.key==="Enter"&&field){
   ev.preventDefault();
   const {only}=strengthSelection().selection;
   if(only)chooseExercise(only);
  }
 });
 $("view").addEventListener("click",followLink);
 $("view").addEventListener("change",ev=>{
  const {id}=ev.target;if(id!=="compareFirst"&&id!=="compareSecond")return;
  compared={exercise:$("exercise-title").textContent,first:$("compareFirst").value,second:$("compareSecond").value};
  paintExercises();refocus($(id));
 });
 window.addEventListener("hashchange",()=>render());
 // Filtry meczów działają tak samo jak w Dzienniku: przy pisaniu i po wyborze, bez utraty fokusu.
 $("view").addEventListener("input",ev=>{if(ev.target.id==="matchSearch")changeMatches({search:ev.target.value});});
 $("view").addEventListener("change",ev=>{const key=ev.target.dataset.matchFilter;if(key&&key!=="search")changeMatches({[key]:ev.target.value});});
 window.addEventListener("popstate",()=>{if(navigation.movedSilently())render();});
 for(const type of ["pointerdown","wheel","touchstart","keydown"])window.addEventListener(type,()=>{returning=null;},{passive:true});
 window.addEventListener("scroll",()=>{
  if(returning&&Math.abs(window.scrollY-(returning.position??window.scrollY))>2)returning=null;
 },{passive:true});
 $("refresh").addEventListener("click",()=>dashboard.load());
 // Panel istnieje tylko, gdy jest otwarty. Ponowne rysowanie nie gubi miejsca ani fokusu.
 function paintFreshness(){
  if(!$("freshnessDialog").open)return;
  const refreshing=document.activeElement?.closest("#freshnessView button");
  $("freshnessView").innerHTML=freshnessView(state,dashboard.history.status,{formatTime:stamp,formatDate:renderDate});
  if(refreshing)$("freshnessView").querySelector("button")?.focus({preventScroll:true});
 }
 $("freshness").addEventListener("click",()=>{$("freshnessDialog").showModal();paintFreshness();});
 $("closeFreshness").addEventListener("click",()=>$("freshnessDialog").close());
 $("freshnessDialog").addEventListener("close",()=>$("freshnessView").replaceChildren());
 $("freshnessView").addEventListener("click",ev=>{
  if(ev.target.closest('[data-action="refresh-data"]')&&state.phase!=="refreshing")dashboard.load();
 });
 $("banner").addEventListener("click",ev=>{
  if(ev.target.closest('[data-action="retry"]'))dashboard.load();
 });
 let authPending=false;
 const msg=(text,done=false)=>{$("authMessage").textContent=text;$("authMessage").classList.toggle("done",done);};
 function clearAccountForms(){
  $("password").value="";$("otpForm").reset();showPasswordForm(false);msg("");
 }
 function showPasswordForm(open){
  $("passwordForm").reset();$("passwordForm").hidden=!open;
  $("setPassword").hidden=open;$("setPassword").setAttribute("aria-expanded",String(open));
 }
 function paintAccount(){
  const {view,title,status}=accountView(state);
  $("accountTitle").textContent=title;$("accountStatus").textContent=status;
  $("signInView").hidden=view!=="signIn";$("accountView").hidden=$("accountExit").hidden=view!=="account";
  $("accountEmail").hidden=!state.email;$("accountEmail").textContent=state.email??"";
 }
 function openAccount(){
  paintAccount();
  dialog.showModal();
 }
 // Jedna operacja naraz, aby wynik zawsze dotyczył ostatniego kliknięcia.
 async function authRequest(progress,attempt){
  if(authPending){msg("Poprzednia próba jeszcze trwa. Poczekaj na jej wynik.");return null;}
  authPending=true;msg(progress);
  try{return await attempt();}catch(error){return {error};}finally{authPending=false;}
 }
 $("account").addEventListener("click",openAccount);
 $("closeAccount").addEventListener("click",()=>dialog.close());
 dialog.addEventListener("close",clearAccountForms);
 async function signIn(method,attempt){
  const signal=dashboard.signal;
  const result=await authRequest("Logowanie…",attempt);
  if(!result||signal.aborted)return;
  if(result.error)return msg(signInFailure(result.error,method));
  await dashboard.load();
 }
 $("loginForm").addEventListener("submit",e=>{
  e.preventDefault();
  signIn("password",()=>client.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value}));
 });
 $("otpSend").addEventListener("click",async()=>{
  if(!$("email").value.trim()){msg("Podaj adres e-mail.");return $("email").focus();}
  const signal=dashboard.signal;
  const result=await authRequest("Wysyłanie…",()=>client.auth.signInWithOtp({email:$("email").value.trim(),options:{emailRedirectTo:location.origin+location.pathname}}));
  if(result&&!signal.aborted)msg(result.error?signInFailure(result.error,"send"):"Sprawdź e-mail (link lub kod).",!result.error);
 });
 $("otpForm").addEventListener("submit",e=>{
  e.preventDefault();
  if(!$("email").value.trim()){msg("Podaj adres e-mail, na który przyszedł kod.");return $("email").focus();}
  signIn("code",()=>client.auth.verifyOtp({email:$("email").value.trim(),token:$("otp").value.trim(),type:"email"}));
 });
 $("setPassword").addEventListener("click",()=>{showPasswordForm(true);msg("");$("newPassword").focus();});
 $("cancelPassword").addEventListener("click",()=>{showPasswordForm(false);msg("");$("setPassword").focus();});
 $("passwordForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const password=$("newPassword").value,problem=passwordProblem(password,$("repeatPassword").value);
  if(problem)return msg(problem);
  const account=dashboard.account;
  const result=await authRequest("Zapisywanie nowego hasła…",()=>client.auth.updateUser({password}));
  // Wynik należy do konta, które zaczęło zmianę, także gdy dane odświeżyły się w tle.
  if(!result||!account||dashboard.account!==account)return;
  const text=result.error?passwordFailure(result.error):"Hasło zostało zmienione.";
  if(!dialog.open)return toast(text);
  if(!result.error){const focused=$("passwordForm").contains(document.activeElement);showPasswordForm(false);if(focused||document.activeElement===document.body)$("setPassword").focus();}
  msg(text,!result.error);
 });
 $("logout").addEventListener("click",()=>dashboard.logout());
 await dashboard.start();
})().then(()=>startEnded(),startEnded);
