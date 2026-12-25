// Two players, joined by a pretend wire with lag, jitter and loss: who is where, invites, the shared start, the result, leaving.
import assert from 'node:assert/strict';
import { createCar } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { createPuppet, packState, readState } from '../net/wire.js';
import { cleanCode, createDuel, createTogether, newCode } from '../net/together.js';

let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, start = { pos: { x: 0, y: 1, z: 0 }, heading: 0 };
{ // a car survives the trip, and rubbish doesn't
  const c = createCar(CARS.m4, start); Object.assign(c, { gear: 4, rpm: 6100, steerAngle: .2 }); c.vel = { x: 1, y: 0, z: 40 }; c.wheels[2].surface = 'dirt'; const s = readState(packState(123456789.5, c, { throttle: .7, racing: true, progress: 812 }));
  assert.equal(s.t, 123456789.5); assert.equal(s.gear, 4); assert.equal(s.surface, 'dirt'); assert.ok(s.racing && !s.still && Math.abs(s.vel.z - 40) < 1e-4 && Math.abs(s.progress - 812) < 1e-3);
  assert.equal(readState(new ArrayBuffer(3)), null); c.pos.x = NaN; assert.equal(readState(packState(1, c)), null); c.pos.x = 1e9; assert.equal(readState(packState(1, c)), null);
}
{ // the other car, 45 ms and more behind, 5% lost, on a bend at 40 m/s: drawn within half a metre of where it really is, without jumps
  const p = createPuppet(createCar(CARS.c5, start)), R = 90, V = 40, w = V / R, truth = t => ({ x: R - R * Math.cos(w * t), z: R * Math.sin(w * t), h: w * t }), wire = []; let worst = 0, jump = 0, old = null;
  for (let f = 0; f < 600; f++) { const now = f * 1000 / 60, t = now / 1000, q = truth(t), c = createCar(CARS.c5, { pos: { x: q.x, y: 1, z: q.z }, heading: q.h }); c.pos.y = 1; c.vel = { x: V * Math.sin(q.h), y: 0, z: V * Math.cos(q.h) }; c.angVel.y = w; if (rnd() > .05) wire.push({ at: now + 45 + rnd() * 25, s: packState(now, c) });
    for (let i = wire.length; i--;) if (wire[i].at <= now) { const s = readState(wire.splice(i, 1)[0].s); p.take(s, s.t, now); } p.move(1 / 60, now); if (f > 60) { const e = Math.hypot(p.car.pos.x - q.x, p.car.pos.z - q.z); worst = Math.max(worst, e); if (old) jump = Math.max(jump, Math.abs(Math.hypot(p.car.pos.x - old.x, p.car.pos.z - old.z) - V / 60)); } old = { ...p.car.pos }; }
  assert.ok(worst < .5, `off by ${worst.toFixed(2)} m`); assert.ok(jump < .15, `jumps ${jump.toFixed(2)} m`); p.move(1 / 60, 1e6); assert.equal(p.car.speedKmh, 0); // no news: it stops
}
{ // the screens and the physics run at different paces: stamped with the moment the car was really there, it doesn't shake (it did, by 5 cm every frame). And lost news is counted, although some of it comes twice
  const p = createPuppet(createCar(CARS.c5, start)), V = 45; let acc = 0, phys = 0, sent = 0, old = null, shake = 0; for (let f = 0; f < 900; f++) { const now = f * 1000 / 72; acc += 1000 / 72; while (acc >= 1000 / 60) { acc -= 1000 / 60; phys += 1000 / 60; } const c = createCar(CARS.c5, start); c.pos = { x: 0, y: 1, z: V * phys / 1000 }; c.vel = { x: 0, y: 0, z: V }; const b = packState(now + 1000 / 72 - acc, c, { number: sent++ });
    if (f % 5) for (const _ of [1, 2]) { const s = readState(b); p.take(s, s.t, now + 1000 / 72 + 30); } p.move(1 / 72, now + 30); const e = p.car.pos.z - V * (now + 30) / 1000; if (f > 60) shake = Math.max(shake, Math.abs(e - old)); old = e; }
  assert.ok(shake < .02, `shakes ${shake.toFixed(3)} m`); assert.ok(Math.abs(p.lost - .2) < .03, `lost ${p.lost}`);
}
assert.match(newCode(), /^[A-Z2-9]{5}$/); assert.equal(cleanCode(' ab-c d2 '), 'ABCD2');

