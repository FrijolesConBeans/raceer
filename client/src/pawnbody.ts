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

// The other four kinds are this same model re-proportioned: told apart by outline first. size scales all of it; arm and leg
// are [length, thickness] from the body outwards; chest, waist and neck (where the head sits) are x, y, z factors
export type PawnKind = "runner" | "crawler" | "stalker" | "screamer" | "brute" | "giant";
type Vec = [number, number, number];
type Shape = { size: number; arm: [number, number][]; leg: [number, number]; chest: Vec; waist: Vec; neck: Vec; head: number; jaw?: number; color: number; glow: number; face?: number };
const SHAPE: Record<Exclude<PawnKind, "runner">, Shape> = {
  crawler: { size: 0.9, arm: [[1.05, 0.9], [1, 0.9], [1.05, 1.05]], leg: [1.05, 0.9], chest: [1.05, 1, 0.8], waist: [0.9, 1, 0.8], neck: [1, 1.5, 1.1], head: 1.05, color: 0x4d3f30, glow: 0x8a7458 },
  stalker: { size: 1.035, arm: [[1.2, 0.55], [1.2, 0.55], [1.45, 0.65]], leg: [1.14, 0.55], chest: [0.68, 1.08, 0.6], waist: [0.6, 1.1, 0.55], neck: [0.8, 1.15, 0.7], head: 0.82, color: 0x121217, glow: 0x3c3c48, face: 110 },
  screamer: { size: 0.96, arm: [[0.95, 0.65], [0.95, 0.65], [1, 0.8]], leg: [1, 0.68], chest: [0.8, 0.95, 0.8], waist: [0.66, 1, 0.62], neck: [1, 1.15, 1.1], head: 1.55, jaw: 1.7, color: 0xe8c4c4, glow: 0xffdede },
  brute: { size: 1.34, arm: [[1, 1.9], [0.98, 2.2], [1.05, 1.85]], leg: [0.95, 1.75], chest: [1.6, 1.05, 1.5], waist: [1.4, 0.95, 1.35], neck: [1, 0.45, 1.5], head: 0.72, color: 0x6f6452, glow: 0xa89a82 },
  giant: { size: 1.72, arm: [[1.08, 1.75], [1.08, 2.15], [1.15, 2]], leg: [0.98, 1.7], chest: [1.5, 1.08, 1.5], waist: [1.3, 0.95, 1.35], neck: [1, 0.4, 1.5], head: 0.62, color: 0x4f4640, glow: 0x8f7f70 },
};
type Rig = { rest: Record<string, THREE.Vector3>; geo: THREE.BufferGeometry };
const rigs: Partial<Record<PawnKind, Rig>> = {};
/** Moves the joints to a kind's proportions and carries each vertex with the bones it hangs on, so no bone is ever scaled
 *  (a scaled bone passes it on to the claws and shears when turned) and the skin stays whole. Made once per kind. */
