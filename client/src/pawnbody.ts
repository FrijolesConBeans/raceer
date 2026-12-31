// The pawns of Hunted: one small monster model, moved entirely from here. It was sculpted standing unevenly, so limbs
// are never turned from how they stand: each is aimed where it should point, which makes both sides move alike.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { fetchModel } from "./model.ts";
import type { Stance, Moving } from "./bodies.ts";

let beast: THREE.Object3D | null = null, skin: THREE.MeshStandardMaterial | null = null;
const rest: Record<string, THREE.Vector3> = {}; // where each joint is in the model
export async function loadPawn() {
  if (beast) return;
  const g = await fetchModel("pawn"); g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { rest[o.name] = o.getWorldPosition(new THREE.Vector3()); if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin = (o as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial; }); beast = g.scene;
}
export const havePawn = () => !!beast;

const SIDES = [["L", 1], ["R", -1]] as const, LIMB = ["arm", "fore", "hand", "claw", "leg", "shin", "hock", "foot"];
const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (k: number) => Math.max(0, Math.min(1, k)), soft = (k: number) => k * k * (3 - 2 * k);
// Scratch, so a pose makes nothing new
const V = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), F = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion();
const wHips = new THREE.Quaternion(), wSpine = new THREE.Quaternion(), wChest = new THREE.Quaternion(), wHead = new THREE.Quaternion(), wUp = new THREE.Quaternion(), wNow = new THREE.Quaternion();

