// Everything in the building that belongs to a round: computers, loot, doors, generators, bullet marks.
import * as THREE from "three";
import type { World } from "../../shared/world.ts";
import type { Match } from "../../shared/state.ts";
import { AMMO, CARDS, PARTS, WEAPONS } from "../../shared/items.ts";
import type { Point } from "../../shared/world.ts";
import { DUELS, MAPS } from "../../shared/maps/index.ts";
import { lampAt } from "./building.ts";
import { gunCopy, gunsIn } from "./guns.ts";
import { Reflector } from "three/addons/objects/Reflector.js";
import { THINGS } from "../../shared/maps/things.ts";
import { flatten } from "./flatten.ts";
import { effects } from "./effects.ts";
import { plans } from "./plans.ts";
import { pickups, stands } from "./stands.ts";

type Mats = { metal: THREE.Material };

export function props(scene: THREE.Scene, { metal }: Mats, pace: () => number = () => 1) {
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
  const paint = (c: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });

  // Computer screens: a word and a light for each state, so colour is never the only sign
  // An old tube: dim glass with lines across it, a small drawing and one plain word
  const screen = (word: string, ink: string, back: string, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas"); c.width = 512; c.height = 384; const g = c.getContext("2d")!, r = g.createRadialGradient(256, 180, 30, 256, 192, 330);
    r.addColorStop(0, back); r.addColorStop(1, "#050605"); g.fillStyle = r; g.fillRect(0, 0, 512, 384); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 9; g.lineCap = g.lineJoin = "round"; g.shadowColor = ink; g.shadowBlur = 16;
    g.save(); g.translate(256, 150); draw(g); g.restore(); g.font = "600 44px sans-serif"; g.textAlign = "center"; g.fillText(word, 256, 300); g.shadowBlur = 0;
    g.fillStyle = "#0004"; for (let y = 0; y < 384; y += 4) g.fillRect(0, y, 512, 1.6); const shine = g.createLinearGradient(0, 0, 300, 240); shine.addColorStop(0, "#ffffff2a"); shine.addColorStop(0.5, "#fff0"); g.fillStyle = shine; g.fillRect(0, 0, 512, 384);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t });
  };
  const path = (g: CanvasRenderingContext2D, ...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const padlock = (g: CanvasRenderingContext2D) => { g.strokeRect(-46, -6, 92, 70); g.beginPath(); g.arc(0, -8, 30, Math.PI, 0); g.stroke(); path(g, 0, 20, 0, 38); };
  const screens: Record<string, THREE.Material> = {
    locked: screen("Locked", "#ff9a7a", "#2c130c", padlock), busy: screen("In use", "#ffca74", "#2b1f0a", (g) => { for (const x of [-50, 0, 50]) { g.beginPath(); g.arc(x, 20, 10, 0, 7); g.fill(); } }),
    jammed: screen("Jammed", "#d9d4c6", "#22211d", (g) => { path(g, 0, -40, 62, 62, -62, 62, 0, -40); path(g, 0, -2, 0, 28); g.beginPath(); g.arc(0, 46, 4, 0, 7); g.fill(); }), done: screen("Working", "#93e8a4", "#0c2614", (g) => path(g, -48, 16, -12, 50, 54, -28)),
    // Hunted
    off: screen("No power", "#8f8a7a", "#0d0d0b", (g) => path(g, 12, -56, -22, 10, 14, 10, -14, 66)), ready: screen("Ready to hack", "#ffca74", "#2b1f0a", (g) => { for (const y of [-34, 4, 42]) path(g, -56, y, 56, y); }), upload: screen("Sending", "#8fd0ff", "#0b1c2a", (g) => { path(g, 0, 60, 0, -46); path(g, -36, -12, 0, -48, 36, -12); }), broken: screen("Broken", "#ff7a62", "#32100a", (g) => { path(g, -44, -40, 44, 48); path(g, 44, -40, -44, 48); }), sent: screen("Sent", "#93e8a4", "#0c2614", (g) => path(g, -48, 16, -12, 50, 54, -28)),
  };
  const casing = paint(0x6b6a5c, 0.7), keysMat = paint(0x34342f), pc: { root: THREE.Group; face: THREE.Mesh; desk: THREE.Object3D; fuse: THREE.Object3D; lamp: THREE.Mesh; arm: THREE.Object3D }[] = [];
  const lamps = { off: new THREE.MeshBasicMaterial({ color: 0x3a0d08 }), on: new THREE.MeshBasicMaterial({ color: 0xffa63a }), done: new THREE.MeshBasicMaterial({ color: 0x7be08a }) };
  /** Hunted's breaker: a cabinet with a lever and one lamp. */
  const breaker = () => {
    const g = new THREE.Group(), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), lamps.off), arm = new THREE.Group(); lamp.position.set(0.16, 0.2, 0.17); arm.position.set(-0.02, 0.02, 0.17); arm.add(box(0.05, 0.24, 0.05, paint(0xb33426), 0, 0.12, 0.03));
    g.add(box(0.5, 0.62, 0.28, casing, 0, -0.02, 0), box(0.42, 0.54, 0.02, keysMat, 0, -0.02, 0.145), box(0.46, 0.05, 0.03, paint(0xd2ad3c), 0, -0.3, 0.15), lamp, arm); return { g, lamp, arm };
  };

  // A tube television: rounded box, dark lip, bulging glass
  const round = (w: number, h: number, r: number) => { const q = new THREE.Shape(), x = -w / 2, y = -h / 2; q.moveTo(x + r, y); q.lineTo(x + w - r, y); q.quadraticCurveTo(x + w, y, x + w, y + r); q.lineTo(x + w, y + h - r); q.quadraticCurveTo(x + w, y + h, x + w - r, y + h); q.lineTo(x + r, y + h); q.quadraticCurveTo(x, y + h, x, y + h - r); q.lineTo(x, y + r); q.quadraticCurveTo(x, y, x + r, y); return q; };
  const tubeCase = new THREE.ExtrudeGeometry(round(0.68, 0.56, 0.05), { depth: 0.3, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  const lipShape = round(0.62, 0.46, 0.05); lipShape.holes.push(round(0.55, 0.4, 0.06)); const tubeLip = new THREE.ExtrudeGeometry(lipShape, { depth: 0.02, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 });
  const glass = new THREE.PlaneGeometry(0.58, 0.43, 10, 8); { const q = glass.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, 0.03 * (1 - (q.getX(i) / 0.29) ** 2) * (1 - (q.getY(i) / 0.215) ** 2)); }
  const loot = new Map<string, THREE.Object3D>(), M = { gold: new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.7, roughness: 0.35 }), dark: paint(0x2a2c30, 0.4), paper: paint(0xcfc6ae), gem: new THREE.MeshStandardMaterial({ color: 0x7fd0e8, roughness: 0.1, metalness: 0.2 }), bone: paint(0xb9ae95), red: paint(0x8a2f25), green: paint(0x4c5b3c), linen: paint(0xd8d3c4), card: paint(0x8a6f4d), steel: new THREE.MeshStandardMaterial({ color: 0x8f9396, roughness: 0.35, metalness: 0.6 }), brass: new THREE.MeshStandardMaterial({ color: 0xb98b3e, roughness: 0.35, metalness: 0.6 }), glass: new THREE.MeshBasicMaterial({ color: 0xff5a44 }) };
  /** A gun lying on its side. */
  const laid = (k: string, parts = "") => { const o = new THREE.Group(), g = gunCopy(k, parts); g.rotation.z = Math.PI / 2; g.position.set(0, 0.02, WEAPONS[k].slot === "primary" ? 0.12 : 0.05); o.add(g); return o; };
  const shapes: Record<string, () => THREE.Object3D> = {
    watch: () => new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 18), M.gold), phone: () => box(0.08, 0.012, 0.16, M.dark), chain: () => new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.01, 6, 22), M.gold),
    ring: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 18), M.gold)); const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), M.gem); s.position.y = 0.045; g.add(s); return g; },
    laptop: () => { const g = new THREE.Group(); g.add(box(0.34, 0.02, 0.24, M.dark)); const l = box(0.34, 0.22, 0.015, M.dark, 0, 0.1, -0.14); l.rotation.x = -0.3; g.add(l); return g; },
    bar: () => box(0.2, 0.06, 0.09, M.gold), papers: () => box(0.24, 0.035, 0.32, M.paper), artifact: () => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 5), M.bone); a.position.y = 0.15; g.add(a); return g; },
    gem: () => new THREE.Mesh(new THREE.OctahedronGeometry(0.09), M.gem), intel: () => box(0.36, 0.1, 0.26, M.green), tech: () => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 10), M.dark), r = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), M.gem); c.position.y = 0.15; r.rotation.x = Math.PI / 2; r.position.y = 0.17; g.add(c, r); return g; },
    classified: () => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16), M.red); a.position.y = 0.16; g.add(a); return g; },
    bandage: () => { const g = new THREE.Group(), r = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 16), M.linen); r.position.y = 0.035; g.add(r, box(0.05, 0.02, 0.071, M.red, 0, 0.072, 0)); return g; },
    medkit: () => { const g = new THREE.Group(); g.add(box(0.3, 0.12, 0.2, M.linen, 0, 0.06), box(0.31, 0.012, 0.21, M.dark, 0, 0.075), box(0.11, 0.006, 0.035, M.red, 0, 0.123), box(0.035, 0.006, 0.11, M.red, 0, 0.123), box(0.09, 0.02, 0.02, M.dark, 0, 0.09, 0.11)); return g; },
    flash: () => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 12), M.steel); c.position.y = 0.06; g.add(c, box(0.012, 0.09, 0.02, M.dark, 0.034, 0.08, 0)); return g; },
    smoke: () => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.14, 12), M.green), b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), M.linen); c.position.y = 0.07; b.position.y = 0.1; g.add(c, b, box(0.012, 0.09, 0.02, M.dark, 0.04, 0.1, 0)); return g; },
    lockpick: () => { const g = new THREE.Group(); g.add(box(0.16, 0.012, 0.05, M.dark, 0, 0.006), box(0.14, 0.004, 0.006, M.steel, 0, 0.016, -0.012), box(0.12, 0.004, 0.006, M.steel, 0.01, 0.016, 0.01)); return g; },
    sensor: () => { const g = new THREE.Group(), l = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), M.glass); l.position.set(0, 0.09, 0.03); g.add(box(0.11, 0.1, 0.06, M.dark, 0, 0.05), l, box(0.01, 0.14, 0.01, M.steel, 0.04, 0.13, 0)); return g; },
    barricade: () => { const g = new THREE.Group(); for (const i of [0, 1, 2]) { const p = box(0.62, 0.035, 0.1, wood, (i - 1) * 0.02, 0.02 + i * 0.036, (i - 1) * 0.03); p.rotation.y = (i - 1) * 0.12; g.add(p); } g.add(box(0.05, 0.03, 0.16, M.steel, 0.1, 0.13, 0)); return g; },
    jammer: () => { const g = new THREE.Group(); g.add(box(0.34, 0.05, 0.06, M.steel, 0, 0.03), box(0.06, 0.07, 0.1, M.red, 0.15, 0.04), box(0.06, 0.07, 0.1, M.dark, -0.15, 0.04)); return g; },
    ...Object.fromEntries(Object.entries(PARTS).map(([k, { slot }]) => [`part:${k}`, () => { const g = new THREE.Group(), rod = (r: number, l: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 14), m); o.rotation.z = Math.PI / 2; o.position.y = r; return o; }; g.add(slot === "optic" ? (k === "scope" ? rod(0.02, 0.2, M.dark) : box(0.07, 0.05, 0.045, M.dark, 0, 0.026)) : slot === "grip" ? box(0.1, 0.03, 0.035, M.dark, 0, 0.016) : slot === "barrel" ? rod(k === "heavy" ? 0.016 : 0.011, k === "short" ? 0.16 : 0.3, M.steel) : rod(0.018, k === "quiet" ? 0.16 : 0.06, k === "brake" ? M.steel : M.dark)); return g; }])),
    ...Object.fromEntries(Object.keys(WEAPONS).map((k) => [k, () => laid(k)])),
    ...Object.fromEntries([["vest1", 0x3f4a3a], ["vest2", 0x2f3b4a], ["vest3", 0x26282b]].map(([k, c], i) => [k, () => { const g = new THREE.Group(), m = paint(c as number, 0.95); g.add(box(0.4, 0.09 + i * 0.02, 0.44, m, 0, 0.05), box(0.09, 0.06, 0.14, m, -0.13, 0.05, -0.27), box(0.09, 0.06, 0.14, m, 0.13, 0.05, -0.27)); for (const x of [-0.12, 0, 0.12]) g.add(box(0.1, 0.05, 0.13, m, x, 0.115 + i * 0.015, 0.1)); return g; }])),
    ...Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [`card:${k}`, () => { const g = new THREE.Group(); g.add(box(0.12, 0.006, 0.18, new THREE.MeshStandardMaterial({ color: c.colour, roughness: 0.4 }), 0, 0.004), box(0.1, 0.002, 0.03, M.linen, 0, 0.008, 0.05), box(0.12, 0.002, 0.024, M.dark, 0, 0.008, -0.06)); return g; }])),
    ...Object.fromEntries(Object.keys(AMMO).map((k, i) => [`ammo:${k}`, () => { const g = new THREE.Group(), long = k === "rifle", d = long ? 0.18 : 0.13; g.add(box(0.13 + (i % 2) * 0.03, 0.08, d, k === "shell" ? M.red : i % 2 ? M.green : M.card, 0, 0.04), box(0.1, 0.004, d * 0.5, M.paper, 0, 0.082)); for (let n = 0; n < 3; n++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, long ? 0.07 : 0.035, 8), k === "shell" ? M.red : M.brass); c.rotation.z = Math.PI / 2; c.position.set(0.12, 0.008, (n - 1) * 0.03); g.add(c); } return g; }])),
  };
  Object.assign(shapes, pickups());
  const once = new Map<string, THREE.Object3D>(); let had = 0;
  /** A copy of the thing, joined up the first time it is needed. */
  const shape = (kind: string, parts = "") => { const k = `${kind}|${parts}`; let o = once.get(k); if (!o) { o = flatten(parts ? laid(kind, parts) : (shapes[kind] ?? shapes.phone)()); once.set(k, o); } return o.clone(); };
  // A small glint, so a phone on a desk can be found with a flashlight
  const dot = document.createElement("canvas"); dot.width = dot.height = 32; { const g = dot.getContext("2d")!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(0.25, "#fff9"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }
  const glintMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dot), color: 0xffe9bd, opacity: 0.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  const shell = (() => {
    const root = new THREE.Group(), hood = new THREE.Mesh(tubeCase, casing), lip = new THREE.Mesh(tubeLip, keysMat); hood.castShadow = lip.castShadow = true; hood.position.z = -0.06; lip.position.z = 0.27; root.add(hood, lip, box(0.5, 0.36, 0.16, casing, 0, 0, -0.1));
    root.add(box(0.7, 0.035, 0.3, casing, 0, -0.36, 0.28)); for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) root.add(k === 10 && r === 2 ? box(0.04, 0.02, 0.04, M.red, -0.27 + k * 0.054, -0.335, 0.18 + r * 0.055) : box(0.042, 0.018, 0.042, keysMat, -0.27 + k * 0.054, -0.337, 0.18 + r * 0.055));
    for (const [x, c] of [[-0.22, M.gold], [-0.16, M.dark], [-0.1, M.dark]] as const) { const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 10), c); kn.rotation.x = Math.PI / 2; kn.position.set(x, -0.235, 0.3); root.add(kn); }
    for (const x of [-0.24, -0.17, 0.2]) root.add(box(0.022, 1.7, 0.022, keysMat, x, 1.1, 0.03)); // cable runs to the ceiling
    return flatten(root);
  })(), glow = new THREE.PointLight(0xff9a7a, 0, 3.2, 1.8); scene.add(glow);

  // Everything that depends on the map: big gates that slide up, ordinary doors that swing, signs and generators
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x74776f, roughness: 0.55, metalness: 0.4 }), wood = paint(0x5c4a38, 0.85), tint: Record<string, THREE.Material> = { green: paint(0x4fa35a), blue: paint(0x4a7fc4), yellow: paint(0xd2ad3c), red: paint(0xc0463a), black: paint(0x222226) };
  let w: World, fixed = new THREE.Group(), slabs: { o: THREE.Group; y: number; tall: number }[] = [], signs: ((open: boolean, say?: string) => void)[] = [], gens: Record<string, THREE.MeshBasicMaterial> = {}, swings: { o: THREE.Group; k: number; strip: THREE.Mesh; bar: THREE.Group; jam: THREE.Object3D }[] = [];
  let shop: ReturnType<typeof stands> | null = null; // what Zombies sells
  let notes: ((m: Match, code: string, host: boolean) => void)[] = [];
  /** A chalkboard on the wall of the hall. */
  const chalk = (at: readonly number[], yaw: number, lines: (m: Match, code: string, host: boolean) => string[], size = 1) => {
    const c = document.createElement("canvas"); c.width = 768; c.height = 512; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; let was = "";
    const o = new THREE.Group(); o.position.set(at[0], at[1], at[2]); o.rotation.y = yaw; o.scale.setScalar(size); o.add(box(2.72, 1.88, 0.05, wood, 0, 0, 0)); const f = new THREE.Mesh(new THREE.PlaneGeometry(2.58, 1.72), new THREE.MeshBasicMaterial({ map: t, color: 0xb9b9b9 })); f.position.z = 0.03; o.add(f); fixed.add(o);
    return (m: Match, code: string, host: boolean) => { const l = lines(m, code, host), k = l.join("|"); if (k === was) return; was = k; const g = c.getContext("2d")!; g.fillStyle = "#1f2b26"; g.fillRect(0, 0, 768, 512); g.fillStyle = "#e6e4da"; g.textAlign = "left"; l.forEach((s, i) => { g.font = i ? "500 44px sans-serif" : "700 76px sans-serif"; g.globalAlpha = i ? 0.88 : 1; g.fillText(s, 44, i ? 122 + i * 47 : 96, 690); }); g.globalAlpha = 1; t.needsUpdate = true; };
  };
  // The mirror in the hall. It draws the room a second time, so only close by, and less often on a slow machine
  let pane: Reflector | null = null, turn = 0;
  const mirror = (at: readonly number[], yaw: number) => {
    if (!pane) {
      pane = new Reflector(new THREE.PlaneGeometry(2.3, 2.3), { textureWidth: 1024, textureHeight: 576, color: 0x74797a, multisample: 2 }); const paintIt = pane.onBeforeRender;
      pane.onBeforeRender = (r, s, c, ...rest) => { if (r.xr.isPresenting) return; const g = pane!, far = c.position.distanceTo(g.getWorldPosition(new THREE.Vector3())); if (far > 12 || turn++ % pace()) return; g.getReflectionCamera(c).layers.enable(1); paintIt.call(g, r, s, c, ...rest); };
    }
    const o = new THREE.Group(); o.position.set(at[0], at[1], at[2]); o.rotation.y = yaw; pane.position.z = 0.03; o.add(pane, box(2.42, 2.42, 0.03, metal, 0, 0, 0)); for (const s of [-1, 1]) o.add(box(0.09, 2.5, 0.09, wood, s * 1.2, 0, 0.03), box(2.5, 0.09, 0.09, wood, 0, s * 1.2, 0.03)); fixed.add(o);
  };
  function load(next: World) {
    scene.remove(fixed); fixed = new THREE.Group(); scene.add(fixed); w = next; const d = w.def; fixed.add(plans(w)); shop = stands(w); fixed.add(shop.root);
    fx.clear(); for (const p of pc) scene.remove(p.root); pc.length = 0; for (const o of loot.values()) scene.remove(o); loot.clear();
    notes = d.hall ? [
      chalk(d.hall.map.at, d.hall.map.yaw, (m, _c, host) => [[...MAPS, ...DUELS].find((x) => x.id === m.map)?.name ?? "", m.map === "boiler" ? "Small, hot and full of pipes" : m.map === "subway" ? "A dead train you can walk through" : m.map === "bunker" ? "A Cold War command post on two floors" : "An abandoned hospital with a basement", "", host ? "Use this board to change the map" : "The host picks the map"]),
      chalk(d.hall.level.at, d.hall.level.yaw, (m, _c, host) => [`Difficulty: ${m.level}`, ...({ easy: ["It misses things and tires fast"], hard: ["It notices everything", "and rarely lets go"] }[m.level as "easy"] ?? ["It learns from what you do"]), "For the computer monster only", "", host ? "Use this board to change it" : "The host picks"]),
      chalk(d.hall.start.at, d.hall.start.yaw, (m, code, host) => [m.countdown ? `Starting in ${m.countdown}` : `Room ${code}`, ...[...m.players].filter(([, p]) => !p.bot).map(([id, p]) => p.name + (id === m.host ? ", host" : "") + (p.connected ? "" : ", lost connection")).slice(0, 7), ...((n) => (n ? [n === 1 ? "1 bot" : `${n} bots`] : []))([...m.players.values()].filter((p) => p.bot).length), host ? "Use this board to start" : "The host starts the round"]),
    ] : [];
    if (d.hall) {
      const { mirror: m, table: t } = d.hall; mirror(m.at, m.yaw); chalk([m.at[0], 1.95, t.at[2]], t.yaw, () => ["Your look", "", "Use the table to", "change what you wear"], 0.52)(null as never, "", false);
      // Folded clothes
      const o = new THREE.Group(); o.position.set(t.at[0], THINGS.desk.s[1], t.at[2]); o.rotation.y = t.yaw; [[-0.42, 0x3f2c55], [-0.42, 0x8d8a7c], [-0.42, 0x2c3c48], [0.02, 0xb4521f], [0.02, 0x4a4a35], [0.45, 0x7a1f26]].forEach(([x, c], i, l) => { const n = l.slice(0, i).filter((q) => q[0] === x).length; const b = box(0.34, 0.055, 0.25, paint(c, 1), x, 0.03 + n * 0.058, 0); b.rotation.y = (i % 3) * 0.07 - 0.07; o.add(b); }); fixed.add(o);
    }
    slabs = [d.gates.vault, ...d.gates.exits].map((g) => {
      const o = new THREE.Group(); o.position.set(...g.c); o.add(box(...g.s, doorMat)); const wide = g.s[0] > g.s[2];
      for (const y of [-0.3, 0, 0.3]) o.add(wide ? box(g.s[0] * 0.94, 0.07, g.s[2] + 0.06, metal, 0, y * g.s[1], 0) : box(g.s[0] + 0.06, 0.07, g.s[2] * 0.94, metal, 0, y * g.s[1], 0));
      fixed.add(o); return { o, y: g.c[1], tall: g.s[1] };
    });
    // A lit sign over each way out: red while shut, green when open
    signs = [d.signs.vault, ...d.signs.exits].map(({ at, yaw }, i) => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 72; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const o = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.34), new THREE.MeshBasicMaterial({ map: t })); o.position.set(...at); o.rotation.y = yaw; fixed.add(o); let was = "";
      return (open: boolean, say = "") => { const word = say || `${i ? "Exit" : "Vault"} ${open ? "open" : "shut"}`; if (word === was) return; was = word; const g = c.getContext("2d")!; g.fillStyle = open ? "#0d3a1c" : "#3a0f0b"; g.fillRect(0, 0, 256, 72); g.fillStyle = open ? "#a9f0b6" : "#ffab9b"; g.font = "700 40px sans-serif"; g.textAlign = "center"; g.fillText(word, 128, 50); t.needsUpdate = true; };
    });
    gens = Object.fromEntries(Object.entries(d.generators).map(([k, { at: [x, y, z] }]) => {
      const lampMat = new THREE.MeshBasicMaterial({ color: 0x7be08a }), o = new THREE.Group(); o.position.set(x, y, z);
      o.add(box(2.3, 0.2, 1.12, metal, 0, 0.1), box(2, 1, 0.95, paint(k === "exits" ? 0x5b7a55 : 0x8a6a35), 0, 0.72), box(2.44, 0.34, 1.22, metal, 0, 1.36));
      for (const s of [-0.6, 0, 0.6]) o.add(box(0.36, 0.5, 1.05, metal, s, 0.75));
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), lampMat); l.position.set(0.9, 1.62, 0); o.add(l); fixed.add(o); return [k, lampMat];
    }));
    swings = d.doors.map((q) => {
      const o = new THREE.Group(), leaf = box(q.w - 0.06, q.h - 0.04, 0.06, q.lock ? doorMat : wood, q.w / 2, q.h / 2, 0), turn = q.along === "x" ? 0 : -Math.PI / 2;
      o.position.set(q.at[0] - (q.along === "x" ? q.w / 2 : 0), q.at[1], q.at[2] - (q.along === "x" ? 0 : q.w / 2)); o.rotation.y = turn;
      const strip = box(0.12, 0.2, 0.1, tint[q.lock ?? "black"] ?? tint.yellow, q.w - 0.2, 1.1, 0); const solid = new THREE.Group(), edge = q.lock ? doorMat : wood; solid.add(leaf, box(0.05, 0.05, 0.16, metal, q.w - 0.2, 0.95, 0), box(0.1, 0.18, 0.075, metal, q.w - 0.2, 0.98, 0)); for (const y of [0.52, 1.5]) solid.add(box(q.w - 0.5, q.lock ? 0.05 : 0.7, 0.085, edge, q.w / 2 - 0.05, y, 0)); o.add(flatten(solid), strip); strip.visible = !!q.lock; strip.castShadow = false; fixed.add(o);
      const bar = new THREE.Group(), jam = shapes.jammer(); for (const [y, r] of [[0.55, 0.09], [1.15, -0.13], [1.7, 0.06]]) for (const s of [-0.09, 0.09]) { const b = box(q.w + 0.3, 0.17, 0.035, wood, 0, y, s); b.rotation.z = r; bar.add(b); }
      for (const e of [bar, jam]) { e.position.set(...q.at); e.rotation.y = turn; e.visible = false; fixed.add(e); } jam.position.y += 1; return { o, k: 0, strip, bar, jam };
    });
  }

  // The freight elevator: a steel deck with warning edges, filling the way out it stands in
  const cage = new THREE.Group(); { const edge = paint(0xd2ad3c); cage.add(box(2, 0.05, 2, metal, 0, 0.025, 0)); for (const s of [-1, 1]) cage.add(box(2, 0.012, 0.06, edge, 0, 0.056, s * 0.96), box(0.06, 0.012, 2, edge, s * 0.96, 0.056, 0)); cage.visible = false; scene.add(cage); }
  const fx = effects(scene, shapes);

  return {
    load,
    fx,
    /** The two boards in the waiting hall, redrawn only when something on them changes. */
    boards(m: Match, code: string, host: boolean) { for (const b of notes) b(m, code, host); },
    /** One pellet or bullet: a mark on the wall or a spray off whoever it hit. */
    shot: (from: Point, to: Point, hit: boolean, loud = 1) => fx.shot(w, from, to, hit, loud),
    /** How open door n is drawn, 0 to 1. */
    swung: (n: number) => Math.min(1, swings[n]?.o.visible === false ? 1 : swings[n]?.k ?? 0),
    update(m: Match | null, dt: number, now: number, cam: THREE.Vector3) {
      const count = m?.phase !== "lobby" && m ? m.terminals.length : 0;
      while (pc.length < count) {
        const root = new THREE.Group(), desk = shell.clone(), { g: fuse, lamp, arm } = breaker(); root.add(desk, fuse);
        const face = new THREE.Mesh(glass, screens.locked); face.position.set(0, 0.02, 0.26); root.add(face); scene.add(root); pc.push({ root, face, desk, fuse, lamp, arm });
      }
      let near = Infinity; // one light, always beside the nearest screen
      pc.forEach((p, i) => {
        p.root.visible = i < count; if (i >= count) return; const t = m!.terminals[i], s = w.def.terminals[t.spot];
        p.root.position.set(...s.at); p.root.rotation.y = s.yaw; p.face.material = screens[t.kind === "hack" && t.state === "locked" ? "ready" : t.kind === "hack" && t.state === "done" ? "sent" : t.state] ?? screens.locked;
        const power = t.kind === "power"; p.fuse.visible = power; p.desk.visible = p.face.visible = !power; if (power) { p.lamp.material = t.state === "done" ? lamps.done : t.state === "off" || now % 700 < 350 ? lamps.off : lamps.on; p.arm.rotation.x = t.state === "done" ? 0.35 : 2.6; }
        const d = cam.distanceToSquared(p.root.position); if (d < near) { near = d; glow.color.set(t.state === "off" ? 0x120a06 : t.state === "upload" ? 0x8fd0ff : t.state === "done" ? 0x7be08a : t.state === "busy" ? 0xffca74 : 0xff9a7a); glow.position.set(s.at[0] + Math.sin(s.yaw) * 0.75, s.at[1], s.at[2] + Math.cos(s.yaw) * 0.75); }
      });
      glow.intensity = near < 400 ? 1.7 : 0;

      if (had !== gunsIn) { had = gunsIn; once.clear(); for (const o of loot.values()) scene.remove(o); loot.clear(); } // the real guns have arrived
      shop?.update(m, dt, now);
      const seen = new Set<string>();
      if (m) m.items.forEach((it, id) => {
        seen.add(id); let o = loot.get(id);
        if (!o) { o = new THREE.Group(); const s = shape(it.kind, WEAPONS[it.kind] ? it.parts : ""); if (["watch", "chain", "ring"].includes(it.kind)) { s.rotation.x = -Math.PI / 2 + 0.2; } o.add(s); const g = new THREE.Sprite(glintMat); g.scale.setScalar(0.3); g.position.y = 0.09; g.name = "glint"; o.add(g); o.position.set(it.x, it.y + 0.04, it.z); o.rotation.y = it.x * 7; loot.set(id, o); scene.add(o); const e = lampAt(w, it.x, it.y + 0.3, it.z); o.traverse((n) => { const q = n as THREE.Mesh; let k = q.material as THREE.MeshStandardMaterial; if (k?.emissive && e > 0) { q.material = k = k.clone(); k.emissive.copy(k.color); k.emissiveIntensity = Math.min(0.2, e * 0.2); } }); }
        if (it.kind.startsWith("boost:")) { o.rotation.y = now / 700; o.position.y = it.y + 0.05 + Math.sin(now / 400) * 0.06; o.visible = true; o.getObjectByName("glint")!.visible = false; return; }
        const g = o.getObjectByName("glint")!, d = cam.distanceTo(o.position); g.visible = d < 11; o.visible = d < 28; g.scale.setScalar(Math.min(1, d / 5) * (0.12 + 0.16 * Math.max(0, Math.sin(now / 420 + it.x * 3)) ** 6));
      });
      for (const [id, o] of loot) if (!seen.has(id)) { scene.remove(o); loot.delete(id); }

      const vault = m?.vault === "open" || m?.vault === "closing", out = m?.exits === "open";
      slabs.forEach((d, i) => {
        const closing = !i && m?.vault === "closing"; let up = (i ? out || (m?.lift === "here" && i - 1 === m.exit) : vault) ? d.tall * 0.97 : 0; if (closing) up = d.tall * (m!.vaultLeft > 5 ? 0.97 : 0.62); // stays high enough to walk under until it slams
        d.o.position.y += Math.max(-dt * (closing ? 0.25 : 5), Math.min(dt * 1.6, d.y + up - d.o.position.y));
      });
      const lift = m?.stage === "escape" ? m.exit : -1; signs.forEach((s, i) => (i && i - 1 === lift ? s(m!.lift === "here", { "": "Elevator", called: "On its way", here: "Get on", gone: "Gone" }[m!.lift]) : s(i ? !!out : !!vault)));
      cage.visible = lift >= 0; if (lift >= 0) { const [x0, x1, z0, z1] = w.def.exitAreas[lift], g = w.def.gates.exits[lift]; cage.position.set((x0 + x1) / 2, g.c[1] - g.s[1] / 2, (z0 + z1) / 2); cage.scale.set((x1 - x0 - 0.2) / 2, 1, (z1 - z0 - 0.2) / 2); }
      swings.forEach((s, i) => { const d = m?.doors[i], base = w.def.doors[i].along === "x" ? 0 : -Math.PI / 2; s.k += ((d?.open ? 1 : 0) - s.k) * Math.min(1, dt * 9); s.o.rotation.y = base + s.k * 1.62; const boards = w.def.doors[i].lock === "boards"; s.strip.visible = !!d?.lock; s.bar.visible = !!d?.bar && !boards; s.jam.visible = !!d?.jam; s.o.visible = !d?.broken && !boards; });
      const wreck = (k: "exits" | "vault") => { let busy = false; m?.players.forEach((p) => { if (p.using === `g:${k}`) busy = true; }); return busy; };
      gens.exits.color.set(m?.exits === "sealed" ? 0x3a0d08 : wreck("exits") && now % 300 < 150 ? 0xff4a2e : 0x7be08a);
      gens.vault.color.set(m?.vault === "sealed" || m?.vault === "closing" ? 0x3a0d08 : wreck("vault") && now % 300 < 150 ? 0xff4a2e : 0x7be08a);
      fx.update(m, dt, now, cam);
    },
  };
}
