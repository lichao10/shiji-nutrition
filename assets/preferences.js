"use strict";
const DAY_MS = 86400000;
const dayNumber = iso => Date.parse(iso + "T00:00:00Z") / DAY_MS;
const isoFromDay = day => new Date(day * DAY_MS).toISOString().slice(0,10);
function currentSchedule() {
  return state.schedule || {mode:"week", start:today(), train:3, rest:1};
}
function scheduled(iso) {
  const cycle = currentSchedule();
  if (cycle.mode === "cycle") {
    const length = cycle.train + cycle.rest;
    const index = ((dayNumber(iso) - dayNumber(cycle.start)) % length + length) % length;
    return index < cycle.train ? "train" : "rest";
  }
  return state.week.includes(new Date(iso + "T12:00:00").getDay()) ? "train" : "rest";
}
function syncScheduledDays() {
  for (const [key, day] of Object.entries(state.days)) {
    if (key < today() || day.scheduleSource !== "auto") continue;
    day.type = scheduled(key);
    day.target = clone(state.targets[day.type]);
  }
}
const palettes = {"海湾蓝":"#236783","陶土红":"#99503f","鸢尾紫":"#665795","青竹绿":"#336954"};
function themeColor() { return /^#[0-9a-f]{6}$/i.test(state.theme || "") ? state.theme : palettes["海湾蓝"]; }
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
    "--green":hex,"--on-accent":bright?"#091422":"#ffffff","--paper":mix(white,.962),
    "--ink":mix(black,.75),"--muted":mix([83,91,101],.84),"--line":mix(white,.81),
    "--lime":bright?mix(black,.70):mix(white,.76),"--soft":mix(white,.90),
    "--hero-caption":bright?mix(black,.84):mix(white,.85),"--hero-track":bright?mix(black,.14):mix(white,.20),
    "--strong":mix(black,bright?.66:.16),"--card":"#ffffff"
  };
  for(const [key,value] of Object.entries(vars)) root.style.setProperty(key,value);
}
function preferencesMarkup() {
  const schedule = currentSchedule();
  const weekButtons = [1,2,3,4,5,6,0].map((w,i) =>
    '<button data-week="'+w+'" type="button" aria-pressed="'+state.week.includes(w)+'" class="'+(state.week.includes(w)?"on":"")+'">周'+"一二三四五六日"[i]+'</button>').join("");
  const paletteButtons = Object.entries(palettes).map(([name,color])=>
    '<button type="button" data-color="'+color+'" aria-pressed="'+(themeColor()===color)+'"><i style="background:'+color+'"></i>'+name+'</button>').join("");
  return '<section class="panel"><h2>训练排期</h2><label>安排方式<select id="scheduleMode"><option value="week">按星期</option><option value="cycle">按天循环</option></select></label>'+
    '<div id="weekFields"><p class="help">点亮每周固定的锻炼日。</p><div class="chips">'+weekButtons+'</div></div>'+
    '<div id="cycleFields"><label>第一轮训练开始日期<input id="cycleStart" type="date" value="'+esc(schedule.start)+'" required></label>'+
    '<div class="grid2">'+numberInput("cycleTrain","连续锻炼天数",schedule.train,1,365)+numberInput("cycleRest","连续休息天数",schedule.rest,1,365)+'</div>'+
    '<p class="help" id="cycleSummary"></p></div><button class="primary" id="scheduleSave">保存排期</button></section>'+
    '<section class="panel"><h2>界面配色</h2><div class="swatches">'+paletteButtons+'</div>'+
    '<label class="tint">自定义主题色<input type="color" id="themePicker" value="'+themeColor()+'"></label></section>';
}
function setupPreferences() {
  const mode = $("scheduleMode");
  mode.value = currentSchedule().mode;
  function updateFields() {
    $("weekFields").hidden = mode.value !== "week";
    $("cycleFields").hidden = mode.value !== "cycle";
    const start = $("cycleStart").value, n = +$("cycleTrain").value, r = +$("cycleRest").value;
    $("cycleSummary").textContent = start && Number.isInteger(n) && n>0 && n<=365 && Number.isInteger(r) && r>0 && r<=365
      ? start+" 起练 "+n+" 天、休 "+r+" 天；下一轮从 "+isoFromDay(dayNumber(start)+n+r)+" 开始。" : "";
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