// The floor plans on the walls, each with a red arrow where it hangs: where you are, and which way you are looking.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { World } from "../../shared/world.ts";

const FONT = "'DIN Alternate', 'Bahnschrift', 'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif", WIDE = 1.75, TALL = 1.12, PX = 1400;
const frame = new THREE.MeshStandardMaterial({ color: 0x2b2a26, roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: 0xc8281c, roughness: 0.6, emissive: 0xc8281c, emissiveIntensity: 0.25 });
const EMPTY = new Set(["den", "shaft", "crawl"]);

export function plans(w: World) {
  const root = new THREE.Group(), list = w.def.props.filter((p) => p.kind === "plan"), rooms = w.def.rooms.filter((r) => !EMPTY.has(r.kind)), floors = [...new Set(rooms.filter((r) => r.kind !== "stairs").map((r) => Math.round(r.y * 2) / 2))].sort((a, b) => a - b); if (!list.length) return root;
  const X = [Math.min(...rooms.map((r) => r.area[0])), Math.max(...rooms.map((r) => r.area[1]))], Z = [Math.min(...rooms.map((r) => r.area[2])), Math.max(...rooms.map((r) => r.area[3]))], H = Math.round((PX * TALL) / WIDE), k = Math.min((PX - 80) / (X[1] - X[0]), (H - 170) / (Z[1] - Z[0])), ox = PX / 2 - (k * (X[0] + X[1])) / 2, oz = 110 + (H - 150) / 2 - (k * (Z[0] + Z[1])) / 2, u = (x: number) => ox + x * k, v = (z: number) => oz + z * k;
  for (const y of floors) {
    const here = list.filter((p) => Math.abs(p.at[1] - 1.1 - y) < 1.2); if (!here.length) continue;
    const c = document.createElement("canvas"); c.width = PX; c.height = H; const g = c.getContext("2d")!; g.fillStyle = "#cfc8b2"; g.fillRect(0, 0, PX, H); g.fillStyle = "#1f2a2c"; g.fillRect(0, 0, PX, 84); g.fillStyle = "#efe9d8"; g.textBaseline = "middle"; g.font = `600 50px ${FONT}`; g.textAlign = "left"; g.fillText(y < -0.5 ? "Lower floor" : y > 0.5 ? "Upper floor" : floors.length > 1 ? "Main floor" : "Floor plan", 34, 45);
    g.textAlign = "right"; g.fillText("You are here", PX - 34, 45); const at = PX - 60 - g.measureText("You are here").width; g.fillStyle = "#e0392b"; g.beginPath(); g.moveTo(at, 22); g.lineTo(at + 15, 62); g.lineTo(at, 53); g.lineTo(at - 15, 62); g.fill();
    const l = rooms.filter((r) => Math.abs(r.y - y) < 1.2), name = new Map<string, (typeof l)[number]>(), size = (r: (typeof l)[number]) => (r.area[1] - r.area[0]) * (r.area[3] - r.area[2]);
    for (const r of l) { const [x0, x1, z0, z1] = r.area; g.fillStyle = r.kind === "exit" || r.kind === "vault" ? "#b9cdb0" : r.kind === "stairs" ? "#a9b7c0" : ["corridor", "hall", "tunnel", "lifts", "lobby", "reception"].includes(r.kind) ? "#f1ecdc" : "#e0d9c3"; g.fillRect(u(x0), v(z0), (x1 - x0) * k, (z1 - z0) * k); g.strokeStyle = "#33413f"; g.lineWidth = 5; g.strokeRect(u(x0), v(z0), (x1 - x0) * k, (z1 - z0) * k); const was = name.get(r.name); if (!was || size(r) > size(was)) name.set(r.name, r); }
    // Gaps where the doors are
    g.fillStyle = "#f1ecdc"; for (const d of w.def.doors) if (Math.abs(d.at[1] - y) < 1.2 && d.lock !== "boards") { const a = Math.max(d.w, 1.6) * k, b = 11; if (d.along === "x") g.fillRect(u(d.at[0]) - a / 2, v(d.at[2]) - b / 2, a, b); else g.fillRect(u(d.at[0]) - b / 2, v(d.at[2]) - a / 2, b, a); }
    g.fillStyle = "#1c2322"; g.textAlign = "center"; for (const r of name.values()) {
      const [x0, x1, z0, z1] = r.area, wide = (x1 - x0) * k - 10, tall = (z1 - z0) * k - 8, up = tall > wide * 1.6, room = up ? tall : wide, high = up ? wide : tall, words = r.name.split(" "), lines = words.length > 1 && high > 54 && !up ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [r.name];
      let px = Math.min(30, (high / lines.length) * 0.8); g.font = `600 ${px}px ${FONT}`; const need = Math.max(...lines.map((t) => g.measureText(t).width)); if (need > room) px *= room / need; if (px < 11) continue; g.font = `600 ${px}px ${FONT}`; g.save(); g.translate(u((x0 + x1) / 2), v((z0 + z1) / 2)); if (up) g.rotate(-Math.PI / 2); lines.forEach((t, i) => g.fillText(t, 0, (i - (lines.length - 1) / 2) * px * 1.05)); g.restore();
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const sheets: THREE.BufferGeometry[] = [], frames: THREE.BufferGeometry[] = [], marks: THREE.BufferGeometry[] = [];
    for (const p of here) {
      const m = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.at[0], p.at[1] + TALL / 2, p.at[2]), put = (g: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0) => g.rotateZ(turn).translate(x, y, z).applyMatrix4(m);
      sheets.push(put(new THREE.PlaneGeometry(WIDE, TALL), 0, 0, 0.032)); frames.push(put(new THREE.BoxGeometry(WIDE + 0.07, TALL + 0.07, 0.03), 0, 0, 0.012));
      const s = new THREE.Shape(); s.moveTo(0, 0.045); s.lineTo(0.032, -0.04); s.lineTo(0, -0.02); s.lineTo(-0.032, -0.04); const x = (u(p.at[0]) / PX - 0.5) * WIDE, y = (0.5 - v(p.at[2]) / H) * TALL; marks.push(put(new THREE.ShapeGeometry(s), x, y, 0.036, p.yaw)); // up on the sheet is north, and someone reading it looks at the wall
    }
    root.add(new THREE.Mesh(mergeGeometries(sheets)!, new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.012 })), new THREE.Mesh(mergeGeometries(frames)!, frame), new THREE.Mesh(mergeGeometries(marks)!, red));
  }
  return root;
}
