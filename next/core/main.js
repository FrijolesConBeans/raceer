// The game loop of both games: /roam/ and /rally/ load this same file (app.which), the launcher at / picks one. Screens choose a session { place, route, car, race, event }, this file loads it and runs it.
// Physics at 60 Hz, drawing at whatever the screen does.
import { createDrift } from '../race/drift.js';
import { createNitrous } from '../race/nitrous.js';
import { createTraps } from '../career/traps.js';
import { createTraffic, CAPS } from '../race/traffic.js';
import { createEvents } from './events.js';
import { disk } from './disk.js';
import { createSecret, listen } from './secret.js';
import { createSave } from './save.js';
import { isPhone } from './phone.js';
import { createMobile } from '../ui/mobile.js';
import { createTilt } from './tilt.js';
import { createInput } from './input.js';
import { createMenu } from '../ui/menu.js';
import { createScreens, RACES } from '../ui/screens.js';
import { createSea } from '../ui/sea.js';
import { createRecorder } from './recorder.js';
import { createSound } from '../sound/index.js';
import { createCareer } from '../career/index.js';
import { createStreetCareer, rivalFeel, tuned as withParts } from '../career/street.js';
import { DEFAULT_LOOK, lookOption } from '../cars/custom-options.js';
import { variant } from '../cars/charger.js';
import { houstonCar } from '../drive/houston.js';
import { ahead } from './preloads.js';

const DT = 1 / 60, $ = id => document.getElementById(id);
const events = createEvents(), save = createSave(), input = createInput(), menu = createMenu($('menu')), S = save.settings, career = createCareer({ events }), street = createStreetCareer({ events }), sound = createSound(events, save);
const PLACES = { akagi: () => import('../places/akagi.js'), momiji: () => import('../places/momiji.js'), desert: () => import('../places/desert.js'), houston: () => import('../places/houston.js') }, PLACE_LIST = [['akagi', 'Akagi'], ['momiji', 'Momiji Pass'], ['desert', 'Desert'], ['houston', 'Houston']];
const own = id => () => import('../cars/models.js').then(m => ({ build: o => m.build(id, o), ahead: o => m.fetchAhead(id, o) })), ours = id => () => import('../cars/ours.js').then(m => ({ build: o => m.build(id, o), ahead: o => m.fetchAhead(id, o) })), LOOKS = { kaze: ours('kaze'), suzume: ours('suzume'), tsubame: ours('tsubame'), charger: own('charger'), gt: own(document.documentElement.dataset.game === 'roam' ? 'gtwide' : 'gt'), c5: own('c5'), mustang: own('mustang'), jeep: own('jeep'), a80: own('a80'), m4: own('m4'), svj: own('svj') };
const tape = createRecorder(); let sea = createSea($('sea')), room = null, game = null, pals = null, lobby = null, heard = null; // lobby: the list of open rooms.
// pals: the room shared with a friend (next/net), once opened. heard: the last we know of their car
const REACH_OUT = .3; // room: the garage behind the menus. game: everything that exists only while a place is loaded
input.steering = S.steering; input.dead = S.deadzone / 100; $('perf').hidden = !S.fps;

const phone = isPhone(), tilt = phone ? createTilt() : null, mobile = phone ? createMobile(input, () => save.set('mobile', 'touch'), tilt, () => S.tilt) : null;
S.traffic ??= phone ? 'low' : 'medium';
// Menus need the phone layout even with driving controls off or a gamepad connected.
if (phone) $('menu').setAttribute('data-phone', '');
// In the career a starting line shows that career's own state: something still to win there, all won, or not open yet.
let atCareer = false;
const streetStatus = id => atCareer ? street.routeStatus(id) : pals?.open ? pals.streetStatus(id) : save.streetStatus(id);
const app = { phone, tilt, menu, save, S, events, input, sound, career, street, pause, which: document.documentElement.dataset.game === 'roam' ? 'roam' : 'rally', places: () => PLACE_LIST, get game() { return game; }, get pals() { return pals; }, get lobby() { return lobby; }, fetchHouston() { Promise.all([import('three'), PLACES.houston(), import('../places/houston-look.js'), import('../race/line.js'), ...parts()]).catch(() => {}); }, scan() { together().then(() => { if (!game && !busy) lobby.look(true); }).catch(() => {}); }, listed, together, beside, here, start, leave, resume, toStreet, driveTo, enter: enterEvent, openMap, saveDrive() { const g = game, gp = [...(navigator.getGamepads?.() || [])].find(Boolean); tape.save({ when: new Date().toISOString(), place: g.placeId, route: g.route?.id || null, car: g.carId, feel: g.feel, controller: gp ? gp.id : null, screen: [innerWidth, innerHeight, devicePixelRatio], graphics: g.quality.now?.level, settings: { ...S } }); sound.click('go'); }, setView, showcase,
  volumes() { sound.setVolumes({ master: S.volume / 100, engine: S.engine / 100, effects: S.effects / 100, ambience: S.ambience / 100 }); },
  continueNearby() {
    const g = game;
    begin({ ...g.session, at: onRoad(g.base, g.car) });
    resume();
  },
  enterVR, get vr() { return vr; },
  setFps(on) { save.set('fps', on); $('perf').hidden = !on; }, setTraffic() { if (game) traffic(game); }, again() { if (game.duel) { pals.invite(game.route.id); return; } begin(game.session); resume(); } };
sound.light = phone; app.volumes(); const screens = createScreens(app);
// Gus's code: all the money, cars and parts in both careers, and from then on nothing is kept until the page is loaded again.
const secret = listen(createSecret(() => {
  if (disk.shut) return;
  giveUp(); disk.shutDown(); career.unlockAll(); street.unlockAll(); sound.click('go');
  $('menu').insertAdjacentHTML('afterend', '<p id="unlocked" role="status">Everything unlocked. Nothing saves until you reload the page</p>');
  if (game) { game.world.refreshMarkers?.(); screens.refresh(); } else screens.title();
}), () => menu.open && !menu.loads);

// The picked car, in the garage behind the menu: Bay 01 for Rally, Gus the Barber for Free Roam. null = back to the sea. If the garage can't be made, the sea just stays.
// The career has two more rooms, the dealership and the parts shop, and can open them over a paused drive (shopping).
let roomKind = null, shopping = false;
async function showcase(id, { room: kind = 'garage', style, middle, inside, focus } = {}) { shopping = !!(game && id && atCareer); if (vr || (game && !shopping)) id = null; if (!id) { room?.then(r => r?.hide()); return; } if (room && roomKind !== kind) empty(); roomKind = kind; room ??= (app.which === 'rally' ? import('../ui/rally-garage.js') : import('../ui/showroom.js')).then(m => m.createShowroom($('room'), LOOKS, kind)).catch(e => { console.warn('no garage', e); return null; }); (await room)?.show(id, style, middle, inside, focus).catch(e => console.warn('no car in the garage', e)); }
function empty() { const r = room; room = null; r?.then(x => x?.stop()); }

