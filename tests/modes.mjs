// Rally / Houston mode split. Rally must drive exactly like the approved build (284a70c).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as now from '../js/physics.js';

const src = execFileSync('git', ['show', '284a70c:js/physics.js'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const old = await import('data:text/javascript,' + encodeURIComponent(src));
const DT = 1 / 60;
const flat = (road) => ({ heightAt: () => 0, surfaceAt: () => road, obstacles: [] });
function spawn(sim, id, road, v = 0) {
  const track = flat(road), spec = sim.CARS[id], c = sim.createCar(spec, { pos: { x: 0, y: .6, z: 0 }, heading: 0 });
  for (let i = 0; i < 90; i++) sim.stepCar(c, {}, track, DT);
  c.vel.z = v; for (const w of c.wheels) w.omega = v / spec.wheelRadius;
  c._g = spec.gears.findIndex(g => g * spec.final * v / spec.wheelRadius * 30 / Math.PI < spec.redline - 600) + 1 || 6;
  return { c, track };
}

// (a) golden: frames, throttle, brake, steer, handbrake
const SCRIPT = [[90, 1, 0, 0], [60, 1, 0, .6], [40, .5, 0, -1], [30, 0, 0, .5], [45, 0, .5, .3], [20, .3, 0, -.4],
  [20, 1, 0, .8, true], [60, 1, 0, -.7], [30, .7, .4, .2], [200, 0, 1, 0], [60, 0, 1, -.5], [90, 1, 0, .2], [30, 0, 0, 0]];
const state = ({ spec, _p, ...s }) => s;
let compared = 0;
for (const id of ['gt', 'c5']) {
  assert.deepStrictEqual(now.CARS[id], old.CARS[id]);
  for (const road of ['tarmac', 'gravel']) for (const device of ['gamepad', 'keyboard']) for (const mode of ['rally', undefined]) {
    for (const [v, sensitivity, handling] of [[0, undefined], [20, 0, 'grip'], [30, 100, 'drift']]) {
      const a = spawn(old, id, road, v), b = spawn(now, id, road, v);
      let frame = 0;
      for (const [frames, throttle, brake, steer, handbrake = false] of SCRIPT) for (let i = 0; i < frames; i++, frame++) {
        const inp = { [device]: true, throttle, brake, steer, handbrake, brakeSensitivity: sensitivity };
        old.stepCar(a.c, inp, a.track, DT);
        now.stepCar(b.c, { ...inp, mode, handling }, b.track, DT);
        assert.deepStrictEqual(state(b.c), state(a.c), `${id} ${road} ${device} ${mode} v${v} frame ${frame}`);
        compared++;
      }
    }
  }
}
console.log(`golden: gt and c5 rally identical to 284a70c over ${compared} frames`);

// (b) Houston controller handling: peak body slip on a power-on turn
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
function peakSlip(id, handling, v) {
  const { c, track } = spawn(now, id, 'tarmac', v);
  let peak = 0;
  for (let i = 0; i < 240; i++) {
    now.stepCar(c, { mode: 'houston', handling, gamepad: true, throttle: 1, steer: .8 * Math.min(1, (i + 1) / 10) }, track, DT);
    const q = c.quat, h = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
    peak = Math.max(peak, Math.abs(wrap(Math.atan2(c.vel.x, c.vel.z) - h)) * 180 / Math.PI);
  }
  return peak;
}
for (const id of ['gt', 'c5', 'm4', 'svj']) for (const v of [8, 15, 22]) {
  const grip = peakSlip(id, 'grip', v), drift = peakSlip(id, 'drift', v);
  console.log(`slip ${id} from ${v} m/s: grip ${grip.toFixed(1)} deg, drift ${drift.toFixed(1)} deg`);
  assert(drift > 20 && drift > grip * 2, `${id} ${v} drift must slide far more than grip`);
  assert(grip < 20, `${id} ${v} grip must not slide`); // SVJ rotates freely from low speed
  assert.equal(peakSlip(id, undefined, v), grip, 'grip is the default');
  assert.equal(peakSlip(id, 'race', v), grip, 'anything but drift is grip');
}

// (c) Houston brake sensitivity changes the stopping distance
function stop(id, mode, brakeSensitivity, device) {
  const { c, track } = spawn(now, id, 'tarmac', 25);
  let i = 0;
  do now.stepCar(c, { mode, brakeSensitivity, [device]: true, brake: device === 'keyboard' ? 1 : .5 }, track, DT); while (c.speedKmh >= 1 && ++i < 600);
  assert(c.speedKmh < 1);
  return Math.hypot(c.pos.x, c.pos.z);
}
assert.equal(now.BRAKE_DEFAULT, 35);
assert.equal(now.C5_BRAKE_DEFAULT, now.BRAKE_DEFAULT);
for (const id of ['gt', 'c5', 'm4', 'svj']) for (const device of ['gamepad', 'keyboard']) {
  const [soft, mid, hard] = [0, now.BRAKE_DEFAULT, 100].map(s => stop(id, 'houston', s, device));
  console.log(`brake ${id} ${device} 90-0 km/h at sensitivity 0/35/100: ${soft.toFixed(1)} / ${mid.toFixed(1)} / ${hard.toFixed(1)} m`);
  assert(soft > mid + .3 && mid > hard + .3, `${id} ${device} sensitivity`);
}
console.log('mode split passed');
