// Bolt-on body parts: spoiler, front splitter, side skirts, rear diffuser. They are swept along the car's own outline (custom-fit.js)
// and always reach a little way into the body, so there is no gap and nothing floats. All of them together are two draws: one in the
// car's paint, one in black and metal.
import * as T from 'three';
import { Solid, box, cut, likeSkin, loft, loose, partsOf, rod, shade } from './custom-parts.js';
import { FACTORY_PARTS, SHAPE, shape } from './custom-fit.js';
import { PAINT, bodyMaterial, plainCoat } from './custom-paint.js';
import { KIT, bolts, pipes } from './custom-kit.js';
import { lookOption } from './custom-options.js';

const SLOTS = ['spoiler', 'splitter', 'skirts', 'diffuser'];
const GLOSS = shade('#08090b', 0.16, 0.2),
  CARBON = shade('#15171b', 0.4, 0.25),
  METAL = shade('#aab0b7', 0.25, 0.9);
const mix = (a, b, t) => a + (b - a) * t,
  ease = t => t * t * (3 - 2 * t);

// Factory wings, lips and flaps leave while a new part is in their place.
export function trim(S, style) {
  for (const slot of SLOTS) {
    const boxes = FACTORY_PARTS[S.id][slot];
    if (!boxes) continue;
    const on = style[slot] !== 'none';
    for (const mesh of S.meshes()) {
      if (!on) {
        cut(mesh, slot, null);
        continue;
      }
      if (mesh.userData.cuts?.has(slot)) continue;
      let hit = null;
      for (const b of boxes) {
        const h = loose(mesh, b[6] || /./, b);
        if (h) {
          if (!hit) hit = h;
          else
            h.forEach((v, i) => {
              if (v) hit[i] = 1;
            });
        }
      }
      if (hit) cut(mesh, slot, hit);
    }
  }
}

// The outline from the right wheel arch round the middle to the left one, with the way out at every point. s: 0 middle, 1 at the arch.
function around(half) {
  const all = [
      ...half
        .slice(1)
        .reverse()
        .map(([x, z]) => [-x, z]),
      ...half,
    ],
    n = all.length;
  return all.map(([x, z], i) => {
    const a = all[Math.max(0, i - 1)],
      b = all[Math.min(n - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / l,
      nz = -(b[0] - a[0]) / l;
    if (nx * x + nz * (z - half.at(-1)[1]) < 0) {
      nx = -nx;
      nz = -nz;
    }
    return { x, z, nx, nz, s: Math.abs(i - (n - 1) / 2) / ((n - 1) / 2) };
  });
}
// Sweep a convex section, given as [out, y] corners, along an outline.
const sweep = (path, section) => {
  const rings = path.map(p => section(p.s, p).map(([o, y]) => [p.x + p.nx * o, y, p.z + p.nz * o]));
  const [a, b, c] = rings[rings.length >> 1],
    n = path[path.length >> 1],
    q = rings[(rings.length >> 1) + 1][0];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [q[0] - a[0], q[1] - a[1], q[2] - a[2]],
    f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    mid = rings[rings.length >> 1].reduce((s, r) => r.map((k, i) => s[i] + k / rings[0].length), [0, 0, 0]);
  const out = [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], (a[2] + b[2]) / 2 - mid[2]];
  return loft(f[0] * out[0] + f[1] * out[1] + f[2] * out[2] > 0 ? rings : rings.map(r => [...r].reverse()));
}; // faces must look outwards, whichever way the outline runs
const plank = (into, out, top, thick, nose = 0.4) => [
  [into, top],
  [into, top - thick],
  [out - thick * nose, top - thick],
  [out, top - thick * 0.62],
  [out, top - thick * 0.3],
  [out - thick * nose, top],
];
const wall = (into, out, low, high) => [
  [into, high],
  [into, low],
  [out, low],
  [out, high],
];
// A flat plate standing up: corners are [a, y] in its own plane, from .. to is its thickness.
const fin = (corners, x, thick, plane = 'x') => {
  const n = corners.length,
    at = e => corners.map(([z, y]) => (plane === 'x' ? [x + e, y, z] : [z, y, x + e])),
    A = at(-thick / 2),
    B = at(thick / 2),
    out = [];
  const c2 = corners.map(p => new T.Vector2(...p)),
    faces = T.ShapeUtils.triangulateShape(c2, []),
    turn = T.ShapeUtils.area(c2) > 0 ? 1 : 0;
  for (const [i, j, k] of faces)
    out.push(...(turn ? [B[i], B[k], B[j], A[i], A[j], A[k]] : [B[i], B[j], B[k], A[i], A[k], A[j]]));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push(...(turn ? [A[i], B[j], A[j], A[i], B[i], B[j]] : [A[i], A[j], B[j], A[i], B[j], B[i]]));
  }
  return out;
};

