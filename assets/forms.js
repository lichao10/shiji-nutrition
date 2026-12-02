"use strict";
function numberInput(id,label,value,min,max){
  return '<label>'+esc(label)+'<input type="number" inputmode="decimal" required step="any" id="'+id+'" value="'+esc(value)+'" min="'+min+'" max="'+max+'"></label>';
}
function readNumber(id){
  const input=$(id);if(!input.value.trim() || !input.checkValidity() || !Number.isFinite(input.valueAsNumber)){input.reportValidity();throw Error("请核对「"+input.parentElement.firstChild.textContent+"」。");}return input.valueAsNumber;
}
function setTargets(targets){
  state.targets=clone(targets);
  const d=state.days[today()];if(d)d.target=clone(targets[d.type]);
}
const providerNames={openai:"GPT",deepseek:"DeepSeek"};
function apiSettings(){
  const rows=[];
  for(const [provider,name] of Object.entries(providerNames)){
    const slots=(native?.keyIds?.(provider)||"").split(",").filter(Boolean);
    for(const slot of slots){
      const active=native.activeId(provider)===slot;
      rows.push('<div class="entry key-row"><div><strong>'+name+'</strong><small>•••• '+esc(native.keyHint(slot))+'</small></div><div class="row">'+(active?'<span class="tag">使用中</span>':'<button class="minor" data-select-key="'+esc(slot)+'" data-provider="'+provider+'">使用</button>')+'<button class="minor danger" data-delete-key="'+esc(slot)+'">删除</button></div></div>');
    }
  }
  return '<section class="panel" id="apiPanel"><div class="spread"><h2>API 管理</h2><button class="minor" id="addKey">＋ 添加密钥</button></div>'+
    (rows.join("")||'<p class="empty">尚未添加密钥</p>')+'<p class="help">优先使用 GPT，失败时尝试 DeepSeek。</p></section>';
}
function setupApiSettings(){
  $("addKey").onclick=()=>{
    dialog("添加 API 密钥",'<form id="keyForm"><label>服务商<select id="keyProvider"><option value="openai">GPT · gpt-6.1-terra</option><option value="deepseek">DeepSeek · deepseek-flash</option></select></label><label>API 密钥<input id="keyValue" type="password" maxlength="1024" autocomplete="off" required></label><button class="primary wide">保存并使用</button></form>');
    $("keyForm").onsubmit=event=>{
      event.preventDefault();const value=$("keyValue").value.trim(),provider=$("keyProvider").value;
      if(!value)return toast("请输入密钥");
      if(!native?.addKey?.(provider,value))return toast("保存失败，请检查本机存储");
      closeSheet();renderSettings();toast("密钥已添加");
    };
  };
  document.querySelectorAll("[data-select-key]").forEach(b=>b.onclick=()=>{
    if(native.selectKey(b.dataset.provider,b.dataset.selectKey))renderSettings();else toast("切换失败");
  });
  document.querySelectorAll("[data-delete-key]").forEach(b=>b.onclick=()=>{
    const slot=b.dataset.deleteKey;
    dialog("删除密钥",'<p>从食记移除 '+providerNames[slot.split("-")[0]]+' 密钥 •••• '+esc(native.keyHint(slot))+'？</p><div class="actions space"><button id="keepKey">取消</button><button class="danger" id="deleteKey">删除</button></div>');
    $("keepKey").onclick=closeSheet;$("deleteKey").onclick=()=>{
      if(!native.deleteKey(slot))return toast("删除失败");
      closeSheet();renderSettings();toast("密钥已删除");
    };
  });
}
function renderSettings(){
  const p=state.profile, fields=[
    ["weight","体重（kg）",25,350],["height","身高（cm）",100,250],["bodyfat","体脂率（%）",2,70],
    ["delta","每日热量调整（千卡）",-700,1000],["rest","休息日活动系数",1,2.5],["train","锻炼日活动系数",1,2.5],
    ["proteinFactor","蛋白质（g/kg 体重）",0.8,2.5],["fatPercent","脂肪供能占比（%）",15,45]];
  $("main").innerHTML='<div class="head"><h1>设置</h1></div>' + apiSettings() + preferencesMarkup() +
  '<section class="panel"><h2>每日目标</h2>'+["train","rest"].map(t=>'<h3 class="space">'+typeName[t]+'</h3><div class="grid4">'+keys.map(k=>numberInput(t+k,LABEL[k]+"（"+unitFor(k)+"）",state.targets[t][k],k==="kcal"?1:0.1,k==="kcal"?12000:2000)).join("")+'</div>').join("")+'<div class="actions"><button class="primary" id="goalSave">保存目标</button><button id="restore">填入餐单预设</button></div><p class="help">适用于今天和之后的新记录。</p></section>'+
  '<details class="panel" id="bodySettings"><summary>按身体数据估算</summary><p class="help">按体重和体脂率估算成人目标。</p><div class="grid2">'+fields.map(([id,label,min,max])=>numberInput("p"+id,label,p[id],min,max)).join("")+'</div><button id="estimate" class="wide soft">预览估算目标</button></details>'+
  '<details class="credits"><summary>数据来源与授权</summary><p>深圳市卫生健康委员会《深圳市售主要食物营养素成分表》表 F.1。台湾食品药物管理署食品营养成分资料集 8543（2026），依政府资料开放授权条款第 1 版使用，名称转简体、营养字段经筛选。data.gov.tw/license。国际补充库来自 USDA FoodData Central（CC0）。</p></details>';
  setupPreferences();setupApiSettings();
  $("restore").onclick=()=>{for(const t of ["train","rest"])for(const k of keys)$(t+k).value=preset[t][k];toast("已填入燕麦餐单，点保存目标后生效");};
  $("goalSave").onclick=()=>{try{const ts={};for(const t of ["train","rest"])ts[t]=mapN(k=>readNumber(t+k));change(()=>setTargets(ts));toast("目标已保存");}catch(e){toast(e.message);}};
  $("estimate").onclick=()=>{try{
    const profile=Object.fromEntries(fields.map(([id])=>[id,readNumber("p"+id)])),result=estimate(profile);
    dialog("估算结果",'<p class="help">BMI '+fmt(result.bmi)+' · 去脂体重 '+fmt(result.lean)+' kg · 静息消耗约 '+fmt(result.restEnergy,0)+' 千卡</p>'+["train","rest"].map(t=>'<div class="panel"><h3>'+typeName[t]+'</h3><p class="summaryline">'+line(result.targets[t])+'</p></div>').join("")+'<button id="applyEst" class="primary wide">保存身体数据并采用这两套目标</button>');
    $("applyEst").onclick=()=>{change(()=>{state.profile=profile;setTargets(result.targets);});closeSheet();renderSettings();toast("估算目标已应用");};
  }catch(e){toast(e.message);}};
}
function foodEditor(d={},provider=""){
  const unit=d.unit||"g", units=d.units||{},tags=[];
  dialog(provider?"核对识别结果":"自建食物",'<p class="help">'+(provider?'来源：'+esc(provider)+' · '+esc(d.desc||"模型估算"):'照包装填写同一基准下的数值。杯型配方不同，可以分别存成食物。')+'</p><label>食物名称<input id="fname" maxlength="140" value="'+esc(d.name||"")+'"></label><div class="grid2">'+numberInput("basis","营养表基准数量",d.amount??100,0.01,100000)+'<label>基准单位<select id="baseUnit">'+[...new Set(["g","ml","份",unit])].map(u=>'<option '+(u===unit?'selected':'')+' value="'+esc(u)+'">'+esc(u)+'</option>').join("")+'</select></label></div><div class="grid2">'+numberInput("nkcal","能量",d.n?.kcal??"",0,100000)+'<label>能量单位<select id="energyUnit"><option>kJ</option><option '+(d.n?'selected':'')+'>kcal</option></select></label>'+["carb","protein","fat"].map(k=>numberInput("n"+k,LABEL[k]+"（g）",d.n?.[k]??"",0,100000)).join("")+'</div><details '+(Object.keys(units).length?"open":"")+'><summary>包装或杯型换算</summary><p class="help">每行填写“单位=数量”。例如基准单位是 ml，填入“中杯=500”表示中杯有 500 ml。只填写已知换算。</p><textarea id="units" rows="3" placeholder="小杯=350&#10;中杯=500">'+esc(Object.entries(units).map(([k,v])=>k+"="+v).join("\n"))+'</textarea></details><label>口味、规格或估算依据<input id="note" maxlength="600" value="'+esc(d.desc||"")+'"></label>'+packingFields(null)+'<fieldset class="tag-field"><legend>食物标签</legend><div id="tagChoices"></div></fieldset><p class="error" id="formError"></p><button id="saveFood" class="primary wide">保存到食物库，选择食用量</button>');
  editableTags($("tagChoices"),tags);
  const updatePacking=bindPacking(()=>$("baseUnit").value);
  let lastUnit=unit;
  $("baseUnit").onchange=()=>{
    const next=$("baseUnit").value;
    if(!d.n && +$("basis").value===(lastUnit==="份"?1:100))$("basis").value=next==="份"?1:100;
    lastUnit=next;updatePacking();
  };
  $("saveFood").onclick=()=>{try{
    const measures=Object.create(null);for(const line of $("units").value.split(/\n/).map(s=>s.trim()).filter(Boolean)){
      const pair=line.split(/[=＝]/);if(pair.length!==2 || !pair[0].trim() || pair[0].trim() in measures)throw Error("换算请按每行一个“单位=数量”填写，单位名应唯一。");measures[pair[0].trim()]=Number(pair[1].trim());
    }
    const n=mapN(k=>readNumber("n"+k));if($("energyUnit").value==="kJ")n.kcal/=4.184;
    const f=validateDraft({id:"own-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7), name:$("fname").value.trim(),unit:$("baseUnit").value.trim(),amount:readNumber("basis"),alias:"",n,units:measures,desc:$("note").value.trim(),source:provider?provider+" · 已核对":"手动录入"});
    const pack=readPack(f.unit);
    if(pack && f.units[pack.unit]!==undefined && f.units[pack.unit]!==pack.size)throw Error("每包装含量和包装换算的数值不一致。");
    f.tags=tags.filter(t=>tagList().includes(t));
    change(()=>{state.custom.unshift(f);if(pack){if(!state.foodPacks)state.foodPacks={};state.foodPacks[f.id]=pack;}});refreshCatalog();render();pickFood(f);
  }catch(e){$("formError").textContent=e.message;}};
}
let photo="",jobSerial=0;
let cameraStream=null;
function stopCamera(){
  if(cameraStream){cameraStream.getTracks().forEach(track=>track.stop());cameraStream=null;}
}
function selectImageInput(id){
  native?.captureNext?.(id==="cameraFile");
  const input=$(id);input.value="";input.click();
}
function choosePhoto(){
  if(!native?.hasKey("openai")&&!native?.hasKey("deepseek"))return missingKeys();
  dialog("照片识别",'<div class="photo-actions"><button id="fromCamera" class="primary">现场拍摄</button><button id="fromAlbum">从相册或文件选择</button></div>');
  $("fromAlbum").onclick=()=>selectImageInput("picture");
  $("fromCamera").onclick=()=>{
    if(native?.captureNext || !navigator.mediaDevices?.getUserMedia)return selectImageInput("cameraFile");
    openWebCamera();
  };
}
async function openWebCamera(){
  dialog("现场拍摄",'<video id="liveVideo" autoplay playsinline muted></video><p class="help" id="cameraHint">正在打开摄像头…</p><div class="actions"><button id="shutter" class="primary" disabled>拍摄</button><button id="chooseImageFile">选择照片</button></div>');
  const video=$("liveVideo");
  $("chooseImageFile").onclick=()=>{stopCamera();choosePhoto();selectImageInput("picture");};
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1600}},audio:false});
    if(!video.isConnected||document.hidden){stream.getTracks().forEach(t=>t.stop());return;}
    cameraStream=stream;video.srcObject=stream;await video.play();
    if(!video.isConnected)return;
    $("cameraHint").textContent="";$("shutter").disabled=false;
    $("shutter").onclick=()=>{
      if(!video.videoWidth || !video.videoHeight)return toast("等待摄像头画面");
      photo=photoData(video,video.videoWidth,video.videoHeight);closeSheet();aiDialog("",photo);
    };
  }catch(e){
    if(video.isConnected){stopCamera();$("cameraHint").textContent=e.name==="NotAllowedError"?"摄像头权限未开启，可以选择已有照片。":"无法打开摄像头，可以选择已有照片。";}
  }
}
function photoData(source,width,height){
  const scale=Math.min(1,1800/Math.max(width,height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/jpeg",.86);
}
document.addEventListener("visibilitychange",()=>{if(document.hidden && cameraStream){stopCamera();if($("liveVideo"))choosePhoto();}});
function missingKeys(){
  dialog("食物识别",'<p class="help">添加 GPT 或 DeepSeek 密钥，即可查询名称或照片。</p><div class="actions"><button id="toKeys" class="primary">管理 API</button><button id="toManual">自建食物</button></div>');
  $("toKeys").onclick=()=>{go("settings");$("apiPanel").scrollIntoView({block:"center"});};
  $("toManual").onclick=()=>foodEditor({name:query});
}
$("picture").onchange=$("cameraFile").onchange=async event=>{
  const input=event.currentTarget,f=input.files[0];if(!f)return;
  let url;
  try{
    url=URL.createObjectURL(f);const img=new Image();img.src=url;await img.decode();
    photo=photoData(img,img.width,img.height);closeSheet();aiDialog("",photo);
  }catch{toast("图片读取失败，请选择 JPG、PNG 或 WebP 照片。");}finally{if(url)URL.revokeObjectURL(url);input.value="";}
};
const pending=new Map();
window.aiReply=(job,ok,data)=>{const callbacks=pending.get(job);if(!callbacks)return;pending.delete(job);clearTimeout(callbacks.timeout);if(ok)callbacks.resolve(data);else callbacks.reject(Error(data));};
function requestAI(provider,name,image){
  const job=++jobSerial;
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{pending.delete(job);reject(Error("请求超时"));},95000);
    pending.set(job,{resolve,reject,timeout});
    native.identify(job,provider,name,image);
  });
}
function aiDialog(name,image=""){
  if(!native?.hasKey("openai")&&!native?.hasKey("deepseek"))return missingKeys();
  const version=modalVersion;
  dialog(image?"识别食物照片":"联网查询食物",(image?'<img id="photoPreview" alt="待识别食物照片" src="'+image+'">':'')+'<label>'+(image?"补充品牌、杯型、甜度或重量":"食物名称及规格")+'<input id="hint" placeholder="例如：一份鸭腿饭，米饭吃了一半" maxlength="400" value="'+esc(name)+'"></label><p class="help">识别后可核对每 100 g、每份或每杯的数值，再保存到本机。</p><p id="aiStatus" class="error" role="status"></p><div class="actions"><button id="ask" class="primary">开始识别</button><button id="manualAI">手动填写</button></div>');
  $("manualAI").onclick=()=>{modalVersion++;foodEditor({name:$("hint").value});};
  $("ask").onclick=async()=>{
    const hint=$("hint").value.trim();
    if(!hint&&!image)return toast("请输入食物名称");
    $("ask").disabled=true;const errors=[];
    for(const [id,brand] of [["openai","OpenAI"],["deepseek","DeepSeek"]]){
      if(!native.hasKey(id))continue;
      $("aiStatus").textContent="正在向 "+brand+" 查询…";
      try{
        const data=await requestAI(id,hint,image);if(version!==modalVersion)return;
        const d=JSON.parse(data);
        if(d.status==="unknown")throw Error("信息不足，请补充品牌、规格或清晰标签。");
        validateDraft(d);
        if(typeof d.desc!=="string" || !["label","estimate"].includes(d.kind))throw Error("识别格式不完整");
        const source=brand+(d.kind==="label"?" 标签读取":" 估算");
        // A photographed brand or dish may already have a local record.
        const matches=findFoods(catalog,d.name,5);
        if(image&&matches.length){
          dialog("核对照片匹配",'<p class="help">识别名称：'+esc(d.name)+'。可以采用库中已有条目，或核对本次照片读数。</p>'+foodRows(matches)+'<button id="useDraft" class="primary wide space">核对本次识别数值</button>');
          document.querySelectorAll("#sheetBody [data-food]").forEach(b=>b.onclick=()=>pickFood(lookup.get(b.dataset.food)));$("useDraft").onclick=()=>foodEditor(d,source);
        }else foodEditor(d,source);
        photo="";return;
      }catch(e){if(version!==modalVersion)return;errors.push(brand+"："+e.message);}
    }
    $("aiStatus").textContent=errors.join("\n");$("ask").disabled=false;
  };
}
boot();
