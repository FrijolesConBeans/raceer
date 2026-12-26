// What the tyres throw up and leave behind: smoke, spray, dust, stones (one cloud of points) and skid marks (one ribbon).
// Two draw calls. The graphics card moves the particles, so the only work here is writing new ones into a ring buffer.
import * as T from 'three';
import { wheelLocal } from '../drive/index.js';

const LEVELS = { low: { rate: .45, puffs: 450, marks: 350 }, medium: { rate: .8, puffs: 1100, marks: 900 }, high: { rate: 1, puffs: 2000, marks: 1800 } }, MAX = LEVELS.high, P = 12, M = 6, DRAG = 1.8;
// colour, opacity, size at birth (m), growth over its life, life (s), rise (m/s), fall (m/s2), how much of the wheel's throw it gets, spread (m/s)
const KINDS = {
  smoke: { c: '#d3d0d4', a: .34, size: [.5, .9], grow: 4, life: [.9, 1.9], rise: .55, fall: 0, spread: 1 }, spray: { c: '#b4b6c2', a: .24, size: [.35, .8], grow: 3.2, life: [.4, .95], rise: .5, fall: .8, spread: 1.7 },
  dust: { c: '#d2ad88', a: .4, size: [.6, 1.1], grow: 4.2, life: [1.1, 2.5], rise: .4, fall: 0, spread: 1.3 }, earth: { c: '#a08c78', a: .34, size: [.45, .9], grow: 3, life: [.7, 1.5], rise: .3, fall: .2, spread: 1.3 },
  stone: { c: '#43372e', a: .9, size: [.04, .1], grow: 0, life: [.35, .7], rise: 0, fall: 9.8, spread: 2.4 },
};
const LOOSE = { sand: ['dust', 1.3], packed: ['dust', .8], dirt: ['earth', 1], gravel: ['earth', 1.1], verge: ['earth', .4] }, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Where the four tyres touch the ground, from the car's state. out: four Vector3 to fill.
export function contactPoints(car, out) { car.wheels.forEach((w, i) => { const l = car.spec && wheelLocal(car.spec, i); out[i].set(l.x, w.y - car.spec.wheelRadius, l.z).applyQuaternion(car.quat).add(car.pos); }); return out; }

