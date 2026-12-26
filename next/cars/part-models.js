// The parts you can't see on a car, as models for the shop: engine, turbo, camshafts, gearbox, nitrous, brakes, suspension, differential
// and what "weight" takes out. partModel(key, tier) gives a mesh about half a metre across, standing on y = 0 in the middle. Each tier looks better.
import * as T from 'three';
import { Solid, box, loft, rod, shade } from './custom-parts.js';

const IRON = shade('#5c6066', 0.62, 0.55),
  ALU = shade('#c4cace', 0.32, 0.95),
  POLISH = shade('#e4e8eb', 0.1, 1),
  DARK = shade('#121417', 0.6, 0.3),
  RUBBER = shade('#0c0d0f', 0.85, 0),
  CARBON = shade('#1b1d21', 0.28, 0.25),
  GOLD = shade('#c89a3a', 0.24, 0.95),
  HOT = shade('#7c5a48', 0.45, 0.8);
const TIER = [shade('#43474d', 0.55, 0.5), shade('#a3140f', 0.35, 0.2), shade('#1550c8', 0.3, 0.3), GOLD]; // stock, street, sport, race
const metal = t => [IRON, ALU, ALU, POLISH][t];
const mix = (a, b, t) => a + (b - a) * t,
  TAU = Math.PI * 2,
  every = (n, f) => { for (let i = 0; i < n; i++) f((i / n) * TAU, i); };

// A turned shape: profile = [radius, distance along the axis], from one end to the other.
function turned(profile, axis = 'z', [x, y, z] = [0, 0, 0], n = 28) {
  const rings = profile.map(([r, d]) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU,
        p = Math.cos(a) * Math.max(r, 1e-4),
        q = Math.sin(a) * Math.max(r, 1e-4);
      return axis === 'z' ? [x + p, y + q, z + d] : axis === 'x' ? [x + d, y + p, z + q] : [x + q, y + d, z + p];
    }),
  );
  return profile.at(-1)[1] >= profile[0][1] ? loft(rings) : loft(rings.reverse());
}
// A pipe along points.
function pipe(points, r, n = 12) {
  const c = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))),
    steps = points.length * 5,
    F = c.computeFrenetFrames(steps);
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const p = c.getPointAt(i / steps),
      q = typeof r === 'function' ? r(i / steps) : r;
    return Array.from({ length: n }, (_, k) => {
      const a = (k / n) * TAU,
        s = F.normals[i].clone().multiplyScalar(Math.cos(a) * q).addScaledVector(F.binormals[i], Math.sin(a) * q);
      return [p.x + s.x, p.y + s.y, p.z + s.z];
    });
  });
  return loft(rings);
}

