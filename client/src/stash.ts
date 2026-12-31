// What you got out with, kept in this browser for good: money, and the guns with their parts. One saved gun can go down with you
// into the next Hunted round, and is gone if you don't come back.
import { WEAPONS } from "../../shared/items.ts";
import type { Player } from "../../shared/state.ts";

const KEY = "below.stash", MOST = 12;
type Stash = { cash: number; guns: string[] }; // a gun is "kind|optic,grip,barrel,muzzle"
export const stash: Stash = { cash: 0, guns: [] };
try { const s = JSON.parse(localStorage.getItem(KEY) ?? "{}"); stash.cash = Math.max(0, Math.floor(Number(s.cash)) || 0); stash.guns = (Array.isArray(s.guns) ? s.guns : []).filter((g: unknown) => typeof g === "string" && Object.hasOwn(WEAPONS, g.split("|")[0])).slice(0, MOST); } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(stash)); } catch {} };
let pick = -1, down = "";
/** The gun picked to take along, or "". */
export const bring = () => stash.guns[pick] ?? "";
/** The next saved gun, or none. */
export function nextGun() { pick = pick + 1 >= stash.guns.length ? -1 : pick + 1; return bring(); }
/** The round has started, so the gun is out of the stash and in your hands. */
export function takeDown() { down = bring(); if (down) { stash.guns.splice(pick, 1); pick = -1; keep(); } }
/** The connection was cut, which is nobody's fault: the gun goes back. */
export function giveBack() { if (down) { stash.guns.unshift(down); down = ""; keep(); } }
export const lost = () => { down = ""; };
/** Out alive: everything carried is saved. Everyone starts with a plain pistol, so that one isn't worth keeping. */
export function bank(p: Player) {
  down = ""; stash.cash += p.banked;
  for (const [kind, parts] of [[p.primary, p.parts1], [p.secondary, p.parts2]]) if (kind && `${kind}|${parts}` !== "pistol|") stash.guns.unshift(`${kind}|${parts}`);
  stash.guns.length = Math.min(MOST, stash.guns.length); keep();
}
