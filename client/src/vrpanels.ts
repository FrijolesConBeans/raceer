// What a headset shows instead of the flat screen's corners: a small card by the hand, a strip of words below the eyes, a mark for danger, and the gun settings.
// Sizes are metres. Quest 2 shows about 20 dots per degree, so nothing here is written smaller than about 1 degree from where it is read.
import * as THREE from "three";
import { AMMO_KINDS, GEAR, WEAPONS } from "../../shared/items.ts";
import type { Player } from "../../shared/state.ts";
import { MONSTER } from "../../shared/tuning.ts";
import { chosenGear, gearOf } from "./hud.ts";
import { icon } from "./icons.ts";
import { kit, POWERS } from "./kit.ts";

export type VrSetup = { title?: string; rows: { name: string; value: string }[]; at: number; gunName: string; hint: string };
export type VrHud = {
  on: boolean; // false hides the hand card: down, out, or no round
  hp: number; maxHp: number; armour: number; maxArmour: number; low: boolean; // low: one more hit would finish you
  ammo: number; spare: number; gun: string; // gun: "" when no gun is up. ammo: -1 while the magazine is out
  bandages: number; medkits: number; gear: string; gearLeft: number;
  powers: string; // the monster's three, one to a line, instead of the gun and supplies
  clock: string; why: string; urgent: boolean; objective: string; detail: string;
  big: string; state: string; stateMore: string; // down or stunned: the count, what happened, who is coming
  prompt: string; progress: number; notice: string; // progress: percent, or -1
  threat: { angle: number; text: string } | null; // angle: clockwise from where the head looks, as in hud.ts
  setup: VrSetup | null;
};
export const emptyHud = (): VrHud => ({ on: false, hp: 0, maxHp: 0, armour: 0, maxArmour: 0, low: false, ammo: 0, spare: 0, gun: "", bandages: 0, medkits: 0, gear: "", gearLeft: 0, powers: "", clock: "", why: "", urgent: false, objective: "", detail: "", big: "", state: "", stateMore: "", prompt: "", progress: -1, notice: "", threat: null, setup: null });

const INK = "#bdb9ac", QUIET = "#8b897f", BAD = "#dd6a5b", BACK = "rgba(9,10,9,.74)", FACE = 'B612, Verdana, "DejaVu Sans", sans-serif';
export type Sheet = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; g: CanvasRenderingContext2D; w: number; h: number; send: () => void };
/** A see-through card with a picture on it. Unlit, so it shows in the dark without lighting anything. */
export function sheet(wide: number, tall: number, dots: number, over = false): Sheet {
  const c = document.createElement("canvas"); c.width = dots; c.height = Math.round((dots * tall) / wide);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, depthTest: !over, fog: false, toneMapped: false })); mesh.renderOrder = 20;
  return { mesh, g: c.getContext("2d")!, w: c.width, h: c.height, send: () => { t.needsUpdate = true; } };
}
const drop = (o: THREE.Object3D) => o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } });

