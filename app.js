const PRESETS = {
  cnc:{batchSize:60,shiftMinutes:450,hourlyCost:300,stations:[
    {id:1,name:"Cięcie piłą CNC",cycleTimeSec:45,setupTimeMin:15,mtbfHours:18,mttrMin:25,bufferUnits:20},
    {id:2,name:"Frezowanie otworów",cycleTimeSec:110,setupTimeMin:25,mtbfHours:14,mttrMin:30,bufferUnits:20},
    {id:3,name:"Gięcie profili",cycleTimeSec:65,setupTimeMin:20,mtbfHours:24,mttrMin:20,bufferUnits:20},
    {id:4,name:"Kontrola i pakowanie",cycleTimeSec:50,setupTimeMin:5,mtbfHours:40,mttrMin:15,bufferUnits:20}]},
  assembly:{batchSize:120,shiftMinutes:450,hourlyCost:220,stations:[
    {id:1,name:"Kompletacja detali",cycleTimeSec:30,setupTimeMin:10,mtbfHours:40,mttrMin:12,bufferUnits:30},
    {id:2,name:"Montaż wstępny",cycleTimeSec:75,setupTimeMin:5,mtbfHours:24,mttrMin:20,bufferUnits:30},
    {id:3,name:"Nitowanie i zgrzewanie",cycleTimeSec:95,setupTimeMin:15,mtbfHours:18,mttrMin:25,bufferUnits:30},
    {id:4,name:"Test szczelności",cycleTimeSec:60,setupTimeMin:10,mtbfHours:40,mttrMin:12,bufferUnits:30}]}
};
const $=id=>document.getElementById(id);
const clamp=(v,min,max,fallback)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):fallback;
function normalizeStation(s,i){
  const cycle=clamp(Number(s.cycleTimeSec),1,300,60);
  const oldFrequency=Number(s.failureFrequencyPct);
  const legacyMtbf=oldFrequency>0?(cycle/3600)*(100/clamp(oldFrequency,0,100,0)):100000;
  return {id:Number(s.id)||Date.now()+i,name:String(s.name||("Stanowisko "+(i+1))).slice(0,80),
    cycleTimeSec:cycle,setupTimeMin:clamp(Number(s.setupTimeMin),0,240,10),
    mtbfHours:clamp(Number(s.mtbfHours??legacyMtbf),0.1,500,500),
    mttrMin:clamp(Number(s.mttrMin??s.failureDurationMin),0,1440,0),
    bufferUnits:clamp(Number(s.bufferUnits),0,1000,0)};
}
function normalizeState(raw){
  if(!raw||!Array.isArray(raw.stations)||!raw.stations.length)throw new Error("Nieprawidłowa konfiguracja");
  return {batchSize:clamp(Number(raw.batchSize),1,500,60),shiftMinutes:clamp(Number(raw.shiftMinutes),60,1440,450),
    hourlyCost:clamp(Number(raw.hourlyCost),50,2000,300),stations:raw.stations.slice(0,30).map(normalizeStation)};
}
let state=normalizeState(structuredClone(PRESETS.cnc));
let scenarios=loadScenarios();
function simulate(){
  const stations=state.stations.map((st,i)=>{
    const mtbfMin=st.mtbfHours*60;
    const availability=mtbfMin/(mtbfMin+st.mttrMin);
    const effectiveCycle=(st.cycleTimeSec/60)/availability;
    const processing=st.cycleTimeSec*state.batchSize/60;
    const failureDowntime=processing*(1/availability-1);
    const totalLoad=st.setupTimeMin+processing+failureDowntime;
    const availableShift=Math.max(0,state.shiftMinutes-st.setupTimeMin);
    const shiftCapacity=Math.floor(availableShift/effectiveCycle+1e-9);
    return {...st,index:i,availability,effectiveCycle,processing,failureDowntime,totalLoad,
      stationOutputPerHour:60/effectiveCycle,stationOutputPerShift:Math.min(state.batchSize,shiftCapacity)};
  });
  const bottleneck=stations.reduce((a,b)=>b.effectiveCycle>a.effectiveCycle?b:a,stations[0]);
  const leadTime=stations.reduce((sum,s)=>sum+s.setupTimeMin+s.effectiveCycle,0)
    +(state.batchSize-1)*Math.max(...stations.map(s=>s.effectiveCycle));
  const lineAvailability=stations.reduce((sum,s)=>sum+s.availability,0)/stations.length;
  const totalSetup=stations.reduce((sum,s)=>sum+s.setupTimeMin,0);
  const totalDowntime=stations.reduce((sum,s)=>sum+s.failureDowntime,0);
  const effectiveThroughput=60/bottleneck.effectiveCycle;
  return {stations,bottleneck,bottleneckIndex:bottleneck.index,maxEffectiveLoad:bottleneck.totalLoad,
    leadTime,lineAvailability,effectiveThroughput,wip:bottleneck.bufferUnits,totalSetup,totalDowntime,
    totalCost:leadTime/60*state.hourlyCost};
}
function formatMinutes(v){return Math.round(v)+" min ("+(v/60).toFixed(1)+" h)";}
function escapeHtml(v){const d=document.createElement("div");d.textContent=v;return d.innerHTML;}
function numberField(i,label,field,value,min,max,step,unit){
  const shown=field==="mtbfHours"?Number(value).toFixed(1):Number(value).toFixed(0);
  return '<div class="station-field"><label>'+label+': <strong>'+shown+' '+unit+'</strong></label><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" data-field="'+field+'" data-index="'+i+'"></div>';
}
function syncGlobalInputs(){
  $("batchSize").value=state.batchSize;$("shiftMinutes").value=state.shiftMinutes;$("hourlyCost").value=state.hourlyCost;
  $("batchSizeVal").textContent=state.batchSize;$("shiftMinutesVal").textContent=state.shiftMinutes;$("hourlyCostVal").textContent=state.hourlyCost;
}
function renderResults(){
  const r=simulate();
  $("kpiBottleneck").textContent=r.bottleneck.name;
  $("kpiBottleneckTime").textContent="Cykl efektywny: "+r.bottleneck.effectiveCycle.toFixed(2)+" min/szt.";
  $("kpiLeadTime").textContent=formatMinutes(r.leadTime);
  $("kpiThroughput").textContent="Tempo linii: "+r.effectiveThroughput.toFixed(1)+" szt./h";
  $("kpiAvailability").textContent=(r.lineAvailability*100).toFixed(1)+"%";
  $("kpiDowntime").textContent="Przestoje partii: "+Math.round(r.totalDowntime)+" min • SMED: "+Math.round(r.totalSetup)+" min";
  $("kpiWip").textContent=r.wip+" szt.";
  $("kpiCost").textContent="Koszt czasu procesu: "+Math.round(r.totalCost).toLocaleString("pl-PL")+" PLN";
  document.querySelectorAll(".station-card").forEach((card,i)=>{
    const st=r.stations[i];
    if(!st)return;
    const utilization=r.bottleneck.effectiveCycle?Math.min(100,Math.round(st.effectiveCycle/r.bottleneck.effectiveCycle*100)):0;
    card.classList.toggle("is-bottleneck",i===r.bottleneckIndex);
    card.querySelector('[data-stat="availability"]').textContent=(st.availability*100).toFixed(1)+"%";
    card.querySelector('[data-stat="downtime"]').textContent=Math.round(st.failureDowntime)+" min";
    card.querySelector('[data-stat="hourly"]').textContent=st.stationOutputPerHour.toFixed(1)+" szt./h";
    card.querySelector('[data-stat="shift"]').textContent=st.stationOutputPerShift+" szt.";
    card.querySelector('[data-stat="load"]').textContent=formatMinutes(st.totalLoad);
    card.querySelector('[data-stat="tempo"]').textContent=utilization+"%";
    card.querySelector("[data-bottleneck-tag]").hidden=i!==r.bottleneckIndex;
  });
}
function render(){
  syncGlobalInputs();
  const r=simulate();
  $("stationsContainer").innerHTML=r.stations.map((st,i)=>
    '<article class="station-card '+(i===r.bottleneckIndex?"is-bottleneck":"")+'">'+
      '<div class="station-header"><input class="station-name-input" aria-label="Nazwa stanowiska" value="'+escapeHtml(st.name)+'" data-field="name" data-index="'+i+'"><button class="remove-btn" data-index="'+i+'" title="Usuń stanowisko">Usuń</button></div>'+
      numberField(i,"Czas cyklu","cycleTimeSec",st.cycleTimeSec,1,300,1,"s")+
      numberField(i,"Przezbrojenie SMED","setupTimeMin",st.setupTimeMin,0,240,1,"min")+
      numberField(i,"MTBF — średni czas pracy między awariami","mtbfHours",st.mtbfHours,0.1,500,0.1,"h")+
      numberField(i,"MTTR — średni czas naprawy","mttrMin",st.mttrMin,0,240,1,"min")+
      numberField(i,"Pojemność bufora","bufferUnits",st.bufferUnits,0,1000,1,"szt.")+
      '<div class="station-stats"><span>Dostępność techniczna: <strong data-stat="availability">'+(st.availability*100).toFixed(1)+'%</strong></span><span>Przestój partii: <strong data-stat="downtime">'+Math.round(st.failureDowntime)+' min</strong></span></div>'+
      '<div class="station-stats"><span>Wydajność: <strong data-stat="hourly">'+st.stationOutputPerHour.toFixed(1)+' szt./h</strong></span><span>Na zmianę: <strong data-stat="shift">'+st.stationOutputPerShift+' szt.</strong></span></div>'+
      '<div class="station-stats"><span>Obciążenie partii: <strong data-stat="load">'+formatMinutes(st.totalLoad)+'</strong></span><span>Tempo względne: <strong data-stat="tempo">'+(r.bottleneck.effectiveCycle?Math.min(100,Math.round(st.effectiveCycle/r.bottleneck.effectiveCycle*100)):0)+'%</strong></span></div>'+
      '<span class="bottleneck-tag" data-bottleneck-tag '+(i===r.bottleneckIndex?"":"hidden")+'>WĄSKIE GARDŁO</span></article>'
  ).join("");
  renderResults();
}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600);}
function loadScenarios(){try{return JSON.parse(localStorage.getItem("flowoptima-scenarios")||"[]");}catch{return [];}}
function saveScenarios(){localStorage.setItem("flowoptima-scenarios",JSON.stringify(scenarios));}
function renderScenarios(){
  $("scenariosContainer").innerHTML=scenarios.length?scenarios.map((s,i)=>
    '<div class="scenario-row"><button class="scenario-load" data-index="'+i+'">'+escapeHtml(s.name)+'</button><button class="scenario-delete" data-index="'+i+'" title="Usuń scenariusz">Usuń</button></div>'
  ).join(""):'<p class="empty-state">Brak zapisanych scenariuszy.</p>';
}
function attachEvents(){
  [["batchSize","batchSize","batchSizeVal"],["shiftMinutes","shiftMinutes","shiftMinutesVal"],["hourlyCost","hourlyCost","hourlyCostVal"]].forEach(([id,field,valueId])=>
    $(id).addEventListener("input",e=>{state[field]=Number(e.target.value);$(valueId).textContent=e.target.value;renderResults();}));
  $("stationsContainer").addEventListener("input",e=>{
    const input=e.target,i=Number(input.dataset.index);
    if(!Number.isInteger(i)||!state.stations[i])return;
    if(input.dataset.field==="name"){state.stations[i].name=input.value;return;}
    if(input.dataset.field){
      state.stations[i][input.dataset.field]=Number(input.value);
      const strong=input.parentElement.querySelector("label strong");
      if(strong)strong.textContent=(input.dataset.field==="mtbfHours"?Number(input.value).toFixed(1):Number(input.value).toFixed(0))+" "+(input.dataset.field==="cycleTimeSec"?"s":input.dataset.field==="setupTimeMin"||input.dataset.field==="mttrMin"?"min":"szt.");
      renderResults();
    }
  });
  $("stationsContainer").addEventListener("click",e=>{
    if(!e.target.classList.contains("remove-btn"))return;
    const i=Number(e.target.dataset.index);
    if(state.stations.length>1){state.stations.splice(i,1);render();}
    else toast("Linia musi mieć co najmniej jedno stanowisko.");
  });
  $("addStationBtn").addEventListener("click",()=>{
    if(state.stations.length>=30)return toast("Osiągnięto limit 30 stanowisk.");
    state.stations.push(normalizeStation({id:Date.now(),name:"Stanowisko "+(state.stations.length+1),cycleTimeSec:60,setupTimeMin:10,mtbfHours:20,mttrMin:20,bufferUnits:20},state.stations.length));
    render();
  });
  $("presetSelect").addEventListener("change",e=>{state=normalizeState(structuredClone(PRESETS[e.target.value]||PRESETS.cnc));render();});
  $("exportBtn").addEventListener("click",()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="flowoptima-scenariusz.json";a.click();URL.revokeObjectURL(url);toast("Eksport JSON zakończony.");
  });
  $("importInput").addEventListener("change",async e=>{
    const file=e.target.files[0];if(!file)return;
    try{state=normalizeState(JSON.parse(await file.text()));render();toast("Konfiguracja została zaimportowana.");}
    catch{toast("Nieprawidłowy plik konfiguracji JSON.");}
    e.target.value="";
  });
  $("saveScenarioBtn").addEventListener("click",()=>{
    const name=prompt("Nazwa scenariusza:","Scenariusz "+(scenarios.length+1));
    if(!name||!name.trim())return;
    scenarios.push({name:name.trim(),state:structuredClone(state)});saveScenarios();renderScenarios();toast("Scenariusz zapisano lokalnie.");
  });
  $("scenariosContainer").addEventListener("click",e=>{
    const i=Number(e.target.dataset.index);if(!Number.isInteger(i)||!scenarios[i])return;
    if(e.target.classList.contains("scenario-load")){state=normalizeState(scenarios[i].state);render();toast("Scenariusz wczytany.");}
    if(e.target.classList.contains("scenario-delete")){scenarios.splice(i,1);saveScenarios();renderScenarios();}
  });
  $("clearScenariosBtn").addEventListener("click",()=>{
    if(scenarios.length&&confirm("Usunąć wszystkie zapisane scenariusze?")){scenarios=[];saveScenarios();renderScenarios();}
  });
}
renderScenarios();attachEvents();render();
