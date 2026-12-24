import {C5_SIDE} from './c5-cabin.js';
import {createCircuit} from './circuit.js';
import {buildPark} from './park.js';
import { createGarage } from './garage.js';
// Game loop + wiring: menu -> countdown -> stage -> results. Fixed 60 Hz sim, interpolated render.
import * as THREE from 'three';
import { createTrack } from './track.js';
import { C5_BRAKE_DEFAULT, CARS, createCar, stepCar, resetCar, wheelLocal } from './physics.js';
import { createInput } from './input.js';
import { createRecorder, encodeGhost, decodeGhost, sampleGhost } from './ghost.js';
import { buildWorld, createDust } from './world.js';
import { buildCar, hasModel, poseCar, WHEEL_HINTS, initCarEnv, loadCarModels, loadCar } from './cars.js';
import { createCameraRig } from './camera.js';
import { createHud } from './hud.js';
import { createNet } from './net.js';

const DT = 1 / 60, V3 = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const MAX_PR = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(MAX_PR);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
let scene;
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 3000);
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

initCarEnv(renderer);
CARS.kaze = { ...CARS.gt }; // Kaze: its own body, the 350Z's physics (spec id stays 'gt')
// Two modes, each loads only its own courses, code and cars. Houston's modules are fetched on its first visit.
const MODE_CARS = { rally: ['gt', 'kaze', 'c5'], houston: ['gt', 'c5', 'svj', 'm4'] }, RALLY_COURSES = ['rally', 'momiji', 'akagi', 'akagi2'];
const courses = {};
let allModels = null, city = null, rain = null; // allModels resolves when the mode's cars have streamed in; city = Houston modules; rain = Akagi After Rain (scenery + its own 350Z physics)
async function loadRally() {
  courses.rally ??= createTrack(); courses.momiji ??= createTrack('momiji'); courses.akagi ??= createCircuit();
  if (rain) return;
  const [look, z] = await Promise.all([import('./akagi-rain.js'), import('./z350.js')]); rain = { ...look, ...z };
  courses.akagi2 = { ...courses.akagi, id: 'akagi2', name: 'Akagi After Rain', wet: true };
}
async function loadHouston() {
  if (city) return;
  const [h, race, night, map, shop] = await Promise.all([import('./houston.js'), import('./race.js'), import('./night.js'), import('./houston-map.js'), import('./commerce.js')]);
  city = { ...race, ...night, gus: shop.gus }; hudControls.cityMap = map.cityMap;
  courses.houston = h.createHouston();
  // The two races live in Houston free roam: drive into a marker and press Enter / X. They reuse the city (built once).
  const keys = Object.keys(race.RACES).map(k => 'h' + k);
  for (const key of keys) courses[key] = race.createCityRace(courses.houston, key.slice(1));
  courses.houston.raceSpots = keys.map(key => ({ key, name: courses[key].name, x: courses[key].start.pos.x, z: courses[key].start.pos.z, heading: courses[key].start.heading }));
}
let track=null, world, dust;
const venues=new Map();
function loadVenue(course){
  const place=course.base||course;
  if(!venues.has(place)){
    const stage=new THREE.Scene();
    const build=place.roam?city.buildHouston:place.id==='akagi2'?rain.buildAkagiRain:place.id==='akagi'?buildPark:buildWorld;
    venues.set(place,{scene:stage,world:build(stage,renderer,place),dust:createDust(stage)});
  }
  ({scene,world,dust}=venues.get(place));
  if(place.raceSpots&&!place.markers){place.markers=buildRaceMarkers(place.raceSpots);scene.add(place.markers);}
  if(place.markers)place.markers.visible=!!course.roam;
  for(const c of Object.values(courses))if(c.base){
    if(c.base===place&&!c.decor){c.decor=city.buildRaceDecor(THREE,c).group;scene.add(c.decor);}
    if(c.decor)c.decor.visible=c===course;
  }
}
renderer.toneMapping=THREE.ACESFilmicToneMapping;
function recordKey(id){return track.id ? track.id+'_'+id : id}
function personal(id){return 'pb.'+recordKey(id)}

let cameraRequest = false, pauseRequest = false, detailRequest = false;
addEventListener('keydown',e=>{
  if(e.code==='KeyV'&&!e.repeat&&!e.target?.closest?.('input,textarea'))detailRequest=true;
});
const rig = createCameraRig(camera), net = createNet();
const hudControls = {
  detail: () => { detailRequest=true; },
  camera: () => { cameraRequest = true; },
  pause: () => { pauseRequest = true; }
};
const hud = createHud(document.getElementById('hud'), track, hudControls);
const input = createInput(window);
const boot = document.getElementById('boot'); boot.style.display = 'none';

