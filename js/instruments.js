// Points and headings are in the game's frame (+X is left, +Z is forward).
const clamp = n => Math.max(0, Math.min(1, n));
const pad = n => String(n).padStart(2, '0');
const distance = m => m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.ceil(Math.max(0, m)) + ' m';
function write(el, value) { if (el.textContent !== String(value)) el.textContent = value; }

// Sample heading change over 50 m. Merge consecutive bends of the same sign.
// Caps use the measured radius of each bend, not the driver's speed.
export function readRoad(track) {
  const pts = track.centerline;
  const turns = [];
  let current = null;
  for (let i = 12; i < pts.length - 12; i += 2) {
    const p = pts[i], a = pts[i - 12], b = pts[i + 12];
    const change = Math.atan2(a.dirZ*b.dirX - a.dirX*b.dirZ, a.dirZ*b.dirZ + a.dirX*b.dirX);
    const curve = Math.abs(change) / (b.s - a.s);
    if (curve < .0032 || p.s >= track.finishS) continue;
    const left = change > 0;
    if (!current || current.left !== left || p.s - current.end > 44) {
      current = { left, s: p.s, end: p.s, peak: curve };
      turns.push(current);
    }
    current.end = p.s;
    current.peak = Math.max(curve,current.peak);
  }
  return turns.filter(t => t.end - t.s >= 24).map(t => ({
    ...t, grade: t.peak > .024 ? 1 : t.peak > .018 ? 2 : t.peak > .013 ? 3 : t.peak > .009 ? 4 : t.peak > .006 ? 5 : 6
  }));
}

