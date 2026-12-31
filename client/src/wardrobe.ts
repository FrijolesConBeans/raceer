// The dressing table: you stand in front of the mirror and change one thing at a time. Drag to turn round.
import { LOOK, lookOf, readLook } from "../../shared/look.ts";
import { icon } from "./icons.ts";

type Dir = "up" | "down" | "left" | "right" | "accept" | "back";
const KEY = "below.look", box = document.getElementById("wardrobe")!;
/** What this browser last wore, or "" if nobody has picked anything here yet. */
export const myLook = () => { try { const s = localStorage.getItem(KEY) ?? ""; return readLook(s) ? s : ""; } catch { return ""; } };
let open: { look: number[]; wear: (look: string) => void; closed: () => void } | null = null, row = 0;
/** How far round they have turned. */
export let spin = 0;
export const turnRound = (by: number) => { spin += by; };
export const isWardrobeOpen = () => !!open;

function draw() {
  LOOK.forEach((p, i) => { const r = box.querySelector(`[data-row="${i}"]`)!; r.classList.toggle("on", i === row); r.querySelector("b")!.textContent = p.of[open!.look[i]]; });
}
function change(look: number[]) { if (!open) return; open.look = look; const s = look.join(); try { localStorage.setItem(KEY, s); } catch {} open.wear(s); draw(); }
const step = (i: number, by: number) => { row = i; change(open!.look.map((v, k) => (k === i ? (v + by + LOOK[k].of.length) % LOOK[k].of.length : v))); };
const surprise = () => change(LOOK.map((p) => Math.floor(Math.random() * p.of.length)));

export function openWardrobe(id: string, look: string, wear: (look: string) => void, closed: () => void) {
  if (open) return; open = { look: lookOf(id, look), wear, closed }; row = 0; spin = 0.35; box.hidden = false;
  box.innerHTML = `<div class="turn" aria-hidden="true"></div><div class="sheet"><header><h2>Your look</h2><button type="button" class="close" aria-label="Leave the mirror">${icon("close")}</button></header>
${LOOK.map((p, i) => `<div class="row" data-row="${i}" role="group" aria-label="${p.name}"><span>${p.name}</span><button type="button" data-by="-1" aria-label="${p.name}, previous">‹</button><b aria-live="polite"></b><button type="button" data-by="1" aria-label="${p.name}, next">›</button></div>`).join("")}
<footer><button type="button" class="random">Surprise me</button><button type="button" class="done">Done</button></footer></div>`;
  const t = box.querySelector<HTMLElement>(".turn")!; let x = 0; t.onpointerdown = (e) => { t.setPointerCapture(e.pointerId); x = e.clientX; }; t.onpointermove = (e) => { if (t.hasPointerCapture(e.pointerId)) { turnRound((e.clientX - x) * 0.012); x = e.clientX; } };
  (document.activeElement as HTMLElement | null)?.blur(); draw(); addEventListener("keydown", keys, true);
}
export function closeWardrobe() { if (!open) return; const { closed } = open; open = null; box.hidden = true; box.innerHTML = ""; removeEventListener("keydown", keys, true); closed(); }

box.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button"); if (!b || !open) return;
  if (b.dataset.by) step(Number(b.closest<HTMLElement>("[data-row]")!.dataset.row), Number(b.dataset.by)); else if (b.classList.contains("random")) surprise(); else closeWardrobe();
});
export function wardrobeAct(a: Dir) {
  if (!open) return; if (a === "back" || a === "accept") return closeWardrobe();
  if (a === "left" || a === "right") return step(row, a === "left" ? -1 : 1);
  row = (row + (a === "up" ? LOOK.length - 1 : 1)) % LOOK.length; draw();
}
const KEYS: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Enter: "accept", Escape: "back", KeyE: "back" };
function keys(e: KeyboardEvent) {
  const a = KEYS[e.code]; if (!a || (a === "accept" && (e.target as HTMLElement).tagName === "BUTTON")) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || (a !== "accept" && a !== "back")) wardrobeAct(a);
}
