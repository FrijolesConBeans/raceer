// Movement, shared by the server (which decides) and the browser (which predicts).
import { DT, GUN, HEALTH, HUMAN, MONSTER, POWER, POWERS } from "./tuning.ts";
import { SKIN, type Solid, type World } from "./world.ts";

export const SPRINT = 1, CROUCH = 2, LIGHT = 4, FLY = 8, FIRE = 16, USE = 32, RELOAD = 64, LUNGE = 128, SNEAK = 256, AIM = 512, SWAP = 1024, HEAL = 2048, GEAR = 4096;

/** From a headset only: which way the barrel points (yaw, pitch) and where the gun is, in metres from the eye. */
export type Aim = [yaw: number, pitch: number, x: number, y: number, z: number];
export type Input = { seq: number; mx: number; mz: number; yaw: number; pitch: number; buttons: number; at?: number; aim?: Aim };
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
  const i: Input = { seq, mx, mz, yaw: yaw % (Math.PI * 2), pitch: Math.max(-1.5, Math.min(1.5, pitch)), buttons, at: Number.isFinite(v.at) ? v.at : 0 }, aim = cleanAim(v.aim);
  if (aim) i.aim = aim; return i;
}
/** A gun can be no further from the eye than an arm is long. */
function cleanAim(v: unknown): Aim | null {
  if (!Array.isArray(v) || v.length !== 5 || !v.every(Number.isFinite)) return null;
  const [yaw, pitch, x, y, z] = v as Aim, far = Math.hypot(x, y, z), k = far > GUN.reach ? GUN.reach / far : 1;
  return Number.isFinite(far) ? [yaw % (Math.PI * 2), Math.max(-1.5, Math.min(1.5, pitch)), x * k, y * k, z * k] : null;
}

// The building is made of straight boxes, so a player is an upright box too and collision is simple overlap tests.
/** What can differ from room to room: the map, which doors are shut, who is the monster, whether flying is allowed. */
export type Env = { world: World; shut?: Solid[]; monster?: boolean; fly?: boolean; slow?: number; down?: boolean; leap?: "lunge" | "charge" | "ambush"; winded?: boolean; dark?: boolean }; // slow: 0 to 1, multiplies walking speed. leap: the monster's movement power
const NONE: Solid[] = [];

/** Slides along one axis: climbs a low step, or stops at the face of whatever is in the way. */
function slide(b: Body, axis: "x" | "z", d: number, h: number, r: number, w: World, shut: Solid[]) {
  if (!d) return;
  const x = axis === "x" ? b.x + d : b.x, z = axis === "z" ? b.z + d : b.z;
  const hits = w.touching(x, b.y, z, h, r, shut);
  if (hits.length) {
    let top = -Infinity; for (const s of hits) top = Math.max(top, s.y1);
    if (b.vy === 0 && top - b.y <= HUMAN.stepHeight && !w.touching(x, top, z, h, r, shut).length) b.y = top;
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

function fall(b: Body, r: number, w: World) {
  const reach = b.vy === 0 ? HUMAN.stepHeight + SKIN : -(b.vy - HUMAN.gravity * DT) * DT, floor = w.floor(b.x, b.y, b.z, r);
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
export function step(b: Body, i: Input, env: Env) {
  const w = env.world, S = env.monster ? MONSTER : HUMAN, shut = env.shut ?? NONE, r = S.radius;
  b.yaw = i.yaw; b.pitch = i.pitch;
  b.light = (i.buttons & LIGHT) !== 0 && !env.monster && !env.dark;

  if (env.fly && i.buttons & FLY) return fly(b, i);

  if (env.monster) b.crouch = false;
  else if (env.down || i.buttons & CROUCH) b.crouch = true;
  else if (b.crouch && !w.touching(b.x, b.y, b.z, HUMAN.standHeight, r, shut).length) b.crouch = false;

  // Sprint only works going forward, and running dry locks it until some stamina is back
  const wants = (i.buttons & SPRINT) !== 0 && !b.crouch && i.mz > 0.3;
  b.sprint = wants && !b.tired && b.stamina > 0;
  if (b.sprint) {
    b.stamina = Math.max(0, b.stamina - DT);
    b.rest = 0;
    if (b.stamina < 1e-6) { b.stamina = 0; b.tired = true; }
  } else {
    b.rest = Math.min(S.recoverDelay, b.rest + DT);
    if (b.rest >= S.recoverDelay - 1e-6 && !env.winded) b.stamina = Math.min(S.sprintSeconds, b.stamina + (S.sprintSeconds / S.recoverSeconds) * DT);
    if (b.stamina >= S.tiredUntil) b.tired = false;
  }

  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  let speed = b.crouch ? HUMAN.crouchWalk : b.sprint ? S.sprint : S.walk, accel = S.accel, mx = i.mx, mz = i.mz;
  if (env.monster) {
    if (b.sprint) accel = MONSTER.sprintAccel;
    const charge = env.leap === "charge", ambush = env.leap === "ambush"; // ambush is all done by the rules
    if (i.buttons & LUNGE && b.lungeWait <= 0 && !ambush) { b.lunge = charge ? POWER.chargeSeconds : MONSTER.lungeSeconds; b.lungeWait = charge ? POWERS[0].charge : MONSTER.lungeCooldown; }
    else b.lungeWait = Math.max(0, b.lungeWait - DT);
    const landing = !charge && !ambush && b.lungeWait > MONSTER.lungeCooldown - MONSTER.lungeSeconds - MONSTER.lungeRest;
    if (b.lunge > 0) { b.lunge = Math.max(0, b.lunge - DT); speed = charge ? POWER.chargeSpeed : MONSTER.lungeSpeed; accel = charge ? POWER.chargeSteer : 400; mx = 0; mz = 1; }
    else if (landing) { speed = 1.2; accel = 60; }
  }
  if (env.down) speed = HEALTH.crawl;
  speed *= env.slow ?? 1;
  const dx = (mx * cos - mz * sin) * speed - b.vx, dz = (-mx * sin - mz * cos) * speed - b.vz, d = Math.hypot(dx, dz), max = accel * DT;
  const k = d > max ? max / d : 1;
  b.vx += dx * k; b.vz += dz * k;

  const height = b.crouch ? HUMAN.crouchHeight : S.standHeight;
  slide(b, "x", b.vx * DT, height, r, w, shut);
  slide(b, "z", b.vz * DT, height, r, w, shut);
  fall(b, r, w);
}
