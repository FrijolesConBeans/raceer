// Where bolt-on parts meet each car. The few numbers here say where to look; the shapes themselves (outline of the bumpers, line of
// the sills, height of the boot lid) are read off the car's own triangles, once per car, so parts follow the body they sit on.
import { loose } from './custom-parts.js';

// front, rear: [bottom of the bumper, where the wheel arch cuts it off]. sill: [bottom, front end, back end]. deck: half width a lip may
// use. out: the diffuser's [half width, height of its back edge]. edge, over: only for the Suzume, whose spoiler sits on the roof.
export const SHAPE = {
  kaze: { front: [0.19, 1.6], rear: [0.3, -1.77], sill: [0.135, 0.7, -0.88], deck: 0.74, out: [0.62, 0.3] },
  suzume: {
    front: [0.215, 1.45],
    rear: [0.3, -1.83],
    sill: [0.15, 0.62, -1.02],
    deck: 0.56,
    out: [0.6, 0.235],
    edge: -1.52,
    over: 0.13,
  },
  tsubame: { front: [0.165, 1.9], rear: [0.3, -1.5], sill: [0.12, 1.09, -0.68], deck: 0.7, out: [0.62, 0.3] },
  charger: { front: [0.2, 1.9], rear: [0.24, -1.95], sill: [0.2, 1.02, -1.08], deck: 0.8, out: [0.6, 0.25] },
  charger67: { front: [0.19, 1.9], rear: [0.24, -1.95], sill: [0.2, 1.02, -1.08], deck: 0.8, out: [0.6, 0.25] },
  gt: { front: [0.155, 1.62], rear: [0.19, -1.79], sill: [0.13, 0.73, -0.93], deck: 0.74, out: [0.37, 0.185] },
  gtwide: { front: [0.1, 1.53], rear: [0.17, -1.74], sill: [0.115, 0.78, -0.95], deck: 0.6, out: [0.5, 0.2] },
  c5: { front: [0.1, 1.68], rear: [0.17, -1.74], sill: [0.11, 0.78, -0.92], deck: 0.78, out: [0.45, 0.15] },
  mustang: { front: [0.1, 1.72], rear: [0.21, -1.72], sill: [0.125, 0.78, -0.84], deck: 0.66, out: [0.45, 0.2] },
  jeep: { front: [0.115, 1.94], rear: [0.18, -1.96], sill: [0.14, 0.98, -0.94], deck: 0.68, out: [0.5, 0.2] },
  a80: { front: [0.13, 1.62], rear: [0.185, -1.76], sill: [0.13, 0.82, -0.9], deck: 0.74, out: [0.53, 0.185] },
  m4: { front: [0.15, 1.82], rear: [0.19, -1.76], sill: [0.135, 1.0, -0.99], deck: 0.74, out: [0.6, 0.195] },
  svj: { front: [0.135, 1.76], rear: [0.19, -1.8], sill: [0.135, 0.94, -0.93], deck: 0.78, out: [0.76, 0.2] },
};
for (const [id, front, back, half] of [
  ['kaze', 2.2, -2.2, 0.9],
  ['suzume', 1.95, -2.0, 0.88],
  ['tsubame', 2.2, -2.15, 0.92],
  ['charger', 2.6, -2.66, 0.95],
  ['charger67', 2.6, -2.66, 0.95],
  ['gt', 2.13, -2.13, 0.95],
  ['gtwide', 2.06, -2.2, 0.92],
  ['c5', 2.28, -2.28, 0.9],
  ['mustang', 2.33, -2.32, 0.92],
  ['jeep', 2.42, -2.42, 0.94],
  ['a80', 2.25, -2.23, 0.9],
  ['m4', 2.35, -2.3, 0.9],
  ['svj', 2.4, -2.33, 0.98],
])
  Object.assign(SHAPE[id], {
    front0: front,
    back0: back,
    half,
    tube: [half - 0.1, SHAPE[id].sill[0] + 0.012, SHAPE[id].sill[2] + 0.05, SHAPE[id].sill[1] - 0.05],
  });

