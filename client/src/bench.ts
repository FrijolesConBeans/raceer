// The workbench: the gun turning in the middle, its four part slots round it, and the parts you own underneath with what each would change.
import { WEAPONS, type Weapon } from "../../shared/items.ts";
import type { Match, Player } from "../../shared/state.ts";
import { hideGun, showGun, turnGun } from "./gunview.ts";
import { icon } from "./icons.ts";
import { moveFocus, type BagAct } from "./inventory.ts";
import { PARTS, SLOTS, fitted, partsOn, spares, type Slot } from "./parts.ts";

type Dir = "up" | "down" | "left" | "right" | "accept" | "back";
const box = document.getElementById("bench")!;
let open: { me: Player; act: BagAct; closed?: () => void } | null = null;
let slot: Slot = "optic", on = 0, drawn = "";
export const isBenchOpen = () => !!open;

/** Damage a shot does at a distance, falling off between near and far. */
const hurt = (w: Weapon, d: number) => w.damage * w.pellets * (1 - (1 - w.least) * Math.max(0, Math.min(1, (d - w.near) / (w.far - w.near || 1))));
/** Each bar: how full it is, and whether a longer bar is good news. */
const BARS: [name: string, of: (w: Weapon, mid: number) => number, more: boolean][] = [
  ["Damage at range", (w, mid) => hurt(w, mid) / 32, true],
  ["Steadiness", (w) => 1 - w.aim / 0.09, true],
  ["Kick", (w) => w.kick / 0.12, false],
  ["Handling", (w) => 1 - w.hip / 0.12, true],
  ["Noise", (w) => w.noise / 72, false],
];
const fill = (n: number) => Math.max(0.03, Math.min(1, n)) * 100;
/** White bar: with the change. Line: as it is now. A word says which way, so it never rests on colour. */
function bars(kind: string, now: string, then: string) {
  const mid = (WEAPONS[kind].near + WEAPONS[kind].far) / 2, a = fitted(kind, now), b = fitted(kind, then);
  return BARS.map(([name, of, more]) => {
    const x = of(a, mid), y = of(b, mid), word = Math.abs(x - y) < 0.004 ? "" : y > x === more ? "better" : "worse";
    return `<span class="stat"><span>${name}</span><span class="scale"><i style="width:${fill(y)}%"></i><u style="left:${fill(x)}%"></u></span><b>${word}</b></span>`;
  }).join("");
}
const without = (parts: string[], i: number, key = "") => parts.map((p, j) => (j === i ? key : p)).join(",");
const guns = (me: Player) => [me.primary, me.secondary];

function render() {
  const { me } = open!, kind = guns(me)[on], parts = partsOn(me, on), s = SLOTS.indexOf(slot), where = on ? "secondary" : "primary";
  while (parts.length < 4) parts.push("");
  const keep = box.querySelector<HTMLElement>(".pick")?.dataset.id;
  box.querySelector(".guns")!.innerHTML = guns(me).map((k, i) => (k ? `<button type="button" data-id="gun${i}" data-gun="${i}" aria-pressed="${i === on}">${WEAPONS[k].name}</button>` : "")).join("");
  SLOTS.forEach((name, i) => {
    const b = box.querySelector<HTMLButtonElement>(`[data-slot=${name}]`)!;
    b.disabled = !kind; b.ariaPressed = String(name === slot); b.innerHTML = `<small>${name[0].toUpperCase()}${name.slice(1)}</small><b>${PARTS[parts[i]]?.name ?? "Empty"}</b>`;
  });
  const have = [...new Set(spares(me))].filter((k) => PARTS[k]?.slot === slot), cards: string[] = [];
  if (kind) {
    const card = (id: string, attr: string, title: string, what: string, then: string, verb: string) => `<button type="button" class="choice" data-id="${id}" ${attr} aria-label="${verb} ${title}. ${what}"><span class="head"><b>${title}</b><em>${verb}</em></span><span class="what">${what}</span><span class="stats">${bars(kind, parts.join(","), then)}</span></button>`;
    for (const k of have) cards.push(card(`part-${k}`, `data-do="fit" data-what="${where}:${k}"`, PARTS[k].name, PARTS[k].what, without(parts, s, k), "Fit"));
    if (parts[s]) cards.push(card("off", `data-do="strip" data-what="${where}:${slot}"`, PARTS[parts[s]]?.name ?? parts[s], "Goes back to your spares", without(parts, s), "Take off"));
  }
  box.querySelector(".choices")!.innerHTML = cards.join("") || `<p>${kind ? `You have no ${slot} parts. Look in armouries.` : "You need a gun to work on."}</p>`;
  const owned = spares(me).map((k) => PARTS[k]?.name ?? k);
  box.querySelector(".owned")!.textContent = owned.length ? `Spare parts: ${owned.join(", ")}` : "No spare parts";
  if (keep) go(box.querySelector<HTMLElement>(`[data-id="${keep}"]`) ?? box.querySelector<HTMLElement>(`[data-slot=${slot}]`));
}
function go(el: HTMLElement | null) { box.querySelector(".pick")?.classList.remove("pick"); el?.classList.add("pick"); el?.focus({ preventScroll: true }); }

