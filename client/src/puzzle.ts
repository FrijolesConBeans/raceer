// The five computer puzzles in one plain frame. Big targets, shape as well as brightness, and leaving is instant.
import { COLS, powered } from "../../shared/circuit.ts";
import { icon } from "./icons.ts";
import { laneAt, laneHit, type Puzzle as Made } from "../../shared/puzzles.ts";
import { HUNTED } from "../../shared/tuning.ts";

// The sixth kind, until puzzles.ts has it
export type Puzzle = Made | { kind: "firewall"; gaps: number[] };

type Dir = "up" | "down" | "left" | "right" | "accept" | "back";
type Game = { how: string; act: (a: Exclude<Dir, "back">) => void; stop?: () => void };
const $ = (id: string) => document.getElementById(id)!;
let now: (Game & { quit: () => void }) | null = null;
export const isPuzzleOpen = () => !!now;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);
const button = (label: string, press: () => void, props: Partial<HTMLButtonElement> = {}) => el("button", { type: "button", tabIndex: -1, ariaLabel: label, onclick: press, ...props });
const wrap = (n: number, max: number) => ((n % max) + max) % max;
/** A cursor over a list of things laid out `wide` to a row. */
function cursor(list: HTMLElement[], wide: number, at = 0) {
  const set = (i: number) => { list[at].classList.remove("on"); at = i; list[at].classList.add("on"); };
  set(at);
  return { get at() { return at; }, set, move(a: string) { const x = at % wide, y = Math.floor(at / wide), high = list.length / wide; set(wrap(y + (a === "down" ? 1 : a === "up" ? -1 : 0), high) * wide + wrap(x + (a === "right" ? 1 : a === "left" ? -1 : 0), wide)); } };
}

