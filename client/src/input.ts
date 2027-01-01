// Keyboard + mouse, controller and touch, all boiled down to one Input per tick.
import { AIM, CROUCH, FIRE, FLY, GEAR, HEAL, LIGHT, LUNGE, RELOAD, SNEAK, SPRINT, SWAP, USE, type Input } from "../../shared/sim.ts";

/** slow: how much aiming down a gun slows the view. speed and invert come from the settings. */
export const look = { yaw: 0, pitch: 0, slow: 1, speed: 1, invert: false };
/** Aim assist for the controller, worked out in main.ts each frame. slow: 1 is normal look speed. yaw, pitch: how far off the target is. pull: 0 to 1, how hard it helps. */
export const assist = { slow: 1, yaw: 0, pitch: 0, pull: 0 };
/** Set by main.ts: the monster uses some of the same buttons for other things. ready: there is something to use, so X on a controller won't reload. */
export const role = { hunter: false, ready: false, looking: false, boss: false }; // boss: the admin panel is unlocked
export const toggles = { crouch: false, light: true, fly: false };
export type Action = "menu" | "up" | "down" | "left" | "right" | "accept" | "back" | "fly" | "sound" | "sneak" | "bag" | "drop" | "slot1" | "slot2" | "slot0" | "gear" | "map" | "admin";

const SETTINGS = { mouse: 0.0022, touch: 0.005, stickX: 3.4, stickY: 2.3, beam: 1100, deadzone: 0.16 };
const keys = new Set<string>();
const pad = { mx: 0, mz: 0, lx: 0, ly: 0, sprint: false, buttons: 0 };
/** Buttons held on the mouse and on the touch screen. */
let mouse = 0, thumbs = 0, pulse = 0;
const touch = { mx: 0, mz: 0, sprint: false };
let held: boolean[] = [];
/** B twice, fast: the admin panel (Gus). */
let bAt = -1e9; const twice = () => { const t = performance.now(), yes = t - bAt < 350; bAt = yes ? -1e9 : t; return yes; };
let sprintToggle = false, sights = false; // sights: aiming on a touch screen is a tap on, tap off
/** Stops aiming on touch, for when the gun goes away. */
export const lower = () => { if (sights) { sights = false; document.getElementById("t-aim")?.classList.remove("on"); } };

const turn = (dx: number, dy: number) => {
  const k = look.speed / look.slow;
  look.yaw = (look.yaw - dx * k) % (Math.PI * 2);
  look.pitch = Math.max(-1.5, Math.min(1.5, look.pitch - dy * k * (look.invert ? -1 : 1)));
};

export function setup(canvas: HTMLCanvasElement, playing: () => boolean, act: (a: Action) => unknown, bagOpen: () => boolean) {
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.repeat) return;
    if (e.code === "Escape" && playing()) return act("menu");
    if (e.code === "Tab" || e.code === "KeyI") { if (act("bag")) e.preventDefault(); }
    if (!playing()) { const a = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyE: "accept", KeyX: "drop" } as Record<string, Action>)[e.code]; if (a && bagOpen()) { act(a); e.preventDefault(); } return; }
    keys.add(e.code);
    if (e.code === "KeyM") act("map"); if (e.code === "Backquote" || (e.code === "KeyB" && twice())) act("admin");
    if (e.code === "KeyC") toggles.crouch = !toggles.crouch;
    if (e.code === "KeyF") toggles.light = !toggles.light;
    if (e.code === "KeyV") act("fly");
    if (e.code === "KeyN") act("sound");
    if (e.code === "KeyG" && role.looking) act("sneak");
    if (e.code === "Digit1") act("slot1"); if (e.code === "Digit2") act("slot2"); if (e.code === "Digit3") act("slot0"); if (e.code === "KeyT") act("gear");
    if (/^(Key[WASDCFVNGEQRHTI]|Digit|Arrow|Shift|Space|Tab)/.test(e.code)) e.preventDefault();
  });
  let rolled = 0; addEventListener("wheel", (e) => { if (playing() && performance.now() - rolled > 220 && Math.abs(e.deltaY) > 8) { rolled = performance.now(); pulse |= SWAP; } }, { passive: true });
  document.addEventListener("mousedown", (e) => { if (playing() && document.pointerLockElement) mouse |= e.button === 0 ? FIRE : e.button === 2 ? (role.hunter ? LUNGE : AIM) : 0; });
  document.addEventListener("mouseup", (e) => { mouse &= ~(e.button === 0 ? FIRE : e.button === 2 ? LUNGE | AIM : 0); });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  for (const [id, bit] of [["t-fire", FIRE], ["t-use", USE], ["t-reload", RELOAD], ["t-lunge", LUNGE], ["t-sneak2", SNEAK], ["t-aim", AIM], ["t-swap", SWAP], ["t-heal", HEAL], ["t-gear", GEAR]] as const) {
    const b = document.getElementById(id); if (!b) continue;
    let x = 0, y = 0;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); x = e.clientX; y = e.clientY; if (bit === AIM) { sights = !sights; b.classList.toggle("on", sights); return; } thumbs |= bit; b.classList.add("on"); });
    // Dragging off the button still aims, so one thumb can shoot and follow a target
    b.addEventListener("pointermove", (e) => { if (thumbs & bit) { turn((e.clientX - x) * SETTINGS.touch, (e.clientY - y) * SETTINGS.touch); x = e.clientX; y = e.clientY; } });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, () => { if (bit === AIM) return; thumbs &= ~bit; b.classList.remove("on"); });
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

