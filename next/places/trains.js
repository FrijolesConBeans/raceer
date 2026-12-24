// Freight trains as pure arithmetic: where every wagon is follows from the time alone, so the look, the gates and the collisions always agree.
import { hitCars } from '../drive/contact.js';
export const CAR = { loco: { L: 20, W: 3.1 }, box: { L: 16.6, W: 3 }, GAP: 1.2 };

// tracks: [[x, z], ...] each. Every track gets a train of its own, one coming, one going.
export function createTrains(tracks, { speed = 11.5, wagons = 22, every = 280 } = {}) {
  const lines = tracks.map((P, k) => { const s = [0]; for (let i = 1; i < P.length; i++) s[i] = s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return { P, s, length: s.at(-1), way: k % 2 ? -1 : 1, late: k * every * .47 }; });
  const train = Array.from({ length: wagons + 2 }, (_, i) => ({ kind: i < 2 ? 'loco' : ['tank', 'box', 'hopper', 'flat'][(i * 7 + (i >> 2)) % 4], ...(i < 2 ? CAR.loco : CAR.box) })); let tail = 0; for (const c of train) { c.back = tail + c.L / 2; tail += c.L + CAR.GAP; }
  function at(line, d) { const { P, s } = line; if (d <= 0 || d >= line.length) return null; let a = 0, b = s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= d) a = m; else b = m; } const l = s[b] - s[a], t = (d - s[a]) / l, dx = (P[b][0] - P[a][0]) / l, dz = (P[b][1] - P[a][1]) / l; return { x: P[a][0] + dx * l * t, z: P[a][1] + dz * l * t, dx, dz }; }
  const nose = (line, t) => ((t + line.late) % every + every) % every * speed; // metres the front has come since it set off
  // Every wagon on the map at time t: { track, kind, x, z, dx, dz (way it moves), L, W }
  let when = -1, then = []; function wagonsAt(t) { if (t === when) return then; when = t; const out = then = []; lines.forEach((line, track) => { const n = nose(line, t); for (const c of train) { const d = n - c.back, p = at(line, line.way > 0 ? d : line.length - d); if (p) out.push({ track, kind: c.kind, x: p.x, z: p.z, dx: p.dx * line.way, dz: p.dz * line.way, L: c.L, W: c.W }); } }); return out; }
  // A place where a street meets the tracks. down: the gates close `warn` seconds before the nose and open once the tail has passed.
  function crossing(x, z, street) {
    const spots = lines.map(line => { let best = 1e9, d = 0; for (let i = 1; i < line.P.length; i++) { const [ax, az] = line.P[i - 1], ex = line.P[i][0] - ax, ez = line.P[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), g = Math.hypot(x - ax - ex * u, z - az - ez * u); if (g < best) { best = g; d = line.s[i - 1] + (line.s[i] - line.s[i - 1]) * u; } } return { line, d: line.way > 0 ? d : line.length - d }; });
    return { x, z, street, down: (t, warn = 14) => spots.some(({ line, d }) => { const n = nose(line, t); return n > d - warn * speed && n - tail < d + 12; }) };
  }
  // A car against the trains. They weigh thousands of tons, so only the car moves. Returns how hard it was hit.
  function contain(car, t) { let hit = 0; for (const w of wagonsAt(t)) { if (Math.abs(w.x - car.pos.x) > 14 || Math.abs(w.z - car.pos.z) > 14) continue; const h = Math.atan2(w.dx, w.dz), body = { pos: { x: w.x, y: car.pos.y, z: w.z }, vel: { x: w.dx * speed, y: 0, z: w.dz * speed }, angVel: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, spec: { dims: [w.L, w.W], mass: 1e9, Iyy: 1e12 } }; const before = Math.hypot(car.vel.x, car.vel.z), k = hitCars(car, body); if (!k) continue; hit = Math.max(hit, k);
      // Thrown clear to its own side, not carried off down the line, and never faster than a shove from a train could make it.
      const l = (car.pos.x - w.x) * w.dz - (car.pos.z - w.z) * w.dx, s = Math.sign(l || 1), out = (car.vel.x * w.dz - car.vel.z * w.dx) * s; if (out < 5) { car.vel.x += w.dz * s * (5 - out); car.vel.z -= w.dx * s * (5 - out); } const now = Math.hypot(car.vel.x, car.vel.z), most = Math.max(before, speed * 1.2); if (now > most) { car.vel.x *= most / now; car.vel.z *= most / now; } car.angVel.y = Math.max(-4, Math.min(4, car.angVel.y)); } return hit; }
  return { lines, speed, every, length: tail, wagonsAt, crossing, contain };
}
