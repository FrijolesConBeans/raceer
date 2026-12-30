// Circuit Link as a switch panel off the wall: a slate slab, copper rails and twenty porcelain switches you turn by hand.
import { COLS, ROWS, powered, type Circuit } from "../../shared/circuit.ts";

const $ = (id: string) => document.getElementById(id)!;
/** The copper inside a switch, by its openings before turning: straight, corner or tee. */
const RAIL: Record<number, string> = { 5: "M50 0V100", 3: "M50 0V38Q50 50 62 50H100", 7: "M50 0V100M50 50H100" };
let now: { c: Circuit; spins: number[]; at: number; tiles: HTMLButtonElement[]; done: (turns: number[]) => void; quit: () => void } | null = null;

export const isPuzzleOpen = () => !!now;

function light() {
  const p = powered(now!.c);
  now!.tiles.forEach((b, i) => { b.classList.toggle("lit", p.lit[i]); b.ariaLabel = `Switch, row ${((i / COLS) | 0) + 1}, column ${(i % COLS) + 1}, ${p.lit[i] ? "powered" : "no power"}`; });
  $("tiles").classList.toggle("done", p.done);
  return p.done;
}
function turn(i: number) {
  if (!now || $("tiles").classList.contains("done")) return;
  choose(i); now.c.turns[i] = (now.c.turns[i] + 1) & 3; now.tiles[i].style.setProperty("--t", `${++now.spins[i] * 90}deg`); // keeps counting up, so it always turns the same way
  if (light()) now.done([...now.c.turns]);
}
function choose(i: number) { now!.tiles[now!.at].classList.remove("on"); now!.at = i; now!.tiles[i].classList.add("on"); }

export function openPuzzle(c: Circuit, done: (turns: number[]) => void, quit: () => void) {
  const box = $("tiles");
  const tiles = c.tiles.map((shape, i) => {
    const b = document.createElement("button"); b.type = "button"; b.tabIndex = -1;
    b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><g><path d="${RAIL[shape]}"/><path d="${RAIL[shape]}"/></g></svg>`;
    b.style.setProperty("--t", `${c.turns[i] * 90}deg`); b.onclick = () => turn(i); return b;
  });
  box.style.setProperty("--in", String(c.inRow)); box.style.setProperty("--out", String(c.outRow));
  box.replaceChildren(...tiles, Object.assign(document.createElement("i"), { className: "feed" }), Object.assign(document.createElement("i"), { className: "lamp" }));
  now = { c: { ...c, turns: [...c.turns] }, spins: [...c.turns], at: 0, tiles, done, quit };
  $("left").textContent = ""; $("puzzle").hidden = false; choose(c.inRow * COLS); light(); $("quit").focus({ preventScroll: true }); $("quit").blur();
  addEventListener("keydown", keys, true);
}
export function closePuzzle() { now = null; $("puzzle").hidden = true; removeEventListener("keydown", keys, true); }

export function puzzleAct(a: "up" | "down" | "left" | "right" | "accept" | "back") {
  if (!now) return;
  const { at, quit } = now, x = at % COLS, y = (at / COLS) | 0;
  if (a === "back") return quit();
  if (a === "accept") return turn(at);
  const nx = x + (a === "right" ? 1 : a === "left" ? -1 : 0), ny = y + (a === "down" ? 1 : a === "up" ? -1 : 0);
  choose(((ny + ROWS) % ROWS) * COLS + ((nx + COLS) % COLS));
}
/** Seconds left. The last ten are called out in words as well as shown. */
export function puzzleTime(s: number) { const t = `${Math.ceil(s)} s left`; if ($("left").textContent !== t) { $("left").textContent = t; $("left").classList.toggle("soon", s <= 10); } }

const KEY: Record<string, Parameters<typeof puzzleAct>[0]> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Enter: "accept", Space: "accept", Escape: "back" };
/** Takes these keys before the game sees them, or W would walk you away from the panel. */
function keys(e: KeyboardEvent) {
  const a = KEY[e.code]; if (!a || (a === "accept" && document.activeElement === $("quit"))) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || a !== "accept") puzzleAct(a);
}
$("quit").onclick = () => now?.quit();
