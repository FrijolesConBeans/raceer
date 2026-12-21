import { instruments } from './instruments.js';
// Menus:  showMenu({cars:[{id,name,blurb,stats:{speed,grip,control}}], name, carId, onStart(mode,carId,name), onLeaderboard(), onControls?(), onBack?})
//           mode is 'trial' | 'online'. Controls screen is built in.  getName() / getCarId() read the current choices.
//         showLeaderboard(rows:[{name,time,car?,you?}], {onBack, title?}) | showResults({time,best,splits,rank}, {onRetry,onMenu})
//         showPause({onResume,onRestart,onMenu}) | hideScreen()
// Nav (gamepad/keyboard): focusNext() focusPrev() activate() back()   (arrows/Enter/Esc are also handled here while a screen is open)
// Also exports formatTime(seconds).
const FONT = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,700;1,800&family=Barlow:wght@400;500;600&display=swap';
const CSS = `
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
@media (max-width:640px){.dr .cars{grid-template-columns:1fr}}`;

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
    ...instruments(race,track,formatTime,controls),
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
  window.addEventListener('keydown', (e) => {
    if (screen.classList.contains('hide')) return;
    const inInput = e.target.tagName === 'INPUT';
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
    open('', `<div class="dr-col"><h1 class="num">Dusk Rally</h1><p>One stage. Gravel into tarmac, driven into the sunset.</p>
      <label>Driver name<input maxlength="16" value="${esc(S.name)}" placeholder="Your name" autocomplete="off"></label>
      <div class="cars" role="radiogroup" aria-label="Car">${cars.map((c) => `<button class="car" role="radio" data-act="car" data-id="${esc(c.id)}" aria-pressed="${c.id === S.carId}"><strong>${esc(c.name)}</strong><small>${esc(c.blurb || '')}</small>${bar('Speed', c.stats?.speed ?? 0.5)}${bar('Grip', c.stats?.grip ?? 0.5)}${bar('Control', c.stats?.control ?? 0.5)}</button>`).join('')}</div>
      <div class="menu"><button class="pri" data-act="trial">Time trial</button><button data-act="online">Race online</button><button data-act="lb">Leaderboard</button><button data-act="ctl">Controls</button></div></div>`,
    {
      car: (b) => { S.carId = b.dataset.id; screen.querySelectorAll('.car').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
      trial: go('trial'), online: go('online'), lb: () => o.onLeaderboard && o.onLeaderboard(),
      ctl: () => (o.onControls ? o.onControls() : hud.showControls(menu)),
    });
    screen.querySelector('input').oninput = (e) => { S.name = e.target.value; };
  };
  hud.showControls = function (onBack) {
    const row = (a, k, p) => `<tr><td>${a}</td><td>${k}</td><td>${p}</td></tr>`;
    open('mid', `<div class="dr-col"><h2 class="num">Controls</h2><p>Chase shows the route and turn grades. 1 is tightest, 6 is fastest. Click the map to zoom or the speedometer for mph. Cockpit keeps the timer and gear.</p><table><tr><th>Action</th><th>Keyboard</th><th>Gamepad</th></tr>
      ${row('Throttle', 'W or Up', 'Right trigger')}${row('Brake, reverse', 'S or Down', 'Left trigger')}${row('Steer', 'A / D or arrows', 'Left stick')}${row('Handbrake', 'Space', 'A')}
      ${row('Camera + HUD', 'C', 'Y')}${row('Reset to road', 'R', 'Back')}${row('Pause', 'Esc', 'Start')}</table><button class="pri" data-act="b">Back</button></div>`, { b: onBack }, onBack);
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
    open('mid', `<div class="dr-col"><h2 class="num">Stage complete</h2><div class="res num">${formatTime(r.time)}</div>
      <p>${r.best != null ? `Best ${formatTime(r.best)}${d != null && d !== 0 ? ` <span class="dl ${d < 0 ? 'up' : 'dn'}">${delta(d)}</span>` : ''}` : ''}${r.rank ? ` &nbsp; Rank ${r.rank}` : ''}</p>
      ${sp ? `<table>${sp}</table>` : ''}<div class="menu"><button class="pri" data-act="r">Retry</button><button data-act="m">Menu</button></div></div>`, { r: o.onRetry, m: o.onMenu }, o.onMenu);
  };
  hud.showPause = function (o = {}) {
    open('mid', `<div class="dr-col"><h2 class="num">Paused</h2><div class="menu"><button class="pri" data-act="a">Resume</button><button data-act="b">Restart</button><button data-act="c">Menu</button></div><p>C or Y switches the camera and HUD. In chase view, click the map to zoom or the speedometer to change units.</p></div>`, { a: o.onResume, b: o.onRestart, c: o.onMenu }, o.onResume);
  };
  return hud;
}
