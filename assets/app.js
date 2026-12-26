"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const today=()=>dateKey(new Date());
const native=window.FoodDevice;
const navItems=[["today","日记"],["foods","食物库"],["plan","配餐"],["history","记录"],["settings","设置"]];
const typeName={train:"锻炼日",rest:"休息日"};
let state,base=[],catalog=[],lookup=new Map(),page="today",date=today(),query="",basket=[],toastTimer;
const initial=()=>({version:1,targets:clone(preset),week:[],days:{},custom:[],profile:{weight:74,height:"",bodyfat:"",train:1.55,rest:1.35,delta:0,proteinFactor:1.6,fatPercent:25}});
const startState=()=>JSON.parse((native?native.readData():localStorage.getItem("shiji.v1"))||"null")||initial();
function save(){
  const raw=JSON.stringify(state);
  if(native){if(!native.writeData(raw))throw Error("本机存储写入失败，请检查剩余空间。");}
  else localStorage.setItem("shiji.v1",raw);
}
function change(fn){const previous=clone(state);try{fn();save();}catch(e){state=previous;refreshCatalog();throw e;}}
let localFoods=[];
function refreshCatalog(){
  const foods=state.foodEdits?base.map(food=>state.foodEdits[food.id]?{...food,...state.foodEdits[food.id]}:food):base;
  localFoods=state.custom.concat(foods.filter(f=>!f.source.startsWith("USDA")));
  catalog=localFoods.concat(foods.filter(f=>f.source.startsWith("USDA")));
  lookup=new Map(catalog.map(f=>[f.id,f]));
}
const mealNames={breakfast:"早餐",lunch:"午餐",dinner:"晚餐",snack:"加餐",unknown:"未分餐"};
function usualMeal(){
  const hour=new Date().getHours();
  if(hour>=5 && hour<10)return "breakfast";
  if(hour>=11 && hour<14)return "lunch";
  if(hour>=17 && hour<21)return "dinner";
  return "snack";
}
function mealPicker(selected=usualMeal(),id="meal"){
  const options=Object.entries(mealNames).filter(([id])=>id!=="unknown"||selected===id);
  return '<label class="meal-picker">餐次<select id="'+id+'">'+options.map(([id,name])=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+name+'</option>').join("")+'</select></label>';
}
function newestEntries(entries){
  // Retain storage indices so changing or deleting a displayed row affects the right meal.
  return entries.map((e,i)=>({e,i})).reverse();
}
function mealGroups(entries){
  const groups=[],firstGroup=new Map();
  for(const item of newestEntries(entries)){
    const meal=item.e.meal;
    const name=Object.prototype.hasOwnProperty.call(mealNames,meal)?mealNames[meal]:mealNames.unknown;
    let group=groups[groups.length-1];
    if(group?.name!==name){
      group={name,items:[]};
      groups.push(group);
      if(!firstGroup.has(name)){
        firstGroup.set(name,group);
        group.kcal=0;
      }
    }
    group.items.push(item);
    firstGroup.get(name).kcal+=item.e.n.kcal;
  }
  return groups;
}
function mealButton(id){
  return `<button class="add-meal" data-meal="${id}" aria-label="添加${mealNames[id]}">${icon("plus",18)}</button>`;
}
function entryAmount(e){
  if(e.kind!=="macros")return fmt(e.qty)+" "+esc(e.unit);
  return ["carb","protein","fat"].filter(k=>e.n[k]>0).map(k=>LABEL[k]+" "+fmt(e.n[k],3)+" g").join(" · ");
}
function recordMacros(index=null){
  const entry=index===null?null:viewDay().entries[index];
  const fields=["carb","protein","fat"];
  dialog(entry?"调整营养素":"记营养素",`<form id="macroForm" novalidate>
    <p class="help">只填想记录的项目，留空按 0 克计算。</p>
    <div class="macro-inputs">${fields.map(k=>`<label>${LABEL[k]}（g）<input type="number" inputmode="decimal" min="0" step="any" id="direct-${k}" placeholder="0" value="${entry?.n[k]||""}"></label>`).join("")}</div>
    <div class="macro-total"><div class="spread"><b>自动计算热量</b><strong id="macroEnergy" aria-live="polite"></strong></div>
    <small>碳水和蛋白质每克 4 千卡，脂肪每克 9 千卡</small></div>
    ${mealPicker(entry?.meal||usualMeal())}
    <p id="macroError" class="error" role="alert"></p>
    <div class="actions"><button class="primary" id="saveMacros">${entry?"保存调整":"记入 "+date.slice(5)}</button>
    ${entry?'<button type="button" class="danger" id="deleteMacros">删除此记录</button>':""}</div></form>`);
  function calculate(){
    const n=zeros();
    let invalid=false;
    for(const key of fields){
      const input=$("direct-"+key);
      n[key]=input.value===""?0:input.valueAsNumber;
      if(!input.validity.valid || !Number.isFinite(n[key]) || n[key]<0)invalid=true;
    }
    n.kcal=4*(n.carb+n.protein)+9*n.fat;
    invalid=invalid||!Number.isFinite(n.kcal);
    $("macroError").textContent=invalid?"请填写有效的非负克数。":"";
    $("macroEnergy").textContent=invalid?"—":fmt(n.kcal,3)+" 千卡";
    $("saveMacros").disabled=invalid||n.kcal<=0;
    return $("saveMacros").disabled?null:n;
  }
  $("macroForm").oninput=calculate;
  $("macroForm").onsubmit=event=>{
    event.preventDefault();
    const n=calculate();
    if(!n)return;
    const meal=$("meal").value;
    updateDiary(entry?"营养素已更新":"已记入营养素",entries=>{
      if(entry)entries[index]={...entry,meal,n};
      else entries.push({id:entryId(),kind:"macros",name:"营养素速记",meal,n,loggedAt:Date.now()});
    });
  };
  if(entry)$("deleteMacros").onclick=()=>updateDiary("已删除这条记录",entries=>entries.splice(index,1));
  calculate();
}
function diaryEntries(entries){
  if(!entries.length)return ["breakfast","lunch","dinner","snack"].map(id=>
    `<button class="meal-slot" data-meal="${id}">${mini(id)}<b>${mealNames[id]}</b><span>${icon("plus",19)}</span></button>`).join("");
  return mealGroups(entries).map(({name,items,kcal})=>{
    const id=Object.keys(mealNames).find(id=>mealNames[id]===name)||"unknown";
    return `<section class="meal-group"><div class="meal-head">${mini(id)}<h3>${name}</h3>
      <small>${kcal===undefined?"":fmt(kcal,0)+" 千卡"}</small>${id==="unknown"?"":mealButton(id)}</div>
      ${items.map(({e,i})=>`<div class="entry"><div><strong>${esc(e.name)}</strong><small>${entryAmount(e)} · ${fmt(e.n.kcal,0)} 千卡</small></div>
        <button class="edit-entry" aria-label="调整${esc(e.name)}" data-edit="${i}">${icon("edit",16)}调整</button></div>`).join("")}</section>`;
  }).join("");
}
function hideToast(){clearTimeout(toastTimer);$("toast").hidden=true;$("toast").textContent="";}
function toast(message,undo){
  hideToast();
  const host=$("toast");
  host.textContent=message;
  if(undo){
    const button=document.createElement("button");
    button.textContent="撤销";button.id="undo";
    button.onclick=()=>{hideToast();undo();};
    host.append(button);
  }
  host.hidden=false;
  toastTimer=setTimeout(hideToast,undo?6000:3000);
}
// Only the latest diary action is reversible. Editing targets and other days is independent.
function updateDiary(message,edit,onUndo){
  const key=date,before=viewDay().entries.slice();
  change(()=>edit(ensureDay().entries));
  const after=state.days[key].entries;
  go("today");
  toast(message,()=>{
    if(date!==key || state.days[key]?.entries!==after)return;
    change(()=>{state.days[key].entries=before;});
    if(onUndo)onUndo();
    render();toast("已撤销");
  });
}
function copyDiary(fromDates){
  dialog("复制往日饮食",`<label>选择有记录的日期<select id="copyFrom">${fromDates.map(d=>`<option>${d}</option>`).join("")}</select></label>
    <div class="spread"><b>选择要复制的记录</b><button id="toggleCopy" class="minor">取消全选</button></div>
    <div id="copyList"></div><p class="summaryline" id="copyTotal"></p><button class="primary wide" id="copyConfirm"></button>`);
  let entries;
  const selected=()=>entries.filter((e,i)=>$("copyItem"+i).checked);
  function refresh(){
    const items=selected(),sum=sumEntries(items);
    $("toggleCopy").textContent=items.length===entries.length?"取消全选":"全选";
    $("copyTotal").textContent=items.length+" 项，共 "+fmt(sum.kcal,0)+" 千卡";
    $("copyConfirm").disabled=!items.length;
    $("copyConfirm").textContent="追加到 "+date+" 的日记";
  }
  function draw(){
    entries=state.days[$("copyFrom").value].entries;
    $("copyList").innerHTML=newestEntries(entries).map(({e,i})=>
      `<label class="check-line copy-row"><input type="checkbox" id="copyItem${i}" checked><span>${esc(e.name)}<small>${mealNames[e.meal]||"未分餐"} · ${entryAmount(e)} · ${fmt(e.n.kcal,0)} 千卡</small></span></label>`).join("");
    refresh();
  }
  $("copyFrom").onchange=draw;
  $("copyList").onchange=refresh;
  $("toggleCopy").onclick=()=>{
    const checked=selected().length!==entries.length;
    $("copyList").querySelectorAll("input").forEach(b=>b.checked=checked);refresh();
  };
  $("copyConfirm").onclick=()=>{
    const items=selected();
    if(items.length)updateDiary("已复制 "+items.length+" 项记录",list=>list.push(...items.map(e=>({...clone(e),id:entryId(),loggedAt:Date.now()}))));
  };
  draw();
}
function dialog(title,html){
  hideToast();
  $("sheetTitle").textContent=title;$("sheetBody").innerHTML=html;$("overlay").hidden=false;
  document.body.style.overflow="hidden";document.querySelector(".sheet").scrollTop=0;
}
let modalVersion=0;
function closeSheet(){stopCamera();modalVersion++;$("overlay").hidden=true;document.body.style.overflow="";$("sheetBody").innerHTML="";$("sheetBody").onclick=null;}
$("close").onclick=closeSheet;
$("overlay").onclick=e=>{if(e.target===$("overlay"))closeSheet();};
let foodContext=null, planMeal=null;
function go(p,context=null){
  closeSheet();hideToast();
  foodContext=p==="foods"?context:null;
  page=p;render();window.scrollTo(0,0);
}
function chooseFor(context){
  query="";go("foods",context);
}
window.goBack=()=>{
  if(!$("overlay").hidden){closeSheet();return true;}
  if(page!=="today"){go(foodContext==="plan"?"plan":"today");return true;}
  return false;
};
document.addEventListener("keydown",e=>{if(e.key==="Escape")window.goBack();});
window.addEventListener("error",e=>{toast(e.message||"操作失败，请重试。");});

