// Your best run as a see-through car: record it, pack it small enough to keep in the browser, and ask where it was at any moment.
import { disk } from '../core/disk.js';
const HZ = 12, F = 8, Q = 4000; // frames a second; x, y, z in cm, then the rotation x, y, z, w and the steering in 1/4000
const lerp = (a, b, t) => a + (b - a) * t;

export function createRecorder(car) {
  const f = []; let n = 0, last = null, before = null; const now = (c, t) => ({ t, v: [c.pos.x * 100, c.pos.y * 100, c.pos.z * 100, ...['x', 'y', 'z', 'w'].map(k => c.quat[k] * Q), c.steerAngle * Q] });
  return {
    push(t, c) { // every physics step; t = time since the start
      const a = last, b = now(c, t); if (a && a.v.slice(3, 7).reduce((s, x, i) => s + x * b.v[3 + i], 0) < 0) for (let i = 3; i < 7; i++) b.v[i] *= -1; // the same rotation, without a sign jump
      for (; n / HZ <= t + 1e-6; n++) { const k = a && t > a.t ? Math.max(0, (n / HZ - a.t) / (t - a.t)) : 1; for (let i = 0; i < F; i++) f.push(Math.round(a ? lerp(a.v[i], b.v[i], k) : b.v[i])); } before = a; last = b;
    },
    finish(time) { if (before) { const k = (n / HZ - before.t) / (last.t - before.t || 1); for (let i = 0; i < F; i++) f.push(Math.round(lerp(before.v[i], last.v[i], k))); } return { car, time, frames: Int32Array.from(f) }; }, // one frame past the end, so the last moment is there too
  };
}

// Numbers are stored as the change since the last frame (positions: the change of that change), seven bits at a time.
export function encode(g) {
  const f = g.frames, n = f.length / F; let s = ''; const put = v => { v = v < 0 ? -v * 2 - 1 : v * 2; while (v > 127) { s += String.fromCharCode(v % 128 + 128); v = Math.floor(v / 128); } s += String.fromCharCode(v); };
  for (let k = 0; k < n; k++) for (let j = 0; j < F; j++) { const o = k * F + j, a = k ? f[o - F] : 0; put(f[o] - a - (j < 3 && k > 1 ? a - f[o - 2 * F] : 0)); } return [1, g.car, g.time, n, btoa(s)].join('|');
}
export function decode(text) { // null if it is damaged
  try {
    const [v, car, time, count, data] = text.split('|'), n = +count, s = atob(data), f = new Int32Array(n * F); if (v !== '1' || !(+time > 0) || !(n > 0)) return null; let i = 0;
    const get = () => { let x = 0, m = 1, b; do { b = s.charCodeAt(i++); if (Number.isNaN(b)) throw 0; x += (b & 127) * m; m *= 128; } while (b > 127); return x % 2 ? -(x + 1) / 2 : x / 2; };
    for (let k = 0; k < n; k++) for (let j = 0; j < F; j++) { const o = k * F + j, a = k ? f[o - F] : 0; f[o] = get() + a + (j < 3 && k > 1 ? a - f[o - 2 * F] : 0); } return { car, time: +time, frames: f };
  } catch { return null; }
}

export function sample(g, t) { // { pos, quat, steerAngle, speed (m/s), done }
  const f = g.frames, n = f.length / F, u = Math.min(Math.max(t * HZ, 0), n - 1), i = Math.min(Math.floor(u), Math.max(0, n - 2)), k = u - i, at = (d, j) => f[Math.min(n - 1, Math.max(0, i + d)) * F + j];
  const curve = j => { const p = at(-1, j), a = at(0, j), b = at(1, j), c = at(2, j); return (a + .5 * k * (b - p + k * (2 * p - 5 * a + 4 * b - c + k * (3 * (a - b) + c - p)))) / 100; }; // smooth through four frames
  // More than 15 m in one frame is a reset: hold still, don't swoop across.
  const jump = [0, 1, 2].some(j => Math.abs(at(1, j) - at(0, j)) > 1500), pos = [0, 1, 2].map(j => jump ? at(0, j) / 100 : curve(j)), q = [3, 4, 5, 6].map(j => lerp(at(0, j), at(1, j), jump ? 0 : k)), l = Math.hypot(...q) || 1;
  return { pos: { x: pos[0], y: pos[1], z: pos[2] }, quat: { x: q[0] / l, y: q[1] / l, z: q[2] / l, w: q[3] / l }, steerAngle: lerp(at(0, 7), at(1, 7), k) / Q, speed: jump ? 0 : Math.hypot(at(1, 0) - at(0, 0), at(1, 1) - at(0, 1), at(1, 2) - at(0, 2)) / 100 * HZ, done: t > g.time };
}

export function createGhosts(storage) { // one per route and car, kept apart from the save so a full disk only loses ghosts
  storage ??= disk;
  return { get(key) { try { return decode(storage.getItem('dusk.ghost.' + key)); } catch { return null; } }, set(key, g) { try { storage.setItem('dusk.ghost.' + key, encode(g)); return true; } catch { return false; } } };
}
