import { spawns } from "../../shared/map.ts";
import { copyBody, fits, newBody, step, wallsBetween } from "../../shared/sim.ts";
import { DT, HUD, HUMAN, NET, SOUND } from "../../shared/tuning.ts";
import * as audio from "./audio.ts";
import { clear, lockMouse, look, pollPad, sample, setup, toggles, type Action } from "./input.ts";
import { Net, where } from "./net.ts";
import { build } from "./scene.ts";
import { Walker } from "./walker.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SOLO_ONLY = !!import.meta.env.VITE_SOLO; // the preview page has no game server behind it
const canvas = $<HTMLCanvasElement>("view");
const world = (() => {
  try { return build(canvas); } catch (e) {
    $("error").textContent = "This browser has 3D graphics turned off, so BELOW can't run here. Try Chrome or Edge, or another device.";
    document.querySelectorAll("nav button, nav input").forEach((b) => { (b as HTMLButtonElement).disabled = true; });
    throw e;
  }
})();
const isTouch = matchMedia("(pointer: coarse)").matches;

const body = newBody(spawns[0]), before = newBody(spawns[0]);
const slip = { x: 0, y: 0, z: 0 }; // leftover server correction, eased away
let net: Net | null = null, mode: "none" | "solo" | "net" = "none", menu = true, busy = false;
let seq = 0, left = 0, eye = HUMAN.standEye, camY = 0, bob = 0;
let walker: Walker | null = null;
const strides = new Map<string, { x: number; z: number; d: number }>();
const people = new Map<string, ReturnType<typeof world.avatar>>();
const playing = () => mode !== "none" && !menu;

// Sprint bar
const bar = $("sprint");
bar.innerHTML = "<i></i>".repeat(HUD.sprintSegments);
const segs = [...bar.children] as HTMLElement[];
function drawBar() {
  const full = (body.stamina / HUMAN.sprintSeconds) * segs.length;
  segs.forEach((s, i) => { s.style.opacity = String(0.12 + 0.88 * Math.max(0, Math.min(1, full - i))); });
  bar.classList.toggle("on", playing() && !toggles.fly && body.stamina < HUMAN.sprintSeconds);
}

// Menu
$("keys").hidden = isTouch; $("thumbs").hidden = !isTouch;
const show = () => {
  $("menu").hidden = !menu; $("hud").hidden = menu; $("touch").hidden = menu || !isTouch;
  const inGame = mode !== "none";
  $("solo").hidden = inGame; $("online").hidden = inGame || SOLO_ONLY; $("resume").hidden = !inGame; $("leave").hidden = !inGame; $("fly").hidden = $("sound").hidden = mode !== "solo"; $("invite").hidden = mode !== "net"; $("invite").textContent = "Copy invite link";
  $("sound").textContent = `Sound test: ${walker ? "on" : "off"}`; $("sound").setAttribute("aria-pressed", String(!!walker));
  $("fly").textContent = `Fly through walls: ${toggles.fly ? "on" : "off"}`; $("fly").setAttribute("aria-pressed", String(toggles.fly));
  pick = -1; document.querySelector(".pick")?.classList.remove("pick");
};
const openMenu = () => { menu = true; clear(); if (document.pointerLockElement) document.exitPointerLock(); show(); };
const resume = () => { menu = false; (document.activeElement as HTMLElement | null)?.blur(); show(); lockMouse(canvas); };
const fail = (t: string) => { $("error").textContent = t; };

