import assert from 'node:assert/strict';
import { CARS, createCar, stepCar } from '../js/physics.js';

// Flat tarmac: measure the driven path, not just rotation of the body.
const track = { heightAt: () => 0, surfaceAt: () => 'tarmac', obstacles: [] };
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
function run(speed, steer, throttle, gamepad) {
  const c = createCar(CARS.svj, { pos: { x: 0, y: .6, z: 0 }, heading: 0 });
  const dt = 1 / 60;
  for (let i = 0; i < 90; i++) stepCar(c, {}, track, dt);
  c.vel.z = speed;
  for (const w of c.wheels) w.omega = speed / c.spec.wheelRadius;
  c._g = c.spec.gears.findIndex(g => g * c.spec.final * speed / c.spec.wheelRadius * 30 / Math.PI < c.spec.redline - 600) + 1 || 6;
  let length = 0, turn = 0, prev = 0, slip = 0, averageSpeed = 0;
  for (let i = 0; i < 120; i++) {
    stepCar(c, { mode: 'houston', steer, throttle, gamepad, keyboard: !gamepad }, track, dt);
    const q = c.quat, heading = Math.atan2(2 * (q.w*q.y + q.x*q.z), 1 - 2 * (q.x*q.x + q.y*q.y));
    const course = Math.atan2(c.vel.x, c.vel.z), v = Math.hypot(c.vel.x, c.vel.z);
    slip = Math.max(slip, Math.abs(wrap(course-heading)));
    if (i >= 20) {
      length += v*dt;
      turn += wrap(course-prev);
      averageSpeed += v/100;
    }
    prev = course;
  }
  return { radius: length / Math.abs(turn), turn, slip, averageSpeed };
}

for (const gamepad of [true, false]) {
  for (const sign of [-1, 1]) {
    const low = run(5, sign*.5, .2, gamepad); // street physics: the SVJ really accelerates at .65, so turn at a steady low speed
    assert(low.radius < 15.2, 'tight low-speed turn');
    const middle = run(17, sign, .15, gamepad);
    assert(middle.radius < (gamepad ? 32 : 28), 'less medium-speed understeer');
    assert(middle.averageSpeed > 15, 'tighter line without artificially slowing to a stop'); // tyre scrub at full lock slows it a little
    const high = run(35, sign, .65, gamepad);
    assert(high.radius < 140, 'tighter fast corner');
    assert(high.slip < .25, 'stable fast corner without spinning');
    assert(Math.sign(middle.turn) === -sign, 'turns the correct way');
  }
  const straight = run(25, 0, .65, gamepad);
  assert(Math.abs(straight.turn) < .001 && straight.slip < .001, 'straight-line stability');
}
console.log('SVJ tighter steering and stability passed (keyboard and controller)');
