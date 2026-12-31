// The people and the monster: their models, and every move they make. People mix a real walk and run with hands and knees
// that are worked out each frame, so any gun fits any hand. The monster is moved entirely from here.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { deinterleaveGeometry, mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

export type Stance = { crouch: boolean; light: boolean; gun: string; long: boolean; dead: boolean; down: boolean; leap: boolean; stunned: boolean; busy: boolean };
export type Moving = { fwd: number; side: number; speed: number; pitch: number; swing: number; flinch: number; fall: number };
type Bones = Record<string, THREE.Bone>;
const OUTFITS = ["Casual_2", "Casual_Hoodie", "Worker", "Swat", "Adventurer", "Punk", "Suit", "Farmer"], PARTS = ["head", "body", "legs", "feet"];
const SKIN = [[1, 1, 1], [1.2, 1.25, 1.4], [0.74, 0.68, 0.64], [0.56, 0.49, 0.48], [0.4, 0.33, 0.33]];
const STRIDE = { walk: 1.6, run: 3.3, monster: 2.5 }; // metres covered by one left and right step

let people: { root: THREE.Object3D; parts: Map<string, THREE.SkinnedMesh>; clips: THREE.AnimationClip[] } | null = null, monster: THREE.SkinnedMesh | null = null, beast: THREE.Object3D | null = null;
async function fetchModel(name: string) {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${name}.pack`); if (!r.ok || !r.body) throw new Error(`${name}: ${r.status}`);
  return new GLTFLoader().parseAsync(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), "");
}
/** Fetches both models once. Until they are in, or if they never arrive, the plain figures stand in. */
export async function loadBodies() {
  await Promise.allSettled([
    fetchModel("people").then((g) => {
      const parts = new Map<string, THREE.SkinnedMesh>(); g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { deinterleaveGeometry((o as THREE.SkinnedMesh).geometry); parts.set((g.parser.json.meshes[g.parser.associations.get(o as THREE.Mesh)!.meshes!].name as string), o as THREE.SkinnedMesh); } });
      people = { root: g.scene.getObjectByName("people")!, parts, clips: g.animations };
    }),
    fetchModel("monster").then((g) => { beast = g.scene; g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) monster = o as THREE.SkinnedMesh; }); }),
  ]);
}
export const haveBody = (isMonster: boolean) => !!(isMonster ? monster : people);

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return (h ^ (h >>> 13)) >>> 0; };
/** The same person looks the same on every screen, because their look comes from who they are. */
export const lookOf = (id: string) => { const n = hash(id); return { parts: PARTS.map((p, i) => `${OUTFITS[(n >>> (i * 3)) % OUTFITS.length]}:${p}`), skin: (n >>> 13) % SKIN.length }; };
const dressed = new Map<string, THREE.BufferGeometry>();
function dress(id: string) {
  const look = lookOf(id), key = look.parts.join() + look.skin, have = dressed.get(key); if (have) return have;
  const g = mergeGeometries(look.parts.map((p) => {
    const m = people!.parts.get(p)!, c = m.geometry.clone(), col = c.getAttribute("color"), tone = SKIN[look.skin];
    for (let i = 0; i < (m.userData.skin ?? m.geometry.userData.skin ?? 0); i++) col.setXYZ(i, Math.min(1, col.getX(i) * tone[0]), Math.min(1, col.getY(i) * tone[1]), Math.min(1, col.getZ(i) * tone[2]));
    return c;
  }))!;
  dressed.set(key, g); return g;
}
/** Baked light doesn't reach moving things, so they glow a little in their own colours by how bright the spot is. */
function cloth(tint: number) {
  const m = new THREE.MeshStandardMaterial({ color: tint, vertexColors: true, roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor.rgb;"); }; m.customProgramCacheKey = () => "cloth"; return m;
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion();
/** Turns a bone in the world rather than against its parent. */
function turn(b: THREE.Object3D, q: THREE.Quaternion) { b.parent!.getWorldQuaternion(R); b.quaternion.premultiply(R.clone().invert().multiply(q).multiply(R)); b.updateWorldMatrix(false, true); }
const twist = (b: THREE.Object3D, axis: THREE.Vector3, by: number) => { if (Math.abs(by) > 1e-4) turn(b, Q.setFromAxisAngle(axis, by)); };
/** Bends an arm or a leg so its end lands on `to`, with the elbow or knee pointing along `pole`. */
function reach(upper: THREE.Object3D, lower: THREE.Object3D, low: number, to: THREE.Vector3, pole: THREE.Vector3) {
  upper.getWorldPosition(A); lower.getWorldPosition(B); const up = A.distanceTo(B); D.copy(to).sub(A); const far = Math.min(D.length(), (up + low) * 0.999) || 0.001; D.normalize();
  const along = (up * up + far * far - low * low) / (2 * far), out = Math.sqrt(Math.max(0, up * up - along * along)); E.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
  C.copy(A).addScaledVector(D, along).addScaledVector(E, out); // where the joint goes
  turn(upper, Q.setFromUnitVectors(B.sub(A).normalize(), E.copy(C).sub(A).normalize()));
  lower.getWorldPosition(B); E.set(0, 1, 0).transformDirection(lower.matrixWorld); C.copy(A).addScaledVector(D, far).sub(B).normalize(); turn(lower, Q.setFromUnitVectors(E, C));
}

export function person(id: string) {
  const inner = new THREE.Group(), rig = clone(people!.root), first = people!.parts.values().next().value!, bones: Bones = {}; rig.traverse((o) => { bones[o.name] = o as THREE.Bone; });
  const material = cloth(0xf2ece0), mesh = new THREE.SkinnedMesh(dress(id), material); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
  mesh.bind(new THREE.Skeleton(first.skeleton.bones.map((b) => bones[b.name]), first.skeleton.boneInverses), new THREE.Matrix4()); inner.add(rig, mesh); inner.rotation.y = Math.PI; inner.scale.setScalar(0.97);
  const mixer = new THREE.AnimationMixer(rig), acts = Object.fromEntries(people!.clips.map((c) => { const a = mixer.clipAction(c); a.setEffectiveWeight(0); if (c.name === "Death") { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } return [c.name, a]; })), weight: Record<string, number> = { Idle: 1 };
  const x = new THREE.Vector3(), ahead = new THREE.Vector3(), chest = new THREE.Vector3(), to = new THREE.Vector3(), pole = new THREE.Vector3(), foot = [new THREE.Vector3(), new THREE.Vector3()];
  const all = first.skeleton.bones.map((b) => bones[b.name]), clean = all.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() })); // the pose before this file bends it, put back every frame
  let phase = Math.random(), low = 0, lie = 0, hold = 0, crawl = 0;
  return {
    inner, material,
    /** hands: what they hold, placed here each frame at the chest. */
    pose(body: THREE.Object3D, hands: THREE.Object3D, torch: THREE.Object3D, o: Stance, v: Moving, dt: number) {
      const go = Math.min(1, v.speed / 0.8), ease = Math.min(1, dt * 10), run = Math.max(0, Math.min(1, (v.speed - 2.2) / 1)), sum = Math.abs(v.fwd) + Math.abs(v.side) || 1, on = o.dead || o.down ? 0 : go, want: Record<string, number> = {};
      want.Death = o.dead ? 1 : 0; want.Interact = !o.dead && !o.down && o.busy ? 1 : 0; const rest = 1 - want.Death - want.Interact;
      want.Idle = rest * (1 - on); want.Walk = rest * on * (1 - run); const r = rest * on * run; want.Run = r * Math.max(0, v.fwd) / sum; want.Run_Back = r * Math.max(0, -v.fwd) / sum; want.Run_Left = r * Math.max(0, -v.side) / sum; want.Run_Right = r * Math.max(0, v.side) / sum; want.HitRecieve = v.flinch * 0.8;
      phase = (phase + (v.speed * dt / (STRIDE.walk + (STRIDE.run - STRIDE.walk) * run)) * (run < 0.5 && v.fwd < -0.2 ? -1 : 1) + 1) % 1;
      for (const [k, a] of Object.entries(acts)) {
        const w = (weight[k] = (weight[k] ?? 0) + ((want[k] ?? 0) - (weight[k] ?? 0)) * (k === "Death" || k === "HitRecieve" ? Math.min(1, dt * 18) : ease)); a.setEffectiveWeight(w);
        if (w < 0.005) { if (a.isRunning() || a.paused) a.stop(); continue; }
        if (!a.isRunning() && !(k === "Death" && a.time > 0)) a.reset().setEffectiveWeight(w).play();
        if (k === "Walk" || k.startsWith("Run")) a.time = phase * a.getClip().duration;
      }
      all.forEach((b, i) => { b.quaternion.copy(clean[i].q); b.position.copy(clean[i].p); }); mixer.update(dt); all.forEach((b, i) => { clean[i].q.copy(b.quaternion); clean[i].p.copy(b.position); });
      low += ((o.crouch && !o.down && !o.dead ? 1 : 0) - low) * Math.min(1, dt * 12); lie += ((o.down ? 1 : 0) - lie) * Math.min(1, dt * 7); hold += ((o.dead || o.busy ? 0 : 1) - hold) * ease;
      inner.rotation.x = -lie * 1.5; inner.position.set(0, lie * 0.17, lie * 0.8); body.updateWorldMatrix(true, true);
      x.set(1, 0, 0).transformDirection(body.matrixWorld); ahead.set(0, 0, -1).transformDirection(body.matrixWorld);
      const b = bones; b.FootL.getWorldPosition(foot[0]); b.FootR.getWorldPosition(foot[1]);
      if (lie > 0.02) { // on their front, dragging themselves along
        crawl += v.speed * dt * 5; twist(b.Head, x, 0.9 * lie); ["L", "R"].forEach((s, i) => { const k = Math.sin(crawl + i * Math.PI), m = i ? 1 : -1; b.Chest.getWorldPosition(to).addScaledVector(ahead, 0.3 + k * 0.13).addScaledVector(x, m * 0.22); to.y = body.getWorldPosition(C).y + 0.05; pole.copy(x).multiplyScalar(m); pole.y = 0.4; reach(b[`UpperArm${s}`], b[`LowerArm${s}`], 0.23, to, pole); });
      } else {
        if (low > 0.01) { b.Body.position.y -= low * 0.4; b.Body.updateWorldMatrix(false, true); twist(b.Abdomen, x, -low * 0.42); twist(b.Neck, x, low * 0.3); ["L", "R"].forEach((s, i) => { pole.copy(ahead).addScaledVector(x, i ? 0.25 : -0.25); reach(b[`UpperLeg${s}`], b[`LowerLeg${s}`], 0.44, foot[i], pole); }); }
        if (!o.dead) { twist(b.Torso, x, v.pitch * 0.4); twist(b.Neck, x, v.pitch * 0.35); }
      }
      // What they hold rides on the chest and tips with where they look; then the hands go to it
      b.Chest.getWorldPosition(chest); body.worldToLocal(chest); const c = Math.cos(v.pitch), s = Math.sin(v.pitch), run2 = run * go * 0.05, put = (h: THREE.Object3D, px: number, py: number, pz: number) => { h.position.set(chest.x + px, chest.y + py * c - pz * s, chest.z + pz * c + py * s); h.rotation.set(v.pitch, 0, 0); h.updateWorldMatrix(false, true); };
      put(hands, 0.09, o.long ? 0.02 : 0.06 - run2, o.long ? -0.26 : -0.36); put(torch, 0.19, -0.1 - run2, -0.3);
      if (hold > 0.3 && lie < 0.5) {
        const armed = !!o.gun; pole.copy(x).multiplyScalar(0.55); pole.y = -1; (armed ? hands : torch).localToWorld(to.set(0.01, -0.03, 0.05)); reach(b.UpperArmR, b.LowerArmR, 0.235, to, pole);
        if (armed) { pole.copy(x).multiplyScalar(-0.55); pole.y = -1; hands.localToWorld(o.long ? to.set(-0.03, -0.02, -0.17) : to.set(-0.035, -0.05, 0.03)); reach(b.UpperArmL, b.LowerArmL, 0.235, to, pole); }
      }
    },
    free() { mixer.stopAllAction(); material.dispose(); mesh.skeleton.dispose(); },
  };
}

export function creature() {
  const inner = clone(beast!), b: Bones = {}; let mesh!: THREE.SkinnedMesh; inner.traverse((o) => { b[o.name] = o as THREE.Bone; if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  const was = monster!.material as THREE.MeshStandardMaterial, material = new THREE.MeshStandardMaterial({ color: 0xa69c96, map: was.map, roughness: 0.72, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: was.map, emissiveIntensity: 0 }); mesh.material = material; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 1.9);
  inner.rotation.y = Math.PI; inner.scale.setScalar(1.15); const hipY = b.hips.position.y;
  let phase = 0, t = Math.random() * 9, fast = 0, leap = 0, stun = 0, jerk = 0, next = 1, tilt = 0, pan = 0, flap = 0, arm = 1, was2 = 0;
  const mix = (from: number, to: number, k: number) => from + (to - from) * k, soft = (k: number) => k * k * (3 - 2 * k);
  return {
    inner, material,
    pose(_body: THREE.Object3D, _hands: THREE.Object3D, _torch: THREE.Object3D, o: Stance, v: Moving, dt: number) {
      const alive = 1 - v.fall, ease = Math.min(1, dt * 8); t += dt; phase += (v.speed * dt * Math.PI * 2 * (v.fwd < -0.3 ? -1 : 1)) / STRIDE.monster;
      fast += (Math.max(0, Math.min(1, (v.speed - 5.6) / 2)) - fast) * ease; leap += ((o.leap ? 1 : 0) - leap) * Math.min(1, dt * 14); stun += ((o.stunned ? 1 : 0) - stun) * Math.min(1, dt * 12);
      // A head that never quite sits still: now and then it snaps to one side
      if ((next -= dt) < 0) { next = 0.12 + Math.random() ** 2 * 4; tilt = (Math.random() - 0.5) * 0.9; pan = (Math.random() - 0.5) * 0.7; if (Math.random() < 0.6) tilt = pan = 0; } jerk = Math.min(1, dt * 22);
      const go = Math.min(1, v.speed / 2.5) * alive, amp = go * mix(0.34, 0.56, fast), sin = Math.sin(phase), cos = Math.cos(phase), breath = Math.sin(t * 1.7) * 0.03;
      if (v.swing > was2 + 0.3) arm = -arm; was2 = v.swing; const s = 1 - v.swing, hit = v.swing > 0 ? (s < 0.35 ? soft(s / 0.35) : 1) : 0, cut = v.swing > 0 && s >= 0.35 ? soft((s - 0.35) / 0.65) : 0, out = v.swing > 0 ? hit * (1 - Math.max(0, (cut - 0.75) / 0.25)) : 0;
      b.hips.position.y = hipY + (Math.abs(cos) * 0.05 - 0.03) * go - stun * 0.06; b.hips.rotation.set(0, sin * 0.12 * go, cos * 0.05 * go);
      b.spine.rotation.set(0.05 + breath + fast * 0.24 + leap * 0.35 - stun * 0.3 - v.flinch * 0.3 + cut * out * 0.3, -sin * 0.14 * go + arm * (0.45 * hit - 1.0 * cut) * out, 0); b.chest.rotation.set(breath + fast * 0.1 + leap * 0.15 - stun * 0.15 - v.flinch * 0.2, -sin * 0.1 * go + arm * (0.3 * hit - 0.7 * cut) * out, 0);
      const h = b.head.rotation; h.x += (-0.1 - fast * 0.3 - leap * 0.45 + stun * 0.5 - v.pitch * 0.6 + v.flinch * 0.4 - h.x) * jerk; h.y += (pan * alive + Math.sin(t * 40) * 0.25 * stun - h.y) * jerk; h.z += (tilt * alive - h.z) * jerk;
      let front = 0, back = 0;
      ([["L", 1], ["R", -1]] as const).forEach(([k, m]) => {
        const w = sin * m, lift = Math.max(0, cos * m), thigh = -w * amp - leap * (m > 0 ? 0.22 : -0.6) - 0.04 * go; b[`leg${k}`].rotation.set(thigh, 0, 0); b[`shin${k}`].rotation.set(0.05 + lift * amp * 1.5 + leap * 0.4 + stun * 0.15, 0, 0); b[`foot${k}`].rotation.set(-thigh * 0.4 - lift * 0.2, 0, 0); front = Math.max(front, -thigh); back = Math.max(back, thigh);
        const mine = arm === m ? out : 0, reachOut = Math.max(fast * alive, leap), shake = Math.sin(t * 31 + m) * 0.12 * stun, hang = w * amp * 0.7 - 0.08 + breath * 2;
        let a = mix(hang, -1.25 + w * 0.3 - leap * 0.35, reachOut), f = mix(-0.12 - go * 0.15, -0.35, reachOut), y = 0, z = m * (0.05 + breath);
        a = mix(a, -2.3 + shake, stun); f = mix(f, -1.7, stun); z = mix(z, -m * 0.35, stun);
        a = mix(a, mix(-2.55, -0.55, cut), mine); f = mix(f, mix(-0.9, -0.1, cut), mine); y = mix(y, -m * 0.9 * cut, mine);
        a = mix(a, -0.5, v.fall); f = mix(f, -0.3, v.fall); z = mix(z, m * 0.9, v.fall);
        b[`arm${k}`].rotation.set(a, y, z); b[`fore${k}`].rotation.set(f, 0, 0); b[`hand${k}`].rotation.set(mix(-0.1, 0.35, Math.max(reachOut, mine)) * -1, 0, 0); b[`claw${k}`].rotation.set(mix(0.05 + breath, -0.4, Math.max(reachOut, mine * (1 - cut))), 0, 0);
      });
      flap += (go * 0.12 + fast * 0.28 + leap * 0.4 - flap) * Math.min(1, dt * 5); b.front.rotation.set(-front * 0.95 + flap * 0.3, 0, 0); b.back.rotation.set(back * 0.6 + flap, 0, 0);
    },
    free() { material.dispose(); },
  };
}

/** The monster's own forearm and claws, for the hands you see when you are it. They point away from you, palm down. */
export function clawMesh(side: 1 | -1) {
  if (!monster) return null; const g = monster.geometry, names = monster.skeleton.bones.map((x) => x.name), k = side > 0 ? "R" : "L", ok = new Set([`fore${k}`, `hand${k}`, `claw${k}`].map((n) => names.indexOf(n)));
  const J = g.getAttribute("skinIndex"), idx = g.index!, keep: number[] = []; for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every((n) => ok.has(J.getX(n)))) keep.push(...t); }
  const out = new THREE.BufferGeometry(); for (const n of ["position", "normal", "uv"]) out.setAttribute(n, g.getAttribute(n)); out.setIndex(keep);
  const at = (n: string) => new THREE.Vector3().setFromMatrixPosition(monster!.skeleton.boneInverses[names.indexOf(n)].clone().invert()), elbow = at(`fore${k}`), tip = at(`claw${k}`), z = elbow.clone().sub(tip).normalize(), y = new THREE.Vector3(-side, 0, 0); y.addScaledVector(z, -y.dot(z)).normalize();
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).invert().multiply(new THREE.Matrix4().makeTranslation(-tip.x, -tip.y, -tip.z));
  const o = new THREE.Mesh(out.index!.count ? out.clone().applyMatrix4(m) : out, new THREE.MeshStandardMaterial({ map: (monster.material as THREE.MeshStandardMaterial).map, roughness: 0.7, side: THREE.DoubleSide })); return o;
}