function reshape(kind: Exclude<PawnKind, "runner">, mesh: THREE.SkinnedMesh): Rig {
  const sh = SHAPE[kind], bones = mesh.skeleton.bones, at: Record<string, THREE.Vector3> = {};
  const parts = bones.map((o) => {
    const n = o.name, side = n.slice(-1), stem = n.slice(0, -1), arm = ["arm", "fore", "hand", "claw"].indexOf(stem), leg = ["leg", "shin", "hock", "foot"].indexOf(stem);
    if (arm >= 0 || leg >= 0) {
      const chain = LIMB.slice(arm >= 0 ? 0 : 4, arm >= 0 ? 4 : 8), i = Math.min(2, Math.max(arm, leg)), dir = rest[chain[i + 1] + side].clone().sub(rest[chain[i] + side]).normalize();
      const [len, girth] = arm >= 0 ? sh.arm[Math.min(2, arm)] : sh.leg; return { n, dir, len: leg === 3 ? girth : len, girth, s: null };
    }
    const s: Vec = n === "head" ? [sh.head, sh.head, sh.head] : n === "chest" ? sh.chest : n === "hips" || n === "spine" ? sh.waist : [1, 1, 1];
    return { n, dir: null, len: 1, girth: 1, s };
  });
  const by = Object.fromEntries(parts.map((q) => [q.n, q]));
  /** A distance from a joint, as that joint's bone stretches it (or, `n` = -1, as its normal goes). */
  const carry = (q: (typeof parts)[number], d: THREE.Vector3, n: 1 | -1) => {
    if (q.s) return d.set(d.x * q.s[0] ** n, d.y * q.s[1] ** n, d.z * q.s[2] ** n);
    const along = d.dot(q.dir!) * (q.len ** n - q.girth ** n); return d.multiplyScalar(q.girth ** n).addScaledVector(q.dir!, along);
  };
  for (const o of bones) { // parents come first
    const up = o.parent!.name;
    if (!by[up]) at[o.name] = rest[o.name].clone();
    else { const d = rest[o.name].clone().sub(rest[up]); if (o.name === "head") d.set(d.x * sh.neck[0], d.y * sh.neck[1], d.z * sh.neck[2]); else carry(by[up], d, 1); at[o.name] = d.add(at[up]); }
  }
  const src = mesh.geometry, pos = src.getAttribute("position"), nor = src.getAttribute("normal"), idx = src.getAttribute("skinIndex"), wt = src.getAttribute("skinWeight");
  const P2 = new Float32Array(pos.count * 3), N2 = new Float32Array(pos.count * 3), tint = sh.face ? new Float32Array(pos.count * 3) : null;
  const p = new THREE.Vector3(), n = new THREE.Vector3(), sum = new THREE.Vector3(), nsum = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i); sum.set(0, 0, 0); nsum.set(0, 0, 0); let face = 0;
    for (let k = 0; k < 4; k++) {
      const w = wt.getComponent(i, k); if (!w) continue; const q = parts[idx.getComponent(i, k)];
      d.copy(p).sub(rest[q.n]); if (q.n === "head") { if (sh.jaw && d.y < 0.05 && d.z > 0) d.y = 0.05 + (d.y - 0.05) * sh.jaw; if (d.z > 0.04) face += w; }
      sum.addScaledVector(carry(q, d, 1).add(at[q.n]), w); nsum.addScaledVector(carry(q, d.copy(n), -1), w);
    }
    sum.multiplyScalar(sh.size).toArray(P2, i * 3); nsum.normalize().toArray(N2, i * 3);
    if (tint) tint.fill(1 + (sh.face! - 1) * clamp((face - 0.6) / 0.4), i * 3, i * 3 + 3);
  }
  let floor = Infinity; // by the legs alone: long arms hang lower than the feet at rest
  for (let i = 0; i < pos.count; i++) if (/^(hock|foot)/.test(bones[idx.getComponent(i, 0)].name) && wt.getComponent(i, 0) > 0.5) floor = Math.min(floor, P2[i * 3 + 1]);
  for (let i = 1; i < P2.length; i += 3) P2[i] -= floor; // soles on the floor
  for (const [name, v] of Object.entries(at)) if (name !== "root") { v.multiplyScalar(sh.size); v.y -= floor; } // the root stays at the origin
  const geo = new THREE.BufferGeometry(); geo.setIndex(src.index);
  for (const [k, a] of Object.entries(src.attributes)) geo.setAttribute(k, a);
  geo.setAttribute("position", new THREE.BufferAttribute(P2, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(N2, 3)); if (tint) geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  return { rest: at, geo };
}

const SIDES = [["L", 1], ["R", -1]] as const, LIMB = ["arm", "fore", "hand", "claw", "leg", "shin", "hock", "foot"];
const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (k: number) => Math.max(0, Math.min(1, k)), soft = (k: number) => k * k * (3 - 2 * k);
// Scratch, so a pose makes nothing new
const V = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), F = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion();
const wHips = new THREE.Quaternion(), wSpine = new THREE.Quaternion(), wChest = new THREE.Quaternion(), wHead = new THREE.Quaternion(), wUp = new THREE.Quaternion(), wNow = new THREE.Quaternion();

