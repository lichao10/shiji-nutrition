"use strict";
const updateFeed="https://raw.githubusercontent.com/lichao10/shiji-nutrition/main/assets/version.json";
const releasesUrl="https://github.com/lichao10/shiji-nutrition/releases";
let installedVersion, latestRequest=null;
function readVersionInfo(info){
  if(!info || typeof info.version!=="string" || !/^\d+(?:\.\d+){1,2}$/.test(info.version) ||
     !Number.isSafeInteger(info.versionCode) || info.versionCode<1 ||
     !Array.isArray(info.changes) || !info.changes.every(line=>typeof line==="string" && line.length<=1000)){
    throw Error("版本信息暂时无法读取");
  }
  return {version:info.version,versionCode:info.versionCode,changes:info.changes.slice(0,12)};
}
async function readBundledVersion(){
  const embedded=$("buildVersion");
  if(embedded)return readVersionInfo(JSON.parse(embedded.textContent));
  const res=await fetch("version.json");
  if(!res.ok)throw Error("无法读取本机版本信息");
  return readVersionInfo(await res.json());
}
function showRelease(info){
  const newer=info.versionCode>installedVersion.versionCode;
  dialog((newer?"发现新版本 · ":"当前版本 · ")+info.version,
    '<ul class="release-notes">'+info.changes.map(line=>'<li>'+esc(line)+'</li>').join("")+'</ul>'+
    (newer && native?.openUpdate?'<p class="help">首次更新时，请允许食记安装应用。返回后，在系统弹窗中确认安装。</p>':'')+
    (newer?'<button id="getUpdate" class="primary wide">'+(native?.openUpdate?'下载并安装':'下载新版电脑版')+'</button>':''));
  if(!newer)return;
  $("getUpdate").onclick=()=>{
    if(native?.openUpdate){native.openUpdate(info.version,info.versionCode);return;}
    window.open(releasesUrl+"/download/v"+info.version+"/Shiji-Desktop.html","_blank","noopener,noreferrer");
  };
}
function refreshUpdateBanner(){
  const box=$("updateBanner"),entry=state.updateCheck||{},info=entry.available;
  box.hidden=!info || info.versionCode<=installedVersion.versionCode || entry.dismissed===info.versionCode;
  if(box.hidden)return;
  box.innerHTML='<span>发现新版食记 '+esc(info.version)+'</span><button id="viewUpdate" class="minor">查看更新</button><button id="dismissUpdate" class="minor" aria-label="忽略此版本">忽略</button>';
  $("viewUpdate").onclick=()=>showRelease(info);
  $("dismissUpdate").onclick=()=>{change(()=>{state.updateCheck.dismissed=info.versionCode;});refreshUpdateBanner();};
}
function fetchLatest(){
  if(latestRequest)return latestRequest;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  latestRequest=fetch(updateFeed,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal})
    .then(response=>{if(!response.ok)throw Error("版本服务暂不可用");return response.json();})
    .then(readVersionInfo)
    .then(info=>{
      const available=info.versionCode>installedVersion.versionCode?info:null;
      change(()=>{state.updateCheck.available=available;});
      refreshUpdateBanner();return info;
    }).finally(()=>{clearTimeout(timer);latestRequest=null;});
  return latestRequest;
}
async function checkUpdate(manual=false){
  if(!installedVersion || !state || (!manual && document.hidden))return;
  const day=today();
  if(!manual && state.updateCheck?.date===day)return;
  const trigger=manual?$("checkUpdate"):null;
  if(trigger){trigger.disabled=true;trigger.textContent="正在检查…";$("updateStatus").textContent="";}
  try{
    if(state.updateCheck?.date!==day)change(()=>{state.updateCheck={...state.updateCheck,date:day};});
    const info=await fetchLatest();
    if(trigger?.isConnected){
      if(info.versionCode>installedVersion.versionCode)showRelease(info);
      else $("updateStatus").textContent="当前已是最新版本。";
    }
  }catch{
    if(trigger?.isConnected)$("updateStatus").textContent="无法连接版本服务，请检查网络后重试。";
  }finally{
    if(trigger?.isConnected){trigger.disabled=false;trigger.textContent="检查更新";}
  }
}
function updateSettings(){
  return '<section class="panel" id="updatePanel"><div class="spread"><h2>'+icon("update")+'版本更新</h2><span class="tag">v'+esc(installedVersion.version)+'</span></div><div class="actions space"><button class="primary" id="checkUpdate">检查更新</button><button id="currentNotes">本版更新记录</button></div><p class="help" role="status" id="updateStatus"></p></section>';
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkUpdate();});