export function drawBench(m: Match, me: Player) {
  if (!open) return;
  if (me.status !== "up" || m.phase === "results") return closeBench();
  open.me = me;
  if (!guns(me)[on]) on = 1 - on;
  const kind = guns(me)[on], key = [on, slot, me.primary, me.secondary, partsOn(me, 0), partsOn(me, 1), spares(me)].join("|");
  if (key !== drawn) { drawn = key; render(); }
  if (kind) showGun(box.querySelector("canvas")!, kind, partsOn(me, on).join(","));
}

export function openBench(m: Match, me: Player, act: BagAct, closed?: () => void) {
  if (open || me.monster || me.status !== "up" || m.phase === "results") return;
  open = { me, act, closed }; drawn = ""; on = me.hands === "secondary" ? 1 : 0; box.hidden = false;
  box.innerHTML = `<div class="sheet"><header><h2>Workbench</h2><div class="guns" role="group" aria-label="Which gun"></div><button type="button" class="close" data-id="close" aria-label="Leave the workbench">${icon("close")}</button></header>
<div class="stage"><canvas role="img" aria-label="Your gun. Drag to turn it"></canvas>${SLOTS.map((s) => `<button type="button" class="slot" data-id="${s}" data-slot="${s}"></button>`).join("")}</div>
<div class="choices"></div><p class="owned"></p></div>`;
  let x = 0, y = 0;
  const c = box.querySelector("canvas")!;
  c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); x = e.clientX; y = e.clientY; };
  c.onpointermove = (e) => { if (!c.hasPointerCapture(e.pointerId)) return; turnGun(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; };
  (document.activeElement as HTMLElement | null)?.blur();
  drawBench(m, me); addEventListener("keydown", keys, true);
}
export function closeBench() {
  if (!open) return;
  const { closed } = open; open = null; hideGun(); box.hidden = true; box.innerHTML = ""; removeEventListener("keydown", keys, true); closed?.();
}

box.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button"); if (!b || !open) return;
  if (b.classList.contains("close")) return closeBench();
  if (b.dataset.gun) on = Number(b.dataset.gun);
  else if (b.dataset.slot) slot = b.dataset.slot as Slot;
  else if (b.dataset.do) return open.act(b.dataset.do, b.dataset.what!);
  drawn = ""; render();
});

export function benchAct(a: Dir) {
  if (!open) return;
  if (a === "back") return closeBench();
  const cur = box.querySelector<HTMLElement>(".pick");
  if (!cur) return go(box.querySelector<HTMLElement>(`[data-slot=${slot}]`));
  if (a === "accept") return cur.click();
  moveFocus(box, a);
}

const KEY: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Enter: "accept", Space: "accept", Escape: "back", KeyE: "back" };
function keys(e: KeyboardEvent) {
  const a = KEY[e.code]; if (!a) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || (a !== "accept" && a !== "back")) benchAct(a);
}