function splitter(kind, S, F, black) {
  const [low] = SHAPE[S.id].front,
    path = around(F.nose).filter(p => p.s < 0.985),
    race = kind === 'race',
    reach = race ? 0.085 : 0.034,
    thick = race ? 0.015 : 0.022,
    y = low + 0.004;
  black.add(
    sweep(path, s => plank(-0.16, reach * (1 - 0.55 * ease(Math.max(0, (s - 0.72) / 0.28))), y, thick)),
    race ? CARBON : GLOSS,
  );
  black.add(
    sweep(path, () => wall(-0.035, -0.012, y - 0.004, y + 0.062)),
    CARBON,
  ); // behind the bumper's edge: closes any gap above the plate
  if (!race) return;
  for (const e of [-1, 1]) {
    // two stays, and a fence at each end
    const chin = F.chin.reduce((b, p) => (Math.abs(p[0] - 0.34) < Math.abs(b[0] - 0.34) ? p : b)),
      foot = F.nose.reduce((b, p) => (Math.abs(p[0] - 0.36) < Math.abs(b[0] - 0.36) ? p : b));
    black.add(
      rod([foot[0] * e, y - 0.004, foot[1] + reach * 0.72], [chin[0] * e, 0.325, chin[1] - 0.02], 0.0045, 0.0045, 8),
      METAL,
    );
    black.add(
      rod([foot[0] * e, y - 0.002, foot[1] + reach * 0.72], [foot[0] * e, y + 0.006, foot[1] + reach * 0.72], 0.011, 0.009, 10),
      METAL,
    );
    const side = path.filter(p => Math.sign(p.x) === e && p.s > 0.7 && p.s < 0.93).sort((a, b) => a.s - b.s),
      ring = side.map((p, i) => {
        const t = i / (side.length - 1),
          o = reach * (1 - 0.55 * ease(Math.max(0, (p.s - 0.72) / 0.28))) - 0.007,
          h = 0.05 * Math.sin(Math.PI * (0.12 + 0.6 * t));
        return [
          [o - 0.003, y - 0.004],
          [o + 0.003, y - 0.004],
          [o + 0.003, y + h],
          [o - 0.003, y + h],
        ].map(([q, v]) => [p.x + p.nx * q, v, p.z + p.nz * q]);
      });
    black.add(loft(e > 0 ? ring : ring.map(r => [...r].reverse())), CARBON);
  }
}

