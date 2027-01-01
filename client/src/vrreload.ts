// Reloading by hand in VR. Trigger near the magazine grabs it, pulling away takes it out, the belt gives a fresh one, and bringing that to the gun puts it in.
// The server's own timed reload runs underneath, started the moment the old magazine leaves, so a hand reload is never quicker than a button one.
import * as THREE from "three";
import { WEAPONS } from "../../shared/items.ts";

type V = { x: number; y: number; z: number };
export type ReloadIn = {
  gun: string; // WEAPONS key in hand, or "" while nothing is held (mid-reload that is a pause, not a fresh start)
  magWorld: V; magDir: V; offHand: V; // metres, all in the same space. magDir: the way the magazine leaves
  offTrigger: number; belt: boolean; // belt: the off hand is at the waist
  serverReloading: number; mag: number; spare: number; // straight off the player record
};
/** in: loaded and usable. grab: a hand on the magazine. old: pulled out, still held. empty: gun open, hand empty. fresh: a new one held. wait: it's in, the server is still finishing. */
export type ReloadState = "in" | "grab" | "old" | "empty" | "fresh" | "wait";
export type ReloadOut = {
  state: ReloadState; magInGun: boolean; magInHand: "" | "old" | "fresh";
  rounds: number; fire: boolean; // what to show as loaded, and whether a shot may be sent at all
  send: "" | "reload"; haptic: number; // haptic: 0 for none, else how strong, for one short buzz
  sound: "" | "dry" | "magout" | "magin" | "rack" | "take"; hint: string;
  light: "" | "gun" | "belt"; // where the free hand has to go next, once the gun is empty or open
};

const REACH = 0.14, PULL = 0.08, INSERT = 0.12; // metres. Forgiving, because the controllers are strapped to a real stock
const EARLY = 0.3; // a squeeze this many seconds before the hand arrives still counts
const AGAIN = 0.6; // how long the server gets to answer before it is asked again
/** These open instead of dropping a magazine, so nothing is left in the hand. */
const OPENS: Record<string, string> = { revolver: "Take rounds from your belt", double: "Take shells from your belt" };