const MODELS = {
  engine(s, t) {
    const m = metal(t),
      accent = TIER[t];
    s.add(loft([-0.27, 0.27].map(z => [[-0.13, 0.1], [0.13, 0.1], [0.2, 0.26], [0.1, 0.4], [-0.1, 0.4], [-0.2, 0.26]].map(([x, y]) => [x, y, z]))), m);
    s.add(box(0.2, 0.09, 0.46, [0, 0.055, 0]), DARK);
    for (const e of [-1, 1]) {
      const at = (u, v, z) => [e * (0.2 + u * 0.7 - v * 0.55), 0.36 + u * 0.62 * -1 + v * 0.72, z]; // along the head, out of the head
      const slab = (u0, u1, v0, v1, z0, z1, look, o) => s.add(fix(loft([z0, z1].map(z => [at(u0, v0, z), at(u1, v0, z), at(u1, v1, z), at(u0, v1, z)]))), look, o);
      slab(-0.09, 0.1, -0.04, 0.05, -0.26, 0.26, m);
      slab(-0.075, 0.085, 0.05, 0.115, -0.24, 0.24, accent);
      for (let i = 0; i < 5; i++) slab(-0.055 + i * 0.03, -0.045 + i * 0.03, 0.115, 0.123, -0.22, 0.22, t ? POLISH : m);
      for (let i = 0; i < 4; i++) {
        const z = -0.2 + i * 0.132;
        s.add(pipe([at(0.09, 0, z), at(0.17, -0.02, z), [e * 0.33, 0.16, z * 0.75], [e * 0.3, 0.05, z * 0.45 - 0.1], [e * 0.28, 0.03, -0.3]], 0.021, 10), t > 1 ? HOT : t ? ALU : IRON);
      }
    }
    if (t < 2) {
      s.add(box(0.16, 0.07, 0.36, [0, 0.43, 0]), m);
      const R = t ? 0.17 : 0.14;
      s.add(turned([[0.05, 0.46], [0.05, 0.5], [R, 0.505], [R, 0.515]], 'y'), DARK);
      s.add(turned([[R - 0.012, 0.515], [R - 0.012, 0.565]], 'y'), t ? accent : shade('#c9c2ae', 0.9, 0));
      s.add(turned([[R, 0.565], [R, 0.578], [R * 0.7, 0.588], [0.02, 0.588], [0.018, 0.606], [0, 0.606]], 'y'), t ? POLISH : m);
    } else
      for (const e of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const z = -0.2 + i * 0.132,
            x = e * 0.075;
          if (t === 2) s.add(pipe([[e * 0.12, 0.38, z], [e * 0.1, 0.5, z], [-e * 0.02, 0.56, z]], 0.026, 12), POLISH);
          else {
            s.add(turned([[0.024, 0.4], [0.026, 0.52], [0.045, 0.585], [0.05, 0.59], [0.045, 0.588], [0.03, 0.55], [0, 0.55]], 'y', [x, 0, z], 20), POLISH);
            s.add(turned([[0.03, 0.44], [0.034, 0.45], [0.034, 0.48], [0.03, 0.49]], 'y', [x, 0, z], 16), GOLD);
          }
        }
    if (t === 2) s.add(turned([[0.07, -0.29], [0.085, -0.27], [0.085, 0.27], [0.07, 0.29]], 'z', [0, 0.59, 0], 26), accent);
    for (const [x, y, r] of [[0, 0.15, 0.085], [0.14, 0.33, 0.05], [-0.14, 0.3, 0.055], [0, 0.42, 0.045]]) {
      s.add(turned([[r, 0.285], [r * 1.04, 0.29], [r * 0.93, 0.305], [r * 1.04, 0.32], [r, 0.325], [r * 0.4, 0.315], [0, 0.32]], 'z', [x, y, 0], 24), t ? ALU : DARK);
    }
  },
  turbo(s, t) {
    if (!t) return;
    const k = 0.85 + t * 0.12,
      y = 0.25;
    const snail = (z, R, thick, look, dir) => {
      const N = 40,
        pts = Array.from({ length: N + 1 }, (_, i) => {
          const u = i / N,
            a = dir * u * TAU * 0.97,
            r = thick * mix(0.28, 1, u);
          return { c: [Math.sin(a) * (R + r * 0.35), y + Math.cos(a) * (R + r * 0.35), z], r, a };
        });
      const rings = pts.map(({ c, r, a }) =>
        Array.from({ length: 14 }, (_, k) => {
          const b = (k / 14) * TAU,
            out = Math.cos(b) * r,
            along = Math.sin(b) * r;
          return [c[0] + Math.sin(a) * out, c[1] + Math.cos(a) * out, c[2] + along];
        }),
      );
      s.add(fix(loft(rings)), look, { crease: 50 });
      const end = pts.at(-1);
      s.add(pipe([end.c, [end.c[0] + dir * 0.1 * k, end.c[1] + 0.005, z], [end.c[0] + dir * 0.2 * k, end.c[1] + 0.01, z]], end.r * 0.98, 18), look, { crease: 50 });
      s.add(turned([[end.r * 1.16, 0], [end.r * 1.16, 0.02]], 'x', [end.c[0] + dir * 0.2 * k, end.c[1] + 0.01, z], 20), look === IRON ? IRON : TIER[t]);
    };
    snail(0.1 * k, 0.1 * k, 0.062 * k, t === 3 ? POLISH : ALU, 1);
    snail(-0.12 * k, 0.085 * k, 0.055 * k, t === 3 ? HOT : IRON, -1);
    s.add(turned([[0.075 * k, -0.1 * k], [0.05 * k, -0.06 * k], [0.05 * k, 0.05 * k], [0.09 * k, 0.09 * k]], 'z', [0, y, 0]), DARK);
    // the mouth, with the wheel in it
    s.add(fix(turned([[0.115 * k, 0.1 * k], [0.088 * k, 0.17 * k], [0.09 * k, 0.24 * k], [0.082 * k, 0.24 * k], [0.078 * k, 0.17 * k], [0, 0.165 * k]], 'z', [0, y, 0], 34), true), t === 3 ? POLISH : ALU);
    every(t > 1 ? 11 : 8, a => {
      const P = (r, b, z) => [Math.cos(a + b) * r * k, y + Math.sin(a + b) * r * k, z * k];
      s.add(fix(loft([0, 0.5, 1].map(u => [P(mix(0.018, 0.076, u), u * 0.5, 0.222 - u * 0.012), P(mix(0.018, 0.076, u), u * 0.5 + 0.05, 0.218 - u * 0.012), P(mix(0.018, 0.076, u), u * 0.5 + 0.3, 0.172)].concat([P(mix(0.018, 0.076, u), u * 0.5 + 0.24, 0.172)])))), TIER[t]);
    });
    s.add(turned([[0.022 * k, 0.17 * k], [0.02 * k, 0.225 * k], [0.008 * k, 0.25 * k], [0, 0.25 * k]], 'z', [0, y, 0], 16), TIER[t]);
    s.add(turned([[0.08 * k, -0.24 * k], [0.08 * k, -0.15 * k]], 'z', [0, y, 0]), t === 3 ? HOT : IRON);
  },
  cam(s, t) {
    // two shafts; the lobes get taller with every tier
    const tall = 0.034 + t * 0.011;
    for (const e of [-1, 1]) {
      const x = e * 0.12,
        y = 0.18;
      s.add(turned([[0.026, -0.4], [0.026, 0.4]], 'z', [x, y, 0], 20), t ? POLISH : IRON);
      for (let i = 0; i < 8; i++) {
        const z = -0.33 + i * 0.088 + (i % 2) * -0.012,
          turn = [0, 0.2, 3, 3.2, 4.6, 4.8, 1.5, 1.7][i] + (e > 0 ? 1.9 : 0),
          egg = d => Array.from({ length: 28 }, (_, k) => { const a = (k / 28) * TAU, up = Math.max(0, Math.cos(a)) ** 3, r = 0.042 + tall * up; return [x + Math.sin(a + turn) * r, y + Math.cos(a + turn) * r, z + d]; });
        s.add(fix(loft([egg(-0.013), egg(0.013)])), t === 3 ? GOLD : t ? ALU : metal(0), { crease: 40 });
      }
      for (let i = 0; i < 5; i++) s.add(turned([[0.036, -0.012], [0.036, 0.012]], 'z', [x, y, -0.38 + i * 0.176], 22), t ? ALU : IRON);
      s.add(turned([[0.09, 0.4], [0.09, 0.424], [0.03, 0.43], [0, 0.43]], 'z', [x, y, 0], 30), TIER[t]);
      every(26, a => s.add(box(0.012, 0.012, 0.022).map(([p, q, r]) => [x + Math.cos(a) * (0.094 + p) - Math.sin(a) * q, y + Math.sin(a) * (0.094 + p) + Math.cos(a) * q, 0.412 + r]), TIER[t]));
    }
  },
  gearbox(s, t) {
    const m = metal(t),
      y = 0.22;
    s.add(turned([[0.21, 0.4], [0.21, 0.375], [0.19, 0.36], [0.13, 0.18]].reverse(), 'z', [0, y, 0], 32), m);
    s.add(loft([[0.18, 0.12], [0.1, 0.13], [-0.16, 0.125], [-0.2, 0.09]].reverse().map(([z, r]) => Array.from({ length: 16 }, (_, i) => { const a = ((i + 0.5) / 16) * TAU, q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.55; return [(Math.cos(a) / q) * r, y + (Math.sin(a) / q) * r * 1.05, z]; }))), m, { crease: 24 });
    for (let i = 0; i < 6; i++) s.add(box(0.27, 0.27, 0.012, [0, y, -0.12 + i * 0.05]), i % 2 || !t ? m : TIER[t]);
    s.add(turned([[0.085, -0.2], [0.06, -0.28], [0.05, -0.4], [0.058, -0.41], [0.058, -0.44], [0.03, -0.44], [0.028, -0.47], [0, -0.47]].reverse(), 'z', [0, y, 0], 26), m);
    every(8, a => s.add(rod([Math.cos(a) * 0.196, y + Math.sin(a) * 0.196, 0.36], [Math.cos(a) * 0.196, y + Math.sin(a) * 0.196, 0.412], 0.011), POLISH));
    s.add(box(0.1, 0.05, 0.16, [0, y + 0.15, -0.06]), DARK);
    s.add(rod([0, y + 0.16, -0.08], [0, y + (t === 3 ? 0.42 : 0.33), -0.12], 0.011, 0.009), POLISH);
    s.add(turned([[0.012, 0], [0.028, 0.012], [0.03, 0.03], [0.02, 0.05], [0, 0.054]], 'y', [0, y + (t === 3 ? 0.41 : 0.32), -0.12], 18), t ? TIER[t] : DARK);
    if (t > 1) s.add(pipe([[0.13, y - 0.05, 0.1], [0.2, y, 0.05], [0.2, y + 0.06, -0.12], [0.12, y + 0.05, -0.18]], 0.012), t === 3 ? GOLD : TIER[2]);
  },
  nitrous(s, t) {
    if (!t) return;
    const xs = t === 1 ? [0] : t === 2 ? [-0.11, 0.11] : [-0.21, 0, 0.21];
    for (const x of xs) {
      s.add(turned([[0.05, 0.02], [0.088, 0.04], [0.095, 0.07], [0.095, 0.4], [0.082, 0.46], [0.045, 0.5], [0.032, 0.515], [0.032, 0.54]], 'y', [x, 0, 0], 32), shade('#1246b8', 0.2, 0.35));
      s.add(turned([[0.0965, 0.21], [0.0965, 0.3]], 'y', [x, 0, 0], 32), shade('#eceff2', 0.4, 0));
      for (const y of [0.12, 0.38]) s.add(turned([[0.101, y - 0.014], [0.101, y + 0.014]], 'y', [x, 0, 0], 32), t === 3 ? CARBON : ALU);
      s.add(turned([[0.026, 0.54], [0.03, 0.55], [0.03, 0.59], [0.012, 0.6], [0.012, 0.615], [0.04, 0.62], [0.04, 0.636], [0, 0.64]], 'y', [x, 0, 0], 18), t === 3 ? GOLD : POLISH);
      s.add(rod([x, 0.57, 0.02], [x, 0.57, 0.07], 0.011), POLISH);
      s.add(pipe([[x, 0.57, 0.07], [x, 0.56, 0.12], [x * 0.7, 0.42, 0.15], [0.02, 0.2, 0.17], [0.05, 0.02, 0.2]], 0.009, 8), t === 3 ? GOLD : ALU);
    }
    s.add(box(xs.length * 0.21 + 0.03, 0.02, 0.24, [0, 0.01, 0]), DARK);
  },
  brakes(s, t) {
    const R = 0.2 + t * 0.018,
      y = 0.27,
      disc = t === 3 ? shade('#33363b', 0.5, 0.25) : shade('#9a9fa5', 0.3, 0.95);
    for (const z of [-0.016, 0.006]) s.add(fix(turned([[R * 0.55, z], [R, z], [R, z + 0.01], [R * 0.55, z + 0.01]], 'z', [0, y, 0], 48), true), disc);
    s.add(turned([[R * 0.6, -0.006], [R * 0.6, 0.006]], 'z', [0, y, 0], 30), DARK);
    s.add(turned([[R * 0.56, 0.0], [R * 0.54, 0.05], [R * 0.4, 0.058], [R * 0.2, 0.058], [R * 0.2, 0.05], [0, 0.05]], 'z', [0, y, 0], 36), t > 1 ? TIER[t] : IRON);
    every(5, a => s.add(rod([Math.cos(a) * R * 0.38, y + Math.sin(a) * R * 0.38, 0.05], [Math.cos(a) * R * 0.38, y + Math.sin(a) * R * 0.38, 0.085], 0.008), POLISH));
    if (t) every(t * 10 + 10, (a, i) => { const r = R * [0.68, 0.79, 0.9][i % 3]; s.add(turned([[0.0062, 0.0165], [0, 0.0168]], 'z', [Math.cos(a) * r, y + Math.sin(a) * r, 0], 8), DARK); });
    if (t > 1) every(8, a => s.add(rod([Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, 0.0165], [Math.cos(a + 0.3) * R * 0.96, y + Math.sin(a + 0.3) * R * 0.96, 0.0165], 0.0028), DARK));
    const N = 12,
      half = 0.36 + t * 0.09,
      colour = [IRON, shade('#c01a12', 0.3, 0.15), shade('#1550c8', 0.3, 0.2), shade('#f2b90c', 0.3, 0.1)][t];
    s.add(fix(loft(Array.from({ length: N + 1 }, (_, i) => { const a = mix(-half, half, i / N) + 0.2, e = Math.sin((i / N) * Math.PI) ** 0.35, P = (r, z) => [Math.cos(a) * r, y + Math.sin(a) * r, z]; return [P(R * 0.66, -0.05 * e), P(R * 0.66, 0.05 * e), P(R * 1.0, 0.058 * e), P(R * 1.12, 0.04 * e), P(R * 1.12, -0.04 * e), P(R * 1.0, -0.058 * e)]; }))), colour, { crease: 35 });
    for (let i = 0; i <= t; i++) { const a = 0.2 + mix(-half, half, (i + 1) / (t + 2)); s.add(turned([[0.021, 0.05], [0.021, 0.064], [0.015, 0.067], [0, 0.067]], 'z', [Math.cos(a) * R * 0.84, y + Math.sin(a) * R * 0.84, 0], 16), t ? POLISH : DARK); }
  },
  suspension(s, t) {
    // a damper in its spring
    const colour = TIER[t],
      top = 0.6 - t * 0.03,
      turns = 6 + t;
    s.add(turned([[0.034, 0.05], [0.034, 0.3], [0.03, 0.31], [0.012, 0.315], [0.012, top]], 'y', [0, 0, 0], 24), t ? (t === 3 ? GOLD : ALU) : DARK);
    s.add(pipe(Array.from({ length: turns * 8 + 1 }, (_, i) => { const a = (i / 8) * TAU; return [Math.cos(a) * 0.07, mix(0.16, top - 0.035, i / (turns * 8)), Math.sin(a) * 0.07]; }), 0.0115, 10), t ? colour : shade('#24272b', 0.5, 0.3), { crease: 60 });
    s.add(turned([[0.04, 0.12], [0.084, 0.125], [0.084, 0.143], [0.04, 0.148]], 'y', [0, 0, 0], 28), t ? POLISH : DARK);
    if (t) s.add(turned([[0.05, 0.09], [0.056, 0.095], [0.056, 0.112], [0.05, 0.116]], 'y', [0, 0, 0], 10), colour);
    s.add(turned([[0.084, top - 0.03], [0.084, top - 0.012], [0.05, top], [0.02, top + 0.01], [0.012, top + 0.04], [0, top + 0.04]], 'y', [0, 0, 0], 28), t > 1 ? colour : DARK);
    s.add(turned([[0.03, -0.024], [0.03, 0.024]], 'x', [0, 0.03, 0], 20), t ? ALU : IRON);
    s.add(turned([[0.014, -0.026], [0.014, 0.026]], 'x', [0, 0.03, 0], 14), RUBBER);
    if (t === 3) { s.add(turned([[0.03, 0.08], [0.034, 0.09], [0.034, 0.24], [0.026, 0.255]], 'y', [0.13, 0, 0], 22), GOLD); s.add(pipe([[0.034, 0.08, 0], [0.09, 0.05, 0], [0.13, 0.085, 0]], 0.009, 8), POLISH); }
  },
  diff(s, t) {
    const y = 0.24,
      m = metal(t);
    s.add(turned([[0.06, -0.17], [0.13, -0.12], [0.165, 0], [0.13, 0.12], [0.06, 0.17]], 'x', [0, y, 0], 30), m, { crease: 45 });
    for (const e of [-1, 1]) { s.add(turned([[0.05, 0.15], [0.05, 0.24], [0.075, 0.25], [0.075, 0.275], [0.02, 0.28], [0.02, 0.42]].map(([r, d]) => [r, d * e]), 'x', [0, y, 0], 24), t ? ALU : IRON); s.add(turned([[0.045, 0.3], [0.055, 0.315], [0.042, 0.33], [0.05, 0.345], [0.035, 0.36]].map(([r, d]) => [r, d * e]), 'x', [0, y, 0], 20), RUBBER); }
    s.add(turned([[0.1, 0.1], [0.07, 0.2], [0.05, 0.24], [0.075, 0.245], [0.075, 0.27], [0, 0.27]], 'z', [0, y, 0], 26), m);
    s.add(turned([[0.135, -0.13], [0.135, -0.1]], 'z', [0, y, 0], 10), TIER[t]);
    s.add(turned([[0.09, -0.16], [0.12, -0.13]], 'z', [0, y, 0], 20), TIER[t]);
    every(10, a => s.add(rod([Math.cos(a) * 0.124, y + Math.sin(a) * 0.124, -0.142], [Math.cos(a) * 0.124, y + Math.sin(a) * 0.124, -0.1], 0.008), POLISH));
    for (let i = 0; i < 5; i++) s.add(box(0.2, 0.006, 0.14, [0, y + 0.15 + i * 0.0001 - Math.abs(i - 2) * 0.006, 0]).map(([p, q, r]) => [p * 0.35 + (i - 2) * 0.035, q, r]), m);
  },
  weight(s, t) {
    // the seat that goes in instead of the one that came out
    const look = [shade('#3a3029', 0.85, 0), shade('#17181b', 0.75, 0), CARBON, CARBON][t],
      pad = [shade('#4a3d33', 0.9, 0), shade('#a3140f', 0.85, 0), shade('#1c2f63', 0.85, 0), shade('#a3140f', 0.85, 0)][t],
      N = 16,
      thick = t ? 0.03 : 0.07;
    // side view of the seat, as a line from the front of the cushion up to the headrest: [z, y, half width, how deep the sides are]
    const line = [[0.24, 0.17, 0.2, 0.05], [0.1, 0.13, 0.21, 0.09], [-0.06, 0.11, 0.21, 0.1], [-0.15, 0.17, 0.21, 0.1], [-0.2, 0.32, 0.215, 0.11], [-0.24, 0.48, 0.225, 0.1], [-0.27, 0.6, 0.16, 0.05], [-0.29, 0.7, 0.12, 0.03], [-0.295, 0.78, 0.1, 0.02]];
    const curve = new T.CatmullRomCurve3(line.map(([z, y]) => new T.Vector3(0, y, z)));
    const wide = u => { const q = u * (line.length - 1), i = Math.min(line.length - 2, Math.floor(q)); return [mix(line[i][2], line[i + 1][2], q - i), mix(line[i][3], line[i + 1][3], q - i) * (t ? 1.25 : 0.6)]; };
    const shell = (grow, off, h) =>
      Array.from({ length: N * 2 + 1 }, (_, i) => {
        const u = i / (N * 2),
          p = curve.getPoint(u),
          d = curve.getTangent(u),
          [w, side] = wide(u),
          nx = [0, -d.z, d.y].map(v => -v); // towards the driver
        const at = (x, lift) => [x, p.y + -nx[1] * -lift, p.z + -nx[2] * -lift];
        const row = [-1, -0.86, -0.6, 0, 0.6, 0.86, 1];
        return [...row.map(k => at(k * w * grow, off + side * h * Math.max(0, (Math.abs(k) - 0.6) / 0.4))), ...row.toReversed().map(k => at(k * (w * grow + 0.012), off - thick + side * h * Math.max(0, (Math.abs(k) - 0.6) / 0.4)))];
      });
    s.add(fix(loft(shell(1, 0, 1))), look, { crease: 45 });
    s.add(fix(loft(shell(0.62, -thick + 0.006, 0).slice(2, -4))), pad, { crease: 45 });
    if (t) for (const e of [-1, 1]) s.add(pipe([[e * 0.09, 0.62, -0.26], [e * 0.085, 0.5, -0.17], [e * 0.08, 0.32, -0.12], [e * 0.03, 0.2, -0.05]], 0.012, 6), t === 3 ? GOLD : pad);
    s.add(box(0.36, 0.02, 0.34, [0, 0.03, 0]), DARK);
    for (const e of [-1, 1]) s.add(rod([e * 0.15, 0.03, 0.1], [e * 0.15, 0.12, 0.06], 0.012), t ? ALU : IRON);
  },
};
// Turn a closed shape right side out. open: it is a cup, so trust the way it was made.
function fix(tris, open) {
  if (open) return tris;
  let v = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return v >= 0 ? tris : tris.map((_, i) => tris[i - (i % 3) + [0, 2, 1][i % 3]]);
}

let material = null;
export function partModel(key, tier = 0) {
  if (!MODELS[key]) return null;
  const s = new Solid();
  MODELS[key](s, Math.min(3, Math.max(0, tier)));
  if (s.empty) return null;
  if (!material) {
    material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
    material.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute vec2 aSkin; varying vec2 vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=aSkin;');
      sh.fragmentShader = 'varying vec2 vSkin;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughness=vSkin.x,metalness=vSkin.y;\n#include <roughnessmap_fragment>');
    };
  }
  const mesh = new T.Mesh(s.geometry(), material);
  mesh.name = key + tier;
  return mesh;
}
export const HAS_MODEL = Object.keys(MODELS);
