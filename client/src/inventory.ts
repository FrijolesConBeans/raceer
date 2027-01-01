// The bag: one screen with everything you carry. The round keeps running, so it opens and closes at once and leaves the picture around it.
import { AMMO, AMMO_KINDS, CARDS, GEAR, VESTS, WEAPONS } from "../../shared/items.ts";
import type { Match, Player } from "../../shared/state.ts";
import { HUMAN, ROUND, VALUABLES } from "../../shared/tuning.ts";
import { chooseGear, chosenGear, gearOf, money } from "./hud.ts";
import { gun, icon } from "./icons.ts";
import { PARTS, partsOn, spares } from "./parts.ts";

export type BagAct = (doWhat: string, what: string) => void;
type Dir = "up" | "down" | "left" | "right" | "accept" | "back" | "drop";
type Thing = { name: string; note: string; use?: [label: string, run: () => void]; drop?: string; give?: string };

const box = document.getElementById("inv")!;
let open: { m: Match; me: Player; act: BagAct; closed?: () => void } | null = null;
let sel = "", at = "", drawn = "", things = new Map<string, Thing>();
export const isInventoryOpen = () => !!open;

/** The closest teammate you could hand something to. */
function mate(m: Match, me: Player) {
  let best = "", far = ROUND.reach;
  for (const p of m.players.values()) { if (p === me || p.monster || p.status !== "up") continue; const d = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z); if (d <= far) { far = d; best = p.name; } }
  return best;
}

const STATS: [name: string, of: (k: string) => number, most: number, show: (n: number) => string][] = [
  ["Damage", (k) => WEAPONS[k].damage * WEAPONS[k].pellets, 32, String],
  ["Fire rate", (k) => 1 / WEAPONS[k].interval, 14, (n) => `${n.toFixed(1)}/s`],
  ["Range", (k) => WEAPONS[k].far, 120, (n) => `${n} m`],
  ["Magazine", (k) => WEAPONS[k].magazine, 75, String],
];

/** A button for one thing you carry, registered so the actions row knows what it can do. */
function thing(id: string, t: Thing, inner: string, cls = "", style = "") {
  things.set(id, t);
  return `<button type="button" class="thing ${cls}" data-id="${id}" style="${style}" aria-label="${t.name}${t.note ? `, ${t.note}` : ""}" aria-pressed="${id === sel}">${inner}</button>`;
}

function weapon(me: Player, i: number) {
  const slot = (["primary", "secondary"] as const)[i], kind = me[slot], other = me[(["secondary", "primary"] as const)[i]];
  const { act } = open!;
  if (!kind) return `<div class="weapon none">No ${i ? "second" : "main"} weapon</div>`;
  const w = WEAPONS[kind], mag = me.mags[i] ?? 0, spare = me.ammo[AMMO_KINDS.indexOf(w.ammo)] ?? 0, held = me.hands === slot;
  const stats = STATS.map(([name, of, most, say]) => {
    const n = of(kind), o = other ? of(other) : null;
    return `<span class="stat"><span>${name}</span><span class="scale"><i style="width:${Math.min(100, (n / most) * 100)}%"></i>${o === null ? "" : `<u style="left:${Math.min(100, (o / most) * 100)}%"></u>`}</span><b>${say(n)}</b></span>`;
  }).join("");
  return thing(slot, { name: w.name, note: `${mag} loaded, ${spare} spare${held ? ", in your hands" : ""}`, use: held ? ["Put away", () => act("hands", "")] : ["Hold", () => act("hands", slot)], drop: slot, give: slot },
    `<span class="head"><b>${w.name}</b><span>${mag} <small>/ ${spare}</small></span></span>${gun(kind)}<span class="stats">${stats}</span><span class="fitted">${partsOn(me, i).filter(Boolean).map((p) => PARTS[p]?.name ?? p).join(", ") || "No parts fitted"}</span>`, `weapon${held ? " held" : ""}`);
}

/** Two rows of five. Big things take cells side by side, and only split over the two rows when nothing else fits. */
function bag(me: Player) {
  const list = (me.bag ? me.bag.split(",") : []).map((kind, i) => ({ kind, i, n: VALUABLES[kind]?.slots ?? 1 })).sort((a, b) => b.n - a.n);
  const used = [0, 0]; let cells = "";
  const put = (kind: string, i: number, row: number, n: number) => {
    const v = VALUABLES[kind], name = v?.name ?? kind, value = v ? money(v.value) : "";
    cells += thing(`bag${i}`, { name, note: `${value}, ${v?.slots ?? 1} ${v?.slots === 1 ? "slot" : "slots"}`, drop: kind, give: kind },
      `${icon(kind)}<small>${value}</small>`, "cell", `grid-area:${row + 1}/${used[row] + 1}/auto/span ${n}`);
    used[row] += n;
  };
  for (const { kind, i, n } of list) {
    const row = used.findIndex((u) => 5 - u >= n);
    if (row >= 0) put(kind, i, row, n);
    else { let left = n; for (const r of [0, 1]) { const take = Math.min(left, 5 - used[r]); if (take > 0) { put(kind, i, r, take); left -= take; } } }
  }
  used.forEach((u, row) => { for (let c = u; c < HUMAN.bagSlots / 2; c++) cells += `<i style="grid-area:${row + 1}/${c + 1}"></i>`; });
  return `<section class="bagbox" aria-label="Bag"><h3>Bag <span>${me.bagSlots} of ${HUMAN.bagSlots} slots</span></h3><div class="grid">${cells}</div><p class="total"><span>Total value</span><b>${money(me.bagValue)}</b></p></section>`;
}

