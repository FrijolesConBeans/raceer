import {buildC5Cabin,C5_EYE} from './c5-cabin.js';
// The car: Gus's Dusk Rally 350Z model (models/car.glb, glTF, meshopt-compressed). Origin y=0 = ground, +Z forward, +X LEFT.
// buildCar(id,{ghost?}) -> {group, wheels[4] (FL,FR,RL,RR; spin rotation.x, steer rotation.y), steeringWheel, cockpit, setGhost(bool), id}
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildCabin, EYE } from './cabin.js';

// wheel centres in the model, same as physics wheelLocal for 'gt' (FL, FR, RL, RR)
export const WHEEL_HINTS = {
  c5: { r:.34, pos:[[.782,.331,1.35],[-.782,.331,1.35],[.786,.346,-1.3055],[-.786,.346,-1.3055]] },
  // M4 GTS from Gus's Blender file: front -Y in Blender, wheels at y -1.41 / +1.402, right-hand drive.
  // SVJ Roadster from Gus's model: front +Z, smaller front wheels (r .343) than rear (.363).
  svj: { r:.353, pos:[[.849,.343,1.35],[-.849,.343,1.35],[.846,.363,-1.35],[-.846,.363,-1.35]] },
  m4: { r:.35, pos:[[.813,.345,1.41],[-.813,.345,1.41],[.822,.354,-1.402],[-.822,.354,-1.402]] },
  get kaze() { return this.gt; }, // the coded coupe sits on the 350Z's wheels
  gt: { r: 0.377, pos: [[0.818, 0.377, 1.153], [-0.818, 0.377, 1.153], [0.853, 0.377, -1.333], [-0.853, 0.377, -1.333]] },
};

// reflections: a tiny dusk sky baked into an environment map
let envMap = null;
export function initCarEnv(renderer) {
  if (envMap) return envMap;
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){float h=normalize(p).y;vec3 top=vec3(.36,.22,.55),hor=vec3(1.,.62,.48),gnd=vec3(.78,.55,.42);vec3 c=h>0.?mix(hor,top,pow(h,.6)):mix(hor,gnd,pow(-h,.5));float sun=pow(max(dot(normalize(p),normalize(vec3(.3,.12,1.))),0.),180.);gl_FragColor=vec4(c+sun*vec3(6.,4.,2.5),1.);}' });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m));
  const pm = new THREE.PMREMGenerator(renderer); envMap = pm.fromScene(s, 0.02).texture; pm.dispose(); return envMap;
}

let blobTex = null;
function shadowBlob(len) {
  if (!blobTex) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(32, 64, 4, 32, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(0.55, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 128); blobTex = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.5, len + 0.8), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, color: '#3a1830', polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 1; return m;
}

const SHADOW_MIN = 0.3; // metres
const MODELS = { c5cabin:'models/c5-interior.glb', svjcabin:'models/svj-dash.glb', c5:'models/c5.glb', m4:'models/m4.glb', svj:'models/svj.glb', gt: 'models/car.glb', cabin: 'models/cabin.glb' }, loaded = {};
// Models load on demand: the menu waits only for the player's car and its cockpit, the rest stream in behind it.
const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), pending = {};
export const CABIN_OF = { gt: 'cabin', m4: 'cabin', c5: 'c5cabin', svj: 'svjcabin' };
export function loadModel(id) {
  if (id === 'kaze') return pending[id] ||= import('./z-coupe.js').then(m => { loaded[id] = m.buildZCoupe(envMap); }); // modelled in code, no file
  return pending[id] ||= new Promise((ok, fail) => L.load(MODELS[id], (g) => { loaded[id] = g.scene; ok(); }, undefined,
    err => { if (id !== 'gt' && id !== 'cabin') { console.error(id + ' unavailable', err); ok(); } else fail(err); }));
}
export const loadCar = id => Promise.all([loadModel(id), loadModel(CABIN_OF[id] || 'cabin')]);
export async function loadCarModels(first = 'gt', ids = ['gt']) {
  await Promise.all([loadCar(first), loadModel('gt')]); // gt is the fallback body for anything missing
  return { all: Promise.all(ids.map(loadCar)) }; // wrapped, or await would wait for every model; only the cars offered
}

