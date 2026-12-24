// Dusk Rally: the game loop. Title -> load a place and a car -> 3, 2, 1 -> laps. Physics at 60 Hz, drawing at whatever the screen does.
import { createEvents } from './events.js';
import { createSave } from './save.js';
import { createInput } from './input.js';
import { createMenu } from '../ui/menu.js';
import { clock } from '../ui/hud.js';
import { createSea } from '../ui/sea.js';
import { createSound } from '../sound/index.js';

const DT = 1 / 60, $ = id => document.getElementById(id);
const events = createEvents(), save = createSave(), input = createInput(), menu = createMenu($('menu')), S = save.settings;
function volumes() { return { master: S.volume / 100, engine: S.engine / 100, effects: S.effects / 100, ambience: S.ambience / 100 }; }
const setVolume = k => v => { save.set(k, v); sound.setVolumes(volumes()); };
const PLACES = { akagi: () => import('../places/akagi.js'), momiji: () => import('../places/momiji.js'), desert: () => import('../places/desert.js') }, PLACE_LIST = [['akagi', 'Akagi'], ['momiji', 'Momiji Pass'], ['desert', 'Desert']], own = id => () => import('../cars/models.js').then(m => ({ build: o => m.build(id, o) })), LOOKS = { kaze: () => import('../cars/kaze.js'), gt: own('gt'), c5: own('c5'), m4: own('m4'), svj: own('svj') };
const GARAGE = [['kaze', 'Kaze'], ['gt', '350Z'], ['c5', 'Corvette C5'], ['m4', 'M4 GTS'], ['svj', 'SVJ Roadster']];
const sound = createSound(events, save); sound.setVolumes(volumes()); let sea = createSea($('sea')), game = null; // everything that exists only once a place is loaded
input.steering = S.steering; $('perf').hidden = !S.fps;

function setView(v) {
  save.set('view', v); if (!game) return;
  game.rig.view = v === 'cockpit' && game.cabin ? v : 'chase'; game.rig.snap(); game.car3d.setInside(game.rig.view === 'cockpit');
}
function setFps(on) { save.set('fps', on); $('perf').hidden = !on; }
const settings = back => menu.show({ title: 'Settings', onBack: back, cover: !game, list: [
  { label: 'Graphics', value: S.quality, options: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], set: v => { save.set('quality', v); game?.quality.choose(v); } },
  { label: 'FPS readout', value: S.fps, options: [[false, 'Off'], [true, 'On']], set: setFps },
  { label: 'Speed', value: S.units, options: [['mph', 'mph'], ['km/h', 'km/h']], set: v => save.set('units', v) },
  { label: 'Driving feel', value: S.feel, options: [['rally', 'Rally'], ['street', 'Street'], ['arcade', 'Arcade'], ['drift', 'Drift']], set: v => save.set('feel', v) },
  ...[['traction', 'Traction control'], ['stability', 'Stability control'], ['abs', 'ABS']].map(([k, label]) => ({ label, value: S[k], options: [[false, 'Off'], [true, 'On']], set: v => save.set(k, v) })),
  { label: 'Volume', value: S.volume, min: 0, max: 100, step: 10, set: setVolume('volume') },
  { label: 'Engine sound', value: S.engine, min: 0, max: 100, step: 10, set: setVolume('engine') },
  { label: 'Stick response', value: S.steering, min: 0, max: 100, step: 5, set: v => { save.set('steering', v); input.steering = v; } },
  { label: 'Brake response', value: S.brakes, min: 0, max: 100, step: 5, set: v => save.set('brakes', v) },
  { label: 'Back', go: back },
] });
const title = () => menu.show({ title: 'Dusk Rally', note: 'The remake, first test build: Akagi, just after a storm.', cover: true, list: [
  { label: 'Drive', go: () => load(PLACES[S.place] ? S.place : 'akagi', S.car) }, { label: 'Place', value: PLACES[S.place] ? S.place : 'akagi', options: PLACE_LIST, set: v => save.set('place', v) }, { label: 'Car', value: S.car, options: GARAGE, set: v => save.set('car', v) }, { label: 'Settings', go: () => settings(title) } ] });
