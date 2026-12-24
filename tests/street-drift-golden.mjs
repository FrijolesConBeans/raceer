// Houston style 'drift' must be the pre-change Houston drift handling (327b32a, handling 'drift') bit for bit.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as now from '../js/physics.js';

const src = execFileSync('git', ['show', '327b32a:js/physics.js'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const old = await import('data:text/javascript,' + encodeURIComponent(src));
const DT = 1 / 60;
const flat = (road) => ({ heightAt: () => 0, surfaceAt: () => road, obstacles: [] });
function spawn(sim, id, road, v) {
  const track = flat(road), spec = sim.CARS[id], c = sim.createCar(spec, { pos: { x: 0, y: .6, z: 0 }, heading: 0 });
  for (let i = 0; i < 90; i++) sim.stepCar(c, {}, track, DT);
  c.vel.z = v; for (const w of c.wheels) w.omega = v / spec.wheelRadius;
  c._g = spec.gears.findIndex(g => g * spec.final * v / spec.wheelRadius * 30 / Math.PI < spec.redline - 600) + 1 || 6;
  return { c, track };
}
const SCRIPT = [[90, 1, 0, 0], [60, 1, 0, .6], [40, .5, 0, -1], [30, 0, 0, .5], [45, 0, .5, .3], [20, .3, 0, -.4],
  [20, 1, 0, .8, true], [60, 1, 0, -.7], [30, .7, .4, .2], [200, 0, 1, 0], [60, 0, 1, -.5], [90, 1, 0, .2], [30, 0, 0, 0]];
const state = ({ spec, _p, ...s }) => s;
let compared = 0;
for (const id of ['gt', 'c5', 'm4', 'svj']) for (const road of ['tarmac', 'verge']) for (const device of ['gamepad', 'keyboard'])
  for (const [v, sensitivity] of [[0, undefined], [25, 100]]) {
    const a = spawn(old, id, road, v), b = spawn(now, id, road, v);
    let frame = 0;
    for (const [frames, throttle, brake, steer, handbrake = false] of SCRIPT) for (let i = 0; i < frames; i++, frame++) {
      const inp = { [device]: true, throttle, brake, steer, handbrake, brakeSensitivity: sensitivity, mode: 'houston' };
      old.stepCar(a.c, { ...inp, handling: 'drift' }, a.track, DT);
      now.stepCar(b.c, { ...inp, style: 'drift', assists: { tcs: false, stability: false, abs: false } }, b.track, DT);
      assert.deepStrictEqual(state(b.c), state(a.c), `${id} ${road} ${device} v${v} frame ${frame}`);
      compared++;
    }
  }
console.log(`golden: Houston style 'drift' identical to 327b32a handling 'drift' over ${compared} frames (gt, c5, m4, svj)`);