// Factory pieces that make way for a new one: whole loose parts inside a box, by the slot that replaces them.
export const FACTORY_PARTS = {
  kaze: {
    spoiler: [[-0.75, 0.85, -2.21, 0.75, 1.05, -1.82]],
    splitter: [[-0.71, 0.14, 1.85, 0.71, 0.17, 2.21]],
    diffuser: [[-0.48, 0.22, -2.2, 0.48, 0.38, -1.86]],
  },
  suzume: {
    spoiler: [[-0.7, 1.34, -1.88, 0.7, 1.5, -1.39]],
    splitter: [[-0.68, 0.16, 1.72, 0.68, 0.19, 2.0]],
    skirts: [[-0.91, 0.09, 0.56, 0.91, 0.34, 0.6]],
    diffuser: [[-0.91, 0.09, -1.96, 0.91, 0.34, -1.92]],
  },
  tsubame: {
    spoiler: [[-0.81, 0.81, -2.22, 0.81, 1.0, -1.81]],
    splitter: [[-0.72, 0.11, 1.95, 0.72, 0.23, 2.24, /black/]],
    diffuser: [[-0.54, 0.24, -2.15, 0.54, 0.41, -1.88]],
  },
  charger: {},
  charger67: {},
  gt: { spoiler: [[-0.72, 0.945, -2.16, 0.72, 1.2, -1.75]] },
  gtwide: {},
  c5: {},
  mustang: {},
  jeep: {},
  a80: {
    spoiler: [[-0.82, 0.84, -2.18, 0.82, 1.23, -1.66, /Quicksilver/]],
    splitter: [[-0.91, 0.085, 1.58, 0.91, 0.21, 2.32, /Quicksilver|Carbon satin/]],
    skirts: [[-0.97, 0.1, -0.94, 0.97, 0.26, 0.85]],
  },
  m4: {
    spoiler: [[-0.83, 0.97, -2.24, 0.83, 1.24, -1.89]],
    splitter: [[-0.93, 0.1, 1.79, 0.93, 0.145, 2.4]],
    skirts: [[-0.94, 0.12, -1.02, 0.94, 0.18, 1.04]],
    diffuser: [[-0.5, 0.12, -2.2, 0.5, 0.25, -1.93]],
  },
  svj: {
    spoiler: [[-0.9, 0.8, -2.33, 0.9, 1.11, -1.84, /Carbon aero/]],
    splitter: [
      [-0.97, 0.09, 1.71, 0.97, 0.14, 2.45],
      [-0.51, 0.1, 2.33, 0.51, 0.24, 2.48],
      [-1, 0.12, 1.75, 1, 0.29, 2.06, /Carbon aero/],
    ],
    skirts: [[-1.07, 0.11, -0.97, 1.07, 0.21, 0.99]],
    diffuser: [[-0.76, 0.11, -2.33, 0.76, 0.32, -1.82, /Carbon aero/]],
  },
};

// Number plates: middle of the plate on the car, how far the top leans in (degrees), and the factory plate it replaces.
export const PLATES = {
  kaze: [{ at: [0, 0.6, -2.206], hide: [-0.2, 0.55, -2.21, 0.2, 0.65, -2.18] }],
  suzume: [{ at: [0, 0.56, -2.022], hide: [-0.2, 0.48, -2.03, 0.2, 0.61, -1.99] }],
  tsubame: [{ at: [0, 0.512, -2.172], hide: [-0.2, 0.43, -2.18, 0.2, 0.56, -2.14] }],
  charger: [{ at: [0, 0.545, -2.722], hide: [-0.25, 0.46, -2.73, 0.25, 0.64, -2.69] }],
  charger67: [{ at: [0, 0.6, -2.722], hide: [-0.25, 0.51, -2.73, 0.25, 0.7, -2.69] }],
  gt: [{ at: [0, 0.537, -2.12], hide: [-0.23, 0.45, -2.13, 0.23, 0.62, -2.1] }, { at: [0, 0.43, 2.165] }],
  gtwide: [{ at: [0, 0.577, -2.172] }, { at: [0.202, 0.317, 1.978] }],
  c5: [{ at: [0, 0.53, -2.216] }],
  mustang: [{ at: [0, 0.775, -2.172] }],
  jeep: [{ at: [0, 0.725, -2.337] }],
  a80: [{ at: [0, 0.495, -2.207], hide: [-0.17, 0.42, -2.21, 0.17, 0.57, -2.18] }],
  m4: [
    { at: [0, 0.64, -2.35], hide: [-0.25, 0.58, -2.36, 0.25, 0.71, -2.32] },
    { at: [0, 0.405, 2.362], hide: [-0.27, 0.32, 2.33, 0.27, 0.45, 2.37] },
  ],
  svj: [{ at: [0, 0.268, -2.342], hide: [-0.23, 0.19, -2.336, 0.23, 0.34, -2.3] }],
};