const SVJ_EYE = [.398, .97, -.26]; // driver seat behind the dash model's wheel (x .398, z .2)
export function hasModel(id){return !!loaded[id] && !!loaded[CABIN_OF[id] || 'cabin']}
// SVJ dash from Gus's Blender file: already in car space (+Z forward, wheel on the left at x .398). Only the wheel moves.
function svjCabin(source) {
  const group = new THREE.Group(), shell = source.clone(true), steeringWheel = new THREE.Group(), wheel = shell.getObjectByName('Steering');
  group.visible = false; group.add(shell);
  shell.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.envMap = envMap; o.material.envMapIntensity = .5; o.material.side = THREE.FrontSide; o.castShadow = o.receiveShadow = false; } });
  const tilt = wheel.rotation.x;
  return { group, steeringWheel, update() { if (group.visible) wheel.rotation.set(tilt, 0, steeringWheel.rotation.z); } };
}
export function buildCar(id = 'gt', opts = {}) {
  if (!loaded[id]) id = 'gt';
  const group = new THREE.Group(), model = loaded[id].clone(true), mats = [], box = new THREE.Box3(), size = new THREE.Vector3(), lite = !!opts.lite;
  model.updateMatrixWorld(true);
  // Parts under 30 cm (lenses, badges, fasteners) sit inside the body's shadow: skip them in the shadow pass.
  model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.envMap = envMap; o.material.envMapIntensity = 0.9;
    box.setFromObject(o).getSize(size); o.userData.shadow = o.castShadow = Math.max(size.x, size.y, size.z) >= SHADOW_MIN; o.receiveShadow = true; mats.push(o.material);
    if (lite) { o.visible = o.userData.shadow; o.castShadow = false; } } }); // AI opponents: no small parts, blob shadow only
  group.add(model);
  const blob = shadowBlob(id==='c5'?4.57:id==='m4'?4.73:id==='svj'?4.88:4.3); group.add(blob);
  // the model's own wheel parts, matched to FL/FR/RL/RR by position (+X is left)
  const parts = []; model.traverse((o) => { if (/10[ _]spoke/i.test(o.name)) parts.push(o); });
  const wheels = WHEEL_HINTS[id].pos.map(([x, , z]) => {
    let w = parts.find((p) => Math.sign(p.position.x) === Math.sign(x) && Math.sign(p.position.z) === Math.sign(z));
    if (!w) { w = new THREE.Object3D(); w.position.set(x, WHEEL_HINTS[id].r, z); group.add(w); }
    // Keep the original wheel orientation and scale below the steering pivot.
    if ((id==='c5'||id==='m4') && w.parent) {
      const pivot=new THREE.Group();pivot.position.copy(w.position);
      w.parent.add(pivot);pivot.add(w);w.position.set(0,0,0);w=pivot;
    }
    w.rotation.order = 'YXZ'; return w;
  });
  const cabin = opts.ghost || opts.display ? {group:new THREE.Group(),steeringWheel:new THREE.Group()} :
    id==='c5' ? buildC5Cabin(loaded.c5cabin,envMap) : id==='svj' ? svjCabin(loaded.svjcabin) : buildCabin(loaded.cabin, envMap), interior = cabin.group, steeringWheel = cabin.steeringWheel; group.add(interior);
  const cockpit = new THREE.Object3D(); cockpit.position.set(...(id==='c5'?C5_EYE:id==='svj'?SVJ_EYE:EYE)); group.add(cockpit); // driver's eye (left seat; the M4 borrows the 350Z cabin for now)
  const saved = mats.map((m) => ({ m, t: m.transparent, o: m.opacity, dw: m.depthWrite, c: m.color.clone() }));
  function setGhost(on) {
    for (const s of saved) { s.m.transparent = on || s.t; s.m.opacity = on ? 0.35 : s.o; s.m.depthWrite = on ? false : s.dw; s.m.color.copy(on ? new THREE.Color('#9fd3ff') : s.c); s.m.needsUpdate = true; }
    // Ghosts also skip the small parts: invisible at 35% opacity, and each one is a costly see-through draw.
    blob.visible = !on; model.traverse((o) => { if (o.isMesh) { o.castShadow = !on && o.userData.shadow; o.visible = !on || o.userData.shadow; } });
  }
  // The C5 is a solid display body. Only the part ahead of the windshield
  // should be visible from the seat. Preserve the original chase geometry.
  const driverView={value:false};
  if(id==='c5'&&!opts.display&&!opts.ghost) model.traverse(node=>{
    if(!/Sculpted.hood/i.test(node.name)) return;
    node.traverse(part=>{
      if(!part.isMesh)return;
      part.material.onBeforeCompile=shader=>{
        shader.uniforms.driverView=driverView;
        shader.vertexShader='varying float shellZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshellZ=position.z;');
        shader.fragmentShader='varying float shellZ; uniform bool driverView;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(driverView && shellZ < 0.82) discard;');
      };
    });
  });
  const sides = mats.map((m) => m.side);
  // first person: draw the shell one-sided so it is see-through from inside, and show the cabin
  function setInterior(on) { interior.visible = on; driverView.value=on;
    if(id==='svj') model.traverse(o=>{if(/SVJ.\|.Cabin/.test(o.name))o.visible=!on;}); // the dash model replaces the body's simple cabin
    if(id==='c5') model.traverse(o=>{if(/Windshield|Side.glass|roof.seal/i.test(o.name))o.visible=!on;}); mats.forEach((m, i) => { m.side = on ? THREE.FrontSide : sides[i]; m.needsUpdate = true; }); }
  if (opts.ghost) setGhost(true);
  return { group, wheels, steeringWheel, cockpit, setGhost, setInterior, updateInterior: cabin.update, id };
}

// physics state -> view. st.wheels[i]{spin,steer (+ = left)}
export function poseCar(view, st) {
  st.wheels.forEach((w, i) => { view.wheels[i].rotation.x = w.spin; if (i < 2) view.wheels[i].rotation.y = w.steer; });
  view.steeringWheel.rotation.z = -st.steerAngle * 4;
}