function enter(m: "solo" | "net") {
  mode = m; audio.start(); fail(""); toggles.crouch = toggles.fly = false; toggles.light = true;
  slip.x = slip.y = slip.z = 0; look.yaw = look.pitch = 0; seq = 0; left = 0;
  copyBody(before, body); camY = body.y; resume();
}
function quit(why = "") {
  const n = net; net = null; mode = "none"; toggles.fly = false; walker?.stop(); walker = null; strides.clear(); n?.leave();
  for (const a of people.values()) a.remove(); people.clear(); openMenu(); fail(why);
}
async function online(code: string | null) {
  if (busy) return; busy = true; fail(code ? "Joining..." : "Opening a room...");
  try {
    copyBody(body, newBody(spawns[0]));
    const n: Net = await Net.open(code, body, (x, y, z) => {
      if (Math.hypot(x, y, z) > 2) { slip.x = slip.y = slip.z = 0; copyBody(before, body); camY = body.y; return; }
      slip.x += x; slip.y += y; slip.z += z; before.x -= x; before.y -= y; before.z -= z;
    }, () => { if (net === n) quit("You were disconnected from the room."); });
    net = n; enter("net");
  } catch { fail(code ? `Couldn't join ${code}. Check the code and that the room is still open.` : "Couldn't reach the game server. Is it running?"); }
  busy = false;
}
const setFly = () => { if (mode !== "solo") return; toggles.fly = !toggles.fly; if (!toggles.fly) land(); show(); };
const setSound = () => { if (mode !== "solo") return; walker?.stop(); walker = walker ? null : new Walker(); show(); };
/** Coming out of fly mode inside a wall or outside the building puts you back at the start. */
function land() {
  if (!fits(body)) { copyBody(body, newBody(spawns[0])); look.yaw = look.pitch = 0; }
  copyBody(before, body); camY = body.y;
}

$("solo").onclick = () => { copyBody(body, newBody(spawns[0])); enter("solo"); };
$("host").onclick = () => online(null);
$("join").onsubmit = (e) => { e.preventDefault(); const c = $<HTMLInputElement>("code").value.trim().toUpperCase(); if (c.length === NET.codeLength) online(c); else fail("Room codes are 4 letters."); };
$("resume").onclick = resume;
$("leave").onclick = () => quit();
$("fly").onclick = () => { setFly(); resume(); };
$("sound").onclick = () => { setSound(); resume(); };
$("t-sneak").onclick = () => walker?.sneak();
$<HTMLInputElement>("volume").oninput = (e) => audio.setVolume(Number((e.target as HTMLInputElement).value));
$("invite").onclick = async () => {
  const link = `${location.origin}${location.pathname}?room=${net?.code}`;
  try { await navigator.clipboard.writeText(link); $("invite").textContent = "Copied. Send it to your friend"; } catch { fail(link); }
};
$<HTMLInputElement>("code").value = (new URLSearchParams(location.search).get("room") ?? "").toUpperCase().slice(0, NET.codeLength);
document.addEventListener("visibilitychange", () => audio.pause(document.hidden));
$("t-menu").onclick = openMenu;
$("t-crouch").onclick = () => { toggles.crouch = !toggles.crouch; };
$("t-light").onclick = () => { toggles.light = !toggles.light; };
$("t-fly").onclick = setFly;

let pick = -1;
function act(a: Action) {
  if (a === "menu") return mode === "none" ? undefined : menu ? resume() : openMenu();
  if (a === "fly") return setFly();
  if (a === "sound") return setSound();
  if (a === "sneak") return walker?.sneak();
  if (a === "back") return mode === "none" ? undefined : resume();
  const items = [...document.querySelectorAll<HTMLElement>("#menu button")].filter((b) => b.offsetParent);
  if (a === "accept") return (items[pick] ?? items[0])?.click();
  document.querySelector(".pick")?.classList.remove("pick");
  pick = pick < 0 ? 0 : (pick + (a === "down" ? 1 : items.length - 1)) % items.length;
  items[pick].classList.add("pick"); items[pick].scrollIntoView({ block: "nearest" });
}
setup(canvas, playing, act);

