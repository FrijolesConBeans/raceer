// Every gun, used three ways: in your hands, in other people's, and lying on a desk.
// Profiles are in centimetres: x runs toward the muzzle, y is up, and 0,0 is where the right hand closes on the grip.
import * as THREE from "three";
import { deinterleaveGeometry } from "three/addons/utils/BufferGeometryUtils.js";
import { fetchModel } from "./model.ts";
import { flatten } from "./flatten.ts";

type P = [number, number][];
/** Wear and grain, painted once. Plates carry their centimetre positions as texture coordinates, so the grain keeps its scale on every gun. */
function grain(streaky: boolean, scale: number) {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < (streaky ? 420 : 900); i++) { const v = 150 + Math.random() * 105, x = Math.random() * 256, y = Math.random() * 256; g.strokeStyle = `rgba(${v},${v},${v},${streaky ? 0.35 : 0.22})`; g.lineWidth = streaky ? 0.6 + Math.random() * 2 : 0.5 + Math.random() * 0.8; g.beginPath(); g.moveTo(x, y); if (streaky) g.bezierCurveTo(x + 60, y + Math.random() * 8 - 4, x + 130, y + Math.random() * 10 - 5, x + 200, y); else g.lineTo(x + Math.random() * 26 - 13, y + Math.random() * 7 - 3.5); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / scale, 1 / scale); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const scratched = typeof document === "undefined" ? null : grain(false, 9), figured = typeof document === "undefined" ? null : grain(true, 14);
const metal = (c: number, rough = 0.42, m = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: m, map: scratched, roughnessMap: scratched });
const steel = metal(0x4a4d50), black = metal(0x1f2123, 0.55, 0.45), worn = metal(0x7d8083, 0.32, 0.85), nickel = metal(0xa9a69c, 0.25, 0.9);
const wood = new THREE.MeshStandardMaterial({ color: 0x5a3d29, roughness: 0.62, map: figured }), rubber = new THREE.MeshStandardMaterial({ color: 0x191a1a, roughness: 0.95 }), brass = metal(0xb98b3e, 0.35, 0.8), shellRed = new THREE.MeshStandardMaterial({ color: 0x8f2f24, roughness: 0.6 });

/** A flat part cut from its side view, with softened edges that catch the light. */
function plate(points: P, wide: number, m: THREE.Material, bevel = 0.18) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.05, wide - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -Math.max(0.05, wide - bevel * 2) / 2); g.rotateY(Math.PI / 2); g.scale(0.01, 0.01, 0.01);
  return new THREE.Mesh(g, m);
}
const rect = (x0: number, y0: number, x1: number, y1: number): P => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** A tube along the barrel. */
function tube(x0: number, x1: number, y: number, r: number, m: THREE.Material, side = 0, r2 = r) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2 * 0.01, r * 0.01, (x1 - x0) * 0.01, 16), m); o.rotation.x = -Math.PI / 2; o.position.set(side * 0.01, y * 0.01, -((x0 + x1) / 2) * 0.01); return o;
}
const bore = (x: number, y: number, r: number, side = 0) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r * 0.01, 14), rubber); o.rotation.y = Math.PI; o.position.set(side * 0.01, y * 0.01, -(x + 0.05) * 0.01); return o; };
const ribs = (x0: number, x1: number, n: number, y0: number, y1: number, wide: number, m: THREE.Material) => Array.from({ length: n }, (_, i) => { const x = x0 + ((x1 - x0) * i) / (n - 1); return plate(rect(x, y0, x + 0.28, y1), wide, m, 0.05); });

/** Marks a barrel, so a shorter, longer or heavier one can replace it. `tip` marks whatever sits at its end. */
const B = (o: THREE.Mesh, x0: number) => { o.userData.barrel = x0; return o; };
const T = <O extends THREE.Object3D>(o: O) => { o.userData.tip = true; return o; };

