// Ghost recorder / codec / sampler. Frame k is the car state at t = k/hz, 7 ints:
// x,y,z (cm), heading,pitch,roll (mrad, three.js YXZ euler), steer (0.01 rad). Pure JS, no three.js.
const F = 7;
function toEuler(q) {
  const m13 = 2 * (q.x * q.z + q.w * q.y), m23 = 2 * (q.y * q.z - q.w * q.x), m33 = 1 - 2 * (q.x * q.x + q.y * q.y);
  const m21 = 2 * (q.x * q.y + q.w * q.z), m22 = 1 - 2 * (q.x * q.x + q.z * q.z), x = Math.asin(-Math.max(-1, Math.min(1, m23)));
  return Math.abs(m23) < 0.9999999 ? [x, Math.atan2(m13, m33), Math.atan2(m21, m22)]
    : [x, Math.atan2(-2 * (q.x * q.z - q.w * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)), 0];
}
function fromEuler(x, y, z) {
  const c1 = Math.cos(x / 2), s1 = Math.sin(x / 2), c2 = Math.cos(y / 2), s2 = Math.sin(y / 2), c3 = Math.cos(z / 2), s3 = Math.sin(z / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 - s1 * s2 * c3, w: c1 * c2 * c3 + s1 * s2 * s3 };
}
const lerp = (a, b, t) => a + (b - a) * t;
function nlerp(a, b, t) {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  const q = { x: lerp(a.x, s * b.x, t), y: lerp(a.y, s * b.y, t), z: lerp(a.z, s * b.z, t), w: lerp(a.w, s * b.w, t) }, l = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

export function createRecorder(hz = 20) {
  const f = []; let n = 0, prev = null, id = '';
  const add = (p, q, st) => { const e = toEuler(q); f.push(Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(e[1] * 1000), Math.round(e[0] * 1000), Math.round(e[2] * 1000), Math.round(st * 100)); };
  return {
    push(t, car) { // call every sim step; frames are interpolated to exact k/hz times
      id = car.spec.id; const cur = { t, p: { ...car.pos }, q: { ...car.quat }, st: car.steerAngle };
      for (; n / hz <= t + 1e-6; n++) {
        const a = prev && t > prev.t ? Math.min(1, Math.max(0, (n / hz - prev.t) / (t - prev.t))) : 1;
        add(prev ? { x: lerp(prev.p.x, cur.p.x, a), y: lerp(prev.p.y, cur.p.y, a), z: lerp(prev.p.z, cur.p.z, a) } : cur.p, prev ? nlerp(prev.q, cur.q, a) : cur.q, lerp(prev ? prev.st : cur.st, cur.st, a));
      }
      prev = cur;
    },
    finish(totalTime) { return { v: 1, car: id, hz, time: totalTime, frames: Int32Array.from(f) }; },
  };
}

// codec: header JSON | base64 of bytes. Positions as 2nd differences, angles as 1st differences, steer raw;
// each int is one signed byte, or 0x80 + int16 LE, or 0x81 + int32 LE (teleports on reset).
export function encodeGhost(g) {
  const fr = g.frames, n = fr.length / F, bytes = [];
  const put = (v) => {
    if (v >= -127 && v <= 127) bytes.push(v & 255);
    else if (v >= -32768 && v <= 32767) bytes.push(0x80, v & 255, (v >> 8) & 255);
    else bytes.push(0x81, v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255);
  };
  for (let k = 1; k < n; k++) for (let j = 0; j < F; j++) {
    const c = fr[k * F + j], p = fr[(k - 1) * F + j];
    put(j < 3 ? c - p - (k > 1 ? p - fr[(k - 2) * F + j] : 0) : j < 6 ? c - p : c);
  }
  let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
  return JSON.stringify({ v: g.v, car: g.car, hz: g.hz, time: g.time, n, f0: Array.from(fr.subarray(0, F)) }) + '|' + btoa(s);
}
export function decodeGhost(str) {
  const i = str.indexOf('|'), h = JSON.parse(str.slice(0, i)), bin = atob(str.slice(i + 1)), fr = new Int32Array(h.n * F);
  fr.set(h.f0); let o = 0;
  const get = () => {
    const b = bin.charCodeAt(o++), c = (i) => bin.charCodeAt(o + i);
    if (b === 0x80) { o += 2; return ((c(-2) | (c(-1) << 8)) << 16) >> 16; }
    if (b === 0x81) { o += 4; return c(-4) | (c(-3) << 8) | (c(-2) << 16) | (c(-1) << 24); }
    return (b << 24) >> 24;
  };
  for (let k = 1; k < h.n; k++) for (let j = 0; j < F; j++) {
    const v = get(), p = fr[(k - 1) * F + j];
    fr[k * F + j] = j < 3 ? v + p + (k > 1 ? p - fr[(k - 2) * F + j] : 0) : j < 6 ? v + p : v;
  }
  return { v: h.v, car: h.car, hz: h.hz, time: h.time, frames: fr };
}

function pose(fr, k) { const o = k * F; return { p: [fr[o] / 100, fr[o + 1] / 100, fr[o + 2] / 100], q: fromEuler(fr[o + 4] / 1000, fr[o + 3] / 1000, fr[o + 5] / 1000), st: fr[o + 6] / 100 }; }
export function sampleGhost(g, t) {
  const n = g.frames.length / F, u = Math.min(Math.max(t * g.hz, 0), n - 1), i = Math.min(Math.floor(u), n - 1), j = Math.min(i + 1, n - 1), f = u - i;
  const a = pose(g.frames, i), b = pose(g.frames, j);
  return { pos: { x: lerp(a.p[0], b.p[0], f), y: lerp(a.p[1], b.p[1], f), z: lerp(a.p[2], b.p[2], f) }, quat: nlerp(a.q, b.q, f), steer: lerp(a.st, b.st, f) };
}
