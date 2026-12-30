// Movement, shared by the server (which decides) and the browser (which predicts).
import { boxes, rooms, inside, type Box } from "./map.ts";
import { DT, HUMAN, MONSTER } from "./tuning.ts";

export const SPRINT = 1, CROUCH = 2, LIGHT = 4, FLY = 8, FIRE = 16, USE = 32, RELOAD = 64, LUNGE = 128, SNEAK = 256;

export type Input = { seq: number; mx: number; mz: number; yaw: number; pitch: number; buttons: number; at?: number };
export type Body = {
  x: number; y: number; z: number; // feet
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number;
  stamina: number; rest: number; tired: boolean;
  crouch: boolean; sprint: boolean; light: boolean;
  lunge: number; lungeWait: number; // seconds left in the leap, and until the next one
};


export const newBody = ([x, y, z]: readonly [number, number, number]): Body => ({
  x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
  stamina: HUMAN.sprintSeconds, rest: 0, tired: false, crouch: false, sprint: false, light: true, lunge: 0, lungeWait: 0,
});

export const copyBody = (to: Body, from: Body) => {
  to.x = from.x; to.y = from.y; to.z = from.z;
  to.vx = from.vx; to.vy = from.vy; to.vz = from.vz;
  to.yaw = from.yaw; to.pitch = from.pitch;
  to.stamina = from.stamina; to.rest = from.rest; to.tired = from.tired;
  to.crouch = from.crouch; to.sprint = from.sprint; to.light = from.light;
  to.lunge = from.lunge; to.lungeWait = from.lungeWait;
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
  return { seq, mx, mz, yaw: yaw % (Math.PI * 2), pitch: Math.max(-1.5, Math.min(1.5, pitch)), buttons, at: Number.isFinite(v.at) ? v.at : 0 };
}

// The building is made of straight boxes, so a player is an upright box too and collision is simple overlap tests.
const SKIN = 1e-4;
export type Solid = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
export const toSolid = ({ c, s }: Box): Solid => ({ x0: c[0] - s[0] / 2, x1: c[0] + s[0] / 2, y0: c[1] - s[1] / 2, y1: c[1] + s[1] / 2, z0: c[2] - s[2] / 2, z1: c[2] + s[2] / 2 });
const solid = boxes.map(toSolid);
/** What can differ from room to room: which doors are shut, who is the monster, whether flying is allowed. */
export type Env = { shut?: Solid[]; monster?: boolean; fly?: boolean };
const NONE: Solid[] = [];

function touching(x: number, y: number, z: number, h: number, r: number, shut: Solid[]) {
  const hits: Solid[] = [];
  for (const list of [solid, shut]) for (const s of list)
    if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && y + h > s.y0 && y < s.y1 - SKIN) hits.push(s);
  return hits;
}

export type Point = { x: number; y: number; z: number };
/** Where along a line (0 to 1) each solid thing is entered, or -1. */
function enters(s: Solid, a: Point, b: Point) {
  let t0 = 0.001, t1 = 0.999;
  for (let k = 0; k < 3; k++) {
    const p = k === 0 ? a.x : k === 1 ? a.y : a.z, d = (k === 0 ? b.x : k === 1 ? b.y : b.z) - p;
    const lo = k === 0 ? s.x0 : k === 1 ? s.y0 : s.z0, hi = k === 0 ? s.x1 : k === 1 ? s.y1 : s.z1;
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return -1; continue; }
    const u = (lo - p) / d, v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return -1;
  }
  return t0;
}
/** How many solid things a straight line passes through. */
export function wallsBetween(a: Point, b: Point, shut = NONE) {
  let n = 0;
  for (const s of solid) if (enters(s, a, b) >= 0) n++;
  for (const s of shut) if (enters(s, a, b) >= 0) n++;
  return n;
}
/** How far along the line (0 to 1) the first solid thing is. 1 means nothing in the way. */
export function firstHit(a: Point, b: Point, shut = NONE, extra: Solid[] = NONE) {
  let best = 1;
  for (const list of [solid, shut, extra]) for (const s of list) { const t = enters(s, a, b); if (t >= 0 && t < best) best = t; }
  return best;
}
export const lineHits = (s: Solid, a: Point, b: Point) => enters(s, a, b);

/** Is there room to stand here, inside the building? */
export const fits = (b: Body, shut = NONE) => !touching(b.x, b.y, b.z, HUMAN.standHeight, HUMAN.radius, shut).length && b.y > -SKIN && b.y < 6 && rooms.some((r) => inside(r.area, b));