/** Copies the named fields across and says whether any were different. */
function take<K extends keyof VrHud>(from: VrHud, to: VrHud, keys: readonly K[]) { let diff = false; for (const k of keys) if (to[k] !== from[k]) { to[k] = from[k]; diff = true; } return diff; }
/** Breaks words into lines no wider than `wide`. `measure` gives the width of a piece of text. */
export function lines(text: string, wide: number, measure: (s: string) => number) {
  const out: string[] = []; let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) { const more = line ? `${line} ${word}` : word; if (line && measure(more) > wide) { out.push(line); line = word; } else line = more; }
  if (line) out.push(line); return out;
}
const pics = new Map<string, Path2D>();
/** One of the game's small drawings, on its 24 grid. */
function pic(g: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, colour: string) {
  let p = pics.get(name); if (!p) pics.set(name, (p = new Path2D(/ d="([^"]+)"/.exec(icon(name))?.[1])));
  g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.strokeStyle = colour; g.lineWidth = 2.2; g.lineCap = g.lineJoin = "round"; g.stroke(p); g.restore();
}
const font = (g: CanvasRenderingContext2D, px: number, bold = false) => { g.font = `${bold ? "700 " : ""}${px}px ${FACE}`; };
const plate = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour = BACK, r = 18) => { g.fillStyle = colour; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

const CARD = ["on", "hp", "maxHp", "armour", "maxArmour", "low", "ammo", "spare", "gun", "bandages", "medkits", "gear", "gearLeft", "powers"] as const;
const WORDS = ["why", "urgent", "objective", "detail", "state", "stateMore", "prompt", "notice"] as const, COUNTS = ["clock", "big"] as const;

export function vrPanels() {
  // ---- by the hand: 9 by 6 cm, read from 40 cm
  const card = sheet(0.09, 0.06, 768), was = emptyHud(); card.mesh.visible = false;
  function drawCard(s: VrHud) {
    const { g, w, h } = card; g.clearRect(0, 0, w, h); plate(g, 0, 0, w, h, BACK, 40); g.textBaseline = "middle"; g.textAlign = "left";
    const colour = s.low ? BAD : INK; pic(g, "health", 28, 30, 84, colour); font(g, 88, true); g.fillStyle = colour; g.fillText(String(s.hp), 126, 76);
    const bar = (y: number, tall: number, part: number, c: string) => { g.fillStyle = "#ffffff1f"; g.fillRect(350, y, 386, tall); g.fillStyle = c; g.fillRect(350, y, 386 * Math.max(0, Math.min(1, part)), tall); };
    bar(s.maxArmour ? 42 : 58, 34, s.hp / (s.maxHp || 1), colour); if (s.maxArmour) bar(92, 22, s.armour / s.maxArmour, QUIET);
    if (s.powers) { font(g, 66); s.powers.split("\n").forEach((t, i) => { g.fillStyle = t.endsWith("ready") ? INK : QUIET; g.fillText(t, 36, 200 + i * 104, w - 60); }); return card.send(); }
    if (s.gun) {
      font(g, 168, true); const few = s.ammo >= 0 && s.ammo <= (WEAPONS[s.gun]?.magazine ?? 0) * 0.25; g.fillStyle = few || s.ammo < 0 ? BAD : INK; const n = s.ammo < 0 ? "–" : String(s.ammo); g.fillText(n, 36, 242); const x = 36 + g.measureText(n).width + 34;
      font(g, 88); g.fillStyle = QUIET; g.fillText(`/ ${s.spare < 0 ? "∞" : s.spare}`, x, 260);
    }
    font(g, 76, true); let x = 28;
    for (const [name, n] of [["bandage", s.bandages], ["medkit", s.medkits], [s.gear, s.gearLeft]] as const) { if (name) { const c = n ? INK : "#5d5c56"; pic(g, name, x, 386, 88, c); g.fillStyle = c; g.fillText(String(n), x + 106, 434); } x += 244; }
    card.send();
  }

  // ---- below the eyes: 70 cm wide, read from 1.2 m. Only as tall as its words
  const words = sheet(0.7, 0.4, 1024, true), bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.012), new THREE.MeshBasicMaterial({ color: 0xbdb9ac, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })), view = new THREE.Group(); view.add(words.mesh, bar); bar.renderOrder = 21; bar.visible = false;
  let calm = 0, barAt = 0;
  function drawWords(s: VrHud) {
    const { g, w, h } = words; g.clearRect(0, 0, w, h); g.textBaseline = "top"; g.textAlign = "center"; type Row = [text: string, px: number, colour: string, bold: boolean]; const rows: Row[] = [];
    const say = (text: string, px: number, colour: string, bold = false) => { if (!text) return; font(g, px, bold); for (const l of lines(text, w - 60, (t) => g.measureText(t).width)) rows.push([l, px, colour, bold]); };
    const hot = s.urgent ? BAD : INK;
    if (s.state) { say(s.big, 92, BAD, true); say(s.state, 50, BAD, true); say(s.stateMore, 42, INK); }
    else { if (s.clock) say(s.why === "Round" ? `Round ${s.clock}` : s.why.startsWith("You :") ? s.clock : s.why ? `${s.clock}  ${s.why.toLowerCase()}` : s.clock, 44, hot, true); say(s.objective, 46, INK, true); say(s.detail, 42, QUIET); say(s.notice, 42, INK); }
    const mark = rows.length; say(s.prompt, 46, "#d9d5c6", true);
    let y = 0; const high = rows.reduce((sum, r) => sum + r[1] * 1.3, rows.length ? 48 + (mark && s.prompt ? 18 : 0) + (s.prompt ? 26 : 0) : 0), fit = Math.min(1, h / (high || 1));
    g.save(); g.translate((w * (1 - fit)) / 2, 0); g.scale(fit, fit); if (rows.length) plate(g, 0, 0, w, high, BACK, 26); y = 27;
    rows.forEach(([text, px, colour, bold], i) => { if (i === mark && i) y += 18; font(g, px, bold); g.fillStyle = colour; g.fillText(text, w / 2, y); y += px * 1.3; }); g.restore();
    barAt = 0.2 - ((y + 12) * fit * 0.4) / h; words.send();
  }

  // ---- fixed to the head: which way danger is, and which way a hit came from
  const warn = new THREE.Group(), flat = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const head = new THREE.Shape(); head.moveTo(0, 0.035); head.lineTo(0.034, -0.02); head.lineTo(0, -0.006); head.lineTo(-0.034, -0.02);
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(head), flat(0xdd6a5b)), spin = new THREE.Group(), label = sheet(0.6, 0.09, 1024, true), arc = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.39, 24, 1, Math.PI / 2 - 0.55, 1.1), flat(0xb02a1c)), ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.39, 48, 1), flat(0xb02a1c));
  arrow.position.y = 0.27; spin.add(arrow); label.mesh.position.y = 0.19; label.mesh.material.opacity = 0; for (const o of [spin, label.mesh, arc, ring]) { o.position.z = -1; warn.add(o); } arrow.renderOrder = arc.renderOrder = ring.renderOrder = 21;
  let shown = 0, sore = 0, cry = "";
  function drawLabel(text: string) { const { g, w, h } = label; g.clearRect(0, 0, w, h); font(g, 44, true); const wide = Math.min(w, g.measureText(text).width + 60); plate(g, (w - wide) / 2, 30, wide, 88); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#e08a7d"; g.fillText(text, w / 2, 76, w - 50); label.send(); }

  // ---- the settings list: 42 cm wide, read from 1 m
  const setup = sheet(0.42, 0.42, 1024, true), ROWS = 8; setup.mesh.visible = false; let seen: string[] = [];
  function drawSetup(s: VrSetup) {
    const { g, w, h } = setup; g.clearRect(0, 0, w, h); g.textBaseline = "middle"; font(g, 50); const tips = lines(s.hint, w - 70, (t) => g.measureText(t).width), title = s.title ?? "Line up your gun";
    const first = Math.max(0, Math.min(s.at - 4, s.rows.length - ROWS)), show = s.rows.slice(first, first + ROWS), step = 80, rowsTall = show.length * step, high = 108 + (s.gunName ? 58 : 0) + rowsTall + (tips.length ? 24 + tips.length * 62 : 0) + 18, fit = Math.min(1, h / high);
    g.save(); g.translate((w * (1 - fit)) / 2, (h - high * fit) / 2); g.scale(fit, fit); plate(g, 0, 0, w, high, "rgba(9,10,9,.86)", 26);
    g.textAlign = "left"; g.fillStyle = INK; font(g, 58, true); g.fillText(title, 36, 62, w - 72); let y = 108; if (s.gunName) { font(g, 48); g.fillStyle = QUIET; g.fillText(s.gunName, 36, y + 14, w - 72); y += 58; }
    show.forEach(({ name, value }, i) => {
      const on = first + i === s.at, mid = y + step / 2; if (on) plate(g, 16, y + 3, w - 32, step - 6, "#ffffff24", 12);
      font(g, 54, on); g.fillStyle = on ? "#dedacb" : INK; g.textAlign = "left"; g.fillText(name, 36, mid, value ? w * 0.62 : w - 72); g.textAlign = "right"; if (value) { font(g, 54, on); g.fillText(value, w - (on ? 74 : 36), mid, w * 0.34); }
      if (on && value) { const x = w - 40; g.beginPath(); g.moveTo(x - 14, mid - 6); g.lineTo(x, mid - 24); g.lineTo(x + 14, mid - 6); g.moveTo(x - 14, mid + 6); g.lineTo(x, mid + 24); g.lineTo(x + 14, mid + 6); g.fill(); }
      y += step;
    });
    font(g, 50); g.fillStyle = QUIET; g.textAlign = "left"; y += 24; for (const t of tips) { g.fillText(t, 36, y + 24); y += 62; } g.restore(); setup.send();
  }
  /** The list is a fresh object each time, so its words are compared one by one. */
  function newList(s: VrSetup) { let i = 0, diff = false; const put = (v: string) => { if (seen[i] !== v) { seen[i] = v; diff = true; } i++; }; put(s.title ?? "\n"); put(s.gunName); put(s.hint); if (picked !== s.at) { picked = s.at; diff = true; } for (const r of s.rows) { put(r.name); put(r.value); } if (seen.length !== i) { seen.length = i; diff = true; } return diff; }
  let picked = -1, all = true; document.fonts?.ready.then(() => { all = true; }); // drawn again once the real letters have loaded

  return {
    /** For the off hand or the gun. */ wrist: card.mesh as THREE.Object3D,
    /** For the rig, below the eyes. */ view: view as THREE.Object3D,
    /** For the head itself, at 0,0,0 with no turn. */ warn: warn as THREE.Object3D,
    /** For the rig, by the gun. */ setup: setup.mesh as THREE.Object3D,
    /** You were hit. angle: clockwise from where the head looks, or nothing if it came from nowhere. */
    hurt(angle?: number) { sore = 1; arc.visible = angle !== undefined; ring.visible = !arc.visible; if (angle !== undefined) arc.rotation.z = -angle; },
    update(s: VrHud, dt: number) {
      card.mesh.visible = s.on; if (take(s, was, CARD) || all) { if (s.on) drawCard(s); }
      const news = take(s, was, WORDS), count = take(s, was, COUNTS); if (news || count || all) drawWords(s);
      // Words nobody has changed for a while fade back, so the dark stays dark
      calm = news || s.progress >= 0 || s.state || s.prompt ? 0 : calm + dt; const to = s.urgent || calm < 7 ? 1 : 0.5, m = words.mesh.material; m.opacity += (to - m.opacity) * Math.min(1, dt * 3);
      bar.visible = s.progress >= 0 && !!s.prompt; if (bar.visible) { const k = Math.max(0.01, Math.min(1, s.progress / 100)) * 0.62; bar.scale.x = k; bar.position.set((k - 0.62) / 2, barAt, 0.001); }
      if (s.threat && s.threat.text !== cry) drawLabel((cry = s.threat.text)); if (s.threat) spin.rotation.z = -s.threat.angle;
      shown += ((s.threat ? 1 : 0) - shown) * Math.min(1, dt * 9); arrow.material.opacity = label.mesh.material.opacity = shown; spin.visible = label.mesh.visible = shown > 0.02;
      sore = Math.max(0, sore - dt / 0.8); arc.material.opacity = ring.material.opacity = Math.min(1, sore * 1.6) * 0.7; if (!sore) arc.visible = ring.visible = false;
      setup.mesh.visible = !!s.setup; if (s.setup && (newList(s.setup) || all)) drawSetup(s.setup);
      all = false;
    },
    dispose() { for (const o of [card.mesh, view, warn, setup.mesh]) { o.removeFromParent(); drop(o); } },
  };
}

