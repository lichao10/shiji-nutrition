"use strict";
let historySpan=7;
const graphColors={kcal:"var(--strong)",carb:"var(--carb)",protein:"var(--protein)",fat:"var(--fat)"};
function historyDays(end,count) {
  const first=dayNumber(end)-count+1;
  return Array.from({length:count},(_,i)=>{
    const iso=isoFromDay(first+i);
    const day=state.days[iso];
    const entries=day?.entries || [];
    const type=day?.type||scheduled(iso);
    return {iso,entries,target:day?.target||state.targets[type],total:entries.length?sumEntries(entries):null,type};
  });
}
// Cubic Hermite interpolation. A zero slope at extrema keeps peaks at recorded values.
function curvePath(points) {
  if(!points.length)return "";
  let path="M"+points[0].join(" ");
  const slopes=points.slice(1).map(([x,y],i)=>(y-points[i][1])/(x-points[i][0]));
  const tangent=i=>{
    if(i===0)return slopes[0];
    if(i===points.length-1)return slopes[i-1];
    const a=slopes[i-1],b=slopes[i];
    return a*b>0 ? 2*a*b/(a+b) : 0;
  };
  for(let i=1;i<points.length;i++){
    const [x0,y0]=points[i-1],[x1,y1]=points[i],step=(x1-x0)/3;
    path+=` C ${x0+step} ${y0+step*tangent(i-1)}, ${x1-step} ${y1-step*tangent(i)}, ${x1} ${y1}`;
  }
  return path;
}
function daysTable(days) {
  const rows=[];
  for(let i=days.length-1;i>=0;i--){
    const d=days[i];
    if(!d.total)continue;
    rows.push(`<tr data-history-index="${i}"><th scope="row"><button class="table-date" data-day-index="${i}">${esc(d.iso.slice(5))}</button></th>
      <td class="dishes"><div class="dish-wrap"><span class="dish-preview">${newestEntries(d.entries).map(({e})=>esc(e.name)).join("、")}</span><button class="dish-toggle" aria-expanded="false" aria-controls="dishes-${i}" hidden>展开</button></div>
      <div id="dishes-${i}" class="dish-details" hidden>${mealGroups(d.entries).map(g=>`<p><b>${g.name}</b> ${g.items.map(({e})=>esc(e.name)+" "+entryAmount(e)).join("、")}</p>`).join("")}</div></td>
      ${keys.map(k=>`<td class="intake-cell" ${intakeStyle(d.total[k],d.target[k])}>${fmt(d.total[k],k==="kcal"?0:1)}</td>`).join("")}</tr>`);
  }
  if(!rows.length)return '<p class="empty">这段时间还没有饮食记录。</p>';
  return `<div class="table-scroll"><table><thead><tr><th>日期</th><th>饮食</th><th>热量<br>千卡</th><th>碳水<br>g</th><th>蛋白质<br>g</th><th>脂肪<br>g</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
let tableObserver;
function setupDishes(){
  tableObserver?.disconnect();
  const cells=[...document.querySelectorAll(".dishes")];
  const resize=()=>{for(const cell of cells){
    const btn=cell.querySelector("button");
    if(btn.getAttribute("aria-expanded")==="true")continue;
    const text=cell.querySelector(".dish-preview");
    btn.hidden=true;
    btn.hidden=text.scrollWidth<=text.clientWidth+1;
  }};
  for(const cell of cells){
    const btn=cell.querySelector("button"),preview=cell.querySelector(".dish-preview"),details=cell.querySelector(".dish-details");
    btn.onclick=()=>{
      const open=details.hidden;
      details.hidden=!open;preview.hidden=open;btn.setAttribute("aria-expanded",String(open));
      btn.textContent=open?"收起":"展开";if(!open)resize();
    };
  }
  resize();
  if(window.ResizeObserver){tableObserver=new ResizeObserver(resize);tableObserver.observe(document.querySelector(".table-panel"));}
}
function renderHistory(selectedDate=date){
  const visible=keys.filter(k=>(state.chartMetrics||keys).includes(k));
  const days=historyDays(date,historySpan);
  $("main").innerHTML=`<div class="head"><h1>摄入记录</h1><button id="historyLog" class="minor">＋ 记饮食</button></div>
    <section class="panel"><div class="spread"><h2>摄入趋势</h2><select id="span" aria-label="显示天数">${[7,30,90].map(v=>`<option value="${v}" ${v===historySpan?"selected":""}>近 ${v} 天</option>`).join("")}</select></div>
    <div class="spread period"><button id="earlier" class="minor" aria-label="上一段日期">‹</button><small>${days[0].iso} 至 ${date}</small><button id="later" class="minor" aria-label="下一段日期">›</button></div>
    <svg id="trend" role="slider" tabindex="0" aria-label="拖动或用左右键选择日期" aria-valuemin="0" aria-valuemax="${days.length-1}"></svg>
    <div class="legend graph-filters" role="group" aria-label="显示的摄入曲线">${keys.map(k=>`<button type="button" data-metric="${k}" aria-pressed="${visible.includes(k)}"><i style="background:${graphColors[k]}"></i>${LABEL[k]}</button>`).join("")}</div>
    <div class="line-key" ${visible.length?"":"hidden"}><span>实线 · 摄入</span><span>虚线 · 当天目标</span></div></section>
    <section class="panel" id="historyDetail" aria-live="polite"></section>
    <div class="section"><h2>每日摄入表</h2></div><section class="panel table-panel">${daysTable(days)}</section>`;
  setupDishes();
  const chart=$("trend"), W=640, L=58, R=W-16;
  const x=i=>L+(R-L)*i/(days.length-1);
  const pointSets={};
  function band(metrics,top,bottom,label,minStep) {
    const highest=Math.max(minStep*2,...days.flatMap(d=>metrics.map(k=>Math.max(d.total?.[k]||0,d.target[k]))));
    const step=Math.max(minStep,10**(Math.floor(Math.log10(highest))-1));
    const interval=Math.ceil(highest/(2*step))*step, max=interval*2;
    const y=v=>bottom-(bottom-top)*v/max;
    let result=`<text x="${L}" y="${top-10}" class="axis-unit">${label}</text>`;
    for(const tick of [0,interval,max]){
      result+=`<line x1="${L}" x2="${R}" y1="${y(tick)}" y2="${y(tick)}" class="gridline"/><text x="${L-9}" y="${y(tick)+4}" text-anchor="end">${fmt(tick,0)}</text>`;
    }
    for(const key of metrics){
      // Each horizontal segment covers the dates that share the same target.
      let first=0;
      for(let end=1;end<=days.length;end++){
        const target=days[first].target[key];
        if(end<days.length && days[end].target[key]===target)continue;
        const left=first===0?L:(x(first-1)+x(first))/2;
        const right=end===days.length?R:(x(end-1)+x(end))/2;
        result+=`<line class="goal-line" data-goal="${key}" x1="${left}" x2="${right}" y1="${y(target)}" y2="${y(target)}" stroke="${graphColors[key]}" stroke-dasharray="7 5"><title>${LABEL[key]}目标 ${fmt(target)} ${unitFor(key)}</title></line>`;
        first=end;
      }
      let segment=[];pointSets[key]=[];
      function flush(){
        if(segment.length>1)result+=`<path data-curve="${key}" d="${curvePath(segment)}" fill="none" stroke="${graphColors[key]}" stroke-width="3.2"/>`;
        segment=[];
      }
      days.forEach((d,i)=>{
        if(!d.total){flush();return;}
        const p=[x(i),y(d.total[key])];
        pointSets[key][i]=p;segment.push(p);
      });
      flush();
      for(const p of pointSets[key])if(p)result+=`<circle cx="${p[0]}" cy="${p[1]}" r="3.4" fill="${graphColors[key]}"/>`;
    }
    return result;
  }
  const groups=[visible.filter(k=>k==="kcal"),visible.filter(k=>k!=="kcal")].filter(g=>g.length);
  const graphBottom=groups.length===2?285:175;
  chart.setAttribute("viewBox",`0 0 ${W} ${visible.length?graphBottom+47:75}`);
  chart.innerHTML=visible.length?groups.map((metrics,i)=>band(metrics,i===0?26:176,groups.length===1?graphBottom:i===0?127:285,
    metrics[0]==="kcal"?"热量 · 千卡":"营养素 · g",metrics[0]==="kcal"?100:5)).join("")+
    [0,Math.floor((days.length-1)/2),days.length-1].map((i,j)=>`<text x="${x(i)}" y="${graphBottom+31}" text-anchor="${["start","middle","end"][j]}">${days[i].iso.slice(5)}</text>`).join(""):'<text x="320" y="45" text-anchor="middle">选择下方指标显示曲线</text>';
  chart.insertAdjacentHTML("beforeend",'<g id="cursor"></g><g id="chartTip" pointer-events="none"></g>');
  let selected=days.findIndex(day=>day.iso===selectedDate);
  if(selected<0)selected=days.length-1;
  document.querySelectorAll("[data-metric]").forEach(button=>button.onclick=()=>{
    const key=button.dataset.metric;
    change(()=>{state.chartMetrics=visible.includes(key)?visible.filter(k=>k!==key):visible.concat(key);});
    renderHistory(days[selected].iso);
    document.querySelector('[data-metric="'+key+'"]').focus({preventScroll:true});
  });
  function select(i){
    selected=Math.max(0,Math.min(days.length-1,i));
    const d=days[selected],cx=x(selected);
    chart.setAttribute("aria-valuenow",selected);
    chart.setAttribute("aria-valuetext",d.iso+" "+(d.total?line(d.total):"未记录"));
    $("cursor").innerHTML=visible.length?`<line x1="${cx}" x2="${cx}" y1="22" y2="${graphBottom+3}" stroke="var(--muted)" stroke-dasharray="4 4"/>`+
      visible.filter(k=>pointSets[k][selected]).map(k=>`<circle cx="${cx}" cy="${pointSets[k][selected][1]}" r="5" fill="${graphColors[k]}" stroke="white" stroke-width="2"/>`).join(""):"";
    $("historyDetail").innerHTML=`<div class="spread"><h2>${d.iso}</h2><span class="tag">${typeName[d.type]}</span></div>`+
      (d.total?`<div class="readings">${keys.map(k=>`<div><small>${LABEL[k]}</small><strong>${fmt(d.total[k],k==="kcal"?0:1)} <small>${unitFor(k)}</small></strong></div>`).join("")}</div>
      <div class="day-foods">${newestEntries(d.entries).map(({e})=>`<div class="spread"><span>${mealNames[e.meal]||mealNames.unknown} · ${esc(e.name)}</span><small class="${e.kind==="macros"?"history-macros":""}">${entryAmount(e)}</small></div>`).join("")}</div>`:'<p class="empty">当天尚无饮食记录。</p>')+
      `<button id="openDiary" class="minor">${d.total?"查看或调整当天记录":"为这一天记饮食"}</button>`;
    document.querySelectorAll("[data-history-index]").forEach(row=>row.classList.toggle("selected-day",+row.dataset.historyIndex===selected));
    $("openDiary").onclick=()=>{switchDate(d.iso,d.total?"today":"foods");};
  }
  function seek(e){
    if(!visible.length)return;
    const p=chart.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const position=p.matrixTransform(chart.getScreenCTM().inverse());
    const index=Math.round((position.x-L)/(R-L)*(days.length-1));
    if(Math.max(0,Math.min(days.length-1,index))!==selected)select(index);
    const d=days[selected];
    const width=212, left=x(selected)>W/2 ? x(selected)-width-12 : x(selected)+12;
    const lines=[d.iso,...(d.total?visible.map(k=>LABEL[k]+"  "+fmt(d.total[k],k==="kcal"?0:1)+" "+unitFor(k)):["尚无记录"])];
    $("chartTip").innerHTML=`<rect x="${left}" y="22" width="${width}" height="${lines.length*23+12}" rx="8" fill="var(--card)" stroke="var(--line)"/>`+
      lines.map((text,i)=>`<text x="${left+10}" y="${45+i*23}" class="tip-line">${text}</text>`).join("");
  }
  chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);seek(e);};
  chart.onpointermove=e=>{if(chart.hasPointerCapture(e.pointerId))seek(e);};
  chart.onlostpointercapture=()=>{$("chartTip").textContent="";};
  chart.onkeydown=e=>{
    if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){
      e.preventDefault();select(e.key==="Home"?0:e.key==="End"?days.length-1:selected+(e.key==="ArrowRight"?1:-1));
    }
  };
  $("span").onchange=e=>{historySpan=+e.target.value;renderHistory(days[selected].iso);};
  function shift(n){switchDate(isoFromDay(dayNumber(date)+n));}
  $("earlier").onclick=()=>shift(-historySpan);$("later").onclick=()=>shift(historySpan);
  document.querySelectorAll("[data-day-index]").forEach(b=>b.onclick=()=>{select(+b.dataset.dayIndex);$("historyDetail").scrollIntoView({block:"center"});});
  $("historyLog").onclick=()=>{query="";switchDate(days[selected].iso,"foods");};
  select(selected);
}
