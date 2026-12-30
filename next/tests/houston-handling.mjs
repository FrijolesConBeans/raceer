// Houston's handling (Dec 29, 2026): the same bend on Chartres Street with the three uses of the trigger Gus asked for, on the real streets and the real physics step.
// The numbers in the asserts sit well inside what tools/houston-lab.mjs measured that day; the measured value is noted next to each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trigger, torquey, run, slip, most, sawing, OFF, ON } from '../tools/houston-lab.mjs';
import { houstonCar } from '../drive/houston.js';
import { createCar, step, FEELS, HOUSTON } from '../drive/index.js';
import { CARS } from '../drive/cars.js';
import { createInput } from '../core/input.js';

const DT = 1 / 60, stock = houstonCar('gt'), strong = torquey('gt'), inside = l => { const w = l.findIndex(x => x.hit > .3); return (w > 0 ? l.slice(0, w) : l).filter((x, i, a) => i >= a.findIndex(y => y.inBend)); };
const until = (l, deg) => { const i = l.findIndex(x => x.gas === 1), j = l.findIndex((x, k) => k >= i && Math.abs(x.beta) > deg); return j < 0 ? Infinity : (j - i) * DT; };
const flat = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] };

test('one: a steady trigger holds a smooth line, and too much speed only pushes wide', () => {
  const l = inside(trigger(stock, 'steady')).filter(x => x.inBend), held = l.slice(75, -10), yaw = held.map(x => Math.abs(x.yaw)), mean = yaw.reduce((a, b) => a + b) / yaw.length;
  assert(most(l, x => x.beta) < 3 && sawing(l) <= 1, 'one held stick is enough'); assert(yaw.every(y => Math.abs(y / mean - 1) < .1), 'the car turns at one steady rate');
  const f = inside(trigger(stock, 'fast')), on = f.find(x => x.t > f[0].t + .95), off = f.find(x => x.t > f[0].t + 2), curve = x => Math.abs(x.yaw) / (x.v / 3.6);
  assert(Math.abs(on.front) > Math.abs(on.rear) + 1, `it runs wide on the nose, not the tail: ${on.front.toFixed(1)} and ${on.rear.toFixed(1)} degrees`); assert(most(f, x => x.beta) < 10); // 6
  assert(curve(off) > curve(on) * 1.12, 'easing off tightens the line'); });

test('two: rolled in on a strong engine the tail steps out, and trigger and opposite lock bring it back', () => {
  for (const spot of ['broad', 'right']) { const l = inside(trigger(strong, 'roll', { spot })), peak = most(l, x => x.beta); assert(peak > 12 && peak < 45, `${spot} peak ${peak.toFixed(0)}`); // 23 to 24
    assert(most(l.slice(-45), x => x.beta) < 3, 'and it ends straight'); const k = l.findIndex(x => Math.abs(x.beta) === peak), jerk = Math.max(...l.slice(k + 1).map((x, i) => Math.abs(x.yaw - l[k + i].yaw))); assert(jerk < .2, `the grip comes back gradually: ${jerk.toFixed(2)}`); } });

test('three: pinned in a low gear and ignored it spins, the strong car sooner, and nothing steps in', () => {
  const a = trigger(stock, 'pin'), b = trigger(strong, 'pin'); assert(most(b, x => x.beta) > 90, 'the strong one spins');
  assert(until(b, 30) + .25 < until(a, 30), `stock gives more warning: ${until(a, 30).toFixed(2)} s against ${until(b, 30).toFixed(2)}`); // 1.3 and 0.9
  // The same slide with the foot lifted at 12 degrees: the stock car sorts itself out, with no help at all.
  let lift = false; const c = trigger(stock, 'pin'), i = c.findIndex(x => x.gas === 1); const saved = run(stock, 'broad', { kmh: 60, secs: 8, drive: x => { const on = x.log.find(y => y.inBend)?.t; if (on === undefined) return { throttle: .25 }; if (Math.abs(x.beta) > 12) lift = true; return { throttle: lift ? 0 : x.t - on > .7 ? 1 : .25, steer: lift ? 0 : -.85 }; } });
  assert(i > 0 && lift && most(inside(saved), x => x.beta) < 40 && Math.abs(inside(saved).at(-1).beta) < 4, 'lifting in time saves it'); });

test('the assists cut the slip in the same slide, and only when they are on', () => {
  for (const car of [stock, strong]) { const off = trigger(car, 'pin'), tcs = trigger(car, 'pin', { assists: { ...OFF, tcs: true } }), both = trigger(car, 'pin', { assists: ON }), spin = l => most(inside(l), x => Math.max(x.slipL, x.slipR)), slide = l => most(inside(l), x => x.beta);
    assert(spin(tcs) < spin(off) * .4 && slide(tcs) < 15, `traction control: wheelspin ${spin(off).toFixed(2)} to ${spin(tcs).toFixed(2)}, slide ${slide(tcs).toFixed(0)}`); assert(slide(both) < 10); }
  for (const k of ['launch', 'shove', 'slick', 'lock', 'land', 'settle']) assert.equal(HOUSTON[k], 0, k); assert.equal(HOUSTON.help.damp + HOUSTON.help.back, 0, 'no hand on the nose'); });