export function makeReload() {
  let kind = "", state: ReloadState = "in", held = false, squeezed = 9, since = 0, from = 0, loaded = false, told = "", telling = 0;
  const grip = { x: 0, y: 0, z: 0 };
  const out: ReloadOut = { state: "in", magInGun: true, magInHand: "", rounds: 0, fire: false, send: "", haptic: 0, sound: "", hint: "", light: "" };
  const reset = () => { state = "in"; loaded = false; squeezed = 9; telling = 0; };
  const feel = (haptic: number, sound: ReloadOut["sound"] = "") => { out.haptic = haptic; out.sound = sound; };
  const tell = (text: string) => { told = text; telling = 1.5; };
  return {
    /** For anything that puts the player back to square one: going down, dying, a new round. */
    reset,
    step(i: ReloadIn, dt: number): ReloadOut {
      out.send = ""; feel(0); telling = Math.max(0, telling - dt);
      if (i.gun && i.gun !== kind) { reset(); kind = i.gun; }
      const w = WEAPONS[kind], most = w?.magazine ?? 0, opens = kind in OPENS;
      const was = held; held = i.offTrigger > (held ? 0.3 : 0.55); squeezed = held && !was ? 0 : squeezed + dt;
      const squeeze = held && squeezed < EARLY, ox = i.offHand.x - i.magWorld.x, oy = i.offHand.y - i.magWorld.y, oz = i.offHand.z - i.magWorld.z, near = i.gun ? Math.hypot(ox, oy, oz) : 9;

      if (state === "grab" && (!held || !i.gun)) state = "in";
      else if (state === "in" && i.gun && squeeze && near < REACH) {
        squeezed = 9;
        if (i.mag >= most) { feel(0.15); tell("It's already full"); }
        else if (!i.spare && !i.serverReloading) { feel(0.15); tell("No spare rounds"); }
        else { state = "grab"; grip.x = ox; grip.y = oy; grip.z = oz; feel(0.3); }
      } else if (state === "grab") {
        const x = ox - grip.x, y = oy - grip.y, z = oz - grip.z;
        if (Math.hypot(x, y, z) > PULL || x * i.magDir.x + y * i.magDir.y + z * i.magDir.z > PULL * 0.6) {
          state = opens ? "empty" : "old"; from = i.mag; loaded = false; since = 0; feel(0.6, "magout"); if (!i.serverReloading) out.send = "reload";
        }
      } else if (state === "old") { if (!held) state = "empty"; }
      else if (state === "empty") { if (squeeze && i.belt) { state = "fresh"; squeezed = 9; feel(0.4, "take"); } }
      else if (state === "fresh") {
        if (!held) state = "empty"; // dropped it. The belt always has another
        else if (near < INSERT) { state = "wait"; feel(1, "magin"); }
      }

      // Everything about the server's side waits while the gun is out of the hand: its numbers are about something else then
      if (state !== "in" && state !== "grab" && i.gun) {
        // A last shot can still be on its way back from the server, so the count to beat is the lowest one seen
        since += dt; if (i.mag > from || i.mag >= most) loaded = true; if (!loaded) from = Math.min(from, i.mag);
        if (i.serverReloading) since = 0;
        // Using a door, being hit or a lost message stops the server's reload. Ask again, or give up if there is nothing left to load
        else if (!loaded && since > AGAIN) { if (i.spare) { out.send = "reload"; since = 0; } else { reset(); tell("No spare rounds"); } }
        if (state === "wait" && loaded && !out.sound) { state = "in"; feel(0.5, "rack"); }
      }

      const shut = state === "in" || state === "grab";
      out.state = state; out.magInGun = shut || state === "wait"; out.magInHand = state === "old" || state === "fresh" ? state : "";
      out.rounds = shut ? i.mag : 0; out.fire = shut && !!i.gun && i.mag > 0 && !i.serverReloading;
      out.hint = telling ? told : state === "grab" ? (opens ? "Pull to open it" : "Pull it out") : state === "old" ? "Let go to drop it" : state === "empty" ? OPENS[kind] ?? "Take a magazine from your belt" : state === "fresh" ? "Push it into the gun" : state === "wait" ? "Loading"
        : !i.gun || i.mag || i.serverReloading ? "" : i.spare ? (opens ? "Squeeze the trigger on the gun to open it" : "Grab the magazine with the trigger") : "No rounds left";
      out.light = !i.gun ? "" : state === "empty" || state === "old" ? "belt" : state === "fresh" || (state !== "wait" && !i.mag && i.spare > 0 && !i.serverReloading) ? "gun" : "";
      return out;
    },
  };
}