const store = { get(k) { try { return JSON.parse(localStorage.getItem('dr.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('dr.' + k, JSON.stringify(v)); } catch {} } };
input.sensitivity = store.get('padSensitivity');
const savedBrake = store.get('c5BrakeSensitivity');
let brakeSensitivity = Number.isFinite(savedBrake) ? Math.max(0,Math.min(savedBrake,100)) : C5_BRAKE_DEFAULT;
// Houston-only driving settings (Rally keeps its own physics: null hides them there).
const roam = { style: store.get('roamStyle') ?? (store.get('roamHandling') === 'drift' ? 'drift' : 'realistic'), tcs: store.get('roamTcs') ?? true, stability: store.get('roamStability') ?? true, abs: store.get('roamAbs') ?? true };
const roamSetting = (k, key) => ({ get() { return G.gameMode === 'houston' ? roam[k] : null; }, set(v) { roam[k] = v; store.set(key, v); }, enumerable: true });
const settings = {
  get brakes() { return brakeSensitivity; },
  set brakes(percent) {
    brakeSensitivity = percent;
    store.set('c5BrakeSensitivity', percent);
  },
  get steering() { return input.sensitivity; },
  set steering(percent) {
    input.sensitivity = percent;
    store.set('padSensitivity', input.sensitivity);
  }
};
Object.defineProperties(settings, { style: roamSetting('style', 'roamStyle'), tcs: roamSetting('tcs', 'roamTcs'), stability: roamSetting('stability', 'roamStability'), abs: roamSetting('abs', 'roamAbs') });
function selectCourse(key){
  const next=courses[key];
  if(!next||next===track&&scene)return;
  if(scene){
    dropView(view);view=null;
    for(const other of remoteViews.values())dropView(other);
    remoteViews.clear();for(const label of tags.values())label.remove();tags.clear();
  }
  track=next; rig.snap();
  loadVenue(track);hud.setCourse(track);net.setCourse(key);
  if(!track.roam)store.set('course',key); // Rally remembers its venue
  if(car)spawn(G.carId);
}
const CAR_INFO = [ // every car; each mode offers MODE_CARS[mode]
  { id: 'gt', name: 'Dusk GT', blurb: 'AWD  ·  350Z  /  V6', type:'Rally coupe', stats: { speed: 0.84, grip: 0.8, control: 0.72 } },
  { id:'kaze', name:'Kaze Coupe', blurb:'RWD  ·  3.5  /  V6', type:'Original coupe', stats:{speed:.84,grip:.8,control:.72} },
  { id:'c5', name:'Corvette C5', blurb:'RWD  ·  C5  /  V8', type:'Sport coupe', stats:{speed:.97,grip:.76,control:.64} },
  { id:'svj', name:'SVJ Roadster', blurb:'AWD  ·  SVJ  /  V12', type:'Supercar', stats:{speed:1,grip:.94,control:.72} },
  { id:'m4', name:'M4 GTS', blurb:'RWD  ·  M4 GTS  /  I6 turbo', type:'Track coupe', stats:{speed:.95,grip:.9,control:.82} },
];

// ---- car views: model origin is the ground under the wheels; physics origin is the body centre
function makeView(id, opts) {
  const v = buildCar(id, opts), holder = new THREE.Group(), spec = CARS[id], hint = WHEEL_HINTS[id];
  const pw = [0, 1, 2, 3].map(i => wheelLocal(spec, i));
  const dz = (pw[0].z + pw[2].z) / 2 - (hint.pos[0][2] + hint.pos[2][2]) / 2;
  v.group.position.set(0, pw[0].y - hint.pos[0][1], dz);
  holder.add(v.group); scene.add(holder); world?.dressCar?.(v.group);
  v.holder = holder; v.base = pw[0].y; v.hintY = hint.pos.map(p => p[1]);
  v.eye = { cockpit: { position: v.cockpit.position.clone().add(v.group.position) } };
  if(id==='c5')v.eye.side=new V3(...C5_SIDE).add(v.group.position);
  v.restY=spec.wheelRadius+.17; // body height at rest on flat ground (AI cars are placed, not simulated)
  return v;
}
function applyPose(v, pos, quat, st) {
  v.holder.position.set(pos.x, pos.y, pos.z); v.holder.quaternion.set(quat.x, quat.y, quat.z, quat.w);
  if (st) { poseCar(v, st); st.wheels.forEach((w, i) => { if (w.y != null) v.wheels[i].position.y = v.hintY[i] + (w.y - v.base); }); }
  else v.wheels.forEach((w, i) => { if (i < 2) w.rotation.y = 0; });
}
function dropView(v) { if (!v) return; scene.remove(v.holder); v.holder.traverse(o => {
    o.geometry?.dispose();
    if(o.material?.map?.userData.c5Dial) o.material.map.dispose();
    o.material?.dispose?.();
  }); }

// ---- game state
const G = { mode: 'launcher', gameMode: null, online: false, carId: CAR_INFO.find(c=>c.id===store.get('car'))?.id || 'c5', name: store.get('name') || '', paused: false };
let car = null, view = null, prev = null, acc = 0, raceT = 0, count = 0, progress = 0, nextCp = 0, splits = [], rec = null;
let locationS = 0;
let offT = 0, wrongT = 0, ghosts = [], best = null; // ghosts: [{view, g, label}]
const remoteViews = new Map(), tags = new Map();

const displayCar = new THREE.Group();
// Showroom cars appear as their models arrive; only the selected one is needed before the garage opens.
let cars = [];
const showroom=[];
function addShowroom(id){
  if(!hasModel(id)||showroom.some(c=>c.id===id))return;
  const body=buildCar(id,{display:true}).group;body.visible=id===G.carId&&G.mode==='menu';
  displayCar.add(body);showroom.push({id,body});
}
function selectCar(id){
  if(!cars.some(c=>c.id===id))return;
  G.carId=id;store.set('car',id);
  for(const c of showroom)c.body.visible=c.id===id;
}
const garage = createGarage(displayCar, document.querySelector('.dr-screen'));

async function enterMode(mode, key) {
  G.gameMode = mode; hud.hideScreen();
  loadingCard(mode === 'houston' ? 'Houston' : 'the stage');
  if (mode === 'houston') await loadHouston(); else await loadRally();
  cars = CAR_INFO.filter(c => MODE_CARS[mode].includes(c.id));
  if (!cars.some(c => c.id === G.carId)) G.carId = 'c5';
  allModels = (await loadCarModels(G.carId, MODE_CARS[mode])).all;
  for (const c of cars) loadCar(c.id).then(() => addShowroom(c.id));
  const saved = store.get('course');
  selectCourse(key || (mode === 'houston' ? 'houston' : RALLY_COURSES.includes(saved) ? saved : 'rally'));
  loadingCard(null);
  toMenu();
}
function toLauncher() {
  if (track) leaveStage();
  G.mode = 'launcher'; G.paused = false;
  for (const c of showroom) c.body.visible = false;
  hud.showLauncher({ onRally: () => enterMode('rally'), onHouston: () => enterMode('houston') });
}
function spawn(id) {
  rig.detail=false; rig.snap(); hud.carType?.(id);
  dropView(view); view = makeView(id); view.setInterior?.(rig.mode === 'cockpit'); car = createCar(CARS[id], track.start); prev = snap(car);
  applyPose(view, car.pos, car.quat, car);
}
const snap = (c) => ({ pos: { ...c.pos }, quat: { ...c.quat } });

async function loadGhosts(id) {
  ghosts.forEach(g => dropView(g.view)); ghosts = [];
  const current=track; const pb = store.get(personal(id)); best = pb;
  const add = (str, label) => { try { const g = decodeGhost(str); if (g.car && g.car !== id) return; const v = makeView(id, { ghost: true }); ghosts.push({ view: v, g, label }); } catch {} };
  if (pb?.g) add(pb.g, 'Your best');
  const top = await net.topGhost(recordKey(id)).catch(() => null);
  if (track===current && top && id===G.carId && G.mode === 'count' && (!pb || top.time < pb.t - 0.01)) add(top.g, top.name + ' (record)');
}

// ---- AI opponents in the Houston races: a mix of all three cars, player starts last of six
let ai = null, racePos = null;
function startAI() {
  dropAI();
  if (!track.race) return;
  const pool = ['m4', 'c5', 'gt'].filter(id => cars.some(c => c.id === id)), mix = [0, 1, 2, 0, 1].map(k => pool[k % pool.length]);
  ai = city.createAI(track, mix, id => makeView(id, { display: true, lite: true }));
  ai.render(applyPose);
  if (!racePos) { racePos = document.createElement('div'); racePos.style.cssText = 'position:fixed;top:92px;left:22px;font:800 italic 24px "Barlow Condensed",system-ui;color:#fff1e0;text-shadow:0 2px 8px #000a;pointer-events:none;z-index:5'; document.body.appendChild(racePos); }
  racePos.hidden = false;
}
function dropAI() { ai?.ais.forEach(a => dropView(a.view)); ai = null; if (racePos) racePos.hidden = true; }
function raceRank() { return ai ? ai.standings(progress, G.mode === 'done' ? raceT : null, G.name || 'You').findIndex(r => r.me) + 1 : null; }

// Race markers: a ring on the road, a pillar of orange light and the race name, pulsing.
function buildRaceMarkers(spots) {
  const g = new THREE.Group(), add = THREE.AdditiveBlending;
  const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add, uniforms: { t: { value: 0 } }, // outside faces only: no orange wash when the camera is inside
    vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float t;varying float h;void main(){gl_FragColor=vec4(vec3(1.,.42,.1)*(.36+.12*sin(t*3.))*pow(1.-h,1.4),1.);}' });
  for (const s of spots) {
    const m = new THREE.Group(); m.position.set(s.x, 0, s.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5, .22, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, blending: add, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .12;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(5, 48), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: .16, blending: add, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = .1;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 46, 32, 1, true), beam); pillar.position.y = 23;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d');
    c.font = '800 italic 70px "Barlow Condensed",system-ui'; c.textAlign = 'center'; c.lineWidth = 10; c.strokeStyle = '#1a0c06'; c.strokeText(s.name.toUpperCase(), 256, 88); c.fillStyle = '#ffe2c8'; c.fillText(s.name.toUpperCase(), 256, 88);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false })); label.scale.set(12, 3, 1); label.position.y = 7.5;
    m.add(ring, disc, pillar, label); m.userData = { ring, label }; g.add(m);
  }
  g.userData.beam = beam; return g;
}
let nearSpot = null;
// Switch the live track between free roam and a race without rebuilding the city or respawning the car.
function useTrack(next) { track = next; loadVenue(track); hud.setCourse(track); }
function startCityRace(key) { nearSpot = null; useTrack(courses[key]); startStage(); }
function backToRoam() {
  dropAI(); useTrack(courses.houston); hud.hideScreen();
  G.mode = 'race'; progress = 0; raceT = 0; rec = null; best = null; offT = wrongT = 0; hud.showRace(true); hud.begin(rig.mode, false, null);
}

// Houston garage: the car waits in Bay 2 of the covered parking at Gus the Barber on Commerce Street.
const bayCam = new THREE.PerspectiveCamera(50, 1, .1, 1500);
function bayGarage() {
  const g = city.gus, [x, z] = g.at(...BAY.car), [cx, cz] = g.at(...BAY.cam);
  if (displayCar.parent !== scene) scene.add(displayCar);
  displayCar.position.set(x, 0, z); displayCar.rotation.y = Math.atan2(cx - x, cz - z) + BAY.turn + garage.yaw(); // nose out, three-quarter front view
  bayCam.aspect = innerWidth / innerHeight; bayCam.position.set(cx, BAY.h, cz); bayCam.lookAt(x, .9, z);
  const narrow = innerWidth < 760;
  bayCam.setViewOffset(innerWidth, innerHeight, -innerWidth * (narrow ? 0 : .147), innerHeight * (narrow ? .2 : -.022), innerWidth, innerHeight);
  renderer.render(scene, bayCam);
}
const BAY = { car: [-6.74, 3.2], cam: [-6.74, -3.2], h: 1.5, turn: -.5 }; // gus frame: u along Commerce St, v into the bay
function loadingCard(name, done, total) {
  if (!name) { boot.style.display = 'none'; boot.className = ''; return; }
  boot.className = 'card'; boot.style.display = '';
  boot.innerHTML = total ? `<div><b>Loading ${name}</b><i style="--p:${done / total}"></i><small>${done} of ${total} cars ready</small></div>` : `<div><b>Loading ${name}</b><i class="busy"></i></div>`;
}
function startStage() {
  // A car picked before its model streamed in, or a race that needs every AI car: wait for them, then start.
  const need = [...new Set([G.carId, ...(track.race ? ['m4', 'c5', 'gt'] : [])])], missing = need.filter(id => !hasModel(id));
  if (missing.length) {
    // Freeze the car and show a loading card until every car this race needs has streamed in.
    G.paused = true; const show = () => loadingCard(track.name || 'the stage', need.filter(hasModel).length, need.length); show();
    Promise.all(missing.map(id => loadCar(id).then(show))).then(() => { loadingCard(null); startStage(); });
    return;
  }
  displayCar.removeFromParent(); // the garage re-adds it next time
  hud.hideScreen(); spawn(G.carId); progress = 0; nextCp = 0; splits = []; raceT = 0; offT = wrongT = 0;
  rec = createRecorder(20); shown = null; hud.countdown(null); G.mode = 'count'; count = G.online ? 5 : 3.2; G.paused = false;
  hud.showRace(true); hud.setTime(0); hud.hint(null);
  locationS = track.progressAt(track.start.pos.x,track.start.pos.z);
  if(track.roam){
    G.mode='race';count=0;rec=null;best=null;acc=0;
    hud.begin(rig.mode,false,null);return;
  }
  if (track.race) { G.online = false; startAI(); count = 3.2; }
  loadGhosts(G.carId);
  hud.begin(rig.mode, G.online, best?.t);
  if (G.online) net.setState('racing', { c: G.carId });
}

function finishStage() {
  G.mode = 'done'; hud.setTime(raceT); const t = raceT, g = rec.finish(t), gs = encodeGhost(g), id = G.carId;
  const prevBest = best?.t ?? null, isPB = prevBest == null || t < prevBest;
  if (isPB) store.set(personal(id), { t, splits, g: gs });
  if (G.online) net.finish(t);
  const show = (rank) => hud.showResults({ time: t, best: prevBest, rank,
    splits: splits.map((s, i) => ({ t: s, delta: best?.splits?.[i] != null ? s - best.splits[i] : null })) },
  { onRetry: () => (G.online ? toLobby() : startStage()), onMenu: toMenu, onContinue: track.race ? backToRoam : null });
  if (G.online) {
    const done = [...net.remotes.values()].filter(r => r.finish != null).map(r => r.finish).concat(t).sort((a, b) => a - b);
    show(done.indexOf(t) + 1);
  } else show(raceRank());
  net.submit(G.name || 'Driver', recordKey(id), t, gs).then(async ok => {
    if (G.online || track.race) return; const rows = await net.leaderboard(recordKey(id)); const me = rows?.findIndex(r => r.me); // races keep their finishing position
    if (G.mode === 'done' && me >= 0) show(me + 1);
  });
}

function leaveStage() {
  dropAI(); if (track.race) useTrack(courses.houston);
  G.online = false; hud.showRace(false); view?.setInterior?.(false); net.setState('lobby');
  ghosts.forEach(g => dropView(g.view)); ghosts = [];
}
function toMenu() {
  leaveStage(); G.mode = 'menu';
  if (!view) spawn(G.carId);
  selectCar(G.carId);
  hud.showMenu({ settings, onSelect:selectCar, cars, onCourse:selectCourse, onBack: toLauncher,
    bestTime:id=>store.get(personal(id))?.t, courses, name: G.name, carId: G.carId,
    onStart(mode, carId, name) { G.carId = carId; G.name = (name || '').trim().slice(0, 16) || 'Driver'; store.set('car', carId); store.set('name', G.name); if (mode === 'online') toLobby(); else { G.online = false; startStage(); } },
    onLeaderboard: showBoard });
}

async function showBoard() {
  hud.showLeaderboard([], { title: 'Loading times…', onBack: toMenu });
  const rows = [];
  for (const c of cars) (await net.leaderboard(recordKey(c.id)) || []).forEach(r => rows.push({ ...r, car: c.name, you: r.me }));
  rows.sort((a, b) => a.time - b.time);
  if (!rows.length) { for(const c of cars){const pb=store.get(personal(c.id));if(pb)rows.push({name:G.name||'You',car:c.name,time:pb.t,you:true})}
    rows.sort((a,b)=>a.time-b.time); }
  hud.showLeaderboard(rows.slice(0, 20), { title: (track.name || 'Desert Rally')+' times', onBack: toMenu });
}

function lobbyRender() {
  if (G.mode !== 'lobby') return;
  const players = [{ name: G.name, car: CAR_INFO.find(c => c.id === G.carId).name, state: 'Ready', you: true }]
    .concat([...net.remotes.values()].map(r => ({ name: r.name, car: CAR_INFO.find(c => c.id === r.car).name, state: r.state === 'racing' ? 'On stage' : r.state === 'done' ? 'Finished' : 'Ready' })));
  hud.showLobby({ players, onBack: toMenu, onStart: net.online ? () => { net.startRace(); begin(); } : null,
    note: net.online ? (players.length > 1 ? 'Anyone can start. Everyone in the lobby gets the countdown.' : 'Waiting for friends. Share this page and have them pick Race online.')
      : 'Online racing works when this page is opened from its claude.ai link by people it is shared with.' });
}
function toLobby() { if(view?.id!==G.carId)spawn(G.carId); view?.setInterior(false); G.mode = 'lobby'; G.online = true; hud.showRace(false); net.hello(G.name, G.carId); lobbyRender(); }
const begin = () => { if (G.mode === 'lobby' || G.mode === 'done') { G.online = true; startStage(); } };
net.onGo(() => begin());
net.onChange(() => lobbyRender());

// ---- per-step race logic
function stepRace(inp) {
  prev = snap(car);
  const frozen = G.mode === 'count';
  (track.id === 'akagi2' && G.carId !== 'c5' ? rain.stepZ : stepCar)(car, frozen ? { throttle: 0, brake: 0, steer: inp.steer, handbrake: true, mode: inp.mode, handling: inp.handling } : inp, track, DT);
  if (!Number.isFinite(car.pos.x + car.pos.y + car.vel.x + car.angVel.y)) { resetCar(car, track); prev = snap(car); } // never lose the car
  if (frozen) { ai?.step(DT, 'count', { lat: 0, v: 0 }, locationS, 0); return; }
  if(track.roam){
    // Inside a race marker: offer the race; Enter / X starts it on the spot.
    nearSpot = (track.raceSpots || []).find(s => Math.hypot(car.pos.x - s.x, car.pos.z - s.z) < 6.5) || null;
    if (nearSpot && inp.action) { startCityRace(nearSpot.key); return; }
    track.contain(car);
    const d=Math.hypot(car.pos.x-prev.pos.x,car.pos.z-prev.pos.z);
    if(d<4)progress+=d;
    raceT+=DT;return;
  }
  raceT += DT; rec.push(raceT, car);
  const n = track.nearest(car.pos.x, car.pos.z);
  if (ai) { ai.step(DT, G.mode, { lat: ai.lateral(car.pos.x, car.pos.z, locationS), v: car.speedKmh / 3.6 }, locationS, raceT); ai.collide(car); }
  if(track.advance){
    track.contain(car);
    locationS=track.advance(locationS,n);
    progress=Math.max(progress,locationS);
  }else{
    locationS=n.s;
    if (Math.abs(n.s - progress) < 60) progress = Math.max(progress,n.s);
    // A shortcut between switchbacks must not skip sectors or strand the timer.
    if (track.id==='momiji' && n.s > progress+60) {
      const p=track.centerline[Math.floor(progress/2)];
      car.pos.x=p.x;car.pos.z=p.z;resetCar(car,track);prev=snap(car);
      return;
    }
  }
  offT = n.dist > track.halfWidth + 22 ? offT + DT : 0;
  if (n.dist > 110) { resetCar(car, track); prev = snap(car); offT = 0; } // edge of the world
  const fwd = (2 * (car.quat.x * car.quat.z + car.quat.w * car.quat.y)) * track.centerline[n.i].dirX + (1 - 2 * (car.quat.x ** 2 + car.quat.y ** 2)) * track.centerline[n.i].dirZ;
  wrongT = fwd < -0.5 && car.speedKmh > 15 ? wrongT + DT : 0;
  const cp = track.checkpoints[nextCp];
  if (cp && progress >= cp.s) {
    if (cp.finish) return finishStage();
    splits.push(raceT); const b = best?.splits?.[nextCp]; hud.split(nextCp + 1, raceT, b != null ? raceT - b : null); nextCp++;
  }
}

// ---- menus with a gamepad
const pad = { prev: {} };
function padMenu() {
  const gp = [...(navigator.getGamepads?.() || [])].find(g=>g?.mapping==='standard');
  if (!gp) { pad.prev = {}; return; }
  const b = (i) => gp.buttons[i]?.pressed, ax = gp.axes[1] || 0;
  const now = { left:b(14)||gp.axes[0]<-.65, right:b(15)||gp.axes[0]>.65, up: b(12) || ax < -0.6, down: b(13) || ax > 0.6, a: b(0), back: b(1), lb: b(4), rb: b(5) };
  if (now.lb && !pad.prev.lb) hud.settingsTab?.(-1); if (now.rb && !pad.prev.rb) hud.settingsTab?.(1);
  if(now.left&&!pad.prev.left)hud.horizontal(-1);
  if(now.right&&!pad.prev.right)hud.horizontal(1);
  if (now.up && !pad.prev.up) hud.focusPrev(); if (now.down && !pad.prev.down) hud.focusNext();
  if (now.a && !pad.prev.a) hud.activate(); if (now.back && !pad.prev.back) hud.back();
  pad.prev = now;
}

// ---- render helpers
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), lerpPose = (a, b, k) => {
  qa.set(a.quat.x, a.quat.y, a.quat.z, a.quat.w); qb.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w); qa.slerp(qb, k);
  return { pos: { x: a.pos.x + (b.pos.x - a.pos.x) * k, y: a.pos.y + (b.pos.y - a.pos.y) * k, z: a.pos.z + (b.pos.z - a.pos.z) * k }, quat: { x: qa.x, y: qa.y, z: qa.z, w: qa.w } };
};
const wp = new V3(), wv = new V3();
function emitDust(dtR) {
  for (let i = 0; i < 4; i++) {
    const w = car.wheels[i]; if (!w.grounded) continue;
    const slip = Math.min(1, Math.abs(w.slipAngle || 0) * 3 + Math.abs(w.slipRatio || 0) * 2), sp = car.speedKmh / 3.6;
    const loose = w.surface !== 'tarmac', amt = (loose ? 0.04 + slip * 0.6 : slip > 0.5 ? (slip - 0.4) * 0.6 : 0) * Math.min(1, sp / 12) * dtR * 60 // per second, not per frame
      + (track.wet && !loose && i > 1 ? Math.max(0, sp - 9) * .016 * dtR * 60 : 0); // spray off a wet road
    if (amt < 0.05) continue;
    view.wheels[i].getWorldPosition(wp); wp.y -= 0.25;
    wv.set(car.vel.x * 0.3, 1.2, car.vel.z * 0.3); dust.emit(wp, wv, w.surface, amt * (w.surface==='sand' ? 1.65 : w.surface==='packed' ? 1.3 : 1));
  }
}
function updateTags() {
  for (const [k, el] of tags) if (!remoteViews.has(k)) { el.remove(); tags.delete(k); }
  for (const [k, v] of remoteViews) {
    let el = tags.get(k); if (!el) { el = document.createElement('div'); el.style.cssText = 'position:fixed;transform:translate(-50%,-100%);font:600 14px Barlow,system-ui,sans-serif;color:#fff1e0;background:rgba(26,13,48,.7);padding:2px 8px;border-radius:2px;pointer-events:none;white-space:nowrap'; document.body.appendChild(el); tags.set(k, el); }
    el.textContent = net.remotes.get(k)?.name || '';
    wp.copy(v.holder.position); wp.y += 1.9; const d = wp.distanceTo(camera.position); wp.project(camera);
    el.style.display = wp.z < 1 && d < 300 && v.holder.visible ? '' : 'none';
    el.style.left = (wp.x * 0.5 + 0.5) * innerWidth + 'px'; el.style.top = (-wp.y * 0.5 + 0.5) * innerHeight + 'px';
  }
}
function updateRemotes() {
  for (const [k, v] of remoteViews) if (!net.remotes.has(k) || net.remotes.get(k).car !== v.carId) { dropView(v); remoteViews.delete(k); }
  for (const [k, r] of net.remotes) {
    const p = (r.state === 'racing' || r.state === 'done') && net.sample(r);
    let v = remoteViews.get(k); if (!v && p) { v = makeView(r.car); v.carId = r.car; remoteViews.set(k, v); }
    if (!v) continue; v.holder.visible = !!p; if (!p) continue;
    applyPose(v, p.pos, p.quat, null); v.wheels.forEach((w, i) => { if (i < 2) w.rotation.y = p.steer; w.rotation.x += (p.speedKmh / 3.6) / 0.32 / 60; });
  }
}

