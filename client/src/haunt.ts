// Once or twice a round in Heist and Hunted he is simply there, behind you, watching. Turn around and he is gone. Only you see him: he is a vision, made here on your own screen.
// He can't hurt, can't be shot and the rules know nothing about him, so he costs the server nothing. This file decides when, where and how; main.ts gives him a body, a voice and the dark.
import type { Solid, World } from "../../shared/world.ts";

type P = { x: number; y: number; z: number };
export const HAUNT = {
  first: [90, 210], next: [240, 420], most: 2, // seconds into a round, seconds after the last one, and how many a round (Gus: rare)
  far: [6, 12], close: 1.5, stay: 24, hang: 9, // metres behind you, or right behind you; and how long he waits to be noticed
  face: 0.18, corner: 0.5, // how often he is right behind you, and, if there is a corner by him, how often he slips round it
  see: 0.8, notice: 0.45, // how far into view he has to be (a cosine), and for how long before anything happens: long enough to be sure what you saw
};
export type How = "flicker" | "corner" | "face";
export type View = { w: World; shut: Solid[]; eye: P; yaw: number; still: boolean; ok: boolean }; // ok: alive, playing and nothing real close by. still: standing around
/** What just happened, for the sounds and shakes. */
export type Beat = "" | "there" | "breath" | "seen" | "gone";

