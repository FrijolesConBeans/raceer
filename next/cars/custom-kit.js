// More that bolts on: hood scoops and vents, fender flares, canards and exhaust tips. Like custom-aero.js, everything is measured off the
// car it goes on: the height of the hood, the edge of each wheel arch, the corners of the bumper, and where the factory pipes come out.
import { cut, loft, loose, rod, shade } from './custom-parts.js';
import { FACTORY_PARTS, SHAPE } from './custom-fit.js';
import { ZONES } from './custom-zones.js';

const HOLE = shade('#050506', 0.85, 0.1),
  SATIN = shade('#17191c', 0.5, 0.3),
  STEEL = shade('#c3c8cd', 0.16, 1),
  BOLT = shade('#aeb3b9', 0.25, 0.9);
const mix = (a, b, t) => a + (b - a) * t,
  ease = t => t * t * (3 - 2 * t),
  clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// A lofted shape with its faces outwards, whichever way its rings run.
function solid(rings, o) {
  const t = loft(rings, o);
  let volume = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i], t[i + 1], t[i + 2]];
    volume += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return volume >= 0 ? t : loft(rings.map(r => [...r].reverse()), o);
}
const smooth = (list, times) => {
  const a = list.slice();
  for (let k = 0; k < times; k++) {
    const w = a.slice();
    for (let i = 0; i < a.length; i++) a[i] = (w[Math.max(0, i - 1)] + 2 * w[i] + w[Math.min(a.length - 1, i + 1)]) / 4;
  }
  return a;
};