export type Gun = { rail?: [number, number]; root: THREE.Group; slide?: THREE.Object3D; mag?: THREE.Object3D; pump?: THREE.Object3D; drum?: THREE.Object3D; hinge?: THREE.Object3D; muzzle: [number, number]; sight: number; front: [number, number] | null; long: boolean };
const kit = (parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g; };
const grip = (len: number, lean: number, wide: number, m: THREE.Material, deep = 4.4) => plate([[-2, 1.4], [deep - 2, 1.4], [deep - 2.6 - lean * 0.4, -len], [-2.8 - lean, -len]], wide, m, 0.45);
const guard = (x: number, y = 0.6) => { const o = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0028, 6, 16), black); o.rotation.y = Math.PI / 2; o.scale.set(1, 0.85, 1.25); o.position.set(0, (y - 1.1) * 0.01, -x * 0.01); return o; };
const trigger = (x: number, y = 0.3) => plate([[x, y + 1], [x + 0.6, y + 1], [x + 0.9, y - 1.2], [x + 0.4, y - 1.3]], 0.6, worn, 0.08);

const scopeParts = (y: number) => [tube(-2, 17, y, 1.25, black), tube(15, 20, y, 1.3, black, 0, 2.1), tube(-5.6, -1, y, 1.9, black, 0, 1.3), plate(rect(1.6, y - 2.6, 3, y - 0.6), 1.4, black, 0.1), plate(rect(11, y - 2.6, 12.4, y - 0.6), 1.4, black, 0.1)];

