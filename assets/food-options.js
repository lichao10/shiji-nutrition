"use strict";
const starterTags=["米饭","牛奶","鸡蛋","外卖","奶茶","早餐"];
function tagList(){return state.foodTags||starterTags;}
function tagPicker(host,selection,onSelect){
  let timer=0,origin=null;
  function render(){
    clearTimeout(timer);
    host.innerHTML='<div class="chips food-tags">'+tagList().map(name=>'<button type="button" data-tag="'+esc(name)+'" aria-pressed="'+selection.includes(name)+'">'+esc(name)+'</button>').join("")+
      '<button type="button" class="tag-add" aria-label="添加标签">＋</button></div><div class="tag-edit"></div>';
  }
  const edit=()=>host.querySelector(".tag-edit");
  function removePrompt(name){
    clearTimeout(timer);
    edit().innerHTML='<span>删除「'+esc(name)+'」标签？</span><button type="button" class="minor" data-no>取消</button><button type="button" class="minor danger" data-yes>删除</button>';
    edit().querySelector("[data-no]").onclick=render;
    edit().querySelector("[data-yes]").onclick=()=>{
      change(()=>{
        state.foodTags=tagList().filter(tag=>tag!==name);
        for(const f of state.custom){
          if(f.tags?.includes(name)){f.tags=f.tags.filter(tag=>tag!==name);searchIndex.delete(f);}
        }
      });
      const i=selection.indexOf(name);if(i>=0)selection.splice(i,1);
      render();onSelect(selection,"delete",name);
    };
  }
  function addPrompt(){
    edit().innerHTML='<label>新标签<input maxlength="24" placeholder="例如：健身早餐"></label><button type="button" class="minor" data-save>添加</button><button type="button" class="minor" data-no>取消</button>';
    const input=edit().querySelector("input");input.focus();
    const add=()=>{
      const name=input.value.trim();
      if(!name)return toast("请输入标签名称");
      if(tagList().some(tag=>searchable(tag)===searchable(name)))return toast("标签已存在");
      change(()=>{state.foodTags=tagList().concat(name);});
      render();onSelect(selection,"create",name);
    };
    edit().querySelector("[data-save]").onclick=add;
    edit().querySelector("[data-no]").onclick=render;
    input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();add();}};
  }
  host.onclick=e=>{
    if(e.target.closest(".tag-add"))return addPrompt();
    const button=e.target.closest("[data-tag]");
    if(!button || edit().querySelector("[data-yes]"))return;
    onSelect(selection,"select",button.dataset.tag);render();
  };
  host.onpointerdown=e=>{
    const button=e.target.closest("[data-tag]");
    clearTimeout(timer);if(!button||e.button!==0)return;
    origin=[e.clientX,e.clientY];
    timer=setTimeout(()=>{if(host.isConnected)removePrompt(button.dataset.tag);},560);
  };
  host.onpointermove=e=>{if(origin && Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>10)clearTimeout(timer);};
  host.onpointerup=host.onpointercancel=host.onpointerleave=()=>{clearTimeout(timer);origin=null;};
  host.oncontextmenu=e=>{const b=e.target.closest("[data-tag]");if(b){e.preventDefault();removePrompt(b.dataset.tag);}};
  host.onkeydown=e=>{const b=e.target.closest("[data-tag]");if(b && ["Delete","Backspace"].includes(e.key)){e.preventDefault();removePrompt(b.dataset.tag);}};
  render();return render;
}
function editableTags(host,selected){
  tagPicker(host,selected,(tags,action,name)=>{
    if(action==="create" || action==="select"){
      const i=tags.indexOf(name);if(i<0)tags.push(name);else tags.splice(i,1);
      if(action==="create")editableTags(host,tags);
    }
  });
}
function editFoodTags(food){
  const tags=(food.tags||[]).slice();
  dialog("食物标签",'<p>'+esc(food.name)+'</p><div id="tagChoices"></div><button class="wide primary" id="saveTags">保存标签</button>');
  editableTags($("tagChoices"),tags);
  $("saveTags").onclick=()=>{
    change(()=>{food.tags=tags.filter(t=>tagList().includes(t));});searchIndex.delete(food);
    render();pickFood(food);toast("标签已保存");
  };
}
function packingFields(pack){
  return '<div class="packing"><label class="check-line"><input type="checkbox" id="wholePack" '+(pack?"checked":"")+'>按整包装食用</label><div id="packFields" class="grid2" '+(pack?"":"hidden")+'><label>包装单位<input id="packUnit" maxlength="20" value="'+esc(pack?.unit||"盒")+'"></label><label><span id="packLabel"></span><input type="number" id="packSize" step="any" min="0.001" max="100000" value="'+esc(pack?.size??"")+'" placeholder="例如 250"></label></div></div>';
}
function bindPacking(getUnit){
  function update(){
    $("packFields").hidden=!$("wholePack").checked;
    $("packLabel").textContent="每包装含量（"+getUnit()+"）";
  }
  $("wholePack").onchange=update;update();return update;
}
function readPack(baseUnit){
  if(!$("wholePack").checked)return null;
  const unit=normalizeUnit($("packUnit").value),size=Number($("packSize").value);
  if(!unit || ["g","ml","__proto__","constructor","prototype"].includes(unit))throw Error("请填写计数单位，例如盒、瓶或袋。");
  if(!(size>0 && size<=100000))throw Error("请填写每包装对应的基准单位数量。");
  if(unit===baseUnit && size!==1)throw Error("包装与基准单位相同时，每包装含量应填 1。");
  return {unit,size};
}
function packedFood(food){
  const pack=state.foodPacks?.[food.id];
  if(!pack)return food;
  const units={...food.units};
  if(pack.unit!==food.unit)units[pack.unit]=pack.size;
  return {...food,units,pack};
}
function configurePack(food){
  dialog("食用包装",'<p>'+esc(food.name)+' · 营养表按 '+fmt(food.amount)+' '+esc(food.unit)+'</p>'+packingFields(state.foodPacks?.[food.id])+'<p class="error" id="packError"></p><button id="savePack" class="wide primary">保存包装</button>');
  bindPacking(()=>food.unit);
  $("savePack").onclick=()=>{try{
    const pack=readPack(food.unit);
    change(()=>{if(!state.foodPacks)state.foodPacks={};if(pack)state.foodPacks[food.id]=pack;else delete state.foodPacks[food.id];});
    const hadCandidate=basket.some(c=>c.food.id===food.id);
    basket=basket.filter(c=>c.food.id!==food.id);render();pickFood(food);
    toast(hadCandidate?"包装已保存，请重新选择配餐上限":"包装已保存");
  }catch(e){$("packError").textContent=e.message;}};
}
function wholeForPlan(food,unit){
  return food.pack?.unit===unit || unit.endsWith("份") || ["盒","袋","包","瓶"].includes(unit);
}
function portionStep(food,unit,max){
  return wholeForPlan(food,unit)?1:Math.min(max,unit==="g"||unit==="ml"?5:.25);
}