export function makeHaunt(rnd: () => number = Math.random) {
  const between = ([a, b]: number[]) => a + rnd() * (b - a);
  const h = { on: false, at: { x: 0, y: 0, z: 0 } as P, yaw: 0, how: "flicker" as How, light: 1, count: 0, reset, update, /** One right now, asked for by the admin panel. It comes even where he normally wouldn't. */ soon: (how?: How) => { if (state !== "off") leave(0); wait = 0; retry = 0; only = how ?? ""; sent = 15; } };
  let wait = between(HAUNT.first), state: "off" | "stands" | "goes" = "off", t = 0, eyed = 0, breath = 0, to: P | null = null, retry = 0, asked = false, only: How | "" = "", sent = 0; // only: this kind and no other. sent: seconds left to find a place for one that was asked for
  function reset() { h.on = false; h.light = 1; h.count = 0; state = "off"; wait = between(HAUNT.first); retry = 0; }
  const head = (p: P) => ({ x: p.x, y: p.y + 1.6, z: p.z }), open = (v: View, p: P, from = v.eye) => v.w.firstHit(from, head(p), v.shut) >= 1;
  /** How squarely you look at a spot: 1 is dead ahead, -1 right behind. */
  const ahead = (v: View, p: P) => { const x = p.x - v.eye.x, z = p.z - v.eye.z; return (-Math.sin(v.yaw) * x - Math.cos(v.yaw) * z) / (Math.hypot(x, z) || 1); };
  function place(v: View) {
    const floor = (q: P) => Math.abs(q.y - (v.eye.y - 1.5)) < 0.9, all = v.w.nav().p, off = (q: P) => Math.hypot(q.x - v.eye.x, q.z - v.eye.z);
    const pick = (lo: number, hi: number, how: (q: P) => boolean) => { const l = all.filter((q) => floor(q) && off(q) > lo && off(q) < hi && how(q)); for (let n = 0; n < 10 && l.length; n++) { const q = l.splice(Math.floor(rnd() * l.length), 1)[0]; if (open(v, q)) return q; } return null; };
    to = null; let at: P | null = null;
    // Asked for: right behind you wherever there is room, or a bit to one side, not only on the walking grid
    if (only === "face") for (const turn of [0, 0.5, -0.5, 1, -1]) { const q = { x: v.eye.x + Math.sin(v.yaw + turn) * 1.35, y: v.eye.y - 1.55, z: v.eye.z + Math.cos(v.yaw + turn) * 1.35 }; if (open(v, q)) { h.at = q; h.how = "face"; return true; } }
    if (only !== "flicker" && only !== "corner" && (v.still || only) && (only || rnd() < HAUNT.face) && (at = pick(HAUNT.close - 0.4, HAUNT.close + 0.5, (q) => ahead(v, q) < -0.7))) h.how = "face";
    else {
      if (only === "face" || !(at = pick(HAUNT.far[0], HAUNT.far[1], (q) => ahead(v, q) < -0.45))) return false; h.how = "flicker";
      if (only ? only === "corner" : rnd() < HAUNT.corner) { const a = at, l = all.filter((q) => Math.abs(q.y - a.y) < 0.4 && Math.hypot(q.x - a.x, q.z - a.z) > 1 && Math.hypot(q.x - a.x, q.z - a.z) < 4.5 && !open(v, q) && open(v, q, head(a))); if (l.length) { to = l.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0]; h.how = "corner"; } }
    }
    if (only && h.how !== only) return false; h.at = { x: at.x, y: at.y, z: at.z }; return true;
  }
  const leave = (again: number) => { h.on = false; only = ""; h.light = 1; state = "off"; wait = again; };
  function update(dt: number, v: View): Beat {
    if (state === "off") {
      if (sent > 0 && (sent -= dt) <= 0) only = ""; if ((h.count >= HAUNT.most || !v.ok) && sent <= 0) return ""; if ((wait -= dt) > 0 || (retry -= dt) > 0) return ""; retry = 0.5; if (!place(v)) return "";
      sent = 0; asked = !!only; state = "stands"; t = eyed = 0; breath = h.how === "face" ? 1.2 : 4; h.on = true; h.yaw = Math.atan2(h.at.x - v.eye.x, h.at.z - v.eye.z); return "there";
    }
    t += dt; const x = v.eye.x - h.at.x, z = v.eye.z - h.at.z, far = Math.hypot(x, z); h.yaw = Math.atan2(-x, -z);
    if (state === "stands") {
      const face = h.how === "face", clear = open(v, h.at);
      // Something real turned up, you walked off, or you never looked: he was never there, and tries again later
      if ((!v.ok && !asked) || (eyed <= 0 && (t > (face ? HAUNT.hang : HAUNT.stay) || !clear || far > (face ? 2.8 : HAUNT.far[1] + 5)))) { leave(between([15, 40])); return ""; }
      eyed = clear && ahead(v, h.at) > (face ? 0.55 : HAUNT.see) ? eyed + dt : eyed > 0 ? eyed + dt : 0; // looked at once, he is going, even if you look away
      if (eyed > (face ? 0.06 : HAUNT.notice)) { state = "goes"; t = 0; h.count++; return "seen"; }
      if (eyed <= 0 && (breath -= dt) <= 0) { breath = 6; return "breath"; } return "";
    }
    if (h.how === "corner" && to) {
      const dx = to.x - h.at.x, dz = to.z - h.at.z, d = Math.hypot(dx, dz), go = Math.min(d, dt * 5.5); if (d > 0.01) { h.at.x += (dx / d) * go; h.at.z += (dz / d) * go; h.at.y += (to.y - h.at.y) * Math.min(1, go / d); }
      if (d > 0.1 && t < 1.6) return ""; leave(between(HAUNT.next)); return "gone";
    }
    if (h.how === "face") { if (far > 0.75) { h.at.x += (x / far) * dt * 2.2; h.at.z += (z / far) * dt * 2.2; } h.light = t < 0.5 ? 0.35 : 0; /* a full flashlight at this range would only show white */ if (t < 0.85) { h.on = t < 0.6; return ""; } leave(between(HAUNT.next)); return "gone"; }
    // Two dips and then the dark. He goes while it is black
    h.light = t < 0.08 || (t > 0.16 && t < 0.28) ? 0.15 : t > 0.36 ? 0 : 1; if (t > 0.5) h.on = false; if (t < 0.75) return ""; leave(between(HAUNT.next)); return "gone";
  }
  return h;
}