function setView(v) {
  save.set('view', v); if (!game) return;
  game.rig.view = (vr || v === 'cockpit') && game.cabin ? 'cockpit' : 'chase'; game.rig.snap(); game.car3d.setInside(game.rig.view === 'cockpit');
}
function pause() { game.paused = !game.duel || !!game.done; screens.pause(); } // a race against a friend doesn't wait
// The big map, only in free roam: plot a course, then drive it.
function openMap() { const g = game; if (!g?.chart || g.route) return; menu.close(); g.paused = true; const q = g.car.quat; g.chart.show(g.car.pos.x, g.car.pos.z, Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))); }
function closeMap() { game.chart.hide(); resume(); }
function guide(g, dt) { // the plotted course, while driving
  const got = g.course.update(dt, g.pose.pos.x, g.pose.pos.z); if (got) { g.hud.call(got === 'done' ? 'You made it' : 'Stop reached', 'up', 2200); sound.click('go'); }
  g.line.follow(g.course, g.base, g.spec, g.feel); const t = g.course.turn(); g.hud.turn(!g.course.stops.length ? '' : t && t.dist < 260 ? `${t.side === 'left' ? 'Left' : 'Right'}${t.name && t.name !== 'Link' ? ' on ' + t.name : ''}, ${g.far(t.dist, S.units)}` : `${g.far(g.course.next(), S.units)} to stop`);
}
// Shops and the events list can be left in several ways (Back, Start, the map): if the career car changed in there, drive the new one.
function resume() {
  if (game.session?.career && !game.route && (game.carId !== street.car || game.fitted !== fittedNow())) { toStreet({ at: here() }); return; }
  shopping = false; if (phone || navigator.deviceMemory <= 4) empty(); else room?.then(r => r?.hide()); /* a phone or a small laptop has no memory to spare for a room nobody is in */ menu.close(); game.paused = false; game.quality.settle(); game.perf.clear();
}

// ---- the Houston career: driving round in your own car, and its events
function careerDrive(o) { return { place: 'houston', route: null, race: null, career: true, car: street.car, ...o }; }
function toStreet(o) { menu.close(); return start(careerDrive(o)); }
const fittedNow = () => JSON.stringify([street.spec(), street.look()]);
function here() { return onRoad(game.base, game.car); }
function enterEvent(e) {
  if (e.kind === 'pursuit') return toStreet({ job: e.id, at: game && game.base.roam && !game.route ? here() : null });
  menu.close();
  return start({ ...careerDrive(), job: e.id, route: e.route, ...(e.kind === 'drift' ? { drift: true } : { race: { cars: e.rivals.map(r => withParts(r.car, r.parts)), level: e.skill, laps: e.laps > 1 ? e.laps : null } }) });
}
// Plot the way to an event's starting line, and drive there yourself.
function driveTo(route) { return toStreet({ goal: route, at: game && game.base.roam && !game.route ? here() : null }); }
function jobDone(result) { // an event is over: pay for it and show it
  const g = game, event = street.events().find(e => e.id === g.session.job), pay = street.finish(event.id, result.score); g.outcome = { event, pay, ...result }; return g.outcome;
}

// ---- a friend. Loaded the first time somebody opens that screen, or a link with ?join=
async function together() {
  if (pals) return pals; const [t, { connect, enterLobby }, , { createLobby }] = await Promise.all([import('../net/together.js'), import('../net/link.js'), import('../net/wire.js'), import('../net/lobby.js')]);
  lobby ??= createLobby({ enter: enterLobby, on: () => screens.friendly('rooms') });
  return pals ??= t.createTogether({ connect, on: news, me: () => ({ name: S.name || 'Player', car: game?.carId || S.car }), cars: Object.keys(LOOKS), routes: RACES.map(r => r[0]) });
}
// What the list says about our room: it is there as long as one of the two is in it.
events.on('unlock', () => { if (game && !game.route) game.world.refreshMarkers?.(); }); // a new level can open a race while you drive
function listed() { lobby?.host(pals?.open && S.listed ? { code: pals.code, name: S.name || 'Player', players: pals.here ? 2 : 1, racing: !!game?.route } : null); }
function news(what, data) {
  if (what !== 'state' && what !== 'bump') listed();
  if (what === 'change' && !game?.route) { game?.world.refreshMarkers?.(); if (game?.car && !busy) { if (pals.open && game.spec.houston && !game.session.career) start({ ...game.session, at: here() }); else { patrols(game); traffic(game); } } }
  const g = game, name = data?.name || pals.friend?.name || 'Your friend', call = (text, kind = '') => g && !menu.open && g.hud.call(text, kind, 2600);
  if (what === 'state') { heard = data; g?.friend?.puppet.take(data.s, data.at, pals.now); if (g?.duel && data.s.racing) g.race.rivals[0].progress = data.s.progress; return; }
  if (what === 'bump') { if (g?.friend && !g.route && !g.paused && pals.now - g.bumped > 250) { g.bumped = pals.now; g.car.vel.x += data.x; g.car.vel.z += data.z; g.car.angVel.y += data.a; events.emit('hit', { strength: Math.hypot(data.x, data.z) * 2 }); } return; }
  if (what === 'here' || what === 'friend' || what === 'left') { if (what === 'left') heard = null; meet().catch(e => console.warn('no car for the friend', e)); if (what !== 'friend') { call(what === 'here' ? `${name} is here` : `${name} left`, what === 'here' ? 'up' : ''); sound.click(what === 'here' ? 'go' : 'back'); } }
  if (what === 'asking') sound.click('count'); if (what === 'asked') call(`Asked ${name}`); if (what === 'declined') call(`${name}: not now`); if (what === 'quit') call(`${name} left the race`);
  if (what === 'race') { start({ place: 'houston', route: data.route, car: g?.carId || S.car, race: { friend: true, laps: null } }); return; }
  if (what === 'change' && pals.note && g && !menu.open) g.hud.call('No connection yet. Pause for more', '', 4000);
  screens.friendly(what);
}
// The friend's car in this world: built when they arrive or change cars, gone when they leave.
async function meet() {
  const g = game, id = pals?.friend?.car; if (!g?.base.roam || g.friend?.id === id && !g.meeting) return; const mine = g.meeting = {}; g.friend = drop(g.friend?.view); if (!id) { g.meeting = null; g.hud.tag(''); return; }
  const [view, { createPuppet }] = [await look(g, id, { lite: true }), await import('../net/wire.js')]; view.holder.visible = false; await g.renderer.compileAsync(view.holder, g.camera, g.scene); if (game !== g || g.meeting !== mine) return void drop(view);
  const puppet = createPuppet(g.drive.createCar(g.specs[id], g.base.start)); if (heard) puppet.take(heard.s, heard.at, pals.now); g.friend = { id, view, puppet, car: puppet.car }; g.apart = false; g.meeting = null; if (g.duel) g.race.rivals[0].car = puppet.car;
}
// A spot on the road just behind the friend, or null.
function beside() { const s = heard?.s, b = game?.base; if (!s || !b?.recovery || !pals?.here || pals.now - heard.at > 20000) return null; const h = Math.atan2(2 * (s.quat.x * s.quat.z + s.quat.w * s.quat.y), 1 - 2 * (s.quat.x ** 2 + s.quat.y ** 2)); return onRoad(b, { pos: { x: s.pos.x - Math.sin(h) * 9, y: s.pos.y, z: s.pos.z - Math.cos(h) * 9 }, quat: s.quat, vel: { x: 0, y: 0, z: 0 } }); }
const onRoad = (base, car) => { const c = base.recovery(car); return { pos: { x: c.x, y: (c.y || 0) + .63, z: c.z }, heading: Math.atan2(c.dirX, c.dirZ) }; };
// Two bodies, two computers: each one works out its own knock from where it sees the other, and sends the other half along in case the friend's game saw nothing.
function knock(g) {
  const f = g.friend, s = f?.puppet.state; if (!s || g.route || s.racing || f.puppet.silent(pals.now) > 400) return 0; const away = Math.hypot(f.car.pos.x - g.car.pos.x, f.car.pos.z - g.car.pos.z); if (!g.apart) { g.apart = away > 5.5; return 0; } if (away > 6) return 0;
  const body = { spec: f.car.spec, pos: { x: f.car.pos.x + f.car.vel.x * DT, y: f.car.pos.y, z: f.car.pos.z + f.car.vel.z * DT }, quat: f.car.quat, vel: { ...f.car.vel }, angVel: { ...f.car.angVel } }, hit = g.hitCars(g.car, body); if (hit > .3 && pals.now - g.bumped > 250) { g.bumped = pals.now; pals.bump({ x: body.vel.x - f.car.vel.x, z: body.vel.z - f.car.vel.z, a: body.angVel.y - f.car.angVel.y }); } return hit;
}

