// Keyboard + mouse, controller and touch, all boiled down to one Input per tick.
import { CROUCH, FIRE, FLY, LIGHT, LUNGE, RELOAD, SNEAK, SPRINT, USE, type Input } from "../../shared/sim.ts";

export const look = { yaw: 0, pitch: 0 };
export const toggles = { crouch: false, light: true, fly: false };
export type Action = "menu" | "up" | "down" | "left" | "right" | "accept" | "back" | "fly" | "sound" | "sneak";

const SETTINGS = { mouse: 0.0022, touch: 0.005, stickX: 3.4, stickY: 2.3, beam: 1100, deadzone: 0.16 };
const keys = new Set<string>();
const pad = { mx: 0, mz: 0, lx: 0, ly: 0, sprint: false, buttons: 0 };
/** Buttons held on the mouse and on the touch screen. */
let mouse = 0, thumbs = 0;
const touch = { mx: 0, mz: 0, sprint: false };
let held: boolean[] = [];
let sprintToggle = false;

const turn = (dx: number, dy: number) => {
  look.yaw = (look.yaw - dx) % (Math.PI * 2);
  look.pitch = Math.max(-1.5, Math.min(1.5, look.pitch - dy));
};

export function setup(canvas: HTMLCanvasElement, playing: () => boolean, act: (a: Action) => void) {
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.repeat) return;
    if (e.code === "Escape" && playing()) return act("menu");
    if (!playing()) return;
    keys.add(e.code);
    if (e.code === "KeyC") toggles.crouch = !toggles.crouch;
    if (e.code === "KeyF") toggles.light = !toggles.light;
    if (e.code === "KeyV") act("fly");
    if (e.code === "KeyN") act("sound");
    if (e.code === "KeyG") act("sneak");
    if (/^(Key[WASDCFVNGEQR]|Arrow|Shift|Space|Tab)/.test(e.code)) e.preventDefault();
  });
  document.addEventListener("mousedown", (e) => { if (playing() && document.pointerLockElement) mouse |= e.button === 0 ? FIRE : e.button === 2 ? LUNGE : 0; });
  document.addEventListener("mouseup", (e) => { mouse &= ~(e.button === 0 ? FIRE : e.button === 2 ? LUNGE : 0); });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  for (const [id, bit] of [["t-fire", FIRE], ["t-use", USE], ["t-reload", RELOAD], ["t-lunge", LUNGE], ["t-sneak2", SNEAK]] as const) {
    const b = document.getElementById(id); if (!b) continue;
    let x = 0, y = 0;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); thumbs |= bit; x = e.clientX; y = e.clientY; b.classList.add("on"); });
    // Dragging off the button still aims, so one thumb can shoot and follow a target
    b.addEventListener("pointermove", (e) => { if (thumbs & bit) { turn((e.clientX - x) * SETTINGS.touch, (e.clientY - y) * SETTINGS.touch); x = e.clientX; y = e.clientY; } });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, () => { thumbs &= ~bit; b.classList.remove("on"); });
  }
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", clear);

  document.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement && playing()) turn(e.movementX * SETTINGS.mouse, e.movementY * SETTINGS.mouse);
  });
  document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement && playing()) act("menu"); });

  // Touch: left half is a stick (push it all the way to sprint), right half looks around
  const stick = document.getElementById("stick")!, nub = stick.firstElementChild as HTMLElement;
  let moveId = -1, lookId = -1, ox = 0, oy = 0, px = 0, py = 0;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") { if (playing()) lockMouse(canvas); return; }
    if (!playing()) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth / 2 && moveId < 0) {
      moveId = e.pointerId; ox = e.clientX; oy = e.clientY;
      Object.assign(stick.style, { display: "block", left: `${ox - 58}px`, top: `${oy - 58}px` }); nub.style.transform = "";
    } else if (lookId < 0) { lookId = e.pointerId; px = e.clientX; py = e.clientY; }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId === moveId) {
      const dx = e.clientX - ox, dy = e.clientY - oy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 50);
      touch.mx = (dx / d) * k; touch.mz = (-dy / d) * k; touch.sprint = d > 72;
      nub.style.transform = `translate(${(dx / d) * Math.min(d, 50)}px,${(dy / d) * Math.min(d, 50)}px)`;
    } else if (e.pointerId === lookId) {
      turn((e.clientX - px) * SETTINGS.touch, (e.clientY - py) * SETTINGS.touch); px = e.clientX; py = e.clientY;
    }
  });
  const up = (e: PointerEvent) => {
    if (e.pointerId === moveId) { moveId = -1; touch.mx = touch.mz = 0; touch.sprint = false; stick.style.display = "none"; }
    if (e.pointerId === lookId) lookId = -1;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
}