// ---- Reading the car's shape.
const seen = new Map(),
  BINS = 30;
export function shape(S) {
  const key = S.id + (S.lite ? ' lite' : '');
  if (seen.has(key)) return seen.get(key);
  const H = SHAPE[S.id],
    [fy, fz] = H.front,
    [ry, rz] = H.rear,
    [sy, s1, s0] = H.sill,
    boxes = Object.values(FACTORY_PARTS[S.id]).flat();
  const nose = new Float32Array(BINS + 1),
    tail = new Float32Array(BINS + 1),
    chin = new Float32Array(BINS + 1),
    sill = new Float32Array(41),
    GX = 22,
    GZ = 60,
    z0 = H.back0 - 0.1,
    deck = new Float32Array(GX * GZ).fill(-1);
  const polar = (list, x, z) => {
    const a = (Math.atan2(Math.abs(x), Math.max(0, z)) / (Math.PI / 2)) * BINS,
      r = Math.hypot(x, z);
    if (z > -0.01) {
      const i = Math.round(a);
      list[i] = Math.max(list[i], r);
    }
  };
  const touch = (x, y, z) => {
    const ax = Math.abs(x);
    if (y >= fy && y <= fy + 0.075) polar(nose, ax, z - fz);
    if (y >= ry && y <= ry + 0.075) polar(tail, ax, rz - z);
    if (y > 0.28 && y < 0.36) polar(chin, ax, z - fz);
    if (y >= sy && y <= sy + 0.085 && z > s0 - 0.03 && z < s1 + 0.03) {
      const i = Math.round(((z - s0) / (s1 - s0)) * 40);
      if (i >= 0 && i <= 40) sill[i] = Math.max(sill[i], ax);
    }
  };
  for (const mesh of S.body.children) {
    if (!mesh.isMesh || mesh.userData.custom || !mesh.geometry.attributes.normal) continue;
    const g = mesh.geometry,
      p = g.attributes.position,
      I = ('whole' in mesh.userData ? mesh.userData.whole : g.index)?.array,
      n = I ? I.length : p.count;
    const gone = boxes.map(b => loose(mesh, b[6] || /./, b)).filter(Boolean);
    for (let t = 0; t < n; t += 3) {
      if (gone.some(h => h[t / 3])) continue;
      const [a, b, c] = [0, 1, 2].map(k => {
          const i = I ? I[t + k] : t + k;
          return [p.getX(i), p.getY(i), p.getZ(i)];
        }),
        low = Math.min(a[1], b[1], c[1]),
        back = Math.min(a[2], b[2], c[2]);
      if (low < 0.37) {
        const steps = Math.min(
          60,
          Math.ceil(
            Math.max(
              Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
              Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]),
              Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]),
            ) / 0.015,
          ) + 1,
        );
        for (let i = 0; i <= steps; i++)
          for (let j = 0; j <= steps - i; j++) {
            const u = i / steps,
              v = j / steps,
              w = 1 - u - v;
            touch(a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w);
          }
      }
      if (back < z0 + GZ * 0.015 && Math.max(a[1], b[1], c[1]) > 0.6) {
        // heights seen from above, on a grid of 5 by 1.5 cm
        const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if (Math.abs(den) < 1e-9) continue;
        for (
          let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) / 0.05 - 1e-4));
          i <= Math.min(GX - 1, Math.floor(Math.max(a[0], b[0], c[0]) / 0.05 + 1e-4));
          i++
        )
          for (
            let j = Math.max(0, Math.ceil((back - z0) / 0.015));
            j <= Math.min(GZ - 1, Math.floor((Math.max(a[2], b[2], c[2]) - z0) / 0.015));
            j++
          ) {
            const x = i * 0.05,
              z = z0 + j * 0.015,
              u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den,
              v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
            if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
            deck[i * GZ + j] = Math.max(deck[i * GZ + j], u * a[1] + v * b[1] + (1 - u - v) * c[1]);
          }
      }
    }
  }
  const smooth = (list, times) => {
    const a = Array.from(list);
    for (let i = 1; i < a.length; i++) if (!a[i]) a[i] = a[i - 1];
    for (let k = 0; k < times; k++) {
      const w = a.slice();
      for (let i = 0; i < a.length; i++) a[i] = (w[Math.max(0, i - 1)] + 2 * w[i] + w[Math.min(a.length - 1, i + 1)]) / 4;
    }
    return a;
  };
  const outline = (list, zc, dir) =>
    smooth(list, 3)
      .slice(0, -1)
      .map((r, i) => {
        const a = ((i / BINS) * Math.PI) / 2;
        return [Math.sin(a) * r, zc + dir * Math.cos(a) * r];
      });
  // Height of the body at (x, z). Past the edge of the boot it carries on from the last place that had one.
  const top = (x, z) => {
    const u = Math.min(GX - 1.001, Math.abs(x) / 0.05),
      v = Math.min(GZ - 1.001, Math.max(0, (z - z0) / 0.015)),
      i = Math.floor(u),
      at = (q, w) => {
        let j = Math.floor(w),
          f = w - j;
        const read = k => {
          while (k < GZ - 1 && deck[q * GZ + k] < 0) k++;
          return deck[q * GZ + k];
        };
        return read(j) * (1 - f) + read(Math.min(GZ - 1, j + 1)) * f;
      };
    return at(i, v) * (1 - u + i) + at(i + 1, v) * (u - i);
  };
  // The edge of the boot: coming from behind, the first place near the top of the tail that lies flat for a while.
  const lid = Math.max(...[0, 0.2, 0.4].map(x => top(x, H.back0 + 0.22))) - 0.16,
    flat = (x, z) => {
      const y = top(x, z);
      return (
        deck[Math.round(x / 0.05) * GZ + Math.max(0, Math.round((z - z0) / 0.015))] > lid &&
        top(x, z + 0.03) - y < 0.017 &&
        top(x, z + 0.06) - y < 0.034
      );
    };
  const edge = smooth(
    Array.from({ length: 21 }, (_, i) => {
      const x = (i / 20) * H.deck;
      if (H.edge) return H.edge + 0.1 * (x / H.deck) ** 2;
      let z = H.back0 - 0.06;
      while (z < H.back0 + 0.5 && !flat(x, z)) z += 0.008;
      return z;
    }),
    8,
  );
  const even = (f, half, n) => {
    const a = Array.from({ length: n + 1 }, (_, i) => f((i / n) * half)),
      m = [a[2], a[1], ...a];
    return smooth(m, 6).slice(2);
  }; // a height along the car's width, without the small steps of the grid
  const out = {
    even,
    nose: outline(nose, fz, 1),
    tail: outline(tail, rz, -1),
    chin: outline(chin, fz, 1),
    sill: smooth(sill, 2).map((x, i) => [x, s0 + ((s1 - s0) * i) / 40]),
    top,
    edge: x => {
      const u = Math.min(19.999, (Math.abs(x) / H.deck) * 20),
        i = Math.floor(u);
      return edge[i] * (1 - u + i) + edge[i + 1] * (u - i);
    },
  };
  seen.set(key, out);
  return out;
}
