"use strict";
// Inline drawings keep the Android and single-file editions fully offline.
const paths={
  today:"M5 4h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8 2v4m8-4v4M8 11h8m-8 4h5",
  foods:"M4 3v5a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-3 1-5 5-5 10h5",
  plan:"M3 12h18a9 9 0 0 1-18 0ZM8 21h8M9 9C4 9 4 4 4 4s5 0 6 5Zm4 0c0-6 7-7 7-7s0 7-7 7Z",
  history:"M4 3v15a2 2 0 0 0 2 2h15M7 14l4-5 4 3 6-7",
  settings:"M10 2h4l.6 2.4 2 .9L19 4l2.3 3.7-1.8 1.9.1 1.8.1 1.6 1.8 1.9-2.2 3.8-2.7-1.1-1.9 1.2L14 22h-4l-.7-2.9-2.2-1.3-2.2 1L2.5 15l1.8-2v-2.6l-1.8-2 2.2-3.8 2.5.9 2.1-1.1ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z",
  calendar:"M4 5h16a1 1 0 0 1 1 1v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1ZM8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2",
  prev:"m14.5 6-6 6 6 6",next:"m9 6 6 6-6 6",down:"m6 9 6 6 6-6",plus:"M12 5v14M5 12h14",close:"M6 6l12 12M18 6 6 18",
  camera:"M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm12 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  moon:"M20.8 14.1A9 9 0 1 1 9.9 3.2a7.3 7.3 0 0 0 10.9 10.9Z",
  train:"M3 14l7 7m-5-9 7 7M14 3l7 7m-9-5 7 7M8.5 15.5l7-7M3 21l2.5-2.5M18.5 5.5 21 3",
  flame:"M12 22c-5 0-8-3.4-8-7.6 0-3.5 2-6.2 4-8 .1 1.5.6 2.9 1.7 4 2.6-3.3 3.1-5.9 2.5-8.4C17 5 20 9 20 14.2c0 4.5-3.6 7.8-8 7.8Zm0 0c-1.8 0-3.2-1.5-3.2-3.3 0-2 1.9-3.7 3.7-5.9.1 2.3 2.8 3.4 2.8 5.9A3.3 3.3 0 0 1 12 22Z",
  find:"M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  copy:"M10 8h9a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H10a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1",
  spark:"M10 3c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9ZM19 2v6m-3-3h6",
  edit:"m4 16 12-12a3 3 0 0 1 4 4L8 20l-5 1 1-5Zm10-10 4 4",
  arrow:"M4 12h16m-6-6 6 6-6 6",
  palette:"M12 3C6 3 2 7 2 12s4 9 9 9c4 0 1-4 4-5s7 1 7-5c0-4-4-8-10-8ZM7 12h.5M10 8h.5m4.5 0h.5m2 3h.5",
  target:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-5 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 12h.1",
  key:"M13 11a5.5 5.5 0 1 0-1-1L3 19v2h4v-3h3v-3Z",
  update:"M20 11A8 8 0 1 0 19 16M20 5v6h-6",
  star:"m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"
};
function icon(key,size=20){
  return `<svg class="glyph" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
const brandMark=`<svg viewBox="0 0 40 40" aria-hidden="true" width="38" height="38"><rect width="40" height="40" rx="13" fill="var(--green)"/><path fill="var(--on-accent)" d="M6 19h28a14.2 14.2 0 0 1-28 0Z"/><path fill="var(--mint)" d="M19 17C11 17 10 10 10 10s8-1 9 7Zm2 0c0-10 11-11 11-11s0 11-11 11Z"/><path d="M14 32h12" stroke="var(--on-accent)" stroke-width="2.5" stroke-linecap="round"/></svg>`;
const miniArt={
  breakfast:`<g transform="rotate(-12 21 20)"><path d="M8 19C0 8 14 4 22 5c9 0 19 6 12 14v13H8Z" fill="#ce772d"/><path d="M11 17C3 8 20 6 25 8q12 4 6 9v12H11Z" fill="#ffcf75"/><rect x="16" y="15" width="11" height="9" rx="3" fill="#fff6c4"/></g>`,
  lunch:`<path fill="#b5d6dc" d="M5 21Q8 5 21 6t16 15Z"/><path fill="#fff" d="M5 20Q10 1 20 7q8-4 11 5 5 1 5 8Z"/><path d="M14 34h14" stroke="#32817d" stroke-width="3"/><path fill="#4ab2a3" d="M3 19h36q-2 15-18 15T3 19"/><path d="M8 23q3 6 10 7" fill="none" stroke="#9de3cb" stroke-width="2.5"/><path d="m14 12 3 2m5-3 2-1m2 5 3-1" stroke="#daaf74" stroke-width="2"/>`,
  dinner:`<path d="m21 19 14-15m-9 16L40 7" stroke="#a0684e" stroke-width="2.2"/><ellipse cx="20" cy="21" rx="17" ry="7" fill="#f8c665"/><path fill="#fff8ef" d="M7 21C1 10 21 8 20 21Z"/><circle cx="13" cy="18" r="4" fill="#ff9f40"/><path d="M18 20q-1-13 8-5l4 6" fill="#86bc59"/><path fill="#7776c8" d="M3 21h35q-3 14-17 14T3 21Z"/><path d="M9 25h23" stroke="#cfcaff" stroke-width="2"/>`,
  snack:`<path fill="#e85d50" d="M21 12C7 4 1 20 11 32c5 6 7 1 10 1s6 5 11-2c10-14 0-25-11-19Z"/><path stroke="#914b31" stroke-width="2.5" d="m21 14-3-9"/><path fill="#6bab51" d="M22 10Q24 1 34 4q-3 8-12 6Z"/><path d="M12 22q0-4 3-5" fill="none" stroke="#ffb4a1" stroke-width="3" stroke-linecap="round"/>`,
  milk:`<path fill="#68a3d8" d="M10 13l5-8h13l4 8v22H10Z"/><path fill="#fafcff" d="M10 15h16v17H10Z"/><path fill="#b4dcf9" d="M10 13l5-7h13l-3 7Z"/><path fill="#6aa7da" d="M18 18q-9 11 0 11t0-11Z"/>`,
  egg:`<path fill="#dfa56a" d="M9 21C12 7 26-2 32 15q7 20-13 21Q5 34 9 21Z"/><path fill="white" d="M8 20C11 7 26-1 30 16q6 17-12 18Q5 32 8 20Z"/><circle fill="#ffb221" cx="19" cy="23" r="7.6"/>`,
  leaf:`<path fill="#58ac71" d="M10 29Q1 12 35 5q1 30-22 27Z"/><path d="m7 36 20-21m-8 9V14m-4 14 12-2" stroke="#297d5a" fill="none" stroke-width="2.6" stroke-linecap="round"/>`
};
function mini(kind){
  return `<span class="mini ${kind}" aria-hidden="true"><svg viewBox="0 0 42 42">${miniArt[kind]||miniArt.lunch}</svg></span>`;
}
function foodArt(f){
  const name=f.name;
  return mini(/奶|酸乳|豆浆|饮料/.test(name)?"milk":/鸡蛋|鸭蛋|鹌鹑蛋/.test(name)?"egg":/苹果|水果|梨|桃|莓|香蕉|橘|西瓜/.test(name)?"snack":/菜|萝卜|笋|瓜|茄|豆角|西兰花/.test(name)?"leaf":/燕麦|早餐|吐司|面包|糕|饼/.test(name)?"breakfast":/面|肉|鱼|鸡|虾|牛|排骨/.test(name)?"dinner":"lunch");
}

const mealArt=`<svg class="meal-art" aria-hidden="true" viewBox="0 0 242 190">
  <defs>
    <linearGradient id="ceramic" x1="0" y1="0" x2=".3" y2="1">
      <stop stop-color="#fffefa"/><stop offset="1" stop-color="#e1e6fb"/>
    </linearGradient>
    <linearGradient id="fish" x2="1" y2="1"><stop stop-color="#ffa565"/><stop offset="1" stop-color="#ff7148"/></linearGradient>
    <radialGradient id="yolk" cx=".35" cy=".3" r=".7"><stop stop-color="#ffdc54"/><stop offset=".74" stop-color="#ffb225"/><stop offset="1" stop-color="#ff941c"/></radialGradient>
    <g id="leaf"><path d="M0 0Q-33-15-15-23q-4-13 8-10 7-14 14-4 11-6 11 6 14 3 4 13Q22-6 0 0" fill="#7cbd54"/><path d="M0 0 6-32M3-14l-12-9m13 3 11-5" stroke="#529641" stroke-width="2" stroke-linecap="round" fill="none"/></g>
    <g id="tomato"><circle r="14" fill="#cd4232"/><circle cy="-2" r="13" fill="#ff6140"/><path d="M-8-6a9 9 0 0 1 7-4" stroke="#ffba91" fill="none" stroke-linecap="round" stroke-width="3"/><path d="m4-5 4-3-1 4 3 2-4-1-2 4v-5l-4-2Z" fill="#568f37"/></g>
    <g id="pea"><circle r="5.5" fill="#649a39"/><circle cy="-1.5" r="5" fill="#b9e169"/><circle cx="-1.6" cy="-3.4" r="1.4" fill="#edff9f"/></g>
    <g id="twinkle"><path d="M0-10Q1 0 9 0 1 0 0 10-1 0-9 0-1 0 0-10" fill="#ffedaa"/></g>
  </defs>
  <use href="#twinkle" x="29" y="43"/><use href="#twinkle" x="209" y="144"/><use href="#twinkle" transform="translate(207 33) scale(.6)"/>
  <circle cx="20" cy="64" r="2.3" fill="#c1f1d5"/><circle cx="221" cy="129" r="2.5" fill="#fff" opacity=".7"/>
  <path fill="#a7e7c1" d="M18 123q-16-1-15-14 15 1 15 14Zm5 1q-5-9 2-15 5 9-2 15Zm189-47q5-16 20-12-5 14-20 12Z"/>
  <g transform="translate(120 94) rotate(-13)">
    <ellipse cy="11" rx="85" ry="80" fill="#1b1b50" opacity=".23"/>
    <ellipse cy="4" rx="85" ry="81" fill="#abb9df"/>
    <ellipse rx="85" ry="81" fill="url(#ceramic)"/>
    <ellipse rx="75.5" ry="71.5" fill="#fef8e5" stroke="#d6dae7" stroke-width="2.5"/>
    <g stroke="#ebdac0" stroke-width="2.7" stroke-linecap="round">
      <path d="m-51-44 4 2m-11 11 5-1m11-18 3-4m6 9 5 1m-5-12 3 3m-38 31 4 4m-6 5 4 4m-2 6 4-1m-5 11 4 2m3 5 4-2m-1 8 2 3m88 28 3 4m7-11 3 4m-25 9 5 1m-11 5 3-3m-16 1 4-2m-17-3 4-1"/>
    </g>
    <use href="#leaf" transform="translate(-19 -17) rotate(-30) scale(1.26)"/>
    <use href="#leaf" transform="translate(-9 -31) rotate(4) scale(1.05)"/>
    <use href="#leaf" transform="translate(5 -21) rotate(27) scale(1.22)"/>
    <path d="M-32-5q-27-20-8-27-6-10 8-10 4-16 12-5 16-8 11 6 15 6 0 17Z" fill="#afd656"/>
    <use href="#tomato" x="-54" y="-22"/><use href="#tomato" transform="translate(-34 -36) scale(.88)"/>
    <g transform="translate(38 -19) rotate(35)">
      <path d="M-26-24Q-20-34 0-33 19-32 24-17L23 23Q19 34 4 34H-20q-8-2-7-13Z" fill="#c54f37"/>
      <path d="M-27-22Q-20-36 0-36q20 1 24 16l-2 39Q17 29 4 29h-25q-9-4-7-13Z" fill="url(#fish)"/>
      <path d="M-25-18Q-10-14 1-24L9-32m-35 28q16 4 30-8l13-14M-26 10Q-6 14 9-1l13-14M-25 24Q-3 28 10 13L22 1M1 28q12-2 20-12" stroke="#ffd1aa" stroke-width="3.6" fill="none" stroke-linecap="round"/>
      <path d="m-11-25 3 2m-8 15 4 1m21 0 3 1m-19 9 3 2m0 14 4 1" stroke="#944632" stroke-width="2" stroke-linecap="round"/>
    </g>
    <g transform="translate(-27 26) rotate(28)">
      <path d="M-14-34Q-44 3-11 35L-2 27Q-28 0-6-27Z" fill="#2e8150"/>
      <path d="M-12-34Q-40 1-10 34L1 24Q-20-1-1-26Z" fill="#a2cc4a"/>
      <path d="M-1-34Q-28 7 1 34L12 26Q-9-1 9-28Z" fill="#5da443"/>
      <path d="M1-34Q-25 3 3 33L14 24Q-5-2 12-27Z" fill="#d1e76e"/>
      <path d="M12-32Q-9 3 14 32L24 23Q8 3 23-27Z" fill="#78ad39"/>
      <path d="M14-32Q-5 3 16 31L26 23Q12 1 25-27Z" fill="#e0ed84"/>
    </g>
    <use href="#pea" x="55" y="24"/><use href="#pea" x="46" y="33"/><use href="#pea" x="58" y="13"/>
    <use href="#pea" x="35" y="43"/><use href="#pea" x="23" y="48"/><use href="#pea" x="10" y="53"/>
    <path d="M-15-17C-6-24 0-14 13-15 33-16 43 1 36 15 30 27 35 34 20 39 8 44 4 32-8 33-25 34-32 20-28 10-23-2-29-11-15-17Z" fill="#cb873b" opacity=".42" transform="translate(1 4)"/>
    <path d="M-15-17C-6-24 0-14 13-15 33-16 43 1 36 15 30 27 35 34 20 39 8 44 4 32-8 33-25 34-32 20-28 10-23-2-29-11-15-17Z" fill="#fffef7"/>
    <circle cx="6" cy="11" r="17" fill="#ffe3a0"/><circle cx="5" cy="9" r="16" fill="url(#yolk)"/>
    <path d="M-5 6Q-2-1 6-1" stroke="#fff1a4" stroke-width="3.6" stroke-linecap="round" fill="none"/>
    <path d="m-15 13 2 1m31 11 3-1m6-18 2-1m-41-10 2 2m-4 25 2 1m22 9 2-1" stroke="#755546" stroke-width="2.3" stroke-linecap="round"/>
  </g>
</svg>`;
function detectFlexSpacing(){
  // Older Android WebViews support grid gaps but ignore gaps in flex containers.
  const probe=document.createElement("div");
  probe.style.cssText="display:flex;position:absolute;flex-direction:column;row-gap:1px";
  probe.innerHTML="<i></i><i></i>";
  document.body.appendChild(probe);
  if(!probe.offsetHeight)document.documentElement.classList.add("legacy-spacing");
  probe.remove();
}