function pause() {
  game.paused = true;
  menu.show({ title: 'Paused', note: 'Controller: triggers for gas and brake, A handbrake, Y camera, View resets. Keyboard: WASD or arrows, Space, C, R. F3 shows FPS.', onBack: resume, list: [
    { label: 'Resume', go: resume }, { label: 'Restart', go: () => { restart(); resume(); } },
    { label: 'Camera', value: S.view, options: [['chase', 'Chase'], ['cockpit', 'Cockpit']], set: setView },
    { label: 'FPS readout', value: S.fps, options: [[false, 'Off'], [true, 'On']], set: setFps },
    { label: 'Settings', go: () => settings(pause) }, { label: 'Change car or place', go: leave } ] });
}
// Back to the title: everything the place and car used is handed back.
function leave() {
  const g = game; if (!g) return; game = null; removeEventListener('resize', g.fit); g.off.forEach(f => f()); g.effects.dispose(); g.world.dispose(); g.renderer.dispose(); g.renderer.forceContextLoss(); $('view').replaceChildren(); $('hud').hidden = true; $('perf').textContent = ''; sound.update(0, null, { paused: true });
  sea = createSea($('sea')); title();
}
function results(e) {
  game.paused = true; menu.show({ title: clock(e.t), note: e.best ? (e.old ? `A new best, ${(e.old - e.t).toFixed(2)} s faster.` : 'Your first time here. That is the one to beat.') : `${(e.t - e.old).toFixed(2)} s off your best of ${clock(e.old)}.`, onBack: leave, list: [{ label: 'Go again', go: () => { restart(); resume(); } }, { label: 'Change car or place', go: leave }] });
}
function resume() { menu.close(); game.paused = false; game.quality.settle(); game.perf.clear(); }

async function load(placeId, carId) {
  const say = menu.loading(PLACE_LIST.find(p => p[0] === placeId)[1]);
  try {
    await say('Fetching the track', .03);
    const [T, place, look, drive, specs, cam, qual, perf, kit, hud, fx] = await Promise.all([import('three'), PLACES[placeId]().then(m => m.createPlace()), LOOKS[carId](), import('../drive/index.js'), import('../drive/cars.js'), import('./camera.js'), import('./quality.js'), import('./perf.js'), import('../cars/kit.js'), import('../ui/hud.js'), import('../light/effects.js')]);
    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .1, 3000);
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const world = await place.build({ scene, renderer, say });
    await say('Rolling the car out', .94);
    const spec = specs.CARS[carId], car3d = kit.mount(await look.build(), spec); scene.add(car3d.holder); world.dressCar(car3d.group);
    const fit = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
    const quality = qual.createQuality(q => { renderer.setPixelRatio(q.res); world.setQuality(q); game?.effects.setQuality(q.level); fit(); }, devicePixelRatio);
    game = { T, renderer, scene, camera, place, world, spec, car3d, drive, quality, rig: cam.createCamera(camera), perf: perf.createPerf($('perf'), renderer, () => world.light), hud: hud.createHud($('hud'), events), effects: fx.createEffects(scene, { wet: place.wet, light: place.daylight }), contacts: [0, 1, 2, 3].map(() => new T.Vector3()), contactPoints: fx.contactPoints, fit, off: [], cabin: false, paused: false, key: `${placeId}/${place.routes[0].id}/${carId}`,
      pose: { pos: new T.Vector3(), quat: new T.Quaternion() }, a: { pos: new T.Vector3(), quat: new T.Quaternion() }, b: { pos: new T.Vector3(), quat: new T.Quaternion() }, acc: 0 };
    addEventListener('resize', fit); quality.choose(S.quality); game.off = game.hud.off || []; restart(); setView(S.view);
    await say('Warming up', .98); await renderer.compileAsync(scene, camera);
    sea?.stop(); sea = null; $('view').replaceChildren(renderer.domElement); game.hud.show(true); menu.close(); quality.settle(); last = null;
    car3d.cabin().then(g => { world.dressCar(g); game.cabin = true; setView(S.view); }).catch(e => console.warn('cabin unavailable', e)); // behind the first drive
  } catch (e) { console.error(e); game = null; menu.show({ title: 'Could not load', note: 'Check the connection and try again.', cover: true, list: [{ label: 'Try again', go: () => load(placeId, carId) }, { label: 'Back', go: title }] }); }
}

