// Playing in a headset. Loaded only when someone presses Enter VR, so nobody else downloads it.
// The rules don't know about VR: this makes the same Input everybody sends, plus where the gun is and where its barrel points.
import * as THREE from "three";
import type { Match, Player } from "../../shared/state.ts";
import { AIM, CROUCH, FIRE, FLY, GEAR, HEAL, LIGHT, LUNGE, RELOAD, SNEAK, SPRINT, SWAP, USE, type Aim, type Input } from "../../shared/sim.ts";
import { AMMO_KINDS, GEAR as THINGS, WEAPONS } from "../../shared/items.ts";
import { GUN, HUMAN, MONSTER, ROUND } from "../../shared/tuning.ts";
import { shutDoors } from "../../shared/match.ts";
import type { World } from "../../shared/world.ts";
import { fist, gun as gunModel, gunCopy, gunsIn, type Gun } from "./guns.ts";
import { boreFrom, facingOf, flicker, Hold, leaning, lift, pitchOf, raised, repeater, stooped, yawOf } from "./grip.ts";
import { look, toggles, type Action } from "./input.ts";
import { flush, ride } from "./raf.ts";
import type { build } from "./scene.ts";
import { change, onSettings, settings } from "./settings.ts";
import { nudge, STOCK, stockWords } from "./stock.ts";
import { drawBig } from "./minimap.ts";
import { emptyHud, perksOf, readHud, sheet, vrPanels, type VrHud } from "./vrpanels.ts";
import { looseMag, magLight, makeReload, type ReloadOut } from "./vrreload.ts";
import { after, INK_NAME, INKS, MARK_NAME, MARKS, OPTIC_NAME, OPTICS } from "./sightnames.ts";
import { makeScope, makeSight, setMark, type Sight } from "./vrsights.ts";
import { puzzlePanel } from "./vrpuzzle.ts";
import type { Button } from "./admin.ts";
import { keyAt, type Keypad } from "./keypad.ts";

onSettings((s) => setMark(s.vrMark, s.vrInk));

export type Host = {
  world: ReturnType<typeof build>;
  frame(): void; ended(): void;
  me(): Player | null; match(): Match | null; map(): World; host(): boolean;
  /** none: the main menu. look: walking round alone. play: in a room or a round. */
  mode(): "none" | "look" | "play"; menu(): boolean; playing(): boolean; dialog(): "" | "puzzle";
  act(a: Action): void; resume(): void; solo(): void; start(): void; quit(): void;
  /** For typing a room's code or the secret one. why: what the page last complained about. */ pad: Keypad; why(): string; /** Takes an item by hand. */ grab(id: string): void; named(kind: string): string;
  admin: { on: boolean; said(): string; to(): string; next(): void; pages: Record<string, { name: string; list(m: Match): Button[] }>; ask(b: Button): void };
  /** The Zombies loadout, a line each. */ kit(): { name: string; value: string; go(): void }[]; code(): string; /** Brings the flat page's tags up to date. */ tally(): void;
  goal(): { at: { x: number; y: number; z: number }; name: string } | null; threat(): VrHud["threat"]; own(sound: string, loud: number): void;
};
export type Holding = { kind: string; parts: string; out: boolean; hunter: boolean; hidden: boolean; crouch: boolean; speed: number };

// ---- what is where on each gun, in centimetres from the grip

/** The magazine is part of the model, so it is cut out along these lines: from, to, and everything lower than. */
const CUT: Record<string, [number, number, number]> = { compact: [2.9, 7.7, 1.5], smg: [8.7, 19.5, 0.5], rifle: [10.5, 20, 0.3], drum: [8.8, 19.5, 4], lmg: [17, 41, 0.5] };
/** Where a hand finds it, and which way it comes out. The revolver's is its cylinder, the double-barrel's its breech. */
const MAG: Record<string, { at: [number, number]; out: [number, number] }> = {
  pistol: { at: [-2.5, -8], out: [-0.25, -1] }, revolver: { at: [8, 2.8], out: [-1, 0.2] }, compact: { at: [5.2, -1], out: [0, -1] }, smg: { at: [12.5, -2.5], out: [0.4, -1] },
  double: { at: [9, 5.5], out: [-1, 0.6] }, rifle: { at: [15.3, -2], out: [0, -1] }, drum: { at: [14, 0], out: [0, -1] }, lmg: { at: [29, -4], out: [0, -1] },
};
type Shown = { root: THREE.Group; mag: THREE.Object3D[]; glow: THREE.MeshStandardMaterial[]; gun: Gun; sight: Sight | null };
/** Nothing in the building lights a thing you carry, so what you hold glows a little by itself, by as much as the room does. */
function glowing(o: THREE.Object3D, glow: THREE.MeshStandardMaterial[]) {
  const made = new Map<THREE.Material, THREE.Material>();
  o.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = false; let c = made.get(m.material as THREE.Material);
    if (!c) { c = (m.material as THREE.Material).clone(); const s = c as THREE.MeshStandardMaterial; if (s.isMeshStandardMaterial) { s.metalness *= 0.3; s.emissive.copy(s.color); s.emissiveMap = s.map; glow.push(s); } made.set(m.material as THREE.Material, c); } m.material = c; });
  return o;
}
/** optic: the sight he picked for the headset. It goes on whatever the gun has: a sight found in the round still helps, but looks like this one. */
function show(kind: string, parts: string, optic: string, picture: THREE.Texture): Shown {
  parts = ["none", ...parts.split(",").slice(1)].join(",");
  const root = gunCopy(kind, parts, true) as THREE.Group, mag: THREE.Object3D[] = [], glow: THREE.MeshStandardMaterial[] = [], cut = CUT[kind];
  if (cut) for (const o of [...root.children] as THREE.Mesh[]) {
    const p = o.geometry.attributes.position, keep: number[] = [], take: number[] = [];
    for (let i = 0; i < p.count; i += 3) { const x = -(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) * 33.33, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) * 33.33; (x > cut[0] && x < cut[1] && y < cut[2] ? take : keep).push(i, i + 1, i + 2); }
    if (!take.length) continue; const half = (list: number[]) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(o.geometry.attributes)) g.setAttribute(k, a); g.setIndex(list); return new THREE.Mesh(g, o.material); };
    const m = half(take); root.remove(o); root.add(half(keep), m); mag.push(m);
  }
  glowing(root, glow); const gun = { ...gunModel(kind, parts) }, sight = makeSight(optic, gun, picture); if (sight) { gun.sight = sight.sight; root.add(glowing(sight.body, glow), sight.glass); if (sight.lens) root.add(sight.lens); }
  return { root, mag, glow, gun, sight };
}

