// Movement, shared by the server (which decides) and the browser (which predicts).
import { boxes } from "./map.ts";
import { DT, HUMAN } from "./tuning.ts";

export const SPRINT = 1, CROUCH = 2, LIGHT = 4, FLY = 8;

export type Input = { seq: number; mx: number; mz: number; yaw: number; pitch: number; buttons: number };
export type Body = {
  x: number; y: number; z: number; // feet
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number;
  stamina: number; rest: number; tired: boolean;
  crouch: boolean; sprint: boolean; light: boolean;
};


export const newBody = ([x, y, z]: readonly [number, number, number]): Body => ({
  x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
  stamina: HUMAN.sprintSeconds, rest: 0, tired: false, crouch: false, sprint: false, light: true,
});

export const copyBody = (to: Body, from: Body) => {
  to.x = from.x; to.y = from.y; to.z = from.z;
  to.vx = from.vx; to.vy = from.vy; to.vz = from.vz;
  to.yaw = from.yaw; to.pitch = from.pitch;
  to.stamina = from.stamina; to.rest = from.rest; to.tired = from.tired;
  to.crouch = from.crouch; to.sprint = from.sprint; to.light = from.light;
};

/** Turns whatever arrived over the network into a safe input, or null. */
export function cleanInput(v: any): Input | null {
  if (!v || typeof v !== "object") return null;
  const { seq, yaw, pitch, buttons } = v;
  let { mx, mz } = v;
  if (!Number.isSafeInteger(seq) || !Number.isInteger(buttons)) return null;
  if (![mx, mz, yaw, pitch].every(Number.isFinite)) return null;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  return { seq, mx, mz, yaw: yaw % (Math.PI * 2), pitch: Math.max(-1.5, Math.min(1.5, pitch)), buttons };
}

// The building is made of straight boxes, so a player is an upright box too and collision is simple overlap tests.
const R = HUMAN.radius, SKIN = 1e-4;
const solid = boxes.map(({ c, s }) => ({
  x0: c[0] - s[0] / 2, x1: c[0] + s[0] / 2, y0: c[1] - s[1] / 2, y1: c[1] + s[1] / 2, z0: c[2] - s[2] / 2, z1: c[2] + s[2] / 2,
}));
type Solid = (typeof solid)[number];
const touching = (x: number, y: number, z: number, h: number): Solid[] =>
  solid.filter((s) => x + R > s.x0 && x - R < s.x1 && z + R > s.z0 && z - R < s.z1 && y + h > s.y0 && y < s.y1 - SKIN);

export type Point = { x: number; y: number; z: number };
/** How many solid things a straight line passes through. */
export function wallsBetween(a: Point, b: Point) {
  let n = 0;
  for (const s of solid) {
    let t0 = 0.001, t1 = 0.999;
    for (const [p, d, lo, hi] of [[a.x, b.x - a.x, s.x0, s.x1], [a.y, b.y - a.y, s.y0, s.y1], [a.z, b.z - a.z, s.z0, s.z1]]) {
      if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) t0 = 2; continue; }
      const u = (lo - p) / d, v = (hi - p) / d;
      t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    if (t0 < t1) n++;
  }
  return n;
}

/** Is there room to stand here, inside the building? */
export const fits = (b: Body) => !touching(b.x, b.y, b.z, HUMAN.standHeight).length && Math.abs(b.x) < 16 && b.z > -20 && b.z < 8 && b.y > -SKIN && b.y < 6;

/** Slides along one axis: climbs a low step, or stops at the face of whatever is in the way. */
function slide(b: Body, axis: "x" | "z", d: number, h: number) {
  if (!d) return;
  const x = axis === "x" ? b.x + d : b.x, z = axis === "z" ? b.z + d : b.z;
  const hits = touching(x, b.y, z, h);
  if (hits.length) {
    const top = Math.max(...hits.map((s) => s.y1));
    if (b.vy === 0 && top - b.y <= HUMAN.stepHeight && !touching(x, top, z, h).length) b.y = top;
    else {
      const lo = axis === "x" ? "x0" : "z0", hi = axis === "x" ? "x1" : "z1";
      if (d > 0) b[axis] = Math.max(b[axis], Math.min(...hits.map((s) => s[lo])) - R - SKIN);
      else b[axis] = Math.min(b[axis], Math.max(...hits.map((s) => s[hi])) + R + SKIN);
      b[axis === "x" ? "vx" : "vz"] = 0;
      return;
    }
  }
  b[axis] += d;
}

function fall(b: Body) {
  const reach = b.vy === 0 ? HUMAN.stepHeight + SKIN : -(b.vy - HUMAN.gravity * DT) * DT;
  let floor = -Infinity;
  for (const s of solid)
    if (b.x + R > s.x0 && b.x - R < s.x1 && b.z + R > s.z0 && b.z - R < s.z1 && s.y1 <= b.y + SKIN && s.y1 > floor) floor = s.y1;
  if (floor >= b.y - reach) { b.y = floor; b.vy = 0; }
  else { b.vy -= HUMAN.gravity * DT; b.y += b.vy * DT; }
}

/** Looking around the map: no walls, no floor, goes where you look. */
function fly(b: Body, i: Input) {
  const v = i.buttons & SPRINT ? HUMAN.flyFast : HUMAN.fly;
  const cos = Math.cos(i.pitch), sin = Math.sin(b.yaw), cy = Math.cos(b.yaw);
  b.x += (i.mx * cy - i.mz * sin * cos) * v * DT;
  b.z += (-i.mx * sin - i.mz * cy * cos) * v * DT;
  b.y += i.mz * Math.sin(i.pitch) * v * DT;
  b.vx = b.vy = b.vz = 0; b.crouch = b.sprint = false;
}

/** Advances one player by exactly one tick. Flying is only allowed where the caller says so. */
export function step(b: Body, i: Input, canFly = false) {
  const H = HUMAN;
  b.yaw = i.yaw; b.pitch = i.pitch;
  b.light = (i.buttons & LIGHT) !== 0;

  if (canFly && i.buttons & FLY) return fly(b, i);

  if (i.buttons & CROUCH) b.crouch = true;
  else if (b.crouch && !touching(b.x, b.y, b.z, H.standHeight).length) b.crouch = false;

  // Sprint only works going forward, and running dry locks it until some stamina is back
  const wants = (i.buttons & SPRINT) !== 0 && !b.crouch && i.mz > 0.3;
  b.sprint = wants && !b.tired && b.stamina > 0;
  if (b.sprint) {
    b.stamina = Math.max(0, b.stamina - DT);
    b.rest = 0;
    if (b.stamina < 1e-6) { b.stamina = 0; b.tired = true; }
  } else {
    b.rest = Math.min(H.recoverDelay, b.rest + DT);
    if (b.rest >= H.recoverDelay - 1e-6) b.stamina = Math.min(H.sprintSeconds, b.stamina + (H.sprintSeconds / H.recoverSeconds) * DT);
    if (b.stamina >= H.tiredUntil) b.tired = false;
  }

  const speed = b.crouch ? H.crouchWalk : b.sprint ? H.sprint : H.walk;
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  const wx = (i.mx * cos - i.mz * sin) * speed;
  const wz = (-i.mx * sin - i.mz * cos) * speed;
  const dx = wx - b.vx, dz = wz - b.vz, d = Math.hypot(dx, dz), max = H.accel * DT;
  const k = d > max ? max / d : 1;
  b.vx += dx * k; b.vz += dz * k;

  const height = b.crouch ? H.crouchHeight : H.standHeight;
  slide(b, "x", b.vx * DT, height);
  slide(b, "z", b.vz * DT, height);
  fall(b);
}
