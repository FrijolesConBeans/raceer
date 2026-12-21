// Keyboard + gamepad input. read(dt) -> {throttle, brake, steer, handbrake, camera, reset, pause}
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hb' };
const EDGE = { KeyC: 'camera', KeyR: 'reset', Escape: 'pause' };
const DEAD = 0.12;

export function createInput(target = window) {
  const down = {}, edge = { camera: false, reset: false, pause: false };
  let steer = 0, thr = 0, brk = 0, pad = [false, false, false], device = 'keyboard';
  const onDown = (e) => {
    if (KEYS[e.code]) { down[KEYS[e.code]] = true; device = 'keyboard'; e.preventDefault && e.preventDefault(); }
    if (EDGE[e.code] && !e.repeat) { edge[EDGE[e.code]] = true; device = 'keyboard'; }
  };
  const onUp = (e) => { if (KEYS[e.code]) down[KEYS[e.code]] = false; };
  const clear = () => { for (const k in down) down[k] = false; };
  target.addEventListener('keydown', onDown); target.addEventListener('keyup', onUp); target.addEventListener('blur', clear);
  const approach = (v, to, rate, dt) => (v < to ? Math.min(to, v + rate * dt) : Math.max(to, v - rate * dt));

  const api = {
    get device() { return device; },
    read(dt) {
      const gp = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.mapping === 'standard') : null;
      const out = { throttle: 0, brake: 0, steer: 0, handbrake: false, camera: edge.camera, reset: edge.reset, pause: edge.pause };
      edge.camera = edge.reset = edge.pause = false;
      let usePad = false;
      if (gp) {
        const x = gp.axes[0] || 0, b = (i) => (gp.buttons[i] ? gp.buttons[i].value : 0), a = Math.abs(x);
        const gs = a < DEAD ? 0 : Math.sign(x) * Math.pow((a - DEAD) / (1 - DEAD), 1.4);
        const p = [gp.buttons[3] && gp.buttons[3].pressed, gp.buttons[8] && gp.buttons[8].pressed, gp.buttons[9] && gp.buttons[9].pressed];
        if (p[0] && !pad[0]) out.camera = true; if (p[1] && !pad[1]) out.reset = true; if (p[2] && !pad[2]) out.pause = true;
        pad = p;
        if (gs || b(7) > 0.05 || b(6) > 0.05 || (gp.buttons[0] && gp.buttons[0].pressed)) { device = 'gamepad'; usePad = true; }
        if (device === 'gamepad') { out.steer = gs; out.throttle = b(7); out.brake = b(6); out.handbrake = !!(gp.buttons[0] && gp.buttons[0].pressed); usePad = true; }
      }
      if (!usePad) { // keyboard: steering ramps ~0.12 s to full, returns to centre faster; throttle/brake soft-ramp
        const t = (down.right ? 1 : 0) - (down.left ? 1 : 0);
        steer = t && (steer === 0 || Math.sign(t) === Math.sign(steer)) ? approach(steer, t, 1 / 0.12, dt) : approach(steer, t, 1 / 0.06, dt);
        thr = approach(thr, down.up ? 1 : 0, down.up ? 3.6 : 10, dt); brk = approach(brk, down.down ? 1 : 0, down.down ? 9 : 14, dt);
        out.keyboard = true;
        out.bothDirections = !!(down.right && down.left);
        out.steer = steer; out.throttle = thr; out.brake = brk; out.handbrake = !!down.hb;
      }
      return out;
    },
    dispose() { target.removeEventListener('keydown', onDown); target.removeEventListener('keyup', onUp); target.removeEventListener('blur', clear); },
  };
  return api;
}
