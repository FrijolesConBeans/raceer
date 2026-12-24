// The game loop of both games: /roam/ and /rally/ load this same file (app.which), the launcher at / picks one. Screens choose a session { place, route, car, race, event }, this file loads it and runs it.
// Physics at 60 Hz, drawing at whatever the screen does.
import { createEvents } from './events.js';
import { createSave } from './save.js';
import { createInput } from './input.js';
import { createMenu } from '../ui/menu.js';
import { createScreens } from '../ui/screens.js';
import { createSea } from '../ui/sea.js';
import { createRecorder } from './recorder.js';
import { createSound } from '../sound/index.js';
import { createCareer } from '../career/index.js';

const DT = 1 / 60, $ = id => document.getElementById(id);
const events = createEvents(), save = createSave(), input = createInput(), menu = createMenu($('menu')), S = save.settings, career = createCareer({ events }), sound = createSound(events, save);
const PLACES = { akagi: () => import('../places/akagi.js'), momiji: () => import('../places/momiji.js'), desert: () => import('../places/desert.js'), houston: () => import('../places/houston.js') }, PLACE_LIST = [['akagi', 'Akagi'], ['momiji', 'Momiji Pass'], ['desert', 'Desert'], ['houston', 'Houston']];
const own = id => () => import('../cars/models.js').then(m => ({ build: o => m.build(id, o) })), ours = id => () => import('../cars/ours.js').then(m => ({ build: o => m.build(id, o) })), LOOKS = { kaze: ours('kaze'), suzume: ours('suzume'), tsubame: ours('tsubame'), gt: own('gt'), c5: own('c5'), m4: own('m4'), svj: own('svj') };
const tape = createRecorder(); let sea = createSea($('sea')), room = null, game = null; // room: the garage behind the menus. game: everything that exists only while a place is loaded
input.steering = S.steering; $('perf').hidden = !S.fps;

const app = { menu, save, S, events, input, sound, career, which: document.documentElement.dataset.game === 'roam' ? 'roam' : 'rally', places: () => PLACE_LIST, get game() { return game; }, start, leave, resume, openMap, saveDrive() { const g = game, gp = [...(navigator.getGamepads?.() || [])].find(Boolean); tape.save({ when: new Date().toISOString(), place: g.placeId, route: g.route?.id || null, car: g.carId, feel: g.feel, controller: gp ? gp.id : null, screen: [innerWidth, innerHeight, devicePixelRatio], graphics: g.quality.now?.level, settings: { ...S } }); sound.click('go'); }, setView, showcase,
  volumes() { sound.setVolumes({ master: S.volume / 100, engine: S.engine / 100, effects: S.effects / 100, ambience: S.ambience / 100 }); },
  setFps(on) { save.set('fps', on); $('perf').hidden = !on; }, again() { begin(game.session); resume(); } };
app.volumes(); const screens = createScreens(app);

// The picked car, in the garage behind the menu. null = back to the sea. If the garage can't be made, the sea just stays.
async function showcase(id) { if (game) return; if (!id) { room?.then(r => r?.hide()); return; } room ??= import('../ui/showroom.js').then(m => m.createShowroom($('room'), LOOKS)).catch(e => { console.warn('no garage', e); return null; }); (await room)?.show(id).catch(e => console.warn('no car in the garage', e)); }
function empty() { const r = room; room = null; r?.then(x => x?.stop()); }

function setView(v) {
  save.set('view', v); if (!game) return;
  game.rig.view = v === 'cockpit' && game.cabin ? v : 'chase'; game.rig.snap(); game.car3d.setInside(game.rig.view === 'cockpit');
}
function pause() { game.paused = true; screens.pause(); }
// The big map, only in free roam: plot a course, then drive it.
function openMap() { const g = game; if (!g?.chart || g.route) return; menu.close(); g.paused = true; const q = g.car.quat; g.chart.show(g.car.pos.x, g.car.pos.z, Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))); }
function closeMap() { game.chart.hide(); resume(); }
function guide(g, dt) { // the plotted course, while driving
  const got = g.course.update(dt, g.pose.pos.x, g.pose.pos.z); if (got) { g.hud.call(got === 'done' ? 'You made it' : 'Stop reached', 'up', 2200); sound.click('go'); }
  const t = g.course.turn(); g.hud.turn(!g.course.stops.length ? '' : t && t.dist < 260 ? `${t.side === 'left' ? 'Left' : 'Right'}${t.name && t.name !== 'Link' ? ' on ' + t.name : ''}, ${g.far(t.dist, S.units)}` : `${g.far(g.course.next(), S.units)} to stop`);
}
function resume() { menu.close(); game.paused = false; game.quality.settle(); game.perf.clear(); }