/** The wire inside a switch, by its openings before turning: straight, corner or tee. */
const RAIL: Record<number, string> = { 5: "M50 0V100", 3: "M50 0V50H100", 7: "M50 0V100M50 50H100" };
function circuit(p: Puzzle & { kind: "circuit" }, send: (a: number[]) => void, body: HTMLElement): Game {
  const c = { ...p, turns: [...p.turns] }, spins = [...p.turns]; let done = false;
  const tiles = c.tiles.map((shape, i) => { const b = button("", () => turn(i)); b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><g><path d="${RAIL[shape]}"/></g></svg>`; b.style.setProperty("--t", `${c.turns[i] * 90}deg`); return b; });
  body.style.setProperty("--in", String(c.inRow)); body.style.setProperty("--out", String(c.outRow));
  body.append(...tiles, el("i", { className: "feed" }), el("i", { className: "lamp" }));
  const cur = cursor(tiles, COLS, c.inRow * COLS);
  const light = () => { const s = powered(c); tiles.forEach((b, i) => { b.classList.toggle("lit", s.lit[i]); b.ariaLabel = `Switch, row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}, ${s.lit[i] ? "powered" : "no power"}`; }); body.classList.toggle("done", s.done); return s.done; };
  function turn(i: number) { if (done) return; cur.set(i); c.turns[i] = (c.turns[i] + 1) & 3; tiles[i].style.setProperty("--t", `${++spins[i] * 90}deg`); if (light()) { done = true; send([...c.turns]); } }
  light();
  return { how: "Turn the switches until power reaches the lamp.", act: (a) => (a === "accept" ? turn(cur.at) : cur.move(a)) };
}

/** Rows of minus and plus, shared by the two dial puzzles. */
function dials(names: string[], values: number[], max: number, changed: () => boolean, body: HTMLElement) {
  let done = false;
  const rows = names.map((name, i) => {
    const out = el("output", { textContent: String(values[i]) }), fill = el("i");
    const set = (v: number) => { if (done) return; cur.set(i); values[i] = Math.max(0, Math.min(max, v)); out.textContent = String(values[i]); fill.style.setProperty("--v", String(values[i] / max)); done = changed(); };
    fill.style.setProperty("--v", String(values[i] / max));
    const track = el("span", { className: "track" }); track.append(fill);
    const row = el("div", { className: "dial", role: "group", ariaLabel: name });
    row.append(el("span", { textContent: name }), button(`Lower ${name}`, () => set(values[i] - 1), { innerHTML: icon("minus") }), track, out, button(`Raise ${name}`, () => set(values[i] + 1), { innerHTML: icon("plus") }));
    return { row, set };
  });
  const box = el("div", { className: "dials" }); box.append(...rows.map((r) => r.row)); body.append(box);
  const cur = cursor(rows.map((r) => r.row), 1);
  return (a: Exclude<Dir, "back">) => { if (a === "up" || a === "down") cur.move(a); else rows[cur.at].set(values[cur.at] + (a === "left" ? -1 : 1)); };
}

function signal(p: Puzzle & { kind: "signal" }, send: (a: number[]) => void, body: HTMLElement): Game {
  const v = [...p.start];
  const wave = ([f, a, ph]: number[]) => Array.from({ length: 121 }, (_, i) => `${i ? "L" : "M"}${i * 3} ${(60 - Math.sin((i / 120) * Math.PI * 2 * (1 + f * 0.35) + (ph * Math.PI) / 6) * (a + 1) * 4.4).toFixed(1)}`).join("");
  const screen = el("div", { className: "scope" });
  screen.innerHTML = `<svg viewBox="0 0 360 120" preserveAspectRatio="none" role="img" aria-label="Dashed line is the target, solid line is yours"><path class="rule" d="M0 60H360M90 0V120M180 0V120M270 0V120"/><path class="target" d="${wave(p.target)}"/><path class="mine" d="${wave(v)}"/></svg>`;
  body.append(screen);
  const mine = screen.querySelector(".mine")!;
  const act = dials(["Pitch", "Height", "Shift"], v, 11, () => { mine.setAttribute("d", wave(v)); const ok = v.every((x, i) => x === p.target[i]); if (ok) { body.classList.add("done"); send([...v]); } return ok; }, body);
  return { how: "Set your solid wave exactly on the dashed one.", act };
}

function balance(p: Puzzle & { kind: "balance" }, send: (a: number[]) => void, body: HTMLElement): Game {
  const v = [...p.start], meters = el("div", { className: "meters" });
  const rows = p.links.map((link, i) => {
    const lo = link.reduce((s, x) => s + Math.min(0, x) * 10, 0), span = link.reduce((s, x) => s + Math.abs(x) * 10, 0) || 1, at = (n: number) => `${((n - lo) / span) * 100}%`;
    const row = el("div", { className: "gauge", role: "img" });
    row.innerHTML = `<span>${"ABCD"[i]}</span><span class="scale"><i class="band" style="left:${at(p.goal[i][0])};right:calc(100% - ${at(p.goal[i][1])})"></i><i class="needle"></i></span><b></b><em>${p.goal[i][0]} to ${p.goal[i][1]}</em><span class="mark"></span>`;
    meters.append(row);
    return { row, at, link };
  });
  body.append(meters);
  const read = () => rows.map(({ row, at, link }, i) => {
    const n = link.reduce((s, x, j) => s + x * v[j], 0), [lo, hi] = p.goal[i], ok = n >= lo && n <= hi;
    (row.querySelector(".needle") as HTMLElement).style.left = at(n); row.querySelector("b")!.textContent = String(n);
    row.querySelector(".mark")!.innerHTML = icon(ok ? "check" : n < lo ? "up" : "down"); row.classList.toggle("ok", ok);
    row.ariaLabel = `Meter ${"ABCD"[i]}: ${n}, ${ok ? "in range" : n < lo ? "too low" : "too high"}, wants ${lo} to ${hi}`;
    return ok;
  }).every(Boolean);
  const act = dials(p.start.map((_, i) => `Slider ${i + 1}`), v, 10, () => { const ok = read(); if (ok) { body.classList.add("done"); send([...v]); } return ok; }, body);
  read();
  return { how: "Get every meter inside its range. Each slider moves its neighbours too.", act };
}

function memory(p: Puzzle & { kind: "memory" }, send: (a: number[]) => void, body: HTMLElement): Game {
  const pressed: number[] = [], n = p.sequence.length; let ready = false, timer = 0;
  const squares = Array.from({ length: 16 }, (_, i) => button(`Square, row ${Math.floor(i / 4) + 1}, column ${(i % 4) + 1}`, () => press(i)));
  const grid = el("div", { className: "squares" }), status = el("p", { className: "status", role: "status" });
  grid.append(...squares); body.append(status, grid);
  const cur = cursor(squares, 4);
  const lit = (i: number, on: boolean) => { squares[i].classList.toggle("lit", on); squares[i].textContent = on ? "●" : ""; };
  /** Shows the whole sequence twice, then hands over. */
  const play = (step: number) => {
    if (step >= n * 2) { ready = true; grid.classList.remove("watch"); status.textContent = `Your turn: 0 of ${n}`; return; }
    status.textContent = `${step < n ? "First" : "Second"} showing: ${(step % n) + 1} of ${n}`;
    const i = p.sequence[step % n]; lit(i, true);
    timer = window.setTimeout(() => { lit(i, false); timer = window.setTimeout(() => play(step + 1), step === n - 1 ? 700 : 160); }, 460);
  };
  function press(i: number) {
    if (!ready || pressed.length >= n) return;
    cur.set(i); pressed.push(i); status.textContent = `Your turn: ${pressed.length} of ${n}`;
    lit(i, true); setTimeout(() => lit(i, false), 180);
    if (pressed.length === n) { ready = false; send([...pressed]); }
  }
  grid.classList.add("watch"); status.textContent = "Watch"; timer = window.setTimeout(() => play(0), 600);
  return { how: "Watch the squares light up twice, then press them in the same order.", act: (a) => (a === "accept" ? press(cur.at) : cur.move(a)), stop: () => clearTimeout(timer) };
}

const SYMBOLS = ["M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0", "M5 5h14v14H5Z", "M12 4l9 16H3Z", "M12 3l9 9-9 9-9-9Z", "M12 4v16M4 12h16", "M6 4v16M12 4v16M18 4v16", "M4 7h16M4 17h16", "M5 5l14 14M19 5 5 19", "M4 18 12 6l8 12", "M4 14a8 8 0 0 1 16 0ZM12 14v6", "M7 4h10l5 8-5 8H7l-5-8Z", "M5 4v15h15M5 19 19 5"];
const symbol = (id: number) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SYMBOLS[wrap(id, SYMBOLS.length)]}"/></svg>`;
function code(p: Puzzle & { kind: "code" }, send: (a: number[]) => void, body: HTMLElement): Game {
  const at = p.columns.map((c, i) => (i * 3) % c.length), stopped: (number | null)[] = p.columns.map(() => null);
  const draw = (i: number) => { const col = p.columns[i]; cols[i].querySelectorAll("span").forEach((s, k) => { s.innerHTML = symbol(col[wrap(at[i] + k - 1, col.length)]); }); };
  const cols = p.columns.map((_, i) => {
    const b = button(`Stop column ${i + 1}`, () => stop(i));
    b.innerHTML = `<span></span><span></span><span></span><em>Stop</em>`;
    const reel = el("div", { className: "reel" }), want = el("div", { className: "want", role: "img", ariaLabel: `Column ${i + 1} target symbol ${p.target[i] + 1}`, innerHTML: symbol(p.target[i]) });
    reel.append(want, b); body.append(reel); return b;
  });
  const cur = cursor(cols, cols.length);
  p.columns.forEach((_, i) => draw(i));
  const timers = p.columns.map((col, i) => window.setInterval(() => { at[i] = wrap(at[i] + 1, col.length); draw(i); }, 460 + ((i * 2) % 4) * 40));
  function stop(i: number) {
    if (stopped[i] !== null) return;
    clearInterval(timers[i]); stopped[i] = at[i]; cols[i].classList.add("stopped");
    const hit = p.columns[i][at[i]] === p.target[i]; cols[i].lastElementChild!.innerHTML = hit ? icon("check") : icon("close"); cols[i].ariaLabel = `Column ${i + 1} stopped, ${hit ? "on target" : "missed"}`;
    const next = stopped.indexOf(null); if (next >= 0) cur.set(next); else send(stopped as number[]);
  }
  return { how: "Stop each column when the middle symbol matches the one above it.", act: (a) => (a === "accept" ? stop(cur.at) : a === "left" || a === "right" ? cur.move(a) : undefined), stop: () => timers.forEach(clearInterval) };
}

/** Ten walls come at the dot, each open on one row. The row the dot is on as each one passes is the answer. */
function firewall(p: Puzzle & { kind: "firewall" }, send: (a: number[]) => void, body: HTMLElement): Game {
  const ROW = 20, DOT = 40, APART = 130, SPEED = 120, passed: number[] = [];
  let row = 4, to = 4, gone = -260, last = 0, frame = 0, over = false;
  const field = el("div", { className: "field" }), status = el("p", { className: "status", role: "status", textContent: `Wall 1 of ${p.gaps.length}` });
  field.innerHTML = `<svg viewBox="0 0 320 200" preserveAspectRatio="none" role="img" aria-label="Walls moving toward your dot"><g>${p.gaps.map((g, i) => { const x = DOT + i * APART; return `<path d="M${x} 0V${g * ROW}M${x} ${(g + 1) * ROW}V200"/><path class="lip" d="M${x - 6} ${g * ROW}h12M${x - 6} ${(g + 1) * ROW}h12"/>`; }).join("")}</g><ellipse cx="${DOT}" cy="90" rx="7" ry="7"/></svg>`;
  const walls = field.querySelector("g")!, dot = field.querySelector("ellipse")!;
  const steer = (n: number) => { to = Math.max(0, Math.min(9, n)); };
  field.onpointerdown = field.onpointermove = (e) => { if (e.type === "pointermove" && !e.buttons) return; const r = field.getBoundingClientRect(); steer(Math.floor(((e.clientY - r.top) / r.height) * 10)); };
  const pads = el("div", { className: "pads" });
  pads.append(button("Move the dot up", () => steer(to - 1), { innerHTML: icon("up") }), button("Move the dot down", () => steer(to + 1), { innerHTML: icon("down") }));
  body.append(status, field, pads);
  const tick = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    row += Math.max(-dt * 16, Math.min(dt * 16, to - row)); gone += SPEED * dt;
    walls.setAttribute("transform", `translate(${-gone} 0)`); dot.setAttribute("cy", String(row * ROW + ROW / 2));
    while (!over && passed.length < p.gaps.length && gone >= passed.length * APART) {
      const at = Math.round(row), hit = at !== p.gaps[passed.length]; passed.push(at);
      over = hit || passed.length === p.gaps.length;
      status.textContent = hit ? `Hit wall ${passed.length}` : over ? "Through" : `Wall ${passed.length + 1} of ${p.gaps.length}`;
      if (over) { while (passed.length < p.gaps.length) passed.push(at); send(passed); }
    }
    if (!over) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return { how: "Steer the dot through the gap in each wall. Tap the field or use up and down.", act: (a) => { if (a === "up") steer(to - 1); else if (a === "down") steer(to + 1); }, stop: () => cancelAnimationFrame(frame) };
}

/** Hunted's breaker: throw the switches in the order on the panel. A wrong one starts it over. */
function breakers(p: Puzzle & { kind: "breakers" }, send: (a: number[]) => void, body: HTMLElement): Game {
  let n = 0; const row = el("div", { className: "order", role: "img", ariaLabel: "Order to throw the switches in" }), grid = el("div", { className: "throws" });
  p.sequence.forEach((s) => row.append(el("span", { innerHTML: symbol(s) })));
  const all = p.switches.map((s, i) => button(`Switch ${i + 1}, symbol ${s + 1}`, () => press(i), { innerHTML: symbol(s) })); grid.append(...all); body.append(row, grid);
  const cur = cursor(all, 3), draw = () => [...row.children].forEach((e, i) => { e.className = i < n ? "done" : i === n ? "next" : ""; });
  function press(i: number) {
    if (n >= p.sequence.length) return; cur.set(i); const ok = p.switches[i] === p.sequence[n]; n = ok ? n + 1 : 0; draw(); all[i].animate([{ background: ok ? "#fff" : "#c0463a" }, {}], 260);
    if (!ok) row.animate([{ translate: "-6px 0" }, { translate: "6px 0" }, { translate: "0 0" }], { duration: 90, iterations: 3 });
    if (n === p.sequence.length) { body.classList.add("done"); send([...p.sequence]); }
  }
  draw(); return { how: "Throw the switches in this order, left to right.", act: (a) => (a === "accept" ? press(cur.at) : cur.move(a)) };
}

/** Hunted's hack: three lanes, one pulse at a time. Catch each inside its window. What is caught stays caught if you have to leave. */
function lanes(p: Puzzle & { kind: "lanes" } & { step: () => number }, send: (a: number[]) => void, body: HTMLElement): Game {
  let at = p.step(), since = performance.now(), sent = 0, stuck = 0, frame = 0; const status = el("p", { className: "status", role: "status" }), field = el("div", { className: "tracks" });
  const rows = [0, 1, 2].map((i) => { const r = el("div", { ariaHidden: "true" }); r.innerHTML = `<b>${i + 1}</b><span><i></i><u></u></span>`; field.append(r); return { r, band: r.querySelector("i")!, dot: r.querySelector("u")! }; });
  const lock = button("Catch the pulse", () => press(), { textContent: "Catch", className: "catch" }); field.onpointerdown = (e) => { e.preventDefault(); press(); }; body.append(status, field, lock);
  const draw = () => { rows.forEach(({ r, band }, i) => { const s = Math.floor(at / 3) * 3 + i, l = laneAt(p.seed, s, 0); r.className = i < at % 3 ? "done" : i === at % 3 ? "on" : ""; band.style.left = `${l.lo * 100}%`; band.style.width = `${(l.hi - l.lo) * 100}%`; }); status.textContent = `Pulse ${Math.min(at + 1, HUNTED.locks)} of ${HUNTED.locks}`; };
  function press() {
    const now = performance.now(); if (at >= HUNTED.locks || now < stuck || now - sent < 1500) return; const ms = Math.round(now - since);
    if (laneHit(p.seed, at, ms)) { sent = now; status.textContent = "Caught"; } else { stuck = now + HUNTED.slip * 1000; status.textContent = "Missed. They heard that"; field.animate([{ translate: "-6px 0" }, { translate: "6px 0" }, { translate: "0 0" }], { duration: 90, iterations: 3 }); }
    send([at, ms]);
  }
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick); const s = p.step(); if (s !== at) { at = s; since = now; sent = 0; draw(); } else if (stuck && now > stuck) { stuck = 0; draw(); }
    const l = laneAt(p.seed, at, now - since), { dot } = rows[at % 3]; if (!sent) dot.style.left = `${l.at * 100}%`;
  };
  draw(); frame = requestAnimationFrame(tick);
  return { how: "Catch each pulse when it is inside the window. Tap, or press Use.", act: (a) => { if (a === "accept") press(); }, stop: () => cancelAnimationFrame(frame) };
}

