"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const today=()=>dateKey(new Date());
const native=window.FoodDevice;
const navItems=[["today","◴","日记"],["foods","⌕","食物库"],["plan","≋","配餐"],["history","∿","记录"],["settings","⚙","设置"]];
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
function diaryEntries(entries){
  return mealGroups(entries).map(({name,items,kcal})=>'<section class="meal-group"><div class="spread meal-head"><h3>'+name+'</h3>'+
    (kcal===undefined?'':'<small>本餐共 '+fmt(kcal,0)+' 千卡</small>')+'</div>'+
    items.map(({e,i})=>'<div class="entry"><div><strong>'+esc(e.name)+'</strong><br><small>'+fmt(e.qty)+' '+esc(e.unit)+' · '+fmt(e.n.kcal,0)+' 千卡</small></div><button class="minor" data-edit="'+i+'">调整</button></div>').join("")+'</section>').join("");
}
function toast(message){$("toast").textContent=message;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,3500);}
function dialog(title,html){
  $("sheetTitle").textContent=title;$("sheetBody").innerHTML=html;$("overlay").hidden=false;
  document.body.style.overflow="hidden";document.querySelector(".sheet").scrollTop=0;
}
let modalVersion=0;
function closeSheet(){stopCamera();modalVersion++;$("overlay").hidden=true;document.body.style.overflow="";$("sheetBody").innerHTML="";$("sheetBody").onclick=null;}
$("close").onclick=closeSheet;
$("overlay").onclick=e=>{if(e.target===$("overlay"))closeSheet();};
function go(p){closeSheet();page=p;render();window.scrollTo(0,0);}
window.goBack=()=>{if(!$("overlay").hidden){closeSheet();return true;}if(page!=="today"){go("today");return true;}return false;};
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
function gap(x,k){return (x<-.049?"超出 ":"还差 ")+fmt(Math.abs(x),k==="kcal"?0:1)+" "+unitFor(k);}
function render(){
  applyTheme();
  $("date").value=date;
  $("nav").innerHTML=navItems.map(([id,icon,label])=>'<button data-page="'+id+'" class="'+(page===id?"active":"")+'" aria-current="'+(page===id?"page":"false")+'"><span class="icon" aria-hidden="true">'+icon+'</span>'+label+'</button>').join("");
  if(page==="today")renderToday();
  if(page==="foods")renderFoods();
  if(page==="plan")renderPlan();
  if(page==="settings")renderSettings();
  if(page==="history")renderHistory();
}
$("nav").onclick=e=>{const p=e.target.closest("[data-page]");if(p)go(p.dataset.page);};
$("date").onchange=()=>{if(!$("date").value){$("date").value=date;return;}date=$("date").value;basket=[];closeSheet();render();};
let lastToday=today();
function rollover(){const now=today();if(now!==lastToday){if(date===lastToday){date=now;basket=[];closeSheet();if(state)render();}lastToday=now;}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)rollover();});
setInterval(rollover,60000);
function logEntry(f,qty,unit,meal){return {...(f.pack?{basis:{amount:f.amount,unit:f.unit,units:f.units,n:f.n,pack:f.pack}}:{}),meal,id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random(),foodId:f.id,name:f.name,qty,unit,n:amountOf(f,qty,unit)};}
function renderToday(){
  const d=viewDay(),sum=sumEntries(d.entries),r=remain(),isToday=date===today();
  $("main").innerHTML='<div class="head"><h1>'+(isToday?"今日饮食":"饮食记录")+'</h1><button id="dayType" class="switchday">'+typeName[d.type]+' ⌄</button></div>'+
    '<section class="hero"><div class="spread"><strong>'+(r.kcal<0?"热量已超出":"剩余热量")+'</strong>'+intakeBadge(sum.kcal,d.target.kcal,"热量")+'</div><div class="space"><b class="big">'+fmt(Math.abs(r.kcal),0)+'</b><span>千卡</span></div>'+meter(sum.kcal,d.target.kcal,"#d3e98f")+'<div class="spread"><small>已摄入 '+fmt(sum.kcal,0)+'</small><small>目标 '+fmt(d.target.kcal,0)+' 千卡</small></div></section>'+
    '<div class="macrogrid">'+["carb","protein","fat"].map((k,i)=>'<section class="macro">'+intakeBadge(sum[k],d.target[k],LABEL[k])+'<strong>'+fmt(sum[k])+' <small>g</small></strong>'+meter(sum[k],d.target[k],["#08748d","#a95616","#8855a5"][i])+'<small class="'+(r[k]<0?"over":"")+'">'+gap(r[k],k)+'</small><br><small>目标 '+fmt(d.target[k])+' g</small></section>').join("")+'</div>'+
    '<div class="actions space"><button class="primary" id="record">＋ 记录食物</button><button id="photo">照片识别</button></div>'+
    '<div class="spread section"><h2>已吃食物</h2><small>'+d.entries.length+' 条记录</small></div><div class="panel">'+(d.entries.length?diaryEntries(d.entries):'<p class="empty">记下第一样食物，就能看到当天还差多少。</p>')+'</div><button class="wide soft" id="planNow">去配餐 →</button>';
  $("record").onclick=()=>{query="";go("foods");};$("photo").onclick=()=>choosePhoto();$("planNow").onclick=()=>go("plan");
  $("dayType").onclick=editDayType;
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{const i=+b.dataset.edit;const entry=d.entries[i];pickFood(foodForEntry(entry),i);});
}
function foodSummary(f){return fmt(f.n.kcal,0)+" 千卡 / "+fmt(f.amount)+" "+esc(f.unit);}
function foodsForScope(scope){
  let foods=localFoods;
  if(scope==="all")foods=catalog;
  if(scope==="custom")foods=state.custom;
  if(scope==="favorites")foods=(state.favoriteIds||[]).map(id=>lookup.get(id)).filter(Boolean);
  if(!foods.length)return [];
  // Older diaries only have meal dates and insertion order. Stable ties preserve that order.
  const lastUse=new Map();
  for(const day of Object.keys(state.days).sort().reverse()){
    const entries=state.days[day].entries||[];
    for(let i=entries.length-1;i>=0;i--){
      const {foodId,loggedAt=0}=entries[i];
      if(!lastUse.has(foodId) || loggedAt>lastUse.get(foodId))lastUse.set(foodId,loggedAt);
    }
  }
  if(!lastUse.size)return foods;
  const allowed=new Set(foods.map(f=>f.id));
  const recent=[...lastUse].filter(([id])=>allowed.has(id)).sort((a,b)=>b[1]-a[1]);
  return recent.map(([id])=>lookup.get(id)).concat(foods.filter(f=>!lastUse.has(f.id)));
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
    const row='<button class="foodrow" data-food="'+esc(f.id)+'"><span class="foodtext"><strong>'+esc(f.name)+'</strong><small>'+foodSummary(f)+' · '+esc(f.source)+'</small></span><em>›</em></button>';
    return withFavorites?'<div class="food-result">'+row+favoriteButton(f)+'</div>':row;
  }).join("");
}
function renderFoods(limit=24){
  const scope=state.catalogScope||"local";
  const visible=foodsForScope(scope);
  $("main").innerHTML='<div class="head"><h1>食物库</h1><small>'+fmt(visible.length,0)+' 项</small></div><div class="panel foodsearch"><form id="searchForm" class="search"><input id="query" type="search" placeholder="搜索名称、品牌或食材" aria-label="食物名称" maxlength="140" value="'+esc(query)+'"><button class="primary">查找</button></form><div id="searchTags"></div></div><div class="food-tools"><button id="unlisted">联网查询</button><button id="photo">照片识别</button><button id="manual">自建食物</button></div><div class="spread section"><h2 id="resultsTitle"></h2><select id="sourceScope" aria-label="食物库范围"><option value="local">中文优先库</option><option value="all">含国际库</option><option value="custom">自建库</option><option value="favorites">我的收藏</option></select></div><div class="panel" id="results"></div><button id="moreFoods" class="wide minor">显示更多食物</button>';
  $("sourceScope").value=scope;
  $("sourceScope").onchange=e=>{
    change(()=>{state.catalogScope=e.target.value;});
    renderFoods();
  };
  const update=()=>{
    query=$("query").value;
    const hits=query.trim()?findFoods(visible,query,limit+1):visible.slice(0,limit+1);
    $("moreFoods").hidden=hits.length<=limit;
    const titles={custom:"自建与识别保存",favorites:"已收藏食物"};
    $("resultsTitle").textContent=query.trim()?"本机匹配":titles[scope]||"最近记录与常用";
    let empty="当前范围内没有匹配的食物。";
    if(!visible.length && scope==="favorites")empty="点食物旁的 ☆，就能在这里找到它。";
    if(!visible.length && scope==="custom")empty="自建食物和识别后保存的食物会出现在这里。";
    $("results").innerHTML=foodRows(hits.slice(0,limit),true)||'<p class="empty">'+empty+'</p>';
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
function pickFood(f,index=null){
  if(!f)return;
  const original=f,entry=index===null?null:viewDay().entries[index];
  if(!entry)f=packedFood(f);
  dialog(f.name,'<p class="sub">'+esc(f.source)+(state.foodEdits?.[f.id]&&!entry?' · 本机已编辑':'')+'</p><p class="help">'+esc(f.desc)+'</p><div class="panel"><b>每 '+fmt(f.amount)+' '+esc(f.unit)+'</b><p class="summaryline">'+line(f.n)+'</p></div><div class="grid2"><label>食用数量<input id="qty" type="number" min="0.01" max="100000" step="any" value="'+(entry?entry.qty:f.pack?1:defaultQty(f))+'"></label><label>单位<select id="unit">'+opts(f,entry?.unit||f.pack?.unit||f.unit)+'</select></label></div>'+mealPicker(entry?(entry.meal||"unknown"):usualMeal())+'<p class="help" id="equiv"></p><p class="summaryline" id="preview"></p><div class="actions"><button id="add" class="primary">'+(entry?"保存调整":"记入 "+date.slice(5))+'</button><button id="alternate" class="'+(entry?"danger":"")+'">'+(entry?"删除此记录":"加入配餐")+'</button></div>');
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
  const update=()=>{const q=+$("qty").value,u=$("unit").value,ok=q>0&&q<=100000&&(!f.pack||Number.isInteger(q));const planOk=ok&&(!wholeForPlan(f,u)||Number.isInteger(q));const factor=f.units[u];$("equiv").textContent=u===f.unit?"":factor<0.05?"1 "+f.unit+" ≈ "+fmt(1/factor,1)+" "+u:"1 "+u+" = "+fmt(factor,3)+" "+f.unit;$("preview").textContent=ok?line(amountOf(f,q,u)):(f.pack?"整包装数量须为正整数。":"请输入大于 0 的食用数量。");if(ok && !planOk && !entry)$("preview").textContent+=" · 配餐按整"+u+"计算";$("add").disabled=!ok;$("alternate").disabled=!entry&&!planOk;};
  $("qty").oninput=update;$("unit").onchange=()=>{$("qty").value=["g","ml"].includes($("unit").value)?100:1;update();};update();
  $("add").onclick=()=>{const e=logEntry(f,+$("qty").value,$("unit").value,$("meal").value);change(()=>{const d=ensureDay();if(entry)d.entries[index]={...entry,meal:e.meal,qty:e.qty,unit:e.unit,n:e.n};else d.entries.push({...e,loggedAt:Date.now()});});go("today");toast(entry?"记录已更新":"已记入饮食日记");};
  $("alternate").onclick=()=>{if(entry){change(()=>ensureDay().entries.splice(index,1));go("today");toast("已删除这条记录");}else{const u=$("unit").value;const max=+$("qty").value;const c={food:f,unit:u,max,step:portionStep(f,u,max)};basket=basket.filter(v=>v.food.id!==f.id).concat(c);go("plan");toast("已加入配餐，数量作为本次可用上限");}};
}
function renderPlan(){
  const r=remain(),target=viewDay().target;
  const list=propose(basket,r,target), planned=basket.map((c,i)=>list[i]?logEntry(c.food,list[i],c.unit):null).filter(Boolean);
  const total=sumEntries(planned);
  $("main").innerHTML='<div class="head"><h1>配餐</h1><span class="tag">'+typeName[viewDay().type]+'</span></div><div class="panel"><h3>当天差额</h3><p class="summaryline">'+keys.map(k=>LABEL[k]+" "+gap(r[k],k)).join(" · ")+'</p></div><div class="spread section"><h2>可用食物</h2><button id="choose" class="minor">＋ 选择食物</button></div><div class="panel">'+(basket.length?basket.map((c,i)=>'<div class="entry candidate"><div><strong title="'+esc(c.food.name)+'">'+esc(c.food.name)+'</strong><small>最多 '+fmt(c.max)+' '+esc(c.unit)+'</small></div><div class="row"><button class="minor" data-limit="'+i+'">改上限</button><button class="minor" aria-label="移除" data-remove="'+i+'">×</button></div></div>').join(""):'<p class="empty">还没有选择食物。</p>')+'</div>'+
    (basket.length?'<div class="section"><h2>建议吃法</h2></div><div class="panel">'+(planned.length?planned.map(e=>'<div class="entry"><b>'+esc(e.name)+'</b><strong class="counter">'+fmt(e.qty)+' '+esc(e.unit)+'</strong></div>').join("")+'<p class="summaryline">合计 '+line(total)+'</p><p class="help">吃完后 · '+keys.map(k=>LABEL[k]+" "+gap(r[k]-total[k],k)).join(" · ")+'</p>'+mealPicker(usualMeal(),"planMeal")+'<button class="wide primary" id="takePlan">按这个份量记入当天</button>':'<p class="empty">'+(r.kcal<=0?"当天热量已达到目标。":"在当前上限和份量步长下，没有更接近目标的组合。")+'</p>')+'</div>':'');
  $("choose").onclick=()=>{query="";go("foods");};
  document.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{basket.splice(+b.dataset.remove,1);renderPlan();});
  document.querySelectorAll("[data-limit]").forEach(b=>b.onclick=()=>{const c=basket[+b.dataset.limit],whole=wholeForPlan(c.food,c.unit);dialog("本次可用量",'<p>'+esc(c.food.name)+'</p><label>最多可吃（'+esc(c.unit)+'）<input id="max" type="number" min="'+(whole?"1":"0.01")+'" step="'+(whole?"1":"any")+'" value="'+c.max+'"></label><button class="primary wide" id="setMax">更新建议</button>');$("setMax").onclick=()=>{const n=+$("max").value;if(!(n>0&&n<=100000))return toast("请填写有效的可用量");if(whole&&!Number.isInteger(n))return toast("请填写整数"+c.unit);c.max=n;c.step=portionStep(c.food,c.unit,n);closeSheet();renderPlan();};});
  if($("takePlan"))$("takePlan").onclick=()=>{change(()=>ensureDay().entries.push(...planned.map(e=>({...e,meal:$("planMeal").value,loggedAt:Date.now()}))));basket=[];go("today");toast("配餐已记入当天");};
}
async function boot(){
  try{const response=await fetch("foods.json");if(!response.ok)throw Error("无法读取内置食物库");base=await response.json();installedVersion=await readBundledVersion();state=startState();refreshCatalog();render();refreshUpdateBanner();checkUpdate();}
  catch(e){$("main").textContent="打开失败："+e.message;}
}
