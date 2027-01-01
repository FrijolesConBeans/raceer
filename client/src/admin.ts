// Gus's admin panel on the page. It opens with the secret code, which the server checks (server/code.ts). What the buttons do is in shared/admin.ts.
import { GEAR, WEAPONS } from "../../shared/items.ts";
import { FORMS } from "../../shared/admin.ts";
import type { Match } from "../../shared/state.ts";
import { PAWNS } from "../../shared/tuning.ts";
import { icon } from "./icons.ts";

export type Button = { label: string; do: string; what?: string };
const KEY = "below.admin", box = document.getElementById("admin")!, PAWN: Record<string, string> = { runner: "Runner", crawler: "Crawler", stalker: "Stalker", screamer: "Screamer", brute: "Brute", giant: "Giant" };
export const admin = { on: false, said: "", to: "me" };
/** Kept on this device until he locks it, so he types it once. Storage can be blocked. */
export const saved = (v?: string | null) => { try { if (v === null) localStorage.removeItem(KEY); else if (v !== undefined) localStorage.setItem(KEY, v); return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
export const PAGES: Record<string, { name: string; list: (m: Match) => Button[] }> = {
  scares: { name: "Scares", list: () => [["In their face, screaming", "face"], ["Watches, then gone", "flicker"], ["Slips round a corner", "corner"], ["Cut their lights", "dark"], ["Footsteps behind them", "steps"], ["Breath in their ear", "breath"]].map(([label, what]) => ({ label, do: "scare", what })) },
  items: { name: "Items", list: (m) => [{ label: "Fill all ammo", do: "give", what: "ammo" }, { label: "Best armor", do: "give", what: "armor" }, { label: "Bandages and medkits", do: "give", what: "heals" }, { label: "All key cards", do: "give", what: "cards" }, ...(m.mode === "zombies" ? [{ label: "$5,000", do: "give", what: "money" }] : []), ...Object.entries(WEAPONS).map(([what, w]) => ({ label: w.name, do: "give", what })), ...Object.entries(GEAR).map(([what, w]) => ({ label: w.name, do: "give", what }))] },
  monster: { name: "Monster", list: (m) => [...(m.mode === "heist" || m.mode === "hunted" ? [{ label: "Back to normal", do: "monster" }, ...Object.entries(FORMS).map(([what, f]) => ({ label: `Turn into ${f.name.replace(/^The/, "the").replace(/^([A-Z])/, (c) => `a ${c.toLowerCase()}`)}`, do: "monster", what }))] : []), ...(m.mode === "hunted" || m.mode === "zombies" ? [...Object.keys(PAWNS).map((what) => ({ label: `Send a ${(PAWN[what] ?? what).toLowerCase()}`, do: "round", what })), { label: "Remove all small ones", do: "round", what: "clear" }] : [])] },
  control: { name: "Control", list: (m) => [{ label: "Fake damage: looks hurt, can't die", do: "safe", what: "fake" }, { label: "Can't be hurt at all", do: "safe", what: "full" }, { label: "Fly through walls, on or off", do: "fly" }, { label: "Heal, or bring back", do: "heal" }, { label: "Go to them", do: "goto" }, { label: "Bring them here", do: "bring" }, ...(m.mode === "zombies" || m.mode === "duel" ? [] : [{ label: "Open every door", do: "round", what: "doors" }]), ...(m.mode === "duel" ? [] : [{ label: m.mode === "heist" ? "Finish all computers" : m.mode === "zombies" ? "Next round" : "Skip this step", do: "round", what: "skip" }]), { label: "End the round", do: "round", what: "end" }] },
};
/** Who the buttons are for: [id, name]. */
export const people = (m: Match, me: string): [string, string][] => [["me", "You"], ...[...m.players].filter(([id]) => id !== me).map(([id, p]): [string, string] => [id, p.name || "Someone"]), ["all", "Everyone"]];
export const WORDS: Record<string, string> = { ok: "Unlocked", no: "Wrong code", wait: "Too many tries. Wait ten minutes", off: "No code has been set on the server yet" };

type Host = { ask(b: Button): void; unlock(code: string): void; lock(): void; match(): Match | null; me(): string; closed(): void };
let host: Host | null = null, page = "scares", drawn = "";
export const isAdminOpen = () => !!host;
const html = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), all = () => [...box.querySelectorAll<HTMLElement>("button, input")];
export function openAdmin(h: Host) { if (host) return; host = h; drawn = ""; box.hidden = false; (document.activeElement as HTMLElement | null)?.blur(); addEventListener("keydown", keys, true); drawAdmin(); }
export function closeAdmin() { if (!host) return; const { closed } = host; host = null; box.hidden = true; box.replaceChildren(); removeEventListener("keydown", keys, true); closed(); }
/** Draws it afresh when something on it changed. */
export function drawAdmin() {
  if (!host) return; const m = host.match(), live = !!m && m.phase === "play", list = m ? people(m, host.me()) : []; if (!list.some(([id]) => id === admin.to)) admin.to = "me";
  const now = [admin.on, admin.to, page, live, m?.mode, list.join(";")].join("|"), said = admin.said || (admin.on ? "Nobody else is told" : "Type the secret code");
  if (now !== drawn) {
    drawn = now; const at = all().indexOf(document.activeElement as HTMLElement), head = `<header><h2>Admin</h2><span class="what" role="status"></span>${admin.on ? `<button type="button" data-x="lock">Lock</button>` : ""}<button type="button" class="close" data-x="close" aria-label="Close">${icon("close")}</button></header>`;
    box.innerHTML = `<div class="sheet">${head}${!admin.on ? `<form><input type="text" name="code" aria-label="Secret code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="60"><button type="submit">Open</button></form>`
      : !live ? `<p class="none">Start a round and the buttons show up here.</p>`
      : `<div class="who" role="group" aria-label="Who it is for">${list.map(([id, n]) => `<button type="button" data-to="${html(id)}" aria-pressed="${id === admin.to}">${html(n)}</button>`).join("")}</div><div class="tabs" role="group" aria-label="What to do">${Object.entries(PAGES).map(([k, p]) => `<button type="button" data-page="${k}" aria-pressed="${k === page}">${p.name}</button>`).join("")}</div><div class="list">${PAGES[page].list(m!).map((b, i) => `<button type="button" data-n="${i}">${html(b.label)}</button>`).join("") || `<p class="none">Nothing for this mode.</p>`}</div>`}</div>`;
    box.querySelector("form")?.addEventListener("submit", (e) => { e.preventDefault(); const i = box.querySelector("input")!; if (i.value.trim()) host?.unlock(i.value.trim()); i.value = ""; });
    for (const b of box.querySelectorAll<HTMLButtonElement>("button")) b.onclick = () => { const d = b.dataset; if (d.x === "close") return closeAdmin(); if (d.x === "lock") return host?.lock(); if (d.to) admin.to = d.to; else if (d.page) page = d.page; else if (d.n && host?.match()) host.ask(PAGES[page].list(host.match()!)[Number(d.n)]); drawAdmin(); };
    if (at >= 0) all()[Math.min(at, all().length - 1)]?.focus({ preventScroll: true });
  }
  const w = box.querySelector(".what")!; if (w.textContent !== said) w.textContent = said;
}
/** Arrows or the D-pad: to the closest button that way. */
export function adminAct(a: "up" | "down" | "left" | "right" | "accept" | "back") {
  if (!host) return; if (a === "back") return closeAdmin(); const l = all(), now = document.activeElement as HTMLElement, i = l.indexOf(now); if (a === "accept") return void (i >= 0 ? now : l[0])?.click(); if (i < 0) return l.at(admin.on ? 2 : 0)?.focus();
  const mid = (o: HTMLElement) => { const r = o.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(now), [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[a]; let best: HTMLElement | null = null, far = Infinity;
  for (const o of l) { if (o === now) continue; const [u, v] = mid(o), on = (u - x) * dx + (v - y) * dy, off = Math.abs((u - x) * dy) + Math.abs((v - y) * dx); if (on < 4) continue; const d = on + off * (dx ? 6 : 1.5); if (d < far) { far = d; best = o; } } best?.focus(); best?.scrollIntoView({ block: "nearest" });
}
const KEYS: Record<string, Parameters<typeof adminAct>[0]> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Escape: "back", Backquote: "back" };
function keys(e: KeyboardEvent) { const a = KEYS[e.code]; if (a) { e.preventDefault(); e.stopPropagation(); if (!e.repeat || a !== "back") adminAct(a); } else e.stopPropagation(); }