// ---- loading. The same place with another route or car reuses the world.
async function start(session) {
  const say = menu.loading(PLACE_LIST.find(p => p[0] === session.place)[1]); room?.then(r => r?.rest());
  try {
    if (game && game.placeId !== session.place) close();
    if (!game) await open(session, say);
    game.paused = true; await prepare(session, say); begin(session); await game.world.ready?.(game.car.pos);
    await say('Warming up', .98); const { renderer, scene, camera, world, car3d } = game;
    if (!game.cabin) await car3d.cabin().then(c => { world.dressCar(c); game.cabin = true; car3d.setInside(true); return renderer.compileAsync(scene, camera); }).catch(e => console.warn('cabin unavailable', e)); // its lamps change every shader, so those are made ready too
    car3d.setInside(false); await renderer.compileAsync(scene, camera); preload(game); setView(S.view);
    sea?.stop(); sea = null; empty(); $('view').replaceChildren(game.renderer.domElement); game.hud.show(true); resume(); last = null;
  } catch (e) { console.error(e); if (game) close(); sea ??= createSea($('sea')); screens.failed(session); }
}
// Draw everything once in a corner of the hidden canvas, so the graphics card has all of it before the first corner and not at it.
function preload({ scene, renderer, camera, world, fit }) {
  const was = []; scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); renderer.setViewport(0, 0, 32, 32);
  renderer.render(scene, camera); for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; } world.sentAll?.(); fit();
}
const plotting = () => Promise.all([import('./course.js'), import('../ui/bigmap.js')]);
async function open({ place: id }, say) {
  await say('Fetching the place', .03);
  const [T, base, drive, specs, cam, qual, perf, kit, hud, fx, timing, ghost, map, dirt, plot] = await Promise.all([import('three'), PLACES[id]().then(m => m.createPlace()), import('../drive/index.js'), import('../drive/cars.js'), import('./camera.js'), import('./quality.js'), import('./perf.js'), import('../cars/kit.js'), import('../ui/hud.js'), import('../light/effects.js'), import('../race/timing.js'), import('../race/ghost.js'), import('../ui/map.js'), import('../cars/dirt.js'), plotting()]);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .1, 3000), frame3 = () => ({ pos: new T.Vector3(), quat: new T.Quaternion() });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const world = await base.build({ scene, renderer, say }), effects = fx.createEffects(scene, { wet: base.wet, light: base.daylight }), hud3 = hud.createHud($('hud'), events);
  const fit = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  const quality = qual.createQuality(q => { renderer.setPixelRatio(q.res); world.setQuality(q); effects.setQuality(q.level); fit(); }, devicePixelRatio);
  addEventListener('resize', fit); quality.choose(S.quality);
  const course = base.roam ? plot[0].createCourse(base.streets) : null, chart = course && plot[1].createBigMap($('chart'), base, course, { units: () => S.units, sound: k => sound.click(k), close: closeMap });
  game = { T, dirt, course, chart, far: plot[1].far, renderer, scene, camera, base, place: base, placeId: id, world, drive, specs: specs.CARS, kit, quality, effects, fit, contactPoints: fx.contactPoints, timing, ghosts: ghost.createGhosts(), ghost, rig: cam.createCamera(camera), perf: perf.createPerf($('perf'), renderer, () => world.light), hud: hud3, map: map.createMap($('map')),
    rivals: [], frame3, contacts: [0, 1, 2, 3].map(() => new T.Vector3()), pose: frame3(), a: frame3(), b: frame3(), acc: 0, paused: true, cabin: false };
}
// The cars and rules of one session.
async function prepare(session, say) {
  const g = game, { T } = g, look = async (id, o) => { const v = g.kit.mount(await (await LOOKS[id]()).build(o), g.specs[id]); v.dirt = g.dirt.createDirt(v.holder, g.specs[id]); v.ground = -v.group.position.y; g.scene.add(v.holder); g.world.dressCar(v.group); return v; }, drop = v => { if (!v) return; g.scene.remove(v.holder); v.holder.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); }); };
  await say('Rolling the car out', .92);
  if (g.carId !== session.car) { drop(g.car3d); g.cabin = false; g.car3d = await look(session.car); g.carId = session.car; }
  g.spec = session.event ? career.spec(session.car) : g.specs[session.car]; g.place = session.route && g.base.route ? g.base.route(session.route) : g.base; g.route = g.base.roam && !session.route ? null : g.place.routes[0];
  g.feel = session.feel || S.feel; g.key = g.route && `${g.placeId}/${g.route.id}/${session.car}/${g.feel}`;
  g.rivals.forEach(r => drop(r.view)); g.rivals = []; g.createRace = null;
  if (session.race) { await say('Calling the rivals', .95); g.createRace = (await import('../race/ai.js')).createRace; for (const id of session.race.cars) g.rivals.push({ id, view: await look(id, { lite: true }), a: g.frame3(), b: g.frame3() }); }
  drop(g.ghostCar); g.ghostCar = null; g.best = g.route && !session.race ? g.ghosts.get(g.key) : null;
  if (g.best && S.ghost) { const v = g.ghostCar = await look(session.car, { lite: true }); v.holder.traverse(o => { if (o.isSprite) o.visible = false; if (!o.isMesh) return; o.castShadow = false; o.material = new T.MeshBasicMaterial({ color: 0x9fc4e0, transparent: true, opacity: .16, depthWrite: false }); o.renderOrder = 4; }); }
  g.world.setRoute?.(session.route || null); g.map.set(g.place, g.route); setView(S.view);
}
function close() {
  const g = game; game = null; removeEventListener('resize', g.fit); g.hud.off.forEach(f => f()); g.effects.dispose(); g.world.dispose(); g.renderer.dispose(); g.renderer.forceContextLoss();
  g.chart?.hide(); $('view').replaceChildren(); $('hud').hidden = true; $('perf').textContent = ''; g.map.clear(); sound.update(0, null, { paused: true });
}
function leave() { if (game) close(); sea ??= createSea($('sea')); screens.title(); }

