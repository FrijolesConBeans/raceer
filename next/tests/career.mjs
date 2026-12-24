// The career, played from the first race to the last by simulated players: nobody gets stuck, and prices are neither a gift nor a grind.
import assert from 'node:assert/strict';
import { createCareer, tuned, rating, classOf, EVENTS, PARTS, CAR_PRICES } from '../career/index.js';
import { createEvents } from '../core/events.js';
import { racingLine, estimate } from '../race/line.js';
import { LEVELS } from '../race/ai.js';
import { createCar, step } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { PLACES } from '../tools/medals.mjs';
const DT = 1 / 60, flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] }, box = () => { let s = null; return { get: () => JSON.parse(s), set: o => { s = JSON.stringify(o); } }; };

// ---- parts change how the car really drives
const settle = spec => { const c = createCar(spec, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }); for (let i = 0; i < 90; i++) step(c, {}, flat, DT); return c; }, go = c => Math.hypot(c.vel.x, c.vel.z);
const sprint = spec => { const c = settle(spec); let t = 0; for (; go(c) < 50 && t < 60; t += DT) step(c, { throttle: 1 }, flat, DT); return t; }, stop = spec => { const c = settle(spec); while (go(c) < 28 && c.pos.z < 900) step(c, { throttle: 1 }, flat, DT); const z = c.pos.z; for (let i = 0; i < 900 && go(c) > .3; i++) step(c, { brake: 1 }, flat, DT); return c.pos.z - z; };
const corner = spec => { const c = settle(spec); c.vel.z = 20; c._g = 2; for (const w of c.wheels) w.omega = 20 / spec.wheelRadius; let g = 0, slip = 0; for (let i = 0; i < 300; i++) { step(c, { steer: 1, throttle: Math.max(0, Math.min(1, .2 + (20 - go(c)) * .3)) }, flat, DT); if (i > 180) { g += Math.abs(c.angVel.y) * go(c) / 9.81 / 119; slip = Math.max(slip, Math.abs(c.wheels[2].slipAngle)); } } return { g, slip }; };
for (const id in CARS) {
  const base = CARS[id], one = k => tuned(base, { [k]: 3 }), full = tuned(base, { engine: 3, tyres: 3, brakes: 3, weight: 3 }), a = [sprint(base), stop(base), corner(base).g], b = [sprint(full), stop(full), corner(full).g], ride = settle(full).pos.y - settle(base).pos.y;
  console.log(id.padEnd(5), `class ${classOf(base)} ${rating(base)} -> ${classOf(full)} ${rating(full)}   0-180 ${a[0].toFixed(1)} -> ${b[0].toFixed(1)} s   100-0 ${a[1].toFixed(1)} -> ${b[1].toFixed(1)} m   corner ${a[2].toFixed(2)} -> ${b[2].toFixed(2)} g`);
  assert(sprint(one('engine')) < a[0] && sprint(one('weight')) < a[0] && stop(one('brakes')) < a[1] + .05 && corner(one('tyres')).g > a[2] * 1.03, id + ': every part does something'); assert(b[0] < a[0] * .93 && b[1] < a[1] * .96 && b[2] > a[2] * 1.04, id + ' fully tuned'); assert(corner(full).slip < .3, id + ' still holds a corner'); assert(Math.abs(ride) < .01, id + ' sits level ' + ride); assert(tuned(base).torque === base.torque && base === CARS[id]);
}

// ---- the rules
{ const heard = [], ev = createEvents(); ev.on('money', d => heard.push(d.amount)); ev.on('unlock', d => heard.push(d.id)); const disk = box(), c = createCareer({ events: ev, store: disk }); assert(!c.buyCar('svj').ok && !c.buyCar('c5').ok && !c.buyCar('kaze').ok && c.money === 1500); assert(!c.canEnter('final').ok && c.canEnter('akagi-1').ok && !c.canEnter('nonsense').ok);
  const r = c.finish('akagi-1', { medal: 'gold', clean: true }); assert.deepEqual([r.total, r.stars, c.stars], [3300, 3, 3]); assert.deepEqual(heard, [3000, 300, 'desert-1', 'a80']); assert.equal(c.finish('akagi-1', { medal: 'silver' }).total, 1650); assert.equal(c.stars, 3, 'a worse run takes nothing away'); assert(c.finish('dallas-1', { place: 4 }).total === 900);
  assert(c.buyPart('tyres').ok && c.spec().mu[0] > CARS.kaze.mu[0]); assert(c.fit('tyres', 0).ok && c.spec().mu[0] === CARS.kaze.mu[0] && !c.fit('tyres', 2).ok); const again = createCareer({ store: disk }); assert.deepEqual([again.money, again.stars, again.state.cars.kaze.owned.tyres], [c.money, 3, 1]); assert(createCareer({ store: { get() { throw 1; }, set() { throw 1; } } }).finish('dallas-1', { place: 1 }).total === 3400); assert.equal(createCareer({ store: { get: () => ({ v: 1, money: 'x' }), set() {} } }).money, 1500); }

