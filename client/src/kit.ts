// The monster's three powers, one from each group, picked before a round and kept in this browser.
import { icon } from "./icons.ts";

export const POWERS: Record<string, { name: string; what: string; group: 0 | 1 | 2; seconds: number }> = {
  lunge: { name: "Lunge", group: 0, seconds: 12, what: "A fast leap forward" },
  charge: { name: "Charge", group: 0, seconds: 30, what: "Rush through doors for 3 seconds. Hard to steer" },
  ambush: { name: "Ambush", group: 0, seconds: 25, what: "Vanish, then drop on someone from the ceiling" },
  echo: { name: "Echo", group: 1, seconds: 30, what: "See who is moving near you for 2 seconds" },
  mimic: { name: "Mimic", group: 1, seconds: 20, what: "Fake steps, reloads or doors somewhere nearby" },
  stalker: { name: "Stalker", group: 1, seconds: 35, what: "Move without a sound for a while" },
  blackout: { name: "Blackout", group: 2, seconds: 45, what: "Lamps near you go out for 15 seconds" },
  roar: { name: "Roar", group: 2, seconds: 40, what: "People nearby stop catching their breath and their view shakes" },
  static: { name: "Static", group: 2, seconds: 45, what: "Flashlights, sensors and computers nearby fail" },
};
const GROUPS = ["Movement", "Hunting", "Disruption"], KEY = "below.kit";
const chosen = ["lunge", "stalker", "blackout"];
try { (localStorage.getItem(KEY) ?? "").split(",").forEach((k) => { if (POWERS[k]) chosen[POWERS[k].group] = k; }); } catch {}
export const kit = () => chosen.join(",");
let send = (_kit: string) => {};
/** fn sends the choice to the room: it runs on every change and whenever the lobby asks. */
export function onKit(fn: (kit: string) => void) { send = fn; }
export const sendKit = () => send(kit());

const box = document.getElementById("monsterkit")!;
function draw() {
  box.innerHTML = `<div class="card"><h2>Monster powers</h2><button type="button" class="close" aria-label="Close monster powers">${icon("close")}</button>${GROUPS.map((g, i) => `<div class="group" role="group" aria-label="${g}"><h3>${g}</h3>${Object.entries(POWERS).filter(([, p]) => p.group === i).map(([k, p]) => `<button type="button" data-power="${k}" aria-pressed="${chosen[i] === k}">${icon(k)}<span><b>${p.name}</b><small>${p.what}. Again after ${p.seconds} s</small></span></button>`).join("")}</div>`).join("")}</div>`;
}
box.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button"); if (!b) return;
  const k = b.dataset.power; if (!k) return closeKit();
  chosen[POWERS[k].group] = k; try { localStorage.setItem(KEY, kit()); } catch {}
  draw(); box.querySelector<HTMLElement>(`[data-power=${k}]`)!.focus({ preventScroll: true }); sendKit();
});
export const isKitOpen = () => !box.hidden;
const escape = (e: KeyboardEvent) => { if (e.code !== "Escape") return; e.preventDefault(); e.stopImmediatePropagation(); closeKit(); };
export function openKit() { draw(); box.hidden = false; box.parentElement!.classList.add("setting"); addEventListener("keydown", escape, true); box.querySelector<HTMLElement>(".close")!.focus({ preventScroll: true }); }
export function closeKit() {
  if (box.hidden) return;
  box.hidden = true; box.parentElement!.classList.remove("setting"); removeEventListener("keydown", escape, true); dispatchEvent(new Event("resize"));
}