// ---- a run
function begin(session) {
  tape.mark('start'); const g = game, { place, route } = g, at = session.at || place.start; g.session = session; g.count = route ? 3.4 : 0; g.shown = null; g.acc = 0; g.air = 0; g.done = 0; g.spot = null;
  g.race = null; g.run = route && g.timing.createTiming(place, { route: session.race ? { ...route, laps: route.laps ? session.race.laps || route.laps : false } : route, car: session.car, feel: g.feel, events, best: save.best(g.key) });
  if (session.race) { const player = { car: null, run: g.run }; const make = car => { player.car = car; return g.createRace(place, { route, cars: session.race.cars, level: session.race.level, feel: 'street', seed: 1 + Math.floor(Math.random() * 900), player, laps: g.run.laps === Infinity ? true : route.laps ? g.run.laps : false }); };
    const probe = g.drive.createCar(g.spec, place.start); g.race = make(probe); const slot = g.race.grid(session.race.cars.length); g.car = g.drive.createCar(g.spec, slot); player.car = g.car; g.car.s = slot.s; }
  else g.car = g.drive.createCar(g.spec, at);
  for (let i = 0; i < 90; i++) { g.drive.step(g.car, { handbrake: true }, place, DT); g.race?.step(DT, false); } // let everyone sit down on their springs
  g.tape = route && !session.race ? g.ghost.createRecorder(session.car) : null; keep(g.b); keep(g.a); g.car3d.dirt.clean(); g.rivals.forEach(r => r.view.dirt.clean()); g.rig.snap(); g.hud.call(''); g.hud.mode(g); g.effects.clear();
}
function keep(k) { const g = game; k.pos.copy(g.car.pos); k.quat.copy(g.car.quat); if (g.race) for (const [i, r] of g.rivals.entries()) { const c = g.race.rivals[i].car, f = k === g.a ? r.a : r.b; f.pos.copy(c.pos); f.quat.copy(c.quat); } }
function step() {
  const g = game, { place, run } = g, car = g.car; g.base.update?.(DT); const inp = { ...input.drive(DT), brakeSensitivity: S.brakes, feel: g.feel, assists: { tcs: S.traction, stability: S.stability, abs: S.abs } }; keep(g.a); g.input = inp;
  if (g.count > 0) {
    g.count -= DT; const n = Math.ceil(g.count); if (n !== g.shown && n <= 3) { g.shown = n; n > 0 ? g.hud.call(String(n), 'count') : g.hud.call('Go', 'count', 800); sound.click(n > 0 ? 'count' : 'go'); }
    g.drive.step(car, { ...inp, throttle: 0, brake: 0, handbrake: true }, place, DT); g.race?.step(DT, false); keep(g.b); return;
  }
  if (g.done) Object.assign(inp, { throttle: 0, brake: .5, steer: inp.steer }); // past the flag: roll to a stop
  const gear = car.gear; g.drive.step(car, inp, place, DT); tape.step(car, inp, input.raw()); const hit = Math.max(place.contain(car) || 0, g.race?.step(DT, true) || 0); if (hit > .05) tape.mark('hit ' + hit.toFixed(2)); if (hit > 1) { events.emit('hit', { strength: hit }); run?.hit(hit); }
  if (!Number.isFinite(car.pos.x + car.pos.y + car.vel.x + car.angVel.y)) { recover(); return; } // never lose the car
  if (car.gear !== gear) events.emit('shift', { from: gear, to: car.gear });
  if (car.airborne) g.air += DT; else { if (g.air > .15) events.emit('land', { air: g.air }); g.air = 0; }
  if (run && !run.finished) { const lap = run.lap; g.tape?.push(run.t, car); run.update(DT, car); if (run.lap !== lap || run.finished) record(); if (run.finished) finish(); }
  keep(g.b); if (g.done && (g.done += DT) > 2.4) { g.done = 0; g.paused = true; screens.results(g.outcome); }
}
// A lap or stage is over: keep it if it is the best, with its ghost.
function record() {
  const g = game, t = g.run.last, old = save.best(g.key); if (!old || t < old.t) { save.setBest(g.key, g.run.best); if (g.tape) { const ghost = g.tape.finish(t); g.ghosts.set(g.key, ghost); if (g.ghostCar || !g.best) g.best = ghost; } } if (g.tape) g.tape = g.ghost.createRecorder(g.carId);
}
function finish() {
  const g = game, { run, session } = g, table = g.race?.standings(), place = table && table.findIndex(r => r.me) + 1; g.done = DT; g.hud.call(place ? ['1st', '2nd', '3rd'][place - 1] || place + 'th' : 'Finish', 'count', 2300);
  g.outcome = { t: run.total, best: run.best?.t, medal: run.medal, table, place, clean: run.clean, session, pay: session.event ? career.finish(session.event, { place, medal: run.medal, clean: run.clean }) : null };
}
events.on('finish', e => { if (game) game.outcomeOld = e.old; });
function recover() { const g = game; tape.mark('reset'); g.drive.resetCar(g.car, g.place); keep(g.b); keep(g.a); g.rig.snap(); }