const GAMES = { breakers, lanes, circuit, signal, memory, code, balance, firewall } as Record<Puzzle["kind"], (p: any, send: (a: number[]) => void, body: HTMLElement) => Game>;

export function openPuzzle(p: Puzzle & { step?: () => number }, done: (answer: number[]) => void, quit: () => void) {
  closePuzzle();
  const body = $("tiles"); body.replaceChildren(); body.className = p.kind;
  let sent = false;
  const game = GAMES[p.kind](p, (a) => { if (!sent) { sent = p.kind !== "lanes"; done(a); } }, body);
  now = { ...game, quit };
  $("how").textContent = game.how; $("left").textContent = ""; $("puzzle").hidden = false;
  (document.activeElement as HTMLElement | null)?.blur();
  addEventListener("keydown", keys, true);
}
export function closePuzzle() { now?.stop?.(); now = null; $("puzzle").hidden = true; removeEventListener("keydown", keys, true); }

export function puzzleAct(a: Dir) {
  if (!now) return;
  if (a === "back") return now.quit();
  now.act(a);
}
/** Seconds left. The last ten are marked in red and in words. */
export function puzzleTime(s: number) { if (!s) return; const n = Math.ceil(s), t = n <= 10 ? `${n} s left` : `${n} s`; if ($("left").textContent !== t) { $("left").textContent = t; $("left").classList.toggle("soon", n <= 10); } }

const KEY: Record<string, Dir> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Enter: "accept", Space: "accept", KeyE: "accept", Escape: "back" };
/** Takes these keys before the game sees them, or W would walk you away from the panel. */
function keys(e: KeyboardEvent) {
  const a = KEY[e.code]; if (!a || (a === "accept" && document.activeElement === $("quit"))) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || a !== "accept") puzzleAct(a);
}
$("quit").onclick = () => now?.quit();