// ---- loading. The same place with another route or car reuses the world. One at a time: a second wish waits for the first.
const timeOf = place => place === 'houston' ? S.time : 'night'; // the time of day is chosen in Free Roam's menus and belongs to this computer: a friend can have another one
let busy = null, wish = null;
function start(session) { if (busy) { wish = session; return busy; } return busy = load(session).finally(() => { busy = null; if (wish) { const s = wish; wish = null; return start(s); } }); }
async function load(session) {
  giveUp(); shopping = false; atCareer = !!session.career; lobby?.look(false); if (!session.race?.friend) { pals?.quit(); pals?.cancel(); }
  const say = menu.loading(PLACE_LIST.find(p => p[0] === session.place)[1]); room?.then(r => r?.rest());
  fetchCars(session);
  try {
    if (game && (game.placeId !== session.place || game.time !== timeOf(session.place))) close();
    if (!game) await open(session, say);
    game.paused = true; await prepare(session, say); begin(session); await game.world.ready?.(game.car.pos);
    await say('Warming up', .98); const { renderer, scene, camera, world, car3d } = game;
    if (!game.cabin) await car3d.cabin().then(c => { world.dressCar(c); game.cabin = true; car3d.setInside(true); if (!vr) return renderer.compileAsync(scene, camera); }).catch(e => console.warn('cabin unavailable', e)); // its lamps change every shader, so those are made ready too
    if (!vr) { car3d.setInside(false); await renderer.compileAsync(scene, camera); preload(game); } setView(S.view); checkVR(); if (game.duel) pals.ready(); pals?.hello(); listed();
    if (app.which === 'roam' && session.race && !session.race.friend && !session.event && !session.career) save.markStreet(session.route);
    sea?.stop(); sea = null; empty(); $('view').replaceChildren(game.renderer.domElement); game.hud.show(true); resume(); last = null;
  } catch (e) { console.error(e); if (game) close(); sea ??= createSea($('sea')); screens.failed(session); }
}
// Everything this session needs from the server, asked for at once and at the start: the code, the place, the car with its cockpit, the rivals. The place takes a while to build, and meanwhile it all arrives.
function fetchCars(session) {
  ahead('drive', session.place, ...(session.place === 'houston' ? ['city'] : []), ...(session.race ? ['race'] : [])); const mine = !session.career && S.build === 'mine' && street.owns(session.car), get = (id, o) => LOOKS[id]?.().then(m => m.ahead(o)).catch(() => {});
  if (game?.carId !== session.car) get(session.car, variant(session.car, session.career || mine ? street.look(session.car) : null)); if (session.race?.cars) for (const c of session.race.cars) get(c.id || c, { lite: true }); else if (app.which === 'roam' && !session.route && !game?.fleet) get('svj', { lite: true });
}
// Draw everything once in a corner of the hidden canvas, so the graphics card has all of it before the first corner and not at it.
function preload({ scene, renderer, camera, world, fit }) {
  const was = []; scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); renderer.setViewport(0, 0, 32, 32);
  renderer.render(scene, camera); for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; } world.sentAll?.(); fit();
}
const plotting = () => Promise.all([import('./course.js'), import('../ui/bigmap.js')]);
const parts = () => [import('../drive/index.js'), import('../drive/cars.js'), import('./camera.js'), import('./quality.js'), import('./perf.js'), import('../cars/kit.js'), import('../ui/hud.js'), import('../light/effects.js'), import('../race/timing.js'), import('../race/ghost.js'), import('../ui/map.js'), import('../cars/dirt.js'), plotting(), import('../drive/contact.js'), import('../light/line.js'), import('../cars/crowd.js')];
async function open({ place: id }, say) { const time = timeOf(id);
  await say('Fetching the place', .03);
  const [T, base, drive, specs, cam, qual, perf, kit, hud, fx, timing, ghost, map, dirt, plot, contact, liner, crowd] = await Promise.all([import('three'), PLACES[id]().then(m => id === 'houston' ? m.createPlace({ streetStatus, online: () => !!pals?.open, career: () => atCareer }) : m.createPlace()), ...parts()]);
  // Smoothing the edges costs a weak graphics card up to four times the memory for each picture, and it can only be chosen here: Performance goes without, except on a headset, where jagged edges crawl right in front of your eyes.
  const renderer = new T.WebGLRenderer({ antialias: /OculusBrowser/.test(navigator.userAgent) || !(S.quality === 'low' || S.quality === 'auto' && S.rung <= 2), powerPreference: 'high-performance' }), scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .1, 3000), frame3 = () => ({ pos: new T.Vector3(), quat: new T.Quaternion() });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  if (time === 'sunset') Object.assign(base, { wet: false, daylight: '#a88468' }); // a dry road: no spray, and the tyres sound like it. The grip is the same
  const world = await base.build({ scene, renderer, say, time }), effects = fx.createEffects(scene, { wet: base.wet, light: base.daylight }), hud3 = hud.createHud($('hud'), events);
  const fit = () => { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  const quality = qual.createQuality(q => { renderer.setPixelRatio(q.res); world.setQuality(q); effects.setQuality(q.level); fit(); }, devicePixelRatio, { get: () => S.rung, set: r => save.set('rung', r) });
  addEventListener('resize', fit); quality.choose(S.quality);
  const line = liner.createLine(scene); line.mode(S.line); const course = base.roam ? plot[0].createCourse(base.streets) : null, chart = course && plot[1].createBigMap($('chart'), base, course, { units: () => S.units, sound: k => sound.click(k), close: closeMap, patrols: () => game?.police?.units });
  game = { T, dirt, crowd, glows: crowd.createGlows(scene), line, plan: liner.plan, course, chart, far: plot[1].far, renderer, scene, camera, base, place: base, placeId: id, time, world, drive, specs: specs.CARS, kit, quality, effects, fit, contactPoints: fx.contactPoints, timing, ghosts: ghost.createGhosts(), ghost, rig: cam.createCamera(camera), perf: perf.createPerf($('perf'), renderer, () => world.light + (pals?.here && game.friend ? `\nfriend: ${Math.round((pals.trip ?? 0) / 2)} ms away, ${Math.round(game.friend.puppet.lost * 100)}% lost, ${pals.lanes} lanes` : '')), hud: hud3, map: map.createMap($('map')),
    rivals: [], friend: null, duel: null, bumped: -1e9, apart: false, hitCars: contact.hitCars, frame3, contacts: [0, 1, 2, 3].map(() => new T.Vector3()), pose: frame3(), a: frame3(), b: frame3(), acc: 0, paused: true, cabin: false };
}
async function look(g, id, o, raw) { const v = g.kit.mount(raw || await (await LOOKS[id]()).build(o), g.specs[id]); v.dirt = g.dirt.createDirt(v.holder, g.specs[id]); v.ground = -v.group.position.y; g.scene.add(v.holder); g.world.dressCar(v.group); return v; }
// gauges, shadow and plate are drawn for each car and go with it. Pictures from the model files stay in memory, but the graphics card lets go of them: 30 MB a car, and it asks again if another one needs them
function drop(v) { if (!v) return null; v.holder.removeFromParent(); if (v.farShape) { v.farShape.shape.dispose(); for (const [near, less] of v.farShape.mid || []) { near.dispose(); less?.dispose(); } } v.holder.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { if (m?.map?.isCanvasTexture) m.map.dispose(); if (m?.emissiveMap?.isCanvasTexture) m.emissiveMap.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (globalThis.ImageBitmap && m?.[k]?.image instanceof ImageBitmap) m[k].dispose(); m?.dispose?.(); } }); return null; }
// The cars and rules of one session.
async function prepare(session, say) {
  const g = game, { T } = g;
  await say('Rolling the car out', .92);
  // Houston on your own drives on its own numbers (drive/houston.js), stock or as your career car is built. Rooms, races with a friend, Rally and the menu's old feels stay as they were.
  const choice = alone(session) && (session.feel || (session.drift ? S.trialFeel : S.soloFeel)), houston = choice === 'houston', mine = houston && S.build === 'mine' && street.owns(session.car);
  g.look = session.career || mine ? street.look(session.car) : null; const model = variant(session.car, g.look), key = [session.car, model.body, model.dash].join();
  if (g.carKey !== key) { drop(g.car3d); g.cabin = false; g.car3d = await look(g, session.car, model); g.carId = session.car; g.carKey = key; }
  g.spec = session.career ? street.spec(session.car) : session.event ? career.spec(session.car) : mine ? street.spec(session.car) : houston ? houstonCar(session.car) : g.specs[session.car]; sound.ready(g.spec.voice || session.car); g.fitted = session.career ? fittedNow() : null;
  if (g.dressUp || g.look) { g.dressUp ??= (await import('../cars/custom.js')).dressUp; g.dressUp(g.car3d, g.look || DEFAULT_LOOK); } g.effects.smoke(g.look && lookOption('smoke', g.look.smoke)?.color); g.world.headlights?.(g.look && lookOption('headlights', g.look.headlights)?.color); g.place = session.route && g.base.route ? g.base.route(session.route) : g.base; g.route = g.base.roam && !session.route ? null : g.place.routes[0];
  g.feel = session.career ? street.feel(session.car) : choice || session.feel || S.feel; // in the career the parts decide
  g.key = g.route && `${session.career ? 'career/' : ''}${g.placeId}/${g.route.id}/${session.car}/${g.feel}${mine ? '/mine' : ''}`;
  g.rivals.forEach(r => drop(r.view)); g.rivals = []; g.createRace = g.race = g.duel = null; // frames are still drawn while loading: the old race must not meet the new rivals
  if (pals?.here) await meet(); if (session.race?.friend) { const { createDuel } = await import('../net/together.js'); g.createRace = (place, me) => createDuel(place, g.route, pals, me, g.friend?.car || g.drive.createCar(g.specs[pals.friend?.car || 'kaze'], place.start)); }
  else if (session.race) { await say('Calling the rivals', .95); g.createRace = (await import('../race/ai.js')).createRace; for (const car of session.race.cars) g.rivals.push({ id: car.id || car, view: g.crowd.lod(await look(g, car.id || car, { lite: true })), a: g.frame3(), b: g.frame3() }); }
  drop(g.ghostCar); g.ghostCar = null; g.best = g.route && !session.race && !session.drift ? g.ghosts.get(g.key) : null;
  if (g.best && S.ghost) { const v = g.ghostCar = await look(g, session.car, { lite: true }); v.holder.traverse(o => { if (o.isSprite) o.visible = false; if (!o.isMesh) return; o.castShadow = false; o.material = new T.MeshBasicMaterial({ color: 0x9fc4e0, transparent: true, opacity: .16, depthWrite: false }); o.renderOrder = 4; }); }
  if (app.which === 'roam' && g.base.roam && !g.route && !g.fleet) {
    const [{ createPolice }, { outfit }] = await Promise.all([import('../race/police.js'), import('../cars/patrol.js')]);
    g.createPolice = createPolice;
    // One Kaze and one SVJ are made; the others are twins of them and share their shapes.
    const raw = Object.fromEntries(await Promise.all(['kaze', 'svj'].map(async id => [id, await (await LOOKS[id]()).build({ lite: true, police: true })]))), far = {};
    const fleet = [];
    for (let i = 0; i < 8; i++) {
      const id = i < 6 ? 'kaze' : 'svj', view = g.crowd.lod(await look(g, id, null, g.crowd.twin(raw[id])), far[id]); far[id] = view.farShape;
      outfit(view, i >= 6);
      view.holder.visible = false;
      fleet.push(view);
    }
    g.fleet = fleet;
  }
  if (app.which === 'roam' && g.base.roam && !g.route && CAPS[S.traffic]) await civilians(g);
  g.line.clear(); if (g.route) { await say('Finding the racing line', .97); const L = (await import('../race/line.js')).racingLine(g.place, !!g.route.laps); g.line.set(L, g.plan(L, g.spec, g.feel)); }
  g.world.setRoute?.(session.route || null); g.map.set(g.place, g.route); setView(S.view);
}
function close() {
  vr?.stop(); const g = game; game = null; removeEventListener('resize', g.fit); g.hud.off.forEach(f => f()); g.effects.dispose(); g.world.dispose(); g.renderer.dispose(); g.renderer.forceContextLoss();
  g.chart?.hide(); $('chart').replaceChildren(); /* its buttons would keep the whole city in memory */ $('view').replaceChildren(); $('hud').hidden = true; $('perf').textContent = ''; g.map.clear(); sound.update(0, null, { paused: true });
}
// Quitting, leaving a job or closing the page in a chase is no way out: it counts as busted.
function giveUp() { if (game?.bounty && game.police?.heat.level) game.bounty.busted(); }
function leave() { giveUp(); pals?.leave(); if (game) close(); sea ??= createSea($('sea')); screens.title(); }