// ---- the thing in your hand
const mat = (color: number, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const dark = mat(0x2b2d2f, 0.55, 0.4), pale = mat(0x6b6e70, 0.4, 0.6), olive = mat(0x4b4a38, 0.75, 0.2), brass = mat(0xb98b3e, 0.35, 0.7), red = mat(0x8f2f24, 0.6, 0);
/** A block in centimetres: wide, tall, deep, then where its middle is. */
const block = (w: number, h: number, d: number, y: number, z: number, m: THREE.Material, lean = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w * 0.01, h * 0.01, d * 0.01), m); o.position.set(0, y * 0.01, z * 0.01); o.rotation.x = lean; return o; };
/** A cylinder in centimetres. turn: about x, 0 stands it up. */
const round = (r: number, h: number, x: number, y: number, z: number, m: THREE.Material, turn = 0, side = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.01, r * 0.01, h * 0.01, 14), m); o.position.set(x * 0.01, y * 0.01, z * 0.01); o.rotation.set(turn, 0, side); return o; };
const top = (w: number, d: number) => round(w * 0.32, d, 0, 0.2, 0, brass, Math.PI / 2); // the round showing at the lips
const straight = (w: number, h: number, d: number, lean: number) => [block(w, h, d, -h / 2, lean * h * 0.5, dark, -lean), block(w * 1.25, 0.6, d * 1.12, -h, lean * h, pale, -lean), top(w, d * 0.8)];
/** Follows a bend forward, the way a long rifle magazine does. */
const curved = (w: number, d: number) => [...[0, 1, 2, 3].map((i) => block(w, 4.4, d, -2 - i * 3.7, -0.25 * i * i - 0.1, dark, i * 0.13)), block(w * 1.2, 0.7, d * 1.1, -15.2, -3.3, pale, 0.45), top(w, d * 0.8)];
const MAGS: Record<string, () => THREE.Object3D[]> = {
  pistol: () => straight(1.7, 9, 3, 0.12), compact: () => straight(1.8, 13, 3, 0), smg: () => curved(1.9, 3.6), rifle: () => straight(2.4, 11, 6.6, -0.12),
  drum: () => [block(2.4, 3, 5.4, -1.2, 0, dark), block(6.2, 8.4, 7.4, -6.4, 0, olive), round(3.1, 7.4, 0, -10.4, 0, olive, Math.PI / 2), top(2.4, 4.6)],
  lmg: () => [block(7.6, 12, 18, -7, 0, olive), block(8, 0.8, 18.4, -1.2, 0, dark), ...[-2, -1, 0, 1, 2].map((i) => round(0.45, 4.6, i * 1.1, -0.5, 0, brass, Math.PI / 2))],
  // Six in a ring on a holder, and a pair of shells, noses first
  revolver: () => [round(1.5, 1.2, 0, -1, 2.2, dark, Math.PI / 2), ...[0, 1, 2, 3, 4, 5].map((i) => round(0.45, 3.4, Math.cos((i * Math.PI) / 3) * 1.1, Math.sin((i * Math.PI) / 3) * 1.1 - 1, 0, brass, Math.PI / 2))],
  double: () => [-1, 1].flatMap((s) => [round(0.95, 5.2, s, -1, -0.8, red, Math.PI / 2), round(1, 1.3, s, -1, 2.4, brass, Math.PI / 2)]),
};
/** The loose magazine, speed loader or pair of shells for a gun. The middle of its top is at 0,0,0, it hangs down and faces -z, in metres. */
export function looseMag(kind: string) { const g = new THREE.Group(); g.add(...(MAGS[kind] ?? MAGS.smg)()); return g; }

// ---- the light that shows the hand where to go
const GLOW = 0xffc35a, BEADS = 7;
/** A glow where the hand has to go next, a shining copy of the magazine at the belt, and a row of beads running there from the hand. Seen through the gun and the hands. */
export function magLight() {
  const look = { color: GLOW, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending } as const;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32); fade.addColorStop(0, "#fff"); fade.addColorStop(0.35, "#fff6"); fade.addColorStop(1, "#fff0"); g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  const root = new THREE.Group(), map = new THREE.CanvasTexture(c), halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...look, map })), beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.006, 1), new THREE.MeshBasicMaterial({ ...look, opacity: 0.8 }), BEADS), shine = new THREE.MeshBasicMaterial({ ...look, opacity: 0.35 }), copies = new Map<string, THREE.Object3D>(), M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3();
  let copy: THREE.Object3D | null = null; root.add(halo, beads); beads.frustumCulled = false; halo.renderOrder = beads.renderOrder = 40; root.visible = false;
  return {
    root, dispose() { map.dispose(); halo.material.dispose(); beads.dispose(); shine.dispose(); },
    /** at: where to, or null for no light. belt: what to show there, "" for only the glow. hand: where the free hand is, if it can be seen. */
    show(at: THREE.Vector3 | null, belt: string, hand: THREE.Vector3 | null, time: number) {
      root.visible = !!at; if (!at) return; const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      halo.position.copy(at); halo.scale.setScalar(belt ? 0.42 + pulse * 0.1 : 0.2 + pulse * 0.06); halo.material.opacity = 0.55 + pulse * 0.35;
      const want = belt ? copies.get(belt) ?? null : null; if (copy && copy !== want) copy.visible = false; copy = want;
      if (belt && !copy) { copy = looseMag(belt); copy.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = shine; m.renderOrder = 41; } }); copies.set(belt, copy); root.add(copy); }
      if (copy) { copy.visible = true; copy.position.copy(at).y += 0.05; }
      const far = hand ? hand.distanceTo(at) : 0; beads.visible = far > 0.16; if (beads.visible) { for (let i = 0; i < BEADS; i++) { const t = (i / BEADS + time * 0.45) % 1; P.lerpVectors(hand!, at, t); M.identity().scale(S.setScalar(Math.sin(t * Math.PI) * 1.3)).setPosition(P); beads.setMatrixAt(i, M); } beads.instanceMatrix.needsUpdate = true; }
    },
  };
}