/** Plain stand-ins, drawn from their side view, for the moment before the real models arrive (or if they never do). */
const MAKE: Record<string, () => Gun> = {
  pistol() {
    const slide = kit([plate([[-3.2, 2], [12.4, 2], [12.4, 4.2], [11.8, 4.7], [-2.9, 4.7], [-3.4, 4]], 2.5, steel), ...ribs(-2.4, 0.4, 6, 2.3, 4.4, 2.62, black), plate(rect(11, 4.7, 11.7, 5.2), 0.4, worn, 0.05), plate(rect(-2.6, 4.7, -1.8, 5.25), 1.3, black, 0.05), T(bore(12.4, 3.4, 0.5)), B(tube(8, 12.3, 3.4, 0.85, black), 8)]);
    const mag = plate([[-1.7, 0], [1.8, 0], [0.6, -8.6], [-2.9, -8.6]], 1.7, black);
    return { root: kit([slide, mag, plate([[-3, 0.8], [11.4, 0.8], [11.4, 2], [-3.4, 2]], 2.2, black), grip(8.4, 1.2, 2.7, rubber), guard(3.8), trigger(3)]), slide, mag, muzzle: [13, 3.4], sight: 5.3, front: null, long: false };
  },
  revolver() {
    const cyl = new THREE.Group(), y = 3; cyl.position.set(0, y * 0.01, -0.045);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.042, 18), steel); body.rotation.x = Math.PI / 2; cyl.add(body);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.022, 3, 6), black); f.rotation.x = Math.PI / 2; f.position.set(Math.cos(a) * 0.0205, Math.sin(a) * 0.0205, -0.006); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.003, 10), brass); c.rotation.x = Math.PI / 2; c.position.set(Math.cos(a + 0.5) * 0.0125, Math.sin(a + 0.5) * 0.0125, 0.0222); cyl.add(f, c); }
    return { root: kit([cyl, plate([[-2.4, 0.6], [7.8, 0.6], [8.4, 2], [8.4, 5.6], [7.4, 6], [-1, 6], [-3, 4]], 1.1, steel), B(tube(7.6, 22, 4.5, 1, steel), 7.6), tube(8, 14.5, 2.5, 0.62, steel), plate(rect(8, 5.3, 16, 5.9), 0.7, steel, 0.08), T(plate([[20, 5.5], [21.6, 5.9], [21.4, 7], [20.9, 7]], 0.35, brass, 0.04)), plate([[-3.6, 4.2], [-2.2, 4.4], [-2.4, 7], [-4.2, 6.6]], 0.7, black, 0.08), plate([[-2.6, 1.6], [1.6, 1.6], [0.4, -3], [0.4, -8.4], [-4.8, -8.8], [-4.4, -4]], 2.9, wood, 0.6), guard(3.6), trigger(3), T(bore(22, 4.5, 0.62))]), rail: [2, 6], drum: cyl, muzzle: [22.8, 4.5], sight: 7, front: null, long: false };
  },
  smg() {
    const mag = plate([[11.5, 1], [14.7, 1], [14.7, -14.5], [11.9, -14.5]], 1.7, black), slide = plate(rect(3, 5.6, 5, 6.5), 1.2, worn, 0.1); slide.position.x = 0.016;
    return { root: kit([plate([[-6, 1], [17, 1], [17, 6], [15.6, 6.8], [-5, 6.8], [-6, 5.6]], 3.4, steel), B(tube(17, 26.5, 4, 1.5, black), 17), T(tube(26.5, 28.5, 4, 1.8, black)), ...ribs(18.4, 24.6, 5, 2.4, 5.6, 3.3, rubber), mag, slide, plate([[-6, 5], [-24, 4.4], [-24, 5.4], [-6, 6.2]], 0.8, steel, 0.12), plate([[-22.6, 5.6], [-24.6, 5.6], [-25, -5], [-23, -5]], 2.2, steel, 0.2), grip(8.6, 1.4, 2.8, rubber), guard(4.2), trigger(3.4), plate([[15, 6.6], [16.2, 6.6], [15.9, 8.6], [15.3, 8.6]], 0.5, black, 0.05), plate(rect(-3.6, 6.8, -2.6, 8.4), 1.6, black, 0.08), T(bore(28.5, 4, 0.7))]), rail: [5, 6.8], mag, slide, muzzle: [29.4, 4], sight: 8.5, front: [18, 0], long: true };
  },
  double() {
    const barrels = kit([B(tube(0, 40, 0, 1.25, steel, -1.25), 0), B(tube(0, 40, 0, 1.25, steel, 1.25), 0), plate(rect(0, 0.6, 28, 1.3), 0.7, black, 0.06), T(tube(39, 39.5, 1.6, 0.3, brass)), plate([[2, -1], [22, -1], [20, -3.6], [2, -3.2]], 3.6, wood, 0.5), T(bore(40, 0, 0.92, -1.25)), T(bore(40, 0, 0.92, 1.25)), ...[-1.25, 1.25].map((s) => tube(-0.2, 0.2, 0, 0.95, brass, s))]);
    const hinge = new THREE.Group(); hinge.add(barrels); hinge.position.set(0, 0.044, -0.08);
    return { root: kit([hinge, plate([[-3.4, 0.4], [7.8, 0.4], [7.8, 5.6], [0, 6], [-3.4, 4.6]], 4.2, nickel, 0.3), plate([[-1, 6], [-3.4, 6.8], [-3.6, 5.6], [-1.6, 5]], 0.7, black, 0.08), plate([[-3, 4.6], [-3, 0.4], [-10, -4], [-27, -8], [-28, 2.6], [-14, 2.8]], 3.6, wood, 0.6), guard(3.4), trigger(2.4), trigger(4)]), rail: [4, 6], hinge, muzzle: [48.6, 4.4], sight: 6.3, front: [20, 1], long: true };
  },
  rifle() {
    const mag = plate([[10, 0.5], [15.6, 0.5], [17.6, -7], [20.4, -13.6], [15, -15.4], [12, -8]], 2.1, black, 0.25), slide = plate(rect(9, 4.4, 11.4, 5.2), 1.4, worn, 0.1); slide.position.x = 0.017;
    return { root: kit([plate([[-4, 0.6], [18.6, 0.6], [18.6, 6.2], [15, 6.8], [-3, 6.8], [-4.4, 5]], 3.3, steel), mag, slide, plate([[18.6, 1], [37, 1.8], [37, 5.8], [18.6, 6]], 3.8, wood, 0.5), tube(22, 38, 6.6, 0.9, black), B(tube(37, 56, 4, 0.8, black), 37), T(tube(54, 58.4, 4, 1.2, black)), T(plate([[48, 4.6], [50.2, 4.6], [49.4, 8.8], [48.8, 8.8]], 0.6, black, 0.06)), plate([[14, 6.8], [17.6, 6.8], [16.4, 8.4], [14.4, 8]], 1.4, black, 0.1), plate([[-4, 5], [-4, 0.8], [-12, -1], [-29, -6], [-30, 4.4], [-14, 4.4]], 3.2, wood, 0.55), grip(8.4, 2.2, 2.8, wood), guard(4.6), trigger(3.8), T(bore(58.4, 4, 0.55))]), rail: [6, 6.8], mag, slide, muzzle: [59.6, 4], sight: 8.8, front: [28, 0.4], long: true };
  },
};
const RED = new THREE.MeshBasicMaterial({ color: 0xff3a22, toneMapped: false }), pane = new THREE.MeshStandardMaterial({ color: 0x9fc3c8, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false });
const hoop = (r: number, thick: number, x: number, y: number) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r * 0.01, thick * 0.01, 8, 24), black); o.position.set(0, y * 0.01, -x * 0.01); return o; };
const disc = (r: number, x: number, y: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r * 0.01, 20), m); o.position.set(0, y * 0.01, -x * 0.01); return o; };
/** Bolts the chosen parts on. `parts` is "optic,grip,barrel,muzzle" with gaps for whatever is stock. */
function dress(kind: string, g: Gun, parts: string) {
  const [optic, hold, barrel, tip] = parts.split(","), at = (x: number, y: number, z = 0) => [z * 0.01, y * 0.01, -x * 0.01] as const;
  const stretch = barrel === "short" ? 0.72 : barrel === "long" ? 1.2 : 1; let end = 0, tall = 0;
  g.root.traverse((o) => { const x0 = o.userData.barrel; if (x0 === undefined) return; const len = (o as THREE.Mesh<THREE.CylinderGeometry>).geometry.parameters.height * 100, d = len * (stretch - 1); end = d; tall = Math.max(tall, 1); o.scale.set(barrel === "heavy" ? 1.32 : 1, stretch, barrel === "heavy" ? 1.32 : 1); o.position.z -= (d / 2) * 0.01; });
  if (real.has(kind) && barrel === "long") { const [mx, my] = g.muzzle; end = 9; g.root.add(tube(mx - 1, mx + 9, my, kind === "double" ? 1.9 : 0.85, black)); }
  if (end) { g.root.traverse((o) => { if (o.userData.tip) o.position.z -= end * 0.01; }); g.muzzle = [g.muzzle[0] + end, g.muzzle[1]]; }
  const [rx, ry] = g.rail ?? [1.5, g.sight - 0.4], base = plate(rect(rx - 1.6, ry - 0.3, rx + 3.4, ry + 0.5), 1.6, black, 0.1);
  if (optic) { g.root.traverse((o) => { if (o.name === "scope") o.visible = false; }); }
  if (optic === "dot") { const y = ry + 2.3; g.root.add(base, hoop(1.45, 0.24, rx + 1.6, y), disc(1.4, rx + 1.6, y, pane), disc(0.09, rx + 1.7, y, RED)); g.sight = y; }
  if (optic === "holo") { const y = ry + 2.5, o = plate(rect(rx - 2, ry, rx + 4, ry + 1), 3.2, black, 0.2); g.root.add(o, ...[-1.75, 1.75].map((z) => { const w = plate(rect(rx + 1.4, ry + 0.8, rx + 2.6, ry + 4.4), 0.3, black, 0.06); w.position.x += z * 0.01; return w; }), plate(rect(rx + 1.4, ry + 4.2, rx + 2.6, ry + 4.5), 3.6, black, 0.06), hoop(0.62, 0.035, rx + 2, y), disc(0.07, rx + 2, y, RED)); (g.root.children.at(-2) as THREE.Mesh).material = RED; g.sight = y; }
  if (optic === "scope") { const o = kit(scopeParts(ry + 2.4)); o.position.z = -(rx - 5) * 0.01; g.root.add(o); g.sight = ry + 2.4; }
  const [gx, gy] = g.front ?? [8, 1], small = g.front ? 1 : 0.6, under = (o: THREE.Object3D) => { o.scale.multiplyScalar(small); o.position.set(...at(gx, gy)); g.root.add(o); };
  if (hold === "vertical") under(plate([[-1.2, 0.6], [1.4, 0.6], [1.7, -7.4], [-1.1, -7.4]], 2.3, rubber, 0.4)); if (hold === "angled") under(plate([[-3.6, 0.6], [4, 0.6], [3.4, -0.6], [-2.6, -4.2]], 2.4, rubber, 0.4)); if (hold === "light") under(plate([[-1.6, 0.6], [1.8, 0.6], [1, -2.6], [-1, -2.6]], 1.6, worn, 0.3));
  const [mx, my] = g.muzzle, sides = kind === "double" ? [-1.25, 1.25] : [0], r = kind === "double" ? 1.2 : 1.55;
  for (const z of sides) {
    if (tip === "quiet") g.root.add(tube(mx - 1.6, mx + 12, my, r, black, z), bore(mx + 12, my, 0.6, z));
    if (tip === "comp") g.root.add(tube(mx - 1.6, mx + 4, my, r * 0.95, steel, z), ...[0, 1.3, 2.6].map((d) => { const o = plate(rect(mx + d, my + r * 0.7, mx + d + 0.6, my + r + 0.12), r * 1.2, rubber, 0.03); o.position.x += z * 0.01; return o; }), bore(mx + 4, my, 0.7, z));
    if (tip === "brake") g.root.add(...[0, 1.7, 3.4].map((d) => { const o = plate(rect(mx - 1.4 + d, my - r, mx - 0.4 + d, my + r), r * 2.5, steel, 0.12); o.position.x += z * 0.01; return o; }), tube(mx - 1.6, mx + 3.4, my, r * 0.7, black, z), bore(mx + 3.4, my, 0.6, z));
  }
  if (tip) g.muzzle = [mx + (tip === "quiet" ? 12.5 : 4.2), my];
  return g;
}
// ---- the real models. Where things are on each, in the same centimetres from the grip
const SPOTS: Record<string, Pick<Gun, "muzzle" | "sight" | "front" | "long" | "rail">> = {
  pistol: { muzzle: [16.5, 2.8], sight: 5.2, front: null, long: false, rail: [4, 4.4] }, revolver: { muzzle: [22.6, 3.7], sight: 6.1, front: null, long: false, rail: [8, 5.2] },
  compact: { muzzle: [37.9, 6.3], sight: 12.2, front: [20, 2.9], long: true, rail: [10, 10.6] }, smg: { muzzle: [43, 6.4], sight: 14.6, front: [23, 4], long: true, rail: [12, 14] },
  double: { muzzle: [81, 6.2], sight: 8.4, front: [28, 1.5], long: true, rail: [6, 7.2] }, rifle: { muzzle: [81.5, 7.9], sight: 15.4, front: [31, 4.6], long: true, rail: [6, 10.8] },
  drum: { muzzle: [70.6, 7.1], sight: 16.8, front: [35, 2.1], long: true, rail: [6, 16.4] }, lmg: { muzzle: [68.8, 9.5], sight: 16, front: [44, 4.6], long: true, rail: [22, 14.4] },
};
const real = new Map<string, { near: THREE.Object3D; far: THREE.Object3D }>();
/** Goes up when the models arrive, so whoever is showing a stand-in knows to swap it. */
export let gunsIn = 0;
export async function loadGuns() {
  const g = await fetchModel("guns"), names = (g.parser.json.nodes as { name: string }[]).map((n) => n.name), dull = new Map<THREE.Material, THREE.Material>();
  await Promise.all(names.map(async (name, i) => {
    const o = (await g.parser.getDependency("node", i)) as THREE.Object3D, [key, far] = name.split(":"); o.position.set(0, 0, 0);
    o.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh) return; deinterleaveGeometry(m.geometry); if (!far) return;
      // Nothing in the building is mirrored in metal out there, so it would look black: the copies are painted rather than polished
      let d = dull.get(m.material as THREE.Material); if (!d) { const c = (m.material as THREE.MeshStandardMaterial).clone(); c.metalness *= 0.3; dull.set(m.material as THREE.Material, (d = c)); } m.material = d; });
    const e = real.get(key) ?? { near: o, far: o }; e[far ? "far" : "near"] = o; real.set(key, e);
  }));
  drawn.clear(); flat.clear(); gunsIn++;
}
const make = (kind: string, far: boolean): Gun => { const r = real.get(kind), s = SPOTS[kind]; if (!r || !s) return (MAKE[kind] ?? (kind === "compact" ? MAKE.smg : MAKE.rifle))(); const root = new THREE.Group(); root.add((far ? r.far : r.near).clone()); return { ...s, root }; };
/** A gun with its parts. The same one is kept and reused, since only one place holds the original at a time. */
const drawn = new Map<string, Gun>();
export function gun(kind: string, parts = "", far = false): Gun {
  const k = `${kind}|${parts}|${far}`; let g = drawn.get(k); if (!g) { g = make(kind, far); if (parts.replace(/,/g, "")) dress(kind, g, parts); drawn.set(k, g); }
  return g;
}
const flat = new Map<string, THREE.Group>();
/** A light copy for tables, floors and other people. fine: the detailed one, for looking at closely. */
export const gunCopy = (kind: string, parts = "", fine = false) => { const k = `${kind}|${parts}|${fine}`; let g = flat.get(k); if (!g) { const c = gun(kind, parts, !fine).root.clone(); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); g = flatten(c); flat.set(k, g); } return g.clone(); };