export function createEffects(scene, { wet = false, light = '#ffffff' } = {}) { // light: the colour of the place's daylight, to tint the smoke
  const puffs = new T.InterleavedBuffer(new Float32Array(MAX.puffs * P), P).setUsage(T.DynamicDrawUsage), g = new T.BufferGeometry(), time = { value: 0 }, tint = new T.Color(light), tail = new Map();
  [['position', 3, 0], ['aBirth', 1, 3], ['aVel', 3, 4], ['aLife', 1, 7], ['aLook', 4, 8]].forEach(([n, size, at]) => g.setAttribute(n, new T.InterleavedBufferAttribute(puffs, size, at))); // aLook: kind, size, opacity, seed
  const list = Object.values(KINDS), colour = list.map(k => new T.Color(k.c).multiply(tint));
  const cloud = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: time, uScale: { value: 600 }, uCap: { value: 160 }, uC: { value: colour }, uK: { value: list.map(k => new T.Vector3(k.grow, k.rise, k.fall)) } },
    vertexShader: `attribute float aBirth,aLife; attribute vec3 aVel; attribute vec4 aLook; uniform float uT,uScale,uCap; uniform vec3 uC[${list.length}],uK[${list.length}]; varying float vA,vS; varying vec3 vC;
      void main(){ float age=uT-aBirth,t=age/max(aLife,.01); int k=int(aLook.x+.5); vec3 K=uK[k];
        vec3 p=position+aVel*(1.-exp(-${DRAG.toFixed(1)}*max(age,0.)))/${DRAG.toFixed(1)}; p.y+=K.y*age-.5*K.z*age*age;
        vec4 mv=modelViewMatrix*vec4(p,1.); float d=max(-mv.z,.2),left=clamp(1.-t,0.,1.);
        vA=aLook.z*left*clamp(age*9.,0.,1.)*(K.x>0.?smoothstep(1.5,6.,d):1.); vC=uC[k]; vS=aLook.w;
        float size=aLook.y*(1.+K.x*clamp(t,0.,1.)); gl_Position=projectionMatrix*mv; gl_PointSize=min(size*uScale/d,uCap);
        vec4 near=projectionMatrix*vec4(mv.xy,-(d-min(min(size*.6,1.1),d*.5)),1.); gl_Position.z=near.z/max(near.w,.05)*gl_Position.w; // tested a little closer, so the ground doesn't slice the puff
        if(aLife<=0.||t>=1.||vA<.004){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; } }`, // dead or too close to see: no pixels to fill
    fragmentShader: `varying float vA,vS; varying vec3 vC; void main(){ vec2 p=(gl_PointCoord-.5)*2.; p+=.09*vec2(sin(p.y*5.+vS),sin(p.x*6.+vS*1.7)); float a=(1.-smoothstep(.1,1.,length(p)))*vA; if(a<.004) discard; gl_FragColor=vec4(vC*(.93+.1*p.y*-1.),a);
      #include <colorspace_fragment>
    }` }));
  cloud.frustumCulled = false; cloud.renderOrder = 5; cloud.visible = false; scene.add(cloud);

  const marks = new T.InterleavedBuffer(new Float32Array(MAX.marks * 4 * M), M).setUsage(T.DynamicDrawUsage), r = new T.BufferGeometry(), index = new Uint16Array(MAX.marks * 6), count = { value: 0 }, keep = { value: LEVELS.medium.marks };
  for (let i = 0; i < MAX.marks; i++) index.set([0, 2, 1, 1, 2, 3].map(k => i * 4 + k), i * 6);
  r.setIndex(new T.BufferAttribute(index, 1)); [['position', 3, 0], ['aMark', 3, 3]].forEach(([n, size, at]) => r.setAttribute(n, new T.InterleavedBufferAttribute(marks, size, at))); // aMark: darkness (below zero = a rut in earth), number, side
  const ribbon = new T.Mesh(r, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uN: count, uKeep: keep, uRut: { value: new T.Color('#3a2a1e').multiply(tint) } },
    vertexShader: `attribute vec3 aMark; uniform float uN,uKeep; varying vec3 vM; void main(){ vM=vec3(aMark.x*(1.-smoothstep(.75,1.,(uN-aMark.y)/max(uKeep,1.))),aMark.z,aMark.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uRut; varying vec3 vM; void main(){ float a=abs(vM.x)*(1.-smoothstep(.55,1.,abs(vM.y))); if(a<.01) discard; gl_FragColor=vec4(vM.z<0.?uRut:vec3(.012,.012,.014),a);
      #include <colorspace_fragment>
    }` }));
  ribbon.frustumCulled = false; ribbon.renderOrder = 1; ribbon.visible = false; scene.add(ribbon);

  let Q = LEVELS.medium, head = 0, until = 0; const up = new T.Vector3(), step = new T.Vector3(), side = new T.Vector3(), ids = Object.keys(KINDS);
  function puff(kind, at, vx, vy, vz, much) {
    const K = KINDS[kind], life = rnd(...K.life), s = K.spread, o = head * P; puffs.array.set([at.x + rnd(-.15, .15), at.y + .08, at.z + rnd(-.15, .15), time.value, vx + rnd(-s, s), vy + rnd(0, s), vz + rnd(-s, s), life, ids.indexOf(kind), rnd(...K.size), K.a * much, rnd(0, 6.28)], o);
    puffs.addUpdateRange(o, P); puffs.needsUpdate = true; head = (head + 1) % Q.puffs; until = Math.max(until, time.value + life);
  }
  const some = (n, fn) => { for (let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); k > 0; k--) fn(); };
  function mark(t, at, dark) { // carry the ribbon on from where this wheel last was
    step.subVectors(at, t.p); const l = step.length(); if (l < .35 && t.on) return; const far = l > 3 || !t.on;
    if (!far) side.crossVectors(up, step); const w = .11 / Math.max(side.length(), 1e-3); if (far || !dark) { t.on = !!dark; t.has = false; t.dark = 0; t.p.copy(at); return; }
    const L = [at.x + side.x * w, at.y + side.y * w + .012, at.z + side.z * w], R = [at.x - side.x * w, at.y - side.y * w + .012, at.z - side.z * w]; if (!t.has) { t.L = L.map((v, i) => v - [step.x, step.y, step.z][i]); t.R = R.map((v, i) => v - [step.x, step.y, step.z][i]); }
    const n = ++count.value, o = (n % Q.marks) * 4 * M, was = t.has ? t.dark : dark * .01; marks.array.set([...t.L, was, n, 1, ...t.R, was, n, -1, ...L, dark, n, 1, ...R, dark, n, -1], o); marks.addUpdateRange(o, 4 * M); marks.needsUpdate = true;
    Object.assign(t, { L, R, dark, has: true }); t.p.copy(at); ribbon.visible = true;
  }
  function emit(dt, car, contacts) { // one car's share. Rivals can call this too, and only the player's car calls update
    const v = Math.hypot(car.vel.x, car.vel.z), n = dt * 60 * Q.rate; let T4 = tail.get(car); if (!T4) { if (tail.size > 11) tail.clear(); tail.set(car, T4 = contacts.map(p => ({ p: p.clone(), on: false }))); } up.set(0, 1, 0).applyQuaternion(car.quat);
    car.wheels.forEach((w, i) => {
      const at = contacts[i], t = T4[i]; if (!w.grounded || dt <= 0) { mark(t, at, 0); return; }
      const over = Math.hypot(w.slipAngle / .16, w.slipRatio / .13), loose = LOOSE[w.surface], damp = !loose && (wet || w.surface === 'wet'), slide = clamp((over - 1) / 2, 0, 1) * clamp(Math.max(v, Math.abs(w.slipRatio) * 3) / 6, 0, 1), bx = car.vel.x * .3, bz = car.vel.z * .3;
      if (loose) { const [kind, k] = loose, run = clamp(v / 25, 0, 1.3); some(n * k * (.12 * run + .5 * slide), () => puff(kind, at, bx, .5 + run, bz, .6 + .4 * slide)); if (w.surface !== 'sand') some(n * (.05 * run + .3 * slide) * (kind === 'earth' ? 1 : .5), () => puff('stone', at, car.vel.x * .5, 1.5 + 2 * run, car.vel.z * .5, 1)); mark(t, at, v > 1 ? -(.16 + .3 * slide) : 0); return; }
      if (damp && v > 5) some(n * clamp((v - 5) / 30, 0, 1.2) * (i > 1 ? .55 : .25), () => puff('spray', at, car.vel.x * .45, .6 + v * .05, car.vel.z * .45, clamp(v / 30, .4, 1.3)));
      if (slide > .06) some(n * slide * (damp ? .12 : .55), () => puff('smoke', at, bx, .3, bz, .35 + .65 * slide)); mark(t, at, slide > .06 ? (damp ? .28 : .62) * clamp(slide * 1.6, .15, 1) : 0);
    });
  }
  function clear() { puffs.array.fill(0); marks.array.fill(0); for (const b of [puffs, marks]) { b.clearUpdateRanges(); b.needsUpdate = true; } head = 0; count.value = 0; until = 0; tail.clear(); cloud.visible = ribbon.visible = false; }
  return {
    emit, clear,
    smoke(c) { colour[0].set(c || KINDS.smoke.c).multiply(tint); }, // the colour of tyre smoke. Nothing: plain white
    update(dt, car, contacts, camera, res = 1) { // res: pixel ratio now / full pixel ratio
      time.value += dt; if (car && dt) emit(dt, car, contacts); cloud.visible = until > time.value; if (!camera) return;
      const u = cloud.material.uniforms, h = innerHeight * Math.min(devicePixelRatio || 1, 1.5) * res; u.uScale.value = h / (2 * Math.tan(camera.fov * Math.PI / 360)); u.uCap.value = h * .24;
    },
    setQuality(level) { const q = LEVELS[level] || LEVELS.medium; if (q === Q) return; Q = q; keep.value = q.marks; clear(); g.setDrawRange(0, q.puffs); r.setDrawRange(0, q.marks * 6); },
    dispose() { for (const o of [cloud, ribbon]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } },
  };
}