let last = null;
const tools = { draw: true, get game() { return game; }, menu, input, save, events, start, screens, career };
function frame(now) {
  requestAnimationFrame(frame);
  last ??= now; const ms = now - last, dt = Math.min(.1, Math.max(0, ms / 1000)), work = performance.now(); last = now;
  const { taps, moves } = input.poll(dt);
  if (taps.has('fps')) app.setFps(!S.fps);
  if (taps.size || moves.size) sound.start();
  if (game?.chart?.open) { game.chart.update(dt, { taps, moves }, input.stick()); sound.update(dt, game.car, { paused: true, place: game.place, throttle: 0 }); return; }
  if (!game || menu.open) {
    if (game && taps.has('pause') && !moves.has('back') && !game.outcome) resume(); else { if (moves.size && menu.open) sound.click(moves.has('ok') ? 'go' : moves.has('back') ? 'back' : 'move'); menu.move(moves); }
    if (!game?.car) return;
  } else {
    if (taps.has('pause') && !game.done) pause();
    if (taps.has('camera')) setView(game.rig.view === 'chase' ? 'cockpit' : 'chase');
    if (taps.has('map') && game.course && !game.route) { openMap(); return; }
    if (taps.has('reset') && game.count <= 0) recover();
    if (taps.has('action') && game.spot) { game.spot.go(); return; }
  }
  const g = game; if (!g) return;
  if (!g.paused) { g.acc += dt; while (g.acc >= DT && !g.paused) { g.acc -= DT; step(); } }
  if (!tools.draw) return;
  const k = g.paused ? 1 : g.acc / DT, mix = (f, a, b) => { f.pos.lerpVectors(a.pos, b.pos, k); f.quat.slerpQuaternions(a.quat, b.quat, k); }, move = g.paused ? 0 : dt, night = !!g.place.night; mix(g.pose, g.a, g.b);
  g.car3d.pose(g.pose.pos, g.pose.quat, g.car, move, { brakes: g.input?.brake || (g.count > 0 ? 1 : 0), night, units: S.units, time: g.run?.t || 0, dist: g.run?.s || 0, handbrake: g.input?.handbrake }); g.car3d.dirt.update(move, g.car, g.base.wet, g.car3d.ground);
  if (g.race) for (const [i, r] of g.rivals.entries()) { const v = g.race.rivals[i]; r.pose ??= g.frame3(); mix(r.pose, r.a, r.b); r.view.holder.visible = !(v.finish && !g.route.laps); r.view.pose(r.pose.pos, r.pose.quat, v.car, move, { brakes: v.input?.brake || 0, night }); r.view.dirt.update(move, v.car, g.base.wet, r.view.ground); if (move && r.pose.pos.distanceToSquared(g.pose.pos) < 3600) { g.contactPoints(v.car, g.contacts); g.effects.emit(move, v.car, g.contacts); } }
  if (g.ghostCar) { const f = g.best && g.count <= 0 && g.run && !g.run.finished ? g.ghost.sample(g.best, g.run.t) : null, h = g.ghostCar.holder; h.visible = !!f && !f.done && g.pose.pos.distanceToSquared(f.pos) > 9; if (f) { h.position.copy(f.pos); h.quaternion.copy(f.quat); } }
  g.rig.update(move, g.pose, g.car3d.eye, g.car.speedKmh, g.place.heightAt);
  g.world.update(move, g.pose.pos, g.pose.quat); if (move) g.contactPoints(g.car, g.contacts); g.effects.update(move, move ? g.car : null, g.contacts, g.camera, g.quality.now.res / Math.min(devicePixelRatio, 1.5));
  sound.update(dt, g.car, { inside: g.rig.view === 'cockpit', paused: g.paused, place: g.place, throttle: g.count > 0 || g.done ? 0 : g.input?.throttle });
  if (g.base.spots && !g.route) { const s = g.base.spots.find(s => Math.hypot(s.x - g.pose.pos.x, s.z - g.pose.pos.z) < 6.5); g.spot = s ? { ...s, go: () => screens.spot(s) } : null; g.hud.hint(s ? `${s.name}   Enter or X` : ''); }
  if (g.course && !g.route && move) guide(g, move);
  g.hud.update(g, S.units); g.map.update(g);
  g.renderer.render(g.scene, g.camera);
  if (!g.paused) { tape.frame(ms / 1000); g.quality.frame(ms); g.perf.frame(ms, performance.now() - work, g.quality.now, now); }
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sound.start());
addEventListener('blur', () => { if (game && !game.paused && !menu.open && game.count <= 0 && !game.done && !tools.stay) pause(); });
window.__dusk = tools; // for next/tools/drive.mjs
screens.title(); requestAnimationFrame(frame);
