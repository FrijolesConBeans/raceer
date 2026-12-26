// The garage behind the menus: a bay at Gus the Barber at dusk, with the car you picked turning slowly on a wet floor.
// Loaded the first time a car is shown, thrown away when a drive starts. 30 frames a second is plenty here.
import * as T from 'three';
import { mount } from '../cars/kit.js';
import { CARS } from '../drive/cars.js';
import { dealerRoom, partsRoom } from './rooms.js';
import { dressUp } from '../cars/custom.js';
import { DEFAULT_LOOK, lookOption } from '../cars/custom-options.js';
import { halo } from '../cars/kit.js';
import { partModel } from '../cars/part-models.js';
import { viewOf } from './views.js';
import { variant } from '../cars/charger.js';

const paint = (w, h, f, repeat) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t; };
const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

function room() {
  const g = new T.Group(), rnd = random(77), box = (w, h, d, x, y, z, m) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; }, solid = (color, roughness = .8, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness }), glow = (r, gr, b) => new T.MeshBasicMaterial({ color: new T.Color(r, gr, b) });
  const brick = paint(512, 512, (x, w, h) => { x.fillStyle = '#2f211e'; x.fillRect(0, 0, w, h); for (let r = 0; r < 24; r++) for (let c = -1; c < 9; c++) { x.fillStyle = ['#7d5a4b', '#735143', '#664a40', '#86614f', '#5e443b'][rnd() * 5 | 0]; x.fillRect(c * 64 + r % 2 * 32 + 2, r * 21.33 + 2, 60, 18); } for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() > .5 ? '#1c120f2a' : '#ffc39a14'; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 3); } }, [3.2, 1.1]);
  const wall = new T.MeshStandardMaterial({ map: brick, roughness: .92 }), steel = solid(0x2b3036, .5, .6), dark = solid(0x14171b, .7), top = 4.7;
  box(17, top, .3, 0, top / 2, -5.2, wall); box(.3, top, 12, -8.3, top / 2, .6, wall); box(17, .3, 12, 0, top + .15, .6, dark);
  for (const x of [-5.4, -1.8, 1.8, 5.4]) box(.18, .34, 12, x, top - .17, .6, steel);
  // the bay door on the right is rolled up: dusk, and downtown in the distance
  const dusk = new T.MeshBasicMaterial({ map: paint(1024, 512, (x, w, h) => { const s = x.createLinearGradient(0, 0, 0, h); for (const [k, c] of [[0, '#28323d'], [.38, '#4d4248'], [.62, '#b5602f'], [.80, '#ffab5c'], [.86, '#ffcf8f'], [.87, '#191a1f'], [1, '#101216']]) s.addColorStop(k, c); x.fillStyle = s; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const bw = 14 + rnd() * 34, mid = Math.exp(-(((i - 24) / 9) ** 2)), bh = 24 + rnd() * 60 + mid * rnd() * 210, bx = i * 23 - 10, by = h * .87 - bh; x.fillStyle = `rgb(${34 + rnd() * 14 | 0},${32 + rnd() * 10 | 0},${42 + rnd() * 12 | 0})`; x.fillRect(bx, by, bw, bh); for (let k = 0; k < bh * bw / 170; k++) { x.fillStyle = rnd() > .25 ? '#ffcf86' : '#cfe0ee'; x.globalAlpha = .35 + rnd() * .5; x.fillRect(bx + 2 + rnd() * (bw - 5), by + 3 + rnd() * (bh - 6), 2, 2); } x.globalAlpha = 1; } }) }); dusk.color.setScalar(1.25);
  const view = new T.Mesh(new T.PlaneGeometry(14, 7), dusk); view.position.set(12, 2.9, -1); view.rotation.y = -Math.PI / 2; g.add(view);
  box(.3, top, 2.6, 8.3, top / 2, -3.9, wall); box(.3, 1.0, 12, 8.3, top - .5, .6, steel); for (let i = 0; i < 5; i++) box(.34, .03, 12, 8.28, top - .9 + i * .18, .6, dark); for (const z of [-2.55, 5.4]) box(.42, top, .14, 8.25, top / 2, z, steel);
  // the sign, with a warm tube round it
  const six = [[9, 88], [256, 10], [503, 88], [503, 296], [256, 374], [9, 296]], sign = new T.Mesh(new T.PlaneGeometry(2.7, 2.02), new T.MeshBasicMaterial({ transparent: true, map: paint(512, 384, x => { x.beginPath(); for (const p of six) x.lineTo(...p); x.closePath(); x.fillStyle = '#15181c'; x.fill(); x.strokeStyle = '#f3d7a9'; x.lineWidth = 9; x.stroke(); x.textAlign = 'center'; x.fillStyle = '#fff0d2'; x.font = 'bold 33px Georgia,serif'; x.fillText('CUT  &  PRIDE', 256, 95); x.font = 'italic bold 163px Georgia,serif'; x.fillText('GUS', 255, 243); x.font = 'bold 43px Arial,sans-serif'; x.fillText('THE BARBER', 256, 301); }) }));
  sign.position.set(2.5, 3.0, -5.0); g.add(sign); const tube = glow(4.2, 1.5, .35), at = six.map(([a, b]) => new T.Vector3(2.5 + (a / 512 - .5) * 2.86, 3.0 - (b / 384 - .5) * 2.16, -4.98)); at.forEach((a, i) => { const b = at[(i + 1) % 6], o = new T.Mesh(new T.CylinderGeometry(.03, .03, a.distanceTo(b), 8), tube); o.position.lerpVectors(a, b, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(o); });
  // a barber pole each side of it, a bench, a tool chest, spare tyres
  const stripes = new T.MeshBasicMaterial({ map: paint(64, 64, (x, w, h) => { x.fillStyle = '#f3ead8'; x.fillRect(0, 0, w, h); for (const [k, c] of [[0, '#c5301f'], [32, '#234a86']]) for (let i = -1; i < 2; i++) { x.fillStyle = c; x.beginPath(); x.moveTo(0, k + i * 64); x.lineTo(64, k + i * 64 + 64); x.lineTo(64, k + i * 64 + 78); x.lineTo(0, k + i * 64 + 14); x.fill(); } }, [2, 4]) });
  for (const x of [.55, 4.45]) { const p = new T.Mesh(new T.CylinderGeometry(.10, .10, .95, 20), stripes); p.position.set(x, 2.95, -4.86); g.add(p); for (const y of [2.42, 3.48]) { const c = new T.Mesh(new T.SphereGeometry(.14, 16, 10), solid(0xb9bcc0, .25, 1)); c.position.set(x, y, -4.86); g.add(c); } }
  box(3.4, .08, .7, 5.6, .95, -4.6, solid(0x5a3b26, .7)); for (const x of [4.05, 7.15]) box(.08, .92, .6, x, .46, -4.6, steel); box(1.1, 1.0, .55, -.9, .55, -4.7, solid(0x8e2417, .35, .3)); for (let i = 0; i < 4; i++) box(1.0, .018, .02, -.9, .28 + i * .22, -4.41, solid(0xb9bcc0, .3, 1));
  const rubber = solid(0x111214, .85); for (let i = 0; i < 4; i++) { const t = new T.Mesh(new T.TorusGeometry(.25, .10, 10, 26), rubber); t.rotation.x = Math.PI / 2; t.position.set(-2.6, .11 + i * .21, -4.5); g.add(t); } for (const [x, c] of [[4.6, 0xd98a1c], [4.95, 0x2d6b74], [5.3, 0x8e2417]]) box(.2, .26, .2, x, 1.12, -4.6, solid(c, .4));
  // long lamps in the ceiling: these are what the paint shows
  for (const [x, z, w] of [[-3.6, .6, 6], [0, .6, 6], [3.6, .6, 6]]) { box(.16, .05, w, x, top - .42, z, glow(11, 9.6, 7.8)); box(.34, .07, w + .1, x, top - .37, z, dark); }
  return g;
}

