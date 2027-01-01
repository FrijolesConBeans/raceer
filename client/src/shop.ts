// The free shop: one line per thing to pick, stepped through with the arrows. Kept in this browser, so everyone starts with what they had last time.
import { AMMO, GEAR, PART_SLOTS, PARTS, VESTS, WEAPONS } from "../../shared/items.ts";
import { PLAIN, readShop, writeShop, type Loadout } from "../../shared/shop.ts";
import { CARRY, MIGHT, PERKS } from "../../shared/tuning.ts";
import { icon } from "./icons.ts";

type Dir = "up" | "down" | "left" | "right" | "accept" | "back";
const KEYS_ = { hunted: "below.shop", zombies: "below.kit" }, box = document.getElementById("shop")!;
const kept = (key: string, plain: string): Loadout => readShop((() => { try { return localStorage.getItem(key) ?? plain; } catch { return plain; } })()), loads = { hunted: kept(KEYS_.hunted, PLAIN), zombies: kept(KEYS_.zombies, "|;pistol|;;flash;wind") };
let load = loads.hunted, which: keyof typeof loads = "hunted";
/** What to take into the next round of this mode. */
export const picked = (mode: string = which) => writeShop(loads[mode === "zombies" ? "zombies" : "hunted"]);
let open: { changed: () => void; closed: () => void } | null = null, row = 0;
export const isShopOpen = () => !!open;

type Row = { group: string; name: string; of: string[]; at: string; set: (k: string) => void; say: (k: string) => string; what: (k: string) => string };
const guns = (slot: string) => Object.keys(WEAPONS).filter((k) => WEAPONS[k].slot === slot), PART_NAME = { optic: "Sight", grip: "Grip", barrel: "Barrel", muzzle: "Muzzle" };
/** The lines as they stand now. A gadget taken on one line isn't offered on the others. */
function rows(): Row[] {
  const out: Row[] = [];
  if (which === "zombies") return [
    ...(["primary", "secondary"] as const).map((gun): Row => ({ group: "Zombies loadout", name: gun === "primary" ? "Main gun" : "Side gun", of: gun === "primary" ? ["", ...guns(gun)] : guns(gun), at: load[gun], set: (k) => { load[gun] = k; load.parts1 = load.parts2 = ""; }, say: (k) => WEAPONS[k]?.name ?? "None", what: (k) => { const w = WEAPONS[k]; return !w ? "Just the side gun. The easiest first rounds" : k === "pistol" ? "Never runs out of rounds" : `${w.magazine} shots, ${AMMO[w.ammo].most} spare${MIGHT[k] ? `. Tougher monsters early on` : ""}`; } })),
    { group: "Zombies loadout", name: "Gadget", of: ["", ...Object.keys(GEAR)], at: load.gear[0] ?? "", set: (k) => { load.gear = k ? [k] : []; }, say: (k) => (GEAR[k] ? `${GEAR[k].name}${GEAR[k].most > 1 ? ` x${GEAR[k].most}` : ""}` : "None"), what: (k) => GEAR[k]?.what ?? "" },
    { group: "Zombies loadout", name: "Perk", of: ["", ...Object.keys(PERKS)], at: load.perk, set: (k) => { load.perk = k; }, say: (k) => PERKS[k]?.name ?? "None", what: (k) => PERKS[k]?.what ?? "" },
  ];
  for (const [gun, parts, group] of [["primary", "parts1", "Main gun"], ["secondary", "parts2", "Side gun"]] as const) {
    out.push({ group, name: "Gun", of: gun === "primary" ? ["", ...guns(gun)] : guns(gun), at: load[gun], set: (k) => { load[gun] = k; if (!k) load[parts] = ""; }, say: (k) => WEAPONS[k]?.name ?? "None", what: (k) => { const w = WEAPONS[k]; return w ? `${w.magazine} shots, ${w.auto ? "keeps firing while you hold" : "one shot each pull"}, ${AMMO[w.ammo].most} spare` : "Just the side gun"; } });
    if (load[gun]) PART_SLOTS.forEach((slot, i) => out.push({ group, name: PART_NAME[slot], of: ["", ...Object.keys(PARTS).filter((k) => PARTS[k].slot === slot)], at: load[parts].split(",")[i] ?? "", set: (k) => { const on = PART_SLOTS.map((_, n) => load[parts].split(",")[n] ?? ""); on[i] = k; load[parts] = on.some(Boolean) ? on.join() : ""; }, say: (k) => PARTS[k]?.name ?? "None", what: (k) => PARTS[k]?.what ?? "" }));
  }
  out.push({ group: "Gear", name: "Vest", of: ["", ...Object.keys(VESTS)], at: load.vest, set: (k) => { load.vest = k; }, say: (k) => VESTS[k]?.name ?? "None", what: (k) => (VESTS[k] ? `Soaks up ${VESTS[k].armor} damage` : "") });
  for (let n = 0; n < CARRY.gearSlots; n++) out.push({ group: "Gear", name: `Gadget ${n + 1}`, of: ["", ...Object.keys(GEAR).filter((k) => load.gear.indexOf(k) < 0 || load.gear[n] === k)], at: load.gear[n] ?? "", set: (k) => { const g = Array.from({ length: CARRY.gearSlots }, (_, i) => load.gear[i] ?? ""); g[n] = k; load.gear = g; }, say: (k) => (GEAR[k] ? `${GEAR[k].name}${GEAR[k].most > 1 ? ` x${GEAR[k].most}` : ""}` : "None"), what: (k) => GEAR[k]?.what ?? "" });
  return out;
}
function draw() {
  const l = rows(); row = Math.min(row, l.length - 1); let html = "", group = "";
  l.forEach((r, i) => { if (r.group !== group) { html += `${group ? "</section>" : ""}<section><h3>${r.group}</h3>`; group = r.group; } html += `<div class="row${i === row ? " on" : ""}" data-row="${i}" role="group" aria-label="${r.group}, ${r.name}"><span>${r.name}</span><button type="button" data-by="-1" aria-label="${r.name}, previous">‹</button><b>${r.say(r.at)}</b><button type="button" data-by="1" aria-label="${r.name}, next">›</button></div>`; });
  box.querySelector(".rows")!.innerHTML = `${html}<p>${which === "zombies" ? "A bigger gun brings tougher monsters in the early rounds. Ammo boxes inside fill it up for money." : `Full ammo, ${CARRY.startBandages} bandages and a medkit always come with you.`}</p></section>`;
  box.querySelector(".what")!.textContent = l[row].what(l[row].at) || "Everything is free"; box.querySelector(".on")?.scrollIntoView({ block: "nearest" });
}
const step = (i: number, by: number) => { row = i; const r = rows()[i]; r.set(r.of[(r.of.indexOf(r.at) + by + r.of.length) % r.of.length]); try { localStorage.setItem(KEYS_[which], picked()); } catch {} open!.changed(); draw(); };