// ---- Reading the body, once per model.
const known = new Map();
// Every triangle of the body, as three corners, without the pieces that a bolt-on part replaces.
function* triangles(S, want) {
  const gone = Object.values(FACTORY_PARTS[S.id]).flat();
  for (const mesh of S.body.children) {
    if (!mesh.isMesh || mesh.userData.custom || !mesh.geometry.attributes.normal) continue;
    const p = mesh.geometry.attributes.position,
      I = ('whole' in mesh.userData ? mesh.userData.whole : mesh.geometry.index)?.array,
      n = I ? I.length : p.count,
      off = gone.map(b => loose(mesh, b[6] || /./, b)).filter(Boolean);
    for (let t = 0; t < n; t += 3) {
      const c = [0, 1, 2].map(k => {
        const i = I ? I[t + k] : t + k;
        return [p.getX(i), p.getY(i), p.getZ(i)];
      });
      if (want(c) && !off.some(h => h[t / 3])) yield c;
    }
  }
}
// The outermost surface on a grid. at(corner) gives [u, v, out]; size: [u0, v0, step, columns, rows].
function raster(list, at, [u0, v0, step, nu, nv]) {
  const grid = new Float32Array(nu * nv).fill(-1);
  for (const c of list) {
    const [a, b, d] = c.map(at),
      den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]);
    if (Math.abs(den) < 1e-10) continue;
    const lo = k => Math.min(a[k], b[k], d[k]),
      hi = k => Math.max(a[k], b[k], d[k]);
    for (let i = Math.max(0, Math.ceil((lo(0) - u0) / step)); i <= Math.min(nu - 1, Math.floor((hi(0) - u0) / step)); i++)
      for (let j = Math.max(0, Math.ceil((lo(1) - v0) / step)); j <= Math.min(nv - 1, Math.floor((hi(1) - v0) / step)); j++) {
        const x = u0 + i * step,
          y = v0 + j * step,
          p = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den,
          q = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den;
        if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;
        const k = i * nv + j;
        grid[k] = Math.max(grid[k], p * a[2] + q * b[2] + (1 - p - q) * d[2]);
      }
  }
  return (u, v) => {
    const x = clamp((u - u0) / step, 0, nu - 1.001),
      y = clamp((v - v0) / step, 0, nv - 1.001),
      i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j;
    let sum = 0,
      all = 0;
    for (const [a, b, w] of [
      [i, j, (1 - f) * (1 - g)],
      [i + 1, j, f * (1 - g)],
      [i, j + 1, (1 - f) * g],
      [i + 1, j + 1, f * g],
    ]) {
      const z = grid[a * nv + b];
      if (z >= 0) {
        sum += z * w;
        all += w;
      }
    }
    return all > 0.2 ? sum / all : -1;
  };
}
export const rasterOf = (S, what, want, at, size) => once(S, what, () => raster([...triangles(S, want)], at, size));
const once = (S, what, make) => {
  const key = [S.id, S.lite, what].join();
  if (!known.has(key)) known.set(key, make());
  return known.get(key);
};
const hoodTop = S =>
  once(S, 'hood', () => {
    const Z = ZONES[S.id],
      z0 = Z.hood.at(-1)[1] - 0.1,
      top = raster([...triangles(S, c => Math.max(...c.map(p => p[2])) > z0 && Math.max(...c.map(p => p[1])) > 0.45)], p => [Math.abs(p[0]), p[2], p[1]], [0, z0, 0.02, 48, 110]);
    // the lie of the hood without its small steps and holes: the middle of the readings nearby, then smoothed
    const D = 0.03,
      nx = 32,
      nz = 72,
      at = (i, j) => clamp(i, 0, nx - 1) * nz + clamp(j, 0, nz - 1);
    let grid = Float32Array.from({ length: nx * nz }, (_, k) => {
      const x = ((k / nz) | 0) * D,
        z = z0 + (k % nz) * D,
        near = [];
      for (let a = -2; a <= 2; a++)
        for (let b = -2; b <= 2; b++) {
          const y = top(Math.abs(x + a * 0.025), z + b * 0.025);
          if (y > 0) near.push(y);
        }
      return near.length ? near.sort((p, q) => p - q)[Math.floor(near.length * 0.6)] : 0;
    });
    for (let pass = 0; pass < 40 && grid.includes(0); pass++) {
      // holes first: from the edges inwards
      const was = grid;
      grid = was.map((y, k) => {
        if (y) return y;
        const i = (k / nz) | 0,
          j = k % nz,
          list = [was[at(Math.abs(i - 1), j)], was[at(i + 1, j)], was[at(i, j - 1)], was[at(i, j + 1)]].filter(v => v);
        return list.length ? list.reduce((a, b) => a + b) / list.length : 0;
      });
    }
    for (let pass = 0; pass < 3; pass++) {
      const was = grid;
      grid = was.map((y, k) => {
        const i = (k / nz) | 0,
          j = k % nz,
          list = [y, y, was[at(Math.abs(i - 1), j)], was[at(i + 1, j)], was[at(i, j - 1)], was[at(i, j + 1)]].filter(v => v);
        return list.length ? list.reduce((a, b) => a + b) / list.length : 0;
      });
    }
    return (x, z) => {
      const u = Math.min(Math.abs(x) / D, nx - 1.001),
        v = clamp((z - z0) / D, 0, nz - 1.001),
        i = Math.floor(u),
        j = Math.floor(v);
      return mix(mix(grid[at(i, j)], grid[at(i + 1, j)], u - i), mix(grid[at(i, j + 1)], grid[at(i + 1, j + 1)], u - i), v - j);
    };
  });