// A room can open or close in the pause menu without reloading Houston.
function patrols(g) {
  if (!g.fleet) return;
  if (g.route || pals?.open) {
    g.police = null;
    for (const v of g.fleet) v.holder.visible = false;
  } else g.police ??= g.createPolice(g.base, g.car);
}
// Civilian cars: only while you drive round Houston on your own. Not in races, drift trials, pursuit jobs or a room, even an empty one.
// fresh: a new drive, so the streets are filled before anybody looks.
async function traffic(g, fresh = false) {
  const cap = app.which === 'roam' && g.base.roam && !g.route && !g.job && !pals?.open ? CAPS[S.traffic] || 0 : 0;
  if (fresh || !cap) g.traffic = null;
  if (g.police) g.police.others = () => g.traffic?.cars || [];
  if (!cap) { g.civilians?.hide(); return; }
  if (g.traffic) { g.traffic.cap = cap; return; }
  if (!g.civilians) { await civilians(g); if (game === g && !g.traffic) return traffic(g, fresh); return; } // switched on in the middle of a drive
  g.traffic = createTraffic(g.base, g.car, { cap, seed: 1 + Math.floor(Math.random() * 1e6), police: () => g.police?.units || [] });
  if (fresh) g.traffic.fill();
}
async function civilians(g) {
  const [{ createTrafficView }, view] = await Promise.all([import('../cars/traffic.js'), LOOKS.kaze().then(m => m.build({ lite: true }))]);
  if (g.civilians) return; g.world.dressCar(view.group); g.civilians = createTrafficView(view, g.scene, CAPS.high);
}