/** Slides along one axis: climbs a low step, or stops at the face of whatever is in the way. */
function slide(b: Body, axis: "x" | "z", d: number, h: number, r: number, shut: Solid[]) {
  if (!d) return;
  const x = axis === "x" ? b.x + d : b.x, z = axis === "z" ? b.z + d : b.z;
  const hits = touching(x, b.y, z, h, r, shut);
  if (hits.length) {
    let top = -Infinity; for (const s of hits) top = Math.max(top, s.y1);
    if (b.vy === 0 && top - b.y <= HUMAN.stepHeight && !touching(x, top, z, h, r, shut).length) b.y = top;
    else {
      const lo = axis === "x" ? "x0" : "z0", hi = axis === "x" ? "x1" : "z1";
      if (d > 0) b[axis] = Math.max(b[axis], Math.min(...hits.map((s) => s[lo])) - r - SKIN);
      else b[axis] = Math.min(b[axis], Math.max(...hits.map((s) => s[hi])) + r + SKIN);
      b[axis === "x" ? "vx" : "vz"] = 0;
      return;
    }
  }
  b[axis] += d;
}

function fall(b: Body, r: number) {
  const reach = b.vy === 0 ? HUMAN.stepHeight + SKIN : -(b.vy - HUMAN.gravity * DT) * DT;
  let floor = -Infinity;
  for (const s of solid)
    if (b.x + r > s.x0 && b.x - r < s.x1 && b.z + r > s.z0 && b.z - r < s.z1 && s.y1 <= b.y + SKIN && s.y1 > floor) floor = s.y1;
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

/** Advances one player by exactly one tick. */
export function step(b: Body, i: Input, env: Env = {}) {
  const S = env.monster ? MONSTER : HUMAN, shut = env.shut ?? NONE, r = S.radius;
  b.yaw = i.yaw; b.pitch = i.pitch;
  b.light = (i.buttons & LIGHT) !== 0 && !env.monster;

  if (env.fly && i.buttons & FLY) return fly(b, i);

  if (env.monster) b.crouch = false;
  else if (i.buttons & CROUCH) b.crouch = true;
  else if (b.crouch && !touching(b.x, b.y, b.z, HUMAN.standHeight, r, shut).length) b.crouch = false;

  // Sprint only works going forward, and running dry locks it until some stamina is back
  const wants = (i.buttons & SPRINT) !== 0 && !b.crouch && i.mz > 0.3;
  b.sprint = wants && !b.tired && b.stamina > 0;
  if (b.sprint) {
    b.stamina = Math.max(0, b.stamina - DT);
    b.rest = 0;
    if (b.stamina < 1e-6) { b.stamina = 0; b.tired = true; }
  } else {
    b.rest = Math.min(S.recoverDelay, b.rest + DT);
    if (b.rest >= S.recoverDelay - 1e-6) b.stamina = Math.min(S.sprintSeconds, b.stamina + (S.sprintSeconds / S.recoverSeconds) * DT);
    if (b.stamina >= S.tiredUntil) b.tired = false;
  }

  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  let speed = b.crouch ? HUMAN.crouchWalk : b.sprint ? S.sprint : S.walk, accel = S.accel, mx = i.mx, mz = i.mz;
  if (env.monster) {
    if (b.sprint) accel = MONSTER.sprintAccel;
    if (i.buttons & LUNGE && b.lungeWait <= 0) { b.lunge = MONSTER.lungeSeconds; b.lungeWait = MONSTER.lungeCooldown; }
    else b.lungeWait = Math.max(0, b.lungeWait - DT);
    const landing = b.lungeWait > MONSTER.lungeCooldown - MONSTER.lungeSeconds - MONSTER.lungeRest;
    if (b.lunge > 0) { b.lunge = Math.max(0, b.lunge - DT); speed = MONSTER.lungeSpeed; accel = 400; mx = 0; mz = 1; }
    else if (landing) { speed = 1.2; accel = 60; }
  }
  const dx = (mx * cos - mz * sin) * speed - b.vx, dz = (-mx * sin - mz * cos) * speed - b.vz, d = Math.hypot(dx, dz), max = accel * DT;
  const k = d > max ? max / d : 1;
  b.vx += dx * k; b.vz += dz * k;

  const height = b.crouch ? HUMAN.crouchHeight : S.standHeight;
  slide(b, "x", b.vx * DT, height, r, shut);
  slide(b, "z", b.vz * DT, height, r, shut);
  fall(b, r);
}
