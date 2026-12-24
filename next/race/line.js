// The racing line for any Place: the gentlest curve that fits on the road, out-in-out, using its full width. Then how fast a car can take it.
import { SURFACES, FEELS, specIn } from '../drive/index.js';
const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// All at once, remembered per place; or a little at a time, for while somebody is driving: for (const _ of tracing(...)).
const known = new WeakMap(); export function racingLine(place, loop, margin) { let L = margin === undefined && known.get(place); if (L && L.loop === loop) return L; const g = tracing(place, loop, margin); let r; do r = g.next(); while (!r.done); if (margin === undefined) known.set(place, r.value); return r.value; }
export function* tracing(place, loop, margin = 1.35) { // margin: from the middle of the car to the road's edge
  const P = place.centerline, M = loop ? P.length - 1 : P.length, id = i => loop ? ((i % M) + M) % M : clamp(i, 0, M - 1), wide = i => P[i].halfWidth || place.halfWidth;
  const near = (x, z, i, reach) => { let best = 1e9, X = 0, Z = 0, at = i; for (let j = i - reach; j < i + reach; j++) { if (!loop && (j < 0 || j > M - 2)) continue; const n = id(j), a = P[n], b = P[n + 1] || P[id(n + 1)], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), u = a.x + dx * t, v = a.z + dz * t, d = (x - u) ** 2 + (z - v) ** 2; if (d < best) { best = d; X = u; Z = v; at = j; } } return { X, Z, i: id(at), c: at, d: Math.sqrt(best) }; };
  const fits = (n, x, z, m) => n.d <= Math.max(.3, wide(n.i) - m) || (place.onRoad && n.d < wide(n.i) + 1 && place.onRoad(x, z, m)); // near() only looks at this part of the road, so a parallel stretch is never mistaken for it
  // Relax a bending strip, coarse steps first, pushing it back onto the road after every move. c = which bit of road a point belongs to.
  let x = P.slice(0, M).map(p => p.x), z = P.slice(0, M).map(p => p.z), c = x.map((_, i) => i);
  for (const [gap, rounds] of [[16, 100], [8, 200], [4, 300], [2, 300], [2, 100]]) {
    const X = loop ? [...x, x[0]] : x, Z = loop ? [...z, z[0]] : z, C = loop ? [...c, c[0] + M] : c, S = [0]; for (let i = 1; i < X.length; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    const n = Math.round(S.at(-1) / gap) + !loop, w = i => loop ? ((i % n) + n) % n : clamp(i, 0, n - 1); x = []; z = []; c = []; // evenly spaced again
    for (let i = 0, j = 0; i < n; i++) { const s = S.at(-1) * i / (n - !loop); while (j < S.length - 2 && S[j + 1] < s) j++; const k = (s - S[j]) / (S[j + 1] - S[j] || 1); x[i] = X[j] + (X[j + 1] - X[j]) * k; z[i] = Z[j] + (Z[j + 1] - Z[j]) * k; c[i] = Math.round(C[j] + (C[j + 1] - C[j]) * k); }
    for (let r = 0; r < rounds; r++, yield) for (let i = loop ? 0 : 2; i < (loop ? n : n - 2); i++) {
      const a = w(i - 1), b = w(i + 1), e = w(i - 2), f = w(i + 2); let X = x[i] + 1.6 * ((4 * (x[a] + x[b]) - x[e] - x[f]) / 6 - x[i]), Z = z[i] + 1.6 * ((4 * (z[a] + z[b]) - z[e] - z[f]) / 6 - z[i]);
      const q = near(X, Z, c[i], 3); if (!fits(q, X, Z, margin)) { const room = Math.max(.3, wide(q.i) - margin) / Math.max(q.d, .01); if (room < 1) { X = q.X + (X - q.X) * room; Z = q.Z + (Z - q.Z) * room; } } x[i] = X; z[i] = Z; c[i] = q.c;
    }
  }
  const n = x.length, w = i => loop ? ((i % n) + n) % n : clamp(i, 0, n - 1), L = { n, w, loop, x, z, dx: [], dz: [], s: [0], k: [], left: [], right: [], mu: [], crest: [], place };
  for (let i = 0; i < n; i++) {
    if (i % 24 === 0) yield; const a = w(i - 1), b = w(i + 1), l = Math.hypot(x[b] - x[a], z[b] - z[a]) || 1; L.dx[i] = (x[b] - x[a]) / l; L.dz[i] = (z[b] - z[a]) / l; if (i) L.s[i] = L.s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
    const g = 3, p = w(i - g), q = w(i + g), y = j => place.heightAt(x[j], z[j]), r = Math.max(1, Math.hypot(x[q] - x[i], z[q] - z[i])); L.crest[i] = !loop && (i < 4 || i > n - 5) ? 0 : Math.max(0, (2 * y(i) - y(p) - y(q)) / (r * r)); L.mu[i] = (SURFACES[place.surfaceAt(x[i], z[i])] || SURFACES.gravel).mu;
    for (const [side, key] of [[1, 'left'], [-1, 'right']]) { let m = 0; for (; m < 9; m += .3) { const X = x[i] + L.dz[i] * side * (m + .3), Z = z[i] - L.dx[i] * side * (m + .3); if (!fits(near(X, Z, c[i], 4), X, Z, 1.25)) break; } L[key][i] = m; } // room to pass
  }
  L.length = L.s[n - 1] + (loop ? Math.hypot(x[0] - x[n - 1], z[0] - z[n - 1]) : 0);
  const turn = i => { const a = w(i - 2), b = w(i + 2); return { t: Math.asin(clamp(L.dz[a] * L.dx[b] - L.dx[a] * L.dz[b], -1, 1)), l: Math.max(.5, (L.s[b] - L.s[a] + L.length) % L.length) }; }; for (let i = 0; i < n; i++) { const q = turn(i); L.k[i] = !loop && (i < 4 || i > n - 5) ? 0 : q.t / q.l; } // + = left
  return L;
}