// ---- a run
const alone = session => app.which === 'roam' && session.place === 'houston' && !session.career && !session.event && !session.race?.friend && !pals?.open;
function begin(session) {
  tape.mark('start'); const g = game, { place, route } = g, at = session.at || !route && !heard?.s.racing && beside() || place.start; g.session = session; g.count = route ? 3.4 : 0; g.shown = null; g.acc = 0; g.air = 0; g.done = 0; g.spot = null; g.outcome = null; g.apart = false; g.duel = session.race?.friend ? pals.duel : null;
  g.job = session.career && !route && session.job ? { event: street.events().find(e => e.id === session.job), stars: 0 } : null; street.bounty.clear(); g.bounty = session.career && !route ? street.bounty : null;
  g.drift = !session.drift ? null : session.career ? createDrift(street.events().find(e => e.id === session.job).best || 0, () => {}) : createDrift(save.driftBest(session.route), score => save.setDriftBest(session.route, score));
  g.race = null; g.run = route && g.timing.createTiming(place, { route: session.race ? { ...route, laps: route.laps ? session.race.laps || route.laps : false } : route, car: session.car, feel: g.feel, events, best: save.best(g.key) });
  if (g.duel) { const me = { car: g.drive.createCar(g.spec, place.start), run: g.run }; g.race = g.createRace(place, me); const slot = g.race.grid(g.duel.first ? 1 : 0); g.car = me.car = g.drive.createCar(g.spec, slot); g.car.s = slot.s; }
  else if (session.race) { const player = { car: null, run: g.run }; const make = car => { player.car = car; return g.createRace(place, { route, cars: g.spec.houston ? session.race.cars.map(c => typeof c === 'string' ? houstonCar(c) : c) : session.race.cars, level: session.race.level, feel: session.career ? rivalFeel(g.feel) : g.spec.houston ? 'houston' : 'street', seed: 1 + Math.floor(Math.random() * 900), player, laps: g.run.laps === Infinity ? true : route.laps ? g.run.laps : false }); };
    const probe = g.drive.createCar(g.spec, place.start); g.race = make(probe); const slot = g.race.grid(session.race.cars.length); g.car = g.drive.createCar(g.spec, slot); player.car = g.car; g.car.s = slot.s; }
  else g.car = g.drive.createCar(g.spec, at);
  for (let i = 0; i < 90; i++) { g.drive.step(g.car, { handbrake: true }, place, DT); g.race?.step(DT, false); } // let everyone sit down on their springs
  g.traps = session.career && !route ? createTraps() : null; const goal = session.goal && g.base.spots?.find(s => s.id === session.goal); if (goal && g.course) { g.course.clear(); g.course.from(g.car.pos.x, g.car.pos.z); g.course.add(goal.x, goal.z); } session.goal = null;
  g.nitrous = createNitrous(g.car); g.police = null; patrols(g); traffic(g, true);
  g.tape = route && !session.race && !session.drift ? g.ghost.createRecorder(session.car) : null; keep(g.b); keep(g.a); g.car3d.dirt.clean(); g.rivals.forEach(r => r.view.dirt.clean()); g.rig.snap(); g.hud.call(''); g.hud.mode(g); g.effects.clear(); if (g.job) g.hud.call(`Reach ${g.job.event.target} ${g.job.event.target > 1 ? 'stars' : 'star'}, then get away`, '', 5000); if (g.duel) g.hud.call(`Waiting for ${g.race.rivals[0].name}`);
}
function keep(k) { const g = game; k.pos.copy(g.car.pos); k.quat.copy(g.car.quat); if (g.race) for (const [i, r] of g.rivals.entries()) { const c = g.race.rivals[i].car, f = k === g.a ? r.a : r.b; f.pos.copy(c.pos); f.quat.copy(c.quat); } }
function step() {
  const g = game, { place, run } = g, car = g.car; g.base.update?.(DT); const inp = { ...(menu.open ? { steer: 0, throttle: 0, brake: 0, handbrake: false } : input.drive(DT, phone && S.mobile === 'controller', !!g.spec.houston)), brakeSensitivity: S.brakes, feel: g.feel, assists: { tcs: S.traction, stability: S.stability, abs: S.abs, ...vr?.help } }; keep(g.a); g.input = inp;
  if (g.count > 0) {
    if (g.duel) g.count = g.duel.at === null ? 3.4 : Math.max(0, (g.duel.at - pals.now) / 1000); else g.count -= DT; const n = Math.ceil(g.count); if (n !== g.shown && n <= 3) { g.shown = n; n > 0 ? g.hud.call(String(n), 'count') : g.hud.call('Go', 'count', 800); sound.click(n > 0 ? 'count' : 'go'); }
    g.drive.step(car, { ...inp, throttle: 0, brake: 0, handbrake: true }, place, DT); g.race?.step(DT, false); keep(g.b); return;
  }
  if (g.done) Object.assign(inp, { throttle: 0, brake: .5, steer: inp.steer }); // past the flag: roll to a stop
  const gear = car.gear; let chase = 0; g.nitrous?.update(DT, !menu.open && input.boost(), inp.throttle); g.drive.step(car, inp, place, DT); tape.step(car, inp, input.raw()); const hit = Math.max(place.contain(car) || 0, g.race?.step(DT, true) || 0, knock(g), chase = g.police?.step(DT) || 0, g.traffic?.step(DT, !!g.police?.heat.level) || 0); if (hit > .05) tape.mark('hit ' + hit.toFixed(2)); if (hit > 1) { events.emit('hit', { strength: hit }); run?.hit(hit); }
  if (!Number.isFinite(car.pos.x + car.pos.y + car.vel.x + car.angVel.y)) { recover(); return; } // never lose the car
  const shot = g.traps?.update(car); if (shot) trapped(g, shot);
  if (g.bounty && g.police) {
    const { heat, nearest } = g.police;
    g.bounty.update(DT, { level: heat.level, hit: chase > 0, speed: Math.hypot(car.vel.x, car.vel.z), near: nearest });
    if (g.job) g.job.stars = Math.max(g.job.stars, heat.level);
  }
  if (g.police?.message) {
    if (g.police.heat.busted) {
      keep(g.b); g.paused = true; screens.busted(g.bounty?.busted()); return;
    }
    if (g.bounty && g.police.message === 'Escaped') { escaped(g); if (g.paused) return; }
    else g.hud.call(g.police.message, g.police.heat.level ? 'down' : 'up', 1600);
  }
  if (car.gear !== gear) events.emit('shift', { from: gear, to: car.gear });
  if (car.airborne) g.air += DT; else { if (g.air > .15) events.emit('land', { air: g.air }); g.air = 0; }
  if (run && !run.finished) {
    const lap = run.lap;
    g.tape?.push(run.t, car);
    run.update(DT, car);
    if (g.drift) {
      g.drift.update(DT, car, hit, run);
      if (run.finished) g.drift.bank();
    } else if (run.lap !== lap || run.finished) record();
    if (run.finished) finish();
  }
  keep(g.b); if (g.done && (g.done += DT) > 2.4) { g.done = 0; g.paused = true; screens.results(g.outcome); }
}
// A speed trap: your speed, its stars, and money for each new one.
function trapped(g, { trap, mph }) {
  const r = street.passTrap(trap.id, mph), speed = S.units === 'mph' ? `${Math.round(mph)} mph` : `${Math.round(mph * 1.609)} km/h`; if (!r.ok) return; g.world.trapFlash?.(trap.id); sound.click(r.amount ? 'go' : 'move');
  const next = trap.mph.find(need => mph < need), aim = next && !r.amount ? `\nNext star at ${S.units === 'mph' ? next + ' mph' : Math.round(next * 1.609) + ' km/h'}` : '';
  if (g.police?.heat.level && !r.amount) return; // a chase has more urgent things to say
  g.hud.call(`${speed}  ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}${r.amount ? `  +$${r.amount.toLocaleString('en-US')}` : aim}${r.levelUp ? `\nLevel ${r.levelUp.level}` : ''}`, r.amount ? 'up' : '', 2800);
}
// Away from the police in the career: the bounty is yours, and a pursuit job may be finished.
function escaped(g) {
  const got = g.bounty.escaped(), up = got.levelUp ? `\nLevel ${got.levelUp.level}` : ''; g.hud.call(`Got away   +$${got.amount.toLocaleString('en-US')}${up}`, 'up', 4000);
  if (!g.job) return; const { event, stars } = g.job;
  if (stars < event.target) { g.job.stars = 0; g.hud.call(`Got away   +$${got.amount.toLocaleString('en-US')}\nThe job needs ${event.target} stars`, 'up', 4500); return; }
  keep(g.b); g.paused = true; const o = jobDone({ escaped: stars, score: { escaped: stars } }); screens.results(o);
}
// A lap or stage is over: keep it if it is the best, with its ghost.
function record() {
  const g = game, t = g.run.last, old = save.best(g.key); if (!old || t < old.t) { save.setBest(g.key, g.run.best); if (g.tape) { const ghost = g.tape.finish(t); g.ghosts.set(g.key, ghost); if (g.ghostCar || !g.best) g.best = ghost; } } if (g.tape) g.tape = g.ghost.createRecorder(g.carId);
}
function finish() {
  const g = game, { run, session } = g; if (g.duel) pals.finish(); const table = g.race?.standings(), place = table && table.findIndex(r => r.me) + 1; g.done = DT; g.hud.call(place ? ['1st', '2nd', '3rd'][place - 1] || place + 'th' : 'Finish', 'count', 2300);
  if (session.job) { jobDone({ table, place, drift: g.drift, score: { place, score: g.drift?.total, clean: run.clean } }); return; }
  if (app.which === 'roam' && place === 1 && session.race && !session.race.friend && !session.event) save.markStreet(session.route, true);
  g.outcome = { t: run.total, best: run.best?.t, medal: run.medal, table, place, clean: run.clean, session, pay: session.event ? career.finish(session.event, { place, medal: run.medal, clean: run.clean }) : null };
}
events.on('finish', e => { if (game) game.outcomeOld = e.old; });
// Reset puts the car back on the street, so it can't be the way out of a bust.
const cornered = g => !!g.police?.heat.level && g.police.nearest < 12;
function recover() { const g = game; g.drift?.cancel(); tape.mark('reset'); g.drive.resetCar(g.car, g.place); keep(g.b); keep(g.a); g.rig.snap(); }

