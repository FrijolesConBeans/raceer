import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPhone } from '../core/phone.js';
import { createInput } from '../core/input.js';
import { createSave } from '../core/save.js';
import { createTilt, steerFrom, wheelAngle } from '../core/tilt.js';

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

test('tilting the phone steers the same way in every rotation and however far it leans back', () => {
  // Hold it like a wheel: screen facing the driver, leaning back by lean, turned clockwise by turn, in a screen rotation. Work out what the sensors would say.
  const rad = Math.PI / 180, hold = (turn, lean, screen) => {
    const t = turn * rad, l = lean * rad, up = [-Math.sin(t) * Math.cos(l), Math.cos(t) * Math.cos(l), Math.sin(l)], a = screen * rad; // "up" along the screen's right, top and front
    const x = up[0] * Math.cos(a) + up[1] * Math.sin(a), y = -up[0] * Math.sin(a) + up[1] * Math.cos(a), z = up[2]; // and along the phone's own edges
    const beta = Math.asin(y), gamma = Math.atan2(-x, z); return [beta / rad, gamma / rad, screen];
  };
  for (const screen of [0, 90, 180, 270, -90]) for (const lean of [5, 30, 60]) {
    assert.ok(Math.abs(wheelAngle(...hold(0, lean, screen))) < .01);
    const right = wheelAngle(...hold(20, lean, screen)); assert.ok(lean < 45 ? Math.abs(right - 20) < .1 : right > 13 && right < 20, `right ${screen} ${lean} ${right}`);
    assert.ok(Math.abs(wheelAngle(...hold(20, lean, screen)) + wheelAngle(...hold(-20, lean, screen))) < .01);
  }
  assert.ok(Math.abs(wheelAngle(...hold(20, 0.01, 90)) - 20) < .1);
  assert.equal(steerFrom(1), 0); assert.equal(steerFrom(30), 1); assert.equal(steerFrom(-60), -1);
  assert.ok(steerFrom(12) > .25 && steerFrom(12) < .5 && steerFrom(12, 100) > steerFrom(12, 0));
});

test('tilt steers smoothly with the pedals, can be centered, and lets go when it is switched off', () => {
  const input = createInput(new EventTarget()), drive = n => { let o; for (let i = 0; i < n; i++) o = input.drive(1 / 60); return o; };
  input.tilt(.4); input.touch('up', true); const o = drive(60);
  assert.ok(o.gamepad && Math.abs(o.steer - .4) < .01 && o.throttle === 1);
  input.clearTouch(); assert.equal(drive(1).throttle, 0); input.tilt(null); assert.equal(drive(1).steer, 0);
  const phone = Object.assign(new EventTarget(), { orientation: 90 }), tilt = createTilt(phone), send = (beta, gamma) => phone.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }));
  assert.equal(tilt.steer(50), null); send(null, null); assert.equal(tilt.steer(50), null);
  send(-15, -60); const right = tilt.steer(50); assert.ok(Math.abs(right) > .3); tilt.center(); assert.equal(Math.abs(tilt.steer(50)), 0);
});

test('an iPhone is asked for its sensors on a tap, once, and again after a failed try', async () => {
  let n = 0, answer = () => Promise.reject(new Error('no tap')); const phone = Object.assign(new EventTarget(), { DeviceOrientationEvent: { requestPermission: () => (n++, answer()) } }), tilt = createTilt(phone), rest = () => new Promise(r => setTimeout(r));
  tilt.ask(); await rest(); answer = () => Promise.resolve('granted'); tilt.ask(); await rest(); tilt.ask(); await rest(); assert.equal(n, 2); assert.equal(tilt.denied, false);
});