// ---- adaptive resolution: a GPU that can't hold ~50 fps draws fewer pixels (down to 60%); steps back up after a calm stretch
const PR_STEPS = [1, 0.85, 0.72, 0.6], adMs = [];
let prStep = 0, pixelRatio = MAX_PR, calm = 0, wait = 8, sinceRaise = 99;
function adaptResolution(ms) {
  if (adMs.push(ms) < 45) return;
  adMs.sort((a, b) => a - b); // drop the 5 slowest: tab switches and one-off hitches (shader compiles) are not steady load
  const avg = adMs.slice(0, 40).reduce((a, b) => a + b) / 40; adMs.length = 0; sinceRaise++;
  let step = prStep;
  if (avg > 20) { calm = 0; step = Math.min(step + 1, PR_STEPS.length - 1); if (sinceRaise < 3) wait = Math.min(wait * 2, 120); } // a raise that failed waits longer next time
  else if (avg > 17.5) calm = 0;
  else if (step > 0 && ++calm >= wait) { calm = 0; sinceRaise = 0; step--; }
  if (step !== prStep) { prStep = step; pixelRatio = MAX_PR * PR_STEPS[step]; renderer.setPixelRatio(pixelRatio); }
}

// ---- main loop
let last = performance.now(), menuSpin = 0, frameEMA = 16, shown = null;
function frame(now) {
  requestAnimationFrame(frame);
  adaptResolution(now - last);
  const dtR = Math.min(0.1, (now - last) / 1000); last = now; frameEMA += (dtR * 1000 - frameEMA) * 0.05;
  const inp = input.read(dtR);
  inp.brakeSensitivity = settings.brakes;
  inp.mode = G.gameMode;
  if (G.gameMode === 'houston') { inp.style = roam.style; inp.handling = roam.style === 'drift' ? 'drift' : 'grip'; inp.assists = { tcs: roam.tcs, stability: roam.stability, abs: roam.abs }; }
  inp.camera ||= cameraRequest;
  inp.pause ||= pauseRequest;
  cameraRequest = pauseRequest = false;
  const racing = G.mode === 'count' || G.mode === 'race';
  if (G.mode === 'launcher' || G.mode === 'menu' || G.mode === 'lobby' || G.mode === 'done' || G.paused) padMenu();

  if (G.mode === 'menu' && G.gameMode === 'houston' && city) { bayGarage(); return; }
  if (G.mode === 'menu' || G.mode === 'launcher') { garage(renderer,dtR); return; }
  if (racing && !G.paused) {
    if (inp.pause) { G.paused = true; hud.showPause({ settings, onResume: () => { G.paused = false; hud.hideScreen(); }, onRestart: () => (G.online ? toLobby() : startStage()), onMenu: toMenu, onModes: toLauncher }); }
    if (inp.reset && G.mode === 'race') { rig.snap(); resetCar(car, track); prev = snap(car); }
    if (G.mode === 'count') {
      count -= dtR; const c = Math.ceil(count);
      if (count <= 0) { G.mode = 'race'; hud.countdown('GO'); setTimeout(() => hud.countdown(null), 700); }
      else if (c <= 3 && c !== shown) { shown = c; hud.countdown(c); }
    }
    acc += dtR; while (acc >= DT) { acc -= DT; if (G.mode === 'count' || G.mode === 'race') stepRace(inp); }
    if (G.mode === 'race') hud.setTime(raceT);
  } else if (inp.pause && G.paused) { G.paused = false; hud.hideScreen(); }
  if (detailRequest && G.carId==='c5' && racing && !G.paused) {
    if(rig.mode!=='cockpit'){hud.setView(rig.toggle());view?.setInterior?.(true);}
    rig.detail=!rig.detail;
    hud.carType(G.carId,rig.detail);
  }
  detailRequest=false;
  if (inp.camera && racing && !G.paused) {
    rig.detail=false;hud.carType(G.carId,false);
    hud.setView(rig.toggle());
    view?.setInterior?.(rig.mode === 'cockpit');
  }

  // render state
  if (car) {
    const pose = G.paused || !racing ? snap(car) : lerpPose(prev, car, acc / DT);
    applyPose(view, pose.pos, pose.quat, car);
    if (G.mode === 'lobby') { // slow orbit around the parked car
      menuSpin += dtR * 0.12; const p = car.pos;
      camera.position.set(p.x + Math.sin(menuSpin) * 7, p.y + 2.2, p.z + Math.cos(menuSpin) * 7); camera.lookAt(p.x, p.y + 0.4, p.z);
    } else rig.update(dtR, pose, view.eye, Math.abs(car.speedKmh), track.heightAt);
    if (rig.mode === 'cockpit') view.updateInterior?.(dtR, car, { time: raceT, dist: progress, handbrake: inp.handbrake });
    if (racing) {
      hud.telemetry(car, progress, locationS);
      if (G.mode === 'race') emitDust(dtR);
      hud.hint(G.mode !== 'race' ? null : nearSpot && track.roam ? nearSpot.name + '  ·  press Enter / X to race' : offT > 2.5 ? 'Lost? Press R to reset to the road' : wrongT > 1.5 ? 'Wrong way' : null);
      if (track.markers?.visible) { const b = track.markers.userData.beam; b.uniforms.t.value += dtR; for (const m of track.markers.children) { m.userData.ring.scale.setScalar(1 + .06 * Math.sin(b.uniforms.t.value * 3)); m.userData.label.position.y = 7.5 + .3 * Math.sin(b.uniforms.t.value * 1.7); } }
      if (G.online) {
        net.sendPose(dtR, car, progress);
        hud.setRivals([...net.remotes.values()].filter(r => r.state !== 'lobby').map(r => ({ name: r.name, progress01: r.finish != null ? 1 : r.progress / track.finishS })));
      }
    }
    if (ai) {
      ai.render(applyPose);
      const st = ai.standings(locationS, null, G.name || 'You'), pos = st.findIndex(r => r.me) + 1; // current position, not best distance
      racePos.textContent = 'P' + pos + ' / ' + st.length + (track.laps > 1 ? '   ·   Lap ' + Math.min(track.laps, Math.floor(Math.max(0, progress) / track.lapLength) + 1) + ' / ' + track.laps : '');
      hud.setRivals(ai.ais.map(a => ({ name: a.name, progress01: Math.min(1, Math.max(0, a.s) / track.finishS) })));
    }
    for (const gh of ghosts) {
      const s = G.mode === 'race' || G.mode === 'done' ? sampleGhost(gh.g, raceT) : sampleGhost(gh.g, 0);
      gh.view.holder.visible = racing && s && raceT <= gh.g.time + 1;
      if (s) applyPose(gh.view, s.pos, s.quat, null);
      if (s) gh.view.wheels.forEach((w, i) => { if (i < 2) w.rotation.y = s.steer; });
    }
    world.update(dtR, pose.pos, pose.quat);
  }
  updateRemotes(); updateTags();
  dust.update(dtR, camera, pixelRatio / MAX_PR);
  renderer.render(scene, camera);
}

