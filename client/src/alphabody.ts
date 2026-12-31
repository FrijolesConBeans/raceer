// The Alpha, Hunted's boss: 3.4 metres of it, moved entirely from here. It never fits through anything, so every frame the
// trunk is folded just far enough for the real top of it to clear whatever is overhead.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { fetchModel } from "./model.ts";
import type { Stance, Moving } from "./bodies.ts";

const SCALE = 3.4 / 1.8, TRUNK = ["hips", "spine", "chest", "neck", "head", "throat"], SIDES = [["L", 1], ["R", -1]] as const, LIMB = ["arm", "fore", "hand", "claw", "leg", "shin", "foot"];
let beast: THREE.Object3D | null = null, skin: THREE.MeshStandardMaterial | null = null;
const rest: Record<string, THREE.Vector3> = {}; // where each joint is in the model
let edge: THREE.Vector3[][] = []; // the outermost points of each part of the trunk, from its joint
export async function loadAlpha() {
  if (beast) return;
  const g = await fetchModel("alpha"); g.scene.updateMatrixWorld(true); let mesh!: THREE.SkinnedMesh;
  g.scene.traverse((o) => { rest[o.name] = o.getWorldPosition(new THREE.Vector3()); if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  const P = mesh.geometry.getAttribute("position"), J = mesh.geometry.getAttribute("skinIndex"), names = mesh.skeleton.bones.map((x) => x.name), v = new THREE.Vector3(), d = new THREE.Vector3();
  edge = TRUNK.map((n) => {
    const keep = new Set<number>(), mine: number[] = []; for (let i = 0; i < P.count; i++) if (names[J.getX(i)] === n) mine.push(i);
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { let best = -1, far = -1e9; d.set(x, y, z).normalize(); for (const i of mine) { const k = v.fromBufferAttribute(P, i).dot(d); if (k > far) { far = k; best = i; } } if (best >= 0) keep.add(best); }
    return [...keep].map((i) => new THREE.Vector3().fromBufferAttribute(P, i).sub(rest[n]));
  });
  skin = mesh.material as THREE.MeshStandardMaterial; beast = g.scene;
}
export const haveAlpha = () => !!beast;

const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (k: number) => Math.max(0, Math.min(1, k)), soft = (k: number) => k * k * (3 - 2 * k);
// Scratch, so a pose makes nothing new
const V = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), F = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion();
const W = TRUNK.map(() => new THREE.Quaternion()), at = TRUNK.map(() => new THREE.Vector3()), wUp = new THREE.Quaternion(), wNow = new THREE.Quaternion();

export function alphaBody() {
  const inner = clone(beast!), b: Record<string, THREE.Bone> = {}; let mesh!: THREE.SkinnedMesh; inner.traverse((o) => { b[o.name] = o as THREE.Bone; if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  const material = new THREE.MeshStandardMaterial({ color: 0xa89c98, map: skin!.map, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: skin!.map, emissiveIntensity: 0 });
  mesh.material = material; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  inner.rotation.y = Math.PI; inner.scale.setScalar(SCALE);
  // Each limb bone's own line at rest and its length, by side. The claws and feet carry on as they are
  const line = SIDES.map(([s]) => LIMB.map((n, i) => { const last = n === "claw" || n === "foot", a = rest[(last ? LIMB[i - 1] : n) + s], z = rest[(last ? n : LIMB[i + 1]) + s]; return { bone: b[n + s], dir: z.clone().sub(a).normalize(), len: a.distanceTo(z) }; }));
  let step = Math.random(), t = Math.random() * 9, fast = 0, go = 0, leap = 0, stun = 0, arm = 1, was = 0;
  // What the trunk is doing this frame, apart from how far it has to fold
  const m0 = { lean: 0, drop: 0, back: 0, twist: 0, sway: 0, pan: 0, tilt: 0, nod: 0, thrust: 0 };
  /** Lays the trunk out folded by k (0 not at all, 1 stooped, 2 doubled over) and says how high its top is. */
  function trunk(k: number) {
    const one = Math.min(1, k), two = Math.max(0, k - 1), L = m0.lean;
    const pitch = [mix(L * 0.3, 0.6, two), mix(L * 0.7 + one * 0.15, 1.05, two), mix(L + one * 0.4, 1.45, two), mix(L * 0.9 + one * 1.05, 1.75, two), mix(L * 0.15 + one * 0.2, -0.05, two) + m0.nod];
    let top = 0;
    for (let i = 0; i < 6; i++) {
      const up = i - 1;
      if (i === 5) { W[i].copy(W[4]); at[i].copy(rest.throat).sub(rest.head).applyQuaternion(W[4]).add(at[4]); }
      else {
        W[i].setFromEuler(E.set(pitch[i], m0.twist * [-0.4, 0.3, 1, 0.5, 0][i] + (i > 2 ? m0.pan * 0.5 * (i - 2) : 0), i === 4 ? m0.tilt : m0.sway * (1 - i * 0.2), "YXZ"));
        if (!i) at[0].set(rest.hips.x, rest.hips.y - mix(m0.drop + one * 0.07, 0.4, two), rest.hips.z - m0.back - two * 0.12);
        else { V.copy(rest[TRUNK[i]]).sub(rest[TRUNK[up]]); if (i === 4) V.z += m0.thrust + two * 0.04; at[i].copy(V).applyQuaternion(W[up]).add(at[up]); }
      }
      for (const p of edge[i]) top = Math.max(top, V.copy(p).applyQuaternion(W[i]).y + at[i].y);
    }
    return top;
  }
  /** Points a limb bone (whose parent is turned `up`) along D, turned `roll` about itself. Leaves its turn in wNow. */
  const aim = (l: { bone: THREE.Bone; dir: THREE.Vector3 }, up: THREE.Quaternion, roll: number) => {
    D.normalize(); wNow.setFromUnitVectors(l.dir, D); if (roll) wNow.premultiply(Q.setFromAxisAngle(D, roll));
    l.bone.quaternion.copy(up).invert().multiply(wNow);
  };
  return {
    inner, material,
    /** room: metres of height there is for him here, already smoothed. */
    pose(_body: THREE.Object3D, _hands: THREE.Object3D, _torch: THREE.Object3D, o: Stance, v: Moving, dt: number, room: number) {
      const fall = v.fall, alive = 1 - fall, ease = Math.min(1, dt * 7); t += dt;
      fast += (clamp((v.speed - 5.3) / 2.6) - fast) * ease; go += (clamp(v.speed / 1.5) - go) * ease;
      leap += ((o.leap ? 1 : 0) - leap) * Math.min(1, dt * 12); stun += ((o.stunned ? 1 : 0) - stun) * Math.min(1, dt * 10);
      // One cycle is a step with each foot. A foot on the ground goes back exactly as fast as he goes forward, so it stays put
      const stride = mix(3.4, 5.2, fast) * Math.max(0.35, clamp(v.speed / 3.5)), duty = mix(0.5, 0.3, fast), back = v.fwd < -0.3 ? -1 : 1;
      step = (((step + (v.speed * dt * back) / stride) % 1) + 1) % 1; // dt is long for one that was out of sight
      if (v.swing > was + 0.3) arm = -arm; was = v.swing;
      const s = 1 - v.swing, on = v.swing > 0 ? 1 : 0, up = on * soft(clamp(s / 0.35)), cut = on * soft(clamp((s - 0.35) / 0.25)), out = up * (1 - soft(clamp((s - 0.72) / 0.28)));
      const fl = v.flinch * alive, breath = Math.sin(t * 1.5) * alive, wave = Math.sin(step * Math.PI * 2), bob = Math.cos(step * Math.PI * 4) * go, reel = stun * alive, idle = (1 - go) * alive * (1 - stun);
      m0.lean = (mix(0.08 + go * 0.2 + breath * 0.035, 0.7, fast) + leap * 0.45 + out * mix(-0.25, 0.35, cut) - fl * 0.45 - reel * 0.2 + Math.sin(t * 5) * 0.18 * reel) * alive + fall * 0.25;
      m0.drop = (mix(0.015 + go * 0.165, 0.19, fast) + bob * mix(0.02, 0.035, fast) - breath * 0.006 + reel * 0.08 + leap * 0.04) * alive;
      m0.back = fl * 0.05 + reel * Math.sin(t * 3.3) * 0.05;
      m0.twist = (wave * 0.14 * go - arm * (up * 0.55 - cut * 1.1) * out) * alive; m0.sway = (wave * 0.05 * go + Math.sin(t * 4.1) * 0.22 * reel) * alive;
      m0.pan = (Math.sin(t * 0.45) * 0.65 + Math.sin(t * 0.17) * 0.3) * idle + Math.sin(t * 7) * 0.4 * reel;
      m0.tilt = Math.sin(t * 0.31) * 0.15 * idle + Math.sin(t * 9) * 0.3 * reel + fall * 0.5;
      m0.nod = -v.pitch * 0.6 * alive - fl * 0.5 - leap * 0.25 + reel * 0.3 + fall * 0.6; m0.thrust = out * cut * 0.05 + leap * 0.05;
      // Fold only as far as the space asks. The height always falls as k rises, so halving finds it
      const most = (room - 0.1) / SCALE; let k = 0, top = trunk(0);
      if (top > most) { let lo = 0, hi = 2; for (let i = 0; i < 12; i++) { k = (lo + hi) / 2; if (trunk(k) > most) lo = k; else hi = k; } k = hi; top = trunk(k); }
      const sink = Math.max(0, top - most); for (const p of at) p.y -= sink; // whatever folding could not manage
      const low = clamp(k - 0.6) * alive, ceil = most - 0.12;
      b.hips.position.copy(at[0]); b.hips.quaternion.copy(W[0]);
      for (let i = 1; i < 5; i++) { const bone = b[TRUNK[i]]; bone.quaternion.copy(W[i - 1]).invert().multiply(W[i]); bone.position.copy(rest[TRUNK[i]]).sub(rest[TRUNK[i - 1]]); }
      b.head.position.z += m0.thrust + Math.max(0, k - 1) * 0.04;
      b.throat.scale.setScalar(1 + (Math.max(0, Math.sin(t * 2.6)) * 0.14 + Math.max(leap, out) * 0.25) * alive);
      for (let i = 0; i < 2; i++) {
        const m = SIDES[i][1], l = line[i], hit = arm === m ? out : 0, swing = wave * m * go;
        // Arm: the directions of upper arm, forearm and hand. Hanging, then pumping, then reaching out low, then each move over that
        let ax = m * 0.36, ay = -1, az = 0.03 - swing * 0.45 + breath * 0.03, fx = m * 0.14, fy = -1, fz = 0.25 - swing * 0.4, gx = m * 0.05, gy = -1, gz = 0.3 - swing * 0.3;
        const r = fast * alive; ay = mix(ay, -0.7, r); az = mix(az, 0.15 - swing * 0.85, r); fy = mix(fy, -0.45, r); fz = mix(fz, 0.75 - swing * 0.5, r);
        // Folded up, one hand goes ahead to the floor or the frame and the other trails
        const feel = m > 0; ax = mix(ax, m * 0.45, low); az = mix(az, feel ? 0.8 : -0.35, low); ay = mix(ay, -0.75, low); fx = mix(fx, m * 0.1, low); fz = mix(fz, feel ? 0.8 : 0.25, low); fy = mix(fy, -0.7, low); gz = mix(gz, feel ? 0.9 : 0.4, low); gy = mix(gy, -0.6, low);
        const lp = leap * alive; ax = mix(ax, m * 0.55, lp); ay = mix(ay, -0.3, lp); az = mix(az, 1, lp); fx = mix(fx, 0, lp); fy = mix(fy, -0.2, lp); fz = mix(fz, 1, lp); gx = mix(gx, -m * 0.15, lp); gy = mix(gy, -0.25, lp); gz = mix(gz, 1, lp);
        if (hit) {
          ax = mix(ax, mix(m * 0.5, -m * 0.1, cut), hit); ay = mix(ay, mix(0.85, -0.4, cut), hit); az = mix(az, mix(0, 1, cut), hit);
          fx = mix(fx, mix(m * 0.25, -m * 0.4, cut), hit); fy = mix(fy, mix(1, -0.75, cut), hit); fz = mix(fz, mix(-0.3, 0.7, cut), hit);
          gx = mix(gx, mix(0, -m * 0.4, cut), hit); gy = mix(gy, mix(0.7, -0.95, cut), hit); gz = mix(gz, mix(-0.6, 0.3, cut), hit);
        }
        ax = mix(ax, m * 0.8, reel); ay = mix(ay, -0.55, reel); fy = mix(fy, -0.2 + Math.sin(t * 6 + m) * 0.5, reel); fz = mix(fz, 0.6, reel); ax = mix(ax, m * 0.75, fl); az = mix(az, -0.35, fl); fy = mix(fy, 0.1, fl);
        ax = mix(ax, m * 0.85, fall); ay = mix(ay, -0.5, fall); az = mix(az, -0.1, fall); fx = mix(fx, m * 0.6, fall); fy = mix(fy, -0.8, fall); fz = mix(fz, 0.15, fall); gx = mix(gx, m * 0.3, fall); gy = mix(gy, -0.9, fall); gz = mix(gz, 0.2, fall);
        // From the shoulder down, no joint goes above what is overhead or under the floor
        S.copy(rest[i ? "armR" : "armL"]).sub(rest.chest).applyQuaternion(W[2]).add(at[2]); wUp.copy(W[2]); Q.setFromAxisAngle(V.set(0, 1, 0), m0.twist);
        const roll = m * 1.2 * (1 - Math.max(lp, hit));
        for (let j = 0; j < 4; j++) {
          if (j === 0) D.set(ax, ay, az); else if (j === 1) D.set(fx, fy, fz); else D.set(gx, j === 3 ? gy - 0.15 : gy, gz);
          D.normalize().applyQuaternion(Q.setFromAxisAngle(V.set(0, 1, 0), m0.twist));
          const len = j === 3 ? 0.14 : l[j].len, want = S.y + D.y * len, y = Math.max(-1, Math.min(1, (Math.max(0.04 + (2 - j) * 0.03, Math.min(ceil, want)) - S.y) / len));
          if (Math.abs(y - D.y) > 1e-6) { const flat = Math.hypot(D.x, D.z), n = Math.sqrt(1 - y * y); if (flat > 1e-4) D.set((D.x / flat) * n, y, (D.z / flat) * n); else D.set(0, y, n); }
          S.addScaledVector(D, len); aim(l[j], wUp, j ? roll : 0); wUp.copy(wNow);
        }
        // Leg: where the ankle should be, then the knee that gets it there, bent forward and out
        const p = (step + i * 0.5) % 1, u = clamp((p - duty) / (1 - duty)), far0 = (stride * duty * go) / SCALE;
        const along = p < duty ? 0.5 - p / duty : soft(u) - 0.5, lift = p < duty ? 0 : Math.sin(u * Math.PI) * mix(0.09, 0.2, fast) * go * (1 - low * 0.6);
        const air = leap * alive;
        F.set(m * (0.19 + low * 0.05 + fall * 0.08), rest[i ? "footR" : "footL"].y + mix(lift, i ? 0.26 : 0.15, air), mix(-0.04 + along * far0, i ? -0.36 : 0.22, air));
        H.copy(rest[i ? "legR" : "legL"]).sub(rest.hips).applyQuaternion(W[0]).add(at[0]);
        const a = l[4].len, c = l[5].len; D.copy(F).sub(H); const far = Math.max(Math.abs(a - c) + 0.01, Math.min(D.length(), (a + c) * 0.999)); D.normalize(); F.copy(H).addScaledVector(D, far);
        const near = (a * a + far * far - c * c) / (2 * far); K.set(m * (0.25 + low * 0.45), 0, 1).addScaledVector(D, -K.dot(D)).normalize();
        K.multiplyScalar(Math.sqrt(Math.max(0, a * a - near * near))).addScaledVector(D, near).add(H); // the knee
        D.copy(K).sub(H); aim(l[4], W[0], 0); wUp.copy(wNow); D.copy(F).sub(K); aim(l[5], wUp, 0); wUp.copy(wNow);
        // Feet flat on the ground, toes hanging in the air
        Q.setFromEuler(E.set(Math.min(1, lift * 4 + air * 0.6), m * 0.12, 0)); l[6].bone.quaternion.copy(wUp).invert().multiply(Q);
      }
    },
    free() { material.dispose(); mesh.skeleton.dispose(); },
  };
}
