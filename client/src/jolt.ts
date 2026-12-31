// Loose joints. A number that chases where it should be like something on a spring: it whips past, wobbles and settles, so
// nothing a monster does starts or stops cleanly.
export class Loose {
  private p: Float32Array; private v: Float32Array;
  constructor(n: number) { this.p = new Float32Array(n); this.v = new Float32Array(n); }
  /** w: how hard it pulls (30 is a snap, 8 is a heavy arm). z: how fast the wobble dies, 1 for none. */
  to(i: number, goal: number, w: number, z: number, dt: number) {
    if (dt > 0.15) { this.v[i] = 0; return (this.p[i] = goal); } // out of sight until now
    const n = Math.ceil(dt / 0.012), h = dt / n; for (let k = 0; k < n; k++) { this.v[i] += (w * w * (goal - this.p[i]) - 2 * z * w * this.v[i]) * h; this.p[i] += this.v[i] * h; }
    return this.p[i];
  }
  kick(i: number, by: number) { this.v[i] += by; }
}
/** What makes one monster different from the next. lame: which leg drags and how badly, -1 to 1. cock: how its head sits. side: the arm that hangs. way: how it goes down, 0 on its face, 1 on its back. */
export type Odd = { lame: number; cock: number; side: 1 | -1; way: number; seed: number };
export const oddOne = (): Odd => { const side = Math.random() < 0.5 ? 1 : -1 ; return { lame: side * (0.35 + Math.random() * 0.65), cock: (Math.random() < 0.5 ? 1 : -1) * (0.2 + Math.random() * 0.45), side: Math.random() < 0.5 ? 1 : -1, way: Math.random() < 0.5 ? 0 : 1, seed: Math.random() * 9 }; };
const clamp = (k: number) => Math.max(0, Math.min(1, k)), soft = (k: number) => k * k * (3 - 2 * k);
export type Fallen = { tip: number; limp: number; crumple: number; spasm: number };
/** Dying, t seconds in: the knees go, it hangs there for a moment, drops, bounces, and lies there twitching. slow: 1 for a small one, less for a big one. */
export function dying(out: Fallen, t: number, slow: number, seed: number) {
  const k = t * slow, x = (k - 0.16) / 0.4; out.tip = x < 0 ? 0 : x < 1 ? x * x : 1 - 0.09 * Math.abs(Math.sin((x - 1) * 6)) * Math.exp(-(x - 1) * 2.6);
  out.limp = soft(clamp((k - 0.05) / 0.4)); out.crumple = Math.sin(Math.PI * clamp(k / 0.62)); const late = (k - 0.5) / 2.4;
  out.spasm = late < 0 || late > 1 ? 0 : Math.max(0, Math.sin(k * 7.3 + seed)) ** 4 * (1 - late); return out;
}
const JERKS = [1, 0.93, 0.97, 0.66, 0.74, 0.3, 0.38, 0]; // up a bit, back a bit
/** Getting up again, k from 0 to 1: hauled up in jerks, as if by something else. */
export function rising(out: Fallen, k: number) { const n = JERKS.length - 1, i = Math.min(n - 1, Math.floor(k * n)), f = soft(clamp((k * n - i) * 2.4)); out.tip = JERKS[i] + (JERKS[i + 1] - JERKS[i]) * f; out.limp = 1 - soft(clamp(k * 1.5)); out.crumple = Math.sin(Math.PI * k) * 0.55; out.spasm = (1 - k) * 0.9; return out; }
