// The map for Zombies: a small one in the corner that turns with you, and the whole floor when it is opened. It shows places and friends, never monsters.
import type { World } from "../../shared/world.ts";
import type { Match, Player } from "../../shared/state.ts";
import { PERKS, ZOMBIES } from "../../shared/tuning.ts";
import { WEAPONS } from "../../shared/items.ts";
import { gunPath } from "./icons.ts";
import { badge } from "./stands.ts";

const FONT = "'DIN Alternate', 'Bahnschrift', 'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif", K = 16 /* dots to a metre on the sheet */, REACH = 13, LIVELY = new Set(["hall", "lifts", "lobby", "reception"]);
type Mark = { x: number; z: number; pic: CanvasImageSource; wide: number; name: string; note: string; kind: string; n: number };
type Plan = { sheet: HTMLCanvasElement; x0: number; z0: number; wide: number; tall: number; marks: Mark[]; names: { x: number; y: number; z: number; text: string; wide: number; tall: number }[]; world: World };
const cash = (n: number) => `$${n.toLocaleString("en-US")}`;
function chip(wide: number, tint: string, draw: (g: CanvasRenderingContext2D) => void) { const c = document.createElement("canvas"); c.width = wide; c.height = 64; const g = c.getContext("2d")!; g.fillStyle = tint; g.beginPath(); g.roundRect(2, 2, wide - 4, 60, 12); g.fill(); g.strokeStyle = "#ffffff70"; g.lineWidth = 2; g.stroke(); g.fillStyle = g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineCap = g.lineJoin = "round"; draw(g); return c; }
const made = new Map<string, Plan>();
/** Which floor a height belongs to: -1, 0 or 1. */
export const levelOf = (y: number) => Math.floor((y + 1.1) / 4.4);
/** One floor of a building as a picture, kept once drawn. */
export function planOf(w: World, lv = 0): Plan | null {
  const h = w.def.horde, key = `${w.def.id}${lv}`, had = made.get(key); if (had?.world === w) return had;
  const rooms = w.def.rooms.filter((r) => r.kind !== "den" && r.kind !== "crawl" && (levelOf(r.y) === lv || (r.kind === "stairs" && levelOf(r.y) === lv - 1))); if (!rooms.length) return null; const x0 = Math.min(...rooms.map((r) => r.area[0])) - 1, z0 = Math.min(...rooms.map((r) => r.area[2])) - 1, wide = Math.max(...rooms.map((r) => r.area[1])) + 1 - x0, tall = Math.max(...rooms.map((r) => r.area[3])) + 1 - z0;
  const sheet = document.createElement("canvas"); sheet.width = wide * K; sheet.height = tall * K; const g = sheet.getContext("2d")!; g.scale(K, K); g.translate(-x0, -z0); g.lineWidth = 0.28; g.strokeStyle = "#dfe6dc";
  for (const r of rooms) { const [a, b, c, d] = r.area; g.fillStyle = LIVELY.has(r.kind) ? "#4b5a58" : "#36423f"; g.fillRect(a, c, b - a, d - c); g.strokeRect(a, c, b - a, d - c); }
  g.fillStyle = "#4b5a58"; for (const d of w.def.doors) if (d.lock !== "boards" && levelOf(d.at[1]) === lv) { const a = Math.max(d.w, 1.5); if (d.along === "x") g.fillRect(d.at[0] - a / 2, d.at[2] - 0.3, a, 0.6); else g.fillRect(d.at[0] - 0.3, d.at[2] - a / 2, 0.6, a); }
  const words = (text: string) => (c: CanvasRenderingContext2D) => { c.font = `700 46px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 32, 35); }, at = (f: { at: readonly number[] }) => ({ x: f.at[0], z: f.at[2] });
  const marks: Mark[] = !h ? [] : [
    ...h.guns.map((f, n) => ({ ...at(f), pic: chip(120, "#26241f", (c) => { c.translate(10, 10); c.scale(1.56, 1.56); c.fill(gunPath(f.kind), "evenodd"); }), wide: 1.9, name: WEAPONS[f.kind].name, note: cash(f.cost), kind: "gun", n })),
    ...h.ammo.map((f, n) => ({ ...at(f), pic: badge("ammo", "#4f6b2c"), wide: 1, name: "Ammo", note: cash(ZOMBIES.refill), kind: "ammo", n })),
    ...h.perks.map((f, n) => ({ ...at(f), pic: badge(f.kind, PERKS[f.kind].tint), wide: 1, name: PERKS[f.kind].name, note: cash(PERKS[f.kind].cost), kind: "perk", n })),
    ...h.boxes.map((f, n) => ({ ...at(f), pic: chip(64, "#6a4fa0", words("?")), wide: 1, name: "Mystery box", note: cash(ZOMBIES.box), kind: "box", n })),
    { ...at(h.power), pic: chip(64, "#a8452f", (c) => { c.beginPath(); c.moveTo(38, 8); c.lineTo(17, 36); c.lineTo(30, 36); c.lineTo(25, 56); c.lineTo(47, 27); c.lineTo(34, 27); c.fill(); }), wide: 1, name: "Main power", note: "", kind: "power", n: 0 },
    { ...at(h.forge), pic: chip(64, "#2f6f94", (c) => { c.beginPath(); c.moveTo(16, 34); c.lineTo(32, 16); c.lineTo(48, 34); c.moveTo(16, 50); c.lineTo(32, 32); c.lineTo(48, 50); c.stroke(); }), wide: 1, name: "Upgrade bench", note: cash(ZOMBIES.forge), kind: "forge", n: 0 },
  ];
  const big = new Map<string, (typeof rooms)[number]>(), size = (a: readonly number[]) => (a[1] - a[0]) * (a[3] - a[2]); for (const r of rooms) { const was = big.get(r.name); if (r.kind !== "stairs" && (!was || size(r.area) > size(was.area))) big.set(r.name, r); }
  const out: Plan = { sheet, x0, z0, wide, tall, marks, world: w, names: [...big].map(([text, { area: a, y }]) => ({ x: (a[0] + a[1]) / 2, y, z: (a[2] + a[3]) / 2, text, wide: a[1] - a[0], tall: a[3] - a[2] })) }; made.set(key, out); return out;
}
const there = (k: Mark, m: Match) => (k.kind !== "box" || k.n === Number(m.box.split("|")[0])) && (k.kind !== "power" || !m.power);
const shut = (p: Plan, m: Match) => p.world.def.doors.flatMap((d, i) => (Number(d.lock) > 0 && m.doors[i]?.lock === d.lock ? [d] : []));
/** An arrow for someone, pointing where they look. */
export function who(g: CanvasRenderingContext2D, x: number, z: number, yaw: number, r: number, colour: string) { g.save(); g.translate(x, z); g.rotate(-yaw); g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r, r); g.lineTo(0, r * 0.45); g.lineTo(-r, r); g.closePath(); g.lineWidth = r * 0.4; g.strokeStyle = "#0c100f"; g.stroke(); g.fillStyle = colour; g.fill(); g.restore(); }
const friends = (m: Match, me: Player) => [...m.players.values()].filter((q) => q !== me && !q.monster && (q.status === "up" || q.status === "down"));

/** The corner map, in a square of S dots. Up is the way you look. */
export function drawSmall(g: CanvasRenderingContext2D, S: number, w: World, m: Match, me: Player, yaw: number) {
  const p = planOf(w, levelOf(me.y)); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); if (!p) return; const k = S / 2 / REACH, c = Math.cos(yaw), s = Math.sin(yaw), R = S / 2 - 2;
  g.save(); g.beginPath(); g.arc(S / 2, S / 2, R, 0, 7); g.fillStyle = "#0b0f0ed0"; g.fill(); g.clip(); g.save(); g.translate(S / 2, S / 2); g.rotate(yaw); g.scale(k, k); g.translate(-me.x, -me.z); g.drawImage(p.sheet, p.x0, p.z0, p.wide, p.tall);
  g.fillStyle = "#e0503c"; for (const d of shut(p, m)) { if (d.along === "x") g.fillRect(d.at[0] - d.w / 2, d.at[2] - 0.35, d.w, 0.7); else g.fillRect(d.at[0] - 0.35, d.at[2] - d.w / 2, 0.7, d.w); } g.restore();
  const to = (x: number, z: number) => { const a = (x - me.x) * k, b = (z - me.z) * k; return [S / 2 + a * c - b * s, S / 2 + a * s + b * c]; }, tall = S * 0.115;
  for (const q of p.marks) { if (!there(q, m)) continue; const [x, y] = to(q.x, q.z), wd = tall * q.wide; if (Math.hypot(x - S / 2, y - S / 2) < S * 0.6) g.drawImage(q.pic, x - wd / 2, y - tall / 2, wd, tall); }
  // The Alpha sees his small ones and loud noises, and nobody who keeps quiet
  if (me.monster) {
    for (const q of loud(performance.now())) { const [x, y] = to(q.x, q.z); if (Math.abs(q.y - me.y) > 2.5) continue; g.globalAlpha = 1 - q.age; g.fillStyle = "#ffb03a66"; g.beginPath(); g.arc(x, y, (4 + q.age * 3) * k, 0, 7); g.fill(); g.globalAlpha = 1; }
    m.pawns.forEach((q) => { if (!q.hp || Math.abs(q.y - me.y) > 2.5) return; const [x, y] = to(q.x, q.z); g.fillStyle = "#e0503c"; g.beginPath(); g.arc(x, y, S * 0.026, 0, 7); g.fill(); });
  }
  // Friends stay on the rim when they are further away, so you can always find them
  if (!me.monster) for (const q of friends(m, me)) { let [x, y] = to(q.x, q.z); const d = Math.hypot(x - S / 2, y - S / 2), far = R - S * 0.06; if (d > far) { x = S / 2 + ((x - S / 2) / d) * far; y = S / 2 + ((y - S / 2) / d) * far; } who(g, x, y, q.yaw - yaw, S * 0.036, q.status === "down" ? "#ff5a48" : "#7fd0ff"); }
  who(g, S / 2, S / 2, 0, S * 0.045, "#fff"); g.restore(); g.beginPath(); g.arc(S / 2, S / 2, R, 0, 7); g.lineWidth = S * 0.014; g.strokeStyle = "#dfe6dc90"; g.stroke();
}
/** The whole floor with names, prices and what the signs mean. North is up, as on the walls. */
export function drawBig(g: CanvasRenderingContext2D, W: number, H: number, w: World, m: Match, me: Player) {
  const p = planOf(w, levelOf(me.y)); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); if (!p) return; const key = Math.min(W * 0.24, H * 0.5), pad = H * 0.03, k = Math.min((W - key - pad * 3) / p.wide, (H - pad * 2) / p.tall), ox = pad, oz = (H - p.tall * k) / 2, X = (x: number) => ox + (x - p.x0) * k, Z = (z: number) => oz + (z - p.z0) * k;
  g.fillStyle = "#0b0f0ee6"; g.beginPath(); g.roundRect(0, 0, W, H, H * 0.03); g.fill(); g.drawImage(p.sheet, ox, oz, p.wide * k, p.tall * k); g.textAlign = "center"; g.textBaseline = "middle";
  const write = (t: string, x: number, y: number, px: number, colour: string, most = 1e9) => { g.font = `600 ${px}px ${FONT}`; const need = g.measureText(t).width; if (need > most) g.font = `600 ${(px *= most / need)}px ${FONT}`; if (px < H * 0.017) return; g.lineWidth = px * 0.28; g.strokeStyle = "#0b0f0e"; g.lineJoin = "round"; g.strokeText(t, x, y); g.fillStyle = colour; g.fillText(t, x, y); };
  const px = H * 0.032, tall = H * 0.043;
  for (const n of p.names) { const up = n.tall > n.wide * 2; g.save(); g.translate(X(n.x), Z(n.z)); if (up) g.rotate(-Math.PI / 2); write(n.text, 0, 0, px, "#b9c4bd", (up ? n.tall : n.wide) * k - 6); g.restore(); }
  for (const d of shut(p, m)) { g.fillStyle = "#e0503c"; const a = d.w * k, b = 0.8 * k; if (d.along === "x") g.fillRect(X(d.at[0]) - a / 2, Z(d.at[2]) - b / 2, a, b); else g.fillRect(X(d.at[0]) - b / 2, Z(d.at[2]) - a / 2, b, a); write(cash(Number(d.lock)), X(d.at[0]), Z(d.at[2]), px * 0.82, "#ffb3a6"); }
  // Signs that would cover each other, or a price on a door, move apart
  const seen = new Map<string, Mark>(), put = p.marks.filter((q) => there(q, m)).map((q) => ({ q, x: X(q.x), y: Z(q.z), w: tall * q.wide + 4, h: tall * (q.kind === "gun" ? 1.5 : 1) + 4, still: false })), doors = shut(p, m).map((d) => ({ q: null, x: X(d.at[0]), y: Z(d.at[2]), w: px * 2.6, h: px, still: true }));
  for (let n = 0; n < 14; n++) for (const a of put) for (const b of [...put, ...doors]) { if (a === b) continue; const dx = a.x - b.x || 0.1, dy = a.y - b.y || 0.1, ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; const part = b.still ? 1 : 0.5, [mx, my] = ox < oy ? [Math.sign(dx) * ox * part, 0] : [0, Math.sign(dy) * oy * part]; a.x += mx; a.y += my; if (!b.still) { b.x -= mx; b.y -= my; } }
  for (const { q, x, y } of put) { const wd = tall * q.wide, lift = q.kind === "gun" ? tall * 0.2 : 0; g.drawImage(q.pic, x - wd / 2, y - tall / 2 - lift, wd, tall); if (q.kind === "gun") write(q.note, x, y + tall * 0.52, px * 0.7, "#f0cf72"); else if (!seen.has(q.name)) seen.set(q.name, q); }
  for (const q of friends(m, me)) who(g, X(q.x), Z(q.z), q.yaw, H * 0.016, q.status === "down" ? "#ff5a48" : "#7fd0ff"); who(g, X(me.x), Z(me.z), me.yaw, H * 0.021, "#fff");
  const rows: [CanvasImageSource | null, string, string, string?][] = [[null, "You", "", "#fff"], ...(m.players.size > 1 ? [[null, "Friends", "", "#7fd0ff"] as [null, string, string, string]] : []), ...[...seen.values()].map((q): [CanvasImageSource, string, string] => [q.pic, q.name, q.note])], x = W - key - pad, step = Math.min(H * 0.085, (H - pad * 2) / rows.length); g.textAlign = "left";
  rows.forEach(([pic, name, note, colour], i) => { const y = (H - step * rows.length) / 2 + step * (i + 0.5), b = step * 0.72; if (pic) g.drawImage(pic, x, y - b / 2, b, b); else who(g, x + b / 2, y, 0, b * 0.32, colour!); g.textAlign = "left"; write(name, x + b * 1.35, y - (note ? step * 0.17 : 0), step * 0.4, "#eef1ea", key - b * 1.35); if (note) write(note, x + b * 1.35, y + step * 0.25, step * 0.32, "#f0cf72"); });
}

// ---- what the Alpha has heard
const heard: { x: number; y: number; z: number; t: number }[] = [];
export const noise = (at: readonly number[]) => { heard.push({ x: at[0], y: at[1], z: at[2], t: performance.now() }); if (heard.length > 24) heard.shift(); };
/** Loud noises of the last few seconds. age: 0 new to 1 gone. */
export const loud = (now: number) => heard.map((q) => ({ ...q, age: (now - q.t) / 6000 })).filter((q) => q.age < 1);

// ---- on a flat screen
let tapped: (() => boolean) | null = null;
/** What a tap on the corner map does instead, if it says so: the Alpha opens his own. */
export const onMapTap = (fn: () => boolean) => { tapped = fn; };
let open = false, next = 0;
export const toggleMap = (to = !open) => { open = to; next = 0; };
for (const [id, to] of [["mini", true], ["floor", false]] as const) document.getElementById(id)?.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); if (!to || !tapped?.()) toggleMap(to); });
const small = () => document.getElementById("mini") as HTMLCanvasElement, big = () => document.getElementById("floor") as HTMLCanvasElement;
/** Once a frame. Draws twenty times a second, which is as fast as anyone reads a map. */
export function drawMap(w: World, m: Match | null, me: Player | null, yaw: number, now: number, vr: boolean) {
  const on = !vr && m?.phase === "play" && !!me && ((m.mode === "zombies" && me.status !== "dead" && !!w.def.horde) || (m.mode === "hunted" && me.monster)), a = small(), b = big(); if (!on) open = false; a.hidden = !on; b.hidden = !on || !open; if (!on || now < next) return; next = now + 50;
  const fit = (c: HTMLCanvasElement) => { const r = Math.min(2, devicePixelRatio), x = Math.round(c.clientWidth * r), y = Math.round(c.clientHeight * r); if (c.width !== x || c.height !== y) { c.width = x; c.height = y; } return x; };
  if (fit(a)) drawSmall(a.getContext("2d")!, a.width, w, m!, me!, yaw); if (open && fit(b)) drawBig(b.getContext("2d")!, b.width, b.height, w, m!, me!);
}