const $ = (id: string) => document.getElementById(id), text = (id: string) => { const e = $(id); return e && !e.hidden && !e.classList.contains("gone") ? e.textContent ?? "" : ""; };
/** The little signs beside the money: power-ups have seconds left, perks don't. */
const chips = (timed: boolean) => [...document.querySelectorAll("#purse:not([hidden]) .chip")].map((e) => e.getAttribute("aria-label") ?? "").filter((t) => t.includes(",") === timed).map((t) => t.replace(/, (\d+) seconds/, " $1 s")).join(", ");
export const perksOf = () => chips(false);
let read = 0;
/**
 * Fills `s` for a frame. Numbers come from the player record; the words are read off the flat screen, which hud.ts keeps up to date
 * underneath, so the headset can never say something different from it. `out` is what the reload machine shows, and `hint` its advice.
 */
export function readHud(s: VrHud, me: Player | null, live: boolean, threat: VrHud["threat"], reload?: { rounds: number; magInGun: boolean; hint: string }) {
  const beast = !!me?.monster, up = live && me?.status === "up"; s.on = up; s.threat = up ? threat : null;
  if (up && me) {
    s.hp = me.hp; s.maxHp = me.maxHp; s.armour = beast ? me.shield : me.vest; s.maxArmour = beast ? me.maxShield : me.vest ? me.vestMax : 0; s.low = me.hp <= (beast ? me.maxHp * 0.25 : MONSTER.lungeHit);
    const slot = beast ? -1 : me.hands === "primary" ? 0 : me.hands === "secondary" ? 1 : -1; s.gun = slot < 0 ? "" : slot ? me.secondary : me.primary;
    if (s.gun) { s.ammo = reload ? (reload.magInGun ? reload.rounds : -1) : me.mags[slot] ?? 0; s.spare = text("spare") === "∞" ? -1 : me.ammo[AMMO_KINDS.indexOf(WEAPONS[s.gun].ammo)] ?? 0; }
    s.bandages = me.bandages; s.medkits = me.medkits;
  }
  const now = performance.now(); if (now - read < 90) return s; read = now; // ten times a second is plenty for words
  s.gear = !up || beast ? "" : chosenGear(me!); s.gearLeft = s.gear ? gearOf(me!).find((g) => g.kind === s.gear)?.n ?? 0 : 0; if (!GEAR[s.gear]) s.gear = "";
  s.powers = up && beast ? (me!.kit || kit()).split(",").map((k, i) => { const left = Math.ceil(me!.powers[i] ?? 0); return `${POWERS[k]?.name ?? k}: ${left ? `${left} s` : "ready"}`; }).join("\n") : "";
  s.clock = text("clock"); s.why = text("why"); s.urgent = !!$("goal")?.classList.contains("urgent"); s.objective = $("aim")?.textContent ?? ""; s.detail = [document.querySelector("#purse:not([hidden]) b")?.textContent, text("count")].filter(Boolean).join("   "); s.notice = [text("event") || text("note"), chips(true)].filter(Boolean).join(". ");
  const mid = $("state"), on = !!mid && !mid.hidden; s.state = on ? mid.children[0].textContent! : ""; s.big = on ? mid.children[1].textContent! : ""; s.stateMore = on ? mid.children[2].textContent! : "";
  const ask = $("prompt"), said = ask && !ask.hidden ? ask.querySelector("span")?.textContent ?? "" : ""; s.prompt = said || reload?.hint || ""; s.progress = said && ask!.classList.contains("doing") ? Math.round(Number(ask!.style.getPropertyValue("--p")) * 100) : -1;
  return s;
}
