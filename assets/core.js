"use strict";
const LABEL = {kcal:"热量",carb:"碳水",protein:"蛋白质",fat:"脂肪"};
const keys = Object.keys(LABEL);
const preset = {train:{kcal:2350,carb:270,protein:120,fat:65},rest:{kcal:2200,carb:218,protein:120,fat:65}};
const zeros = () => ({kcal:0,carb:0,protein:0,fat:0});
const mapN = fn => Object.fromEntries(keys.map(k=>[k,fn(k)]));
const unitFor = k => k === "kcal" ? "千卡" : "g";
const fmt = (v,places=1) => Number(v.toFixed(places)).toLocaleString("zh-CN");
const clone = o => JSON.parse(JSON.stringify(o));
function amountOf(food, qty, unit) {
  const factor = unit===food.unit ? 1 : food.units[unit];
  if (!Number.isFinite(qty) || qty<=0 || !Number.isFinite(factor) || factor<=0) throw Error("请检查食用数量和单位。");
  return mapN(k => food.n[k] * qty * factor / food.amount);
}
function estimate(p) {
  const lean = p.weight * (1-p.bodyfat/100);
  const restEnergy = 413 + 19.7 * lean;
  const targets = {};
  for(const type of ["train","rest"]){
    const kcal = Math.round(restEnergy * p[type] + p.delta);
    const protein = Math.round(p.weight*p.proteinFactor);
    const fat = Math.round(kcal*p.fatPercent/900);
    const carb = Math.round((kcal-4*protein-9*fat)/4);
    if(kcal<=0 || fat<=0 || carb<=0) throw Error("这些参数没有给碳水或脂肪留出热量，请调整后再计算。");
    targets[type]={kcal,carb,protein,fat};
  }
  return {targets, bmi:p.weight/(p.height/100)**2, lean, restEnergy};
}
function searchable(s){return s.normalize("NFKC").toLowerCase().replace(/[\s·（）()，,]/g,"");}
const searchIndex = new WeakMap();
function searchFields(food) {
  if (!searchIndex.has(food)) {
    const name = searchable(food.name);
    const tags=(food.tags||[]).map(searchable);
    const aliases = food.alias.toLowerCase().split(/\s+/).filter(Boolean);
    searchIndex.set(food, {name, aliases,tags, combined:name + aliases.join("") + searchable(food.desc) + tags.join(" ")});
  }
  return searchIndex.get(food);
}
function findFoods(foods,q,limit=35){
  const term=searchable(q.trim());
  if(!term) return foods.slice(0,16);
  const parts=q.trim().toLowerCase().split(/\s+/);
  const ranked=[];
  for(const f of foods){
    const {name:n,aliases,tags,combined}=searchFields(f);
    let rank=0;
    if(tags.includes(term)) rank=105;
    else if(n===term) rank=100;
    else if(n.includes(term)) rank=80;
    else if(aliases.includes(term)) rank=75;
    else if(combined.includes(term) || parts.every(p=>combined.includes(searchable(p)))) rank=65;
    else if((n.length>=2 && term.includes(n)) || aliases.some(a=>a.length>=2 && term.includes(a))) rank=45;
    else if(term.length>=3 && /[\u3400-\u9fff]/.test(term)){
      for(let i=0;i<term.length-1;i++){
        if(n.includes(term.slice(i,i+2))){rank=25;break;}
      }
    }
    if(rank) ranked.push({f,rank});
  }
  return ranked.sort((a,b)=>b.rank-a.rank).slice(0,limit).map(x=>x.f);
}
function sumEntries(entries){return mapN(k=>entries.reduce((n,e)=>n+e.n[k],0));}
// Discrete portions minimize the four normalized gaps. Overshoots cost more.
function propose(candidates,remaining,target){
  const count=candidates.map(()=>0);
  if(remaining.kcal<=0) return count;
  const inc=candidates.map(c=>amountOf(c.food,c.step,c.unit));
  const score=total=>keys.reduce((sum,k)=>{
    const diff=total[k]-Math.max(0,remaining[k]);
    return sum+(diff/Math.max(1,target[k]))**2*(diff>0?3:1)*(k==="kcal"?2:1);
  },0);
  let total=zeros(), best=score(total);
  for(let loop=0;loop<4000;loop++){
    let change=null, next=best;
    for(let i=0;i<count.length;i++) for(const sign of [1,-1]){
      const n=count[i]+sign;
      if(n<0 || n*candidates[i].step>candidates[i].max+1e-8) continue;
      const trial=mapN(k=>total[k]+inc[i][k]*sign);
      const loss=score(trial);
      if(loss<next-1e-12){ next=loss; change={i,sign,trial}; }
    }
    if(!change) break;
    count[change.i]+=change.sign; total=change.trial; best=next;
  }
  return count.map((n,i)=>n*candidates[i].step);
}
function normalizeUnit(unit) {
  const raw = unit.trim();
  if (["ml", "毫升"].includes(raw.toLowerCase())) return "ml";
  if (["g", "克", "公克"].includes(raw.toLowerCase())) return "g";
  return raw;
}
function validateDraft(d,original=null) {
  if(!d || typeof d.name!=="string" || !d.name.trim() || d.name.length>Math.max(140,original?.name.length||0) || typeof d.unit!=="string" || !d.unit.trim() || d.unit.length>30) throw Error("缺少有效的食物名称或营养基准单位。");
  d.unit = normalizeUnit(d.unit);
  if(typeof d.amount!=="number" || !Number.isFinite(d.amount) || d.amount<=0 || d.amount>100000) throw Error("营养基准数量无效。");
  for(const k of keys) if(!d.n || typeof d.n[k]!=="number" || !Number.isFinite(d.n[k]) || d.n[k]<0 || d.n[k]>100000) throw Error("需要完整的热量、碳水、蛋白质和脂肪数值。");
  if(d.unit==="g" && (d.n.carb+d.n.fat+d.n.protein)>d.amount*1.05) throw Error("三项营养素总重超过基准克数，请核对标签。");
  if(!d.units || typeof d.units!=="object" || Array.isArray(d.units)) throw Error("份量换算格式无效。");
  for(const [u,v] of Object.entries(d.units)) if(!u.trim() || (u.length>40 && !Object.prototype.hasOwnProperty.call(original?.units||{},u)) || ["__proto__","constructor","prototype",d.unit].includes(u) || !Number.isFinite(v) || v<=0 || v>100000) throw Error("请检查每种份量对应的基准单位数量。");
  return d;
}