// kind: which room. The garage is Gus the Barber; the dealer and the parts shop belong to the Houston career.
const ROOMS = {
  garage: () => ({ group: room(), sky: 0x0b0d10, exposure: 1.3, floor: 'rgba(38,38,40,.86)', lights: [[-3, 3.9, 1, 0xffdcb0, 26, 12], [3, 3.9, 1, 0xffdcb0, 26, 12], [2.5, 2.9, -3.9, 0xffa860, 12, 7], [7.4, 2.2, -.5, 0xff8a40, 30, 11]] }),
  dealer: dealerRoom, parts: partsRoom,
};

export function createShowroom(root, LOOKS, kind = 'garage') {
  const canvas = document.createElement('canvas'), renderer = new T.WebGLRenderer({ canvas, antialias: true }), scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .1, 60), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.toneMapping = T.ACESFilmicToneMapping; const place = ROOMS[kind](); renderer.toneMappingExposure = place.exposure; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.info.autoReset = true; canvas.style.opacity = 0; root.replaceChildren(canvas);
  const above = place.group, below = above.clone(), spin = new T.Group(), under = new T.Group(); below.scale.y = under.scale.y = -1; scene.add(above, below, spin, under, new T.HemisphereLight(0xffe2c0, 0x1b1d22, .5)); scene.background = new T.Color(place.sky);
  for (const [x, y, z, c, i, d] of place.lights) { const p = new T.PointLight(c, i, d); p.position.set(x, y, z); scene.add(p); }
  const pmrem = new T.PMREMGenerator(renderer), envAt = pmrem.fromScene(scene, .006, .1, 40, ); scene.environment = envAt.texture; scene.environmentIntensity = 1.9; pmrem.dispose();
  // the wet floor is glass over the room turned upside down
  const rnd = random(9), wet = paint(1024, 1024, (x, w, h) => { x.fillStyle = place.floor; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const a = rnd() * w, b = rnd() * h, r = 60 + rnd() * 170, s = x.createRadialGradient(a, b, 0, a, b, r); s.addColorStop(0, 'rgba(0,0,0,.30)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = i % 2 ? 'destination-out' : 'source-over'; x.fillStyle = s; x.fillRect(0, 0, w, h); } x.globalCompositeOperation = 'source-over'; for (let i = 0; i < 16000; i++) { x.fillStyle = rnd() > .5 ? 'rgba(255,240,220,.05)' : 'rgba(0,0,0,.12)'; x.fillRect(rnd() * w, rnd() * h, 2, 2); } x.fillStyle = 'rgba(10,10,12,.8)'; for (const k of [.33, .66]) { x.fillRect(k * w, 0, 3, h); x.fillRect(0, k * h, w, 3); } });
  const floor = new T.Mesh(new T.PlaneGeometry(26, 20), new T.MeshStandardMaterial({ map: wet, transparent: true, roughness: .55, envMapIntensity: .12 })); floor.rotation.x = -Math.PI / 2; floor.renderOrder = 0; scene.add(floor);
  let want = null, shown = null, cars = [], next = 0, last = 0, on = true, turn = -.62, dead = false;

  const drop = () => { for (const c of cars) { c.holder.removeFromParent(); c.holder.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { if (m?.map?.isCanvasTexture) m.map.dispose(); if (m?.emissiveMap?.isCanvasTexture) m.emissiveMap.dispose(); m?.dispose?.(); } }); } cars = []; };
  const seat = async (id, into, o) => { const c = mount(await (await LOOKS[id]()).build(o), CARS[id]); c.holder.position.y = -c.group.position.y; if (into === under) c.holder.traverse(m => { if (m.isSprite || m.material?.isMeshBasicMaterial) m.visible = false; }); for (const m of c.lamps.head) m.emissiveIntensity = 1.6; for (const m of c.lamps.tail) m.emissiveIntensity = .9; c.holder.traverse(m => { if (m.isSprite) m.material.opacity = .22; }); return c; };
  // style: the looks fitted to this car, or nothing for the car as it comes. Changing only the style keeps the car where it is.
  let style = DEFAULT_LOOK, between = false; // between: a card stands on the right too, so the car goes in the middle
  const wear = s => { style = s || DEFAULT_LOOK; for (const c of cars) dressUp(c, style); };
  let within = false; // seen from the driver's seat, to choose a dashboard
  // focus: { on: which part to look at (ui/views.js), tier: for a part that hides inside the car, which model of it to show }
  let focus = null, prop = null; const stage = new T.Group(); scene.add(stage);
  function aim(f) {
    focus = f && cars[0] ? viewOf(f.on, cars[0]) : null; smoke.on = f?.on === 'smoke';
    const key = focus?.part && f.tier !== undefined ? f.on + f.tier : ''; if (key !== prop?.key) { if (prop?.mesh) { prop.mesh.removeFromParent(); prop.mesh.geometry.dispose(); } const mesh = key ? partModel(f.on, f.tier) : null; if (mesh) { stage.add(mesh); mesh.scale.setScalar(.01); } prop = { key, mesh }; }
  }
  // tire smoke, so its colour can be chosen by eye: soft puffs off the back tires while they spin
  const smoke = { on: false, list: [] };
  function puffs(dt, now) {
    if (smoke.on && !smoke.list.length) smoke.list = Array.from({ length: 26 }, (_, i) => { const s = new T.Sprite(new T.SpriteMaterial({ map: halo(), transparent: true, depthWrite: false, opacity: 0 })); s.userData = { age: i / 26, side: i % 2 ? 1 : -1, wild: random(i + 5)() }; spin.add(s); return s; });
    for (const s of smoke.list) {
      s.visible = smoke.on; if (!smoke.on) continue; const u = s.userData, w = cars[0].wheels[u.side > 0 ? 2 : 3].position, z = cars[0].group.position.z; u.age += dt * .42; if (u.age > 1) { u.age -= 1; u.wild = (u.wild * 7.13 + .37) % 1; }
      s.material.color.set(lookOption('smoke', style.smoke)?.color || '#d8d6da').multiplyScalar(.7); s.material.opacity = .62 * Math.min(1, u.age * 6) * (1 - u.age); s.scale.setScalar(.5 + u.age * 2.1); s.position.set(w.x + u.side * (u.age * .5 + (u.wild - .5) * .3), .16 + u.age * (.5 + u.wild * .6), w.z + z - .25 - u.age * (1.1 + u.wild));
    }
    if (smoke.on) for (const c of cars) for (const i of [2, 3]) c.wheels[i].rotation.x = now / 45;
  }
  async function show(id, s, middle = false, inside = false, f = null) { const model = variant(id, s), key = [id, model.body, inside && model.dash].join(); want = key; on = true; if (middle !== between) { between = middle; fit(); } if (key === shown) { wear(s); aim(f); canvas.style.opacity = 1; requestAnimationFrame(frame); return; }
    const pair = await Promise.all([seat(id, spin, model), seat(id, under, { ...model, lite: true })]); if (inside) await pair[0].cabin(); if (dead || want !== key) return; drop(); if (shown?.split(',')[0] === id) turn = -.62; /* the same car in another shape: from the front, where the change is */ shown = key; cars = pair; within = inside; if (inside) pair[0].setInside(true); under.visible = !inside; fit(); wear(s); smoke.list = []; for (const o of [...spin.children]) o.removeFromParent(); spin.add(pair[0].holder); under.add(pair[1].holder); aim(f); if (f) now3 = null; draw(performance.now()); canvas.style.opacity = 1; requestAnimationFrame(frame); }
  function fit() { const w = innerWidth, h = innerHeight, tall = w < h * .9, wide = w / h; renderer.setSize(w, h, false); camera.aspect = wide; camera.fov = within ? 58 : 30; camera.near = within ? .03 : .1;
    if (within) { const e = cars[0].eye; camera.position.set(-e.x, e.y + cars[0].holder.position.y, -e.z); camera.rotation.set(-.12, 0, 0); camera.setViewOffset(w, h, -w * .1, h * .1, w, h); camera.updateProjectionMatrix(); return; } // the car faces the back wall
    camera.setViewOffset(w, h, tall ? 0 : -w * (between ? .125 : .045), tall ? -h * .085 : h * .055, w, h); camera.updateProjectionMatrix(); if (shown) { place3(0); renderer.render(scene, camera); } }
  // The camera always stands on the same side of the room. For a part, the car turns that part towards it and the camera moves in.
  // now3: where it is now, { x, y, z of what it looks at, pitch, far }. It glides to where it should be.
  let now3 = null, sway = 0; const lamp = new T.PointLight(0xfff1e0, 0, 12, 1.6); scene.add(lamp); const SIDE = Math.atan2(-1.6, 8.3), RAD = Math.PI / 180, spot = new T.Vector3();
  function place3(dt) {
    const w = innerWidth, h = innerHeight, tall = w < h * .9, wide = w / h; let to;
    if (focus) {
      const goal = SIDE - focus.yaw * RAD + (still ? 0 : Math.sin(sway += dt * .45) * .07); turn += Math.atan2(Math.sin(goal - turn), Math.cos(goal - turn)) * (now3 ? 1 - Math.exp(-dt * 5) : 1);
      spot.set(focus.at[0], focus.at[1], focus.at[2] + cars[0].group.position.z).applyAxisAngle(camera.up, turn); to = { x: spot.x, y: spot.y, z: spot.z, pitch: focus.pitch * RAD, far: focus.far * (tall ? Math.min(2.1, Math.max(1.25, 1.02 / wide)) : Math.max(1, 1.5 / wide)) };
    } else { if (!still) turn += dt * .16; const z = tall ? Math.max(14, 11 / wide) : Math.max(8.3, 14 / wide), y = tall ? .2 : .78; to = { x: 0, y, z: 0, pitch: Math.atan2(1.35 - y, Math.hypot(1.6, z)), far: Math.hypot(1.6, z, 1.35 - y) }; }
    if (!now3 || still) now3 = to; else { const k = 1 - Math.exp(-dt * 5); for (const i in to) now3[i] += (to[i] - now3[i]) * k; }
    const flat = Math.cos(now3.pitch) * now3.far; camera.position.set(now3.x + Math.sin(SIDE) * flat, Math.max(.1, now3.y + Math.sin(now3.pitch) * now3.far), now3.z + Math.cos(SIDE) * flat); camera.lookAt(now3.x, now3.y, now3.z);
    // a lamp over your shoulder while you look at one part, so black wheels and dark paint show
    lamp.position.set(camera.position.x + 1.1, camera.position.y + 1.1, camera.position.z + .2); lamp.intensity += ((focus ? 15 : 0) - lamp.intensity) * (still ? 1 : 1 - Math.exp(-dt * 5));
  }
  function draw(now) {
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now; if (!within) { place3(dt); puffs(dt, now); } spin.rotation.y = under.rotation.y = within ? Math.PI : turn;
    if (prop?.mesh && focus?.part) { const m = prop.mesh, [x, y, z] = focus.part; stage.rotation.y = turn; m.position.set(x, y + (still ? 0 : Math.sin(now / 900) * .015), z + cars[0].group.position.z); if (!still) m.rotation.y += dt * .5; else m.rotation.y = .7; m.scale.setScalar(m.scale.x + (1 - m.scale.x) * (still ? 1 : 1 - Math.exp(-dt * 9))); }
    renderer.render(scene, camera);
  }
  let queued = false; function frame(now) { if (dead || !on || !shown) return; if (!queued) { queued = true; requestAnimationFrame(t => { queued = false; frame(t); }); } if (now < next) return; next = now + 32; draw(now); }
  addEventListener('resize', fit); fit();
  return { show, hide() { on = false; canvas.style.opacity = 0; want = null; }, rest() { on = false; }, info: () => renderer.info.render, stop() { dead = true; removeEventListener('resize', fit); drop(); if (prop?.mesh) prop.mesh.geometry.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.replaceChildren(); } };
}
