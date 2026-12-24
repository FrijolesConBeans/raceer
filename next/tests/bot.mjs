// A careful driver for tests: follows the middle of the road at a speed the surface can hold.
import { createCar, step, SURFACES } from '../drive/index.js';
import { headingOf } from '../drive/contact.js';
export const DT = 1 / 60;
export function plan(place, spec, nerve = .7) {
  const P = place.centerline, N = P.length, mu = P.map(p => spec.mu[0] * SURFACES[place.surfaceAt(p.x, p.z)].mu * 9.81 * nerve);
  const v = P.map((p, i) => { const a = P[Math.max(0, i - 4)], b = P[Math.min(N - 1, i + 4)], turn = Math.abs(Math.asin(Math.max(-1, Math.min(1, a.dirZ * b.dirX - a.dirX * b.dirZ)))); return Math.min(62, Math.sqrt(mu[i] * (b.s - a.s) / Math.max(turn, 1e-4))); });
  for (let i = N - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * mu[i] * .75 * (P[i + 1].s - P[i].s))); return { v, mu };
}
export function drive(place, spec, { feel = 'rally', nerve, limit = 400, each } = {}) {
  const { v, mu } = plan(place, spec, nerve), car = createCar(spec, place.start), P = place.centerline; let s = 0, t = 0, cp = 0, hits = 0, slow = 0, worst = 0, off = 0; const splits = [];
  for (let i = 0; i < 60; i++) step(car, { handbrake: true }, place, DT);
  for (s = place.nearest(car.pos.x, car.pos.z).s; t < limit; t += DT) {
    const n = place.nearest(car.pos.x, car.pos.z), V = car.speedKmh / 3.6; s = car.s = place.advance(s, n); while (cp < place.checkpoints.length && s >= place.checkpoints[cp].s) { splits.push(t); cp++; }
    if (cp === place.checkpoints.length) return { t, splits, hits, worst, off, car };
    const look = 5 + V * .45, aim = P[Math.min(P.length - 1, n.i + Math.round(look / 2))], h = headingOf(car.quat), dx = aim.x - car.pos.x, dz = aim.z - car.pos.z, side = dx * Math.cos(h) - dz * Math.sin(h), k = 2 * side / (dx * dx + dz * dz) - n.lateral / (400 + V * V), want = v[Math.min(P.length - 1, n.i + 2)];
    step(car, { gamepad: true, feel, assists: { tcs: true, abs: true }, steer: Math.max(-1, Math.min(1, -k * Math.max(V, 6) ** 2 / (mu[n.i] / (nerve || .7)))), throttle: Math.max(0, Math.min(1, (want - V) * .5 + .15)), brake: Math.max(0, Math.min(1, (V - want - .5) * .25)) }, place, DT);
    const hit = place.contain(car) || 0; if (hit > 1) hits++; worst = Math.max(worst, hit); if (n.dist > place.halfWidth) off += DT; slow = V < 2 ? slow + DT : 0; each?.(car, n, t); if (slow > 6) return { stuck: s, t, hits };
  }
  return { stuck: s, t, hits };
}
