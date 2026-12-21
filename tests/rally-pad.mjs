import assert from 'node:assert/strict';
import * as sim from '../js/physics.js';

// 350Z on a controller: rear-drive rally handling. Power slides, lift-off oversteer and catchable slides.
function run(pattern, v, road, id = 'gt') {
  const track = { heightAt: () => 0, surfaceAt: () => road, obstacles: [] }, spec = sim.CARS[id];
  const c = sim.createCar(spec, { pos: { x: 0, y: .6, z: 0 }, heading: 0 });
  for (let i = 0; i < 90; i++) sim.stepCar(c, {}, track, 1 / 60);
  c.vel.z = v; for (const w of c.wheels) w.omega = v / spec.wheelRadius;
  c._g = spec.gears.findIndex(g => g * spec.final * v / spec.wheelRadius * 30 / Math.PI < spec.redline - 600) + 1 || 6;
  const out = [];
  for (const [frames, steer, throttle, handbrake = false] of pattern) for (let i = 0; i < frames; i++) {
    const st = typeof steer === 'function' ? steer(out.at(-1) || { slip: 0 }) : steer;
    sim.stepCar(c, { gamepad: true, steer: st, throttle, brake: 0, handbrake }, track, 1 / 60);
    const q = c.quat, h = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)), d = Math.atan2(c.vel.x, c.vel.z) - h;
    out.push({ slip: Math.atan2(Math.sin(d), Math.cos(d)) * 57.3, yaw: -c.angVel.y * 57.3 });
  }
  return out;
}
// A player who unwinds opposite lock as the slide closes.
const driver = s => -Math.max(-1, Math.min(1, s.slip / 20));
let n = 0;
for (const id of ['gt', 'c5']) for (const road of ['gravel', 'tarmac']) {
  assert(Math.abs(run([[180, 0, 1]], 8, road, id).at(-1).slip) < 3, road + ' straight launch');
  for (const v of [12, 15, 20, 25, 30]) {
    const entry = run([[240, .6, 1]], v, road, id);
    // Tall gears on tarmac at 108 km/h hold traction, as a real rear-drive car does.
    if (road === 'gravel' || v < 30) assert(Math.max(...entry.map(s => s.slip)) > 25, `${id} ${road} ${v} power oversteer`);
    for (const [angle, thr] of [[25, .3], [25, .6], [40, 0], [40, .3]]) {
      const f = entry.findIndex(s => Math.abs(s.slip) > angle);
      if (f < 0) continue;
      const end = run([[f, .6, 1], [180, driver, thr]], v, road, id).at(-1);
      assert(Math.abs(end.slip) < 8, JSON.stringify({ id, road, v, angle, thr, end }));
      n++;
    }
  }
}
for (const id of ['gt', 'c5']) {
  const lift = run([[120, .35, .35], [40, .35, 0]], 20, 'gravel', id);
  assert(lift.at(-1).yaw > lift[119].yaw + 2, id + ' lift-off oversteer');
  assert(Math.max(...run([[30, .6, 0, true], [60, .6, 0]], 15, 'gravel', id).map(s => s.slip)) > 20, id + ' handbrake turn');
}
console.log(n, '350Z and C5 pad slide catches passed');