// ---- Hood scoops
function scoop(kind, S, paint, dark) {
  const Z = ZONES[S.id],
    top = hoodTop(S);
  if (S.id === 'charger' && kind !== 'vents') return; // the supercharger is already there
  if (kind === 'vents') {
    if (!Z.vents) return;
    const [cx, cz] = Z.vents,
      at = (u, v, h) => {
        const x = cx + u * (0.106 - 0.012 * v) + v * 0.02,
          z = cz + v * 0.15 - u * 0.03;
        return [x, top(x, z) + h, z];
      };
    // Chamfer the frame corners and follow the hood under the louver bed.
    const panel = (scale, height) => solid([-1, -0.92, -0.6, -0.3, 0, 0.3, 0.6, 0.92, 1].map(v => {
      const w = scale * (Math.abs(v) === 1 ? 0.84 : 1);
      return [
        ...[-1, -0.94, -0.5, 0, 0.5, 0.94, 1].map(u => at(u * w, v * scale, height - (Math.abs(u) === 1 ? 0.004 : 0))),
        at(w, v * scale, -0.018), at(-w, v * scale, -0.018),
      ];
    }));
    paint.add(panel(1.1, 0.007), S.hoodPaint, { mirror: true });
    dark.add(panel(1, 0.009), HOLE, { mirror: true });
    for (let k = 0; k < 5; k++) {
      const v = -0.76 + k * 0.38;
      const blade = [-1, -0.85, -0.45, 0, 0.45, 0.85, 1].map(u => {
        const t = v + 0.05 * u * u,
          h = 0.011 + 0.016 * (1 - u ** 6);
        return [at(u, t - 0.15, 0.006), at(u, t, h - 0.002), at(u, t + 0.09, h),
          at(u, t + 0.1, h - 0.004), at(u, t - 0.04, 0.006)];
      });
      paint.add(solid(blade), S.hoodPaint, { mirror: true, crease: 36 });
    }
    return;
  }

  const [z0, z1, half] = Z.scoop,
    cowl = kind === 'cowl',
    ram = kind === 'ram',
    mid = ram ? half * 0.61 : 0,
    width = half * (ram ? 0.44 : cowl ? 1.12 : 1),
    height = cowl ? 0.081 : ram ? 0.058 : 0.068,
    tail = cowl ? z1 : ram ? mix(z0, z1, 0.12) : z0,
    mouth = cowl ? z0 - 0.03 : z1,
    dir = cowl ? -1 : 1,
    across = [-1, -0.94, -0.83, -0.68, -0.38, 0, 0.38, 0.68, 0.83, 0.94, 1];
  // Sweep from the shallow tail to the opening. The cowl faces the windshield.
  const ring = (t, offset = 0, scale = 1, inset = 0, floor = -0.014) => {
    const z = mix(tail, mouth, t) + dir * offset,
      w = width * scale * mix(cowl ? 0.62 : 0.76, 1, ease(t)),
      rise = height * ease(Math.min(t * (cowl ? 1.04 : 1.22), 1)) - inset,
      point = (u, h) => {
        const x = mid + w * u;
        return [x, top(x, z) + h, z];
      };
    const roof = across.map(u => {
      const a = Math.abs(u),
        shoulder = 1 - ease(clamp((a - 0.69) / 0.36, 0, 1)),
        crown = cowl ? 1 - 0.055 * a : 1 - 0.14 * u * u;
      return point(u, mix(floor + 0.002, rise * crown, shoulder));
    });
    return [...roof, ...[1, 0.68, 0.38, 0, -0.38, -0.68, -1].map(u => point(u, floor))];
  };
  // Fold the painted edge back into the duct. Preserve winding through the
  // return so the inside walls face the air passage on both orientations.
  const skin = rings => loft(cowl ? rings : rings.map(r => [...r].reverse()), { caps: false }),
    shell = Array.from({ length: S.lite ? 7 : 11 }, (_, i) => ring(i / (S.lite ? 6 : 10))),
    rim = ring(1, 0.006, 0.974, 0.002, -0.009),
    inlet = ring(1, 0.007, 0.87, 0.009, 0.006),
    throat = ring(1, -0.032, 0.78, 0.016, 0.009);
  paint.add(skin([...shell, rim, inlet]), S.hoodPaint, { mirror: ram, crease: 42 });
  dark.add(skin([inlet, throat]), SATIN, { mirror: ram });
  dark.add(solid([throat, ring(1, -0.037, 0.78, 0.016, 0.009)]), HOLE, { mirror: ram });
}