// ---- whole careers. A player's run is the time their car needs on that road at their skill, with good days, bad days and mistakes
const roads = {}; for (const p of PLACES) { const r = p.routes[0], L = racingLine(p, !!r.laps); roads[`${p.id}/${r.id}`] = (spec, nerve, laps) => estimate(L, spec, 'rally', nerve, laps); }
function play({ skill, seed, most = 400 }) {
  let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, bell = () => (rnd() + rnd() + rnd() - 1.5) / .75, c = createCareer({ store: box() }), at = {}, parts = { bought: 0 }, tries = {}; let n = 0, minutes = 0;
  const ready = e => { for (const id of Object.keys(c.state.cars).sort((a, b) => rating(c.spec(b)) - rating(c.spec(a)))) { c.choose(id); for (const p in PARTS) c.fit(p, c.state.cars[id].owned[p]); for (const p of ['engine', 'weight', 'tyres', 'brakes']) while (!c.canEnter(e.id).ok && e.rules.most && c.state.cars[id].fitted[p] > 0) c.fit(p, c.state.cars[id].fitted[p] - 1); if (c.canEnter(e.id).ok) return true; } return false; };
  while (n < most) {
    const open = EVENTS.filter(ready); assert(open.length, 'always something to enter'); const todo = open.filter(e => (c.state.stars[e.id] || 0) < 3).sort((a, b) => (tries[a.id] || 0) - (tries[b.id] || 0) || a.stars - b.stars), e = todo[0] || open.at(-1); ready(e); tries[e.id] = (tries[e.id] || 0) + 1; n++;
    const road = roads[`${e.place}/${e.route}`], laps = e.laps || 1, mine = (spec) => road(spec, Math.max(.35, skill + .05 * bell()), laps) * (1 + Math.abs(bell()) * .015), t = mine(c.spec()); minutes += t / 60 + 1.5;
    if (e.kind === 'race') { const place = 1 + e.rivals.filter((id, k) => road(CARS[id], LEVELS[e.level].nerve * (1 + .015 * bell()), laps) * 1.01 < t).length; c.finish(e.id, { place, clean: rnd() < .4 }); }
    else { const m = ['hard', 'medium', 'easy'].map(l => road(CARS[c.state.car], LEVELS[l].nerve, 1) * 1.01); c.finish(e.id, { medal: ['gold', 'silver', 'bronze'][m.findIndex(x => t <= x)] || null, clean: rnd() < .4 }); }
    for (const id of ['c5', 'm4', 'svj']) if (c.canBuyCar(id).ok) { c.buyCar(id); at[id] = n; } // the next car when there is money for it, and parts out of what is spare
    const next = ['c5', 'm4', 'svj'].find(id => !c.owns(id)), best = Object.keys(c.state.cars).sort((a, b) => CAR_PRICES[b] - CAR_PRICES[a])[0], cheap = Object.keys(PARTS).map(p => [c.partPrice(p, best), p]).filter(x => x[0]).sort((a, b) => a[0] - b[0])[0]; if (cheap && cheap[0] < c.money * (next ? .45 : 1)) { c.buyPart(cheap[1], best); parts.bought++; }
    assert(c.money >= 0); if (!at.stars && EVENTS.every(e => c.state.stars[e.id])) at.stars = n; if (!at.finale && c.state.stars.final) at.finale = n; if (at.stars && at.svj) break;
  }
  return { n, hours: minutes / 60, ...at, parts: parts.bought, stars: c.stars, left: c.money };
}
const show = (who, r) => console.log(who.padEnd(16), JSON.stringify({ ...r, hours: +r.hours.toFixed(1) })), mid = a => a.sort((x, y) => x - y)[a.length >> 1];
const average = [1, 2, 3, 4, 5].map(k => play({ skill: .69, seed: k * 7717 })); average.forEach((r, i) => show('average ' + (i + 1), r));
const good = play({ skill: .84, seed: 99 }), poor = play({ skill: .52, seed: 5 }); show('good', good); show('beginner', poor);
const second = mid(average.map(r => r.c5)); assert(second >= 4 && second <= 10, 'second car after ' + second + ' events'); assert(average.every(r => r.finale && r.svj && r.stars), 'an average player sees everything'); const all = mid(average.map(r => r.n)); assert(all >= 25 && all <= 90, 'the whole career takes ' + all + ' events'); assert(good.n < all * 1.1, 'a good player is quicker'); assert(poor.c5 && poor.m4 && poor.svj && poor.stars >= 18, 'a beginner still gets every car and opens every event');
console.log(`career passed: second car after ${second} events, everything after ${all}`);