const cardNote = (c: string) => { const all = Object.keys(CARDS), below = all.slice(0, all.indexOf(c)); return c === all.at(-1) ? "Opens every card door" : below.length ? `Opens ${[...below, c].join(", ").replace(/, (\w+)$/, " and $1")} doors` : "Opens green doors. The lowest card"; };
function kit(me: Player) {
  const { act } = open!, chip = (id: string, t: Thing, pic: string, label: string, cls = "") => thing(id, t, `${icon(pic)}<span>${label}</span>`, `chip ${cls}`);
  const on = chosenGear(me), out: string[] = [];
  for (const g of gearOf(me)) out.push(chip(`gear:${g.kind}`, { name: GEAR[g.kind]?.name ?? EXTRA_GEAR[g.kind]?.[0] ?? g.kind, note: `${GEAR[g.kind]?.what ?? EXTRA_GEAR[g.kind]?.[1] ?? ""}${g.kind === on ? ". In hand" : ""}`, use: g.kind === on ? undefined : ["Use this", () => { chooseGear(g.kind); act("gear", g.kind); }], drop: g.kind, give: g.kind }, g.kind, `${g.n}`, g.kind === on ? "held" : ""));
  for (const [k, n, name, what] of [["bandage", me.bandages, "Bandage", "Heals a little"], ["medkit", me.medkits, "Medkit", "Heals a lot, slowly"]] as const)
    if (n) out.push(chip(k, { name, note: what, use: ["Heal", () => act("heal", k)], give: k }, k, `${n}`));
  if (me.vest) { const v = Object.values(VESTS).find((x) => x.armor === me.vestMax)?.name ?? "Vest"; out.push(chip("vest", { name: v, note: `${me.vest} of ${me.vestMax} armour left`, drop: "vest", give: "vest" }, "vest", `${me.vest}`)); }
  for (const c of me.cards ? me.cards.split(",") : []) out.push(chip(`card:${c}`, { name: CARDS[c]?.name ?? c, note: cardNote(c), give: `card:${c}` }, "card", `<i style="background:${CARDS[c]?.colour}"></i>${c[0].toUpperCase()}${c.slice(1)}`));
  AMMO_KINDS.forEach((k, i) => { const n = me.ammo[i] ?? 0; if (n) out.push(chip(`ammo:${k}`, { name: AMMO[k].name, note: `${n} of ${AMMO[k].most}`, drop: k, give: k }, "ammo", `${n} <small>${AMMO[k].name.replace(" rounds", "")}</small>`)); });
  spares(me).forEach((p, i) => out.push(chip(`part:${p}:${i}`, { name: PARTS[p]?.name ?? p, note: `${PARTS[p]?.what ?? ""}. Fit it at a workbench`, drop: `part:${p}`, give: `part:${p}` }, "workbench", PARTS[p]?.name ?? p)));
  return `<section class="kit" aria-label="Kit"><h3>Kit</h3><div>${out.join("") || "<p>Nothing else on you</p>"}</div></section>`;
}

/** Gear the rules are still adding to the table. */
const EXTRA_GEAR: Record<string, [string, string]> = { barricade: ["Barricade", "Blocks a doorway"], jammer: ["Jammer", "Holds one door shut for 20 seconds"] };

/** The row along the bottom: what the chosen thing is and what you can do with it. */
function actions() {
  const t = things.get(sel), { m, me, act } = open!, to = mate(m, me), bar = box.querySelector(".acts")!;
  if (!t) { bar.innerHTML = `<p>Pick something to use, drop or give.</p>`; return; }
  bar.innerHTML = `<p><b>${t.name}</b><span>${t.note}</span></p>`;
  const add = (id: string, label: string, run: () => void, off = false) => bar.append(Object.assign(document.createElement("button"), { type: "button", className: "act", id: `inv-${id}`, textContent: label, disabled: off, onclick: run }));
  if (t.use) add("use", t.use[0], t.use[1]);
  if (t.drop) add("drop", "Drop", () => act("drop", t.drop!));
  if (t.give) add("give", to ? `Give to ${to}` : "Nobody close", () => act("give", t.give!), !to);
}