// ---- Fender flares: a band along each wheel arch that starts at its edge and lies on the body.
function arch(S, i) {
  return once(S, 'arch' + (i > 1 ? 'R' : 'F'), () => {
    const hub = { y: S.look.wheels[i].position.y - (S.look.group.userData.drop || 0), z: S.look.wheels[i].position.z },
      size = tyre(S, i),
      side = raster([...triangles(S, c => c.some(p => p[0] > 0.55 && Math.abs(p[2] - hub.z) < 0.75 && p[1] < 1.15))], p => [p[2], p[1], p[0]], [hub.z - 0.7, 0.05, 0.0125, 113, 88]),
      N = 40,
      from = -0.42,
      to = Math.PI + 0.42,
      at = Array.from({ length: N + 1 }, (_, k) => {
        const a = mix(from, to, k / N),
          out = r => side(hub.z + Math.cos(a) * r, hub.y + Math.sin(a) * r);
        for (let r = size.r - 0.015; r < size.r + 0.24; r += 0.005) if ([0, 0.012, 0.024, 0.04].every(d => out(r + d) > size.face - 0.075)) return { a, r, out };
        for (let r = size.r - 0.015; r < size.r + 0.16; r += 0.005) if ([0, 0.012, 0.024].every(d => out(r + d) > size.face - 0.26)) return { a, r, out }; // the body is narrower than the wheels here
        return { a, r: null, out };
      });
    const found = at.map((p, k) => (p.r ? k : -1)).filter(k => k >= 0);
    if (found.length < 12) return null;
    const list = at.slice(found[0], found.at(-1) + 1);
    list.forEach((p, k) => {
      if (!p.r) p.r = list[k - 1].r;
    });
    smooth(list.map(p => p.r), 4).forEach((r, k) => (list[k].r = r));
    const read = d => {
      let last = size.face;
      return smooth(list.map(p => { const x = p.out(p.r + d); return x > 0 ? (last = x) : last; }), 3);
    };
    const lines = [0.012, 0.04, 0.075, 0.11].map(read);
    const least = size.face - 0.045;
    return { hub, list, least, body: (k, d) => Math.max(0, list[k].out(list[k].r + d)), on: (k, d) => { const u = clamp((d - 0.012) / 0.0327, 0, 2.999), j = Math.floor(u); return Math.max(least, mix(lines[j][k], lines[j + 1][k], u - j)); } };
  });
}
function tyre(S, i) {
  let r = 0,
    face = 0;
  const w = S.look.wheels[i];
  for (const m of w.children) {
    if (!m.isMesh || m.userData.custom) continue;
    const p = m.geometry.attributes.position;
    for (let k = 0; k < p.count; k += 2) {
      r = Math.max(r, Math.hypot(p.getY(k), p.getZ(k)));
      face = Math.max(face, Math.abs(p.getX(k)));
    }
  }
  return { r, face: Math.abs(S.home[i]) + face };
}
function flares(kind, S, kit, metal) {
  const race = kind === 'race',
    wide = race ? 0.096 : 0.058,
    out = race ? 0.064 : 0.035;
  for (const i of [0, 2]) {
    const A = arch(S, i);
    if (!A) continue;
    const n = A.list.length - 1,
      at = (k, r, x) => {
        const p = A.list[k];
        return [x, A.hub.y + Math.sin(p.a) * (p.r + r), A.hub.z + Math.cos(p.a) * (p.r + r)];
      };
    // Pull the shoulders in before the fender rolls over into the hood.
    const room = smooth(A.list.map((_, k) => {
      let w = wide;
      while (w > 0.034 && A.on(k, w) < A.on(k, 0.012) - w * 0.55) w -= 0.004;
      return w * mix(0.55, 1, ease(clamp(Math.min(k, n - k) / 6, 0, 1)));
    }), 3);
    const rings = A.list.map((_, k) => {
      const w = room[k],
        end = ease(clamp(Math.min(k, n - k) / 6, 0, 1)),
        o = out * mix(0.26, 1, end),
        base = A.on(k, w),
        seat = Math.max(Math.min(base, A.body(k, w) || base) - 0.025, A.least - 0.09),
        face = (t, depth) => at(k, t * w, A.on(k, t * w) + depth * o);
      // Turn the lip under the arch, then roll it out to a flat brow.
      // The race profile breaks sharply onto a separate mounting land.
      return [
        at(k, -0.006, A.on(k, 0.012) - 0.036),
        at(k, -0.006, A.on(k, 0.012) + o * 0.85),
        face(0, 0.97), face(0.12, 1),
        ...(race
          ? [face(0.29, 0.98), face(0.63, 0.41), face(0.72, 0.31), face(0.95, 0.26)]
          : [face(0.36, 0.9), face(0.64, 0.54), face(0.86, 0.18), face(0.96, 0.12)]),
        at(k, w, base + 0.002), at(k, w, seat),
      ];
    });
    kit.add(solid(rings), SATIN, { mirror: true, crease: race ? 26 : 52 });
    if (!race || S.lite) continue;
    // Locate each hex head on the actual tapered land, even at the ends.
    const count = Math.max(3, Math.round(n / 5));
    for (let j = 0; j < count; j++) {
      const k = Math.round(3 + (n - 6) * j / (count - 1)),
        x = mix(rings[k][6][0], rings[k][7][0], 0.5),
        w = room[k] * 0.835,
        r = Math.min(0.011, room[k] * 0.17),
        point = d => at(k, w, x + d * r);
      metal.add(rod(point(-0.8), point(0.22), r, r * 0.96, 8), HOLE, { mirror: true });
      metal.add(rod(point(-0.1), point(0.54), r * 0.74, r * 0.65, 6), BOLT, { mirror: true });
    }
  }
}

