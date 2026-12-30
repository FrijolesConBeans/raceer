// Where each visible wall face sits in the baked light picture. The bake tool and the game both use this, so they always agree.
import type { World } from "./world.ts";

export const DENSITY = 4; // light samples per metre
export const WIDTH = 1024;
export const RANGE = 8; // brightest value stored
export type Face = { box: number; axis: 0 | 1 | 2; sign: 1 | -1; w: number; h: number; x: number; y: number };

const lo = (w: World, i: number, k: number) => { const s = w.solids[i]; return k === 0 ? s.x0 : k === 1 ? s.y0 : s.z0; }, hi = (w: World, i: number, k: number) => { const s = w.solids[i]; return k === 0 ? s.x1 : k === 1 ? s.y1 : s.z1; };

/** Two directions along a face, as axis numbers: across (u) and up (v). */
export const along = (axis: 0 | 1 | 2): [number, number] => (axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1]);
/** The point on a face at u, v (0 to 1), lifted off the surface a little. */
export function pointOn(world: World, f: Face, u: number, v: number, lift = 0.02): [number, number, number] {
  const p: [number, number, number] = [0, 0, 0], [a, b] = along(f.axis);
  p[f.axis] = (f.sign > 0 ? hi(world, f.box, f.axis) : lo(world, f.box, f.axis)) + f.sign * lift;
  p[a] = lo(world, f.box, a) + (hi(world, f.box, a) - lo(world, f.box, a)) * u; p[b] = lo(world, f.box, b) + (hi(world, f.box, b) - lo(world, f.box, b)) * v;
  return p;
}

export function layout(world: World) {
  const near = world.def.exitAreas.map(([a, b, c, d]) => [a - 1.5, b + 1.5, c - 1.5, d + 1.5]); // the tunnels behind the exits, doors included
  const indoors = (x: number, y: number, z: number) => !!world.roomAt({ x, y, z }) || near.some(([a, b, c, d]) => x > a && x < b && z > c && z < d && y > 0 && y < 6);
  const faces: Face[] = [];
  world.def.boxes.forEach((def, box) => {
    if (def.unseen) return;
    for (const axis of [0, 1, 2] as const) for (const sign of [1, -1] as const) {
      const [a, b] = along(axis), f: Face = { box, axis, sign, x: 0, y: 0, w: Math.min(WIDTH, Math.ceil((hi(world, box, a) - lo(world, box, a)) * DENSITY) + 1), h: Math.ceil((hi(world, box, b) - lo(world, box, b)) * DENSITY) + 1 };
      // Skip faces nobody can ever see: buried in another block, or outside the building
      const nu = Math.max(2, Math.ceil(f.w / 4)), nv = Math.max(2, Math.ceil(f.h / 4)); let shown = false;
      for (let i = 0; i <= nu && !shown; i++) for (let j = 0; j <= nv && !shown; j++) { const p = pointOn(world, f, 0.02 + (0.96 * i) / nu, 0.02 + (0.96 * j) / nv); shown = indoors(...p) && !world.solidAt(...p); }
      if (shown) faces.push(f);
    }
  });
  let x = 0, y = 0, row = 0;
  for (const f of [...faces].sort((p, q) => q.h - p.h)) {
    if (x + f.w > WIDTH) { x = 0; y += row; row = 0; }
    f.x = x; f.y = y; x += f.w; row = Math.max(row, f.h);
  }
  let height = 64; while (height < y + row) height *= 2;
  return { faces, height };
}
