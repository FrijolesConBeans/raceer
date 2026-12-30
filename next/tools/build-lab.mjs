// node next/tools/build-lab.mjs [builds | fleet]   Builds against each other on the same Houston street with the same inputs and the same assists, and the whole fleet through one set of manoeuvres.
import { fileURLToPath } from 'node:url';
import { step } from '../drive/index.js';
import { houstonCar } from '../drive/houston.js';
import { build } from '../career/build.js';
import { start, speed, rollOf, loads, measure } from '../career/measure.js';
import { trigger, run, most, slip, OFF, ON } from './houston-lab.mjs';
const DT = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FLAT = { surfaceAt: () => 'tarmac', heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), nearest: () => ({ i: 0 }), centerline: [{ x: 0, y: 0, z: 0, dirX: 0, dirZ: 1 }] };
const go = (c, inp, assists = OFF) => step(c, { gamepad: true, assists, ...inp }, FLAT, DT), hold = (c, v) => clamp(.2 + (v - speed(c)) * .3, 0, 1);

// Second gear out of Chartres Street's 32 m left with the right trigger on the floor. Everything until the tail is 45 degrees out, or two seconds.
export function out(spec, assists = OFF) {
  const l = trigger(spec, 'pin', { assists }), i = l.findIndex(x => x.gas > .9), all = l.slice(i, i + 120), end = all.findIndex(x => Math.abs(x.beta) > 45), a = end > 0 ? all.slice(0, end) : all, at = d => { const k = all.findIndex(x => Math.abs(x.beta) > d); return k < 0 ? null : k * DT; }, turned = n => a.slice(0, n).reduce((s, x) => s + Math.abs(x.yaw) * DT, 0) * 57.3;
  return { gap: most(all.slice(0, 40), x => (x.wL - x.wR) * spec.wheelRadius * 2.237), turned: turned(60), loose: at(15), slide: most(all, x => x.beta), gain: (all[Math.min(59, all.length - 1)].v - all[0].v) * .6214 };
}
// The same bumpy road for everyone: how much the body moves, and how close it comes to the ground.
export function bumpy(spec, mph = 45) {
  const height = (x, z) => .03 * Math.sin(z * 1.3) + .02 * Math.sin(z * 3.1 + x), place = { ...FLAT, heightAt: height, normalAt: (x, z) => { const e = .05, b = -(height(x, z + e) - height(x, z - e)) / .1, a = -(height(x + e, z) - height(x - e, z)) / .1, l = Math.hypot(a, 1, b); return { x: a / l, y: 1 / l, z: b / l }; } };
  const c = start(spec, mph, place); let low = 9, sum = 0, was = 0, air = 0; for (let i = 0; i < 360; i++) { step(c, { gamepad: true, throttle: hold(c, mph * .447), assists: OFF }, place, DT); const y = c.pos.y - height(c.pos.x, c.pos.z); low = Math.min(low, y); sum += Math.abs(c.vel.y - was); was = c.vel.y; air += c.wheels.filter(w => w.load < 1).length / 4; }
  return { low, shake: sum / 360 / DT / 9.81, air: air / 360 };
}
// One car through the turns that tell cars apart.
export function character(spec) {
  const turn = side => { const c = start(spec, 45); let g = 0; for (let i = 0; i < 240; i++) { go(c, { steer: side, throttle: hold(c, 20.1) }); if (i >= 150) g += Math.abs(c.angVel.y) * speed(c) / 9.81 / 90; } return g; };
  const c = start(spec, 50); let i = 0; for (; i < 70; i++) go(c, { steer: .8, throttle: .3 }); const before = Math.sign(c.angVel.y), target = -Math.abs(c.angVel.y) * .8; let flip = 0, sway = 0, was = Math.abs(c.angVel.y); for (; flip < 120; flip++) { go(c, { steer: -.8, throttle: .3 }); const y = c.angVel.y * before; if (y < target) { flip -= 1 - (was - target) / (was - y); break; } was = y; } for (let k = 0; k < 60; k++) { go(c, { steer: -.8, throttle: .3 }); sway = Math.max(sway, Math.abs(slip(c))); }
  const b = start(spec, 60); for (let k = 0; k < 70; k++) go(b, { steer: .7, throttle: .3 }); const v = speed(b); let nose = 0; for (let k = 0; k < 75; k++) { go(b, { steer: .7, brake: .6 }); nose = Math.max(nose, Math.abs(slip(b))); } const brakes = (v - speed(b)) / 75 / DT / 9.81;
  // Thrown sideways with the handbrake, then caught on the stick, the eyes a sixth of a second late.
  const s = start(spec, 45), eyes = []; let peak = 0, back = 6; for (let k = 0; k < 360; k++) { const o = slip(s); eyes.push(o); const e = eyes[Math.max(0, k - 10)], rate = (e - (eyes[Math.max(0, k - 14)])) * 15; go(s, k < 20 ? { steer: .9, throttle: .2 } : k < 45 ? { steer: 1, handbrake: true } : { steer: clamp(-(e * .04 + rate * .008), -1, 1), throttle: .15 }); peak = Math.max(peak, Math.abs(o)); if (Math.abs(slip(s)) > 4) back = (k - 45) * DT; }
  return { left: turn(-1), right: turn(1), flip: (flip + 1) * DT, sway, brakes, nose, peak, back, lean: measure(spec, 'lean'), launch: measure(spec, 'launch'), stop: measure(spec, 'stop'), trigger: measure(spec, 'trigger'), floored: measure(spec, 'slide') };
}
export const FLEET = ['gt', 'kaze', 'c5', 'm4', 'svj', 'a80', 'suzume', 'tsubame', 'charger', 'mustang', 'jeep'];
const all = kind => ({ kinds: { tires: kind, springs: kind, diff: kind } });
export const BUILDS = [['stock 350Z', build('gt')], ['+ drift differential', build('gt', { kinds: { diff: 'drift' } })], ['+ grip tires, drift diff', build('gt', { kinds: { tires: 'grip', diff: 'drift' } })], ['+ all drift', build('gt', all('drift'))], ['+ all grip', build('gt', all('grip'))], ['+ V8', build('gt', { engine: 'v8' })], ['stock SVJ, all-wheel drive', build('svj')], ['SVJ, rear-wheel drive', build('svj', { drive: 'rwd' })]];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const what = process.argv[2], n = (x, d = 1) => x === null ? 'holds' : x.toFixed(d);
  if (what !== 'fleet') {
    for (const [name, help] of [['assists off', OFF], ['assists on', ON]]) { console.log(`\nChartres Street, 32 m left, second gear, floored, ${name}\n${''.padEnd(28)}inside wheel   turned in 1 s   15° out after   biggest slide   speed gained in 1 s`); for (const [label, spec] of BUILDS) { const r = out(spec, help); console.log(label.padEnd(28), `${n(r.gap)} mph`.padEnd(14), `${n(r.turned, 0)}°`.padEnd(15), `${n(r.loose, 2)}${r.loose === null ? '' : ' s'}`.padEnd(15), `${n(r.slide, 0)}°`.padEnd(15), `${n(r.gain)} mph`); } }
    console.log('\nweight on each axle and drag, pounds'); const aero = { 'stock 350Z': {}, 'GT wing and splitter': { look: { spoiler: 'gt', splitter: 'street' } }, 'slammed': { look: { ride: 'slam' } }, 'lifted': { look: { ride: 'lift' } } };
    for (const [label, o] of Object.entries(aero)) { const s = build('gt', o), l = [30, 100].map(v => { const x = loads(s, v); return `${v} mph: front ${n(x.front / 4.448, 0)} rear ${n(x.rear / 4.448, 0)} drag ${n(x.drag / 4.448, 0)}`; }), b = bumpy(s); console.log(label.padEnd(28), l.join('   '), `  bumps: lowest ${n(b.low * 100, 1)} cm, shake ${n(b.shake, 2)} g, wheels in the air ${n(b.air * 100, 0)}%`); }
  }
  if (what !== 'builds') { console.log(`\n${''.padEnd(9)}left g  right g  lean  flips in  sways  brakes+turn  nose  slide  caught in  0-60   60-0    trigger`); for (const id of FLEET) { const r = character(houstonCar(id)); console.log(id.padEnd(9), n(r.left, 2).padEnd(7), n(r.right, 2).padEnd(8), `${n(r.lean)}°`.padEnd(6), `${n(r.flip, 2)} s`.padEnd(9), `${n(r.sway)}°`.padEnd(7), `${n(r.brakes, 2)} g`.padEnd(12), `${n(r.nose)}°`.padEnd(6), `${n(r.peak, 0)}°`.padEnd(6), `${n(r.back)} s`.padEnd(10), `${n(r.launch, 2)}`.padEnd(6), `${n(r.stop, 0)} ft`.padEnd(8), `${r.trigger}%`); } }
}