// ---- Canards: little wings on the corners of the front bumper.
const corner = S =>
  once(S, 'corner', () => {
    const [, fz] = SHAPE[S.id].front,
      A = 30,
      Y = 20,
      grid = new Float32Array((A + 1) * (Y + 1));
    for (const [a, b, c] of triangles(S, c => c.some(p => p[2] > fz && p[1] < 0.62 && p[1] > 0.1))) {
      const size = Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))),
        n = Math.min(40, Math.ceil(size / 0.018) + 1);
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n,
            v = j / n,
            w = 1 - u - v,
            [x, y, z] = [0, 1, 2].map(k => a[k] * u + b[k] * v + c[k] * w);
          if (z < fz) continue;
          const g = Math.round((Math.atan2(Math.abs(x), z - fz) / (Math.PI / 2)) * A),
            h = Math.round((y - 0.16) / 0.02);
          if (h >= 0 && h <= Y) grid[g * (Y + 1) + h] = Math.max(grid[g * (Y + 1) + h], Math.hypot(x, z - fz));
        }
    }
    return (angle, y) => {
      const g = (angle / (Math.PI / 2)) * A,
        h = (y - 0.16) / 0.02;
      let sum = 0,
        n = 0;
      for (let i = Math.floor(g) - 1; i <= g + 2; i++)
        for (let j = Math.floor(h) - 1; j <= h + 2; j++) {
          const r = grid[clamp(i, 0, A) * (Y + 1) + clamp(j, 0, Y)];
          if (r) {
            sum += r;
            n++;
          }
        }
      return n ? sum / n : 0;
    };
  });