// ---- two games on one pretend wire. Their clocks are 5 minutes apart.
let time = 0; const queue = [], later = (ms, f) => queue.push({ at: time + ms, f }), run = ms => { const end = time + ms; for (;;) { queue.sort((a, b) => a.at - b.at); if (!queue.length || queue[0].at > end) break; const q = queue.shift(); time = q.at; q.f(); } time = end; }, rooms = new Map();
const connect = async (code, on) => { const seat = { on, other: null }, r = rooms.get(code) || rooms.set(code, []).get(code); r.push(seat); if (r.length === 2) { [seat.other, r[0].other] = [r[0], seat]; for (const s of r) later(20, () => s.on.up()); }
  return { say: m => { const o = seat.other, c = JSON.parse(JSON.stringify(m)); if (o) later(40, () => o.on.message(c)); }, fast: b => { const o = seat.other; if (o && rnd() > .05) later(30 + rnd() * 20, () => o.on.packet(b)); }, close() { const o = seat.other; rooms.set(code, r.filter(s => s !== seat)); if (o) { o.other = null; later(40, () => o.on.down()); } seat.other = null; } }; };
const player = (name, car, ahead) => { const log = [], t = createTogether({ connect, now: () => time + ahead, me: () => ({ name, car }), on: (k, d) => log.push([k, d]), cars: Object.keys(CARS), routes: ['sprint', 'market'] }); return { t, log, has: k => log.some(l => l[0] === k) }; };
const A = player('Gus', 'm4', 0), B = player('<b>Bro</b> with a very long name', 'c5', 300000), beat = ms => { for (let i = 0; i < ms / 50; i++) { A.t.tick(); B.t.tick(); run(50); } };
await A.t.join('abcde'); assert.ok(A.t.open && !A.t.here && !A.t.invite('sprint')); await B.t.join('ABCDE'); beat(1500);
assert.equal(A.t.friend.name, 'bBrob with a v'); assert.equal(B.t.friend.car, 'm4'); assert.ok(A.has('here') && B.has('here'));
B.t.beat(createCar(CARS.c5, start), {}); run(100); if (!A.has('state')) { B.t.beat(createCar(CARS.c5, start), {}); run(100); } const news = A.log.find(l => l[0] === 'state')[1]; assert.ok(Math.abs(news.at - time) < 260, 'their clock is translated into ours');
// asked, but turned down; asked for nonsense; asked and forgotten
A.t.invite('sprint'); run(100); assert.equal(B.t.asking.route, 'sprint'); B.t.decline(); run(100); assert.ok(A.has('declined') && !A.t.asked); assert.equal(A.t.invite('../evil'), false); A.t.invite('sprint'); run(31000); assert.ok(!A.t.asked && !B.t.asking);
// both ask at the same moment: one race, one starter
A.t.invite('market'); B.t.invite('market'); run(300); assert.ok(A.t.duel && B.t.duel && A.t.duel.id === B.t.duel.id && A.t.duel.first !== B.t.duel.first); A.t.quit(); B.t.quit(); run(100);
// a race: the slower computer loads 3 s longer, both see the same green light
A.t.invite('sprint'); run(100); B.t.accept(); run(100); A.t.ready(); run(3000); assert.equal(A.t.duel.at, null); B.t.ready(); run(200); assert.ok(Math.abs(A.t.duel.at - (B.t.duel.at - 300000)) < 25, 'same start');
const place = { finishS: 1000 }, a = { car: createCar(CARS.m4, start), run: { progress: 500 } }, race = createDuel(place, { id: 'sprint' }, A.t, a, createCar(CARS.c5, start)); race.rivals[0].progress = 700; assert.ok(!race.standings()[0].me); race.rivals[0].progress = 300; assert.ok(race.standings()[0].me);
run(60000); B.t.finish(); run(500); A.t.finish(); run(100); assert.ok(A.t.duel.their < A.t.duel.time && Math.abs(A.t.duel.time - A.t.duel.their - .5) < .05); assert.deepEqual(race.standings().map(r => !!r.me), [false, true]); assert.ok(race.standings()[1].time > 50);
assert.equal(A.t.streetStatus('sprint'), 'retry'); assert.equal(B.t.streetStatus('sprint'), 'done');
assert.equal(A.t.streetStatus('market'), undefined, 'an invitation is not a drive');
// again, and this time the friend's computer dies on the grid: nobody waits for ever
A.t.quit(); B.t.quit(); A.t.invite('sprint'); run(100); B.t.accept(); run(100); A.t.ready(); run(100); B.t.leave(); run(200); assert.ok(A.has('left') && !A.t.here && A.t.duel.gone && A.t.duel.at !== null && A.t.open); await B.t.join('ABCDE'); beat(500); assert.ok(A.t.here, 'and can come back');
assert.equal(B.t.streetStatus('sprint'), undefined, 'a fresh room starts blank'); assert.equal(A.t.streetStatus('sprint'), 'retry');
// ---- the list of open rooms: Gus opens one, the brother sees it and joins; it stays while one of them is in it, and is gone when both have left
{ const { createLobby } = await import('../net/lobby.js'), hall = new Map(); let ids = 0; const enter = async on => { const id = 'p' + ++ids; for (const [o, x] of hall) later(20, () => { if (hall.has(o) && hall.has(id)) { on.came(o); x.came(id); } }); hall.set(id, on); return { say(m, to) { const c = JSON.parse(JSON.stringify(m)); for (const [o, x] of hall) if (o !== id && (!to || to === o)) later(30, () => hall.has(o) && x.message(c, id)); }, close() { hall.delete(id); for (const [, x] of hall) later(30, () => x.went(id)); } }; };
  const lobby = () => createLobby({ enter, linger: 0 }), G = lobby(), Bro = lobby(), other = lobby(), settle = async () => { await new Promise(r => setTimeout(r, 5)); run(200); await new Promise(r => setTimeout(r, 5)); run(200); }, list = () => other.rooms.map(r => [r.name, r.players]);
  await other.look(true); await G.host({ code: 'GUS22', name: '<i>Gus</i>', players: 1, racing: false }); await settle(); assert.deepEqual(list(), [['iGusi', 1]]); assert.equal(G.rooms.length, 0, 'not your own'); await Bro.look(true); await settle(); assert.equal(Bro.rooms[0].code, 'GUS22');
  await Bro.host({ code: 'GUS22', name: 'Bro', players: 2, racing: false }); await Bro.look(false); await G.host({ code: 'GUS22', name: 'Gus', players: 2, racing: true }); await settle(); assert.equal(other.rooms.length, 1, 'one row for two players'); assert.ok(other.rooms[0].players === 2 && other.rooms[0].racing);
  await G.host(null); await Bro.host({ code: 'GUS22', name: 'Bro', players: 1, racing: false }); await settle(); assert.deepEqual(list(), [['Bro', 1]], 'Gus left, the room is still there'); await Bro.host(null); await settle(); assert.deepEqual(list(), [], 'both left'); assert.equal(hall.size, 1); other.leave(); assert.equal(hall.size, 0); }
B.log.length = 0; A.t.bump({ x: 2, z: 1, a: .3 }); A.t.bump({ x: 900, z: 1, a: 0 }); run(100); assert.equal(B.log.filter(l => l[0] === 'bump').length, 1); console.log('together ok');
