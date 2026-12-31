// Holding a gun in VR, worked out from two hands. Only maths, no headset in sight, so it can be tested.
// Everything here is in the player's own space (the rig), so turning with the stick never drags the gun behind.
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Stock } from "./stock.ts";

const RAD = Math.PI / 180;
/** Every long gun is lifted or lowered so its sights sit this far over the hand (cm). One gunstock setup then lines up the sights of all of them. */
export const SIGHTS = 12.5;

/** The barrel along the line from the rear hand to the front hand, the right way up by the rear hand. */
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4();
export function alongHands(rear: Vector3, rearTurn: Quaternion, front: Vector3, out: Quaternion) {
  Z.subVectors(rear, front); if (Z.lengthSq() < 1e-6) return false; Z.normalize();
  X.set(0, 1, 0).applyQuaternion(rearTurn).cross(Z);
  if (X.lengthSq() < 0.03) X.set(1, 0, 0).applyQuaternion(rearTurn).addScaledVector(Z, -X.dot(Z)); // the hand's own "up" lies along the barrel: use its "right" instead
  X.normalize(); Y.crossVectors(Z, X); out.setFromRotationMatrix(M.makeBasis(X, Y, Z)); return true;
}
/** Share of the way to go this frame. Small shakes are ironed out, real movement gets through almost at once. */
export const chase = (off: number, dt: number, calm = 26, eager = 700) => 1 - Math.exp(-dt * (calm + eager * off));
const ease = (k: number) => k * k * (3 - 2 * k);

const NONE = new Quaternion(), E = new Euler(0, 0, 0, "YXZ"), Q = new Quaternion(), T = new Quaternion(), V = new Vector3();
/** Follows the hands and says where the gun is. `long`: a gun with a stock. */
export class Hold {
  readonly at = new Vector3(); readonly turn = new Quaternion();
  /** How far the front hand has taken over, 0 to 1. */
  both = 0;
  private two = new Quaternion(); private rel = new Quaternion(); private one = new Quaternion(); private fresh = true; private was = false;
  /** Forget what came before: a gun was just picked up. */
  reset() { this.fresh = true; this.both = 0; this.was = false; }
  update(rear: Vector3, rearTurn: Quaternion, front: Vector3 | null, long: boolean, sight: number, s: Stock, dt: number) {
    const { one, two, rel } = this;
    if (this.fresh) { one.copy(rearTurn); rel.identity(); this.fresh = false; }
    // Two hands on a pistol steady it, but only the hand holding it aims
    one.slerp(rearTurn, chase(one.angleTo(rearTurn), dt, front && !long ? 18 : 40));
    const steady = !!front && long && alongHands(rear, rearTurn, front, Q);
    if (steady) {
      Q.multiply(T.setFromEuler(E.set(s.stockTilt * RAD, -s.stockAngle * RAD, -s.stockRoll * RAD)));
      two.slerp(Q, this.was ? chase(two.angleTo(Q), dt) : 1); rel.copy(one).invert().multiply(two);
    }
    this.was = steady; this.both = Math.max(0, Math.min(1, this.both + (steady ? dt : -dt) / 0.18)); // the gun swings across to the new hold instead of jumping
    this.turn.copy(one).multiply(T.slerpQuaternions(NONE, rel, ease(this.both)));
    this.at.copy(rear); if (long) this.at.add(V.set(s.stockSide / 100, s.stockUp / 100 + (SIGHTS - sight) / 100, -s.stockOut / 100).applyQuaternion(this.turn));
  }
}

/** Which way something points, the way the rules write it. */
export const yawOf = (d: Vector3) => Math.atan2(-d.x, -d.z);
/** The way a head faces. Looking straight up or down that is the way its crown points, or the walk would spin round. */
export function facingOf(turn: Quaternion) { V.set(0, 0, -1).applyQuaternion(turn); if (Math.abs(V.y) > 0.95) { const s = -Math.sign(V.y); V.set(0, s, 0).applyQuaternion(turn); } return yawOf(V); }
export const pitchOf = (d: Vector3) => Math.asin(Math.max(-1, Math.min(1, d.y / (d.length() || 1))));

/** Where a shot starts, seen from the eye: on the bore above the hand. A hand further off than the rules allow slides back along the barrel, so the line the bullet flies on never changes. */
export function boreFrom(eye: Vector3, bore: Vector3, dir: Vector3, reach: number, out: Vector3) {
  out.subVectors(bore, eye); if (out.length() <= reach) return out;
  const near = out.dot(dir), side = Math.sqrt(Math.max(0, out.lengthSq() - near * near)); if (side >= reach) return out.addScaledVector(dir, -near); // nothing in reach: the closest there is
  return out.addScaledVector(dir, -(near - Math.sign(near) * Math.sqrt(reach * reach - side * side)));
}
/** Is the gun raised to the eye? The eye has to be behind the sights, close to their line, and looking the same way. */
export function raised(eye: Vector3, look: Vector3, sight: Vector3, dir: Vector3, wide = 0.12) {
  V.subVectors(eye, sight); const along = V.dot(dir); return along < 0.05 && look.dot(dir) > 0.9 && Math.sqrt(Math.max(0, V.lengthSq() - along * along)) < wide;
}

/** Snap turns: one per flick, and the stick has to come back before the next. */
export function flicker(on = 0.7, off = 0.4) { let held = 0; return (v: number) => { if (Math.abs(v) < off) held = 0; if (held || Math.abs(v) < on) return 0; return (held = Math.sign(v)); }; }
/** Hold to repeat: one step at once, a pause, then faster and faster. Returns how many steps to take this frame. */
export function repeater(wait = 0.4, rate = 8, top = 30) {
  let way = 0, held = 0, owed = 0;
  return (now: number, dt: number) => { if (now !== way) { way = now; held = owed = 0; return now; } if (!way) return 0; held += dt; if (held < wait) return 0; owed += dt * Math.min(top, rate + (held - wait) * 10); const n = Math.floor(owed); owed -= n; return n * way; };
}
/** One stick as a single direction, whichever way it leans most. */
export const leaning = (x: number, y: number, on = 0.6): [number, number] => (Math.max(Math.abs(x), Math.abs(y)) < on ? [0, 0] : Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]);

/** Is he really crouching? Down needs a clear drop, up a clear rise. */
export const stooped = (was: boolean, head: number, standing: number) => head < standing - (was ? 0.25 : 0.38);
/** How far to lift the floor so the eyes are at the height the game expects. */
export const lift = (head: number, standing: number, eye: number, most: number) => { const up = eye - standing; return up + Math.min(0, most - (head + up)); };