/** Browsers may refuse this (some frames do); the game still works on a controller or touch. */
export function lockMouse(canvas: HTMLCanvasElement) {
  if (!matchMedia("(pointer: fine)").matches) return;
  try { (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch {}
}

export function clear() { keys.clear(); sprintToggle = false; mouse = thumbs = 0; pad.mx = pad.mz = pad.lx = pad.ly = pad.buttons = 0; }

/** Round deadzone with a gentle curve, so small pushes are precise and diagonals feel even. */
function stickCurve(x: number, y: number, power: number): [number, number] {
  const d = Math.hypot(x, y);
  if (d < SETTINGS.deadzone) return [0, 0];
  const k = Math.min(1, (d - SETTINGS.deadzone) / (0.95 - SETTINGS.deadzone)) ** power / d;
  return [x * k, y * k];
}

export let padSeen = false;

/** Reads the controller. Call once a frame. */
export function pollPad(dt: number, playing: boolean, act: (a: Action) => void, aim: (dx: number, dy: number) => void) {
  let g: Gamepad | null = null;
  try { g = [...navigator.getGamepads()].find((p) => p?.connected && p.mapping === "standard") ?? [...navigator.getGamepads()].find((p) => p?.connected) ?? null; } catch {}
  if (!g) { if (padSeen) { padSeen = false; held = []; clear(); } return; }
  padSeen = true;
  const now = g.buttons.map((b) => b.pressed), hit = (i: number) => now[i] && !held[i];
  const flick = (g.axes[1] ?? 0) < -0.6 ? -1 : (g.axes[1] ?? 0) > 0.6 ? 1 : 0;
  now[90] = flick < 0; now[91] = flick > 0;
  if (hit(9)) act("menu");
  else if (!playing) {
    if (hit(12) || hit(90)) act("up");
    if (hit(13) || hit(91)) act("down");
    if (hit(14)) act("left");
    if (hit(15)) act("right");
    if (hit(0)) act("accept");
    if (hit(1)) act("back");
  } else {
    if (hit(1)) { toggles.crouch = !toggles.crouch; sprintToggle = false; }
    if (hit(3)) toggles.light = !toggles.light;
    if (hit(10)) { sprintToggle = !sprintToggle; if (sprintToggle) toggles.crouch = false; }
    if (hit(12)) act("fly");
    if (hit(13)) act("sound");
    if (hit(14)) act("sneak");
  }
  pad.buttons = playing ? (now[7] ? FIRE : 0) | (now[2] ? USE | RELOAD : 0) | (now[5] ? LUNGE : 0) | (now[4] ? SNEAK : 0) : 0;
  held = now;
  [pad.mx, pad.mz] = stickCurve(g.axes[0] ?? 0, -(g.axes[1] ?? 0), 1);
  if (pad.mz < 0.3) sprintToggle = false; // letting go of forward ends the sprint
  const [lx, ly] = stickCurve(g.axes[2] ?? 0, g.axes[3] ?? 0, 1.8);
  if (playing) turn(lx * SETTINGS.stickX * dt, ly * SETTINGS.stickY * dt);
  else if (lx || ly) aim(lx * SETTINGS.beam * dt, ly * SETTINGS.beam * dt);
}

export function sample(seq: number): Input {
  const k = (...c: string[]) => (c.some((x) => keys.has(x)) ? 1 : 0);
  let mx = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + pad.mx + touch.mx;
  let mz = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + pad.mz + touch.mz;
  const d = Math.hypot(mx, mz);
  if (d > 1) { mx /= d; mz /= d; }
  const keysDown = (k("KeyE") ? USE : 0) | (k("KeyR") ? RELOAD : 0) | (k("Space") ? LUNGE : 0) | (k("KeyQ") ? SNEAK : 0);
  const sprint = k("ShiftLeft", "ShiftRight") || sprintToggle || touch.sprint;
  return { seq, mx, mz, yaw: look.yaw, pitch: look.pitch,
    buttons: keysDown | mouse | thumbs | pad.buttons | (sprint ? SPRINT : 0) | (toggles.crouch ? CROUCH : 0) | (toggles.light ? LIGHT : 0) | (toggles.fly ? FLY : 0) };
}
