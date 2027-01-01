// The Alpha's own map, for a person playing him in Hunted: where he is, his small ones, the computer they need, loud noises, and orders. He stands still while it is open.
import type { World } from "../../shared/world.ts";
import type { Match, Player } from "../../shared/state.ts";
import { icon } from "./icons.ts";
import { levelOf, loud, planOf, who } from "./minimap.ts";

type Act = (what: string) => void;
const box = document.getElementById("orders")!, FONT = "'DIN Alternate', 'Bahnschrift', 'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif", FLOORS: Record<string, string> = { "-1": "Lower floor", "0": "Main floor", "1": "Upper floor" };
let open: { act: Act; closed: () => void } | null = null, lv = 0, half = false, at = 0 /* which button, or -1 on the map */, room = "", flag: { x: number; z: number; lv: number; t: number } | null = null, said = "", fit = { k: 1, x: 0, z: 0 }, floors: number[] = [0], seen: World | null = null, next = 0;
export const isOrdersOpen = () => !!open;
const buttons = () => [...box.querySelectorAll<HTMLButtonElement>(".does button")], give = (what: string) => open?.act(what + (half ? ":half" : ""));
const DO: Record<string, () => void> = {
  me: () => give("me"), computer: () => give("computer"), free: () => { flag = null; give("free"); }, half: () => { half = !half; label(); }, floor: () => { lv = floors[(floors.indexOf(lv) + 1) % floors.length]; room = ""; label(); }, close: () => closeOrders(),
};
function label() { const t: Record<string, string> = { me: "Come to me", computer: "Attack the computer", free: "Spread out", half: `Send: ${half ? "half of them" : "all of them"}`, floor: FLOORS[lv] ?? "Floor" }; for (const b of buttons()) if (t[b.dataset.do!]) b.textContent = t[b.dataset.do!]; next = 0; }
function mark() { buttons().forEach((b, i) => b.classList.toggle("pick", i === at)); next = 0; }
export function openOrders(w: World, me: Player, act: Act, closed: () => void) {
  if (open) return; open = { act, closed }; seen = w; floors = [...new Set(w.def.rooms.filter((r) => r.kind !== "stairs" && r.kind !== "shaft").map((r) => levelOf(r.y)))].sort((a, b) => b - a); lv = levelOf(me.y); at = 0; room = ""; said = "Tap a room to send them there. They go for anyone they see"; box.hidden = false;
  box.innerHTML = `<div class="sheet"><header><h2>Your map</h2><span class="what" role="status"></span><button type="button" class="close" aria-label="Close the map">${icon("close")}</button></header><canvas></canvas><div class="does">${["me", "computer", "free", "half", ...(floors.length > 1 ? ["floor"] : [])].map((d) => `<button type="button" data-do="${d}"></button>`).join("")}</div></div>`;
  for (const b of buttons()) b.onclick = () => DO[b.dataset.do!](); box.querySelector<HTMLButtonElement>(".close")!.onclick = () => closeOrders(); box.querySelector("canvas")!.onpointerdown = (e) => { const c = e.currentTarget as HTMLCanvasElement, r = c.getBoundingClientRect(), d = c.width / r.width; tap(((e.clientX - r.left) * d - fit.x) / fit.k, ((e.clientY - r.top) * d - fit.z) / fit.k); }; label(); mark(); (document.activeElement as HTMLElement | null)?.blur(); addEventListener("keydown", keys, true);
}
const KEYS: Record<string, Parameters<typeof ordersAct>[0]> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right", Enter: "accept", KeyE: "accept", Space: "accept", Escape: "back", KeyM: "back" };
function keys(e: KeyboardEvent) { const a = KEYS[e.code]; if (!a) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) ordersAct(a); }
export function closeOrders() { if (!open) return; const { closed } = open; removeEventListener("keydown", keys, true); open = null; box.hidden = true; box.replaceChildren(); closed(); }
/** What the small ones made of it. */
export function heard(n: number) { said = n < 0 ? "No computer is running yet" : n ? `${n} of them ${n === 1 ? "is" : "are"} on the way` : "None of them are close enough to hear you"; if (n < 1) flag = null; }
const rooms = () => seen ? planOf(seen, lv)!.names : [];
function send(n: { x: number; z: number; y: number }) { flag = { x: n.x, z: n.z, lv, t: performance.now() }; give(`go:${n.x.toFixed(1)}:${n.y.toFixed(1)}:${n.z.toFixed(1)}`); }
/** The room under the finger, or the closest one: a thumb often lands on the black between two rooms. */
function tap(x: number, z: number) {
  let best = null, far = 8; for (const { area: [a, b, c, d], y } of seen?.def.rooms ?? []) { if (levelOf(y) !== lv) continue; const nx = Math.max(a + 0.5, Math.min(b - 0.5, x)), nz = Math.max(c + 0.5, Math.min(d - 0.5, z)), off = Math.hypot(x - nx, z - nz); if (off < far) { far = off; best = { x: nx, z: nz, y }; } }
  if (best) send(best);
}
/** Arrows or the D-pad: along the buttons, and from them onto the rooms of the map. */
export function ordersAct(a: "up" | "down" | "left" | "right" | "accept" | "back") {
  if (!open) return; const n = buttons().length; if (a === "back") return closeOrders(); if (a === "accept") { if (at >= 0) return buttons()[at].click(); const r = rooms().find((q) => q.text === room); if (r) send(r); return; }
  if (at >= 0) { if (a === "up" || a === "down") at = (at + (a === "down" ? 1 : n - 1)) % n; else if (a === "left") { const l = [...rooms()].sort((p, q) => q.x - p.x); if (l.length) { at = -1; room = (l.find((q) => q.text === room) ?? l[0]).text; } } return mark(); }
  const from = rooms().find((q) => q.text === room); if (!from) { at = 0; return mark(); } const [dx, dz] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[a]; let best = "", far = Infinity;
  for (const q of rooms()) { const x = q.x - from.x, z = q.z - from.z, on = x * dx + z * dz, off = Math.abs(x * dz) + Math.abs(z * dx); if (q === from || on < 1 || off > on * 2) continue; const d = on + off * 1.5; if (d < far) { far = d; best = q.text; } } if (best) room = best; else if (a === "right") at = 0; mark();
}
export function drawOrders(w: World, m: Match, me: Player, now: number) {
  if (!open || now < next) return; next = now + 60; const c = box.querySelector("canvas")!, d = Math.min(2, devicePixelRatio), W = Math.round(c.clientWidth * d), H = Math.round(c.clientHeight * d); if (!W) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext("2d")!, p = planOf(w, lv)!, k = Math.min(W / p.wide, H / p.tall), ox = (W - p.wide * k) / 2 - p.x0 * k, oz = (H - p.tall * k) / 2 - p.z0 * k, X = (x: number) => ox + x * k, Z = (z: number) => oz + z * k; fit = { k, x: ox, z: oz }; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(p.sheet, X(p.x0), Z(p.z0), p.wide * k, p.tall * k);
  g.textAlign = "center"; g.textBaseline = "middle"; const write = (t: string, x: number, y: number, px: number, colour: string, most = 1e9) => { g.font = `600 ${px}px ${FONT}`; const need = g.measureText(t).width; if (need > most) g.font = `600 ${(px *= most / need)}px ${FONT}`; if (px < 7 * d) return; g.lineWidth = px * 0.3; g.strokeStyle = "#0b0f0e"; g.lineJoin = "round"; g.strokeText(t, x, y); g.fillStyle = colour; g.fillText(t, x, y); };
  for (const r of p.names) { if (at < 0 && r.text === room) { g.strokeStyle = "#fff"; g.lineWidth = 3 * d; g.strokeRect(X(r.x - r.wide / 2), Z(r.z - r.tall / 2), r.wide * k, r.tall * k); } const up = r.tall > r.wide * 1.8; g.save(); g.translate(X(r.x), Z(r.z)); if (up) g.rotate(-Math.PI / 2); write(r.text, 0, 0, 12 * d, at < 0 && r.text === room ? "#fff" : "#a9b6ae", (up ? r.tall : r.wide) * k - 4); g.restore(); }
  for (const q of loud(now)) if (levelOf(q.y) === lv) { const age = q.age, r = (4 + age * 3) * k; g.globalAlpha = 1 - age; g.fillStyle = "#ffb03a55"; g.strokeStyle = "#ffb03a"; g.lineWidth = 2 * d; g.beginPath(); g.arc(X(q.x), Z(q.z), r, 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1; }
  const big = 8 * d; if (m.stage === "escape" && w.def.gates.exits[m.exit]) { const { c: e, s } = w.def.gates.exits[m.exit]; if (levelOf(e[1] - s[1] / 2) === lv) { g.fillStyle = "#7be08a"; g.fillRect(X(e[0]) - big, Z(e[2]) - big, big * 2, big * 2); write("Elevator", X(e[0]), Z(e[2]) - big * 2.1, 13 * d, "#7be08a"); } }
  else { const t = m.terminals[Math.min(3, m.done) * 2 + (m.stage === "power" ? 0 : 1)], s = t && w.def.terminals[t.spot]; if (s && levelOf(s.at[1] - 1.4) === lv) { g.fillStyle = m.stage === "upload" ? "#ff5a48" : "#7fd0ff"; g.fillRect(X(s.at[0]) - big, Z(s.at[2]) - big * 0.7, big * 2, big * 1.4); write(m.stage === "power" ? "Breaker" : m.stage === "upload" ? `Computer, ${m.upload}%` : m.stage === "repair" ? "Computer, broken" : "Computer", X(s.at[0]), Z(s.at[2]) - big * 1.9, 13 * d, "#fff"); } }
  if (flag && flag.lv === lv) { g.strokeStyle = "#fff"; g.lineWidth = 2 * d; const r = big * (1 + ((now - flag.t) / 900) % 1); g.beginPath(); g.arc(X(flag.x), Z(flag.z), r, 0, 7); g.stroke(); }
  m.pawns.forEach((q) => { if (!q.hp || levelOf(q.y) !== lv) return; const r = (q.kind === "brute" ? 6 : q.kind === "crawler" ? 4 : 5) * d; g.beginPath(); g.arc(X(q.x), Z(q.z), r, 0, 7); g.fillStyle = "#e0503c"; g.fill(); g.lineWidth = 1.5 * d; g.strokeStyle = "#0b0f0e"; g.stroke(); });
  if (levelOf(me.y) === lv && me.status === "up") who(g, X(me.x), Z(me.z), me.yaw, 8 * d, "#fff"); const line = box.querySelector(".what")!; if (line.textContent !== said) line.textContent = said;
}