function canards(kind, S, kit) {
  const R = corner(S),
    [low, fz] = SHAPE[S.id].front,
    race = kind === 'race',
    // Height, projection, start and end angle, trailing edge rise.
    blades = race
      ? [[low + 0.095, 0.125, 0.61, 1.42, 0.07], [low + 0.21, 0.101, 0.74, 1.39, 0.058]]
      : [[low + 0.135, 0.098, 0.69, 1.4, 0.05]];
  for (const [y, reach, start, end, rise] of blades) {
    // Use fewer sections on the shorter upper blade and the lite models.
    const N = S.lite ? 6 : Math.round((end - start) * 10),
      stations = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N;
        return { t, a: mix(start, end, t), h: y + rise * t ** 1.8 };
      }),
      radius = smooth(stations.map(({ a, h }) => R(a, h)), 2);
    if (radius.some(r => !r)) continue;

    const sections = stations.map(({ t, a, h }, i) => {
      // Bury the root in the bumper and sweep the tip back around its corner.
      const extension = reach * (0.04 + 0.96 * ease(Math.min(1, t * 1.25)) - 0.12 * t ** 10),
        lift = (race ? 0.018 : 0.012) * t * t,
        at = (o, dy) => [Math.sin(a) * (radius[i] + o), h + dy, fz + Math.cos(a) * (radius[i] + o)],
        edge = (d, dy) => at(extension - d, lift + dy);
      // A cambered blade with a bevel along the exposed edge.
      const blade = [
        at(-0.036, -0.005),
        edge(0.007, -0.004), edge(0, -0.001), edge(0.001, 0.003),
        at(extension * 0.45, lift * 0.25 + 0.009), at(-0.036, 0.006),
      ];
      const tip = (race ? 0.045 : 0.019) * ease(clamp((t - 0.42) / 0.58, 0, 1)) + 0.005;
      const fence = [edge(0.009, 0), edge(0.001, 0), edge(-0.002, tip)];
      return { blade, fence };
    });
    kit.add(solid(sections.map(s => s.blade)), SATIN, { mirror: true, crease: 32 });
    kit.add(solid(sections.slice(Math.ceil(N * 0.42)).map(s => s.fence)), SATIN, { mirror: true, crease: 24 });
  }
}