const thingAt = (id: string) => box.querySelector<HTMLElement>(`.thing[data-id="${id}"]`);
const spot = () => (at.startsWith("inv-") ? box.querySelector<HTMLElement>(`#${at}`) : at === "close" ? box.querySelector<HTMLElement>(".close") : thingAt(at));
/** Moves the controller and keyboard cursor. */
function go(el: HTMLElement | null) {
  box.querySelector(".pick")?.classList.remove("pick"); if (!el) return;
  at = el.classList.contains("close") ? "close" : el.dataset.id ?? el.id; el.classList.add("pick"); el.focus({ preventScroll: true });
}
function choose(id: string) {
  sel = id; box.querySelectorAll<HTMLElement>(".thing").forEach((b) => { b.ariaPressed = String(b.dataset.id === id); }); actions();
}

export function drawInventory(m: Match, me: Player) {
  if (!open) return;
  if (me.status !== "up" || m.phase !== "play") return closeInventory();
  open.m = m; open.me = me;
  const key = [me.primary, me.secondary, me.hands, [...me.mags], [...me.ammo], me.gear, chosenGear(me), me.bandages, me.medkits, me.vest, me.vestMax, me.cards, me.bag, me.bagValue, mate(m, me), partsOn(me, 0), partsOn(me, 1), spares(me)].join("|");
  if (key === drawn) return;
  const cursor = !!box.querySelector(".pick"); drawn = key; things = new Map();
  box.innerHTML = `<div class="sheet"><header><h2>Your kit</h2><button type="button" class="close" aria-label="Close your bag">${icon("close")}</button></header>
<section class="weapons" aria-label="Weapons"><h3>Weapons ${me.primary && me.secondary ? "<span>the other gun</span>" : ""}</h3>${weapon(me, 0)}${weapon(me, 1)}</section>${bag(me)}${kit(me)}<footer class="acts"></footer></div>`;
  if (!things.has(sel)) sel = "";
  actions();
  if (cursor) go(spot() ?? box.querySelector<HTMLElement>(".thing"));
}

box.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button"); if (!b || !open) return;
  if (b.classList.contains("close")) return closeInventory();
  if (b.dataset.id) choose(b.dataset.id);
});

export function inventoryAct(a: Dir) {
  if (!open) return;
  const list = [...box.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")], cur = box.querySelector<HTMLElement>(".pick");
  if (a === "back") { if (cur?.classList.contains("act")) return go(thingAt(sel)); return closeInventory(); }
  if (a === "drop") { const t = things.get(cur?.dataset.id ?? sel); if (t?.drop) open.act("drop", t.drop); return; }
  if (!cur) return go(box.querySelector<HTMLElement>(".thing") ?? list[0]);
  if (a === "accept") {
    const id = cur.dataset.id; cur.click();
    if (id) go(box.querySelector<HTMLElement>(".acts button:not(:disabled)") ?? cur);
    return;
  }
  moveFocus(box, a);
}
/** Moves the .pick cursor to the nearest button that way, counting sideways distance double so rows and columns hold. */
export function moveFocus(root: HTMLElement, a: "up" | "down" | "left" | "right") {
  const cur = root.querySelector<HTMLElement>(".pick")!, mid = (b: Element) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(cur), flat = a === "left" || a === "right", sign = a === "left" || a === "up" ? -1 : 1;
  let best: HTMLElement | null = null, far = Infinity;
  for (const b of root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")) {
    const [bx, by] = mid(b), along = (flat ? bx - x : by - y) * sign, d = along + Math.abs(flat ? by - y : bx - x) * 2;
    if (b !== cur && along > 4 && d < far) { far = d; best = b; }
  }
  if (!best) return;
  cur.classList.remove("pick"); best.classList.add("pick"); best.focus({ preventScroll: true });
  if (root === box) at = best.classList.contains("close") ? "close" : best.dataset.id ?? best.id;
}

const KEY: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Enter: "accept", Space: "accept", KeyE: "accept", Escape: "back", Backspace: "drop", Delete: "drop", KeyX: "drop" };
function keys(e: KeyboardEvent) {
  if (e.code === "Tab" || e.code === "KeyI") { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) closeInventory(); return; }
  const a = KEY[e.code]; if (!a) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || (a !== "accept" && a !== "drop")) inventoryAct(a);
}

export function openInventory(m: Match, me: Player, act: BagAct, closed?: () => void) {
  if (open || me.monster || me.status !== "up" || m.phase !== "play") return;
  open = { m, me, act, closed }; sel = at = drawn = ""; box.hidden = false;
  (document.activeElement as HTMLElement | null)?.blur();
  drawInventory(m, me); addEventListener("keydown", keys, true);
}
export function closeInventory() {
  if (!open) return;
  const { closed } = open; open = null; box.hidden = true; box.innerHTML = ""; removeEventListener("keydown", keys, true); closed?.();
}