export function pawnBody() {
  const inner = clone(beast!), b: Record<string, THREE.Bone> = {}; let mesh!: THREE.SkinnedMesh; inner.traverse((o) => { b[o.name] = o as THREE.Bone; if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  const material = new THREE.MeshStandardMaterial({ color: 0x6e6762, map: skin!.map, roughness: 0.72, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: skin!.map, emissiveIntensity: 0 });
  mesh.material = material; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
  inner.rotation.y = Math.PI;
  // Each limb bone's own line at rest and its length, by side. The last of a limb carries on the line before it
  const line = SIDES.map(([s]) => LIMB.map((n, i) => { const last = n === "claw" || n === "foot", a = rest[(last ? LIMB[i - 1] : n) + s], z = rest[(last ? n : LIMB[i + 1]) + s]; return { bone: b[n + s], dir: z.clone().sub(a).normalize(), len: a.distanceTo(z) }; }));
  let step = Math.random(), t = Math.random() * 9, fast = 0, go = 0, next = 1, tilt = 0, pan = 0, arm = 1, was = 0;
  /** Points a bone (whose parent is turned `up`) along (x, y, z), then turns it `yaw` with the chest. Leaves its turn in wNow. */
  const aim = (l: { bone: THREE.Bone; dir: THREE.Vector3 }, up: THREE.Quaternion, x: number, y: number, z: number, yaw: number) => {
    wNow.setFromUnitVectors(l.dir, V.set(x, y, z).normalize()); if (yaw) wNow.premultiply(Q.setFromAxisAngle(V.set(0, 1, 0), yaw));
    l.bone.quaternion.copy(up).invert().multiply(wNow);
  };
  const turn = (bone: THREE.Bone, up: THREE.Quaternion | null, w: THREE.Quaternion, x: number, y: number, z: number) => { w.setFromEuler(E.set(x, y, z, "YXZ")); if (up) bone.quaternion.copy(up).invert().multiply(w); else bone.quaternion.copy(w); };
  return {
    inner, material,
    pose(_body: THREE.Object3D, _hands: THREE.Object3D, _torch: THREE.Object3D, _o: Stance, v: Moving, dt: number) {
      const fall = v.fall, alive = 1 - fall, ease = Math.min(1, dt * 8); t += dt;
      fast += (clamp((v.speed - 2.2) / 2.4) - fast) * ease; go += (clamp(v.speed / 0.6) - go) * ease;
      // One cycle is a step with each foot. A foot on the ground goes back exactly as fast as he goes forward, so it stays put
      const stride = mix(1.5, 3, fast) * Math.max(0.4, clamp(v.speed / 1.2)), duty = mix(0.56, 0.3, fast), back = v.fwd < -0.3 ? -1 : 1;
      step = (step + (v.speed * dt * back) / stride + 1) % 1;
      if ((next -= dt) < 0) { next = 0.15 + Math.random() ** 2 * 3; tilt = (Math.random() - 0.5) * 0.9; pan = (Math.random() - 0.5) * 0.8; if (Math.random() < 0.55) tilt = pan = 0; }
      if (v.swing > was + 0.3) arm = -arm; was = v.swing;
      const s = 1 - v.swing, on = v.swing > 0 ? 1 : 0, up = on * soft(clamp(s / 0.3)), cut = on * soft(clamp((s - 0.3) / 0.3)), out = up * (1 - soft(clamp((s - 0.7) / 0.3)));
      const bite = out * cut, fl = v.flinch * alive, breath = Math.sin(t * 2.1) * alive, wave = Math.sin(step * Math.PI * 2), bob = Math.cos(step * Math.PI * 4) * go;
      // Trunk: hunched standing, nearly flat out running
      const lean = (mix(0.3 + go * 0.12, 0.95, fast) + bite * 0.2 - fl * 0.7) * alive, twist = (wave * 0.12 * go - arm * (up * 0.45 - cut * 0.95) * out) * alive;
      const hy = rest.hips.y - (mix(0.1 + go * 0.04, 0.2, fast) + bob * mix(0.025, 0.05, fast) - breath * 0.008) * alive, hz = rest.hips.z - (fast * 0.08 + fl * 0.1) * alive;
      b.hips.position.set(rest.hips.x, hy, hz); turn(b.hips, null, wHips, lean * 0.3, -twist * 0.5, wave * 0.05 * go);
      turn(b.spine, wHips, wSpine, lean * 0.75 + breath * 0.02, twist * 0.4, 0); turn(b.chest, wSpine, wChest, lean + breath * 0.04, twist, 0);
      // The head stays up and looking ahead, twitches, and darts out to bite
      turn(b.head, wChest, wHead, (lean * 0.15 - fast * 0.1 - v.pitch * 0.6 + bite * 0.25 - fl * 0.6) * alive + fall * 0.5, pan * alive, tilt * alive + fall * 0.4);
      b.head.position.copy(rest.head).sub(rest.chest); b.head.position.z += bite * 0.09;
      for (let i = 0; i < 2; i++) {
        const m = SIDES[i][1], l = line[i], hit = arm === m ? out : 0, swing = wave * m * go;
        // Arm: the directions of upper arm, forearm and hand. Hanging, then reaching, then the rake, then limp
        let ax = m * 0.28, ay = -1, az = 0.05 - swing * 0.45 + breath * 0.02, fx = m * 0.08, fy = -0.85, fz = 0.45 - swing * 0.25, gy = -0.85, gz = 0.45, gx = 0;
        const r = fast * alive; ax = mix(ax, m * 0.35, r); ay = mix(ay, -0.45, r); az = mix(az, 0.8 - swing * 0.35, r); fx = mix(fx, -m * 0.05, r); fy = mix(fy, -0.1 + swing * 0.2, r); fz = mix(fz, 1, r); gy = mix(gy, -0.3, r); gz = mix(gz, 1, r);
        if (hit) {
          ax = mix(ax, mix(m * 0.85, m * 0.05, cut), hit); ay = mix(ay, mix(0.3, -0.45, cut), hit); az = mix(az, mix(0.1, 0.9, cut), hit);
          fx = mix(fx, mix(m * 0.15, -m * 0.75, cut), hit); fy = mix(fy, mix(0.9, -0.35, cut), hit); fz = mix(fz, mix(0.45, 0.65, cut), hit);
          gx = mix(gx, -m * 0.6 * cut, hit); gy = mix(gy, mix(0.6, -0.7, cut), hit); gz = mix(gz, mix(0.8, 0.45, cut), hit);
        }
        ax = mix(ax, m * 0.7, fl); az = mix(az, -0.4, fl); fy = mix(fy, 0.1, fl);
        ax = mix(ax, m * 0.9, fall); ay = mix(ay, -0.45, fall); az = mix(az, -0.1, fall); fx = mix(fx, m * 0.7, fall); fy = mix(fy, -0.7, fall); fz = mix(fz, 0.15, fall); gx = mix(gx, m * 0.4, fall); gy = mix(gy, -0.9, fall); gz = mix(gz, 0.2, fall);
        aim(l[0], wChest, ax, ay, az, twist); wUp.copy(wNow); aim(l[1], wUp, fx, fy, fz, twist); wUp.copy(wNow); aim(l[2], wUp, gx, gy, gz, twist); wUp.copy(wNow); aim(l[3], wUp, gx, gy - 0.3, gz, twist);
        // Leg: where the ankle should be, then the joints that get it there
        const p = (step + i * 0.5) % 1, u = clamp((p - duty) / (1 - duty)), reach = stride * duty * go;
        const fz2 = (p < duty ? 0.5 - p / duty : soft(u) - 0.5) * reach, lift = p < duty ? 0 : Math.sin(u * Math.PI) * mix(0.14, 0.34, fast) * go;
        F.set(rest.hips.x + m * 0.13, rest[i ? "footR" : "footL"].y + lift, -0.06 + fz2 - fast * 0.1);
        H.copy(rest[i ? "legR" : "legL"]).sub(rest.hips).applyQuaternion(wHips).add(b.hips.position);
        // The long foot bone leans with the step, heel up at the back of it
        const heel = 0.2 - (fz2 / (reach || 1)) * go * mix(0.5, 0.9, fast) + (lift > 0 ? Math.sin(u * Math.PI) * 0.5 : 0);
        D.set(0, -Math.cos(heel), Math.sin(heel)); K.copy(F).addScaledVector(D, -l[6].len); // the hock
        D.copy(K).sub(H); const up1 = l[4].len, low = l[5].len, far = Math.max(Math.abs(up1 - low) + 0.01, Math.min(D.length(), (up1 + low) * 0.999)); D.normalize(); K.copy(H).addScaledVector(D, far);
        const along = (up1 * up1 + far * far - low * low) / (2 * far); P.set(m * 0.12, 0, 1).addScaledVector(D, -P.dot(D)).normalize();
        P.multiplyScalar(Math.sqrt(Math.max(0, up1 * up1 - along * along))).addScaledVector(D, along).add(H); // the knee
        D.copy(P).sub(H); aim(l[4], wHips, mix(D.x, m * 0.1, fall), mix(D.y, -0.27, fall), mix(D.z, 0.05, fall), 0); wUp.copy(wNow);
        D.copy(K).sub(P); aim(l[5], wUp, mix(D.x, m * 0.1, fall), mix(D.y, -0.28, fall), mix(D.z, -0.12, fall), 0); wUp.copy(wNow);
        D.copy(F).sub(K); aim(l[6], wUp, mix(D.x, m * 0.12, fall), mix(D.y, -0.43, fall), mix(D.z, 0.05, fall), 0); wUp.copy(wNow);
        // Toes flat on the ground, pointing down in the air
        Q.setFromEuler(E.set(Math.min(0.8, lift * 2) + fall * 0.6, 0, 0)); l[7].bone.quaternion.copy(wUp).invert().multiply(Q);
      }
    },
    free() { material.dispose(); },
  };
}