// Deep links (inspector, tools) open a course's mode directly; Houston races start from free roam.
const deep = new URLSearchParams(location.search).get('course');
if (RALLY_COURSES.includes(deep)) enterMode('rally', deep);
else if (/^h(ouston|sprint|market|circuit|dallas|eado)$/.test(deep)) enterMode('houston');
else toLauncher();
requestAnimationFrame(frame);
window.__game = { G, get car() { return car; }, get view() { return view; }, get track(){return track}, get fps() { return 1000 / frameEMA; }, get pixelRatio() { return pixelRatio; }, start: () => startStage() };

// Open a reproducible scene view without moving the car or touching race progress.
addEventListener('keydown', e => {
  if (e.code !== 'KeyI' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat ||
      !car || !['count','race','done'].includes(G.mode) || e.target.matches?.('input,textarea,select')) return;
  const course = Object.keys(courses).find(key => courses[key] === track);
  const {x,z} = car.pos, q = car.quat;
  const heading = Math.atan2(2*(q.x*q.z+q.w*q.y), 1-2*(q.x*q.x+q.y*q.y));
  const params = new URLSearchParams({course, x:x.toFixed(3), z:z.toFixed(3), heading:heading.toFixed(5),
    camera:rig.mode === 'chase' ? 'chase' : 'driver'});
  if (!G.online && !G.paused && G.mode !== 'done') pauseRequest = true;
  window.open('inspect.html?' + params, '_blank', 'noopener');
});
