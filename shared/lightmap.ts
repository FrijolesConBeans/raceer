// Where each visible wall face sits in the baked light picture. The bake tool and the game both use this, so they always agree.
import { boxes, exitAreas, inside, rooms } from "./map.ts";
import { toSolid } from "./sim.ts";

export const DENSITY = 4; // light samples per metre
export const WIDTH = 1024;
export const RANGE = 8; // brightest value stored
export type Face = { box: number; axis: 0 | 1 | 2; sign: 1 | -1; w: number; h: number; x: number; y: number };

const S = boxes.map(toSolid);
const lo = (i: number, k: number) => (k === 0 ? S[i].x0 : k === 1 ? S[i].y0 : S[i].z0), hi = (i: number, k: number) => (k === 0 ? S[i].x1 : k === 1 ? S[i].y1 : S[i].z1);
export const solidAt = (x: number, y: number, z: number) => S.some((s) => x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && z > s.z0 && z < s.z1);
const near = [[-42, -37.5, -17, -12], [-3, 3, 25.5, 30.5]] as const; // the two tunnels, doors included
const indoors = (x: number, y: number, z: number) => y > 0 && y < 6 && (rooms.some((r) => inside(r.area, { x, z })) || near.some((a) => inside([...a], { x, z })) || exitAreas.some((a) => inside(a, { x, z })));

/** Two directions along a face, as axis numbers: across (u) and up (v). */
export const along = (axis: 0 | 1 | 2): [number, number] => (axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1]);
/** The point on a face at u, v (0 to 1), lifted off the surface a little. */
export function pointOn(f: Face, u: number, v: number, lift = 0.02): [number, number, number] {
  const p: [number, number, number] = [0, 0, 0], [a, b] = along(f.axis);
  p[f.axis] = (f.sign > 0 ? hi(f.box, f.axis) : lo(f.box, f.axis)) + f.sign * lift;
  p[a] = lo(f.box, a) + (hi(f.box, a) - lo(f.box, a)) * u; p[b] = lo(f.box, b) + (hi(f.box, b) - lo(f.box, b)) * v;
  return p;
}

export function layout() {
  const faces: Face[] = [];
  S.forEach((_, box) => {
    for (const axis of [0, 1, 2] as const) for (const sign of [1, -1] as const) {
      const [a, b] = along(axis), f: Face = { box, axis, sign, x: 0, y: 0, w: Math.min(WIDTH, Math.ceil((hi(box, a) - lo(box, a)) * DENSITY) + 1), h: Math.ceil((hi(box, b) - lo(box, b)) * DENSITY) + 1 };
      // Skip faces nobody can ever see: buried in another block, or outside the building
      const nu = Math.max(2, Math.ceil(f.w / 4)), nv = Math.max(2, Math.ceil(f.h / 4)); let shown = false;
      for (let i = 0; i <= nu && !shown; i++) for (let j = 0; j <= nv && !shown; j++) { const p = pointOn(f, 0.02 + (0.96 * i) / nu, 0.02 + (0.96 * j) / nv); shown = indoors(...p) && !solidAt(...p); }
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