// ---- hands and how a gun behaves in them

const glove = new THREE.MeshStandardMaterial({ color: 0x4a443b, roughness: 0.95 }), cloth = new THREE.MeshStandardMaterial({ color: 0x2f3a38, roughness: 1 });
/** A gloved fist wrapped around something upright. side: 1 for the right hand. */
export function fist(side: number, across = false) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0118, 0.036, 3, 8), glove); if (across) { f.rotation.z = Math.PI / 2 - 0.2; f.position.set(-side * 0.006, 0.0, -0.034 + i * 0.022); } else { f.rotation.z = Math.PI / 2; f.position.set(side * 0.005, -0.012 - i * 0.0185, -0.024 + i * 0.004); f.rotation.y = side * 0.25; } g.add(f); }
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.045, 4, 10), glove); if (across) { palm.rotation.x = Math.PI / 2; palm.position.set(side * 0.018, -0.018, 0); } else { palm.rotation.x = 0.25; palm.position.set(side * 0.014, -0.04, 0.018); }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.036, 3, 8), glove); thumb.rotation.x = Math.PI / 2 - 0.2; thumb.position.set(-side * 0.02, 0.006, -0.006);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.4, 12), cloth); arm.rotation.set(1.2, 0, side * 0.35); arm.position.set(side * 0.085, across ? -0.12 : -0.13, across ? 0.17 : 0.2);
  g.add(palm, thumb, arm); return g;
}