export function openShop(mode: string, changed: () => void, closed: () => void) {
  if (open) return; which = mode === "zombies" ? "zombies" : "hunted"; load = loads[which]; open = { changed, closed }; row = 0; box.hidden = false;
  box.innerHTML = `<div class="sheet"><header><h2>${which === "zombies" ? "Loadout" : "Shop"}</h2><span class="what" aria-live="polite"></span><button type="button" class="close" aria-label="Leave the shop">${icon("close")}</button></header><div class="rows"></div></div>`;
  (document.activeElement as HTMLElement | null)?.blur(); draw(); addEventListener("keydown", keys, true);
}
/** The loadout as lines for the headset's own menu, each stepping on to the next choice. Gun parts are left to the flat page. */
export function kitRows(changed: () => void, kind: keyof typeof loads = "zombies") {
  if (open) return []; const as = <T,>(fn: () => T) => { const was = which; which = kind; load = loads[kind]; const out = fn(); which = was; load = loads[was]; return out; };
  return as(() => rows().filter((r) => !(Object.values(PART_NAME) as string[]).includes(r.name)).map((r) => ({ name: r.name === "Perk" ? "Starting perk" : r.name === "Gun" ? r.group : r.name, value: r.say(r.at), go: () => { as(() => { r.set(r.of[(r.of.indexOf(r.at) + 1) % r.of.length]); try { localStorage.setItem(KEYS_[kind], picked(kind)); } catch {} }); changed(); } })));
}
export function closeShop() { if (!open) return; const { closed } = open; open = null; load = loads[which] = readShop(picked()); box.hidden = true; box.innerHTML = ""; removeEventListener("keydown", keys, true); closed(); }
box.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (!b || !open) return; if (b.dataset.by) step(Number(b.closest<HTMLElement>("[data-row]")!.dataset.row), Number(b.dataset.by)); else closeShop(); });
export function shopAct(a: Dir) {
  if (!open) return; if (a === "back" || a === "accept") return closeShop();
  if (a === "left" || a === "right") return step(row, a === "left" ? -1 : 1);
  const n = rows().length; row = (row + (a === "up" ? n - 1 : 1)) % n; draw();
}
const KEYS: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Enter: "accept", Escape: "back", KeyE: "back" };
function keys(e: KeyboardEvent) {
  const a = KEYS[e.code]; if (!a || (a === "accept" && (e.target as HTMLElement).tagName === "BUTTON")) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || (a !== "accept" && a !== "back")) shopAct(a);
}