// ---- Exhaust tips. at: where the factory pipes come out, [x, y, z of the end]. hide: the factory pipes themselves.
export const PIPES = {
  kaze: { at: [0.1, 0.39, -2.25], hide: [[-0.17, 0.3, -2.3, 0.17, 0.48, -2.02]] },
  suzume: { at: [0.45, 0.3, -2.07], one: -1, hide: [[-0.6, 0.22, -2.1, 0.6, 0.38, -1.8, /steel|gloss|black/]] },
  tsubame: { at: [0.075, 0.33, -2.19], hide: [[-0.14, 0.6, -2.25, 0.14, 0.9, -2.0, /steel|gloss|black/]] },
  gt: { at: [0.5, 0.175, -2.12], hide: [[-0.6, 0.08, -2.14, 0.6, 0.25, -1.75, /Aluminium|Bright trim|Recess shadow|Satin charcoal/]] },
  gtwide: { at: [0.4, 0.209, -2.19], hide: [[-0.5, 0.1, -2.4, 0.5, 0.32, -1.7, /Aluminium/]] },
  c5: { at: [0.067, 0.213, -2.26], hide: [[-0.26, 0.1, -2.4, 0.26, 0.32, -1.5, /Aluminium/]] },
  mustang: { at: [0.595, 0.255, -2.27], hide: [[-0.75, 0.12, -2.4, 0.75, 0.4, -1.4, /Aluminium/]] },
  jeep: { at: [0.588, 0.31, -2.40], hide: [[-0.78, 0.18, -2.6, 0.78, 0.45, -1.7, /Aluminium/]] },
  a80: { at: [0.62, 0.19, -2.21], one: -1, hide: [[-0.75, 0.1, -2.25, -0.52, 0.29, -1.7]] },
  m4: { at: [0.3, 0.255, -2.33], hide: [[-0.43, 0.18, -2.37, 0.43, 0.33, -2.05]] },
  svj: { at: [0.255, 0.515, -2.4], big: 1.3, hide: [[-0.37, 0.4, -2.43, 0.37, 0.63, -2.05]] },
  charger: { at: [0.625, 0.335, -2.66], hide: [[-0.76, 0.24, -2.75, 0.76, 0.43, -1.9]] },
  charger67: { at: [0.62, 0.25, -2.68], hide: [[-0.74, 0.15, -2.75, 0.74, 0.34, -1.9]] },
};
export function pipes(S, on) {
  for (const mesh of S.meshes()) {
    if (!on) {
      cut(mesh, 'exhaust', null);
      continue;
    }
    if (mesh.userData.cuts?.has('exhaust')) continue;
    const hits = PIPES[S.id].hide.map(b => loose(mesh, b[6] || /./, b)).filter(Boolean);
    if (hits.length) cut(mesh, 'exhaust', hits[0].map((_, t) => (hits.some(h => h[t]) ? 1 : 0)));
  }
}
const BURNT = ['#c9b27a', '#b98242', '#8a4a6e', '#4a4fa8', '#3f7fb8', '#7fb0b8'].map(c => shade(c, 0.2, 1));
function exhaust(kind, S, dark) {
  const P = PIPES[S.id],
    [x, y, z] = P.at,
    quad = kind === 'quad',
    cannon = kind === 'cannon',
    burnt = kind === 'burnt',
    n = S.lite ? 14 : quad ? 20 : 28,
    radius = (cannon ? 0.068 : quad ? 0.038 : Math.min(0.052, x * 0.72)) * (P.big || 1);

  function pipe(cx, stagger = 0) {
    const end = z - (cannon ? 0.06 : 0.042) + stagger,
      slash = cannon ? 0.07 : quad ? 0.32 : 0.21,
      oval = kind === 'twin' ? 1.09 : 1,
      ring = (depth, scale, slope = slash) => Array.from({ length: n }, (_, i) => {
        // Clockwise in XY: the skin travels rearwards, then rolls into the bore.
        const a = -2 * Math.PI * i / n,
          r = scale * radius,
          dy = Math.sin(a) * r;
        return [cx + Math.cos(a) * r * oval, y + dy, end + depth - slope * dy];
      }),
      add = (rings, look) => dark.add(loft(rings, { caps: false }), look, { mirror: !cannon, crease: 48 });

    // Neck, swaged shoulder and a narrow weld bead where the sleeve starts.
    const joint = ring(0.09, 1, 0);
    add([ring(0.34, 0.7, 0), ring(0.135, 0.74, 0), ring(0.101, 0.99, 0),
      ring(0.096, 1.035, 0), joint], cannon ? SATIN : STEEL);

    const edge = ring(0, 1);
    if (burnt) {
      // Straw at the weld, through violet to blue at the hot edge.
      let last = joint;
      BURNT.forEach((look, i) => {
        const t = (i + 1) / BURNT.length,
          next = i === BURNT.length - 1 ? edge : ring(0.09 * (1 - t), 1, slash * t);
        add([last, next], look);
        last = next;
      });
    } else add([joint, edge], STEEL);

    const bore = cannon ? 0.925 : 0.86,
      inner = ring(0, bore),
      liner = ring(0.024, bore - 0.025),
      back = ring(0.092, bore * 0.74, 0);
    add([edge, ring(-0.003, 1.012), ring(-0.006, 0.975), inner], burnt ? BURNT.at(-1) : STEEL);
    add([inner, liner], SATIN);
    // Recess the soot-darkened end beyond the rolled lip.
    const inside = loft([liner, back], { caps: false });
    for (let j = 0; j < n; j++) inside.push([cx, y, end + 0.092], back[j], back[(j + 1) % n]);
    dark.add(inside, HOLE, { mirror: !cannon });
  }

  if (cannon) return pipe(P.one ? x * P.one : x < 0.2 ? 0 : -x);
  if (!quad) return pipe(x);
  const gap = Math.max(radius * 1.12, 0.042),
    center = Math.max(x, gap * 2.05);
  pipe(center - gap);
  pipe(center + gap, 0.014);
}

export const KIT = ['scoop', 'flares', 'canards'];
// kit takes the body kit's colour, paint the car's (or its hood's), dark stays as it is.
export function bolts(S, style, { kit, paint, dark }) {
  if (style.scoop !== 'none') scoop(style.scoop, S, paint, dark);
  if (style.flares !== 'none') flares(style.flares, S, kit, dark);
  if (style.canards !== 'none') canards(style.canards, S, kit);
  if (style.exhaust !== 'stock') exhaust(style.exhaust, S, dark);
}