export type Pose = { kind: string; parts: string; aiming: boolean; sprint: boolean; reload: number; each: boolean; dt: number; bobX: number; bobY: number; turnX: number; turnY: number; narrow: number; fall: number; busy: boolean };
/** Your own arms. Springs do the work: every push settles by itself, so shots, turns and landings all blend. */
export function arms(front: THREE.Object3D) {
  const root = new THREE.Group(), hold = new THREE.Group(), right = fist(1), left = fist(-1, true); root.add(hold, right, left); front.add(root); root.visible = false;
  const blast = new THREE.Group(), fire = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const [r, l] of [[0, 0.11], [1.05, 0.075], [2.1, 0.09]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.045, l), fire); p.rotation.set(-Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(p); p.position.z = -l / 2; h.rotation.z = r; blast.add(h); }
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.026, 7), fire); blast.add(star); blast.visible = false; root.add(blast);
  let shown = "", build = "", key = "", swap = 1, aim = 0, back = 0, backV = 0, up = 0, upV = 0, twist = 0, twistV = 0, lagX = 0, lagY = 0, run = 0, lit = 0, cycle = 0, drum = 0;
  const spring = (x: number, v: number, stiff: number, damp: number, dt: number): [number, number] => { v += (-stiff * x - damp * v) * dt; return [x + v * dt, v]; };
  return {
    root, get aim() { return aim; },
    /** Where the shot leaves the gun, in camera space. */
    muzzle: () => { const g = gun(shown || "pistol", build); return new THREE.Vector3(root.position.x, root.position.y + g.muzzle[1] * 0.01, root.position.z - g.muzzle[0] * 0.01); },
    shoot(kick: number) { backV += 1.1 + kick * 14; upV += 1.6 + kick * 42; twistV += (Math.random() - 0.5) * (2 + kick * 40); lit = 0.05; cycle = 1; drum += Math.PI / 3; blast.rotation.z = Math.random() * 3; blast.scale.setScalar(0.8 + kick * 7 + Math.random() * 0.3); },
    dry() { upV -= 0.5; },
    pose(p: Pose) {
      const dt = Math.min(p.dt, 0.033); const want = `${p.kind}|${p.parts}|${gunsIn}`; if (want !== key) { swap = Math.max(0, swap - dt * 7); if (swap === 0 || !shown) { hold.clear(); key = want; shown = p.kind; build = p.parts; if (shown) hold.add(gun(shown, build).root); } } else swap = Math.min(1, swap + dt * 5);
      root.visible = !!shown; if (!shown) return; const g = gun(shown, build), w = g.long;
      const ease = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-dt * k));
      aim = ease(aim, p.aiming && !p.reload && swap > 0.9 ? 1 : 0, 14); run = ease(run, p.sprint && !p.aiming && !p.reload ? 1 : 0, 9);
      [back, backV] = spring(back, backV, 320, 24, dt); [up, upV] = spring(up, upV, 230, 19, dt); [twist, twistV] = spring(twist, twistV, 200, 17, dt);
      lagX = ease(lagX, Math.max(-0.05, Math.min(0.05, p.turnX * 0.9)), 11); lagY = ease(lagY, Math.max(-0.04, Math.min(0.04, p.turnY * 0.9)), 11);
      const still = 1 - aim * 0.85, r = p.reload / 100, dip = p.reload || p.busy ? (p.busy ? 1 : p.each ? 0.75 : Math.min(1, r * 6, (1 - r) * 6)) : 0, down = (1 - swap) * 0.22 + run * 0.035 + (p.busy ? 0.12 : 0);
      const hx = (w ? 0.125 : 0.145) * p.narrow, hy = w ? -0.155 : -0.15, hz = w ? -0.23 : -0.35;
      root.position.set(hx * (1 - aim) + (p.bobX + lagX) * still, (hy * (1 - aim) - g.sight * 0.01 * aim) - (p.bobY - p.fall * 0.05) * still - down - dip * 0.03 + lagY * still, hz * (1 - aim) + (w ? -0.13 : -0.31) * aim + Math.max(-0.01, back * 0.06));
      root.rotation.set(up * 0.12 * (1 - aim * 0.55) - (1 - swap) * 0.7 - run * (w ? 0.28 : 0.4) + dip * (w ? 0.12 : 0.3), 0.045 * (1 - aim) + run * (w ? 0.75 : 0.2) + lagX * 1.6 * still, twist * 0.06 + dip * (w ? 0.35 : 0.42) + lagX * 1.5 * still, "YXZ");
      // Moving parts
      cycle = Math.max(0, cycle - dt * (g.pump ? 1.9 : 11)); const rack = Math.sin(Math.min(1, cycle) * Math.PI);
      if (g.slide) g.slide.position.z = 0.03 * rack;
      if (g.pump) g.pump.position.z = 0.085 * Math.max(0, Math.sin(Math.min(1, Math.max(0, 1.15 - cycle)) * Math.PI)) * (cycle > 0 ? 1 : 0) + (p.reload && p.each ? 0.004 * Math.sin(r * 6.28) : 0);
      if (g.drum) { g.drum.rotation.z += (drum - g.drum.rotation.z) * Math.min(1, dt * 22); g.drum.position.x = -0.032 * dip * (p.reload ? 1 : 0); }
      if (g.hinge) g.hinge.rotation.x = -0.75 * (p.reload ? dip : 0);
      const out = p.reload && g.mag ? (r < 0.4 ? Math.min(1, Math.max(0, r - 0.12) * 5) : Math.max(0, 1 - (r - 0.45) * 4)) : 0; if (g.mag) { g.mag.position.y = -0.2 * out; g.mag.visible = out < 0.95; }
      // Hands follow what they hold: the left one leaves for the magazine or the next shell
      right.position.set(0, 0, 0); left.visible = w || !!p.reload; const f = g.front ?? [3, -9], reachDown = p.reload ? (p.each ? 0.5 + 0.5 * Math.sin(r * 6.28) : out) : 0;
      left.position.set(-0.004, f[1] * 0.01 - 0.012 - reachDown * 0.14, -f[0] * 0.01 + (g.pump && !p.reload ? g.pump.position.z : 0) + reachDown * 0.1);
      blast.position.set(0, g.muzzle[1] * 0.01, -g.muzzle[0] * 0.01); lit -= dt; blast.visible = lit > 0;
    },
  };
}
export { shellRed };
