import { instruments } from './instruments.js';
// Menus:  showMenu({cars:[{id,name,blurb,stats:{speed,grip,control}}], name, carId, onStart(mode,carId,name), onLeaderboard(), onControls?(), onBack?})
//           mode is 'trial' | 'online'. Controls screen is built in.  getName() / getCarId() read the current choices.
//         showLeaderboard(rows:[{name,time,car?,you?}], {onBack, title?}) | showResults({time,best,splits,rank}, {onRetry,onMenu})
//         showLauncher({onRally,onHouston}) | showPause({onResume,onRestart,onMenu,onModes}) | hideScreen()
// Nav (gamepad/keyboard): focusNext() focusPrev() activate() back()   (arrows/Enter/Esc are also handled here while a screen is open)
// Also exports formatTime(seconds).
const FONT = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,700;1,800&family=Barlow:wght@400;500;600&display=swap';
const CSS = `
.dr-screen.settings{justify-content:center;align-items:center;background:rgba(10,6,20,.72);backdrop-filter:blur(6px)}
.set{width:min(1100px,94vw);height:min(640px,88vh);display:grid;grid-template-rows:auto 1fr auto;background:linear-gradient(180deg,rgba(24,14,40,.97),rgba(14,9,26,.97));border-top:3px solid var(--cor);box-shadow:0 30px 80px rgba(0,0,0,.5)}
.set header{display:flex;align-items:flex-end;gap:36px;padding:22px 32px 0;border-bottom:1px solid rgba(255,241,224,.12)}
.set h2{font-size:40px}
.set nav{display:flex;gap:4px}
.set nav button{background:none;border:0;padding:10px 18px 12px;font:700 15px/1 Barlow,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);border-bottom:3px solid transparent;cursor:pointer}
.set nav button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--org)}
.set-body{display:grid;grid-template-columns:1fr 340px;min-height:0}
.set-rows{padding:18px 20px 18px 32px;display:flex;flex-direction:column;gap:6px;overflow:auto}
.srow{display:flex;justify-content:space-between;align-items:center;gap:20px;min-height:54px;padding:0 20px;background:rgba(255,241,224,.05);border:0;border-left:3px solid transparent;font-size:18px;font-weight:600;text-align:left;cursor:pointer}
.srow .val{display:flex;align-items:center;gap:14px;color:var(--org);font-variant-numeric:tabular-nums;white-space:nowrap}
.srow:hover{background:rgba(255,241,224,.1)}
.srow:focus{outline:0;background:var(--ink);color:#1a0d30;border-left-color:var(--cor)}.srow:focus .val{color:#b8361f}
.sbar{display:block;width:170px;height:6px;background:rgba(255,241,224,.18)}.sbar i{display:block;height:100%;background:var(--org)}.srow:focus .sbar{background:rgba(26,13,48,.2)}.srow:focus .sbar i{background:var(--cor)}
.set aside{padding:26px 30px;border-left:1px solid rgba(255,241,224,.12);background:rgba(255,241,224,.03)}
.set aside h3{margin:0 0 10px;font:800 italic 26px/1.1 'Barlow Condensed',sans-serif}.set aside p{font-size:16px;line-height:1.5}
.set table{width:100%;border-collapse:collapse}.set td,.set th{padding:9px 10px;text-align:left;border-bottom:1px solid rgba(255,241,224,.08)}.set th{color:var(--mut);font-weight:600}
.set footer{display:flex;gap:28px;justify-content:flex-end;padding:14px 32px;border-top:1px solid rgba(255,241,224,.12);color:var(--mut);font-size:14px}
.set kbd{display:inline-block;min-width:26px;margin-right:4px;padding:2px 6px;border:1px solid rgba(255,241,224,.35);border-radius:3px;font:600 12px/1.4 Barlow,sans-serif;text-align:center;color:var(--ink)}
@media (max-width:760px){.set-body{grid-template-columns:1fr}.set aside{display:none}.set header{gap:14px;flex-wrap:wrap}}

.dr{--ink:#fff1e0;--mut:#d6b6cd;--vio:rgba(26,13,48,.84);--cor:#ff6a4d;--org:#ffa24a;--ok:#7fe3a4;--bad:#ff7a7a;position:absolute;inset:0;pointer-events:none;color:var(--ink);font:500 16px/1.35 Barlow,system-ui,sans-serif;overflow:hidden}
.dr *{box-sizing:border-box}.dr button,.dr input{font:inherit;color:inherit}
.dr .num{font-family:'Barlow Condensed','Roboto Condensed','Liberation Sans Narrow','Arial Narrow',sans-serif;font-stretch:75%;font-style:italic;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:.01em}
.dr .hide{display:none!important}
.dr-screen{position:absolute;inset:0;pointer-events:auto;display:flex;align-items:stretch;background:linear-gradient(90deg,rgba(26,13,48,.9),rgba(26,13,48,.55) 46%,rgba(26,13,48,0) 72%)}
.dr-screen.mid{justify-content:center;align-items:center;background:rgba(26,13,48,.6)}
.dr-col{width:min(520px,100%);padding:6vh 40px;display:flex;flex-direction:column;gap:14px;overflow:auto}.mid .dr-col{width:min(440px,92%);background:var(--vio);padding:32px;border-radius:2px;border-top:4px solid var(--cor);max-height:92%}
.dr h1{margin:0;font-size:clamp(56px,10vh,96px);line-height:.9;text-shadow:0 4px 30px rgba(255,106,77,.5)}.dr h2{margin:0;font-size:44px;line-height:1}
.dr p{margin:0;color:var(--mut)}.dr label{color:var(--mut);font-size:14px;display:flex;flex-direction:column;gap:4px}
.dr input{height:44px;padding:0 14px;background:rgba(255,241,224,.08);border:1px solid rgba(255,241,224,.3);border-radius:2px;font-size:18px;pointer-events:auto}
.mid .dr-col.pad-settings{width:min(495px,95%);padding:18px 24px;gap:10px;background:rgba(25,13,43,.97)}
.pad-settings>*{flex-shrink:0}.pad-settings p{font-size:14px}
.pad-settings .tuning{padding:9px 14px;background:#fff1e00b;border-left:3px solid var(--cor);gap:2px}
.tuning span{display:flex;justify-content:space-between;color:var(--ink);font-weight:600;font-size:16px}
.tuning output{font-variant-numeric:tabular-nums;color:var(--org)}
.dr .tuning input{width:100%;height:25px;margin:2px 0;padding:0;accent-color:var(--cor);cursor:pointer}
.tuning small{font-size:13px}.dr .pad-settings td{padding:3px 6px;font-size:15px}
@media(max-height:650px){.mid .dr-col.pad-settings{gap:8px;padding:14px 20px}.pad-settings h2{font-size:32px}.pad-settings td{padding:3px 5px}}
.dr button{min-height:44px;padding:0 18px;text-align:left;background:rgba(255,241,224,.08);border:1px solid rgba(255,241,224,.24);border-radius:2px;cursor:pointer;pointer-events:auto;font-weight:600}
.dr button:hover{background:rgba(255,241,224,.16)}.dr button:focus-visible,.dr input:focus-visible{outline:3px solid var(--org);outline-offset:2px}
.dr button.pri{background:var(--cor);border-color:var(--cor);color:#2a0d18;font-size:19px}.dr button.pri:hover{background:#ff8266}
.dr .cars{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dr .car{display:flex;flex-direction:column;gap:6px;padding:12px 14px;height:auto}
.dr .car[aria-pressed=true]{border-color:var(--org);background:rgba(255,162,74,.16);box-shadow:inset 0 -3px 0 var(--org)}.dr .car strong{font-size:18px}.dr .car small{color:var(--mut);font-weight:400}
.dr .bar{display:grid;grid-template-columns:58px 1fr;align-items:center;gap:8px;font-size:12px;color:var(--mut)}.dr .bar u{display:block;height:5px;background:rgba(255,241,224,.16);text-decoration:none}.dr .bar i{display:block;height:100%;background:var(--org)}
.dr .menu{display:flex;flex-direction:column;gap:8px}.dr table{width:100%;border-collapse:collapse}.dr td,.dr th{padding:6px 8px;text-align:left;border-bottom:1px solid rgba(255,241,224,.14);font-weight:500}
.dr th{color:var(--mut);font-weight:500;font-size:14px}.dr tr.you td{color:var(--org)}.dr td:last-child,.dr th:last-child{text-align:right}.dr td.num{font-size:22px}
.dr .res{font-size:84px;line-height:.9}.dr .dl.up{color:var(--ok)}.dr .dl.dn{color:var(--bad)}
@media (prefers-reduced-motion:reduce){.dr *{animation:none!important;transition:none!important}}
@media (max-width:640px){.dr .cars{grid-template-columns:1fr}}
.dr-screen.garage{--edge:clamp(20px,4vw,84px);background:linear-gradient(90deg,#130e20fa,#191124d9 22%,transparent 53%),linear-gradient(0deg,#130e20e8,transparent 28%,transparent 84%,#180f2259);user-select:none}
.garage .dr-col{position:relative;width:clamp(295px,31vw,490px);padding:6vh 0 6vh var(--edge);gap:clamp(16px,4vh,46px);justify-content:center;z-index:1;pointer-events:none}
.garage .dr-col>*{pointer-events:auto}
.garage h1.num{font-size:min(8vw,13vh);line-height:.81;text-transform:uppercase;text-shadow:0 5px 0 #411e31;letter-spacing:-.035em}
.garage h1 span{color:#ff7548;display:block}
.garage h1.city{font-size:min(6.4vw,10.5vh)}
.garage .eyebrow{font:bold 12px/1.2 system-ui;letter-spacing:.22em;text-transform:uppercase;color:#ffd89f;display:flex;align-items:center;gap:12px;margin-bottom:2vh}
.garage .eyebrow:before{content:"";width:37px;height:13px;background:repeating-linear-gradient(90deg,#ff7647 0 8px,transparent 8px 13px);transform:skew(-22deg)}
.garage label{letter-spacing:.18em;text-transform:uppercase;font:bold 11px system-ui}
.garage input{background:#17132570;border:0;border-bottom:1px solid #fff5;font:600 17px system-ui;padding:0 10px;letter-spacing:normal}
.garage .menu{gap:5px}
.garage .menu button{font:italic 800 clamp(19px,3vh,30px)/1 'Barlow Condensed',Arial,sans-serif;text-transform:uppercase;letter-spacing:.035em;border:0;border-radius:0;background:transparent;min-height:clamp(38px,6.2vh,70px);padding:0 16px;transition:background .16s,padding .16s;display:flex;align-items:center;justify-content:space-between}
.garage .menu button:after{content:'›';color:#fff7;font:normal 26px Arial}
.garage .menu button:hover,.garage .menu button:focus-visible{background:#fcbda224;padding-left:23px;outline:0;box-shadow:inset 3px 0 #ffe1b2}
.garage .menu .pri,.garage .menu .pri:focus-visible{background:#ff794c;color:#1f1224;min-height:clamp(45px,7.5vh,84px);clip-path:polygon(0 0,100% 0,100% 76%,95% 100%,0 100%)}
.garage .menu .pri:after{content:'❯❯';font:bold 16px Arial;color:inherit;letter-spacing:-3px;padding-right:5px}
.garage .menu .pri:hover{background:#ffac69}
.turntable{position:absolute;inset:0;cursor:grab;touch-action:none}
.turntable:active{cursor:grabbing}
.garage .spec{position:absolute;left:38%;right:var(--edge);bottom:5vh;display:flex;justify-content:space-between;align-items:center;gap:2vw;pointer-events:none}
.garage .spec strong{font-size:clamp(25px,3vw,50px);line-height:1;text-transform:uppercase}
.garage .spec small,.garage .tip{display:block;font:700 11px/1.6 system-ui;letter-spacing:.15em;text-transform:uppercase;color:#ffdebc}
.garage .bars{width:min(26vw,380px)}.garage .bar{color:#ffecd9}
.garage .tip{position:absolute;right:var(--edge);top:5vh;pointer-events:none;text-shadow:0 1px 4px #140b1c}
@media(max-aspect-ratio:1059/1000){
.dr-screen.garage{background:linear-gradient(0deg,#150e21 0%,#150e21f7 43%,transparent 60%,transparent 83%,#1b1028ad)}
.garage .dr-col{position:absolute;inset:53% var(--edge) 0;padding:0 4px 14px;width:auto;gap:10px;justify-content:flex-start;pointer-events:auto}
.garage header{position:fixed;left:var(--edge);top:4vh;pointer-events:none}
.garage h1.num{font-size:clamp(33px,9vw,66px)}.garage h1 span{display:inline}
.garage .eyebrow{margin-bottom:10px;font-size:10px}
.garage .spec{bottom:49%;left:var(--edge);gap:6px}.garage .spec small{font-size:9px}.garage .spec strong{font-size:23px}
.garage .bars{display:block;width:43%}.garage .tip{display:none}
.garage .menu button{min-height:5.8vh}.garage input{height:38px}
}
@media(max-height:560px) and (min-aspect-ratio:106/100){
.garage .dr-col{width:32%;padding:4vh 0 4vh var(--edge);gap:2vh;justify-content:flex-start;pointer-events:auto}
.garage h1.num{font-size:5vw}.garage h1 span{display:inline}.garage .eyebrow,.garage .bars{display:none}
.garage .menu button,.garage .menu button.pri{min-height:10vh;font-size:17px}
.garage input{height:30px}.garage .spec{bottom:2vh}.garage .tip{font-size:9px}
}
.garage .spec{bottom:3.5vh;left:35%;right:3.5vw;gap:2vw;align-items:center}
.garage .chooser{display:flex;align-items:center;justify-content:space-between;flex:1;gap:1vw;pointer-events:auto;min-width:0}
.garage .choice{flex:1;min-width:0}
.garage .chooser button{padding:0;display:grid;place-items:center;width:clamp(39px,3.55vw,60px);min-height:clamp(46px,4.4vw,70px);background:#151020a6;border:1px solid #ffce9570;transform:skew(-7deg);color:#ffdfbc}
.garage .chooser button:hover,.garage .chooser button:focus-visible{color:#211321;background:#ff794c}
.garage .chooser button:disabled{visibility:hidden}
.garage .chooser svg{width:18px;height:24px;transform:skew(7deg)}
.garage .chooser strong{display:block;font-size:clamp(23px,2.6vw,44px);white-space:nowrap;line-height:1.12}
.garage .chooser small{font-size:clamp(10px,.83vw,15px);letter-spacing:.13em}
.garage .index{color:#ff9366;font:bold 11px system-ui;display:flex;align-items:center;gap:7px;letter-spacing:.12em}
.garage .index i{display:block;transform:skew(-22deg);width:22px;height:4px;background:#fff4}
.garage .index .on{background:#ff7748}
.garage .bars{width:19vw}
.garage .bar i{transition:width .24s ease}
.garage .bar{font-size:13px;color:white}
.garage .personal{margin-top:4px;color:#ffe1b9;letter-spacing:.13em;font-size:10px}
.garage .tip{background:#1a1126a8;padding:6px 12px;border-radius:2px}
@media(max-aspect-ratio:1059/1000){
.garage .spec{left:5%;right:5%;bottom:48.4%}
.garage .chooser{gap:12px}.garage .choice{text-align:center}.garage .index{justify-content:center}
.garage .chooser strong{font-size:25px}.garage .chooser button{width:46px}
.garage .bars{display:none}.garage .dr-col{top:54%}
.garage .tip{display:none}
}
@media(max-height:560px) and (min-aspect-ratio:106/100){
.garage .spec{bottom:2vh;left:36%}.garage .chooser strong{font-size:21px}.garage .chooser button{min-height:36px}
.garage .bars{display:none}.garage .index{font-size:9px}.garage .chooser small{font-size:9px}
}
@media(min-aspect-ratio:106/100) and (max-width:960px){.garage .bars{display:none}}

.garage .dr-col{gap:clamp(10px,2vh,25px);padding-top:3vh;padding-bottom:3vh}
.garage .tracks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.garage .modes{gap:10px}.garage .modes button,.garage .modes button:focus-visible{min-height:clamp(74px,14vh,130px);background:#180f21b8;border:1px solid #ffebcd50;gap:18px;justify-content:flex-start}
.garage .modes svg{width:clamp(48px,5vw,76px);flex-shrink:0;color:#ff9765}.garage .modes span{flex:1}
.garage .modes small{display:block;margin-top:6px;font:600 clamp(11px,1.6vh,14px)/1.3 system-ui;text-transform:none;letter-spacing:.02em;color:#ffdebc}
.garage .tracks button{padding:6px 2px;min-height:57px;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;border:1px solid #ffebcd50;background:#180f21b8;color:#ebcbd0;font:italic 800 clamp(14px,1.31vw,22px)/1 'Barlow Condensed',sans-serif;text-transform:uppercase}
.garage .tracks svg{width:55%;height:22px;flex-shrink:0}
.garage .tracks small{display:block;margin-top:3px;white-space:nowrap;font:600 clamp(8px,.66vw,11px)/1 system-ui}
.garage .tracks button[aria-pressed=true]{border-color:#ff8858;color:#fff3df;background:#fd79432e;box-shadow:inset 0 -3px #ff8858}
.garage .tracks button[aria-pressed=true] svg{color:#ff9765}
.garage .tracks button:hover{background:#ff986045}
@media(max-aspect-ratio:1059/1000){
.garage .dr-col{gap:6px;padding:0 4px 12px}
.garage .tracks button{min-height:44px}
.garage .menu button,.garage .menu button.pri{min-height:clamp(31px,5vh,52px)}
.garage .menu{gap:2px}
}
@media(max-height:620px) and (min-aspect-ratio:106/100){
.garage .dr-col{gap:1.4vh;justify-content:flex-start}
.garage .tracks button{min-height:38px;padding:4px;font-size:15px}
.garage .tracks svg{display:none}
.garage .menu button,.garage .menu button.pri{min-height:9vh}
}
`;