export function clear() { keys.clear(); lower(); pulse = 0; sprintToggle = false; mouse = thumbs = 0; pad.mx = pad.mz = pad.lx = pad.ly = pad.buttons = 0; }

/** Round deadzone with a gentle curve, so small pushes are precise and diagonals feel even. */
function stickCurve(x: number, y: number, power: number): [number, number] {
  const d = Math.hypot(x, y);
  if (d < SETTINGS.deadzone) return [0, 0];
  const k = Math.min(1, (d - SETTINGS.deadzone) / (0.95 - SETTINGS.deadzone)) ** power / d;
  return [x * k, y * k];
}

export let padSeen = false;

/** Reads the controller. Call once a frame. */
export function pollPad(dt: number, playing: boolean, act: (a: Action) => unknown, aim: (dx: number, dy: number) => void) {
  let g: Gamepad | null = null;
  try { g = [...navigator.getGamepads()].find((p) => p?.connected && p.mapping === "standard") ?? [...navigator.getGamepads()].find((p) => p?.connected) ?? null; } catch {}
  if (!g) { if (padSeen) { padSeen = false; held = []; clear(); } return; }
  padSeen = true;
  const now = g.buttons.map((b) => b.pressed), hit = (i: number) => now[i] && !held[i];
  const flick = (g.axes[1] ?? 0) < -0.6 ? -1 : (g.axes[1] ?? 0) > 0.6 ? 1 : 0;
  now[90] = flick < 0; now[91] = flick > 0;
  if (hit(9)) act("menu");
  else if ((hit(10) && now[11]) || (hit(11) && now[10])) act("admin"); // both sticks pressed in
  else if (!playing) {
    if (hit(12) || hit(90)) act("up");
    if (hit(13) || hit(91)) act("down");
    if (hit(14)) act("left");
    if (hit(15)) act("right");
    if (hit(0)) act("accept");
    if (hit(1) || hit(8)) act("back");
    if (hit(2)) act("drop");
  } else {
    if (hit(1)) { toggles.crouch = !toggles.crouch; sprintToggle = false; if (role.boss && twice()) act("admin"); }
    if (hit(11)) toggles.light = !toggles.light;
    if (hit(8)) act("bag");
    if (hit(5) && !role.hunter) act("gear");
    if (hit(10)) { sprintToggle = !sprintToggle; if (sprintToggle) toggles.crouch = false; }
    if (hit(13) && !role.looking) act("map");
    if (role.looking) { if (hit(12)) act("fly"); if (hit(13)) act("sound"); if (hit(14)) act("sneak"); }
  }
  pad.buttons = playing ? (now[7] ? FIRE : 0) | (now[0] ? USE : 0) | (now[2] ? (role.ready ? USE : RELOAD | USE) : 0) | (now[12] ? HEAL : 0)
    | (role.hunter ? (now[5] || now[6] ? LUNGE : 0) | (now[4] ? SNEAK : 0) | (now[15] ? GEAR : 0) : (now[6] ? AIM : 0) | (now[3] ? SWAP : 0) | (now[4] ? GEAR : 0)) : 0;
  held = now;
  [pad.mx, pad.mz] = stickCurve(g.axes[0] ?? 0, -(g.axes[1] ?? 0), 1);
  if (pad.mz < 0.3) sprintToggle = false; // letting go of forward ends the sprint
  const [lx, ly] = stickCurve(g.axes[2] ?? 0, g.axes[3] ?? 0, 1.8);
  if (playing) {
    turn(lx * SETTINGS.stickX * dt * assist.slow, ly * SETTINGS.stickY * dt * assist.slow);
    // It only helps thumbs that are doing something, and lets go when you push hard the other way
    const busy = lx || ly || pad.mx || pad.mz || now[7] || now[6], away = Math.abs(lx) > 0.55 && Math.sign(-lx) !== Math.sign(assist.yaw);
    if (assist.pull && busy && !away) { const k = Math.min(1, dt * 5 * assist.pull); look.yaw += assist.yaw * k; look.pitch = Math.max(-1.5, Math.min(1.5, look.pitch + assist.pitch * k * 0.7)); }
  }
  else if (lx || ly) aim(lx * SETTINGS.beam * dt, ly * SETTINGS.beam * dt);
}

export function sample(seq: number): Input {
  const k = (...c: string[]) => (c.some((x) => keys.has(x)) ? 1 : 0);
  let mx = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + pad.mx + touch.mx;
  let mz = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + pad.mz + touch.mz;
  const d = Math.hypot(mx, mz);
  if (d > 1) { mx /= d; mz /= d; }
  const keysDown = (k("KeyE") ? USE : 0) | (k("KeyR") ? RELOAD : 0) | (k("Space") ? LUNGE : 0) | (k("KeyQ") ? (role.hunter ? SNEAK : SWAP) : 0) | (k("KeyH") ? HEAL : 0) | (k("KeyG") ? GEAR : 0) | (sights ? AIM : 0) | pulse; pulse = 0;
  const sprint = k("ShiftLeft", "ShiftRight") || sprintToggle || touch.sprint;
  return { seq, mx, mz, yaw: look.yaw, pitch: look.pitch,
    buttons: keysDown | mouse | thumbs | pad.buttons | (sprint ? SPRINT : 0) | (toggles.crouch ? CROUCH : 0) | (toggles.light ? LIGHT : 0) | (toggles.fly ? FLY : 0) };
}