export function pawnBody(kind: PawnKind = "runner") {
  const inner = clone(beast!), b: Record<string, THREE.Bone> = {}; let mesh!: THREE.SkinnedMesh; inner.traverse((o) => { b[o.name] = o as THREE.Bone; if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  const sh = kind === "runner" ? null : SHAPE[kind], rig = kind === "runner" ? null : (rigs[kind] ??= reshape(kind, mesh)), own = rig?.rest ?? rest;
  if (rig) { // this kind's skeleton, bound where its joints now are
    mesh.geometry = rig.geo; for (const o of mesh.skeleton.bones) o.position.copy(own[o.name]).sub(own[o.parent!.name] ?? V.set(0, 0, 0));
    mesh.skeleton.boneInverses = mesh.skeleton.bones.map((o) => new THREE.Matrix4().makeTranslation(-own[o.name].x, -own[o.name].y, -own[o.name].z));
  }
  const material = new THREE.MeshStandardMaterial({ color: sh?.color ?? 0x6e6762, map: skin!.map, roughness: 0.72, side: THREE.DoubleSide, emissive: sh?.glow ?? 0xffffff, emissiveMap: skin!.map, emissiveIntensity: 0, vertexColors: !!sh?.face });
  mesh.material = material; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), sh ? 2.2 : 1.7);
  inner.rotation.y = Math.PI;
  // Each limb bone's own line at rest and its length, by side. The last of a limb carries on the line before it
  const line = SIDES.map(([s]) => LIMB.map((n, i) => { const last = n === "claw" || n === "foot", a = own[(last ? LIMB[i - 1] : n) + s], z = own[(last ? n : LIMB[i + 1]) + s]; return { bone: b[n + s], dir: z.clone().sub(a).normalize(), len: a.distanceTo(z) }; }));
  let step = Math.random(), t = Math.random() * 9, fast = 0, go = 0, next = 1, tilt = 0, pan = 0, arm = 1, was = 0;
  /** Points a bone (whose parent is turned `up`) along (x, y, z), then turns it `yaw` with the chest. Leaves its turn in wNow. */
  const aim = (l: { bone: THREE.Bone; dir: THREE.Vector3 }, up: THREE.Quaternion, x: number, y: number, z: number, yaw: number) => {
    wNow.setFromUnitVectors(l.dir, V.set(x, y, z).normalize()); if (yaw) wNow.premultiply(Q.setFromAxisAngle(V.set(0, 1, 0), yaw));
    l.bone.quaternion.copy(up).invert().multiply(wNow);
  };
  const turn = (bone: THREE.Bone, up: THREE.Quaternion | null, w: THREE.Quaternion, x: number, y: number, z: number) => { w.setFromEuler(E.set(x, y, z, "YXZ")); if (up) bone.quaternion.copy(up).invert().multiply(w); else bone.quaternion.copy(w); };
  /** The knee (left in P) of a two bone limb from H towards K, bent towards (x, y, z). K is pulled in if out of reach. */
  const bend = (up1: number, low: number, x: number, y: number, z: number) => {
    D.copy(K).sub(H); const far = Math.max(Math.abs(up1 - low) + 0.01, Math.min(D.length(), (up1 + low) * 0.999)); D.normalize(); K.copy(H).addScaledVector(D, far);
    const along = (up1 * up1 + far * far - low * low) / (2 * far); P.set(x, y, z).addScaledVector(D, -P.dot(D)).normalize();
    P.multiplyScalar(Math.sqrt(Math.max(0, up1 * up1 - along * along))).addScaledVector(D, along).add(H);
  };
  /** Thigh, shin and long foot bone from H over the knee to the hock K and the ankle F; limp as he falls. */
  const legTo = (l: (typeof line)[number], x: number, y: number, z: number, fall: number) => {
    const m = Math.sign(x);
    bend(l[4].len, l[5].len, x, y, z);
    D.copy(P).sub(H); aim(l[4], wHips, mix(D.x, m * 0.1, fall), mix(D.y, -0.27, fall), mix(D.z, 0.05, fall), 0); wUp.copy(wNow);
    D.copy(K).sub(P); aim(l[5], wUp, mix(D.x, m * 0.1, fall), mix(D.y, -0.28, fall), mix(D.z, -0.12, fall), 0); wUp.copy(wNow);
    D.copy(F).sub(K); aim(l[6], wUp, mix(D.x, m * 0.12, fall), mix(D.y, -0.43, fall), mix(D.z, 0.05, fall), 0); wUp.copy(wNow);
  };
  const toes = (l: (typeof line)[number], lift: number, fall: number) => { Q.setFromEuler(E.set(Math.min(0.8, lift * 2) + fall * 0.6, 0, 0)); l[7].bone.quaternion.copy(wUp).invert().multiply(Q); };
  /** The other four kinds. `yell` is how far into a scream; for the giant, the room over his head, so he stoops through doorways. */
  const other = (v: Moving, dt: number, yell: number) => {
    const fall = v.fall, alive = 1 - fall, crawl = kind === "crawler", stalk = kind === "stalker", screech = kind === "screamer", giant = kind === "giant", brute = kind === "brute" || giant, k = sh!.size;
    t += dt; go += (clamp(v.speed / 0.6) - go) * Math.min(1, dt * 8); fast += (clamp((v.speed - (crawl ? 2 : 3.8)) / 2.4) - fast) * Math.min(1, dt * 6);
    // A cycle is a step with each foot: its length, and how much of it a foot is down
    const stride = (crawl ? mix(0.75, 1.05, fast) : stalk ? mix(1.3, 2.3, fast) : giant ? 2.05 : brute ? 1.65 : 1.75) * Math.max(0.4, clamp(v.speed / 1.2));
    const duty = crawl ? mix(0.62, 0.5, fast) : stalk ? mix(0.6, 0.36, fast) : brute ? 0.55 : 0.42;
    step = (((step + (v.speed * dt * (v.fwd < -0.3 ? -1 : 1)) / stride) % 1) + 1) % 1;
    if ((next -= dt) < 0) { next = screech ? 0.08 + Math.random() ** 2 * 0.9 : 0.4 + Math.random() * 3; tilt = (Math.random() - 0.5) * 0.9; pan = (Math.random() - 0.5) * 0.8; if (Math.random() < 0.4) tilt = pan = 0; }
    const s = 1 - v.swing, on = v.swing > 0 ? 1 : 0, wave = Math.sin(step * Math.PI * 2), bob = Math.cos(step * Math.PI * 4) * go, fl = v.flinch * alive, breath = stalk ? 0 : Math.sin(t * 2.1) * alive;
    // A blow: brute heaves up high and only then brings it down; the rest strike at once
    const up = on * soft(clamp(s / (brute ? 0.45 : 0.3))), cut = on * soft(clamp((s - (brute ? 0.68 : 0.3)) / (brute ? 0.18 : 0.3))), out = up * (1 - soft(clamp((s - (brute ? 0.9 : 0.7)) / (brute ? 0.1 : 0.3))));
    const open = stalk ? Math.max(fast, out) * alive : 0, cry = screech ? soft(clamp(yell)) * alive : 0, stoop = giant ? soft(clamp((3 - yell) / 0.75)) * alive : 0, shake = cry * cry * Math.sin(t * 71), shake2 = cry * cry * Math.sin(t * 53 + 1);
    const lean = (crawl ? 1.42 - out * 0.45 - fl * 0.3 : stalk ? -0.04 + open * 0.16 - fl * 0.5 : screech ? mix(0.55 + fast * 0.15, -0.5, cry) - fl * 0.6 + out * 0.25 : 0.2 + go * 0.08 - up * out * (1 - cut) * 0.6 * (1 - stoop) + cut * out * 0.75 - fl * 0.3 + stoop * 0.72) * alive;
    const twist = (wave * (brute ? 0.3 : crawl ? 0.06 : stalk ? 0 : 0.12) * go * (1 - out) + shake * 0.1 + (screech ? pan * 0.12 * (1 - cry) : 0)) * alive, roll = (brute ? wave * 0.13 * go : crawl ? wave * 0.05 : 0) * alive;
    const drop = (crawl ? own.hips.y - 0.63 * k - out * 0.16 + (bob * 0.012 - breath * 0.006) : stalk ? 0.15 + 0.08 * go + fast * 0.13 : screech ? 0.1 + go * 0.05 + bob * 0.035 - cry * 0.02 : 0.13 + go * 0.08 + bob * 0.05 + cut * out * 0.18 - breath * 0.01 + stoop * 0.34) * alive;
    const hy = own.hips.y - drop, hz = own.hips.z + ((crawl ? -0.22 + out * 0.3 : 0) - fl * 0.08) * alive;
    b.hips.position.set(own.hips.x + shake2 * 0.012 + roll * 0.25, hy, hz); turn(b.hips, null, wHips, lean * (crawl ? 1 : 0.3), -twist * 0.5, roll);
    turn(b.spine, wHips, wSpine, lean * (crawl ? 1 : 0.75) + breath * 0.02, twist * 0.4, roll * 0.7); turn(b.chest, wSpine, wChest, lean * (crawl ? 0.95 : 1) + breath * 0.04 + shake * 0.07, twist, roll * 0.7);
    // Head: the stalker's only ever tilts, slowly; the screamer's twitches and goes right back to cry out
    const nod = (crawl ? -0.12 - out * 0.3 : stalk ? 0.04 : screech ? mix(0.15, -1.05, cry) + shake2 * 0.14 : 0.2 + cut * out * 0.3) - v.pitch * 0.6 - fl * 0.6;
    const cock = stalk ? Math.sin(t * 0.55) * 0.55 * (1 - open) : screech ? tilt * (1 - cry) + shake * 0.12 : brute ? roll : tilt * 0.6;
    turn(b.head, wChest, wHead, nod * alive + fall * (screech ? -0.25 : 0.5), (stalk ? 0 : brute ? pan * 0.4 : pan) * (1 - cry) * alive, cock * alive + fall * 0.4);
    for (let i = 0; i < 2; i++) {
      const m = SIDES[i][1], l = line[i], swing = wave * m * go;
      // Legs. A crawler's hand and the other side's foot step together
      const p = (step + i * 0.5) % 1, u = clamp((p - duty) / (1 - duty)), reach = stride * duty * go, z = (p < duty ? 0.5 - p / duty : soft(u) - 0.5) * reach;
      const lift = p < duty ? 0 : Math.sin(u * Math.PI) * (crawl ? 0.1 : stalk ? mix(0.13, 0.3, fast) : brute ? 0.14 : 0.26) * go;
      F.set(own.hips.x + m * (crawl ? 0.4 : brute ? 0.3 : stalk ? 0.1 : 0.13) * k, own[i ? "footR" : "footL"].y + lift, (crawl ? -0.36 : -0.06) + z);
      H.copy(own[i ? "legR" : "legL"]).sub(own.hips).applyQuaternion(wHips).add(b.hips.position);
      if (fall) { F.lerp(V.set(own.hips.x + m * 0.16, own.footL.y, -0.05), fall); }
      const heel = 0.2 - (z / (reach || 1)) * go * (stalk ? 0.4 : 0.6) + (lift > 0 ? Math.sin(u * Math.PI) * 0.45 : 0);
      if (crawl) D.set(mix(-m * 0.3, 0, fall), -0.62 - fall * 0.3, mix(0.62, 0.2, fall)).normalize(); else D.set(0, -Math.cos(heel), Math.sin(heel));
      K.copy(F).addScaledVector(D, -l[6].len);
      legTo(l, m * (crawl ? mix(1, 0.12, fall) : brute ? 0.35 : 0.12), crawl ? 0.95 * alive : 0, crawl ? mix(0.25, 1, fall) : 1, fall * (crawl ? 0.7 : 1)); toes(l, lift, fall);
      // Arms: the directions of upper arm, forearm and hand
      let ax: number, ay: number, az: number, fx: number, fy: number, fz: number, gx = 0, gy = -1, gz = 0.2;
      if (crawl) {
        const q = (step + (1 - i) * 0.5) % 1, w = clamp((q - duty) / (1 - duty)), at = (q < duty ? 0.5 - q / duty : soft(w) - 0.5) * reach, high = q < duty ? 0 : Math.sin(w * Math.PI) * 0.13 * go;
        H.copy(own.spine).sub(own.hips).applyQuaternion(wHips).add(b.hips.position); // the shoulder, down the trunk
        H.add(V.copy(own.chest).sub(own.spine).applyQuaternion(wSpine)).add(V.copy(own[i ? "armR" : "armL"]).sub(own.chest).applyQuaternion(wChest));
        K.set(own.hips.x + m * 0.48 * k, 0.25 * k + high, H.z + 0.1 + at); bend(l[0].len, l[1].len, m, 0.95, -0.25);
        ax = P.x - H.x; ay = P.y - H.y; az = P.z - H.z; fx = K.x - P.x; fy = K.y - P.y; fz = K.z - P.z; gx = m * 0.15; gy = -0.35 - high * 3; gz = 1;
        ax = mix(ax, m * 0.3, out); ay = mix(ay, mix(0.15, -0.15, cut), out); az = mix(az, 0.7, out); fx = mix(fx, -m * 0.15 * cut, out); fy = mix(fy, mix(0.35, -0.15, cut), out); fz = mix(fz, 0.8, out); gy = mix(gy, -0.35, out);
      } else if (stalk) {
        ax = m * 0.17; ay = -1; az = 0.02 - swing * 0.16; fx = m * 0.03; fy = -1; fz = 0.12 - swing * 0.1; gz = 0.12;
        ax = mix(ax, m, open); ay = mix(ay, 0.12 - cut * 0.3, open); az = mix(az, 0.05 + cut * out * 0.8, open); fx = mix(fx, m * mix(0.8, -0.15, cut * out), open); fy = mix(fy, 0.15, open); fz = mix(fz, 0.6 + cut * out * 0.4, open); gx = m * 0.5 * open; gy = mix(gy, -0.15, open); gz = mix(gz, 0.85, open);
      } else if (screech) {
        // Loose and twitching standing still, hugged to the chest on the move, flung back to scream
        const hug = Math.max(go, 0.35) * (1 - cry);
        ax = mix(m * 0.3, m * 0.22, hug); ay = mix(-1, -0.85, hug); az = mix(0.1, 0.42, hug) + tilt * 0.12 * m; fx = mix(m * 0.1, -m * 0.95, hug); fy = mix(-0.8, 0.35 + i * 0.3, hug) + pan * 0.2; fz = mix(0.4, 0.3, hug); gx = -m * 0.7 * hug; gy = mix(-0.9, 0.5, hug); gz = 0.3;
        ax = mix(ax, m * 0.75, cry); ay = mix(ay, -0.5, cry); az = mix(az, -0.6, cry) + shake * 0.12; fx = mix(fx, m * 0.85, cry); fy = mix(fy, -0.35, cry) + shake2 * 0.18; fz = mix(fz, -0.4, cry); gx = mix(gx, m * 0.8, cry); gy = mix(gy, -0.15, cry); gz = mix(gz, 0.25, cry);
        ax = mix(ax, m * 0.4, out); ay = mix(ay, mix(0.2, -0.5, cut), out); az = mix(az, 0.8, out); fx = mix(fx, -m * 0.4 * cut, out); fy = mix(fy, mix(0.6, -0.4, cut), out); fz = mix(fz, 0.8, out);
      } else {
        ax = m * 0.55; ay = -0.85; az = -swing * 0.5 + breath * 0.02; fx = m * 0.12; fy = -1; fz = 0.3 - swing * 0.4; gz = 0.3;
        // Both fists up over the head, then down together in front
        ax = mix(ax, m * mix(0.45, 0.2, cut), out); ay = mix(ay, mix(0.75, -0.45, cut), out); az = mix(az, mix(-0.05, 0.9, cut), out);
        fx = mix(fx, -m * mix(0.3, 0.25, cut), out); fy = mix(fy, mix(0.55, -0.75, cut), out); fz = mix(fz, mix(-0.8, 0.7, cut), out); gx = -m * 0.3 * out; gy = mix(gy, mix(-0.1, -0.9, cut), out); gz = mix(gz, mix(-1, 0.45, cut), out);
      }
      ax = mix(ax, m * 0.7, fl); az = mix(az, -0.3, fl); fy = mix(fy, 0.1, fl);
      ax = mix(ax, m * 0.8, fall); ay = mix(ay, -0.55, fall); az = mix(az, -0.1, fall); fx = mix(fx, m * 0.6, fall); fy = mix(fy, -0.75, fall); fz = mix(fz, 0.1, fall); gx = mix(gx, m * 0.4, fall); gy = mix(gy, -0.9, fall); gz = mix(gz, 0.15, fall);
      // Directions found against the floor (a crawler's) don't turn with the chest
      const yaw = crawl ? 0 : twist;
      aim(l[0], wChest, ax, ay, az, yaw); wUp.copy(wNow); aim(l[1], wUp, fx, fy, fz, yaw); wUp.copy(wNow); aim(l[2], wUp, gx, gy, gz, yaw); wUp.copy(wNow); aim(l[3], wUp, gx, gy - (crawl ? 0.05 : 0.3), gz, yaw);
    }
  };
  return {
    inner, material,
    pose(_body: THREE.Object3D, _hands: THREE.Object3D, _torch: THREE.Object3D, _o: Stance, v: Moving, dt: number, scream = 0) {
      if (sh) return other(v, dt, scream);
      const fall = v.fall, alive = 1 - fall, ease = Math.min(1, dt * 8); t += dt;
      fast += (clamp((v.speed - 2.2) / 2.4) - fast) * ease; go += (clamp(v.speed / 0.6) - go) * ease;
      // One cycle is a step with each foot. A foot on the ground goes back exactly as fast as he goes forward, so it stays put
      const stride = mix(1.5, 3, fast) * Math.max(0.4, clamp(v.speed / 1.2)), duty = mix(0.56, 0.3, fast), back = v.fwd < -0.3 ? -1 : 1;
      step = (((step + (v.speed * dt * back) / stride) % 1) + 1) % 1; // dt is long for one that was out of sight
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
        legTo(l, m * 0.12, 0, 1, fall);
        toes(l, lift, fall); // flat on the ground, pointing down in the air
      }
    },
    free() { material.dispose(); mesh.skeleton.dispose(); },
  };
}