test('with the assists off the engine may ask for more than the tyres hold, and the tyres still set the limit', () => {
  const c = createCar(strong, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }); for (let i = 0; i < 90; i++) step(c, {}, flat, DT); let slipping = 0, pull = 0, was = 0; for (let i = 0; i < 90; i++) { step(c, { gamepad: true, throttle: 1, assists: OFF }, flat, DT); slipping = Math.max(slipping, c.wheels[2].slipRatio); if (i > 5) pull = Math.max(pull, (c.vel.z - was) / DT / 9.81); was = c.vel.z; assert(c.wheels.every(w => Math.abs(w.omega) < 261)); }
  assert(slipping > 1, 'wheelspin ' + slipping.toFixed(1)); assert(pull < 1.1, 'but no more than the tyres can give: ' + pull.toFixed(2)); });

test('the flag is off for everybody else: same name, same car, the old feels', () => {
  for (const id in CARS) assert(!CARS[id].houston && houstonCar(id).houston && !houstonCar(id).own); assert(!FEELS.houston);
  const a = createCar(CARS.gt, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }), b = createCar(CARS.gt, { pos: { x: 0, y: .63, z: 0 }, heading: 0 }); for (let i = 0; i < 600; i++) { const u = { gamepad: true, throttle: .7, steer: Math.sin(i / 40) }; step(a, { ...u, feel: 'houston' }, flat, DT); step(b, { ...u, feel: 'rally' }, flat, DT); } assert.equal(a.pos.x, b.pos.x); });

test('light braking comes in gently on every car, and full pedal is up to the tyres', () => {
  for (const id in CARS) { const g = [.1, .2, .35, .5, 1].map(b => { const l = run(houstonCar(id), 'straight', { kmh: 97, secs: 1.6, drive: x => ({ brake: x.t > .3 ? b : 0 }) }); return (l.at(-40).v - l.at(-10).v) / 3.6 / .5 / 9.81; }); assert(g[0] < .2 && g[1] < .28, `${id} ${g.map(x => x.toFixed(2))}`); for (let i = 1; i < 5; i++) assert(g[i] > g[i - 1]); assert(g[4] > .85 && g[4] < 1.35, id); } });

function pads(t) { const pad = { mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, old = Object.getOwnPropertyDescriptor(navigator, 'getGamepads'); Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] }); t.after(() => { if (old) Object.defineProperty(navigator, 'getGamepads', old); else delete navigator.getGamepads; }); return pad; }
test('the stick arrives unsmoothed, finer near the middle, and the deadzone can be set', t => {
  const pad = pads(t), input = createInput(new EventTarget()), at = x => { pad.axes[0] = x; return input.drive(DT, true, true).steer; };
  assert.equal(at(1), 1); assert.equal(at(-1), -1, 'the other way at once'); assert.equal(at(.06), 0); assert(at(.3) > 0 && at(.3) < .2, 'gentle near the middle'); const seen = new Set(Array.from({ length: 50 }, (_, i) => at(.2 + i * .01))); assert.equal(seen.size, 50, 'nothing rounded off');
  input.dead = .03; assert(at(.06) > 0); pad.buttons[7].value = .37; assert(Math.abs(input.drive(DT, true, true).throttle - .357) < .01); pad.buttons[7].value = 0; pad.axes[0] = 1; input.drive(DT, true); assert(input.drive(DT, true).steer < 1, 'the old feels keep their easing'); });

test('touch: the other arrow answers at once, the gas can be eased by sliding, and a lifted or lost finger lets go', () => {
  const input = createInput(new EventTarget()), go = n => { let o; for (let i = 0; i < n; i++) o = input.drive(DT, false, true); return o; };
  input.touch('left', true); input.touch('up', true); let o = go(30); assert(o.steer === -1 && o.throttle === 1, 'turning and gas together'); input.touch('left', false); input.touch('right', true); o = go(1); assert(o.steer > 0, 'no waiting for the middle');
  input.gas(.4); assert(Math.abs(go(30).throttle - .4) < .01, 'partial gas'); input.gas(1); assert.equal(go(30).throttle, 1); input.touch('up', false); o = go(6); assert(o.throttle < .05 && o.steer > 0, 'one finger up, the other still steers');
  input.touch('up', true); go(30); input.clearTouch(); o = go(1); assert(o.throttle === 0 && o.steer === 0, 'an interrupted touch lets go of everything'); });