export const formatTime = t => {
  if (t == null || !Number.isFinite(t)) return '--:--.--';
  const cs = Math.round(t * 100);
  return Math.floor(cs / 6000) + ':' + String(Math.floor(cs/100)%60).padStart(2,'0') + '.' + String(cs%100).padStart(2,'0');
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const delta = (d) => (d == null ? '' : (d <= 0 ? '-' : '+') + Math.abs(d).toFixed(2));

export function createHud(root, track, controls) {
  if (!document.getElementById('dr-style')) {
    const st = document.createElement('style'); st.id = 'dr-style'; st.textContent = CSS; document.head.appendChild(st);
    const lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = FONT; document.head.appendChild(lk); // optional: falls back to condensed system fonts if blocked
  }
  const dr = document.createElement('div'); dr.className = 'dr'; root.appendChild(dr);
  dr.innerHTML = '<div class="dr-race hide"></div><div class="dr-screen hide"></div>';
  const $ = q => dr.querySelector(q), race = $('.dr-race'), screen = $('.dr-screen');
  const S = { name: '', carId: null };
  let backFn = null, acts = {};
  const hud = {
    setCourse(next){
      track=next;
      Object.assign(hud,instruments(race,track,formatTime,controls));
      hud.showRace(false);
    },
    countdown(n) {
      const el = $('.dr-count');
      el.classList.toggle('hide', n == null);
      if(n == null) return;
      el.classList.toggle('go',n === 'GO');
      const b = document.createElement('b'); b.textContent=n; el.replaceChildren(b);
    },
    hint(t){ const el=$('.dr-hint'); el.classList.toggle('hide',!t); if(t && el.textContent!==t) el.textContent=t; },

    // ---- screens
    hideScreen() { race.inert=false; race.style.visibility=""; screen.classList.add('hide'); screen.innerHTML = ''; backFn = null; acts = {}; },
    getName: () => S.name, getCarId: () => S.carId,
    focusables: () => [...screen.querySelectorAll('button,input')].filter((e) => !e.disabled && e.offsetParent !== null),
    focusNext(d = 1) { const f = hud.focusables(); if (!f.length) return; const i = f.indexOf(document.activeElement); f[(i + d + f.length) % f.length].focus(); },
    focusPrev() { hud.focusNext(-1); },
    activate() { const e = document.activeElement; if (!screen.contains(e)) return hud.focusNext(); if (e.tagName === 'INPUT') hud.focusNext(); else e.click(); },
    back() { backFn && backFn(); },
  };
  function open(cls, html, actions, onBack) {
    race.inert=true; race.style.visibility="hidden";
    screen.className = 'dr-screen ' + cls; screen.innerHTML = html; acts = actions; backFn = onBack || null;
    screen.onclick = (e) => { const b = e.target.closest('[data-act]'); if (b && acts[b.dataset.act]) acts[b.dataset.act](b); };
    const f = hud.focusables(); (screen.querySelector('.pri') || f[0])?.focus();
  }
  hud.horizontal = dir => {
    const e = document.activeElement;
    if (screen.classList.contains('settings')) { hud.settingsChange?.(dir); return; }
    if (screen.contains(e) && e.type === 'range') {
      e.stepUp(dir);
      e.dispatchEvent(new Event('input'));
    } else hud.cycleCar(dir);
  };
  hud.cycleCar=dir=>{
    if(!screen.classList.contains('garage')||screen.classList.contains('hide'))return;
    if(dir<0)acts.prevCar?.();else acts.nextCar?.();
  };
  window.addEventListener('keydown', (e) => {
    if (screen.classList.contains('hide')) return;
    const inInput = e.target.tagName === 'INPUT';
    if(!inInput && screen.classList.contains('garage') && ['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();if(!e.repeat)hud.cycleCar(e.key==='ArrowLeft'?-1:1);return;
    }
    if (screen.classList.contains('settings') && !inInput) {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); hud.settingsChange(e.key === 'ArrowLeft' ? -1 : 1); return; }
      if (['q', 'e', 'Q', 'E'].includes(e.key)) { e.preventDefault(); hud.settingsTab(/q/i.test(e.key) ? -1 : 1); return; }
    }
    if (e.key === 'ArrowDown' || (!inInput && e.key === 'ArrowRight')) { e.preventDefault(); hud.focusNext(); }
    else if (e.key === 'ArrowUp' || (!inInput && e.key === 'ArrowLeft')) { e.preventDefault(); hud.focusPrev(); }
    else if (e.key === 'Enter' && inInput) { e.preventDefault(); hud.focusNext(); }
    else if (e.key === 'Escape' && backFn) { e.preventDefault(); e.stopImmediatePropagation(); backFn(); }
  });

  hud.showMenu = function (o) {
    const cars = o.cars || []; S.name = o.name ?? S.name; S.carId = o.carId ?? S.carId ?? cars[0]?.id;
    const bar = (l, v) => `<div class="bar">${l}<u><i style="width:${Math.round(v * 100)}%"></i></u></div>`;
    const go = (mode) => () => o.onStart && o.onStart(mode, S.carId, S.name.trim() || 'Driver');
    const menu = () => hud.showMenu(o);
    const arrow=(act,label,d)=>`<button data-act="${act}" aria-label="${label} car" title="${label} car" ${cars.length<2?'disabled':''}><svg viewBox="0 0 18 24" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="3" fill="none"/></svg></button>`;
    function display(){
      const i=cars.findIndex(c=>c.id===S.carId), c=cars[i];
      const count=n=>String(n).padStart(2,'0');
      screen.querySelector('.choice').innerHTML=`<div class="index">${count(i+1)} / ${count(cars.length)} ${cars.map((_,n)=>'<i class="'+(n===i?'on':'')+'"></i>').join('')}</div>
        <strong class="num">${esc(c.name)}</strong><small>${esc(c.blurb)}</small>`;
      const measures=[['Speed',c.stats.speed],['Grip',c.stats.grip],['Control',c.stats.control]];
      screen.querySelectorAll('.bars i').forEach((n,j)=>n.style.width=Math.round(measures[j][1]*100)+'%');
      screen.querySelector('.personal').textContent=track.roam?'DOWNTOWN  /  NIGHT':'BEST  '+formatTime(o.bestTime(c.id));
      screen.querySelector('[data-act="trial"]').textContent=track.roam?'Drive Houston':/^akagi/.test(track.id)?'Start lap':'Time trial';
    }
    function cycle(dir){
      if(cars.length<2)return;
      const i=cars.findIndex(c=>c.id===S.carId);
      S.carId=o.carId=cars[(i+dir+cars.length)%cars.length].id;
      o.onSelect(S.carId);display();
    }

    function venue(key,title,subtitle){
      const course=o.courses[key],pts=course.centerline.filter((p,i)=>i%6===0);
      const xs=pts.map(p=>-p.x),ys=pts.map(p=>-p.z),lo=Math.min(...xs),top=Math.min(...ys);
      const w=Math.max(...xs)-lo,h=Math.max(...ys)-top;
      const line=pts.map((p,i)=>(i?'L':'M')+Math.round(-p.x-lo)+' '+Math.round(-p.z-top)).join(' ')+(/^akagi/.test(course.id)?'Z':'');
      return `<button data-act="venue" data-course="${key}" aria-pressed="${course===track}">
        <svg viewBox="${'-25 -25 '+(w+50)+' '+(h+50)}" aria-hidden="true"><path d="${line}" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke-width="${w*.044}"/></svg>
        <span>${title}<small>${subtitle}</small></span></button>`;
    }
    open('garage', `<div class="turntable" aria-hidden="true"></div>
      <div class="dr-col"><header><div class="eyebrow">Service garage</div><h1 class="num${track.roam?' city':''}">${track.roam?'Houston <span>free roam</span>':'Dusk <span>Rally</span>'}</h1></header>
      <label>Driver name<input maxlength="16" value="${esc(S.name)}" placeholder="Driver" autocomplete="off"></label>
      ${track.roam?'':`<div class="tracks" role="group" aria-label="Select course">
        ${venue('rally','Desert','Rally · 3.01 km')}
        ${venue('momiji','Momiji Pass','Rally · 3.73 km')}
        ${venue('akagi','Akagi Park','Circuit · 2.88 km')}
        ${venue('akagi2','Akagi After Rain','Circuit · 2.88 km · new 350Z feel')}
      </div>`}
      <div class="menu"><button class="pri" data-act="trial"></button>${track.roam?'':'<button data-act="online">Race online</button><button data-act="lb">Leaderboard</button>'}<button data-act="ctl">Settings</button><button data-act="back">Change mode</button></div></div>
      <div class="tip">↔ &nbsp; Drag to rotate</div>
      <div class="spec">
        <div class="chooser" role="group" aria-label="Choose your car">
          ${arrow('prevCar','Previous','M14 2L4 12L14 22')}
          <div class="choice" aria-live="polite" aria-atomic="true"></div>
          ${arrow('nextCar','Next','M4 2L14 12L4 22')}
        </div>
        <div class="bars">${bar('Speed',0)}${bar('Grip',0)}${bar('Control',0)}<small class="personal"></small></div>
      </div>`,
    {
      venue:b=>{
        o.onCourse(b.dataset.course);
        screen.querySelectorAll('[data-course]').forEach(btn=>btn.setAttribute('aria-pressed',btn===b));
        display();
      },
      prevCar:()=>cycle(-1),nextCar:()=>cycle(1),
      trial: go('trial'), online: go('online'), lb: () => o.onLeaderboard && o.onLeaderboard(),
      ctl: () => (o.onControls ? o.onControls() : hud.showControls(menu, o.settings)), back: o.onBack,
    }, o.onBack);
    display();
    screen.querySelector('input').oninput = (e) => { o.name = S.name = e.target.value; };
  };
  hud.showLauncher = function (o) {
    const icon = (box, d) => `<svg viewBox="${box}" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none"/></svg>`;
    open('garage', `<div class="dr-col"><header><div class="eyebrow">Service garage</div><h1 class="num">Dusk <span>Rally</span></h1></header>
      <div class="menu modes" role="group" aria-label="Choose a mode">
        <button data-act="rally">${icon('-3 -3 82 49', 'M2 40C14 40 12 8 28 8S36 34 50 34S60 4 74 4')}<span>Rally<small>Timed stages: Desert, Momiji Pass, two Akagi circuits</small></span></button>
        <button data-act="houston">${icon('-3 -4 82 49', 'M0 40H17V14H28V40H35V4H46V40H52V23H65V40H76M40 4V0')}<span>Houston free roam<small>Downtown at night, with street races</small></span></button>
      </div></div>`, { rally: o.onRally, houston: o.onHouston });
  };
  // Settings, Forza Horizon style: tabs across the top, one row per setting, help for the focused row on the right.
  // settings: { style, tcs, stability, abs (Houston only, null in Rally), steering, brakes }
  hud.showControls = function (onBack, settings) {
    const STYLE = { realistic: 'Realistic', arcade: 'Arcade', drift: 'Drift' }, onOff = { true: 'On', false: 'Off' };
    const rows = [
      { tab: 'Driving', key: 'style', label: 'Driving style', options: STYLE, help: {
        realistic: 'Real weight transfer and tyre grip, tuned to be forgiving at the limit. Brake before corners, feed in the throttle on the way out.',
        arcade: 'Big grip and quick steering. Tap the brake or handbrake while turning at speed to start a drift, hold the throttle to keep it.',
        drift: 'The loose rear-drive setup from before: squeeze the right trigger to build a slide, lift off to straighten up.' } },
      { tab: 'Assists', key: 'tcs', label: 'Traction control', options: onOff, help: 'Stops the driven wheels spinning when you push the throttle. Turn it off for power slides. Realistic style only.' },
      { tab: 'Assists', key: 'stability', label: 'Stability control', options: onOff, help: 'Catches slides before they turn into spins by easing the car straight. Realistic style only.' },
      { tab: 'Assists', key: 'abs', label: 'Anti-lock brakes', options: onOff, help: 'Keeps the wheels turning under hard braking so you can still steer. Off: wheels can lock and the car slides straight on.' },
      { tab: 'Controls', key: 'steering', label: 'Steering sensitivity', range: true, help: 'How fast the left stick turns the wheels near the centre. Higher is quicker.' },
      { tab: 'Controls', key: 'brakes', label: 'Brake sensitivity', range: true, help: 'Lower for gentler braking with the left trigger or S. Higher bites sooner.' },
    ].filter(r => settings[r.key] != null);
    const tabs = [...new Set(rows.map(r => r.tab)), 'Button layout'];
    const keys = [['Throttle', 'W or Up', 'Right trigger'], ['Brake, reverse', 'S or Down', 'Left trigger'], ['Steer', 'A / D or arrows', 'Left stick'], ['Handbrake', 'Space', 'A'],
      ['Start a race at a flag', 'Enter', 'X'], ['Camera', 'C', 'Y'], ['Reset to road', 'R', 'View'], ['City map', 'M', ''], ['Pause', 'Esc', 'Menu'], ['Settings tabs', 'Q / E', 'LB / RB']];
    let tab = 0;
    const value = r => r.range ? `<span class="sbar"><i style="width:${settings[r.key]}%"></i></span><b>${settings[r.key]}%</b>` : `<b>‹&nbsp; ${r.options[settings[r.key]]} &nbsp;›</b>`;
    function draw(focusKey) {
      const list = rows.filter(r => r.tab === tabs[tab]);
      open('settings', `<div class="set">
        <header><h2 class="num">Settings</h2><nav role="tablist">${tabs.map((t, i) => `<button role="tab" tabindex="-1" data-act="tab" data-i="${i}" aria-selected="${i === tab}">${t}</button>`).join('')}</nav></header>
        <div class="set-body"><div class="set-rows">${list.length ? list.map(r => `<button class="srow" data-act="row" data-key="${r.key}"><span>${r.label}</span><span class="val">${value(r)}</span></button>`).join('')
          : `<table>${['<tr><th>Action</th><th>Keyboard</th><th>Controller</th></tr>', ...keys.map(k => `<tr><td>${k[0]}</td><td>${k[1]}</td><td>${k[2]}</td></tr>`)].join('')}</table>`}</div>
        <aside><h3></h3><p></p></aside></div>
        <footer><span><kbd>LB</kbd><kbd>RB</kbd> Tabs</span><span><kbd>◀</kbd><kbd>▶</kbd> Change</span><span><kbd>B</kbd> Back</span></footer></div>`,
        { tab: b => { tab = +b.dataset.i; draw(); }, row: b => change(b.dataset.key, 1) }, onBack);
      const aside = screen.querySelector('aside');
      const explain = el => { const r = rows.find(x => x.key === el?.dataset?.key); aside.querySelector('h3').textContent = r ? r.label : tabs[tab];
        aside.querySelector('p').textContent = r ? (typeof r.help === 'string' ? r.help : r.help[settings[r.key]]) : 'Keyboard and controller buttons.'; };
      screen.firstElementChild.addEventListener('focusin', e => explain(e.target));
      const first = (focusKey && screen.querySelector(`[data-key="${focusKey}"]`)) || screen.querySelector('.srow');
      first ? first.focus() : explain(null);
    }
    function change(key, dir) {
      const r = rows.find(x => x.key === key); if (!r) return;
      if (r.range) settings[key] = Math.max(0, Math.min(100, settings[key] + 5 * dir));
      else { const o = Object.keys(r.options), i = o.indexOf(String(settings[key])); const v = o[(i + dir + o.length) % o.length]; settings[key] = v === 'true' ? true : v === 'false' ? false : v; }
      draw(key);
    }
    hud.settingsTab = dir => { if (!screen.classList.contains('settings')) return; tab = (tab + dir + tabs.length) % tabs.length; draw(); };
    hud.settingsChange = dir => { const k = document.activeElement?.dataset?.key; if (k) { change(k, dir); return true; } return false; };
    draw();
  };
  hud.showLeaderboard = function (rows, o = {}) {
    const body = rows.length ? `<table><tr><th>Rank</th><th>Driver</th><th>Car</th><th>Time</th></tr>${rows.map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${r.rank ?? i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.car || '')}</td><td class="num">${formatTime(r.time)}</td></tr>`).join('')}</table>` : '<p>No times yet. Set one in time trial.</p>';
    open('mid', `<div class="dr-col"><h2 class="num">${esc(o.title || 'Leaderboard')}</h2>${body}<button class="pri" data-act="b">Back</button></div>`, { b: o.onBack }, o.onBack);
  };
  hud.showLobby = function (o = {}) { // {players:[{name,car,state,you}], note?, onStart?, onBack}
    const rows = (o.players || []).map(r => `<tr class="${r.you ? 'you' : ''}"><td>${esc(r.name)}</td><td>${esc(r.car)}</td><td>${esc(r.state)}</td></tr>`).join('');
    open('mid', `<div class="dr-col"><h2 class="num">Online lobby</h2>${o.note ? `<p>${esc(o.note)}</p>` : ''}${rows ? `<table><tr><th>Driver</th><th>Car</th><th>Status</th></tr>${rows}</table>` : ''}
      <div class="menu">${o.onStart ? '<button class="pri" data-act="s">Start race for everyone</button>' : ''}<button data-act="b">Back</button></div></div>`, { s: o.onStart, b: o.onBack }, o.onBack);
  };
  hud.showResults = function (r, o = {}) {
    const d = r.best != null ? r.time - r.best : null, sp = (r.splits || []).map((s, i) => { const t = typeof s === 'object' ? s.t : s, dl = typeof s === 'object' ? s.delta : null; return `<tr><td>Split ${i + 1}</td><td class="num">${formatTime(t)}</td><td class="dl ${dl == null ? '' : dl <= 0 ? 'up' : 'dn'}">${delta(dl)}</td></tr>`; }).join('');
    open('mid', `<div class="dr-col"><h2 class="num">${track.race?'Race complete':/^akagi/.test(track.id)?'Lap complete':'Stage complete'}</h2><div class="res num">${formatTime(r.time)}</div>
      <p>${r.best != null ? `Best ${formatTime(r.best)}${d != null && d !== 0 ? ` <span class="dl ${d < 0 ? 'up' : 'dn'}">${delta(d)}</span>` : ''}` : ''}${r.rank ? (track.race ? ` &nbsp; Finished P${r.rank} of 6` : ` &nbsp; Rank ${r.rank}`) : ''}</p>
      ${sp ? `<table>${sp}</table>` : ''}<div class="menu">${o.onContinue ? '<button class="pri" data-act="k">Keep driving</button><button data-act="r">Race again</button>' : '<button class="pri" data-act="r">Retry</button>'}<button data-act="m">Menu</button></div></div>`, { r: o.onRetry, m: o.onMenu, k: o.onContinue }, o.onContinue || o.onMenu);
  };
  hud.showPause = function (o = {}) {
    open('mid', `<div class="dr-col"><h2 class="num">Paused</h2><div class="menu"><button class="pri" data-act="a">Resume</button><button data-act="ctl">Settings</button><button data-act="b">Restart</button><button data-act="c">Menu</button><button data-act="d">Change mode</button></div><p>C or Y switches the camera and HUD. ${track.roam?'Press M for the downtown map. R returns you to the road. Map data © OpenStreetMap contributors, ODbL.':'In chase view, click the map to zoom or the speedometer to change units.'}</p></div>`, { a: o.onResume, ctl: () => hud.showControls(() => hud.showPause(o), o.settings), b: o.onRestart, c: o.onMenu, d: o.onModes }, o.onResume);
  };
  return hud;
}