// ---- a run: count down, then laps until the player stops
function restart() {
  const g = game; g.car = g.drive.createCar(g.spec, g.place.start); g.count = 3.4; g.shown = null; g.t = 0; g.s = 0; g.sector = 0; g.splits = []; g.last = null; g.acc = 0; g.air = 0;
  for (let i = 0; i < 90; i++) g.drive.step(g.car, { handbrake: true }, g.place, DT); // let it sit down on its springs
  keep(g.b); keep(g.a); g.rig.snap(); g.hud.call(''); g.effects.clear();
}
function keep(k) { k.pos.copy(game.car.pos); k.quat.copy(game.car.quat); }
function step() {
  const g = game, { car, place } = g, inp = { ...input.drive(DT), brakeSensitivity: S.brakes, feel: S.feel, assists: { tcs: S.traction, stability: S.stability, abs: S.abs } }; keep(g.a);
  g.input = inp;
  if (g.count > 0) {
    g.count -= DT; const n = Math.ceil(g.count); if (n !== g.shown && n <= 3) { g.shown = n; n > 0 ? g.hud.call(String(n), 'count') : g.hud.call('Go', 'count', 800); sound.click(n > 0 ? 'count' : 'go'); }
    g.drive.step(car, { ...inp, throttle: 0, brake: 0, handbrake: true }, place, DT); keep(g.b); return;
  }
  const gear = car.gear; g.drive.step(car, inp, place, DT); const hit = place.contain(car) || 0; if (hit > 1) events.emit('hit', { strength: hit });
  if (!Number.isFinite(car.pos.x + car.pos.y + car.vel.x + car.angVel.y)) { recover(); return; } // never lose the car
  if (car.gear !== gear) events.emit('shift', { from: gear, to: car.gear });
  if (car.airborne) g.air += DT; else { if (g.air > .15) events.emit('land', { air: g.air }); g.air = 0; }
  g.t += DT; g.s = car.s = place.advance(g.s, place.nearest(car.pos.x, car.pos.z)); keep(g.b);
  const cp = place.checkpoints[g.sector]; if (g.s < cp.s) return;
  const best = save.best(g.key);
  if (!cp.finish) { g.splits.push(g.t); events.emit('sector', { t: g.t, delta: best?.sectors[g.sector] ? g.t - best.sectors[g.sector] : null }); g.sector++; return; }
  const lap = { t: g.t, sectors: g.splits }, isBest = !best || g.t < best.t; if (isBest) save.setBest(g.key, lap);
  if (!place.routes[0].laps) { const e = { t: g.t, best: isBest, old: best?.t }; g.last = g.t; events.emit('finish', e); results(e); return; }
  g.last = g.t; g.t = 0; g.s -= place.finishS; g.sector = 0; g.splits = []; events.emit('lap', { t: lap.t, best: isBest, old: best?.t });
}
function recover() { const g = game; g.drive.resetCar(g.car, g.place); keep(g.b); keep(g.a); g.rig.snap(); }

let last = performance.now();
const tools = { draw: true, get game() { return game; }, menu, input, save, events };
function frame(now) {
  requestAnimationFrame(frame);
  last ??= now; const ms = now - last, dt = Math.min(.1, Math.max(0, ms / 1000)), work = performance.now(); last = now;
  const { taps, moves } = input.poll(dt);
  if (taps.has('fps')) setFps(!S.fps);
  if (taps.size || moves.size) sound.start();
  if (!game || menu.open) {
    if (game && taps.has('pause') && !moves.has('back')) resume(); else { if (moves.size && menu.open) sound.click(moves.has('ok') ? 'go' : moves.has('back') ? 'back' : 'move'); menu.move(moves); }
    if (!game || !game.paused) return;
  } else {
    if (taps.has('pause')) pause();
    if (taps.has('camera')) setView(game.rig.view === 'chase' ? 'cockpit' : 'chase');
    if (taps.has('reset') && game.count <= 0) recover();
  }
  const g = game;
  if (!g.paused) { g.acc += dt; while (g.acc >= DT) { g.acc -= DT; step(); } }
  if (!tools.draw) return;
  const k = g.paused ? 1 : g.acc / DT; g.pose.pos.lerpVectors(g.a.pos, g.b.pos, k); g.pose.quat.slerpQuaternions(g.a.quat, g.b.quat, k);
  const move = g.paused ? 0 : dt; g.car3d.pose(g.pose.pos, g.pose.quat, g.car, move, { brakes: g.input?.brake || (g.count > 0 ? 1 : 0), night: g.place.night, units: S.units, time: g.t, dist: g.s, handbrake: g.input?.handbrake });
  g.rig.update(move, g.pose, g.car3d.eye, g.car.speedKmh, g.place.heightAt);
  g.world.update(move, g.pose.pos); if (move) g.contactPoints(g.car, g.contacts); g.effects.update(move, move ? g.car : null, g.contacts, g.camera, g.quality.now.res / Math.min(devicePixelRatio, 1.5));
  sound.update(dt, g.car, { inside: g.rig.view === 'cockpit', paused: g.paused, place: g.place, throttle: g.count > 0 ? 0 : g.input?.throttle });
  g.hud.update(g.car, g.t, save.best(g.key)?.t, g.last, S.units);
  g.renderer.render(g.scene, g.camera);
  if (!g.paused) { g.quality.frame(ms); g.perf.frame(ms, performance.now() - work, g.quality.now, now); }
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sound.start());
addEventListener('blur', () => { if (game && !game.paused && !menu.open && game.count <= 0 && !tools.stay) pause(); });
window.__dusk = tools; // for next/tools/drive.mjs
title(); requestAnimationFrame(frame);