function skirts(kind, S, F, black) {
  const [low] = SHAPE[S.id].sill,
    n = F.sill.length,
    race = kind === 'race',
    y = low + 0.004,
    reach = race ? 0.062 : 0.03,
    thick = race ? 0.013 : 0.024,
    end = s => ease(Math.min(1, s / 0.1)) * ease(Math.min(1, (1 - s) / 0.06));
  const path = F.sill.map(([x, z], i) => {
    const a = F.sill[Math.max(0, i - 1)],
      b = F.sill[Math.min(n - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x, z, nx: (b[1] - a[1]) / l, nz: -(b[0] - a[0]) / l, s: 1 - i / (n - 1) };
  }); // s: 0 at the front wheel
  black.add(
    sweep(path, s => plank(-0.1, mix(-0.004, reach, end(s)), y, thick)),
    race ? CARBON : GLOSS,
    { mirror: true },
  );
  black.add(
    sweep(path, () => wall(-0.045, -0.01, y - 0.004, y + 0.06)),
    CARBON,
    { mirror: true },
  );
  if (!race) return;
  const back = path.filter(p => p.s > 0.74 && p.s < 0.985).reverse();
  black.add(
    sweep(back.reverse(), s => {
      const t = (s - 0.74) / 0.25,
        o = reach * end(s) - 0.006,
        h = 0.088 * ease(Math.min(1, t * 1.15)) * (t > 0.93 ? 0.75 : 1);
      return wall(o - 0.006, o, y - 0.004, y + 0.004 + h);
    }),
    CARBON,
    { mirror: true },
  ); // a fence that climbs towards the back wheel
  for (const s of [0.24, 0.46]) {
    const p = path.reduce((b, q) => (Math.abs(q.s - s) < Math.abs(b.s - s) ? q : b));
    black.add(rod([p.x + reach * 0.75, y - 0.002, p.z], [p.x - 0.015, y + 0.075, p.z], 0.004, 0.004, 8), METAL, { mirror: true });
  }
}

function diffuser(kind, S, F, black) {
  const H = SHAPE[S.id],
    [half, y] = H.out,
    race = kind === 'race',
    reach = race ? 0.07 : 0.026,
    thick = 0.014,
    zf = H.rear[1] - 0.02,
    yf = Math.min(0.15, y - 0.012),
    bottom = Math.max(race ? 0.098 : 0.112, y - (race ? 0.125 : 0.085)),
    wide = race ? half : half * 0.94;
  const back = x => {
    const t = F.tail,
      a = Math.abs(x);
    for (let i = 1; i < t.length; i++)
      if (t[i][0] >= a) {
        const f = (a - t[i - 1][0]) / (t[i][0] - t[i - 1][0] || 1);
        return mix(t[i - 1][1], t[i][1], f);
      }
    return t.at(-1)[1];
  };
  const xs = Array.from({ length: 21 }, (_, i) => mix(-wide, wide, i / 20)),
    ends = x => reach * (1 - 0.5 * (Math.abs(x) / wide) ** 6),
    lip = x => back(x) - ends(x);
  black.add(
    loft(
      xs.map(x => {
        const z = lip(x);
        return [
          [x, yf, zf],
          [x, yf - thick, zf],
          [x, y - thick, z + 0.012],
          [x, y - thick * 0.4, z],
          [x, y, z + 0.004],
        ];
      }),
    ),
    CARBON,
  ); // the ramp
  black.add(
    loft(
      xs.map(x => {
        const z = back(x) + 0.014,
          h = Math.max(0.05, H.rear[0] + 0.055 - y);
        return [
          [x, y + h, z + 0.03],
          [x, y - 0.006, z + 0.03],
          [x, y - 0.006, z],
          [x, y + h, z],
        ];
      }),
    ),
    CARBON,
  ); // closes the gap up to the bumper
  const fins = race ? [-0.94, -0.62, -0.31, 0.31, 0.62, 0.94] : [-0.82, -0.3, 0.3, 0.82];
  for (const f of fins) {
    const x = f * wide,
      z = lip(x),
      tall = race && Math.abs(f) > 0.9,
      low = tall ? bottom - 0.004 : bottom,
      front = zf - (race ? 0.02 : 0.12),
      on = q => mix(y, yf, (q - z) / (zf - z)) - thick * 0.7;
    black.add(
      fin(
        [
          [front, on(front)],
          [mix(front, z, 0.35), mix(on(mix(front, z, 0.35)), low, 0.8)],
          [z + 0.03, low],
          [z - (race ? 0.01 : 0), mix(low, y, 0.3)],
          [z + (race ? 0.002 : 0.006), y - thick * 0.5],
        ],
        x,
        race ? 0.008 : 0.01,
      ),
      GLOSS,
    );
  }
}

// ---- Spoilers
function lip(kind, S, F, paint) {
  const H = SHAPE[S.id],
    duck = kind === 'duck',
    span = H.deck,
    tall = (duck ? 0.078 : 0.032) * (H.edge ? 0.55 : 1),
    toe = duck ? 0.17 : 0.085,
    over = (duck ? 0.045 : 0.014) + (H.over || 0) * (duck ? 1.25 : 0.45),
    rings = [];
  const N = 20,
    T5 = [0, 0.25, 0.5, 0.75, 1],
    line = T5.map(t => F.even(x => F.top(x, F.edge(x) + toe * (1 - t)), span, N)); // the boot under it, from its front edge to its back
  for (let i = -N; i <= N; i++) {
    const j = Math.abs(i),
      x = (i / N) * span,
      k = j / N,
      fade = 1 - k ** 6,
      E = F.edge(x),
      h = tall * fade,
      o = over * (1 - 0.5 * k ** 4),
      y1 = line[4][j],
      rise = h * (1 + (o / toe) * 0.9);
    const up = T5.map((t, n) => [x, line[n][j] + h * t ** 1.7 - 0.006 * (1 - t) - (1 - fade) * 0.006, E + toe * (1 - t)]); // the top sweeps up from flush with the boot
    rings.push([
      [x, line[0][j] - 0.024, E + toe],
      ...up,
      [x, y1 + rise + 0.002, E - o],
      [x, y1 + rise - 0.011 * (0.4 + 0.6 * fade), E - o + 0.002],
      [x, y1 + h * 0.25 - 0.016, E - o * 0.25 + 0.004],
      [x, y1 - 0.034, E + 0.022],
    ]);
  }
  paint.add(loft(rings.reverse()), S.stockPaint, { crease: 40 });
}

function wing(kind, S, F, paint, black) {
  const H = SHAPE[S.id],
    big = kind === 'gt',
    E = F.edge(0),
    roof = !!H.edge,
    half = (big ? Math.min(0.8, H.half * 0.88) : Math.min(0.7, H.deck * 0.93)) * (roof ? 0.84 : 1),
    chord = big ? 0.265 : 0.205,
    fat = big ? 0.62 : 0.8,
    rise = big ? (roof ? 0.19 : 0.255) : roof ? 0.105 : 0.15,
    pitch = ((big ? 9 : 6) * Math.PI) / 180;
  const sx = big ? half * 0.52 : half * 0.66,
    base = F.top(sx, E + 0.08),
    y0 = Math.max(base, F.top(0, E + 0.08)) + rise,
    zMid = E + (big ? 0.035 : 0.055) - (roof ? 0.045 : 0),
    droop = x => (big ? 0 : -0.03 * (Math.abs(x) / half) ** 4);
  // The blade: upside-down aerofoil, back edge up. u runs from the front edge (0) to the back (1).
  const foil = (x, scale) => {
    const c = chord * scale,
      N = 9,
      up = [],
      low = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N,
        th =
          ((5 * 0.115 * c * fat) / 0.62) *
            (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4) *
            0.62 +
          0.0012,
        camber = -0.055 * c * 4 * u * (1 - u);
      up.push([u, camber + th]);
      if (i && i < N) low.unshift([u, camber - th]);
    }
    return [...up, ...low].map(([u, y]) => {
      const z = (0.5 - u) * c;
      return [
        x,
        y0 + droop(x) + y * Math.cos(pitch) + (u - 0.5) * c * Math.sin(pitch),
        zMid + z * Math.cos(pitch) - y * Math.sin(pitch),
      ];
    });
  };
  const xs = big ? [-1, 1] : [-1, -0.97, -0.9, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.9, 0.97, 1],
    blade = loft(xs.map(k => foil(k * half, big ? 1 : 1 - 0.3 * Math.abs(k) ** 9)).reverse());
  (big ? black : paint).add(blade, big ? CARBON : S.stockPaint, { crease: 40 });
  const under = z => y0 + (zMid - z) * Math.tan(pitch) - 0.01;
  for (const e of [-1, 1]) {
    const x = sx * e,
      t = big ? 0.009 : 0.016,
      e0 = Math.max(E, F.edge(x)),
      z1 = e0 + (big ? 0.165 : 0.14) - (roof ? 0.02 : 0),
      z0 = e0 + (big ? 0.05 : 0.055) - (roof ? 0.01 : 0),
      sit = z => F.top(x, z);
    const ring = (f, wide = t) => {
      const q = ease(f),
        a = mix(z1, zMid + chord * 0.2, q),
        b = mix(z0, zMid - chord * 0.16, q);
      return [
        [-wide / 2, a],
        [wide / 2, a],
        [wide / 2, b],
        [-wide / 2, b],
      ].map(([d, z]) => [x + d, f < 1 ? mix(sit(z) - 0.014, under(z), f) : under(z) - (big ? 0 : 0.003), z]);
    };
    black.add(loft([0, 0.2, 0.4, 0.6, 0.8, 1].map(f => ring(f))), big ? CARBON : GLOSS);
    const pad = (z, d, h) => [x + d, sit(z) + h, z],
      P = [
        [-0.024, z1 + 0.018],
        [0.024, z1 + 0.018],
        [0.024, z0 - 0.014],
        [-0.024, z0 - 0.014],
      ];
    black.add(loft([P.map(([d, z]) => pad(z, d, -0.014)), P.map(([d, z]) => pad(z, d * 0.92, 0.006))]), GLOSS); // the foot, bolted flat on the body
    if (big)
      for (const z of [z1 + 0.004, z0])
        black.add(rod([x + 0.016 * e, sit(z) - 0.004, z], [x + 0.016 * e, sit(z) + 0.011, z], 0.0055, 0.0048, 8), METAL);
    if (!big) {
      const X = half * e,
        y = y0 + droop(half),
        c = chord * 0.74;
      black.add(
        fin(
          [
            [zMid + c * 0.54, y - 0.026],
            [zMid + c * 0.56, y + 0.006],
            [zMid + c * 0.3, y + 0.022],
            [zMid - c * 0.5, y + 0.036],
            [zMid - c * 0.6, y + 0.03],
            [zMid - c * 0.58, y - 0.03],
          ],
          X,
          0.007,
        ),
        GLOSS,
      );
    }
    if (big) {
      const X = half * e,
        c = chord;
      black.add(
        fin(
          [
            [zMid + c * 0.58, y0 - 0.055],
            [zMid + c * 0.6, y0 + 0.012],
            [zMid + c * 0.42, y0 + 0.034],
            [zMid - c * 0.52, y0 + 0.06],
            [zMid - c * 0.6, y0 + 0.052],
            [zMid - c * 0.6, y0 - 0.062],
            [zMid - c * 0.2, y0 - 0.072],
          ],
          X,
          0.007,
        ),
        CARBON,
      );
    }
  }
  if (big) {
    const z = zMid - chord * 0.485,
      y = under(z) + 0.02;
    black.add(box(half * 2 - 0.006, 0.017, 0.0035, [0, y, z]), GLOSS);
  } // a small upright strip along the back edge
}

