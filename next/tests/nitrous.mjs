import assert from 'node:assert/strict';
import { createNitrous } from '../race/nitrous.js';
import { createCar, step } from '../drive/index.js';
import { tuned } from '../career/street.js';
const DT = 1 / 60, flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] };
const make = nitrous => createCar(tuned('gt', { nitrous }), { pos: { x: 0, y: .63, z: 0 }, heading: 0 });
assert.equal(createNitrous(make(0)), null, 'a car without it has none');
// from 60 mph, three seconds flat out: the tank makes a difference you can feel, and it stays straight
const run = (tier, press) => { const car = make(tier), n = createNitrous(car); for (let i = 0; i < 3000 && Math.hypot(car.vel.x, car.vel.z) < 27; i++) step(car, { throttle: 1, feel: 'street' }, flat, DT); for (let i = 0; i < 180; i++) { n?.update(DT, press, 1); step(car, { throttle: 1, feel: 'street' }, flat, DT); } return { v: car.vel.z, x: Math.abs(car.pos.x), n, car }; };
const off = run(3, false), on = run(3, true), street = run(1, true); console.log(`after 3 s: ${(off.v * 2.237).toFixed(0)} mph without, ${(street.v * 2.237).toFixed(0)} street, ${(on.v * 2.237).toFixed(0)} race`);
assert(on.v > off.v + 2 && street.v > off.v + .4 && on.v > street.v); assert(on.x < .5);
// it empties, stops by itself, refills, and the car gets its own numbers back
const { n, car } = on, plain = tuned('gt', { nitrous: 3 }).torque; let t = 0; while (n.active || t === 0) { n.update(DT, true, 1); t += DT; assert(t < 7); } assert.equal(car.spec.torque, plain); n.update(DT, true, 1); assert(!n.active, 'no stutter at the bottom of the tank');
for (let i = 0; i < 60 * 25; i++) n.update(DT, false, 0); assert(n.share === 1); n.update(DT, true, 0); assert(!n.active, 'not without gas'); console.log('nitrous passed');