// ---- the two hands

const TRIGGER = 0, SQUEEZE = 1, STICK = 3, LOW = 4, HIGH = 5; // LOW is A or X, HIGH is B or Y
type Hand = { side: "left" | "right"; at: THREE.Vector3; turn: THREE.Quaternion; seen: boolean; lost: number; pad: Gamepad | null; now: boolean[]; was: boolean[]; x: number; y: number; spaces: { ray: THREE.Group; grip: THREE.Group } | null; fist: THREE.Group };
const hit = (h: Hand, b: number) => h.now[b] && !h.was[b];
function read(h: Hand, dt: number) {
  h.was = h.now; h.now = []; h.x = h.y = 0; const see = !!h.spaces?.ray.visible && h.spaces.grip.visible; h.lost = see ? 0 : h.lost + dt; h.seen = !!h.spaces && h.lost < 0.4; /* on a gunstock the controllers hide each other for a moment: they stay where they were last seen */ const b = h.pad?.buttons;
  if (see) { h.at.copy(h.spaces!.grip.position); h.turn.copy(h.spaces!.ray.quaternion); } // held at the palm, pointing where the controller points
  if (!b) return;
  // Firm to press and easy to keep, so a squeeze that wavers doesn't drop the gun
  h.now[TRIGGER] = (b[0]?.value ?? 0) > (h.was[TRIGGER] ? 0.35 : 0.6); h.now[SQUEEZE] = (b[1]?.value ?? 0) > (h.was[SQUEEZE] ? 0.25 : 0.5);
  for (const i of [STICK, LOW, HIGH]) h.now[i] = !!b[i]?.pressed;
  const [x, y] = [h.pad!.axes[2] ?? 0, h.pad!.axes[3] ?? 0], d = Math.hypot(x, y), k = d < 0.16 ? 0 : Math.min(1, (d - 0.16) / 0.76) / d; h.x = x * k; h.y = y * k;
}
const buzz = (h: Hand, strength: number, ms: number) => { try { (h.pad as unknown as { hapticActuators?: { pulse(a: number, b: number): Promise<unknown> }[] })?.hapticActuators?.[0]?.pulse(strength, ms)?.catch?.(() => {}); } catch {} };

const UP = new THREE.Vector3(0, 1, 0);

