import * as THREE from "three";
import { drift, MIST } from "./mist.ts"; // first, it changes how every material is built
import type { Solid, World } from "../../shared/world.ts";
import type { Match } from "../../shared/state.ts";
import { lampAt, raise, type Building } from "./building.ts";
import { camcorder } from "./camcorder.ts";
import { arms, gun as gunModel, gunCopy, gunsIn, loadGuns } from "./guns.ts";
import { props } from "./props.ts";
import { clawMesh, creature, haveBody, loadBodies, person, type Moving, type Stance } from "./bodies.ts";
import { alphaBody, haveAlpha, loadAlpha } from "./alphabody.ts";
import { headroom } from "../../shared/hunted.ts";
import { PAWN, PAWNS, type PawnKind } from "../../shared/tuning.ts";
import { havePawn, loadPawn, pawnBody } from "./pawnbody.ts";
import { dying, oddOne, rising, type Fallen } from "./jolt.ts";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function build(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: /OculusBrowser|Quest/.test(navigator.userAgent), /* only a headset draws straight to its screens, and thin sights shimmer there without it */ powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030303);
  scene.fog = new THREE.FogExp2(0x030303, MIST.thick);
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 80);
  camera.rotation.order = "YXZ";
  const ambient = new THREE.HemisphereLight(0x6a6f76, 0x3a342e, 0.25);
  scene.add(camera, ambient);

  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), metal = new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.6 });
  let place: World | null = null, building: Building | null = null;

  // Shows where the sound test is, only while flying
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff4a2e, depthTest: false, transparent: true })); marker.visible = false; scene.add(marker);

  const torch = (shadow: boolean) => {
    const s = new THREE.SpotLight(0xfff3dc, 60, 26, 0.46, 0.65, 1.7);
    if (shadow) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.002; s.shadow.camera.near = 0.15; }
    return s;
  };

  // Your own flashlight, held low on the right
  // A real torch throws a hot middle, a ring and a soft spill, never an even disc
  const glass = document.createElement("canvas"); glass.width = glass.height = 256; { const g = glass.getContext("2d")!, r = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [a, v] of [[0, 235], [0.14, 214], [0.3, 158], [0.44, 122], [0.52, 118], [0.62, 86], [0.82, 40], [1, 0]]) r.addColorStop(a, `rgb(${v},${v},${v})`); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }
  const cookie = new THREE.CanvasTexture(glass);
  const beam = torch(true); beam.map = cookie; beam.angle = 0.6; beam.penumbra = 0.5; beam.position.set(0.22, -0.2, 0); beam.target.position.set(0, -0.03, -10);
  const hand = new THREE.Group();
  const grip = new THREE.MeshStandardMaterial({ color: 0x3a3b3a, roughness: 0.45, metalness: 0.6 }), skin = new THREE.MeshStandardMaterial({ color: 0x9b7259, roughness: 0.8 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 14), grip); barrel.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.07, 14), grip); head.rotation.x = -Math.PI / 2; head.position.z = -0.13;
  const glove = new THREE.MeshStandardMaterial({ color: 0x4a443b, roughness: 0.95 }), fist = new THREE.Group();
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.052, 3, 8), glove); f.rotation.z = Math.PI / 2 - 0.25; f.position.set(-0.004, 0.022, -0.036 + i * 0.026); fist.add(f); }
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.055, 4, 10), glove); palm.rotation.x = Math.PI / 2; palm.position.set(0.026, -0.012, 0.012);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.05, 3, 8), glove); thumb.rotation.x = Math.PI / 2 + 0.2; thumb.position.set(-0.026, 0.006, -0.012); fist.add(palm, thumb);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0x2f3a38, roughness: 1 })); sleeve.rotation.x = 1.25; sleeve.position.set(0.04, -0.075, 0.23);
  hand.add(barrel, head, fist, sleeve); hand.position.set(0.27, -0.25, -0.55); hand.rotation.set(0.05, 0.1, 0);
  camera.add(beam, beam.target);
  // Drawn on top in its own little scene: your own beam can't bleach it and it never pokes into a wall
  const front = new THREE.Scene(), key = new THREE.DirectionalLight(0xffdcb0, 0.75); key.position.set(-0.6, 1, 0.3);
  const fill = new THREE.HemisphereLight(0x8a8f96, 0x2a2420, 0.35), blink = new THREE.PointLight(0xffc27a, 0, 3, 1); blink.position.set(0, 0.05, -0.7); front.add(hand, key, fill, blink);
  // Something for metal to reflect, dimmed to match the room you stand in
  { const pm = new THREE.PMREMGenerator(renderer); front.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose(); }
  const eye = new THREE.PerspectiveCamera(60, 1, 0.02, 5);
  const mine = arms(front);
  const flesh = new THREE.MeshStandardMaterial({ color: 0x8c8272, roughness: 1 });
  const claws = [-1, 1].map((s) => { const a = new THREE.Group(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.5, 4, 10), flesh); m.rotation.x = 1.35; a.add(m); a.visible = false; a.position.set(s * 0.3, -0.34, -0.5); front.add(a); return a; });

  let asked = false, askedAlpha = false;
  loadGuns().catch((e) => console.warn("Guns stay plain:", e));
  loadBodies().then(() => claws.forEach((c, i) => { const m = clawMesh(i ? 1 : -1); if (m) { c.clear(); m.position.set(0, 0.09, -0.2); c.add(m); } }));

  // The three nearest lit players throw real light. Making the lights once avoids a stutter when someone joins
  const beams = [0, 1, 2].map(() => { const l = torch(false); l.intensity = 0; scene.add(l, l.target); return l; });
  const lit: { d: number; x: number; y: number; z: number; yaw: number; pitch: number }[] = [];

  // A soft dark patch under everybody, so they stand on the floor instead of over it
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, alphaMap: cookie });

  // The monsters' bodies are kept and used again. A new one per spawn leaked its bone texture, and freeing the last of a kind threw away its
  // shader, to be compiled again in the middle of the next wave
  type Beast = ReturnType<typeof pawnBody> | ReturnType<typeof alphaBody>;
  const spare: Record<string, Beast[]> = {}, fresh: THREE.Object3D[] = [], pit = new THREE.Group(); pit.position.y = -300;
  const make = (key: string): Beast => (key === "alpha" ? alphaBody() : pawnBody(key as PawnKind));
  const stock = (key: string) => { const b = make(key); (spare[key] ??= []).push(b); fresh.push(b.inner); };
  /** Draws new bodies once far under the floor, so shaders and textures are ready before the first one is met. */
  const warm = () => { for (const o of fresh) if (!o.parent) pit.add(o); fresh.length = 0; const all = (on: boolean) => pit.traverse((o) => { o.frustumCulled = on; }); all(false); scene.add(pit); return () => { all(true); pit.clear(); scene.remove(pit); }; };
  const sight = new THREE.Frustum(), lensed = new THREE.Matrix4(), around = new THREE.Sphere();

  /** How high a dead one's middle lies off the floor, by how thick it is. */
  const LIE: Record<PawnKind, number> = { runner: 0.24, crawler: 0.2, stalker: 0.17, screamer: 0.22, brute: 0.42, giant: 0.52 };
  /** Someone else, by who they are. Plain figures stand in until the models have arrived. */
  function avatar(id: string, name: string, monster: boolean, look = "", self = false, kind: "" | "pawn" | "alpha" = "", breed: PawnKind = "runner") {
    const own = (kind === "pawn" && havePawn()) || (kind === "alpha" && haveAlpha()), key = own ? (kind === "alpha" ? "alpha" : breed) : ""; let room = 3.2, howl = 0; const slam = kind === "pawn" ? 0.6 / PAWNS[breed].windup : 2.6; // the blow lands six tenths of the way through, just when the bite does
    const down: Fallen = { tip: 0, limp: 0, crumple: 0, spasm: 0 }, heavy = kind === "alpha" ? 0.5 : breed === "giant" ? 0.45 : breed === "brute" ? 0.65 : 1; let deadFor = -1, upFor = -1;
    const real = own ? spare[key]?.pop() ?? make(key) : haveBody(monster) ? (monster ? creature() : person(id, look)) : null, giant = key === "alpha" ? (real as ReturnType<typeof alphaBody>) : null;
    if (own) real!.material.emissiveIntensity = 0;
    const root = new THREE.Group(), body = new THREE.Group(), top = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: monster ? 0x8c8272 : 0x5d6f6b, roughness: 1 }), dark = monster ? cloth : new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 1 }), face = monster ? cloth : skin.clone();
    const spent: { dispose(): void }[] = [cloth, dark, face]; // what is made here for this one body, and has to go with it
    const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = body) => { spent.push(g); if (m !== grip && m !== bulb) spent.push(m); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const limb = (r: number, l: number, m: THREE.Material, x: number, y: number, to: THREE.Object3D) => { const j = new THREE.Group(); j.position.set(x, y, 0); part(new THREE.CapsuleGeometry(r, l, 4, 10), m, 0, -l / 2, 0, j); to.add(j); return j; };
    let legs: THREE.Object3D[] = [], arms: THREE.Object3D[] = [], lens: THREE.Object3D | null = null; const holds = new THREE.Group(), grips = new THREE.Group();
    const lamp = new THREE.Group();
    if (real) {
      body.add(real.inner, holds); if (!monster) { const tube = part(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 10), grip, 0, 0, 0, lamp); tube.rotation.x = Math.PI / 2; part(new THREE.CylinderGeometry(0.024, 0.034, 0.06, 12), grip, 0, 0, -0.11, lamp).rotation.x = Math.PI / 2; lens = part(new THREE.CircleGeometry(0.03, 14), bulb, 0, 0, -0.142, lamp); lens.rotation.y = Math.PI; lens.castShadow = false; body.add(lamp); }
    } else if (monster) {
      part(new THREE.CapsuleGeometry(0.24, 0.62, 4, 10), cloth, 0, 1.4, 0);
      legs = [-0.14, 0.14].map((x) => limb(0.08, 0.95, cloth, x, 1.05, body));
      top.position.y = 1.86; part(new THREE.SphereGeometry(0.19, 14, 10), cloth, 0, 0.24, -0.1, top);
      arms = [-0.34, 0.34].map((x) => { const a = limb(0.065, 1.2, cloth, x, 0, top); a.rotation.x = 0.35; return a; });
      for (const x of [-0.07, 0.07]) part(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf4efe2 }), x, 0.27, -0.27, top);
    } else {
      part(new THREE.CapsuleGeometry(0.2, 0.36, 4, 12), cloth, 0, 1.16, 0);
      legs = [-0.11, 0.11].map((x) => limb(0.085, 0.72, dark, x, 0.88, body));
      top.position.y = 1.5; part(new THREE.SphereGeometry(0.135, 16, 12), face, 0, 0.13, 0, top); part(new THREE.SphereGeometry(0.145, 16, 8, 0, 7, 0, 1.5), dark, 0, 0.15, 0.015, top);
      part(new THREE.CapsuleGeometry(0.06, 0.4, 4, 10), cloth, 0.24, -0.16, -0.2, top).rotation.x = 1.2;
      part(new THREE.CylinderGeometry(0.035, 0.025, 0.16, 12), grip, 0.24, -0.08, -0.46, top).rotation.x = -Math.PI / 2;
      lens = part(new THREE.CircleGeometry(0.032, 14), bulb, 0.24, -0.08, -0.545, top); lens.rotation.y = Math.PI; lens.castShadow = false;
      part(new THREE.CapsuleGeometry(0.06, 0.4, 4, 10), cloth, -0.2, -0.16, -0.2, grips).rotation.set(1.2, 0, 0.25); holds.position.set(-0.08, -0.12, -0.36); grips.add(holds); top.add(grips);
    }
    let tag: THREE.Sprite | null = null;
    if (!monster && !self) {
      const c = document.createElement("canvas"); c.width = 256; c.height = 48; const g = c.getContext("2d")!; g.font = "600 30px sans-serif"; g.textAlign = "center"; g.fillStyle = "#e9e4d8"; g.fillText(name, 128, 34);
      const map = new THREE.CanvasTexture(c); tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0.8 })); tag.scale.set(0.9, 0.17, 1); spent.push(map, tag.material); root.add(tag);
    }
    body.rotation.order = "YXZ"; body.add(top); root.add(body); const under = new THREE.Mesh(blobGeo, blobMat); under.position.y = 0.012; under.scale.setScalar(kind === "alpha" ? 2.4 : breed === "giant" ? 2.7 : breed === "brute" ? 2 : breed === "crawler" ? 1.7 : 1.15); under.renderOrder = 2; root.add(under);  if (kind === "pawn" && !own) root.scale.setScalar(0.87); // until its own model is in, a smaller copy of the monster
    scene.add(root); const mirrored = () => { if (self) root.traverse((o) => o.layers.set(1)); }; mirrored(); // your own body: only the mirror sees it
    const v: Moving = { fwd: 0, side: 0, speed: 0, pitch: 0, swing: 0, flinch: 0, fall: 0, look: 0, near: 0, crumple: 0, spasm: 0, odd: oddOne() }; let first = true, isNew = true;
    let phase = 0, swing = 0, fall = 0, low = 1, glow = 0, wait = 0, flinch = 0, held = "", build = "|";
    // Bodies are only posed when they can be seen, and less often far off
    const st: Stance = { crouch: false, light: false, gun: "", long: false, front: null, dead: false, down: false, leap: false, stunned: false, busy: false };
    let owed = 0, beat = 0, away = true, shade = true, gone = false;
    const casters: THREE.Object3D[] = []; const cast = () => root.traverse((o) => { if (o.castShadow && !casters.includes(o)) casters.push(o); }); cast();
    const pose = () => { real!.pose(body, holds, lamp, st, v, Math.min(owed, 1.5), giant || breed === "giant" ? room : howl > 0 ? Math.min(1, (1 - howl) * 6, howl * 4) : 0); owed = 0; };
    return {
      root, monster, look, plain: !real || (!!kind && !own),
      swing() { swing = 1; },
      scream() { howl = 1; },
      /** A hit has to look like a hit: the body jerks back and lights up for an instant. */
      hurt() { flinch = 1; },
      /** Where a shot from this person seems to come from. */
      muzzle() { if (away && real) pose(); const g = gunModel(held || "pistol"); return holds.localToWorld(new THREE.Vector3(0, g.muzzle[1] * 0.01, -g.muzzle[0] * 0.01)); },
      set(p: { x: number; y: number; z: number; yaw: number; pitch: number }, o: { crouch: boolean; light: boolean; gun: string; parts: string; dead: boolean; down: boolean; leap: boolean; stunned: boolean; busy: boolean }, dt: number) {
        if (Math.hypot(p.x - root.position.x, p.z - root.position.z) > 1.5) { first = true; v.speed = 0; } // put somewhere else, not walked there
        const dx = first ? 0 : p.x - root.position.x, dz = first ? 0 : p.z - root.position.z; first = false;
        const raw = Math.min(11, Math.hypot(dx, dz) / Math.max(dt, 0.001)); v.speed += (raw - v.speed) * Math.min(1, dt * 12);
        if (raw > 0.3) { const f = (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / Math.hypot(dx, dz), r = (Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz) / Math.hypot(dx, dz); v.fwd += (f - v.fwd) * Math.min(1, dt * 10); v.side += (r - v.side) * Math.min(1, dt * 10); }
        phase += v.speed * dt * (monster ? 1.5 : 2); const stride = o.dead || o.down ? 0 : Math.min(1, v.speed / 4.5) * 0.6;
        if (!real) { legs[0].rotation.x = Math.sin(phase) * stride; legs[1].rotation.x = -Math.sin(phase) * stride; }
        swing = Math.max(0, swing - dt * slam); howl = Math.max(0, howl - dt * 0.75); flinch = Math.max(0, flinch - dt * 4); const reach = o.stunned ? 2.7 + Math.sin(phase * 3 + performance.now() / 60) * 0.12 : o.leap ? 2.4 : swing > 0 ? 0.35 + Math.sin(swing * Math.PI) * 2.3 : 0.35;
        arms.forEach((a, i) => { a.rotation.x = reach + (i ? 1 : -1) * Math.sin(phase) * stride * 0.5; });
        root.position.set(p.x, p.y, p.z); body.rotation.y = p.yaw;
        if (own) {
          if (o.dead) { if (deadFor < 0) deadFor = isNew ? 9 : 0; else deadFor += dt; upFor = -1; dying(down, deadFor, heavy, v.odd.seed); }
          else { if (deadFor >= 0) { deadFor = -1; upFor = 0; } if (upFor >= 0) { upFor += dt; rising(down, Math.min(1, upFor / PAWN.stand)); if (upFor > PAWN.stand) upFor = -1; } else down.tip = down.limp = down.crumple = down.spasm = 0; }
          const ex = camera.position.x - p.x, ez = camera.position.z - p.z, off = Math.hypot(ex, ez), rel = Math.atan2(-ex, -ez) - p.yaw; v.look = off < 17 ? Math.atan2(Math.sin(rel), Math.cos(rel)) : 0; if (Math.abs(v.look) > 2) v.look = 0; v.near = Math.abs(v.look) < 1.3 ? Math.max(0, Math.min(1, (6.5 - off) / 4)) : 0; v.crumple = down.crumple; v.spasm = down.spasm;
        }
        fall += ((o.dead || o.down ? 1 : 0) - fall) * Math.min(1, dt * 7);
        if (own) { const w = v.odd.way, k = down.tip * 1.52, jolt = flinch * flinch, crawls = kind === "pawn" && breed === "crawler"; // a crawler drops on its belly or rolls over like a dead spider
          body.rotation.x = (crawls ? 0 : w ? k : -k) + jolt * 0.2; body.rotation.z = (crawls ? w * down.tip * 3 * v.odd.side : down.tip * v.odd.cock * 0.35) + jolt * 0.16 * v.odd.side; body.position.y = crawls ? w * down.tip * 0.62 + w * Math.sin(Math.PI * Math.min(1, down.tip)) * 0.25 : down.tip * LIE[breed] * (kind === "alpha" ? 1.6 : 1); }
        else if (!real || monster) body.rotation.x = -fall * 1.5 * (o.down ? -1 : 1) + flinch * (monster ? 0.22 : 0.15); if (!own && (!real || monster)) body.position.y = fall * (breed === "stalker" ? 0.18 : real ? 0.3 : 0.22); if (tag) tag.material.opacity = o.down ? 1 : 0.8;
        low += ((o.crouch ? 0.56 : 1) - low) * Math.min(1, dt * 12); if (!real) body.scale.y = low; if (tag) tag.position.y = (real ? 2.1 - (1 - low) * 0.95 : 2.02 * low) - fall * 1.4;
        top.rotation.x = p.pitch * 0.8; if (lens) lens.visible = o.light && !o.dead; if (`${o.gun}|${o.parts}|${gunsIn}` !== build) { build = `${o.gun}|${o.parts}|${gunsIn}`; held = o.gun; holds.clear(); if (held) holds.add(gunCopy(held, o.parts)); mirrored(); cast(); shade = true; } const armed = !!held && !o.dead && !o.down; grips.visible = armed;
        if (giant || breed === "giant") { const to = headroom(place!, p.x, p.y, p.z, p.yaw, 0.9 + v.speed * 0.17); room += (to - room) * Math.min(1, dt * (to < room ? 11 : 3.5)); }
        const far = camera.position.distanceToSquared(root.position), low2 = cuts > 0 && !self; // low2: this machine has had to lower its quality
        if (real) {
          holds.visible = armed && !o.busy; lamp.visible = !armed && !o.dead && !o.down && !o.busy; v.pitch = p.pitch; v.swing = swing; v.flinch = flinch; v.fall = own ? down.limp : fall; Object.assign(st, o); st.gun = armed ? held : ""; st.long = armed && gunModel(held).long; st.front = armed ? gunModel(held).front : null;
          // The hall has a mirror, which shows what is behind you
          let seen = self || !!place?.def.hall;
          if (!seen && renderer.xr.isPresenting) seen = true; // a headset sees wider than this camera
          if (!seen) { camera.updateMatrixWorld(); sight.setFromProjectionMatrix(lensed.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); around.center.set(p.x, p.y + (giant ? 1.7 : 1), p.z); around.radius = giant ? 3.5 : 2.5; seen = sight.intersectsSphere(around); }
          isNew = false; owed += dt; if (seen && (away || ++beat >= (self ? 1 : far > 400 ? (low2 ? 3 : 2) : low2 && far > 144 ? 2 : 1))) { pose(); beat = 0; }
          away = !seen;
        }
        const lit2 = !low2 || far < (breed === "crawler" ? 36 : 100); if (lit2 !== shade) { shade = lit2; for (const o of casters) o.castShadow = lit2; }
        // Baked light doesn't reach moving things, so they pick up the brightness of the spot they stand on
        if ((wait -= dt) < 0) { wait = 0.12; glow = lampAt(place!, p.x, p.y + 1.2, p.z, building?.power.lamp) * gloom; }
        if (real) real.material.emissiveIntensity += (0.04 + glow * 0.42 + flinch * 0.9 - real.material.emissiveIntensity) * Math.min(1, dt * (flinch ? 30 : 6));
        else for (const m of [cloth, dark, face]) { m.emissive.copy(m.color); m.emissiveIntensity += (glow * 0.3 + flinch * 0.9 - m.emissiveIntensity) * Math.min(1, dt * (flinch ? 30 : 6)); }
        if (o.light && !o.dead && !self) lit.push({ d: camera.position.distanceToSquared(root.position), x: p.x + Math.cos(p.yaw) * 0.24, y: p.y + 1.42 * low, z: p.z - Math.sin(p.yaw) * 0.24, yaw: p.yaw, pitch: p.pitch });
      },
      remove() {
        if (gone) return; gone = true; scene.remove(root); for (const o of casters) o.castShadow = true; for (const s of spent) s.dispose();
        if (own) { body.remove(real!.inner); spare[key] ??= []; spare[key].push(real as Beast); }
        else if (real) { real.inner.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose()); real.free(); }
      },
    };
  }

  // Sharpness: a phone packs two or three real dots into each page dot, so 1.5 looked blocky. Slow machines lose edge samples and shadows first and sharpness last.
  let shut: Solid[] = [];
  const film = camcorder(renderer);
  type Quality = "auto" | "sharp" | "fast"; let quality: Quality = "auto", effect = 1, zoom = 1;
  const most = () => (quality === "fast" ? 1 : quality === "sharp" ? Math.min(devicePixelRatio, 2.5) : Math.min(devicePixelRatio, 2)), least = () => Math.min(most(), quality === "fast" ? 0.75 : devicePixelRatio > 1.5 ? 1.25 : 0.85);
  let scale = most(), slow = 0, fast = 0, cuts = 0;
  const lens = () => { const base = camera.aspect < 1 ? 88 : 75; camera.fov = (Math.atan(Math.tan((base * Math.PI) / 360) / zoom) * 360) / Math.PI; camera.updateProjectionMatrix(); };
  const size = () => {
    if (renderer.xr.isPresenting) return; // the headset decides
    renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); film.size(innerWidth, innerHeight, scale);
    camera.aspect = innerWidth / innerHeight; lens();
    eye.aspect = camera.aspect; eye.updateProjectionMatrix();
  };
  addEventListener("resize", size); size();
  const cut = () => { cuts++; film.edges(cuts > 1 ? 0 : cuts ? 2 : 4); const px = cuts > 1 ? 512 : 1024; if (beam.shadow.mapSize.x !== px) { beam.shadow.mapSize.set(px, px); beam.shadow.map?.dispose(); beam.shadow.map = null as any; } };
  const setQuality = (q: Quality) => { quality = q; cuts = q === "fast" ? 1 : -1; cut(); scale = most(); slow = fast = 0; size(); };
  const pace = (dt: number) => {
    if (dt > 0.2 || quality === "sharp" || renderer.xr.isPresenting) return;
    if (dt > 1 / 42) { slow += dt; fast = 0; } else { fast += dt; slow = Math.max(0, slow - dt); }
    if (slow > 1.5) { slow = 0; if (cuts < 2) cut(); else if (scale > least()) { scale = Math.max(least(), scale * 0.87); size(); } }
    if (fast > 14 && scale < most()) { scale = Math.min(most(), scale * 1.12); fast = 0; size(); }
  };

  const flash = new THREE.PointLight(0xffd9a0, 0, 14, 1.6); scene.add(flash);
  const alarm = new THREE.PointLight(0xff2a1a, 0, 22, 1.2); scene.add(alarm);
  const things = props(scene, { metal }, () => (cuts > 1 ? 3 : cuts > 0 ? 2 : 1));
  const fog = scene.fog as THREE.FogExp2; let shine = 0, gloom = 1, spill = 1, tick = 0;
  /** Flying turns the work lights on and takes the ceilings off once you're above them. The monster sees in the dark. */
  const draw = (view: "human" | "monster" | "fly", hands = true, headset?: THREE.Camera) => {
    ambient.intensity = view === "fly" ? 3 : view === "monster" ? 1.5 : 0.07; fog.density = view === "fly" ? 0 : MIST.thick * (view === "monster" || place?.def.hall ? 0.6 : 1); drift(performance.now() / 1000, shine, matchMedia("(prefers-reduced-motion: reduce)").matches);
    building?.update(camera.position, view === "fly", tick, performance.now());
    lit.sort((a, b) => a.d - b.d);
    beams.forEach((l, i) => { const o = lit[i]; l.intensity = o ? 46 : 0; if (!o) return; const c = Math.cos(o.pitch), ray = { x: o.x - Math.sin(o.yaw) * c * 24, y: o.y + Math.sin(o.pitch) * 24, z: o.z - Math.cos(o.yaw) * c * 24 }; l.distance = Math.max(2, place!.firstHit(o, ray, shut) * 24 + 2.2); /* a friend's beam stops at the wall it hits */ l.position.set(o.x, o.y, o.z); l.target.position.set(o.x - Math.sin(o.yaw) * c * 5, o.y + Math.sin(o.pitch) * 5, o.z - Math.cos(o.yaw) * c * 5); });
    lit.length = 0;
    if (headset) { shine = place ? lampAt(place, camera.position.x, camera.position.y, camera.position.z, building?.power.lamp) * gloom : 0; return renderer.render(scene, headset); } // no camcorder and no separate hands
    const lum = view === "human" && place ? lampAt(place, camera.position.x, camera.position.y, camera.position.z, building?.power.lamp) * gloom : 0.6; shine += (lum - shine) * 0.08;
    const held = view === "human" ? Math.min(1, beam.intensity / 50) : 1; spill += (held - spill) * 0.15; // your own hands only show by the room's light and what your flashlight throws back
    front.environmentIntensity = 0.015 + spill * 0.085 + shine * 0.5; key.intensity = 0.03 + spill * 0.2 + shine * 0.85; fill.intensity = 0.02 + spill * 0.1 + shine * 0.32; blink.intensity = flash.intensity * 0.06;
    const paint = () => { renderer.autoClear = true; renderer.render(scene, camera); if (hands) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(front, eye); } };
    const u = film.uniforms; u.amount.value = effect; u.night.value = view === "monster" ? 1 : 0;
    const cool = fresh.length ? warm() : null;
    film.film(paint);
    cool?.();
  };
  /** Swaps in another map. */
  // The hall and one big map stay built, so going between them is instant
  const kept = new Map<World, Building>(), ready = (w: World) => kept.has(w);
  const prepare = (w: World) => { if (kept.has(w)) return; for (const [o, b] of kept) if (o !== place && o.def.id !== "lobby" && w.def.id !== "lobby") { b.dispose(); kept.delete(o); } kept.set(w, raise(w)); };
  const load = (w: World) => { if (w === place) return; const was = place; if (building) scene.remove(building.root); place = w; prepare(w); building = kept.get(w)!; scene.add(building.root); things.load(w); if (was && was.def.id !== "lobby" && w.def.id !== "lobby") { kept.get(was)?.dispose(); kept.delete(was); } };
  /** Keeps the hand on screen on a narrow phone. */
  const reach = () => Math.min(0.27, 0.27 * camera.aspect);

  return {
    renderer, scene, beams, get shine() { return shine; }, load, prepare, ready, camera, marker, beam, hand, mine, claws, flash, alarm, things, avatar, pace, draw, reach, setQuality, haveBody: (monster: boolean, kind = "") => (kind === "pawn" ? havePawn() : kind === "alpha" ? haveAlpha() : haveBody(monster)),
    /** Hunted's two monsters are only fetched by people who play it. */
    /** The Alpha for every mode with a monster, the small ones only where there are any. */
    fetchHunted: (small: boolean) => { if (small && !asked) { asked = true; loadPawn().then(() => { for (const k of Object.keys(PAWNS)) stock(k); /* shapes each kind now, not mid-fight */ }).catch((e) => console.warn("Pawns stay plain:", e)); } if (!askedAlpha) { askedAlpha = true; loadAlpha().then(() => stock("alpha")).catch((e) => console.warn("The Alpha stays plain:", e)); } }, tape: film.uniforms,
    /** 0 turns the camcorder look off, 1 is all of it. */
    setEffect: (n: number) => { effect = n; },
    /** What the lamps do this frame. doorway: how open a door is drawn. bodies: everyone and everything that could stand in the light. */
    mood(m: Match | null, dt: number, now: number, calm: boolean, doorway: (n: number) => number, bodies: { x: number; y: number; z: number }[], closed: Solid[]) {
      tick = dt; shut = closed; if (!building || !place) return; building.power.update(m, dt, now / 1000, calm); const { doors } = place.def;
      building.doors(doorway, (n, side) => { const d = doors[n]; let dark = 0; for (const b of bodies) { if (Math.abs(b.y - d.at[1]) > 2) continue; const off = d.along === "x" ? b.z - d.at[2] : b.x - d.at[0], beside = Math.abs(d.along === "x" ? b.x - d.at[0] : b.z - d.at[2]); if (off * side > 0 && Math.abs(off) < 1.5 && beside < d.w / 2 + 0.2) dark = Math.max(dark, 0.92 * (1 - Math.max(0, Math.abs(off) - 0.6) / 0.9)); } return dark; });
    },
    /** The nearest lamp burning red, for the beacon. */
    beacon(x: number, y: number, z: number) { let best: readonly number[] | null = null, far = 16; place?.def.lamps.forEach((l, n) => { const d = Math.hypot(l.at[0] - x, l.at[2] - z); if (d < far && Math.abs(l.at[1] - y) < 4 && building?.power.red(n)) { far = d; best = l.at; } }); return best as readonly number[] | null; },
    /** 1 is normal, 0 is every lamp nearby out. */
    dim: (k: number) => { gloom = k; building?.dim(k); },
    zoom: (z: number) => { if (Math.abs(z - zoom) > 0.002) { zoom = z; lens(); } },
  };
}
