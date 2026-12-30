// Driving in a headset (tools/vr-lab.mjs): somebody with slow, shaking hands gets round Houston without spinning in Realistic, and used to spin all the time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drive } from '../tools/vr-lab.mjs';
import { PLACES } from '../tools/medals.mjs';
import { houstonCar } from '../drive/houston.js';
import { HELP, mode, steer, gas, LOCK } from '../core/vr-steer.js';
test('Realistic does not spin in Houston', () => {
  const road = PLACES.find(p => p.id === 'houston'), go = (kind, help) => ['gt', 'mustang'].reduce((n, c) => n + drive(road, houstonCar(c), 'houston', kind, help, { secs: 60 }).spins, 0);
  assert.equal(go('real', HELP), 0); assert(go('quick', { abs: true }) > 0, 'the test driver can spin a car');
});
test('the wheel: a trembling hand steers nothing, full turn is full steering, and Like on screen is as it was', () => {
  assert.equal(steer(.015, 60, 'real'), 0); let s = 0; for (let i = 0; i < 60; i++) s = steer(LOCK.real(120) + .1, 120, 'real', s); assert(s > .99); assert(LOCK.real(0) > LOCK.real(120));
  assert.equal(steer(1.3, 60, 'quick'), .5); assert.equal(gas(.5, 'quick'), .5); assert(gas(.5, 'real') < .4 && gas(1, 'real') === 1); assert.equal(mode({}), 'real'); assert.equal(mode({ vrDrive: 'game' }), 'quick');
});
