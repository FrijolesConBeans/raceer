// The money you got out with, kept in this browser for good. Guns are free in the shop, so there is nothing else to save.
import type { Player } from "../../shared/state.ts";

const KEY = "below.stash";
export const stash = { cash: 0 };
let old: object = {}; try { old = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; stash.cash = Math.max(0, Math.floor(Number((old as { cash?: unknown }).cash)) || 0); } catch {}
/** Out alive. Guns saved before the shop opened stay in the record, unused. */
export function bank(p: Player) { stash.cash += p.banked; try { localStorage.setItem(KEY, JSON.stringify({ ...old, cash: stash.cash })); } catch {} }
