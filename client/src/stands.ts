// What Zombies puts in the building: guns on the wall, perk machines, the mystery box, the power switch, the upgrade bench and the boards.
import * as THREE from "three";
import type { World } from "../../shared/world.ts";
import type { Match } from "../../shared/state.ts";
import { WEAPONS } from "../../shared/items.ts";
import { BOOSTS, PERKS, ZOMBIES } from "../../shared/tuning.ts";
import { flatten } from "./flatten.ts";
import { gunCopy } from "./guns.ts";

const FONT = "'DIN Alternate', 'Bahnschrift', 'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif", cash = (n: number) => `$${n.toLocaleString("en-US")}`;
const paint = (color: THREE.ColorRepresentation, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const wood = paint(0x5c4a38, 0.9), pale = paint(0x8a7355, 0.95), steel = paint(0x5d6062, 0.45, 0.5), dark = paint(0x25272a, 0.6);
/** Small drawings for the perks and power-ups, in a box from -50 to 50. Also used on the screen by hud.ts. */
export const DRAW: Record<string, (g: CanvasRenderingContext2D) => void> = (() => {
  const line = (g: CanvasRenderingContext2D, ...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }, ring = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
  return {
    blood: (g) => { g.beginPath(); g.moveTo(0, -40); g.bezierCurveTo(46, 6, 30, 40, 0, 40); g.bezierCurveTo(-30, 40, -46, 6, 0, -40); g.stroke(); line(g, -14, 12, 14, 12); line(g, 0, -2, 0, 26); },
    hands: (g) => { g.beginPath(); g.arc(0, 4, 32, -0.6, 4.4); g.stroke(); line(g, 26, -34, 28, -14, 8, -16); line(g, 0, 4, 0, -14); line(g, 0, 4, 12, 10); },
    feet: (g) => { line(g, -36, -28, -8, 0, -36, 28); line(g, 0, -28, 28, 0, 0, 28); }, wind: (g) => { line(g, 0, 40, 0, -34); line(g, -24, -10, 0, -36, 24, -10); line(g, -34, 40, 34, 40); }, trigger: (g) => { ring(g, 0, 0, 26); line(g, 0, -42, 0, -14); line(g, 0, 14, 0, 42); line(g, -42, 0, -14, 0); line(g, 14, 0, 42, 0); },
    ammo: (g) => { for (const x of [-24, 0, 24]) { line(g, x - 8, 34, x - 8, -14, x, -34, x + 8, -14, x + 8, 34, x - 8, 34); } }, double: (g) => { g.font = `700 62px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("x2", 0, 4); }, one: (g) => { ring(g, 0, -8, 28); line(g, -12, 20, -12, 38, 12, 38, 12, 20); ring(g, -11, -8, 5); ring(g, 11, -8, 5); }, clear: (g) => { for (let a = 0; a < 8; a++) line(g, Math.cos(a * 0.785) * 14, Math.sin(a * 0.785) * 14, Math.cos(a * 0.785) * 40, Math.sin(a * 0.785) * 40); }, boards: (g) => { for (const y of [-26, 0, 26]) g.strokeRect(-38, y - 8, 76, 16); },
  };
})();
/** Those as a picture. */
export function badge(kind: string, tint: string, px = 64) { const c = document.createElement("canvas"); c.width = c.height = px; const g = c.getContext("2d")!; g.scale(px / 128, px / 128); g.fillStyle = tint; g.beginPath(); g.roundRect(6, 6, 116, 116, 22); g.fill(); g.translate(64, 64); g.strokeStyle = g.fillStyle = "#fff"; g.lineWidth = 9; g.lineCap = g.lineJoin = "round"; DRAW[kind]?.(g); return c; }
/** A power-up on the floor: its badge on both sides of a small slab that turns. */
export const pickups = () => Object.fromEntries(Object.entries(BOOSTS).map(([k, { tint }]) => [`boost:${k}`, () => { const t = new THREE.CanvasTexture(badge(k, tint, 128)); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: t, transparent: true }); for (const s of [0, Math.PI]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), m); o.rotation.y = s; o.position.y = 0.55; g.add(o); } return g; }]));

export function stands(w: World) {
  const root = new THREE.Group(), h = w.def.horde; if (!h) return { root, update(_m: Match | null, _dt: number, _now: number) {} };
  // One sheet for every label
  const CELL = 512, ROW = 176, words: [string, string, string, string?][] = [...h.guns.map((g): [string, string, string] => [WEAPONS[g.kind].name, cash(g.cost), "#26241f"]), ...h.perks.map((p): [string, string, string, string] => [PERKS[p.kind].name, cash(PERKS[p.kind].cost), `#${new THREE.Color(PERKS[p.kind].tint).multiplyScalar(0.3).getHexString()}`, p.kind]), ["Mystery box", cash(ZOMBIES.box), "#3d2f57"], ["Main power", "Pull to turn on", "#4d2a22"], ["Upgrade bench", cash(ZOMBIES.forge), "#2f4450"], ["Ammo", cash(ZOMBIES.refill), "#33401f"]];
  const c = document.createElement("canvas"); c.width = CELL * 4; c.height = Math.ceil(words.length / 4) * ROW; const g = c.getContext("2d")!;
  words.forEach(([name, sub, back, pic], i) => { g.save(); g.translate((i % 4) * CELL, Math.floor(i / 4) * ROW); g.fillStyle = back; g.fillRect(0, 0, CELL, ROW); g.strokeStyle = "#efe9d855"; g.lineWidth = 4; g.strokeRect(10, 10, CELL - 20, ROW - 20); g.fillStyle = "#f3eddc"; g.textBaseline = "middle"; g.textAlign = pic ? "left" : "center"; const x = pic ? 170 : CELL / 2, wide = pic ? 320 : CELL - 50; g.font = `600 58px ${FONT}`; g.fillText(name, x, 66, wide); g.font = `500 46px ${FONT}`; g.fillStyle = "#e9c768"; g.fillText(sub, x, 124, wide); if (pic) { g.translate(90, ROW / 2); g.strokeStyle = g.fillStyle = "#f3eddc"; g.lineWidth = 9; g.lineCap = g.lineJoin = "round"; DRAW[pic](g); } g.restore(); });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const sheet = (glow: number) => new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow }), faint = sheet(0.07), powered = sheet(0.05);
  const label = (n: number, wide: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const q = new THREE.PlaneGeometry(wide, (wide * ROW) / CELL), u = q.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, ((n % 4) + u.getX(i)) / 4, 1 - (Math.floor(n / 4) + 1 - u.getY(i)) * (ROW / c.height)); const o = new THREE.Mesh(q, m); o.position.set(x, y, z); return o; };
  const stand = (f: { at: readonly number[]; yaw: number }, ...parts: THREE.Object3D[]) => { const o = new THREE.Group(); o.add(...parts); const s = flatten(o); s.position.set(f.at[0], f.at[1], f.at[2]); s.rotation.y = f.yaw; root.add(s); return s; };
  const side = (kind: string) => { const o = new THREE.Group(), a = gunCopy(kind, ""); a.rotation.y = Math.PI / 2; o.add(a); return o; };
  const G = h.guns.length, P = h.perks.length;
  h.guns.forEach((f, n) => { const gun = side(f.kind); gun.position.set(0, 0.62, 0.09); stand(f, box(1.25, 0.5, 0.04, wood, 0, 0.62, 0.02), box(1.31, 0.05, 0.06, dark, 0, 0.885, 0.03), box(1.31, 0.05, 0.06, dark, 0, 0.355, 0.03), box(0.03, 0.12, 0.1, steel, -0.2, 0.58, 0.06), box(0.03, 0.12, 0.1, steel, 0.22, 0.58, 0.06), label(n, 0.86, faint, 0, 0.18, 0.03), box(0.9, 0.33, 0.02, dark, 0, 0.18, 0.012), gun); });
  h.perks.forEach((f, n) => { const body = paint(PERKS[f.kind].tint, 0.45, 0.25); stand(f, box(1, 1.95, 0.72, body, 0, 1.0, -0.02), box(1.02, 0.1, 0.76, dark, 0, 0.05, 0), box(1.04, 0.07, 0.78, steel, 0, 2.01, 0), box(0.86, 0.78, 0.03, dark, 0, 0.98, 0.35), box(0.3, 0.16, 0.05, dark, 0, 0.36, 0.35), label(G + n, 0.92, powered, 0, 1.68, 0.345), ...[0, 1, 2, 3].map((i) => box(0.12, 0.3, 0.02, body, -0.3 + i * 0.2, 1.1, 0.37)), box(0.78, 0.03, 0.03, steel, 0, 0.9, 0.38)); });
  // The mystery box stands in one place at a time; the other places only have an empty pallet
  h.boxes.forEach((f) => stand(f, ...[-0.3, 0, 0.3].map((z) => box(1.7, 0.03, 0.2, pale, 0, 0.13, z)), ...[-0.7, 0, 0.7].map((x) => box(0.1, 0.11, 0.8, wood, x, 0.055, 0))));
  const violet = paint(0x4b3a6b, 0.7), chest = new THREE.Group(), lid = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: 0xb79bff }), shine = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.6), glow); shine.rotation.x = -Math.PI / 2; shine.position.y = 0.68;
  { const o = new THREE.Group(); o.add(box(1.6, 0.52, 0.04, violet, 0, 0.42, 0.36), box(1.6, 0.52, 0.04, violet, 0, 0.42, -0.36), box(0.04, 0.52, 0.72, violet, -0.78, 0.42, 0), box(0.04, 0.52, 0.72, violet, 0.78, 0.42, 0), box(1.6, 0.04, 0.72, dark, 0, 0.18, 0), ...[-0.55, 0.55].map((x) => box(0.09, 0.54, 0.79, steel, x, 0.42, 0)), label(G + P, 0.74, faint, 0, 0.42, 0.405)); chest.add(flatten(o)); const l = new THREE.Group(); l.add(box(1.64, 0.1, 0.8, violet, 0, 0.05, 0.38), ...[-0.55, 0.55].map((x) => box(0.09, 0.12, 0.82, steel, x, 0.055, 0.38))); lid.add(flatten(l)); lid.position.set(0, 0.69, -0.38); chest.add(lid, shine); root.add(chest); }
  const guns = new Map(Object.keys(WEAPONS).map((k) => { const o = flatten(side(k)); o.visible = false; chest.add(o); return [k, o]; })), order = [...guns.keys()];
  const lamp = new THREE.MeshBasicMaterial({ color: 0x3a0d08 }), arm = new THREE.Group(), sw = stand(h.power, box(0.7, 0.8, 0.16, steel, 0, 0.62, 0.08), box(0.58, 0.68, 0.02, dark, 0, 0.62, 0.165), label(G + P + 1, 0.86, faint, 0, 0.1, 0.03)); arm.add(box(0.06, 0.34, 0.06, paint(0xb33426), 0, 0.17, 0)); arm.position.set(0, 0.6, 0.2); { const l = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), lamp); l.position.set(0.2, 0.88, 0.19); sw.add(arm, l); }
  const hot = new THREE.MeshBasicMaterial({ color: 0x1a2a30 }); stand(h.forge, box(1.9, 0.09, 0.9, steel, 0, 0.88, 0), ...[-0.85, 0.85].flatMap((x) => [-0.36, 0.36].map((z) => box(0.09, 0.85, 0.09, dark, x, 0.43, z))), box(1.7, 0.05, 0.7, dark, 0, 0.3, 0), box(0.12, 0.62, 0.12, dark, -0.4, 1.22, -0.25), box(0.12, 0.62, 0.12, dark, 0.4, 1.22, -0.25), box(0.95, 0.12, 0.2, steel, 0, 1.47, -0.2), box(0.22, 0.24, 0.16, dark, 0, 1.3, -0.12), box(0.5, 0.03, 0.4, hot, 0, 0.94, 0), label(G + P + 2, 0.95, powered, 0, 0.62, 0.42), box(1, 0.36, 0.02, dark, 0, 0.62, 0.405));
  // Ammo boxes: an army crate with its lid up and rounds standing in it
  const army = paint(0x4d5a35, 0.8), brass = paint(0xb08a3c, 0.35, 0.7);
  h.ammo.forEach((f) => { const lid = box(1, 0.04, 0.56, army, 0, 0.28, 0); const up = new THREE.Group(); up.add(lid); lid.position.set(0, 0, 0.28); up.position.set(0, 0.5, -0.28); up.rotation.x = -1.9; stand(f, box(1, 0.46, 0.03, army, 0, 0.27, 0.27), box(1, 0.46, 0.03, army, 0, 0.27, -0.27), box(0.03, 0.46, 0.56, army, -0.49, 0.27, 0), box(0.03, 0.46, 0.56, army, 0.49, 0.27, 0), box(0.96, 0.03, 0.52, dark, 0, 0.36, 0), box(1.04, 0.05, 0.6, dark, 0, 0.03, 0), ...Array.from({ length: 27 }, (_, i) => box(0.035, 0.13, 0.035, brass, -0.4 + (i % 9) * 0.1, 0.43, -0.16 + Math.floor(i / 9) * 0.16)), label(G + P + 3, 0.8, faint, 0, 0.27, 0.29), up); });
  // Six boards on each boarded doorway, drawn in one go
  const N = 6, each = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.23, 0.045), pale, h.holes.length * N), shown = new Float32Array(h.holes.length * N).fill(1), dummy = new THREE.Object3D(); each.castShadow = each.receiveShadow = true; each.frustumCulled = false; root.add(each); let first = true;
  const tone = new THREE.Color(); for (let i = 0; i < shown.length; i++) each.setColorAt(i, tone.setHSL(0.09, 0.28, 0.42 + ((i * 7) % 5) * 0.045));
  const place = (i: number) => { const d = w.def.doors[h.holes[Math.floor(i / N)]], n = i % N, k = shown[i], s = n % 2 ? 1 : -1, out = (1 - k) * 0.5; dummy.position.set(d.at[0] + (d.along === "z" ? s * (0.07 + out) : 0), d.at[1] + 0.24 + n * 0.37 - (1 - k) * (0.2 + n * 0.37), d.at[2] + (d.along === "x" ? s * (0.07 + out) : 0)); dummy.rotation.set(0, d.along === "x" ? 0 : Math.PI / 2, (((i * 13) % 7) - 3) * 0.045 + (1 - k) * s * 0.9); dummy.scale.set((d.w + 0.32) * (k > 0.02 ? 1 : 0), k > 0.02 ? 1 : 0, 1); dummy.updateMatrix(); each.setMatrixAt(i, dummy.matrix); };
  let kindNow = "", spin = 0, open = 0;
  return {
    root,
    update(m: Match | null, dt: number, now: number) {
      const on = m?.phase === "play" || m?.phase === "results" ? m : null; let moved = first;
      h.holes.forEach((door, d) => { const left = Math.ceil(((on?.doors[door]?.bar ?? 100) / 100) * N - 1e-6); for (let n = 0; n < N; n++) { const i = d * N + n, to = n < left ? 1 : 0; if (shown[i] === to) continue; shown[i] = first ? to : to ? Math.min(1, shown[i] + dt * 5) : Math.max(0, shown[i] - dt * 3.2); place(i); moved = true; } });
      if (first) for (let i = 0; i < shown.length; i++) place(i); first = false; if (moved) each.instanceMatrix.needsUpdate = true;
      const power = !!on?.power; powered.emissiveIntensity = power ? 0.6 : 0.05; lamp.color.set(power ? 0x7be08a : now % 1200 < 600 ? 0xffa63a : 0x3a0d08); arm.rotation.x = power ? 0.4 : 2.5; hot.color.set(power ? 0x7fd6ff : 0x1a2a30);
      const [where = "0", who = "", gun = ""] = (on?.box ?? "").split("|"), f = h.boxes[Number(where)] ?? h.boxes[0]; chest.position.set(f.at[0], f.at[1] + 0.02, f.at[2]); chest.rotation.y = f.yaw;
      open += ((who ? 1 : 0) - open) * Math.min(1, dt * 6); lid.rotation.x = -open * 1.75; shine.visible = open > 0.05; if (who && !gun) { if ((spin -= dt) <= 0) { spin = 0.12; kindNow = order[(order.indexOf(kindNow) + 1 + Math.floor(Math.random() * 3)) % order.length]; } } else kindNow = gun;
      for (const [k, o] of guns) { o.visible = !!who && k === kindNow; if (o.visible) o.position.set(0, 0.8 + open * 0.42 + Math.sin(now / 500) * 0.02, 0); }
    },
  };
}