const icons = {
 camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
 pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
 time: '<circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 4V2m0 8v4l3 1m3-7 2-2"/>',
 expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6M4 14v6h6"/>',
 flag: '<path d="M5 22V3c5-4 9 4 15 0v11c-6 4-10-4-15 0"/>'
};
function icon(k) { return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">'+icons[k]+'</svg>'; }
function revDial() {
  const point = (a,r) => [123+r*Math.sin(a),124-r*Math.cos(a)].map(v => v.toFixed(2)).join(',');
  let ticks = '';
  for(let i=0;i<40;i++){
    const a = (-119 + 238*i/40)*Math.PI/180, b = a + .075;
    ticks += '<polygon points="'+[point(a,109),point(a,94),point(b,94),point(b,109)].join(' ')+'"/>';
  }
  return '<svg class="arc" viewBox="0 0 246 200" aria-hidden="true"><path d="M20 181 A117 117 0 1 1 226 181" fill="none" stroke="#fff6" stroke-width="1"/>'+ticks+'</svg>';
}

export function instruments(el, track, formatTime, controls) {
  const start = track.progressAt(track.start.pos.x, track.start.pos.z);
  const length = track.finishS - start;
  const fraction = s => clamp((s-start)/length);
  const bends = track.roam?[]:readRoad(track);
  el.classList.toggle("free",!!track.roam);
  const $ = q => el.querySelector(q);
  el.dataset.view = 'chase';
  el.innerHTML = `
    <div class="timing">
      <div class="session chase-only"><i class="checks"></i><span></span></div>
      <div class="clock">${icon('time')}<b class="dr-timer num">0:00.00</b><b class="mini-gear num">1</b></div>
      <div class="best chase-only"></div>
    </div>
    <div class="pace chase-only"><svg viewBox="0 0 58 58" aria-hidden="true"><path/></svg><div><b class="direction"></b><strong class="to-bend num"></strong></div></div>
    <div class="tools">
      <button class="inspect" style="display:none" aria-keyshortcuts="V" title="C5 interior view (V)"><span>Cabin</span><kbd>V</kbd></button>
      <button class="perspective" aria-keyshortcuts="C">${icon('camera')}<span></span><kbd>C</kbd></button>
      <button class="pause" aria-label="Pause race" title="Pause (Esc)">${icon('pause')}</button>
    </div>
    <button class="route chase-only" aria-label="Toggle route map zoom" aria-pressed="false" title="Switch between full stage and nearby road">
      <canvas width="500" height="254"></canvas><i>${icon('expand')}</i>
      <span class="route-footer"><strong class="remaining"></strong><span class="surface"></span></span>
    </button>
    <button class="tach chase-only" aria-label="Toggle speed units" title="Switch between km/h and mph">
      ${revDial()}<span class="dr-speed num"></span><span class="units">KM/H</span>
      <span class="dr-gear num"></span><span class="rpm-readout"></span>
    </button>
    <div class="stage-line chase-only">
      <div class="stage-values"><b class="sector"></b><b class="percent"></b></div>
      <div class="dr-prog"><i></i>${track.checkpoints.slice(0,-1).map(cp=>'<u style="left:'+fraction(cp.s)*100+'%"></u>').join('')}<span class="me"></span></div>
    </div>
    <div class="dr-split" role="status"><b class="num"></b><small></small></div>
    <div class="dr-count num hide"></div><div class="dr-hint hide" role="status"></div>`;
  const camera = $('.perspective'), tach = $('.tach'), route = $('.route');
  const clock = $('.dr-timer'), speed = $('.dr-speed'), gear = $('.dr-gear'), mini = $('.mini-gear');
  const rpm = $('.rpm-readout'), units = $('.units'), ticks = [...el.querySelectorAll('.arc polygon')];
  const prog = $('.dr-prog'), rivals = [], driver = $('.me'), bar = $('.dr-prog i'), sector = $('.sector');
  const road = $('.surface'), left = $('.remaining'), percent = $('.percent'), split = $('.dr-split');
  const pace = $('.pace'), arrow = $('.pace path'), turn = $('.direction'), away = $('.to-bend');
  const points = track.centerline, map = $('canvas'), ctx = map.getContext('2d');
  const lo = Math.min(...points.map(p=>-p.x)), hi = Math.max(...points.map(p=>-p.x));
  const north = Math.max(...points.map(p=>p.z)), south = Math.min(...points.map(p=>p.z));
  const scale = Math.min(211/(hi-lo),99/(north-south));
  let mode, zoom = false, mph = false, steps = -1, speedKmh = 0, splitTimer, lastMap = -1, lastBend, splitIndex = 0;
  const surfaceLabels = {tarmac:'Tarmac',gravel:'Gravel',packed:'Sand',sand:'Deep sand',verge:'Verge'};
  function setView(view) {
    mode = view; el.dataset.view = mode; lastMap = -1;
    const chase = view === 'chase';
    write(camera.querySelector('span'),chase ? 'Chase' : 'Cockpit');
    camera.title = 'Switch to '+(chase?'cockpit':'chase')+' (C / Y)';
    camera.setAttribute('aria-label',camera.title);
  }
  const inspect=$('.inspect');
  inspect.onclick=()=>{controls.detail();inspect.blur()};
  camera.onclick = () => controls.camera();
  $('.pause').onclick = () => controls.pause();
  tach.onclick = () => {mph=!mph; write(units,mph?'MPH':'KM/H'); displaySpeed();};
  route.onclick = () => {zoom=!zoom; route.setAttribute('aria-pressed',String(zoom));lastMap=-1;};
  const city=track.roam?controls.cityMap(track,map,route):null; // houston-map.js loads with Houston only
  if(city){mph=true;write(units,'MPH');}
  function displaySpeed() {write(speed,Math.round(speedKmh * (mph ? 0.621371 : 1)));}
  function drawMap(car,s) {
    const now = performance.now();
    if (lastMap>=0 && now-lastMap<50) return;
    lastMap=now;
    const q=car.quat, heading=Math.atan2(-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
    ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,250,127);
    const project = (p) => {
      if(!zoom) return [125+(-p.x-(hi+lo)/2)*scale,65-(p.z-(north+south)/2)*scale];
      const x=car.pos.x-p.x,y=car.pos.z-p.z;
      return [125+.53*(x*Math.cos(heading)+y*Math.sin(heading)),90+.53*(y*Math.cos(heading)-x*Math.sin(heading))];
    };
    ctx.lineCap='round';ctx.lineJoin='round';
    function trace(color,width,end) {
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      for (let i=0;i<points.length && points[i].s<=end;i+=zoom?2:5) ctx.lineTo(...project(points[i]));
      ctx.stroke();
    }
    trace('#160e28',zoom?11:7,track.finishS);trace('#fff0d7',zoom?6:3,track.finishS);trace('#ff794e',zoom?6:3,s);
    for (const cp of track.checkpoints) {
      const [x,y]=project(cp);
      ctx.fillStyle='#1b1128';ctx.fillRect(x-4,y-4,8,8);
      ctx.fillStyle=cp.s<=s?'#ff794e':'#ffce75';ctx.fillRect(x-2.5,y-2.5,5,5);
      if(cp.finish) {
        ctx.fillStyle='#fff7ec';ctx.fillRect(x-1,y-15,2,13);
        for(let i=0;i<4;i++) for(let j=0;j<3;j++){ctx.fillStyle=(i+j)%2?'#211631':'#fff7ec';ctx.fillRect(x+1+i*3,y-15+j*3,3,3);}
      }
    }
    const [x,y]=project(car.pos);
    ctx.save();ctx.translate(Math.max(10,Math.min(240,x)),Math.max(12,Math.min(117,y)));ctx.rotate(zoom?0:heading);
    ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,7);ctx.lineTo(0,4);ctx.lineTo(-7,7);ctx.closePath();
    ctx.lineWidth=3;ctx.strokeStyle='#180c2b';ctx.stroke();ctx.fillStyle='#60ffdc';ctx.fill();ctx.restore();
  }
  function notes(s){
    // Advance the call before the exit, giving time to prepare for linked corners.
    const bend=bends.find(b=>b.end-Math.min(95,(b.end-b.s)/3)>=s);
    if(lastBend!==bend || !arrow.hasAttribute('d')){
      lastBend=bend;
      const sharp=bend?.grade<=3;
      arrow.setAttribute('d',!bend?'M28 50V9M13 24L28 9L43 24':sharp?'M13 49V30Q13 20 24 20H45M34 9L45 20L34 31':'M13 49V39Q13 34 18 29L37 10M21 10H37V26');
      arrow.setAttribute('transform',bend?.left?'translate(58 0) scale(-1 1)':'');
      pace.dataset.sharp=String(sharp);
      write(turn,bend?(bend.left?'Left ':'Right ')+bend.grade:'Finish');
    }
    write(away, bend && s>=bend.s?'Now':distance((bend?.s??track.finishS)-s));
  }
  function setRivals(list) {
    while (rivals.length<list.length) {const dot=document.createElement('span');prog.appendChild(dot);rivals.push(dot);}
    rivals.forEach((dot,i)=>{const r=list[i];dot.hidden=!r;if(r){dot.style.left=fraction(r.progress01*track.finishS)*100+'%';dot.title=r.name;}});
  }
  return {
    setView, setRivals,
    carType(id,viewing=false){
      inspect.style.display=id==='c5'?'flex':'none';
      inspect.setAttribute('aria-pressed',String(viewing));
      inspect.title=viewing?'Driver view (V)':'C5 interior view (V)';
      write(inspect.querySelector('span'),viewing?'Driver':'Cabin');
    },
    showRace(on=true){
      if(!on&&city&&route.classList.contains('full'))route.click();
      el.classList.toggle('hide',!on);clearTimeout(splitTimer);split.classList.remove('on');setRivals([]);splitIndex=0;lastMap=-1;
    },
    begin(view,online,best){
      setView(view);write($('.session span'),track.roam?'Houston  /  Free roam':track.race?track.name:online?'Live race':/^akagi/.test(track.id)?'Akagi · Lap 1/1':track.id==='momiji'?'Momiji Pass':'Time trial');
      write($('.best'),best!=null?'PB  '+formatTime(best):'');
    },
    setTime(t){if(!track.roam)write(clock,formatTime(t));},
    telemetry(car,progress,location){
      const g=car.gear<0?'R':car.gear===0?'N':car.gear;
      write(mini,g);
      const rev=clamp(car.rpm/car.spec.redline);
      el.classList.toggle('shift',rev>.925);
      if(city){
        const {r}=track.nearest(car.pos.x,car.pos.z);
        write(clock,r.name);write(left,(progress/1609.344).toFixed(2)+' MI');
        write(road,route.classList.contains('full')?'M  Close':'M  Map');city(car);
      }
      if(mode==='cockpit')return;
      speedKmh=Math.abs(car.speedKmh);displaySpeed();write(gear,g);
      const n=Math.round(rev*40);
      if(n!==steps){steps=n;ticks.forEach((tick,i)=>tick.classList.toggle('lit',i<n));}
      write(rpm,Math.round(car.rpm/50)*50+' RPM');
      if(city)return;
      const p=fraction(progress), pct=(p*100).toFixed(2)+'%';
      driver.style.left=pct;bar.style.width=pct;
      write(sector,'Sector '+pad(Math.min(track.checkpoints.length,splitIndex+1))+' / '+pad(track.checkpoints.length));
      write(percent,Math.floor(p*100)+'%');write(left,distance(track.finishS-Math.max(start,progress))+' left');
      const surface=car.wheels.find(w=>w.grounded)?.surface || 'air';
      write(road,surfaceLabels[surface]||surface);road.classList.toggle('loose',surface==='packed'||surface==='sand'||surface==='verge');
      drawMap(car,location);notes(location);
    },
    split(i,t,d){
      splitIndex=i;
      const b=split.querySelector('b');
      b.className='num '+(d==null?'':d<=0?'up':'dn');
      write(b,d==null?formatTime(t):(d>0?'+':'−')+Math.abs(d).toFixed(2));
      write(split.querySelector('small'),'Split '+pad(i)+(d==null?'':'  /  '+formatTime(t)));
      split.classList.add('on');clearTimeout(splitTimer);splitTimer=setTimeout(()=>split.classList.remove('on'),2800);
    }
  };
}
