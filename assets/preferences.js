"use strict";
const DAY_MS = 86400000;
const dayNumber = iso => Date.parse(iso + "T00:00:00Z") / DAY_MS;
const isoFromDay = day => new Date(day * DAY_MS).toISOString().slice(0,10);
function currentSchedule() {
  return state.schedule || {mode:"week", start:today(), train:3, rest:1};
}
function plannedType(iso) {
  const cycle = currentSchedule();
  const pauses=Object.entries(state.days).filter(([day,record])=>day<iso && record.scheduleSource==="delay" && (cycle.mode!=="cycle" || iso<cycle.start || day>=cycle.start)).length;
  const position=dayNumber(iso)-pauses;
  if (cycle.mode === "cycle") {
    const length = cycle.train + cycle.rest;
    const index = ((position - dayNumber(cycle.start)) % length + length) % length;
    return index < cycle.train ? "train" : "rest";
  }
  return state.week.includes(new Date(position*DAY_MS).getUTCDay()) ? "train" : "rest";
}
function scheduled(iso){return state.days[iso]?.scheduleSource==="delay"?"rest":plannedType(iso);}
function syncScheduledDays(from=today(), preserveTargets=false) {
  for (const [key, day] of Object.entries(state.days)) {
    if (key < from || day.scheduleSource !== "auto") continue;
    const type=scheduled(key);
    if(preserveTargets && type===day.type)continue;
    day.type=type;
    day.target = clone(state.targets[day.type]);
  }
}
function editDayType(){
  const baseType=plannedType(date),day=state.days[date],current=day?.scheduleSource||"auto";
  const choices=[
    ["auto","跟随排期",typeName[baseType]],
    ["train","当天锻炼","后续排期不变"],
    ["rest","当天休息","替代当天安排，后续不变"]
  ];
  if(baseType==="train" || current==="delay")choices.push(["delay","临时休息，原计划顺延","原定安排从明天继续"]);
  dialog("调整 "+date.slice(5)+" 的排期",'<div class="day-options">'+choices.map(([id,label,note])=>{
    const selected=current===id || (current==="manual" && day.type===id);
    return '<button data-type="'+id+'" aria-pressed="'+selected+'"><strong>'+label+'</strong><small>'+note+'</small></button>';
  }).join("")+'</div>');
  $("sheetBody").onclick=e=>{
    const btn=e.target.closest("[data-type]");if(!btn)return;
    const selection=btn.dataset.type;
    change(()=>{
      const day=ensureDay(),wasDelayed=day.scheduleSource==="delay";
      day.scheduleSource=selection==="auto"?"auto":selection==="delay"?"delay":"manual";
      const next=selection==="auto"?baseType:selection==="train"?"train":"rest";
      if(day.type!==next)day.target=clone(state.targets[next]);
      day.type=next;
      if(wasDelayed!==(selection==="delay"))syncScheduledDays(isoFromDay(dayNumber(date)+1),true);
    });
    closeSheet();render();
  };
}
const defaultIntake={low:50,near:90,extra:10,colors:["#c7e9cd","#d6eaf2","#ffe5a3","#ffc8c6"]};
const intakeNames=["差额较大","摄入中","接近目标","超出范围"];
function intakeStyle(value,target){
  const rule=state.intakeRule||defaultIntake;
  const percent=value/target*100;
  const section=value<=target*rule.low/100?0:value<target*rule.near/100?1:value<=target*(100+rule.extra)/100?2:3;
  const color=rule.colors[section];
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const ink=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?"#101820":"#ffffff";
  return 'data-band="'+section+'" style="background-color:'+color+';color:'+ink+'" title="'+intakeNames[section]+' · 目标的 '+fmt(percent,1)+'%"';
}
function intakeBadge(value,target,label){
  return '<span class="intake-badge" aria-label="'+esc(label)+'已摄入 '+fmt(100*value/target,0)+'%" '+intakeStyle(value,target)+'>'+fmt(100*value/target,0)+'%</span>';
}
function intakeSettings(){
  const r=state.intakeRule||defaultIntake;
  return '<details class="panel" id="intakePrefs"><summary>摄入状态颜色</summary><p class="help">按摄入量占当天目标的比例着色，首页与每日摄入表共用。</p><div class="grid2">'+
    numberInput("intakeLow","差额较大：摄入不超过（%）",r.low,1,98)+numberInput("intakeNear","接近目标：摄入达到（%）",r.near,2,100)+
    numberInput("intakeExtra","超出范围：高于目标（%）",r.extra,0,100)+'</div><div class="grid2">'+
    intakeNames.map((name,i)=>'<label class="tint">'+name+'<input type="color" id="intakeColor'+i+'" value="'+r.colors[i]+'"></label>').join("")+
    '</div><div class="actions"><button class="primary" id="saveIntake">保存颜色规则</button><button id="defaultIntake">恢复默认</button></div></details>';
}
function bindIntakeSettings(){
  $("saveIntake").onclick=()=>{try{
    const low=readNumber("intakeLow"),near=readNumber("intakeNear"),extra=readNumber("intakeExtra");
    if(low>=near)throw Error("差额较大的上限须低于接近目标的起点。");
    const colors=intakeNames.map((_,i)=>$("intakeColor"+i).value);
    change(()=>{state.intakeRule={low,near,extra,colors};});toast("已保存摄入颜色");
  }catch(e){toast(e.message);}};
  $("defaultIntake").onclick=()=>{
    change(()=>{delete state.intakeRule;});renderSettings();$("intakePrefs").open=true;toast("已恢复默认颜色");
  };
}
const palettes = {"靛蓝薄荷":"#454d97","海湾蓝":"#236783","陶土红":"#99503f","鸢尾紫":"#665795","青竹绿":"#336954"};
function themeColor() { return /^#[0-9a-f]{6}$/i.test(state.theme || "") ? state.theme : palettes["靛蓝薄荷"]; }
function applyTheme() {
  const hex = themeColor();
  const root = document.documentElement;
  if (root.dataset.accent === hex) return;
  root.dataset.accent = hex;
  const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
  const mix = (dest, t) => "rgb(" + rgb.map((v,i)=>Math.round(v*(1-t)+dest[i]*t)).join(",") + ")";
  const white = [255,255,255], black = [9,20,34];
  const linear = rgb.map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+.055)/1.055)**2.4);
  const bright = linear[0]*.2126+linear[1]*.7152+linear[2]*.0722 > .179;
  const vars = {
    "--mint":bright?mix(black,.70):mix(white,.76),"--wash":mix(white,.925),
    "--green":hex,"--on-accent":bright?"#091422":"#ffffff","--paper":mix(white,.962),
    "--ink":mix(black,.75),"--muted":mix([83,91,101],.84),"--line":mix(white,.81),
    "--lime":bright?mix(black,.70):mix(white,.76),"--soft":mix(white,.90),
    "--hero-caption":bright?mix(black,.84):mix(white,.85),"--hero-track":bright?mix(black,.14):mix(white,.20),
    "--strong":mix(black,bright?.66:.16),"--card":"#ffffff"
  };
  if(hex.toLowerCase()===palettes["靛蓝薄荷"]){
    Object.assign(vars,{"--paper":"#f6f7fb","--mint":"#98eacb","--wash":"#eeeffa","--ink":"#1c2239","--muted":"#657087","--soft":"#e0f3e9","--button-text":"#215745","--strong":"#333a7a","--line":"#e6e9f1"});
  }else vars["--button-text"]=vars["--strong"];
  for(const [key,value] of Object.entries(vars)) root.style.setProperty(key,value);
}
function preferencesMarkup() {
  const schedule = currentSchedule();
  const weekButtons = [1,2,3,4,5,6,0].map((w,i) =>
    '<button data-week="'+w+'" type="button" aria-pressed="'+state.week.includes(w)+'" class="'+(state.week.includes(w)?"on":"")+'">周'+"一二三四五六日"[i]+'</button>').join("");
  const paletteButtons = Object.entries(palettes).map(([name,color])=>
    '<button type="button" data-color="'+color+'" aria-pressed="'+(themeColor()===color)+'"><i style="background:'+color+'"></i>'+name+'</button>').join("");
  return '<section class="panel" id="schedulePanel"><h2>'+icon("calendar")+'训练排期</h2><label>安排方式<select id="scheduleMode"><option value="week">按星期</option><option value="cycle">按天循环</option></select></label>'+
    '<div id="weekFields"><p class="help">点亮每周固定的锻炼日。</p><div class="chips">'+weekButtons+'</div></div>'+
    '<div id="cycleFields"><label>第一轮训练开始日期<input id="cycleStart" type="date" value="'+esc(schedule.start)+'" required></label>'+
    '<div class="grid2">'+numberInput("cycleTrain","连续锻炼天数",schedule.train,1,365)+numberInput("cycleRest","连续休息天数",schedule.rest,1,365)+'</div>'+
    '<p class="help" id="cycleSummary"></p></div><button class="primary" id="scheduleSave">保存排期</button></section>'+
    '<section class="panel" id="colorPanel"><h2>'+icon("palette")+'界面配色</h2><div class="swatches">'+paletteButtons+'</div>'+
    '<label class="tint">自定义主题色<input type="color" id="themePicker" value="'+themeColor()+'"></label></section>' + intakeSettings();
}
function setupPreferences() {
  bindIntakeSettings();
  const mode = $("scheduleMode");
  mode.value = currentSchedule().mode;
  function updateFields() {
    $("weekFields").hidden = mode.value !== "week";
    $("cycleFields").hidden = mode.value !== "cycle";
    const start = $("cycleStart").value, n = +$("cycleTrain").value, r = +$("cycleRest").value;
    $("cycleSummary").textContent = start && Number.isInteger(n) && n>0 && n<=365 && Number.isInteger(r) && r>0 && r<=365
      ? start+" 起练 "+n+" 天、休 "+r+" 天，按此顺序循环。临时顺延的休息日另计。" : "";
  }
  mode.onchange = updateFields;
  for(const id of ["cycleStart","cycleTrain","cycleRest"]) $(id).oninput = updateFields;
  updateFields();
  let week = state.week.slice();
  document.querySelectorAll("[data-week]").forEach(b=>b.onclick=()=>{
    const w = Number(b.dataset.week);
    week = week.includes(w) ? week.filter(v=>v!==w) : week.concat(w);
    b.classList.toggle("on",week.includes(w));
    b.setAttribute("aria-pressed",week.includes(w));
    if(currentSchedule().mode==="week" && mode.value==="week") change(()=>{state.week=week.slice();syncScheduledDays();});
  });
  $("scheduleSave").onclick = () => {
    const previous=currentSchedule();
    let next={...previous,mode:mode.value};
    if(mode.value==="cycle") {
      const start=$("cycleStart").value, train=+$("cycleTrain").value, rest=+$("cycleRest").value;
      if(!start || !Number.isFinite(dayNumber(start)) || ![train,rest].every(n=>Number.isInteger(n)&&n>=1&&n<=365))
        return toast("请填写开始日期，训练和休息天数须为 1 至 365 的整数。");
      next={mode:"cycle",start,train,rest};
    }
    change(()=>{state.schedule=next;state.week=week.slice();syncScheduledDays();});
    toast("训练排期已保存");
  };
  function selectColor(color) {
    change(()=>{state.theme=color;}); applyTheme();
    $("themePicker").value=color;
    document.querySelectorAll("[data-color]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.color===color));
  }
  document.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>selectColor(b.dataset.color));
  $("themePicker").onchange=e=>selectColor(e.target.value);
}
