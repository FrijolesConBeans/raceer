// Keyboard, touch and controller. drive(dt) gives the car's controls; menu() gives menu moves. Both also report one-shot buttons.
const HOLD = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost' };
const TAP = { KeyC: 'camera', KeyR: 'reset', Escape: 'pause', F3: 'fps', Enter: 'action', KeyM: 'map', Backspace: 'undo' };
const MENU = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back' };
const PAD_TAP = { 2: 'action', 3: 'camera', 8: 'reset', 9: 'pause', 12: 'map' }, DEAD = .07;
const ease = (from, to, rate, dt) => { const next = to + (from - to) * Math.exp(-rate * dt); return Math.abs(next - to) < .0005 ? to : next; };
const move = (v, to, rate, dt) => v < to ? Math.min(to, v + rate * dt) : Math.max(to, v - rate * dt);

export function createInput(target = window) {
  const touch = new Set();
  let connected = false, wheel = null; // wheel: steering from tilting the phone, or null
  const pressed = key => down[key] || touch.has(key);
  const born = performance.now(), down = {}, taps = new Set(), moves = new Set(); let was = {}, device = 'keyboard', steer = 0, thr = 0, brk = 0, held = 0, share = 1; // share: how far down the touch gas is, from sliding the thumb
  target.addEventListener('keydown', e => {
    if (HOLD[e.code]) { down[HOLD[e.code]] = true; device = 'keyboard'; }
    if (TAP[e.code] && !e.repeat) taps.add(TAP[e.code]);
    if (MENU[e.code] && (!e.repeat || !['ok', 'back'].includes(MENU[e.code]))) moves.add(MENU[e.code]);
    if (HOLD[e.code] || TAP[e.code] === 'fps') e.preventDefault();
  });
  target.addEventListener('keydown', e => { if (e.code === 'Equal' || e.code === 'NumpadAdd') down.near = true; if (e.code === 'Minus' || e.code === 'NumpadSubtract') down.far = true; });
  target.addEventListener('keyup', e => { if (e.code === 'Equal' || e.code === 'NumpadAdd') down.near = false; if (e.code === 'Minus' || e.code === 'NumpadSubtract') down.far = false; if (HOLD[e.code]) down[HOLD[e.code]] = false; });
  target.addEventListener('blur', () => { for (const k in down) down[k] = false; });
  const find = () => [...(navigator.getGamepads?.() || [])].find(g => g?.mapping === 'standard' && g.connected !== false);

  function pollPad(gp, dt) { // one-shot buttons and menu moves, with a repeat when a direction is held
    if (!gp) { was = {}; return; }
    const b = i => !!gp.buttons[i]?.pressed, [x = 0, y = 0] = gp.axes;
    const now = { ok: b(0), back: b(1), action: b(2), camera: b(3), reset: b(8), pause: b(9), map: b(12), up: b(12) || y < -.6, down: b(13) || y > .6, left: b(14) || x < -.65, right: b(15) || x > .65 };
    const dir = ['up', 'down', 'left', 'right'].find(k => now[k]); held = dir && was[dir] ? held + dt : 0;
    if (held > .42) { moves.add(dir); held -= .11; }
    if (performance.now() - born < 400) { was = now; return; } // still held from the page before (the launcher): not a press
    for (const k in now) if (now[k] && !was[k]) (Object.values(PAD_TAP).includes(k) ? taps : moves).add(k);
    if (Object.values(now).some(Boolean)) device = 'gamepad';
    was = now;
  }
  return {
    // Keep each input source independent. A lifted thumb must never release a held key.
    touch(key, on) { if (on) touch.add(key); else touch.delete(key); },
    gas(v) { share = Math.max(0, Math.min(1, v)); },
    tap(key) { taps.add(key); },
    tilt(v) { if (v === null && wheel !== null) steer = 0; wheel = v; },
    clearTouch() {
      share = 1; if (device === 'touch') steer = thr = brk = 0;
      touch.clear();
    },
    steering: 50, dead: DEAD, get device() { return device; },
    get connected() { return connected; }, pad: find,
    poll(dt) {
      const gp = find();
      if (connected && !gp && device === 'gamepad') steer = thr = brk = 0;
      connected = !!gp;
      pollPad(gp, dt);
      const out = { taps: new Set(taps), moves: new Set(moves) };
      taps.clear(); moves.clear();
      return out;
    },
    raw() { const gp = find(); return gp ? { x: gp.axes[0] || 0, gas: gp.buttons[7]?.value || 0, brake: gp.buttons[6]?.value || 0 } : { x: 0, gas: 0, brake: 0 }; }, // straight from the controller, for the recorder
    vr: null, // core/vr.js while a headset is on: its controllers drive
    boost() { return pressed('boost') || !!find()?.buttons[5]?.pressed || !!this.vr?.boost(); }, // nitrous: Shift, RB, the touch button or B in VR
    look() { // the right stick: looking around while driving. x + = right, y + = down
      const gp = find(), x = gp?.axes[2] || 0, y = gp?.axes[3] || 0, l = Math.hypot(x, y); if (l < .16) return { x: 0, y: 0 }; const k = Math.min(1, (l - .16) / .8) ** 1.5 / l; return { x: x * k, y: y * k };
    },
    stick() { // what is held right now, for moving over the big map
      const gp = find(), v = i => gp?.buttons[i]?.value || 0, a = i => { const x = gp?.axes[i] || 0; return Math.abs(x) < .14 ? 0 : x * Math.abs(x); }, x = a(0) || a(2), y = a(1) || a(3), zoom = v(7) - v(6);
      if (x || y || Math.abs(zoom) > .05) return { gamepad: true, x, y, zoom }; const k = n => pressed(n) ? 1 : 0; return { gamepad: false, x: k('right') - k('left'), y: k('down') - k('up'), zoom: k('near') - k('far') };
    },
    // direct (Houston): the car itself eases the wheel round, so nothing is smoothed here first. The stick and trigger arrive as they are.
    drive(dt, preferController = false, direct = false) { // called once per physics step
      const own = this.vr?.drive(); if (own) { device = 'gamepad'; return own; }
      const gp = find();
      if (touch.size || wheel !== null) device = 'touch';
      else if (gp) {
        const x = gp.axes[0] || 0, v = i => gp.buttons[i]?.value || 0, travel = Math.max(0, Math.min(1, (Math.abs(x) - this.dead) / (1 - this.dead)));
        const stick = Math.sign(x) * travel ** (1.95 - this.steering * .0095), gas = Math.max(0, (v(7) - .02) / .98), hand = !!gp.buttons[0]?.pressed;
        if (preferController || stick || v(7) > .05 || v(6) > .05) device = 'gamepad';
        if (device === 'gamepad') { steer = direct ? stick : ease(steer, stick, 24, dt); thr = direct ? gas : ease(thr, gas, gas > thr ? 17 : 26, dt); brk = v(6); return { gamepad: true, steer, throttle: thr, brake: brk, handbrake: hand }; }
      } else device = 'keyboard';
      const left = pressed('left'), right = pressed('right'), up = pressed('up'), brake = pressed('down');
      const t = (right ? 1 : 0) - (left ? 1 : 0);
      if (direct && t && Math.sign(steer) === -t) steer = 0; // the other arrow answers at once
      if (wheel !== null && !t) steer = ease(steer, wheel, 16, dt);
      else steer = move(steer, t, t && (!steer || Math.sign(t) === Math.sign(steer)) ? 1 / .12 : 1 / .06, dt);
      const push = touch.has('up') && !down.up && direct ? share : 1; thr = move(thr, up ? push : 0, up && push > thr ? direct ? 2.6 : 3.6 : 10, dt); brk = move(brk, brake ? 1 : 0, brake ? 9 : 14, dt);
      if (wheel !== null) return { gamepad: true, steer, throttle: thr, brake: brk, handbrake: !!pressed('hand') };
      return { keyboard: true, bothDirections: !!(left && right), steer, throttle: thr, brake: brk, handbrake: !!pressed('hand') };
    },
  };
}