let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); world.pace((now - last) / 1000); last = now;
  pollPad(dt, playing(), act);

  if (mode !== "none") {
    left += dt;
    while (left >= DT) {
      left -= DT; copyBody(before, body);
      const i = sample(++seq);
      if (menu) { i.mx = i.mz = 0; i.buttons &= ~1; }
      if (mode === "solo") { if (!menu) step(body, i, true); }
      else if (net && !net.offline) { step(body, i); net.send(i); }
    }
  }

  // Camera: between the last two ticks, plus any correction still easing out
  const k = left / DT, ease = Math.exp(-dt * 14), cam = world.camera;
  slip.x *= ease; slip.y *= ease; slip.z *= ease;
  const mix = (a: number, b: number) => a + (b - a) * k;
  const x = mix(before.x, body.x) + slip.x, y = mix(before.y, body.y) + slip.y, z = mix(before.z, body.z) + slip.z;
  camY = toggles.fly || Math.abs(y - camY) > 1 ? y : camY + (y - camY) * Math.min(1, dt * 16); // smooths each stair
  eye += ((body.crouch ? HUMAN.crouchEye : HUMAN.standEye) - eye) * Math.min(1, dt * 12);
  const v = toggles.fly ? 0 : Math.hypot(body.vx, body.vz);
  const foot = Math.floor(bob / Math.PI); bob += v * dt * 1.55;
  if (playing() && Math.floor(bob / Math.PI) !== foot) audio.ownStep(body.crouch ? 0.05 : body.sprint ? 0.42 : 0.24); const sway = Math.min(1, v / HUMAN.walk);
  if (mode === "none") {
    const t = now / 1000; cam.position.set(-1.4 + Math.sin(t * 0.13) * 0.5, 1.6, 5.6); cam.rotation.set(-0.02, 0.3 + Math.sin(t * 0.17) * 0.12, 0);
  } else {
    cam.position.set(x, camY + eye + Math.abs(Math.sin(bob)) * 0.045 * sway, z);
    cam.rotation.set(look.pitch, look.yaw, Math.sin(bob) * 0.004 * sway);
  }
  audio.listen(cam.position.x, cam.position.y, cam.position.z, cam.rotation.y, cam.rotation.x);
  if (walker && playing()) walker.update(dt);
  world.marker.visible = !!walker && toggles.fly; if (walker) world.marker.position.set(walker.at.x, walker.at.y + 1, walker.at.z);
  world.hand.position.set(world.reach() + Math.sin(bob) * 0.012 * sway, -0.25 - Math.abs(Math.cos(bob)) * 0.014 * sway, -0.55);
  world.hand.visible = mode !== "none" && !toggles.fly;
  world.beam.intensity = toggles.light ? 60 : 0;

  if (net) {
    for (const [id, o] of net.others) {
      let a = people.get(id); if (!a) people.set(id, (a = world.avatar(o.name)));
      if (!o.snaps.length) continue;
      const p = where(o, now); a.set(p, o.crouch, o.light && o.connected, dt);
      const s = strides.get(id) ?? { x: p.x, z: p.z, d: 0 }; strides.set(id, s);
      const moved = Math.hypot(p.x - s.x, p.z - s.z); s.x = p.x; s.z = p.z; if (moved < 1) s.d += moved;
      if (s.d > SOUND.stride) { s.d = 0; audio.play("boot", { x: p.x, y: p.y + 0.1, z: p.z }, o.crouch ? 0.3 : o.sprint ? 1.15 : 0.8, o.crouch ? SOUND.crouchRange : SOUND.stepRange); }
    }
    for (const [id, a] of people) if (!net.others.has(id)) { a.remove(); people.delete(id); strides.delete(id); }
    $("top").textContent = `Room ${net.code}   ${net.count} ${net.count === 1 ? "player" : "players"}`;
    $("note").textContent = net.offline ? "Connection lost. Reconnecting..." : [...net.others.values()].some((o) => !o.connected) ? "A player lost connection" : "";
  } else { $("top").textContent = ""; 
    const e = cam.position, q = walker?.at;
    $("note").textContent = q ? `Sound test: ${Math.round(Math.hypot(q.x - e.x, q.y + 1 - e.y, q.z - e.z))} m away, ${wallsBetween({ x: q.x, y: q.y + 1, z: q.z }, e) ? "behind a wall" : "nothing in the way"}${walker!.sneaking ? `, silent for ${Math.ceil(walker!.sneaking)} s` : ""}` : toggles.fly ? "Flying" : "";
  }
  $("t-fly").hidden = mode !== "solo"; $("t-sneak").hidden = !walker; $("t-sneak").classList.toggle("on", !!walker?.sneaking);
  for (const [id, on] of [["t-crouch", toggles.crouch], ["t-light", toggles.light], ["t-fly", toggles.fly]] as const) $(id).classList.toggle("on", on);
  drawBar();
  world.draw(toggles.fly && mode === "solo");
}
show();
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { below: { body, look, toggles, get net() { return net; }, get people() { return people; }, get walker() { return walker; }, world, audio } });