export type VR = Awaited<ReturnType<typeof enterVR>>;
/** Asks for the headset and takes over the picture. Throws if the headset says no. */
export async function enterVR(o: Host) {
  const { world } = o, { renderer, scene, beam } = world, { xr } = renderer;
  const session = await navigator.xr!.requestSession("immersive-vr", { requiredFeatures: ["local-floor"], optionalFeatures: ["layers"] });
  let ready = false, done = false;
  xr.enabled = true; xr.setFramebufferScaleFactor(settings.quality === "fast" ? 0.7 : settings.quality === "sharp" ? 1 : 0.85);
  const cleanUp: (() => void)[] = []; session.addEventListener("end", () => { done = true; renderer.setAnimationLoop(null); xr.enabled = false; ride(false); cleanUp.forEach((f) => f()); o.ended(); setTimeout(() => dispatchEvent(new Event("resize"))); });

  // ---- the player's own space: everything the headset measures is in here
  const rig = new THREE.Group(), eye = new THREE.PerspectiveCamera(75, 1, world.camera.near, world.camera.far), glow: THREE.MeshStandardMaterial[] = []; rig.add(eye); scene.add(rig);
  const hand = (side: "left" | "right"): Hand => { const f = glowing(fist(side === "right" ? 1 : -1, side === "left"), glow) as THREE.Group; f.remove(f.children.at(-1)!); /* no sleeve: nobody knows where his elbow is */ rig.add(f); f.visible = false; return { side, at: new THREE.Vector3(), turn: new THREE.Quaternion(), seen: false, lost: 9, pad: null, now: [], was: [], x: 0, y: 0, spaces: null, fist: f }; };
  const hands = { left: hand("left"), right: hand("right") };
  for (const i of [0, 1]) { const ray = xr.getController(i), grip = xr.getControllerGrip(i);
    ray.addEventListener("connected", (e) => { const s = (e as unknown as { data: XRInputSource }).data, h = hands[s.handedness as "left"]; if (!h || s.hand) return; h.pad = s.gamepad ?? null; h.spaces = { ray, grip }; h.lost = 9; });
    ray.addEventListener("disconnected", () => { for (const h of Object.values(hands)) if (h.spaces?.ray === ray) { h.spaces = null; h.pad = null; } }); }

  // Lighter work for a headset: one torch without a shadow, one light for a friend's
  const wasShadow = beam.castShadow; beam.castShadow = false; world.beams.slice(1).forEach((b) => { b.visible = false; });
  world.camera.remove(beam, beam.target); scene.add(beam, beam.target);
  const torch = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0x3a3b3a, roughness: 0.6 }), b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.17, 12), m); b.rotation.x = -Math.PI / 2; b.position.z = -0.05; torch.add(b); glowing(torch, glow); rig.add(torch); }

  // Fades and flashes cover both eyes from just in front of them
  const veilMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), veil = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), veilMat); veil.position.z = -0.4; veil.renderOrder = 9999; veil.frustumCulled = false; eye.add(veil);
  // Only while setting up the gunstock: the line the bullet takes and the spot it lands
  const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 1, 5).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xff4a2e, transparent: true, opacity: 0.55, fog: false, toneMapped: false, depthWrite: false }));
  const spot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4a2e, fog: false, toneMapped: false, depthTest: false, transparent: true })); ray.visible = spot.visible = false; scene.add(ray, spot);
  // Where to go next in Hunted, seen through walls
  const way = new THREE.Mesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false, toneMapped: false, depthTest: false, transparent: true, opacity: 0.5 })); way.visible = false; way.renderOrder = 50; scene.add(way);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false })); dot.visible = false; scene.add(dot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false, toneMapped: false, transparent: true, opacity: 0.9, depthTest: false })); ring.visible = false; ring.renderOrder = 45; scene.add(ring); let taking = ""; // round whatever a hand would take // where a hand points on the keypad
  const blast = new THREE.Mesh(new THREE.CircleGeometry(0.035, 7), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); blast.visible = false;

  const panels = vrPanels(), puzzle = puzzlePanel(`Press ${settings.vrHand === "right" ? "B" : "Y"} to step away`); rig.add(panels.view, panels.setup, puzzle.root, panels.wrist);
  const chart = sheet(0.36, 0.18, 1536, true); chart.mesh.visible = false; chart.mesh.renderOrder = 30; rig.add(chart.mesh); let charted = 0, mapped = false; // the Zombies map. mapped: he has it open
  eye.add(panels.warn); const hud = emptyHud();
  const hold = new Hold(), reloading = makeReload(), body = new THREE.Group(); body.add(blast); rig.add(body); let loose: THREE.Object3D | null = null, looseKind = "";
  const scope = makeScope(renderer, scene, rig), guide = magLight(), hip = new THREE.Vector3(); rig.add(guide.root); let twiceAt = -1e9, trying = false, page = ""; /* inside the menu: "" the first list, "pad" the keypad, "admin" or one of its pages */ const wasZ: Record<string, number> = { left: 9, right: 9 }; // trying: on a line about sights in the menu, so there is a gun to see it on
  const guns = new Map<string, Shown>(), mags = new Map<string, THREE.Object3D>(); let shown: Shown | null = null, key = "";

  // ---- state
  const head = new THREE.Vector3(), headTurn = new THREE.Quaternion(), headWas = new THREE.Vector3(), lean = new THREE.Vector3(), F = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YXZ");
  const muzzle = new THREE.Vector3(), barrel = new THREE.Vector3(0, 0, -1), bore = new THREE.Vector3(), lamp = new THREE.Vector3(), ahead = new THREE.Vector3(0, 0, -1), magAt = new THREE.Vector3(), magOut = new THREE.Vector3(), offAt = new THREE.Vector3(), aim: Aim = [0, 0, 0, 0, 0];
  let low = -0.55, turn = 0, wrote = NaN, facing = 0, stand = 0, first = true, up = 0, stoop = false, held = false, joined = false, steadyPistol = false, aiming = false, sprint = false, pulse = 0, open = false, setup = false, at = 0, fire = false, moveX = 0, moveZ = 0, kick = 0, side = 0, back = 0, lit = 0, viewYaw = 0, setYaw = 0, asked = "", phase = "", reload: ReloadOut = reloading.step({ gun: "", magWorld: head, magDir: head, offHand: head, offTrigger: 0, belt: false, serverReloading: 0, mag: 0, spare: 0 }, 0);
  const snap = flicker(), nod = flicker(0.8), rowsRepeat = repeater(0.4, 4, 8), dirs = repeater(0.35, 5, 10), tweak = repeater();
  const main = () => hands[settings.vrHand], off = () => hands[settings.vrHand === "right" ? "left" : "right"];
  const stale: boolean[] = [], live = (b: number) => !!main().now[b] && !stale[b];
  const fresh = () => { first = true; stand = 0; };

  type Line = { name: string; value: string; go: () => void };
  /** The menu inside the headset. The rest of the menu stays on the flat page. */
  function lines(): Line[] {
    const now = o.match(), back = (to: string): Line => ({ name: "Back", value: "", go: () => { page = to; at = 0; } });
    if (page === "admin" && o.admin.on && now) return [back(""), { name: "For", value: o.admin.to(), go: () => o.admin.next() }, ...Object.entries(o.admin.pages).map(([k, p]): Line => ({ name: p.name, value: "", go: () => { page = `admin ${k}`; at = 0; } }))];
    if (page.startsWith("admin ") && o.admin.on && now) return [back("admin"), { name: "For", value: o.admin.to(), go: () => o.admin.next() }, ...o.admin.pages[page.slice(6)].list(now).map((b): Line => ({ name: b.label, value: "", go: () => o.admin.ask(b) }))];
    const mode = o.mode(), m = o.match(), p = o.me(), l: Line[] = [], gears = p?.gear && !p.monster, tag = (id: string) => document.getElementById(id) as HTMLButtonElement;
    if (mode === "none") l.push({ name: "Play alone", value: "", go: () => { open = false; o.solo(); } }, { name: "Host a private room", value: "", go: () => { open = false; tag("host").click(); } }, { name: "Join a friend's room", value: "", go: () => { page = "pad"; o.pad.clear(); setYaw = NaN; } }); else l.push({ name: "Back to the game", value: "", go: () => { open = false; if (o.menu()) o.resume(); } });
    if (mode !== "none" && o.admin.on) l.push({ name: "Admin", value: "", go: () => { page = "admin"; at = 0; } });
    if (mode === "play" && (m?.phase === "lobby" || !o.admin.on)) l.push({ name: m?.phase === "lobby" && o.code() ? "Join another room" : "Enter a code", value: "", go: () => { page = "pad"; o.pad.clear(); setYaw = NaN; } });
    if (m?.phase === "lobby" && o.host()) l.push({ name: m.countdown ? "Stop the countdown" : "Start the round", value: "", go: () => { open = false; o.start(); } });
    // The same tags as on the flat page, so what is picked here is picked there
    if (mode === "none" || (m?.phase === "lobby" && o.host())) {
      for (const id of ["modebtn", "levelbtn", "botsbtn", "mapbtn", "giantbtn"]) { const b = tag(id), [name, value = ""] = b.textContent!.split(": "); if (!b.hidden && !b.disabled && getComputedStyle(b).display !== "none") l.push({ name, value: value.replace(" (test)", ""), go: () => b.click() }); }
      l.push(...o.kit());
    } else if (m?.phase === "lobby") l.push(...o.kit());
    if (m?.phase === "lobby" && o.code()) l.push({ name: "Room code", value: o.code(), go: () => {} });
    l.push({ name: "Gunstock setup", value: "", go: () => { setup = true; open = false; at = 0; } });
    if (gears) l.push({ name: "Gear to throw", value: THINGS[p!.chosen]?.name ?? "First one", go: () => o.act("gear") });
    l.push({ name: "Sight", value: OPTIC_NAME[settings.vrSight] ?? "Red dot", go: () => change("vrSight", after(OPTICS, settings.vrSight as "dot")) });
    if (settings.vrSight !== "none") l.push({ name: "Sight mark", value: MARK_NAME[settings.vrMark] ?? "Dot", go: () => change("vrMark", after(MARKS, settings.vrMark as "dot")) }, { name: "Mark color", value: INK_NAME[settings.vrInk] ?? "Red", go: () => change("vrInk", after(Object.keys(INKS), settings.vrInk)) });
    l.push({ name: "Turning", value: settings.vrTurn === "snap" ? "Snap" : "Smooth", go: () => change("vrTurn", settings.vrTurn === "snap" ? "smooth" : "snap") },
      { name: "Gun hand", value: settings.vrHand === "right" ? "Right" : "Left", go: () => { change("vrHand", settings.vrHand === "right" ? "left" : "right"); hold.reset(); } },
      { name: "Reset my height", value: "", go: () => { fresh(); open = false; } });
    if (mode !== "none") l.push({ name: "Leave the round", value: "", go: () => { open = false; o.quit(); } });
    l.push({ name: "Leave VR", value: "", go: () => { void session.end(); } }); return l;
  }
  /** Under the menu: how the round went, or which perks you have. */
  const news = () => { const m = o.match(), said = (id: string) => { const e = document.getElementById(id); return e && !e.hidden ? e.textContent ?? "" : ""; }; if (m?.phase === "results") return [said("own"), said("fate"), said("when")].filter(Boolean).join(" "); const l = m?.mode === "zombies" && m.phase === "play" ? perksOf() : ""; return m?.mode === "zombies" && m.phase === "play" ? `${l ? `Your perks: ${l}. ` : ""}Map: press the stick on your gun hand. It opens over your other hand.` : ""; };
  const lines2 = () => [...STOCK.map(({ key, name }) => ({ name, value: stockWords(key, settings[key]) })), { name: "Reset all", value: "" }, { name: "Done", value: "" }];

  /** Is there a map to open? */
  const charts = () => { const p = o.me(), m = o.match(); return !!p && m?.mode === "zombies" && m.phase === "play" && p.status === "up" && !!o.map().def.horde; };
  /** Both sticks and all buttons, once a frame, before anything moves. */
  function input(dt: number) {
    const M = main(), O = off(), free = o.playing() && !open && !setup, dialog = o.dialog(), menu = open || (o.menu() && !setup); moveX = moveZ = 0;
    // Somebody else set the view: a round began, or he was put back at the start
    if (look.yaw !== wrote) { turn = look.yaw - facing; lean.set(0, 0, 0); }
    const [dx, dy] = Math.hypot(M.x, M.y) > Math.hypot(O.x, O.y) ? leaning(M.x, M.y) : leaning(O.x, O.y), ok = hit(M, LOW) || hit(O, LOW) || (!setup && hit(M, TRIGGER)), no = hit(M, HIGH) || hit(O, HIGH);
    if (setup) {
      const rows = STOCK.length + 2, step = rowsRepeat(dy, dt), by = tweak(dx, dt);
      if (step) { at = (at + Math.sign(step) + rows) % rows; buzz(M, 0.15, 12); }
      if (by && at < STOCK.length) { const { key } = STOCK[at], v = nudge(key, settings[key], by); if (v !== settings[key]) { change(key, v); buzz(M, 0.12, 8); } }
      if (ok && at === STOCK.length) { for (const { key } of STOCK) settings[key] = 0; change("stockUp", 0); buzz(M, 0.4, 40); }
      if (no || (ok && at === STOCK.length + 1)) { setup = false; buzz(M, 0.3, 30); }
    } else if (dialog) {
      if (dirs(dx + dy * 3, dt)) o.act(dx ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up"); if (ok) { o.act("accept"); buzz(M, 0.2, 15); } if (no) o.act("back");
    } else if (menu && page === "pad") { if (no) page = ""; }
    else if (menu) {
      const l = lines(), step = rowsRepeat(dy, dt); at = Math.min(at, l.length - 1); if (step) { at = (at + Math.sign(step) + l.length) % l.length; buzz(M, 0.15, 12); }
      if (ok) { stale[TRIGGER] = true; buzz(M, 0.3, 25); l[at].go(); } else if (no && page) { page = page.startsWith("admin ") ? "admin" : ""; at = 0; } else if (no) { open = false; if (o.mode() !== "none" && o.menu()) o.resume(); }
    } else if (free) {
      if (hit(O, HIGH)) { open = true; at = 0; page = ""; setYaw = NaN; if (o.match()?.phase === "lobby") o.tally(); }
      if (hit(M, HIGH)) { const t = performance.now(); if (o.admin.on && t - twiceAt < 400) { open = true; at = 0; page = "admin"; setYaw = NaN; } twiceAt = t; } // B twice, fast: the admin pages (Gus)
      if (hit(O, LOW)) toggles.light = !toggles.light;
      // In Zombies the gun hand's stick opens the map and shuts it (Gus). There he crouches by really crouching
      if (hit(M, STICK)) { if (charts()) { mapped = !mapped; buzz(O, 0.3, 25); } else { toggles.crouch = !toggles.crouch; sprint = false; } }
      if (hit(O, STICK)) { sprint = !sprint; if (sprint) toggles.crouch = false; }
      moveX = O.x; moveZ = -O.y; if (moveZ < 0.3) sprint = false;
      const t = Math.abs(M.y) > Math.abs(M.x) ? 0 : M.x; if (settings.vrTurn === "snap") turn -= (snap(t) * Math.PI) / 4; else turn -= Math.sign(t) * t * t * 2.4 * settings.sensitivity * dt;
      const n = nod(Math.abs(M.x) > 0.4 ? 0 : M.y); if (n < 0) pulse |= HEAL; else if (n > 0) pulse |= GEAR;
    }
    trying = open && /^(Sight|Mark)/.test(lines()[at]?.name ?? "");
    // A button pressed in a menu has to come up before it does anything in the game
    if (!free) sprint = false; for (const b of [TRIGGER, LOW, HIGH]) stale[b] = !!M.now[b] && (stale[b] || (!free && !(setup && b === TRIGGER)));
    fire = live(TRIGGER);
    look.yaw = wrote = turn + facing; look.pitch = pitchOf(F.set(0, 0, -1).applyQuaternion(headTurn));
  }

  /** The head and hands, as the headset has them this very frame. */
  function poses(dt: number) {
    const c = xr.getCamera().cameras; if (c.length) { headWas.copy(head); head.copy(c[0].position); if (c[1]) head.add(c[1].position).multiplyScalar(0.5); headTurn.copy(c[0].quaternion); }
    facing = facingOf(headTurn);
    if (first && c.length) { first = false; stand = head.y; headWas.copy(head); lean.set(0, 0, 0); wrote = NaN; }
    stand = Math.max(stand, Math.min(head.y, 2.1)); stoop = stooped(stoop, head.y, stand);
    read(hands.left, dt); read(hands.right, dt);
  }

  /** Puts the player's space where the rules say the body is, then everything he holds. */
  function place(p: { x: number; y: number; z: number }, h: Holding, dt: number) {
    const map = o.map(), m = o.match(), shut = m ? shutDoors(m) : undefined, { crouch } = h, M = main(), O = off(), k = (rate: number) => 1 - Math.exp(-dt * rate);
    const tall = h.hunter ? MONSTER.standEye : HUMAN.standEye;
    up += (lift(head.y, stand, tall, crouch && !h.hunter ? 0.92 : tall + 0.07) - up) * (up ? k(16) : 1);
    // Leaning moves the head a little way off the body. Further, or into a wall, and the room comes along instead
    lean.add(A.subVectors(head, headWas).setY(0).applyAxisAngle(UP, turn)); headWas.copy(head); if (moveX || moveZ) lean.multiplyScalar(1 - k(1.2)); if (lean.length() > 0.35) lean.setLength(0.35);
    const y = p.y + head.y + up, far = lean.length(); if (far > 0.01) { B.set(p.x + lean.x * (1 + 0.15 / far), y, p.z + lean.z * (1 + 0.15 / far)); const t = map.firstHit(A.set(p.x, y, p.z), B, shut); if (t < 1) lean.setLength(Math.max(0, t * (far + 0.15) - 0.15)); }
    rig.rotation.y = turn; rig.position.copy(head).setY(0).applyAxisAngle(UP, turn).negate(); rig.position.x += p.x + lean.x; rig.position.z += p.z + lean.z; rig.position.y = p.y + up; rig.updateMatrixWorld(true);
    // The rest of the game asks this camera where you are and where you look
    const cam = world.camera; cam.position.copy(head).applyMatrix4(rig.matrixWorld); cam.quaternion.copy(rig.quaternion).multiply(headTurn); cam.updateMatrixWorld(true); F.set(0, 0, -1).applyQuaternion(cam.quaternion);

    // The gun. With none in hand, the setup shows a battle rifle to adjust
    const kind = h.kind || (setup || trying ? "rifle" : ""), want = kind ? `${kind}|${h.parts}|${settings.vrSight}|${gunsIn}` : "";
    if (want !== key) { key = want; if (shown) body.remove(shown.root); shown = null; if (kind) { shown = guns.get(want) ?? null; if (!shown) { shown = show(kind, h.kind ? h.parts : "", settings.vrSight, scope.picture); guns.set(want, shown); } body.add(shown.root); } hold.reset(); joined = false; }
    held = !!shown && M.seen && !!M.now[SQUEEZE] && !o.dialog() && !h.hidden; if (!held) { hold.reset(); joined = steadyPistol = false; }
    const p0 = o.me(), g = shown?.gun, belt = head.y - O.at.y > 0.42 && head.y - O.at.y < 1.1 && Math.hypot(O.at.x - head.x, O.at.z - head.z) < 0.45;
    if (held && g && shown) {
      // The front hand joins anywhere in front of the gun: on a gunstock it is wherever the mount is
      const apart = O.at.distanceTo(M.at), line = A.subVectors(O.at, M.at).normalize().dot(B.set(0, 0, -1).applyQuaternion(hold.both ? hold.turn : M.turn)), can = O.seen && !!O.now[SQUEEZE] && !reload.magInHand;
      joined = g.long && can && (joined ? apart > 0.1 && line > 0.2 : apart > 0.12 && apart < 1 && line > 0.6); steadyPistol = !g.long && can && apart < 0.2;
      hold.update(M.at, M.turn, joined || steadyPistol ? O.at : null, g.long, g.sight, settings, dt);
      kick *= 1 - k(9); side *= 1 - k(9); back *= 1 - k(16);
      body.quaternion.copy(hold.turn).multiply(Q.setFromEuler(E.set(kick, side, 0))); body.position.copy(hold.at).add(A.set(0, 0, back).applyQuaternion(hold.turn)); body.updateMatrixWorld(true);
      const rise = g.muzzle[1] / 100; muzzle.set(0, rise, -g.muzzle[0] / 100).applyMatrix4(body.matrixWorld); bore.set(0, rise, 0).applyMatrix4(body.matrixWorld); barrel.subVectors(muzzle, bore).normalize();
      // The rules know the body's eye, not the real head, so the gun is told from there
      C.set(p.x, p.y + (crouch ? HUMAN.crouchEye : HUMAN.standEye), p.z); boreFrom(C, bore, barrel, GUN.reach - 0.01, A); const r = (n: number) => Math.round(n * 1e5) / 1e5; aim[0] = r(yawOf(barrel)); aim[1] = r(pitchOf(barrel)); aim[2] = r(A.x); aim[3] = r(A.y); aim[4] = r(A.z);
      B.set(0, g.sight / 100, 0).applyMatrix4(body.matrixWorld); const still = !moveX && !moveZ && h.speed < 0.5; aiming = raised(cam.position, F, B, barrel, aiming ? 0.17 : 0.12) || (still && (joined || steadyPistol));
      // His hands on the gun
      M.fist.position.copy(body.position); M.fist.quaternion.copy(body.quaternion); if (joined) { O.fist.position.set(0, (g.front?.[1] ?? 0) / 100 - 0.012, -(g.front?.[0] ?? 20) / 100).applyQuaternion(body.quaternion).add(body.position); O.fist.quaternion.copy(body.quaternion); }
      // Reloading by hand
      const mg = MAG[h.kind || "rifle"]; magAt.set(0, mg.at[1] / 100, -mg.at[0] / 100).applyMatrix4(body.matrixWorld); magOut.set(0, mg.out[1], -mg.out[0]).normalize().transformDirection(body.matrixWorld);
    } else aiming = false;
    if (!p0 || h.out || o.match()?.phase !== phase) { phase = o.match()?.phase ?? ""; reloading.reset(); }
    // With the gun out of the hand this is a pause. Two hands on the gun, or the setup, and the front trigger does nothing
    const s = (reload = reloading.step({ gun: held ? h.kind : "", magWorld: magAt, magDir: magOut, offHand: offAt.copy(O.at).applyMatrix4(rig.matrixWorld), offTrigger: O.seen && O.now[TRIGGER] && !joined && !setup && !open ? 1 : 0, belt, serverReloading: p0?.reloading ?? 0, mag: h.kind && p0 ? p0.mags[p0.hands === "primary" ? 0 : 1] ?? 0 : 0, spare: h.kind && p0 ? p0.ammo[AMMO_KINDS.indexOf(WEAPONS[h.kind].ammo)] ?? 0 : 0 }, dt));
    if (s.send) pulse |= RELOAD; if (s.haptic) { buzz(O, s.haptic, 45); if (s.sound) buzz(M, s.haptic * 0.6, 40); } if (s.sound) o.own(s.sound, 0.6);
    if (shown) for (const x of shown.mag) x.visible = !h.kind || s.magInGun;
    body.visible = held; blast.visible = held && (lit -= dt) > 0; if (g) blast.position.set(0, g.muzzle[1] / 100, -g.muzzle[0] / 100 - 0.01);
    { const magKind = reload.magInHand && held ? h.kind : ""; if (magKind !== looseKind) { if (loose) rig.remove(loose); loose = null; looseKind = magKind; if (magKind) { loose = mags.get(magKind) ?? null; if (!loose) mags.set(magKind, (loose = glowing(looseMag(magKind), glow))); rig.add(loose); } } if (loose) { loose.position.copy(O.at); loose.quaternion.copy(O.turn); loose.translateY(0.03); } }
    for (const q of [M, O]) { const on = held && (q === M || joined); if (!on) { q.fist.position.copy(q.at); q.fist.quaternion.copy(q.turn); } q.fist.visible = q.seen && !h.hidden; }

    // Out of rounds, or the gun open: a light where the free hand has to go. The belt is anywhere round the waist, and the light hangs at the hip on that hand's side
    { const to = held && !setup && !open && p0?.status === "up" ? s.light : ""; hip.set((O.side === "left" ? -1 : 1) * 0.17, -0.66, -0.13).applyAxisAngle(UP, viewYaw).add(head); guide.show(to === "belt" ? hip : to ? rig.worldToLocal(A.copy(magAt)) : null, to === "belt" ? h.kind : "", O.seen ? O.at : null, performance.now() / 1000); }

    // The flashlight: under the barrel, or in the gun hand
    if (held && g) { ahead.copy(barrel); lamp.copy(muzzle).addScaledVector(barrel, 0.02).addScaledVector(A.set(0, 1, 0).transformDirection(body.matrixWorld), -0.03); const t = map.firstHit(bore, lamp, shut); if (t < 1) lamp.copy(bore); }
    else { ahead.set(0, 0, -1).applyQuaternion(M.turn).transformDirection(rig.matrixWorld); lamp.copy(M.seen ? M.at : head).applyMatrix4(rig.matrixWorld).addScaledVector(ahead, 0.12); }
    beam.position.copy(lamp); beam.target.position.copy(lamp).addScaledVector(ahead, 10);
    torch.visible = !held && M.seen && toggles.light && !h.hunter; torch.position.copy(M.at); torch.quaternion.copy(M.turn);
    const level = 0.05 + world.shine * 0.45 + (beam.intensity ? 0.13 : 0) + Math.min(0.5, world.flash.intensity * 0.01); for (const s of glow) s.emissiveIntensity = level; if (shown) for (const s of shown.glow) s.emissiveIntensity = level;

    // Setup: the bullet's own line, and where it lands
    ray.visible = spot.visible = setup && held; if (setup && held) { const t = map.firstHit(bore, A.copy(bore).addScaledVector(barrel, 40), shut) * 40, d = Math.max(0.05, t - bore.distanceTo(muzzle)); ray.position.copy(muzzle); ray.quaternion.copy(rig.quaternion).multiply(body.quaternion); ray.scale.z = d; spot.position.copy(bore).addScaledVector(barrel, t); spot.scale.setScalar(0.004 + spot.position.distanceTo(cam.position) * 0.004); }
    const goal = !open && !setup ? o.goal() : null; way.visible = !!goal; if (goal) { way.position.set(goal.at.x, goal.at.y + 1.6, goal.at.z); way.scale.setScalar(0.03 + way.position.distanceTo(cam.position) * 0.012); }

    // Blinded, badly hurt, peering out of a locker, or gone
    const t = world.tape, white = Math.min(0.95, t.white.value), slats = Math.max(t.slats.value * 0.55, h.out ? 0.35 : 0), red = t.low.value * 0.25;
    veil.visible = Math.max(white, slats, red) > 0.01; veilMat.color.set(white > 0.05 ? 0xe6edf2 : red > slats ? 0x5a0a06 : 0); veilMat.opacity = white > 0.05 ? white : Math.max(slats, red);
    display(h, dt);
    const q = shown?.sight; if (q?.lens && q.on) { const near = held && raised(cam.position, F, B.copy(q.lens.position).applyMatrix4(shown!.root.matrixWorld), barrel, 0.07) && cam.position.distanceTo(B) < 0.5; q.on.value = near ? 1 : 0; if (near) scope.shoot(q.lens); }
  }

  /** The small panels. The words are the flat game's own, read off the page it still keeps up to date. */
  function display(h: Holding, dt: number) {
    const p = o.me(), menu = open || (o.menu() && !setup), dialog = o.dialog(), M = main(), O = off(), k = (rate: number) => 1 - Math.exp(-dt * rate);
    readHud(hud, p, o.mode() === "play" && !h.out && !dialog && !menu, o.threat(), h.kind ? reload : undefined);
    const ask = document.querySelector("#prompt span")?.textContent; if (ask && hud.prompt === ask && hud.progress < 0) hud.prompt = `${M.side === "right" ? "A" : "X"}: ${ask}`;
    taker(p, h, menu || setup || !!dialog || !!h.hidden); if (taking) { hud.prompt = `Grip: take the ${taking.toLowerCase()}`; hud.progress = -1; }
    const list = menu && page !== "pad" ? lines() : null;
    hud.setup = setup ? { title: "Gunstock setup", rows: lines2(), at, gunName: h.kind ? WEAPONS[h.kind].name : "Battle rifle, to practise with", hint: held && joined ? "Left and right on a stick changes it. Up and down picks a line. Match the sights to the red dot." : "Hold the gun with both grips to see it move." }
      : list ? { title: page ? "Admin" : o.mode() === "none" ? "Below" : o.match()?.phase === "results" ? "Round over" : "Menu", rows: list.map(({ name, value }) => ({ name, value })), at, gunName: "", hint: (page ? o.admin.said() : o.mode() === "none" ? o.why() : news()) || "Stick to choose, trigger to press." } : null;
    panels.update(hud, dt);
    // On the gun's left side, or over the back of the other hand
    const W = panels.wrist, left = M.side === "right" ? -1 : 1; if (held && shown) { W.position.set(left * 0.085, shown.gun.long ? 0.03 : 0.045, shown.gun.long ? -0.06 : 0.02).applyQuaternion(body.quaternion).add(body.position); W.quaternion.copy(body.quaternion).multiply(Q.setFromEuler(E.set(-0.35, -left * 0.25, 0))); } else { W.visible &&= O.seen && !h.hidden; W.position.set(0, 0.07, 0.05).applyQuaternion(O.turn).add(O.at); W.quaternion.copy(O.turn).multiply(Q.setFromEuler(E.set(-0.7, 0, 0))); }
    // The map: over the free hand, and beside the gun while that hand is on it. In front of him only if the hand can't be seen
    if (!charts()) mapped = false; chart.mesh.visible = mapped && !menu && !setup && !dialog && !h.hidden;
    const near = (from: number, to: number, rate: number) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return Math.abs(d) > 1.6 ? to : from + d * k(rate); }, put = (g: THREE.Object3D, yaw: number, right: number, down: number, out: number) => { g.position.set(right, down, -out).applyAxisAngle(UP, yaw).add(head); g.lookAt(A.copy(head).applyMatrix4(rig.matrixWorld)); };
    if (chart.mesh.visible) { if (O.seen) { chart.mesh.position.copy(O.at).y += 0.15; if (held && joined) chart.mesh.position.add(A.set(left * 0.2, 0, 0).applyAxisAngle(UP, facing)); chart.mesh.lookAt(C.copy(head).applyMatrix4(rig.matrixWorld)); } else put(chart.mesh, viewYaw, left * 0.08, -0.17, 0.6); if ((charted -= dt) <= 0) { charted = 0.1; drawBig(chart.g, chart.w, chart.h, o.map(), o.match()!, p!); chart.send(); } } else charted = 0;
    if (dialog && !asked) { viewYaw = facing; put(puzzle.root, viewYaw, 0, -0.12, 1); } asked = dialog; puzzle.update(dt); // it stays where it opened, so he can look around it
    viewYaw = near(viewYaw, facing, 3); panels.view.visible = !menu && !setup && !dialog && !h.hidden; low += ((aiming && held ? -0.78 : -0.55) - low) * k(6); put(panels.view, viewYaw, 0, low, 1.15); // out of the way of the sights
    setYaw = Number.isNaN(setYaw) ? facing : near(setYaw, facing, setup ? 2 : 1.2); panels.setup.visible = setup || (menu && page !== "pad"); typing(menu && page === "pad", put); put(panels.setup, setYaw, setup ? left * 0.48 : 0, setup ? 0.05 : -0.08, 1);
  }

  /** The keypad: push its keys with a finger, or point at one and pull the trigger. Floating in front of him from the menu, or on the wall of the hall. */
  function typing(float: boolean, put: (g: THREE.Object3D, yaw: number, right: number, down: number, out: number) => void) {
    const { root } = o.pad; if (float) { if (root.parent !== rig) { root.removeFromParent(); rig.add(root); } root.scale.setScalar(0.78); put(root, setYaw, 0, -0.24, 0.56); } else if (root.parent === rig) { root.removeFromParent(); o.pad.point(""); }
    dot.visible = false; if (!root.parent) return; root.updateWorldMatrix(true, false); const inv = Q.setFromRotationMatrix(root.matrixWorld).invert(); let over = "";
    for (const h of [main(), off()]) {
      if (!h.seen || (held && h === main() && !float)) { wasZ[h.side] = 9; continue; } A.set(0, 0, -1).applyQuaternion(h.turn).transformDirection(rig.matrixWorld); const tip = root.worldToLocal(B.copy(h.at).applyMatrix4(rig.matrixWorld).addScaledVector(A, 0.09)), dir = A.applyQuaternion(inv), last = wasZ[h.side]; wasZ[h.side] = tip.z;
      const touch = tip.z < 0.14 && tip.z > -0.12 ? keyAt(tip.x, tip.y) : ""; if (touch) { over ||= touch; if (last > 0.012 && tip.z <= 0.012) { o.pad.press(touch); buzz(h, 0.6, 30); } continue; }
      const t = dir.z < -0.05 && tip.z > 0 ? -tip.z / dir.z : 99; if (t > (float ? 1.5 : 2.5)) continue; const k = keyAt(tip.x + dir.x * t, tip.y + dir.y * t); if (!k) continue; over ||= k; dot.visible = true; dot.position.set(tip.x + dir.x * t, tip.y + dir.y * t, 0.006).applyMatrix4(root.matrixWorld);
      if (hit(h, TRIGGER)) { stale[TRIGGER] = true; o.pad.press(k); buzz(h, 0.5, 25); }
    }
    o.pad.point(over);
  }

  /** Taking things: close a hand on one, or point at it from a step away and close the hand. The gun hand only when it has no gun to hold. */
  function taker(p: Player | null, h: Holding, busy: boolean) {
    const m = o.match(), map = o.map(); ring.visible = false; taking = ""; if (!p || !m || busy || p.monster || p.status !== "up" || p.hidden >= 0 || !m.items.size) return; const shut = shutDoors(m), eye = world.camera.position; let who: Hand | null = null, best = "", score = Infinity;
    for (const q of [off(), main()]) {
      if (!q.seen || (q === main() && h.kind) || (q === off() && (joined || steadyPistol || reload.magInHand))) continue; A.set(0, 0, -1).applyQuaternion(q.turn).transformDirection(rig.matrixWorld); B.copy(q.at).applyMatrix4(rig.matrixWorld);
      m.items.forEach((i, id) => { if (i.kind.startsWith("boost:") || Math.hypot(i.x - p.x, i.z - p.z) > ROUND.grab - 0.15 || Math.abs(i.y - p.y) > 2.1) return; C.set(i.x, i.y + 0.06, i.z).sub(B); const d = C.length(), near = d < 0.32, aimed = C.dot(A) / (d || 1); if (!near && (aimed < 0.95 || d > 2.6)) return; const s = near ? d - 1 : (1 - aimed) * 20 + d * 0.3; if (s < score && map.firstHit(eye, { x: i.x, y: i.y + 0.12, z: i.z }, shut) >= 0.97) { score = s; best = id; who = q; } });
    }
    const i = best && m.items.get(best), q = who as Hand | null; if (!i || !q) return; taking = o.named(i.kind); ring.visible = true; ring.position.set(i.x, i.y + 0.07, i.z); ring.lookAt(eye); if (hit(q, SQUEEZE)) { o.grab(best); buzz(q, 0.6, 50); }
  }

  cleanUp.push(() => { o.pad.root.removeFromParent();
    scene.remove(rig, ray, spot, way, dot, ring, beam, beam.target); beam.position.set(0.22, -0.2, 0); beam.target.position.set(0, -0.03, -10); world.camera.add(beam, beam.target); beam.castShadow = wasShadow; world.beams.forEach((b) => { b.visible = true; });
    panels.dispose(); puzzle.dispose(); scope.dispose(); guide.dispose(); look.pitch = Math.max(-1.5, Math.min(1.5, look.pitch)); toggles.crouch = false; world.tape.white.value = 0;
  });

  renderer.setAnimationLoop(() => { if (ready && !done && xr.isPresenting) { const now = performance.now(); flush(now); o.frame(); } });
  try { await xr.setSession(session); } catch (e) { await session.end().catch(() => {}); throw e; }
  xr.setFoveation(1); try { await session.updateTargetFrameRate?.(72); } catch {}
  if (done) throw new Error("The headset closed again");
  return {
    eye, rig, session, muzzle, barrel, lamp, ahead,
    go() { ready = true; ride(true); }, end: () => session.end(),
    /** Start of the frame: where the head and hands are and what is pressed. Sets the view. */
    read(dt: number) { poses(dt); input(dt); },
    place,
    /** This tick's input, the same as everyone's, with the barrel added while a gun is held. */
    sample(seq: number): Input {
      const p = o.me(), free = o.playing() && !open && !setup && !o.dialog(), hunter = !!p?.monster && o.match()?.phase === "play"; let b = (toggles.fly ? FLY | (sprint ? SPRINT : 0) : 0) | (toggles.light ? LIGHT : 0) | (toggles.crouch || stoop ? CROUCH : 0), M = main(), O = off();
      if (free) { b |= (live(LOW) ? USE : 0) | (sprint ? SPRINT : 0) | pulse | (hunter ? (O.now[TRIGGER] ? LUNGE : 0) | (live(HIGH) ? SNEAK : 0) | (fire ? FIRE : 0) : live(HIGH) ? SWAP : 0); }
      if ((free || (setup && p)) && held && !hunter) { if (fire && reload.fire) b |= FIRE; else if (hit(M, TRIGGER) && fire) dry(); if (aiming && !setup) b |= AIM; }
      pulse = 0; const d = Math.hypot(moveX, moveZ), k = d > 1 ? 1 / d : 1, i: Input = { seq, mx: free ? moveX * k : 0, mz: free ? moveZ * k : 0, yaw: look.yaw, pitch: Math.max(-1.5, Math.min(1.5, look.pitch)), buttons: b };
      if (held && p && !hunter) i.aim = [...aim]; return i;
    },
    /** Your own shot: the gun jumps and the hands feel it. It really climbs, so a long burst has to be held down. */
    shoot(k: number, sideways: number) { const soft = joined || steadyPistol ? 0.55 : 1; kick += k * 0.9 * soft; side += sideways * soft; back = Math.min(0.05, back + 0.008 + k * 0.35); lit = 0.05; blast.rotation.z = Math.random() * 3; blast.scale.setScalar(0.8 + k * 8); buzz(main(), Math.min(1, 0.45 + k * 6), 35 + k * 500); if (joined) buzz(off(), Math.min(1, 0.3 + k * 5), 30 + k * 400); },
    /** Something hit you. angle: clockwise from where you look, if known. */
    hurt(angle?: number) { panels.hurt(angle); buzz(hands.left, 0.9, 160); buzz(hands.right, 0.9, 160); },
    startle() { buzz(hands.left, 1, 300); buzz(hands.right, 1, 300); },
    /** The menu is open on the keypad, so that is where it has to be. */ get padding() { return (open || o.menu()) && page === "pad"; },
    /** Into a room: the menu goes away. */ shut() { open = false; page = ""; },
    /** For the tests. */
    get peek() { return { held, joined, steadyPistol, aiming, setup, open, at, stand, up, stoop, turn, aim: [...aim], hold, reload: { ...reload }, magAt: rig.worldToLocal(magAt.clone()).toArray(), lean: lean.toArray(), hud, hands, body, shown, panels, guide, scope, map: chart.mesh.visible, sprint }; },
  };
  function dry() { if (dryAt > performance.now()) return; dryAt = performance.now() + 250; o.own("dry", 0.7); buzz(main(), 0.35, 20); }
}
let dryAt = 0;
