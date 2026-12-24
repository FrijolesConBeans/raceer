// The clock, the rules and the ghosts, on real drives.
import assert from 'node:assert/strict';
import { createTiming, medalFor, medalTimes } from '../race/timing.js';
import { createRecorder, encode, decode, sample, createGhosts } from '../race/ghost.js';
import { MEDALS } from '../race/medals.js';
import { createEvents } from '../core/events.js';
import { createDriver, followLine } from '../race/ai.js';
import { racingLine, speedPlan } from '../race/line.js';
import { createCar, step, resetCar, FEELS } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { createPlace } from '../places/akagi.js';
import { createMomijiLayout } from '../places/momiji-layout.js';
import { createCity } from '../places/houston-city.js';
const DT = 1 / 60;
function drive(place, { route = place.routes[0], best, until, limit = 500, each } = {}) {
  const log = [], events = createEvents(); for (const n of ['sector', 'lap', 'finish', 'wrongway', 'missed']) events.on(n, d => log.push([n, d])); const car = createCar(CARS.gt, place.start), run = createTiming(place, { route, car: 'gt', feel: 'rally', events, best }), L = racingLine(place, !!route.laps), D = createDriver(car, followLine(L, speedPlan(L, car.spec, 'rally', .72)), { feel: 'rally', level: 'medium' }); let t = 0;
  for (let i = 0; i < 60; i++) step(car, { handbrake: true }, place, DT); while (!run.finished && t < limit && !until?.(run)) { step(car, D.drive(place, DT), place, DT); run.hit(place.contain(car) || 0); run.update(DT, car); t += DT; each?.(car, t); } return { log, run, car, t };
}
{ // Laps without end: two sectors and a lap each time round, the times add up, and a best lap to beat
  const { log, run, t } = drive(createPlace(), { until: r => r.lap === 3 }), laps = log.filter(l => l[0] === 'lap').map(l => l[1]); assert.equal(log.filter(l => l[0] === 'sector').length, 4); assert.equal(laps.length, 2); assert(Math.abs(laps[0].t + laps[1].t - t) < .05); assert(laps[0].best && laps[1].best && laps[1].old === laps[0].t && laps[1].t < laps[0].t, 'the flying lap is quicker'); assert(log.find((l, i) => l[0] === 'sector' && i > 3)[1].delta < 0); assert(run.clean && run.medal, 'a clean lap wins a medal'); assert(!log.some(l => l[0] === 'wrongway' || l[0] === 'missed')); }
{ // A three-lap race in the city finishes once
  const city = createCity(), { log, run } = drive(city.route('dallas')); assert.equal(log.filter(l => l[0] === 'lap').length, 3); assert.equal(log.at(-1)[0], 'finish'); assert(Math.abs(log.at(-1)[1].total - run.total) < 1e-9 && run.laps === 3 && run.progress > 1600 * 3 - 20); }
{ // Cutting across a switchback, and driving backwards
  const place = { ...createMomijiLayout(), id: 'momiji', routes: [{ id: 'stage', laps: false }] }, log = [], events = createEvents(); for (const n of ['wrongway', 'missed']) events.on(n, d => log.push(n + d.on)); const car = createCar(CARS.gt, place.start), run = createTiming(place, { events, car: 'gt' });
  const at = (s, way = 1) => { car.s = s; resetCar(car, place); if (way < 0) car.quat = { x: 0, y: car.quat.w, z: 0, w: -car.quat.y }; const p = place.centerline[Math.round(s / 2)]; car.vel = { x: p.dirX * 12 * way, y: 0, z: p.dirZ * 12 * way }; }, go = n => { for (let i = 0; i < n; i++) { step(car, { throttle: .3 }, place, DT); run.update(DT, car); } };
  at(20); go(60); const s = run.s; at(900); car.s = s; go(60); assert.equal(run.s, s, 'no progress from a shortcut'); assert.deepEqual(log, ['missedtrue']); car.s = run.s; resetCar(car, place); go(30); assert.deepEqual(log, ['missedtrue', 'missedfalse'], 'back where the run left the road'); assert(Math.abs(run.s - s) < 6);
  at(run.s + 30, -1); go(75); assert.equal(log.at(-1), 'wrongwaytrue'); at(run.s); go(20); assert.equal(log.at(-1), 'wrongwayfalse'); }
{ let n = 0; for (const route in MEDALS) for (const feel in FEELS) for (const id in CARS) { const m = medalTimes(route, id, feel); assert(m.gold > 30 && m.gold < m.silver && m.silver < m.bronze, `${route} ${feel} ${id} ${JSON.stringify(m)}`); assert.equal(medalFor(route, id, m.silver, feel), 'silver'); assert.equal(medalFor(route, id, m.bronze + 1, feel), null); n++; } assert.equal(n, 8 * Object.keys(FEELS).length * Object.keys(CARS).length); }
{ // Ghosts: small, true to the drive, and a damaged one is simply not there
  const place = createPlace(), rec = createRecorder('gt'), truth = [], { t } = drive(place, { until: r => r.lap === 2, each: (c, t) => { rec.push(t, c); truth.push([t, { ...c.pos }, { ...c.quat }]); } }), g = rec.finish(t), text = encode(g), back = decode(text); assert.deepEqual([...back.frames], [...g.frames]); let far = 0, turn = 0;
  for (const [t, p, q] of truth) { const s = sample(back, t); far = Math.max(far, Math.hypot(s.pos.x - p.x, s.pos.y - p.y, s.pos.z - p.z)); turn = Math.max(turn, 2 * Math.acos(Math.min(1, Math.abs(s.quat.x * q.x + s.quat.y * q.y + s.quat.z * q.z + s.quat.w * q.w))) * 57.3); } console.log(`ghost: ${(text.length / 1024).toFixed(1)} KB for ${t.toFixed(0)} s, at most ${(far * 100).toFixed(1)} cm and ${turn.toFixed(1)} degrees off`); assert(far < .25 && turn < 2 && text.length < 40000); assert(sample(back, 1e4).done);
  for (const bad of ['', 'x', text.slice(0, 200), text.replace('|', '||'), null]) assert.equal(decode(bad), null); const box = {}, G = createGhosts({ getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }); assert(G.set('a', g) && G.get('a').time === t && G.get('b') === null); assert.equal(createGhosts({ getItem() { throw 1; }, setItem() { throw 1; } }).set('a', g), false); }
console.log('timing passed');