// Everything that takes the body kit's colour. In black it shares the car's skin; in the car's colour it joins the painted panels;
// in a colour of its own, or carbon, it gets a coat of paint of its own.
function kitSolid(style, paint, black, S) {
  if (style.kit === 'stock') return { kit: black };
  const into = style.kit === 'body' ? paint : new Solid(),
    look = style.kit === 'body' ? S.stockPaint : shade('#15171b', 0.3, 0.2);
  return { kit: { add: (tris, was, o) => (was === METAL ? black.add(tris, was, o) : into.add(tris, look, o)) }, own: style.kit === 'body' ? null : into };
}
export function aero(S, style) {
  trim(S, style);
  pipes(S, style.exhaust !== 'stock');
  for (const m of S.aero || []) {
    m.removeFromParent();
    m.geometry.dispose();
  }
  if (S.kitPaint) {
    S.release(S.kitPaint);
    S.kitPaint.dispose();
    S.kitPaint = null;
  }
  S.aero = null;
  if ([...SLOTS, ...KIT].every(k => style[k] === 'none') && style.exhaust === 'stock') return;
  const paint = new Solid(),
    black = new Solid();
  S.stockPaint ||= stockPaint(S);
  const { kit, own } = kitSolid(style, paint, black, S),
    F = SLOTS.some(k => style[k] !== 'none') && shape(S);
  if (style.splitter !== 'none') splitter(style.splitter, S, F, kit);
  if (style.skirts !== 'none') skirts(style.skirts, S, F, kit);
  if (style.diffuser !== 'none') diffuser(style.diffuser, S, F, kit);
  if (style.spoiler === 'lip' || style.spoiler === 'duck') lip(style.spoiler, S, F, style.kit === 'stock' ? paint : kit);
  else if (style.spoiler !== 'none') wing(style.spoiler, S, F, style.kit === 'stock' ? paint : kit, kit);
  // The 350Z's factory hood is blue and its spare panels are white, so on factory paint a scoop is blue too, not painted.
  const factoryHood = S.id === 'gt' && style.paint === 'stock' && style.hood === 'stock';
  S.hoodPaint = factoryHood ? shade('#27265c', 0.32, 0.3) : S.stockPaint;
  bolts(S, style, { kit, paint: factoryHood ? black : paint, dark: black });
  if (own && !own.empty) {
    S.kitPaint = likeSkin(S.skin, S.lite ? T.MeshStandardMaterial : T.MeshPhysicalMaterial);
    plainCoat(S.kitPaint, lookOption('kit', style.kit));
    S.adopt(S.kitPaint);
  }
  S.aero = [
    [paint, bodyMaterial(S), 'custom panels'],
    [black, S.skin, 'custom aero'],
    [own || new Solid(), S.kitPaint, 'custom kit'],
  ]
    .filter(x => !x[0].empty)
    .map(([solid, m, name]) => {
      const o = new T.Mesh(solid.geometry(), m);
      o.name = name;
      o.userData.custom = true;
      o.castShadow = o.receiveShadow = !S.lite;
      S.body.add(o);
      return o;
    });
}
export const repaintAero = S => {
  for (const m of S.aero || []) if (m.name === 'custom panels') m.material = bodyMaterial(S);
};

// The factory paint as numbers, for panels that share the skin's material.
function stockPaint(S) {
  for (const m of S.shared)
    for (const [name, a] of partsOf(m))
      if (PAINT[S.id].skin.test(name)) {
        const c = m.geometry.attributes.color,
          s = m.geometry.attributes.aSkin;
        return { color: new T.Color(c.getX(a), c.getY(a), c.getZ(a)), rough: s.getX(a), metal: s.getY(a) };
      }
  return shade(PAINT[S.id].stock, 0.3, 0.3);
}