// Speeds along the line for one car. nerve: share of the tyres' grip it dares to use.
export const cornerGrip = (spec, feel, mu = 1) => specIn(spec, feel).mu[0] * (FEELS[feel] || FEELS.rally).grip[0] * mu * .97 * G; // what full stick asks for, m/s2
export function speedPlan(L, spec, feel, share) {
  const nerve = share * (L.mu.some(m => m < .8) ? .93 : 1); // more in hand where the road is loose
  const v = L.k.map((_, i) => { let k = 1e-4; for (let j = -2; j < 3; j++) k = Math.max(k, Math.abs(L.k[L.w(i + j)])); return Math.min(75, (1 - .16 * clamp((k - .04) / .1, 0, 1)) * Math.sqrt(nerve * cornerGrip(spec, feel, L.mu[i]) / (k + nerve * cornerGrip(spec, feel, L.mu[i]) / G * L.crest[i])), Math.sqrt(.55 * G / Math.max(L.crest[i], 1e-5))); }); // hairpins and street corners need a little in hand to turn in
  for (let pass = 0; pass < (L.loop ? 2 : 1); pass++) for (let i = L.n - 1 - !L.loop; i >= 0; i--) { const j = L.w(i + 1), a = nerve * cornerGrip(spec, feel, L.mu[i]), side = Math.min(1, v[j] ** 2 * Math.abs(L.k[i]) / a), step = Math.hypot(L.x[j] - L.x[i], L.z[j] - L.z[i]); v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * step * a * .85 * Math.max(.25, Math.sqrt(1 - side * side)))); } // braking and turning share the grip
  return v;
}
// Where a car is on the line: { i, s, lat }, lat + = left of it. memo carries on from last time, so crossing roads can't confuse it.
export function locate(L, p, memo) {
  let best = 1e9, i = 0; const see = j => { j = L.w(j); const d = (p.x - L.x[j]) ** 2 + (p.z - L.z[j]) ** 2; if (d < best) { best = d; i = j; } }; if (memo) for (let j = memo.i - 12; j <= memo.i + 25; j++) see(j); if (!memo || best > 900) for (let j = 0; j < L.n; j++) see(j);
  const ex = p.x - L.x[i], ez = p.z - L.z[i]; return { i, s: L.s[i] + ex * L.dx[i] + ez * L.dz[i], lat: ex * L.dz[i] - ez * L.dx[i] };
}
// A quick guess at the time from a standing start, without driving it: used to balance prices and to say who should win. Within a few percent of the real thing.
export function estimate(L, spec, feel, nerve, laps = 1) {
  const v = speedPlan(L, spec, feel, nerve), F = FEELS[feel] || FEELS.rally, R = spec.wheelRadius, top = spec.redline * Math.PI / 30; let V = 0, t = 0;
  for (let lap = 0; lap < laps; lap++) for (let i = 0; i < L.n - !L.loop; i++) {
    const j = L.w(i + 1), ds = Math.hypot(L.x[j] - L.x[i], L.z[j] - L.z[i]), g = spec.gears.find(q => V / R * q * spec.final < top) || spec.gears.at(-1), rpm = Math.max(3500, V / R * g * spec.final * 30 / Math.PI); let n = 0; while (n < spec.rpm.length - 2 && rpm > spec.rpm[n + 1]) n++;
    const torque = spec.torque * (spec.tq[n] + (spec.tq[n + 1] - spec.tq[n]) * clamp((rpm - spec.rpm[n]) / (spec.rpm[n + 1] - spec.rpm[n]), 0, 1)) * F.power, push = Math.min(torque * g * spec.final * spec.eff / R, spec.mu[1] * F.grip[1] * L.mu[i] * spec.mass * G * (1 - spec.wf + .12 + spec.front * .4) * .9), a = (push - .6 * spec.cdA * V * V) / spec.mass - .2;
    const next = Math.min(v[j], Math.sqrt(Math.max(1, V * V + 2 * a * ds))); t += ds / Math.max(.5 * (V + next), 1.5); V = next;
  }
  return t;
}