// The glow round the lamps of every car that is there, in one go.
function shine(g) {
  g.glows.begin(); g.glows.add(g.car3d); const sees = g.world.sees, eye = g.eye ??= new g.T.Vector3(), add = v => { if (!v?.holder.visible) return; const p = v.holder.position; if (sees && !sees(p.x, p.y, p.z)) v.holder.visible = false; else { v.detail?.(eye.setFromMatrixPosition(g.camera.matrixWorld)); g.glows.add(v); } };
  if (g.race) for (const r of g.rivals) add(r.view); if (g.police) g.fleet.forEach(add); add(g.friend?.view); g.glows.end();
}
// Nitrous: blue flames at the back, and the view opens up a little.
function flames(g, dt) {
  if (!g.nitrous) { if (g.flames) g.flames.visible = false; g.rig.rush = 0; return; }
  const { T } = g, on = g.nitrous.active; g.rig.rush = on ? 1 : 0;
  if (!g.flames) { g.flames = new T.Group(); for (const x of [-1, 1]) for (const [size, color] of [[.75, 0x3f7dff], [.32, 0xd8ecff]]) { const s = new T.Sprite(new T.SpriteMaterial({ map: g.kit.halo(), color, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.userData = { x, size }; g.flames.add(s); } g.scene.add(g.flames); }
  g.flames.visible = on; if (!on || !dt) return; const back = g.spec.dims[0] / 2 + .1; g.flames.position.copy(g.pose.pos); g.flames.quaternion.copy(g.pose.quat);
  for (const s of g.flames.children) { const [x, y] = g.carId === 'svj' ? [.26, .06] : [.48, -.28]; s.position.set(s.userData.x * x, y, -back - Math.random() * .12); s.scale.setScalar(s.userData.size * (.75 + Math.random() * .5)); }
}

// The friend's car, this frame: where it is, its lamps, its smoke, its engine and the name over it.
function meetOnRoad(g, dt, night, when) { // when: the moment our own car is drawn at, one step back
  const { view, puppet, car } = g.friend, s = puppet.state, h = view.holder; h.visible = !!s && puppet.silent(pals.now) < 8000; if (!h.visible) { g.hud.tag(''); return; } puppet.move(dt, when); view.pose(car.pos, car.quat, car, dt, { brakes: s.brake, night }); view.dirt.update(dt, car, g.base.wet, view.ground);
  const away = Math.hypot(car.pos.x - g.pose.pos.x, car.pos.z - g.pose.pos.z); if (!g.paused && away < 60 && !s.still) { g.contactPoints(car, g.contacts); g.effects.emit(dt, car, g.contacts); }
  const p = (g.friend.at ??= new g.T.Vector3()).set(car.pos.x, car.pos.y + 1.35, car.pos.z).project(g.camera), seen = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1; g.hud.tag(seen ? pals.friend.name + (away > 70 ? '  ' + g.far(away, S.units) : '') + (puppet.silent(pals.now) > 700 || puppet.lost > .35 ? '  weak connection' : '') : '', p.x, p.y); g.friend.away = away;
}

// ---- VR on a headset (core/vr.js). The browser only opens it from a click or tap, so it starts from a button on the screen or in Settings > VR.
let vr = null, vrBusy = false; app.vrOK = false;
const vrGo = Object.assign(document.createElement('button'), { id: 'vr-go', type: 'button', textContent: 'Enter VR', hidden: true, onclick: () => { vrGo.blur(); enterVR(); } }); document.body.append(vrGo);
function checkVR() { navigator.xr?.isSessionSupported('immersive-vr').then(ok => { app.vrOK = ok; }, () => {}); }
async function enterVR() {
  const g = game; if (!g?.cabin || vr || vrBusy || !navigator.xr) return; vrBusy = true; let session = null;
  try {
    session = await navigator.xr.requestSession('immersive-vr'); const { startVR } = await import('./vr.js');
    g.rig.view = 'cockpit'; g.car3d.setInside(true); sound.start();
    vr = await startVR(session, { game: g, S, save, input, menu, tick: run, recover, click: k => sound.click(k), alive: () => game === g, done: paused => { vr = null; last = null; if (game !== g) return; setView(S.view); if (paused) pause(); } });
  } catch (e) { console.warn('no VR', e); session?.end().catch(() => {}); } finally { vrBusy = false; }
}
checkVR();
// Where the head is now, before anything decides what it can see: three.js itself only works it out while drawing.
function wear(g, dt) { vr.frame(dt); if (!g.camera.parent) return; g.camera.parent.parent.updateMatrixWorld(true); g.renderer.xr.updateCamera(g.camera); }

let last = null;
const tools = { draw: true, app, get game() { return game; }, menu, input, save, events, start, screens, career, street, enterEvent, toStreet, get pals() { return pals; }, get lobby() { return lobby; }, together };
function frame(now) {
  requestAnimationFrame(frame);
  const go = app.vrOK && !!game && !menu.open && !busy && !vr && !vrBusy && !game.chart?.open; if (vrGo.hidden === go) vrGo.hidden = !go;
  if (!vr && !vrBusy) run(now); // in VR the headset times the frames (core/vr.js)
}
function run(now) {

  last ??= now; const ms = now - last, dt = Math.min(.1, Math.max(0, ms / 1000)), work = performance.now(); last = now;
  const { taps, moves } = input.poll(dt); pals?.tick(); secret.poll(input.pad());
  mobile?.update(S.mobile, menu.open ? null : game);
  if (vr && busy) { vr.loading(); return; }
  const mapStick = vr?.navigate(dt, taps, moves);
  if (taps.has('fps')) app.setFps(!S.fps);
  if (taps.size || moves.size) sound.start();
  if (game?.chart?.open) { game.chart.update(dt, { taps, moves }, mapStick || input.stick()); if (vr) { wear(game, dt); game.world.hide?.(game.camera); game.renderer.render(game.scene, game.camera); } sound.update(dt, game.car, { paused: true, place: game.place, throttle: 0 }); return; }
  if (!game || menu.open) {
    if (game && !busy && taps.has('pause') && !moves.has('back') && !game.outcome && !game.police?.heat.busted) resume(); else { if (moves.size && menu.open) sound.click(moves.has('ok') ? 'go' : moves.has('back') ? 'back' : 'move'); menu.move(moves); }
    if (!game?.car) return;
  } else {
    if (taps.has('pause') && !game.done) pause();
    if (taps.has('camera')) setView(game.rig.view === 'chase' ? 'cockpit' : 'chase');
    if (taps.has('map') && game.course && !game.route) { openMap(); return; }
    if (taps.has('reset') && game.count <= 0) { if (cornered(game)) { sound.click('deny'); game.hud.call('No reset with a cop on you', 'down', 1600); } else recover(); }
    if (taps.has('action') && game.spot) { game.spot.go(); return; }
  }
  const g = game; if (!g) return;
  // A controller alone may not turn the sound on: browsers wait for a key, a click or a tap.
  if (!menu.open && !g.paused && sound.silent && S.volume) { if ((g.mute = (g.mute || 0) + dt) > 1.5 && !app.told) { app.told = true; g.hud.call(phone ? 'Tap the screen once for sound' : 'Press any key or click once for sound', '', 6000); } } else g.mute = 0;
  if (shopping && !vr) { sound.update(dt, g.car, { paused: true, place: g.place, throttle: 0 }); return; } // the room covers the street: don't draw both
  if (!g.paused) { g.acc += dt; while (g.acc >= DT && !g.paused) { g.acc -= DT; step(); } }
  if (pals?.here && g.base.roam) pals.beat(g.car, { throttle: g.input?.throttle, brake: g.input?.brake, still: g.paused, racing: !!g.route, progress: g.run?.progress || 0 }, now - g.acc * 1000);
  if (!tools.draw) return;
  // Paused behind a menu nothing moves: ten pictures a second are enough, and the laptop cools down.
  if (taps.size || moves.size) g.drawn = 0; // but what you choose shows at once
  if (!vr && g.paused && menu.open && now - (g.drawn || 0) < 95 && now > g.drawn) { sound.update(dt, g.car, { paused: true, place: g.place, throttle: 0 }); return; } g.drawn = now;
  const k = g.paused ? 1 : g.acc / DT, mix = (f, a, b) => { f.pos.lerpVectors(a.pos, b.pos, k); f.quat.slerpQuaternions(a.quat, b.quat, k); }, move = g.paused ? 0 : dt, night = !!g.place.night; mix(g.pose, g.a, g.b);
  g.car3d.pose(g.pose.pos, g.pose.quat, g.car, move, { brakes: g.input?.brake || (g.count > 0 ? 1 : 0), night, units: S.units, time: g.run?.t || 0, dist: g.run?.s || 0, handbrake: g.input?.handbrake, throttle: g.input?.throttle, wheel: vr?.wheel }); g.car3d.dirt.update(move, g.car, g.base.wet, g.car3d.ground);
  if (g.race) for (const [i, r] of g.rivals.entries()) { const v = g.race.rivals[i]; r.pose ??= g.frame3(); mix(r.pose, r.a, r.b); r.view.holder.visible = !(v.finish && !g.route.laps); r.view.pose(r.pose.pos, r.pose.quat, v.car, move, { brakes: v.input?.brake || 0, night }); r.view.dirt.update(move, v.car, g.base.wet, r.view.ground); if (move && r.pose.pos.distanceToSquared(g.pose.pos) < 3600) { g.contactPoints(v.car, g.contacts); g.effects.emit(move, v.car, g.contacts); } }
  if (g.police) g.fleet.forEach((view, i) => {
    const u = g.police.units[i];
    view.holder.visible = !!u && u.dist < 330;
    if (!view.holder.visible) return;
    view.pose(u.car.pos, u.car.quat, u.car, move, { brakes: u.input?.brake, night });
    view.flash(u.pursuing, g.police.time + i * .2);
  });
  
  if (g.friend) meetOnRoad(g, dt, night, now - DT * 1000); if (g.ghostCar) { const f = g.best && g.count <= 0 && g.run && !g.run.finished ? g.ghost.sample(g.best, g.run.t) : null, h = g.ghostCar.holder; h.visible = !!f && !f.done && g.pose.pos.distanceToSquared(f.pos) > 9; if (f) { h.position.copy(f.pos); h.quaternion.copy(f.quat); } }
  g.line.update(g.pose.pos, g.car.speedKmh); g.rig.look = menu.open ? { x: 0, y: 0 } : input.look(); if (!vr) g.rig.update(move, g.pose, g.car3d.eye, g.car.speedKmh, g.place.heightAt, g.base.wallAt);
  g.world.update(move, g.pose.pos, g.pose.quat); if (move) g.contactPoints(g.car, g.contacts); g.effects.update(move, move ? g.car : null, g.contacts, g.camera, g.quality.now.res / Math.min(devicePixelRatio, 1.5));
  if (g.friend) { const s = g.friend.puppet.state, d = g.friend.at, side = d ? Math.max(-1, Math.min(1, d.z < 1 ? d.x : -d.x)) : 0; sound.friend(dt, s && !s.still ? g.friend.car : null, { throttle: s?.throttle, away: g.friend.away, side }); } else sound.friend(dt, null);
  flames(g, move); sound.update(dt, g.car, { blown: !g.session.career || g.look?.blower !== false, boost: !!g.nitrous?.active && !g.paused, inside: g.rig.view === 'cockpit', siren: g.police?.heat.level ? g.police.nearest : Infinity, paused: g.paused, place: g.place, throttle: g.count > 0 || g.done ? 0 : g.input?.throttle });
  if (!g.paused) { const ears = { pos: g.pose.pos, vel: g.car.vel, yaw: Math.atan2(2 * (g.pose.quat.x * g.pose.quat.z + g.pose.quat.w * g.pose.quat.y), 1 - 2 * (g.pose.quat.x ** 2 + g.pose.quat.y ** 2)) }; // the others going by, and what you have just knocked over
    sound.passing(dt, [...(g.traffic?.cars || []).map(c => c.car || c), ...(g.race && !g.duel ? g.race.rivals.map(r => r.car) : []), ...(g.police?.units || []).map(u => u.car)], ears); for (const k of g.world.knocks?.() || []) sound.knock(k.speed, k.heavy); }
  const action = mobile?.active ? 'Tap ' + (g.base.shops?.some(s => !s.hidden && Math.hypot(s.x - g.pose.pos.x, s.z - g.pose.pos.z) < 6.5) ? 'Enter' : 'Join') : input.device === 'gamepad' ? 'Press X' : 'Press Enter';
  const ask = pals?.asking; if (ask && (!g.route || g.done)) { g.spot = { go: () => pals.accept() }; g.hud.hint(`${pals.friend.name}: ${RACES.find(r => r[0] === ask.route)[1]}?   ${mobile?.active ? action : action + ' to join'}`); }
  else if (g.base.spots && !g.route) { const s = [...(g.session.career && !g.job && !g.police?.heat.level ? g.base.shops : []), ...g.base.spots].find(s => !s.hidden && Math.hypot(s.x - g.pose.pos.x, s.z - g.pose.pos.z) < 6.5 && !(g.job || s.status === 'locked' || (g.session.career && g.police?.heat.level))); g.spot = s ? { ...s, go: () => screens.spot(s) } : null; g.hud.hint(s ? `${s.label}   ${action}` : ''); }
  if (g.course && !g.route && move) guide(g, move);
  g.hud.update(g, S.units); g.hud.nitro(g.nitrous ? g.nitrous.share : null); g.hud.career(g.session.career && !g.route ? street : null, g.bounty?.amount); g.map.update(g);
  if (vr) wear(g, dt); g.world.hide?.(g.camera); shine(g); if (g.traffic) g.civilians.draw(g.traffic.cars, g.pose.pos, g.paused ? 0 : g.acc - DT, night, g.world.sees); g.renderer.render(g.scene, g.camera); g.world.present?.(g.camera);
  if (!g.paused) { tape.frame(ms / 1000); if (!vr) g.quality.frame(ms); g.traffic?.frame(ms); g.perf.frame(ms, performance.now() - work, g.quality.now, now); }
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sound.start());
addEventListener('blur', () => { if (game && !game.duel && !game.paused && !menu.open && game.count <= 0 && !game.done && !tools.stay && !vr && !vrBusy) pause(); });
window.__dusk = tools; // for next/tools/drive.mjs
addEventListener('pagehide', () => { giveUp(); pals?.leave(); lobby?.leave(); });
const invited = app.which === 'roam' && new URLSearchParams(location.search).get('join'); invited ? screens.friend(invited) : screens.title(); requestAnimationFrame(frame);