function viewDay(){
  const saved=state.days[date];
  const type=saved?.type||scheduled(date);
  return {type,target:saved?.target||state.targets[type],entries:saved?.entries||[]};
}
function ensureDay(){if(!state.days[date]){const d=viewDay();state.days[date]={type:d.type,target:clone(d.target),scheduleSource:"auto",entries:[]};}return state.days[date];}
function remain(){const d=viewDay(),total=sumEntries(d.entries);return mapN(k=>d.target[k]-total[k]);}
function line(n){return keys.map(k=>LABEL[k]+" "+fmt(n[k],k==="kcal"?0:1)+" "+unitFor(k)).join(" · ");}
function meter(value,target,color){return '<div class="track"><i style="width:'+Math.min(100,Math.max(0,100*value/target))+'%;--bar:'+color+'"></i></div>';}
function gap(x,k){
  const v=fmt(Math.abs(x),k==="kcal"?0:1);
  return v==="0"?"已达目标":(x<0?"超出 ":"还差 ")+v+" "+unitFor(k);
}
detectFlexSpacing();
$("brandArt").innerHTML=brandMark;
$("prevDate").innerHTML=icon("prev",17);
$("nextDate").innerHTML=icon("next",17);
$("close").innerHTML=icon("close");
function showDate(){
  const d=new Date(dayNumber(date)*DAY_MS);
  const prefix=date.slice(0,4)===today().slice(0,4)?"":date.slice(0,4)+"年";
  $("date").value=date;
  $("dateText").innerHTML=icon("calendar",16)+prefix+(d.getUTCMonth()+1)+"月"+d.getUTCDate()+"日 周"+"日一二三四五六"[d.getUTCDay()];
  $("resetDay").hidden=date===today();
  $("prevDate").disabled=date===$("date").min;
  $("nextDate").disabled=date===$("date").max;
  $("date").title=date;
}
function render(){
  applyTheme();showDate();
  $("main").className="page-"+page;
  $("nav").innerHTML=navItems.map(([id,label])=>`<button data-page="${id}" class="${page===id?"active":""}" aria-current="${page===id?"page":"false"}"><span class="icon">${icon(id,22)}</span>${label}</button>`).join("");
  if(page==="today")renderToday();
  if(page==="foods")renderFoods();
  if(page==="plan")renderPlan();
  if(page==="settings")renderSettings();
  if(page==="history")renderHistory();
}
$("nav").onclick=e=>{const p=e.target.closest("[data-page]");if(p)go(p.dataset.page);};
const planDrafts=new Map();
function changePlanDate(next){
  if(basket.length)planDrafts.set(date,{meal:planMeal,items:basket.map(c=>({id:c.food.id,unit:c.unit,max:c.max}))});
  else planDrafts.delete(date);
  const draft=planDrafts.get(next);
  basket=[];
  for(const item of draft?.items||[]){
    const {id,unit,max}=item;
    if(!lookup.has(id))continue;
    const food=packedFood(lookup.get(id));
    if(food.pack?food.pack.unit!==unit:unit!==food.unit&&!Object.prototype.hasOwnProperty.call(food.units,unit))continue;
    if(wholeForPlan(food,unit)&&!Number.isInteger(max))continue;
    basket.push({food,unit,max,step:portionStep(food,unit,max)});
  }
  planMeal=basket.length?draft.meal:null;
  planDrafts.delete(next);
}
function switchDate(next,route=page){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(next)||next<$("date").min||next>$("date").max){showDate();return;}
  if(date!==next){changePlanDate(next);date=next;}
  go(route,route==="foods"&&page==="foods"&&foodContext!=="plan"?foodContext:null);
}
$("date").onchange=()=>switchDate($("date").value);
$("prevDate").onclick=()=>switchDate(isoFromDay(dayNumber(date)-1));
$("nextDate").onclick=()=>switchDate(isoFromDay(dayNumber(date)+1));
$("resetDay").onclick=()=>switchDate(today());
let lastToday=today();
function rollover(){
  const now=today();
  if(now===lastToday || !state)return;
  if(date===lastToday)switchDate(now);else showDate();
  lastToday=now;
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)rollover();});
setInterval(rollover,60000);
const entryId=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
function logEntry(f,qty,unit,meal){return {...(f.pack?{basis:{amount:f.amount,unit:f.unit,units:f.units,n:f.n,pack:f.pack}}:{}),meal,id:entryId(),foodId:f.id,name:f.name,qty,unit,n:amountOf(f,qty,unit)};}
function quickFoods(){
  const recent=recentEntries();
  const ids=new Set([...recent.keys(),...(state.favoriteIds||[]),...localFoods.slice(0,8).map(f=>f.id)]);
  const picks=[];
  for(const id of ids){
    const food=lookup.get(id);
    if(!food)continue;
    const f=packedFood(food),last=recent.get(id);
    const valid=last && last.qty>0 && last.qty<=100000 &&
      (f.pack?last.unit===f.pack.unit&&Number.isInteger(last.qty):
        last.unit===f.unit||Object.prototype.hasOwnProperty.call(f.units,last.unit));
    const portion=valid?{unit:last.unit,qty:last.qty}:null;
    const hint=portion?fmt(portion.qty)+" "+esc(portion.unit)+" · "+fmt(amountOf(f,portion.qty,portion.unit).kcal,0)+" 千卡":foodSummary(f);
    picks.push({food,portion,hint});
    if(picks.length===4)break;
  }
  return picks;
}
function renderToday(){
  const d=viewDay(),sum=sumEntries(d.entries),r=remain(),isToday=date===today();
  const past=Object.keys(state.days).filter(key=>key<date&&state.days[key].entries.length).sort().reverse();
  const picks=quickFoods();
  $("main").innerHTML=`<div class="head"><h1>${isToday?"今日饮食":"饮食记录"}</h1>
    <button id="dayType" class="switchday">${icon(d.type==="train"?"train":"moon",16)}${typeName[d.type]}${icon("down",14)}</button></div>
    <div class="diary-layout">
    <div class="overview">
      <section class="hero">
        ${mealArt}
        <div class="energy-title">${icon("flame",18)}<strong>${r.kcal<0?"热量已超出":"剩余热量"}</strong>${intakeBadge(sum.kcal,d.target.kcal,"热量")}</div>
        <div class="energy-amount"><b class="big">${fmt(Math.abs(r.kcal),0)}</b><span>千卡</span></div>
        <div class="energy-progress">${meter(sum.kcal,d.target.kcal,"var(--mint)")}
        <div class="spread"><small>已摄入 ${fmt(sum.kcal,0)}</small><small>目标 ${fmt(d.target.kcal,0)} 千卡</small></div></div>
      </section>
      <div class="macrogrid">${["carb","protein","fat"].map(k=>`<section class="macro">
        <div class="spread"><b>${LABEL[k]}</b>${intakeBadge(sum[k],d.target[k],LABEL[k])}</div>
        <div class="macro-val"><strong>${fmt(sum[k])}</strong><small> / ${fmt(d.target[k])} g</small></div>
        ${meter(sum[k],d.target[k],"var(--"+k+")")}<small class="${r[k]<0?"over":""}">${gap(r[k],k)}</small></section>`).join("")}</div>
      <div class="actions diary-actions"><button class="primary" id="record">${icon("plus")}记录食物</button><button id="directMacros">${icon("history",18)}记营养素</button><button id="photo">${icon("camera")}照片识别</button></div>
    </div>
    <div class="journal">
      <div class="spread section"><h2>饮食日记${d.entries.length?`<small>${d.entries.length} 项</small>`:""}</h2>
      ${past.length?`<button id="copyDay" class="text-action">${icon("copy",15)}复制往日</button>`:""}</div>
      <div class="meal-list">${diaryEntries(d.entries)}</div>
      <button class="wide" id="planNow">${icon("plan",19)}按剩余目标配餐${icon("arrow",17)}</button>
    </div>
    <div class="quick-log">
      <div class="spread section"><h2>快捷记录</h2><button class="text-action" id="quickMore">食物库${icon("next",15)}</button></div>
      <div class="quick-grid">${picks.map(({food:f,hint},i)=>`<button data-quick="${i}">${foodArt(f)}<span><b>${esc(f.name)}</b><small>${hint}</small></span></button>`).join("")}</div>
    </div></div>`;
  $("record").onclick=$("quickMore").onclick=()=>chooseFor(null);
  $("directMacros").onclick=()=>recordMacros();
  $("photo").onclick=()=>choosePhoto();
  $("planNow").onclick=()=>go("plan");
  $("dayType").onclick=editDayType;
  if($("copyDay"))$("copyDay").onclick=()=>copyDiary(past);
  document.querySelectorAll("[data-meal]").forEach(b=>b.onclick=()=>chooseFor(b.dataset.meal));
  document.querySelectorAll("[data-quick]").forEach(b=>b.onclick=()=>{const pick=picks[+b.dataset.quick];pickFood(pick.food,null,pick.portion);});
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{const i=+b.dataset.edit;if(d.entries[i].kind==="macros")return recordMacros(i);pickFood(foodForEntry(d.entries[i]),i);});
}
function foodSummary(f){return fmt(f.n.kcal,0)+" 千卡 / "+fmt(f.amount)+" "+esc(f.unit);}
function recentEntries(){
  // Older diaries only have meal dates and insertion order. Stable ties preserve that order.
  const lastUse=new Map();
  for(const day of Object.keys(state.days).sort().reverse()){
    const entries=state.days[day].entries||[];
    for(let i=entries.length-1;i>=0;i--){
      if(entries[i].kind==="macros")continue;
      const entry=entries[i],prior=lastUse.get(entry.foodId);
      if(!prior || (entry.loggedAt||0)>(prior.loggedAt||0))lastUse.set(entry.foodId,entry);
    }
  }
  return new Map([...lastUse].sort((a,b)=>(b[1].loggedAt||0)-(a[1].loggedAt||0)));
}
function foodsForScope(scope){
  let foods=localFoods;
  if(scope==="all")foods=catalog;
  if(scope==="custom")foods=state.custom;
  if(scope==="favorites")foods=(state.favoriteIds||[]).map(id=>lookup.get(id)).filter(Boolean);
  if(!foods.length)return [];
  const recent=[...recentEntries().keys()];
  if(!recent.length)return foods;
  const allowed=new Set(foods.map(f=>f.id));
  const ids=new Set(recent.filter(id=>allowed.has(id)));
  return [...ids].map(id=>lookup.get(id)).concat(foods.filter(f=>!ids.has(f.id)));
}
function favoriteButton(food,detail=false){
  const on=state.favoriteIds?.includes(food.id) || false;
  const action=on?"取消收藏":"收藏";
  return '<button type="button" class="favorite'+(detail?' favorite-detail':'')+'" data-favorite="'+esc(food.id)+'" aria-label="'+action+' '+esc(food.name)+'" aria-pressed="'+on+'">'+
    '<span aria-hidden="true">'+(on?'★':'☆')+'</span>'+(detail?'<span class="favorite-label">'+(on?'已收藏':'收藏')+'</span>':'')+'</button>';
}
function toggleFavorite(food){
  const favorites=state.favoriteIds||[],wasFavorite=favorites.includes(food.id);
  change(()=>{state.favoriteIds=wasFavorite?favorites.filter(id=>id!==food.id):[food.id,...favorites];});
  if(page==="foods" && state.catalogScope==="favorites"){
    renderFoods(Math.max(24,$("results").querySelectorAll(".foodrow").length));
  }
  for(const button of document.querySelectorAll("[data-favorite]")){
    if(button.dataset.favorite!==food.id)continue;
    button.setAttribute("aria-pressed",String(!wasFavorite));
    button.setAttribute("aria-label",(wasFavorite?"收藏 ":"取消收藏 ")+food.name);
    button.firstElementChild.textContent=wasFavorite?"☆":"★";
    const label=button.querySelector(".favorite-label");
    if(label)label.textContent=wasFavorite?"收藏":"已收藏";
  }
  toast(wasFavorite?"已取消收藏":"已加入我的收藏");
}
function foodRows(list,withFavorites=false){
  return list.map(f=>{
    const row='<button class="foodrow" data-food="'+esc(f.id)+'">'+foodArt(f)+'<span class="foodtext"><strong>'+esc(f.name)+'</strong><small>'+foodSummary(f)+'<span class="source-text"> · '+esc(f.source)+'</span></small></span><em>›</em></button>';
    return withFavorites?'<div class="food-result">'+row+favoriteButton(f)+'</div>':row;
  }).join("");
}
function renderFoods(limit=24){
  const scope=state.catalogScope||"local";
  const visible=foodsForScope(scope);
  $("main").innerHTML='<div class="head"><h1>'+(foodContext==="plan"?"选择配餐食物":foodContext?"记录"+mealNames[foodContext]:"食物库")+'</h1>'+(foodContext?'<button id="exitChoice" class="text-action">'+icon("prev",16)+(foodContext==="plan"?"回到配餐":"回到日记")+'</button>':'<small>'+fmt(visible.length,0)+' 项</small>')+'</div><div class="panel foodsearch"><form id="searchForm" class="search">'+icon("find",19)+'<input id="query" type="search" placeholder="搜索名称、品牌或食材" aria-label="食物名称" maxlength="140" value="'+esc(query)+'"><button class="primary">查找</button></form><div id="searchTags"></div></div><div class="food-tools"><button id="unlisted">'+icon("spark",18)+'联网查询</button><button id="photo">'+icon("camera",18)+'照片识别</button><button id="manual">'+icon("plus",18)+'自建食物</button></div><div class="spread section"><h2 id="resultsTitle"></h2><select id="sourceScope" aria-label="食物库范围"><option value="local">中文优先库</option><option value="all">含国际库</option><option value="custom">自建库</option><option value="favorites">我的收藏</option></select></div><div class="panel" id="results"></div><button id="moreFoods" class="wide minor">显示更多食物</button>';
  if($("exitChoice"))$("exitChoice").onclick=()=>go(foodContext==="plan"?"plan":"today");
  $("sourceScope").value=scope;
  function setScope(value){
    change(()=>{state.catalogScope=value;});
    renderFoods();
  }
  $("sourceScope").onchange=e=>setScope(e.target.value);
  const update=()=>{
    query=$("query").value;
    const hits=query.trim()?findFoods(visible,query,limit+1):visible.slice(0,limit+1);
    $("moreFoods").hidden=hits.length<=limit;
    const titles={custom:"自建与识别保存",favorites:"已收藏食物"};
    $("resultsTitle").textContent=query.trim()?"本机匹配":titles[scope]||"最近记录与常用";
    let empty="当前范围内没有匹配的食物。";
    if(!visible.length && scope==="favorites")empty="点食物旁的 ☆，就能在这里找到它。";
    if(!visible.length && scope==="custom")empty="自建食物和识别后保存的食物会出现在这里。";
    const restricted=scope==="favorites" || scope==="custom";
    const canExpand=restricted && query.trim() && !hits.length;
    $("results").innerHTML=foodRows(hits.slice(0,limit),true)||'<p class="empty">'+empty+'</p>'+
      (canExpand?'<button class="wide soft" id="searchAll">在全部食物中查找</button>':'');
    if(canExpand)$("searchAll").onclick=()=>setScope("all");
  };
  const selected=tagList().includes(query)?[query]:[];
  const redrawTags=tagPicker($("searchTags"),selected,(tags,action,name)=>{
    if(action==="create")return;
    if(action==="select")$("query").value=tags.includes(name)?"":name;
    if(action==="delete" && $("query").value===name)$("query").value="";
    tags.splice(0,tags.length,...(tagList().includes($("query").value)?[$("query").value]:[]));
    limit=24;update();
  });
  $("query").oninput=()=>{limit=24;selected.splice(0,selected.length,...(tagList().includes($("query").value)?[$("query").value]:[]));redrawTags();update();};$("moreFoods").onclick=()=>{limit+=40;update();};update();
  $("searchForm").onsubmit=e=>{e.preventDefault();update();$("query").blur();if(scope!=="favorites" && scope!=="custom" && query.trim() && Object.keys(providerNames).some(allowsProvider) && !findFoods(visible,query,1).length)aiDialog(query.trim());};
  $("unlisted").onclick=()=>aiDialog(query.trim());$("manual").onclick=()=>foodEditor({name:query.trim()});$("photo").onclick=choosePhoto;
  $("results").onclick=e=>{
    const star=e.target.closest("[data-favorite]");
    if(star)return toggleFavorite(lookup.get(star.dataset.favorite));
    const row=e.target.closest("[data-food]");
    if(row)pickFood(lookup.get(row.dataset.food));
  };
}
function foodForEntry(entry) {
  if(entry.basis)return {...entry.basis,id:entry.foodId,name:entry.name,source:"饮食记录",desc:"按记入时的营养表和包装换算。"};
  const current = lookup.get(entry.foodId);
  if (current) return {...current, name:entry.name};
  const basis = {amount:entry.qty, unit:entry.unit, n:entry.n, units:{}};
  return {...basis, id:entry.foodId, name:entry.name, source:"饮食记录", desc:"按记入时的营养数据换算。"};
}
function renameCustomFood(food) {
  dialog("修改食物名称", '<form id="renameForm"><label>食物名称<input id="newName" maxlength="140" required></label><div class="actions"><button type="button" id="backFood">返回</button><button class="primary">保存名称</button></div></form>');
  const input=$("newName");
  input.value=food.name;
  input.focus();
  input.select();
  $("backFood").onclick=()=>pickFood(food);
  $("renameForm").onsubmit=e=>{
    e.preventDefault();
    const name=input.value.trim();
    if (!name) return toast("请输入食物名称");
    change(()=>{food.name=name;});
    searchIndex.delete(food);
    for(const c of basket)if(c.food.id===food.id)c.food.name=name;
    render();
    pickFood(food);
    toast("食物已改名");
  };
}
function removeCustomFood(food) {
  dialog("删除自建食物", '<p>从食物库删除「'+esc(food.name)+'」？</p><p class="help">以前记入日记的名称、份量和营养值会保留。</p><div class="actions"><button id="keepFood">取消</button><button class="danger" id="confirmFoodDelete">删除食物</button></div>');
  $("keepFood").onclick=()=>pickFood(food);
  $("confirmFoodDelete").onclick=()=>{
    change(()=>{
      const basis={amount:food.amount,unit:food.unit,n:food.n,units:food.units};
      for (const day of Object.values(state.days))
        for (const entry of day.entries)
          if(entry.foodId===food.id && !entry.basis)entry.basis=basis;
      state.custom=state.custom.filter(item=>item.id!==food.id);
      if(state.favoriteIds)state.favoriteIds=state.favoriteIds.filter(id=>id!==food.id);
      if(state.foodPacks)delete state.foodPacks[food.id];
    });
    basket=basket.filter(candidate=>candidate.food.id!==food.id);
    refreshCatalog();
    closeSheet();
    render();
    toast("已从食物库删除");
  };
}
function opts(f,current){return (f.pack?[f.pack.unit]:[f.unit,...Object.keys(f.units).filter(k=>k!==f.unit)]).map(u=>'<option '+(current===u?"selected":"")+' value="'+esc(u)+'">'+esc(u)+'</option>').join("");}
function defaultQty(f){return f.unit==="g" || f.unit==="ml"?100:1;}
function pickFood(f,index=null,portion=null){
  if(!f)return;
  const original=f,entry=index===null?null:viewDay().entries[index];
  if(!entry)f=packedFood(f);
  const planning=!entry && foodContext==="plan";
  const meal=entry?(entry.meal||"unknown"):(planning?planMeal:foodContext)||usualMeal();
  const previous=entry||portion;
  const qty=previous?previous.qty:f.pack?1:defaultQty(f);
  dialog(f.name,`<p class="sub">${esc(f.source)}${state.foodEdits?.[f.id]&&!entry?" · 本机已编辑":""}</p>
    ${f.desc?`<p class="help">${esc(f.desc)}</p>`:""}
    <div class="basis-info"><b>每 ${fmt(f.amount)} ${esc(f.unit)}</b>${keys.map(k=>`<span>${LABEL[k]} ${fmt(f.n[k],k==="kcal"?0:1)} ${unitFor(k)}</span>`).join("")}</div>
    <div class="grid2"><label>${planning?"最多可用":"食用数量"}<input id="qty" type="number" inputmode="decimal" min="0.01" max="100000" step="any" value="${qty}"></label>
    <label>单位<select id="unit">${opts(f,previous?.unit||f.pack?.unit||f.unit)}</select></label></div>
    <div id="amountChoices"></div><p class="help" id="equiv"></p>
    ${mealPicker(meal)}
    <div id="preview" aria-live="polite"></div>
    <div class="actions pick-actions${planning?" planning":""}">
      <button id="add" class="${planning?"":"primary"}">${entry?"保存调整":"记入 "+date.slice(5)}</button>
      <button id="alternate" class="${entry?"danger":planning?"primary":""}">${entry?"删除此记录":"加入配餐"}</button>
    </div>`);
  if(lookup.has(f.id)){
    const food=lookup.get(f.id);
    const source=$("sheetBody").querySelector(".sub");
    source.classList.add("food-source");
    source.insertAdjacentHTML("beforeend",favoriteButton(food,true));
    source.querySelector(".favorite").onclick=()=>toggleFavorite(food);
  }
  if(!entry){
    $("sheetBody").insertAdjacentHTML("beforeend",'<div class="actions space"><button class="minor" id="editNutrition">编辑食物数据</button><button class="minor" id="editPack">食用包装'+(f.pack?' · 每'+esc(f.pack.unit)+' '+fmt(f.pack.size)+' '+esc(f.unit):'')+'</button></div>');
    $("editNutrition").onclick=()=>foodEditor(original,"",original);
    $("editPack").onclick=()=>configurePack(original);
  }
  if(!entry && state.custom.some(item=>item.id===f.id)){
    $("sheetBody").insertAdjacentHTML("beforeend", '<div class="actions space"><button id="renameFood" class="minor">改名</button><button id="editTags" class="minor">编辑标签</button><button id="removeFood" class="minor danger">删除自建食物</button></div>');
    $("renameFood").onclick=()=>renameCustomFood(original);
    $("removeFood").onclick=()=>removeCustomFood(original);
    $("editTags").onclick=()=>editFoodTags(original);
  }
  $("qty").min=f.pack?"1":"0.01";
  $("qty").step=f.pack?"1":"any";
function quantities(){
    const unit=$("unit").value;
    const steps=["g","ml"].includes(unit)?[50,100,150,200,250]:f.pack||wholeForPlan(f,unit)?[1,2,3,4]:[0.5,1,1.5,2];
    $("amountChoices").innerHTML=steps.map(n=>`<button data-qty="${n}" type="button">${n}${esc(unit.length<=2?unit:"")}</button>`).join("");
    $("amountChoices").onclick=e=>{
      const button=e.target.closest("[data-qty]");if(!button)return;
      $("qty").value=button.dataset.qty;update();
    };
  }
  function update(){
    const q=+$("qty").value,u=$("unit").value,ok=q>0&&q<=100000&&(!f.pack||Number.isInteger(q));
    const planOk=ok&&(!wholeForPlan(f,u)||Number.isInteger(q)),factor=f.units[u];
    $("equiv").textContent=u===f.unit?"":factor<0.05?"1 "+f.unit+" ≈ "+fmt(1/factor,1)+" "+u:"1 "+u+" = "+fmt(factor,3)+" "+f.unit;
    $("preview").innerHTML=ok?nutrients(amountOf(f,q,u)):(f.pack?"整包装数量须为正整数。":"请输入有效的食用数量。");
    if(ok && !planOk && !entry)$("preview").append("配餐按整"+u+"计算");
    $("add").disabled=!ok;$("alternate").disabled=!entry&&!planOk;
    for(const b of $("amountChoices").children)b.setAttribute("aria-pressed",+b.dataset.qty===q);
  }
  $("qty").oninput=update;
  $("unit").onchange=()=>{$("qty").value=["g","ml"].includes($("unit").value)?100:1;quantities();update();};
  quantities();update();
  $("add").onclick=()=>{
    const e=logEntry(f,+$("qty").value,$("unit").value,$("meal").value);
    updateDiary(entry?"记录已更新":"已记入饮食日记",entries=>{
      if(entry)entries[index]={...entry,meal:e.meal,qty:e.qty,unit:e.unit,n:e.n};
      else entries.push({...e,loggedAt:Date.now()});
    });
  };
  $("alternate").onclick=()=>{
    if(entry){updateDiary("已删除这条记录",entries=>entries.splice(index,1));return;}
    const unit=$("unit").value,max=+$("qty").value;
    const candidate={food:f,unit,max,step:portionStep(f,unit,max)};
    const exists=basket.some(v=>v.food.id===f.id);
    basket=basket.filter(v=>v.food.id!==f.id).concat(candidate);
    if(planning || !planMeal)planMeal=$("meal").value;
    go("plan");toast(exists?"已更新这项食物的上限":"已加入配餐，数量为可用上限");
  };
}
function nutrients(values,remaining=false){
  return `<div class="nutrients">${keys.map(k=>{
    const value=values[k],status=remaining?(value<0?"超出":"还差"):"";
    return `<div><small class="${remaining&&value<0?"over":""}">${LABEL[k]}${status}</small><b>${fmt(Math.abs(value),k==="kcal"?0:1)} <em>${unitFor(k)}</em></b></div>`;
  }).join("")}</div>`;
}
function renderPlan(){
  const r=remain(),target=viewDay().target;
  const list=propose(basket,r,target), planned=basket.map((c,i)=>list[i]?logEntry(c.food,list[i],c.unit):null).filter(Boolean);
  const total=sumEntries(planned);
  const choose=`<button id="choose" class="${basket.length?"minor":"primary"}">${icon("plus",17)}选择食物</button>`;
  const options=basket.map((c,i)=>`<div class="entry candidate">
    <div><strong title="${esc(c.food.name)}">${esc(c.food.name)}</strong><small>最多 ${fmt(c.max)} ${esc(c.unit)}</small></div>
    <div class="row"><button class="minor" data-limit="${i}">改上限</button>
    <button class="minor" aria-label="移除" data-remove="${i}">${icon("close",15)}</button></div></div>`).join("");
  const suggestions=planned.map(e=>`<div class="entry"><b>${esc(e.name)}</b>
    <strong class="counter">${fmt(e.qty)} ${esc(e.unit)}</strong></div>`).join("");
  const emptyPlan=r.kcal<=0?"当天热量已达到目标。":"在当前上限和份量步长下，没有更接近目标的组合。";
  $("main").innerHTML=`<div class="head"><h1>配餐</h1><span class="tag">${typeName[viewDay().type]}</span></div>
    <div class="panel plan-gaps"><h3>当天差额</h3>${nutrients(r,true)}</div>
    <div class="plan-columns"><div><div class="spread section"><h2>可用食物</h2>${basket.length?choose:""}</div>
    <div class="panel">${options||`<div class="plan-start">${mini("lunch")}<b>用手边的食物配一餐</b>
    <p>选择食物和最多可用的份量，查看建议搭配。</p>${choose}</div>`}</div></div>
    ${basket.length?`<div><div class="section"><h2>建议吃法</h2></div><div class="panel">
      ${suggestions?`${suggestions}<p class="summaryline">合计 ${line(total)}</p>
      <p class="help">吃完后 · ${keys.map(k=>LABEL[k]+" "+gap(r[k]-total[k],k)).join(" · ")}</p>
      ${mealPicker(planMeal||usualMeal(),"planMeal")}<button class="wide primary" id="takePlan">按这个份量记入当天</button>`:
      `<p class="empty">${emptyPlan}</p>`}</div></div>`:""}</div>`;
  $("choose").onclick=()=>chooseFor("plan");
  if($("planMeal"))$("planMeal").onchange=e=>{planMeal=e.target.value;};
  document.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{basket.splice(+b.dataset.remove,1);if(!basket.length)planMeal=null;renderPlan();});
  document.querySelectorAll("[data-limit]").forEach(b=>b.onclick=()=>{const c=basket[+b.dataset.limit],whole=wholeForPlan(c.food,c.unit);dialog("本次可用量",'<p>'+esc(c.food.name)+'</p><label>最多可吃（'+esc(c.unit)+'）<input id="max" type="number" min="'+(whole?"1":"0.01")+'" step="'+(whole?"1":"any")+'" value="'+c.max+'"></label><button class="primary wide" id="setMax">更新建议</button>');$("setMax").onclick=()=>{const n=+$("max").value;if(!(n>0&&n<=100000))return toast("请填写有效的可用量");if(whole&&!Number.isInteger(n))return toast("请填写整数"+c.unit);c.max=n;c.step=portionStep(c.food,c.unit,n);closeSheet();renderPlan();};});
  if($("takePlan"))$("takePlan").onclick=()=>{
    const meal=$("planMeal").value,used=basket;
    updateDiary("配餐已记入当天",entries=>entries.push(...planned.map(e=>({...e,meal,loggedAt:Date.now()}))),
      ()=>{basket=used;planMeal=meal;});
    basket=[];planMeal=null;
  };
}
async function boot(){
  try{const response=await fetch("foods.json");if(!response.ok)throw Error("无法读取内置食物库");base=await response.json();installedVersion=await readBundledVersion();state=startState();refreshCatalog();render();refreshUpdateBanner();checkUpdate();}
  catch(e){$("main").textContent="打开失败："+e.message;}
}
