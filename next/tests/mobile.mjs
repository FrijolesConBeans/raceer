import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPhone } from '../core/phone.js';
import { createInput } from '../core/input.js';
import { createSave } from '../core/save.js';

test('phone detection works in both orientations and excludes tablets and desktop touchscreens', () => {
  const phone = (userAgent, width, height, maxTouchPoints = 5) =>
    isPhone({ userAgent, maxTouchPoints }, { width, height }, true);
  assert.ok(phone('iPhone', 390, 844));
  assert.ok(phone('Android 15; Mobile', 844, 390));
  assert.ok(phone('Mobile', 412, 900));
  assert.ok(!phone('iPad', 768, 1024));
  assert.ok(!phone('Macintosh', 1024, 768));
  assert.ok(!phone('Android', 600, 960));
  assert.ok(!phone('Windows NT', 400, 820));
  assert.ok(!phone('Mobile', 390, 844, 0));
});

test('mobile starts off, persists across games and can be switched off', () => {
  let value = null;
  const disk = { getItem: () => value, setItem: (_, v) => { value = v; } };
  const first = createSave(disk);
  assert.equal(first.settings.mobile, 'off');
  first.set('mobile', 'touch');
  const second = createSave(disk);
  assert.equal(second.settings.mobile, 'touch');
  second.set('mobile', 'controller');
  assert.equal(createSave(disk).settings.mobile, 'controller');
  second.set('mobile', 'off');
  assert.equal(createSave(disk).settings.mobile, 'off');
});

test('touch can steer and accelerate together, release independently and clear when interrupted', () => {
  const target = new EventTarget(), input = createInput(target);
  const drive = () => input.drive(1 / 60);
  input.touch('left', true); input.touch('up', true);
  for (let i = 0; i < 20; i++) drive();
  assert.equal(drive().steer, -1);
  assert.equal(drive().throttle, 1);
  input.touch('left', false); input.touch('hand', true);
  for (let i = 0; i < 6; i++) drive();
  assert.equal(drive().steer, 0);
  assert.equal(drive().throttle, 1);
  assert.equal(drive().handbrake, true);
  input.clearTouch();
  assert.equal(drive().throttle, 0);
  assert.equal(drive().handbrake, false);
  input.touch('right', true); input.touch('down', true);
  assert.ok(drive().steer > 0 && drive().brake > 0);
  input.clearTouch();
  assert.equal(drive().brake, 0);
  input.tap('camera');
  assert.ok(input.poll(.01).taps.has('camera'));
  assert.equal(input.poll(.01).taps.size, 0);
  target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
  input.touch('up', true); input.touch('up', false);
  assert.ok(drive().throttle > 0);
});

test('a phone controller uses the analog inputs and releases them on disconnect', t => {
  const pad = { mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const old = Object.getOwnPropertyDescriptor(navigator, 'getGamepads');
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [null, pad] });
  t.after(() => { if (old) Object.defineProperty(navigator, 'getGamepads', old); else delete navigator.getGamepads; });
  const input = createInput(new EventTarget());
  const drive = () => input.drive(1 / 60, true);
  input.poll(1 / 60);
  assert.ok(input.connected && drive().gamepad);
  pad.axes[0] = .65;
  pad.buttons[7].value = .75;
  pad.buttons[0].pressed = true;
  const held = drive();
  assert.ok(held.steer > 0 && held.steer < 1 && held.throttle > 0 && held.throttle < 1 && held.handbrake);
  pad.connected = false;
  input.poll(1 / 60);
  assert.equal(input.connected, false);
  assert.equal(drive().throttle, 0);
  assert.equal(drive().steer, 0);
  pad.connected = true;
  input.poll(1 / 60);
  assert.ok(input.connected && drive().gamepad);
});
