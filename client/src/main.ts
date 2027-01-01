import { BUILT, DUELS, MAPS, placeOf, world as loadMap } from "../../shared/maps/index.ts";
import { makeBreakers, makePuzzle } from "../../shared/puzzles.ts";
import { hasRoom, nextLevel, smoky, shutDoors, usable } from "../../shared/match.ts";
import { AIM, copyBody, FIRE, GEAR as THROW, HEAL, newBody, RELOAD, step, SWAP, USE, type Input } from "../../shared/sim.ts";
import type { GameEvent } from "../../shared/state.ts";
import { AMMO, CARDS, fitted, keyFor, needsCard, GEAR, PARTS, VESTS, WEAPONS } from "../../shared/items.ts";
import { price } from "../../shared/horde.ts";
import { BOOSTS, PERKS, DT, DUEL, HUD, HUMAN, HUNTED, PAWNS, MONSTER, NET, POWER, ROUND, SOUND, VALUABLES } from "../../shared/tuning.ts";
import * as audio from "./audio.ts";
import { music, nowPlaying } from "./music.ts";
import { makeHaunt } from "./haunt.ts";
import { admin, adminAct, closeAdmin, drawAdmin, isAdminOpen, openAdmin, PAGES, people as adminPeople, saved, WORDS, type Button } from "./admin.ts";
import { keyAt, makeKeypad, ROOM } from "./keypad.ts";
import { drawBubbles, hushAll, sayOver } from "./bubbles.ts";
import { board as hang, chosenBots, chosenHunt, chosenLevel, chosenMap, chosenGiant, onGiantPick, chosenMode, labelShop, onShop, onModePick, onBotsPick, onHunterPick, onLevelPick, onMapPick, clearRound, drawCrew, drawLobby, drawResults } from "./board.ts";
import { drawMap, noise as loudNoise, onMapTap, toggleMap } from "./minimap.ts";
import { closeOrders, drawOrders, heard as ordersHeard, isOrdersOpen, openOrders, ordersAct } from "./orders.ts";
import { drawHud, flash, nextGear, say } from "./hud.ts";
import { drawMarker } from "./marker.ts";
import { closeShop, isShopOpen, kitRows, openShop, picked, shopAct } from "./shop.ts";
import { bank } from "./stash.ts";
import { aboard } from "../../shared/hunted.ts";
import { closeInventory, drawInventory, inventoryAct, isInventoryOpen, openInventory } from "./inventory.ts";
import { closeWardrobe, isWardrobeOpen, myLook, openWardrobe, spin, turnRound, wardrobeAct } from "./wardrobe.ts";
import { benchAct, closeBench, drawBench, isBenchOpen, openBench } from "./bench.ts";
import { turnGun } from "./gunview.ts";
import { closeKit, isKitOpen, kit, onKit } from "./kit.ts";
import { change, closeSettings, isSettingsOpen, onSettings, settings } from "./settings.ts";
import { assist, clear, lockMouse, look, lower, padSeen, pollPad, role, sample, setup, toggles, type Action } from "./input.ts";
import { Net, Practice, where, type Hooks, type Session, type Snap } from "./net.ts";
import { raf } from "./raf.ts";
import type { VR } from "./vr.ts";
import { closePuzzle, isPuzzleOpen, openPuzzle, puzzleAct, puzzleTime } from "./puzzle.ts";
import { tapeMarks } from "./camcorder.ts";
import { build } from "./scene.ts";
import { GLOOM } from "./power.ts";
import { Walker } from "./walker.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SOLO_ONLY = !!import.meta.env.VITE_SOLO; // the preview page has no game server behind it
const canvas = $<HTMLCanvasElement>("view");
const world = (() => {
  try { return build(canvas); } catch (e) {
    $("error").textContent = "This browser has 3D graphics turned off, so BELOW can't run here. Try Chrome or Edge, or another device.";
    document.querySelectorAll("#menu button, #menu input").forEach((b) => { (b as HTMLButtonElement).disabled = true; });
    throw e;
  }
})();
const tape = tapeMarks();
const calm = { get matches() { return settings.calm; } };
const isTouch = matchMedia("(pointer: coarse)").matches;

let map = loadMap("bunker"); world.load(map);
const spawns = () => map.def.spawns;
/** Shows another map. */
function goTo(id: string) { if (id && id !== map.def.id) { map = loadMap(id); world.load(map); } }
/** Building a map stops the page for a moment, so the words go up first and the work starts once they are on screen. */
let loading = false;
function soon(id: string, then: () => void, ahead = false) {
  if (!id || id === map.def.id) return then();
  if (world.ready(loadMap(id))) { goTo(id); return then(); }
  if (loading) return; loading = true; $("loading").textContent = `Loading ${BUILT.find((x) => x.id === id)?.name.toLowerCase() ?? "the map"}`; $("loading").hidden = false;
  raf(() => setTimeout(() => { if (ahead) world.prepare(loadMap(id)); else goTo(id); loading = false; $("loading").hidden = true; then(); }, 60));
}
const body = newBody(spawns()[0]), before = newBody(spawns()[0]);
const slip = { x: 0, y: 0, z: 0 }; // leftover server correction, eased away
/** "look" is walking around alone with nothing at stake. "play" has a session: a room, or a round against the computer. */
let mode: "none" | "look" | "play" = "none", session: Session | null = null, menu = true, busy = false;
let seq = 0, left = 0, eye = HUMAN.standEye, camY = 0, bob = 0;
let walker: Walker | null = null;
const strides = new Map<string, { x: number; z: number; d: number }>();
// Kept, not made again for every pawn every frame. Steps: metres a stride, how loud, how far it carries (a stalker's only when it runs)
const PAWN_STANCE = { crouch: false, light: false, gun: "", parts: "", dead: false, down: false, leap: false, stunned: false, busy: false };
const PAWN_STEPS: Record<string, [number, number, number]> = { runner: [1.25, 0.7, 20], screamer: [1.25, 0.7, 20], crawler: [0.6, 0.4, 14], brute: [1.5, 1.5, 34], giant: [1.9, 2.6, 70], stalker: [1.3, 0.7, 16] };
const people = new Map<string, ReturnType<typeof world.avatar>>(), swarm = new Map<string, ReturnType<typeof world.avatar>>();
const scatter = () => { for (const l of [people, swarm]) { for (const a of l.values()) a.remove(); l.clear(); } };
/** Hunted or Zombies: the small monsters are about. */
const tagged = new Map<string, string>(); let fresh = false;
/** Turned to face the longest open look, after coming back somewhere new. */
const openLook = (at: { x: number; y: number; z: number }) => { let far = 0; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, e = { x: at.x, y: at.y + 1.6, z: at.z }, t = map.firstHit(e, { x: e.x - Math.sin(a) * 20, y: e.y, z: e.z - Math.cos(a) * 20 }, shutDoors(session!.state)); if (t > far) { far = t; look.yaw = a; } } look.pitch = 0; };
const duel = () => session?.state.mode === "duel";
const isHunted = () => !!session && session.state.mode !== "heist";
// Without a second drawing surface the menu is still a plain painted board made of page elements
const board = (() => { try { const b = hang($<HTMLCanvasElement>("board"), $("menu")); $("menu").classList.add("lit"); return b; } catch { return null; } })();
/** Set while the game is in a headset. `putting`: the headset is being put on, so the flat picture waits. */
let vr: VR | null = null, putting = false, canVR = false;
const playing = () => mode !== "none" && !menu && !isPuzzleOpen() && !isInventoryOpen() && !isBenchOpen() && !isWardrobeOpen() && !isShopOpen() && !isOrdersOpen() && !isAdminOpen();
const me = () => session?.me ?? null;
const phase = () => session?.state.phase ?? "";
/** Guns work in a round and in the hall before it. */
const armed = () => phase() === "play" || phase() === "lobby";
const host = () => !!session && session.state.host === session.id;

/** What someone is holding, as a WEAPONS key, or "". */
const held = (p: { hands: string; primary: string; secondary: string } | null | undefined) => (p?.hands === "primary" ? p.primary : p?.hands === "secondary" ? p.secondary : "");
const partsOf = (p: { hands: string; parts1: string; parts2: string } | null | undefined) => (p?.hands === "primary" ? p.parts1 : p?.hands === "secondary" ? p.parts2 : "");
const loaded = (p: { hands: string; mags: { [i: number]: number } }) => p.mags[p.hands === "primary" ? 0 : 1] ?? 0;

// Sprint bar
const bar = $("sprint");
bar.innerHTML = "<i></i>".repeat(HUD.sprintSegments);
const segs = [...bar.children] as HTMLElement[];
function drawBar() {
  const most = me()?.monster ? MONSTER.sprintSeconds : HUMAN.sprintSeconds, full = (body.stamina / most) * segs.length;
  segs.forEach((s, i) => { s.style.opacity = String(0.12 + 0.88 * Math.max(0, Math.min(1, full - i))); });
  bar.classList.toggle("on", playing() && !toggles.fly && body.stamina < most && (!session || session.active));
}

// Putting the game on the home screen. Chrome hands over its own prompt; on an iPhone, and anywhere without one, the sign says where to tap
type Install = Event & { prompt: () => Promise<unknown> }; let install: Install | null = null;
const installed = () => matchMedia("(display-mode: fullscreen) and (not (pointer: none))").matches && !document.fullscreenElement || matchMedia("(display-mode: standalone)").matches || !!(navigator as { standalone?: boolean }).standalone;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); install = e as Install; show(); }); addEventListener("appinstalled", () => { install = null; $("homebtn").dataset.done = "1"; show(); });
$("homebtn").onclick = async () => {
  if (install) { const p = install; install = null; await p.prompt().catch(() => {}); return show(); }
  fail(/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? "Tap your browser's Share button, then Add to Home Screen." : "Open your browser's menu, then tap Add to Home screen."); $("error").classList.add("wait"); board?.refresh();
};

// A headset. Its code is only fetched when someone presses the sign
const onQuest = /OculusBrowser|Quest/.test(navigator.userAgent);
const askVR = () => navigator.xr?.isSessionSupported("immersive-vr").then((yes) => { canVR = yes || onQuest; document.body.classList.toggle("headset", canVR); if (canVR) show(); }).catch(() => {});
if (location.protocol === "http:" && !/^(localhost|127\.|\[)/.test(location.hostname)) location.protocol = "https:"; // a browser only opens VR on a secure page
// On a Quest the sign is always there, whatever its browser answers, so that pressing it can say what is wrong
if (onQuest) { canVR = true; document.body.classList.add("headset"); void import("./vr.ts"); /* ready before the press, which only counts for a few seconds */ queueMicrotask(() => show()); }
askVR(); navigator.xr?.addEventListener?.("devicechange", askVR);
/** Why VR didn't open, in words someone can act on. */
const whyNot = (e: unknown) => { const name = (e as Error)?.name ?? ""; return name === "NotSupportedError" ? "This browser says it can't open VR. Update the Meta Quest Browser, then try again." : name === "SecurityError" || name === "NotAllowedError" ? "VR is blocked for this page. Tap the lock next to the address, allow VR, and reload." : name === "InvalidStateError" ? "VR is already open in another tab. Close it and try again." : `VR didn't open: ${name || "error"} ${String((e as Error)?.message ?? e).slice(0, 90)}`; };
$("vrbtn").onclick = async () => {
  if (vr || putting) return; if (!navigator.xr) return fail("This browser has VR switched off. Update the Meta Quest Browser, and open the page in it, not inside another app."); putting = true; audio.start(); fail("Starting VR...");
  try {
    const { enterVR } = await import("./vr.ts");
    vr = await enterVR({
      world, frame: () => frame(performance.now()), ended: () => { const was = vr; vr = null; putting = false; if (was) { flat(); mirrored = null; openMenu(); } },
      me, match: () => session?.state ?? null, map: () => map, host, mode: () => mode, menu: () => menu, dialog: () => (isPuzzleOpen() ? "puzzle" : ""),
      act, playing, resume, solo: () => $("practice").click(), start: () => $("ready").click(), kit: () => (inMode() === "zombies" || inMode() === "duel" ? kitRows(shopped, inMode() === "duel" ? "hunted" : "zombies") : []), tally: () => { if (session) tally(); }, code: () => (session instanceof Net ? session.code : ""), quit: () => quit(), goal: needed, pad, admin: { get on() { return admin.on; }, said: () => admin.said, to: () => adminPeople(session!.state, session!.id).find(([id]) => id === admin.to)?.[1] ?? "You", next: () => { const l = adminPeople(session!.state, session!.id); admin.to = l[(l.findIndex(([id]) => id === admin.to) + 1) % l.length][0]; }, pages: PAGES, ask: press }, grab: (id) => doAct("grab", id), named: nameItem, why: () => $("error").textContent ?? "", threat: () => (threat ? { angle: from(threat), text: threat.text } : null), own: (name, loud) => audio.own(name as "dry", loud),
    });
    const { session: worn } = vr, wake = () => { if (worn.visibilityState !== "hidden") audio.pause(false); }; worn.addEventListener("visibilitychange", wake); wake(); // the page itself may count as hidden behind the headset
    mirrored?.remove(); mirrored = null; closeInventory(); closeBench(); closeWardrobe(); climb = drift = 0; fail(""); if (mode !== "none" && menu) resume(); show(); vr.go();
  } catch (e) { console.warn(e); fail(whyNot(e)); }
  putting = false; if (!vr) flat();
};

// Menu
$("keys").hidden = isTouch; $("thumbs").hidden = !isTouch;
const label = (id: string, t: string, on = false) => { $(id).textContent = t; $(id).setAttribute("aria-pressed", String(on)); $(id).dataset.metal = on ? "brass" : "zinc"; };
const canShare = isTouch && !!navigator.share;
const tally = () => { if (!session) return clearRound(); const m = session.state; if (phase() === "lobby") drawLobby(m, session.id); else if (phase() === "results") drawResults(m, session.id); else drawCrew(m, session.id); };
const show = () => {
  $("menu").hidden = !menu; $("hud").hidden = menu; $("touch").hidden = menu || !isTouch;
  const idle = mode === "none", room = session instanceof Net, code = $<HTMLInputElement>("code");
  $("practice").hidden = $("solo").hidden = !idle; $("resume").hidden = idle; $("leave").hidden = idle; $("fly").hidden = $("sound").hidden = mode !== "look"; $("invite").hidden = !room;
  $("vrbtn").hidden = !canVR || !!vr; $("homebtn").hidden = !idle || installed() || !!$("homebtn").dataset.done || !(install || isTouch); $("host").hidden = !idle || SOLO_ONLY; $("go").hidden = !idle; $("join").hidden = (!idle && !room) || SOLO_ONLY;
  // The plate you type a code into is the plate you read it off once you're in
  code.readOnly = room; if (room) code.value = session!.code; code.dataset.stamp = code.value.toUpperCase();
  $("invite").textContent = canShare ? "Send invite link" : "Copy invite link";
  label("sound", `Sound test: ${walker ? "on" : "off"}`, !!walker); label("fly", `Fly through walls: ${toggles.fly ? "on" : "off"}`, toggles.fly);
  setPick(null); tally(); board?.refresh(); if (menu) board?.aimAt(items()[0]);
};
const openMenu = () => { menu = true; clear(); if (document.pointerLockElement) document.exitPointerLock(); show(); };
/** Where a phone allows it, go full screen and hold it sideways. iPhones don't, so they get a message instead. */
const sideways = () => { if (!isTouch || vr) return; const o = screen.orientation as ScreenOrientation & { lock?: (w: string) => Promise<void> }; document.documentElement.requestFullscreen?.().then(() => o.lock?.("landscape")).catch(() => {}); };
const resume = () => { menu = false; sideways(); (document.activeElement as HTMLElement | null)?.blur(); show(); if (!vr) lockMouse(canvas); };
const fail = (t: string) => { pad.say(t); $("error").textContent = t; $("error").classList.toggle("wait", t.endsWith("...")); board?.refresh(); };
const settle = () => { slip.x = slip.y = slip.z = 0; copyBody(before, body); camY = body.y; };

function enter(m: "look" | "play") {
  mode = m; audio.start(); fail(""); toggles.crouch = toggles.fly = false; toggles.light = true;
  look.yaw = look.pitch = 0; seq = 0; left = 0; settle();
}
function quit(why = "") {
  speechSynthesis?.cancel();
  const n = session; session = null; mode = "none"; unhaunt(); toggles.fly = false; walker?.stop(); walker = null; strides.clear(); closePuzzle(); closeInventory(); closeBench(); closeWardrobe(); closeShop(); closeAdmin(); admin.on = false; admin.said = ""; hushAll(); audio.hush(); n?.leave(); wasPhase = "";
  scatter(); openMenu(); fail(why);
}
const hooks = (mine: () => boolean): Hooks => ({
  moved: (x, y, z) => { if (Math.hypot(x, y, z) > 2) return settle(); slip.x += x; slip.y += y; slip.z += z; before.x -= x; before.y -= y; before.z -= z; },
  event: (e) => { if (mine()) happened(e); },
  admin: (a) => { if (mine()) answered(a); },
  closed: () => { if (mine()) { quit("You were disconnected from the room."); } },
});
async function online(code: string | null) {
  if (busy) return; busy = true; fail(code ? "Joining..." : "Opening a room...");
  try {
    const at = session ? newBody([0, 0, 0]) : body; if (!session) copyBody(body, newBody(spawns()[0]));
    const n: Net = await Net.open(code, at, hooks(() => session === n)); if (session) { quit(); copyBody(body, at); n.body = body; } // from the keypad in the hall: out of his own room only once the other one let him in
    session = n; vr?.shut(); if (saved()) n.ask("admin", saved()); if (!code) { n.ask("level", chosenLevel()); n.ask("bots", chosenBots()); n.ask("mode", chosenMode()); n.ask("map", chosenMap()); n.ask("giant", chosenGiant()); if (chosenHunt()) n.ask("bot", "host"); } n.ask("kit", kit()); n.ask("bring", picked()); if (myLook()) n.ask("look", myLook()); enter("play"); resume(); pad.clear(); say(code ? "Try a gun while you wait" : "Send an invite from the menu, then start at the board");
  } catch (e) {
    const status = Number((e as { code?: number })?.code ?? 0); // 1006: the page loads but live connections are cut. 520 to 529: the server answered, and said no
    fail(status === 1006 ? "This network is blocking live connections, so online play won't work on it. Play alone still does."
      : status >= 520 && status < 530 ? (code ? `There's no open room called ${code}. Rooms close when everyone leaves or the game updates.` : "The game server couldn't open a room. Try again.")
      : "Couldn't reach the game server. It may be waking up, so try again in a minute. If it keeps happening, this network is blocking it.");
  }
  busy = false;
}
const setFly = () => { if (mode !== "look") return; toggles.fly = !toggles.fly; if (!toggles.fly) land(); show(); };
const setSound = () => { if (mode !== "look") return; walker?.stop(); walker = walker ? null : new Walker(); show(); };
/** Coming out of fly mode inside a wall or outside the building puts you back at the start. */
function land() {
  if (!map.fits(body)) { copyBody(body, newBody(spawns()[0])); look.yaw = look.pitch = 0; }
  settle();
}

$("practice").onclick = () => soon({ hunted: "bunker", zombies: "clinic" }[chosenMode()] ?? chosenMap(), () => { copyBody(body, newBody(spawns()[0])); const p: Practice = new Practice(chosenMap(), chosenLevel(), body, hooks(() => session === p), chosenBots(), chosenHunt(), kit(), chosenMode(), () => picked(chosenMode()), chosenGiant()); session = p; enter("play"); resume(); });
$("solo").onclick = () => soon(chosenMap(), () => { copyBody(body, newBody(spawns()[0])); enter("look"); resume(); });
$("host").onclick = () => online(null);
/** The keypad by the mirror, and the one in the headset. Four letters are a room, anything longer the secret code. */
const pad = makeKeypad((code) => { if (code.length === ROOM) { if (session instanceof Net && session.code === code) return pad.say("You're in this room"); void online(code); } else if (code.length < ROOM) pad.say("Room codes are 4 letters"); else if (session) { pad.say("Checking..."); typed = code.trim(); session.ask("admin", typed); } else pad.say("Start a game first"); }, (k) => audio.own(k === "ok" ? "latch" : "beep", 0.4));
let typed = "";
/** The server's word on the code, or on what a button did. */
function answered(a: { open: boolean; said: string }) {
  const fresh = a.open && !admin.on; if (a.said in WORDS) { if (a.open && typed) saved(typed); if (a.said === "no" && !typed) saved(null); if (typed) pad.say(WORDS[a.said]); typed = ""; if (fresh) say("Admin is on. Open it with the button, the ` key, or both sticks"); } admin.on = a.open; admin.said = WORDS[a.said] ?? a.said; drawAdmin(); if (!isAdminOpen() && !fresh && !(a.said in WORDS)) say(admin.said);
}
const press = (b: Button) => session?.ask("boss", { do: b.do, to: admin.to, what: b.what ?? "" });
function openBoss() {
  if (!session || vr || isPuzzleOpen()) return; clear(); if (menu) resume(); openAdmin({ ask: press, unlock: (c) => { typed = c; admin.said = "Checking..."; drawAdmin(); session?.ask("admin", c); }, lock: () => { saved(null); admin.on = false; admin.said = ""; drawAdmin(); closeAdmin(); }, match: () => session?.state ?? null, me: () => session?.id ?? "", closed: () => { clear(); if (!menu) lockMouse(canvas); } }); if (document.pointerLockElement) document.exitPointerLock();
}
$("t-admin").onclick = openBoss;
// Without a keyboard, and without a word about it anywhere: five taps on the title
let taps = 0, tapped = 0; $("title").addEventListener("pointerdown", () => { const t = performance.now(); taps = t - tapped < 700 ? taps + 1 : 1; tapped = t; if (taps >= 5) { taps = 0; openBoss(); } });
$("join").onsubmit = (e) => { e.preventDefault(); if (mode !== "none") return; const c = $<HTMLInputElement>("code").value.trim().toUpperCase(); if (c.length === NET.codeLength) online(c); else fail("Room codes are 4 letters."); };
$("ready").onclick = () => { session?.ask("go", true); resume(); };
$("resume").onclick = resume;
$("leave").onclick = () => quit();
$("fly").onclick = () => { setFly(); resume(); };
$("sound").onclick = () => { setSound(); resume(); };
$("t-sneak").onclick = () => walker?.sneak();
$<HTMLInputElement>("volume").oninput = (e) => audio.setVolume(Number((e.target as HTMLInputElement).value));
$("invite").onclick = async () => {
  const link = `${location.origin}${location.pathname}?room=${session?.code}`;
  if (canShare) return navigator.share({ title: "BELOW", url: link }).catch(() => {}); // closing the share sheet isn't an error
  try { await navigator.clipboard.writeText(link); $("invite").textContent = "Copied. Send it to your friend"; board?.refresh(); } catch { fail(link); }
};
$<HTMLInputElement>("code").value = (new URLSearchParams(location.search).get("room") ?? "").toUpperCase().slice(0, NET.codeLength);
$("code").oninput = () => { $("code").dataset.stamp = $<HTMLInputElement>("code").value.toUpperCase(); board?.refresh(); };
document.addEventListener("visibilitychange", () => audio.pause(document.hidden && !vr && !putting));
$("t-menu").onclick = openMenu;
$("t-crouch").onclick = () => { toggles.crouch = !toggles.crouch; };
$("t-light").onclick = () => { toggles.light = !toggles.light; };
$("t-fly").onclick = setFly;

const items = () => [...document.querySelectorAll<HTMLElement>(isKitOpen() ? "#kit button" : isSettingsOpen() ? "#settings button" : "#menu button, #volume")].filter((b) => b.offsetParent && !(b as HTMLButtonElement).disabled);
let pick: HTMLElement | null = null;
function setPick(el: HTMLElement | null) { pick?.classList.remove("pick"); pick = el; el?.classList.add("pick"); }
function act(a: Action) {
  if (isPuzzleOpen()) { if (a === "menu") return puzzleAct("back"); if (["up", "down", "left", "right", "accept", "back"].includes(a)) puzzleAct(a as "up"); return; }
  if (isSettingsOpen() && (a === "menu" || a === "back")) return closeSettings();
  if (isKitOpen() && (a === "menu" || a === "back")) return closeKit();
  if (isBenchOpen()) { if (a === "menu" || a === "bag") closeBench(); else if (["up", "down", "left", "right", "accept", "back"].includes(a)) benchAct(a as "up"); return; }
  if (isShopOpen()) { if (a === "menu" || a === "bag") closeShop(); else if (["up", "down", "left", "right", "accept", "back"].includes(a)) shopAct(a as "up"); return; }
  if (isWardrobeOpen()) { if (a === "menu" || a === "bag") closeWardrobe(); else if (["up", "down", "left", "right", "accept", "back"].includes(a)) wardrobeAct(a as "up"); return; }
  if (isAdminOpen()) { if (a === "menu" || a === "bag" || a === "admin") closeAdmin(); else if (["up", "down", "left", "right", "accept", "back"].includes(a)) adminAct(a as "up"); return; }
  if (a === "admin") return openBoss();
  if (isOrdersOpen()) { if (a === "menu" || a === "bag" || a === "map") closeOrders(); else if (["up", "down", "left", "right", "accept", "back"].includes(a)) ordersAct(a as "up"); return; }
  if (a === "map") { if (!command()) toggleMap(); return; }
  if (a === "bag") return bag();
  if (isInventoryOpen()) { if (a === "menu") closeInventory(); else if (["up", "down", "left", "right", "accept", "back", "drop"].includes(a)) inventoryAct(a as "up"); return; }
  if (a === "drop") return;
  if (a === "slot1" || a === "slot2" || a === "slot0") return doAct("hands", a === "slot1" ? "primary" : a === "slot2" ? "secondary" : "");
  if (a === "gear") { const p = me(); if (p && !p.monster) doAct("gear", nextGear(p)); return; }
  if (a === "menu") return mode === "none" ? undefined : menu ? resume() : openMenu();
  if (a === "fly") return setFly();
  if (a === "sound") return setSound();
  if (a === "sneak") return walker?.sneak();
  if (a === "back") return mode === "none" ? undefined : resume();
  const list = items(), vol = $<HTMLInputElement>("volume");
  if (a === "accept") return (pick ?? list[0])?.click();
  if (pick === vol && (a === "left" || a === "right")) { a === "left" ? vol.stepDown() : vol.stepUp(); return audio.setVolume(Number(vol.value)); }
  const at = pick ? list.indexOf(pick) : -1;
  setPick(list[at < 0 ? 0 : (at + (a === "down" || a === "right" ? 1 : list.length - 1)) % list.length]);
  pick!.scrollIntoView({ block: "nearest" }); board?.aimAt(pick);
}
// The flashlight is the pointer: mouse, finger, keyboard focus and right stick all move the same beam
const point = (e: PointerEvent) => { if (!board) return; const o = $("board").getBoundingClientRect(); setPick(null); board.aim(e.clientX - o.left, e.clientY - o.top); };
$("menu").addEventListener("pointermove", point); $("menu").addEventListener("pointerdown", point);
$("menu").addEventListener("focusin", (e) => { if ((e.target as HTMLElement).matches(":focus-visible")) { setPick(null); board?.aimAt(e.target as HTMLElement); } });
function aim(dx: number, dy: number) {
  if (isWardrobeOpen()) return turnRound(dx * 0.006);
  if (isBenchOpen()) return turnGun(dx * 0.4, dy * 0.4);
  if (!board || !menu) return; const box = $("board");
  board.aim(Math.max(0, Math.min(box.clientWidth, board.at.x + dx)), Math.max(0, Math.min(box.clientHeight, board.at.y + dy)));
  const el = board.spot(); if (el !== pick) setPick(el);
}
addEventListener("resize", () => board?.refresh());
setup(canvas, () => playing() && !vr, act, () => isInventoryOpen());

onSettings((o) => { look.speed = o.sensitivity; look.invert = o.invert; world.setEffect(o.camera === "off" ? 0 : o.camera === "light" ? 0.45 : 1); world.setQuality(o.quality); });
onKit((k) => { if (mode === "play") session?.ask("kit", k); });
onModePick((m) => { if (mode === "play") session?.ask("mode", m); });
/** The mode of the room, or the one picked on the menu. */
const inMode = () => session?.state.mode ?? chosenMode();
const shopped = () => { if (mode === "play") session?.ask("bring", picked(inMode())); labelShop(); };
onShop(() => openShop(inMode(), shopped, () => {}));
onGiantPick((on) => { if (mode === "play") session?.ask("giant", on); });
onLevelPick((l) => { if (mode === "play") session?.ask("level", l); });
onBotsPick((n) => { if (mode === "play") session?.ask("bots", n); });
onHunterPick((who) => { if (mode === "play") session?.ask("bot", who); });
onMapPick((id) => { if (mode === "play") session?.ask("map", id); });
/** Opens the Alpha's map for whoever plays him in Hunted, dead or alive. */
function command() {
  const p = me(); if (!p?.monster || session?.state.mode !== "hunted" || phase() !== "play" || menu) return false; if (vr) { say("The Alpha's map only works outside VR"); return true; }
  clear(); openOrders(map, p, (what) => doAct("order", what), () => { clear(); if (!menu) lockMouse(canvas); }); if (document.pointerLockElement) document.exitPointerLock(); return true;
}
onMapTap(command);
const doAct = (what: string, thing: string) => session?.ask("act", { do: what, what: thing });
/** Opens or shuts the bag. The round keeps going, so you stop walking but nothing else waits. */
function bag() {
  if (isInventoryOpen()) { closeInventory(); return true; }
  const p = me(); if (menu || isPuzzleOpen() || !p || p.monster || p.status !== "up" || phase() !== "play") return false;
  clear(); openInventory(session!.state, p, doAct, () => { clear(); if (!menu) lockMouse(canvas); }); if (document.pointerLockElement) document.exitPointerLock(); return true;
}
$("t-bag").onclick = bag;

// ---- what happens in a round

/** For the middle of a sentence: small letters, except in SMG and the like. */
const small = (name: string) => name.replace(/\b[A-Z][a-z]+/g, (w) => w.toLowerCase());
/** What a thing is called when you pick it up. */
function nameItem(kind: string) {
  const [k, sub] = kind.split(":"), v = VALUABLES[kind];
  return v ? `${v.name}, ${dollars(v.value)}` : WEAPONS[kind]?.name ?? GEAR[kind]?.name ?? VESTS[kind]?.name ?? (k === "ammo" ? AMMO[sub as keyof typeof AMMO]?.name : k === "card" ? CARDS[sub]?.name : k === "part" ? PARTS[sub]?.name : k === "medkit" ? "Medkit" : k === "bandage" ? "Bandage" : kind);
}
let leftBench = false, leftMirror = false, leftShop = false, mirrored: ReturnType<typeof world.avatar> | null = null, fitting = 0, windup = 0, darkUntil = 0, staticUntil = 0, gloom = 1, glare = 1, struck = 0, fell = 0, yawWas = 0, pitchWas = 0, tear = 0, dazzle = 0, trauma = 0, pitchKick = 0, climb = 0, drift = 0, landed = 0, lean = 0, clicks = 0;
/** Which side something is on, clockwise from where you look. */
const from = (o: { x: number; z: number }) => { const a = look.yaw - Math.atan2(world.camera.position.x - o.x, world.camera.position.z - o.z); return Math.atan2(Math.sin(a), Math.cos(a)); };
const haunt = makeHaunt(); let ghost: ReturnType<typeof world.avatar> | null = null, hurtAt = 0;
const unhaunt = () => { haunt.reset(); ghost?.remove(); ghost = null; };
const shake = (n: number) => { trauma = Math.min(1, trauma + n); };
/** Where your own shots leave the gun, in the building. */
const muzzle = () => { if (vr) return vr.muzzle.clone(); const c = world.camera, m = world.mine.muzzle(); return m.applyMatrix4(c.matrixWorld); };
let threat: { x: number; z: number; text: string; until: number } | null = null, siren = 0, chirp = 2;
const things = world.things, dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
const nameOf = (id: string) => session?.state.players.get(id)?.name ?? "Someone";
const wears = (id: string) => session?.state.looks.get(id) ?? "";
const short = (id: string) => nameOf(id).replace(" (bot)", "");
const at = (id: string, up = 1.2) => { const w = id.startsWith("pawn:") ? session!.state.pawns.get(id.slice(5)) : null; if (w) return { x: w.x, y: w.y + up, z: w.z }; const p = session!.state.players.get(id); return p ? { x: p.x, y: p.y + up, z: p.z } : { x: 0, y: 1, z: 0 }; };
function happened(e: GameEvent) {
  const s = session!, mine = "id" in e && e.id === s.id, hunter = !!me()?.monster;
  switch (e.e) {
    case "start": if (duel()) { say(`First to ${DUEL.kills} kills. It gets dark now and then`); break; } if (s.state.mode === "zombies") { say("They come in through the boards. Kills earn money, money buys guns and doors"); break; } if (isHunted()) { say(hunter ? "You are the Alpha. Stop them, and use your map to send the small ones" : Object.values(Object.fromEntries(s.state.players)).some((q) => q.monster) ? "The Alpha is already loose. Power up four computers, then take the elevator out" : "Power up four computers, defend them, then take the elevator out"); break; } say(hunter ? "You are the monster. Don't let them out." : `There are ${s.state.terminals.length} computers. Get any ${s.state.need} working, then get out.`); break;
    case "shot": {
      const shooter = s.state.players.get(e.id), gun = shooter ? fitted(e.weapon, partsOf(shooter)) : WEAPONS[e.weapon], from = mine ? muzzle() : people.get(e.id)?.muzzle() ?? at(e.id, 1.4), loud = e.weapon === "smg" ? 0 : 1;
      for (const t of e.to) things.shot(from, { x: t[0], y: t[1], z: t[2] }, e.hit && phase() === "play", loud);
      if (mine) { if (e.hit && phase() === "lobby") audio.own("ding", 0.5); } // only the metal targets on the range: Gus wants no sound or mark for hitting a monster
      else { audio.play(`shot:${e.weapon}`, from, gun.noise < WEAPONS[e.weapon].noise * 0.6 ? 0.8 : 1.7, gun?.noise ?? SOUND.farRange); world.flash.position.set(from.x, from.y, from.z); world.flash.intensity = 40 * (gun.flash ?? 1); if (hunter && Math.hypot(from.x - body.x, from.z - body.z) < gun.noise) threat = { ...from, text: "Gunfire", until: performance.now() + 2500 }; }
      if (e.hit && phase() === "play" && !isHunted()) for (const [id, a] of people) if (a.monster || id !== e.id) { const q = a.root.position, t = e.to[0]; if (Math.hypot(q.x - t[0], q.z - t[2]) < 1) a.hurt(); }
      break;
    }
    case "say": if (!hunter) { sayOver(e.id, e.text); if (vr) say(`${short(e.id)}: ${e.text}`); } break;
    case "answer": if (e.to === s.id) say(e.off ? `${short(e.id)} stopped following you` : e.yes ? `${short(e.id)} is coming with you` : `${short(e.id)} would rather go alone`); break;
    // Hunted
    case "vent": { const p = { x: e.at[0], y: e.at[1] + 1.6, z: e.at[2] }; audio.play("knock", p, 1.3, 34); setTimeout(() => audio.play("creak", p, 0.9, 30), 420); if (Math.hypot(p.x - body.x, p.z - body.z) < 32 && Math.abs(e.at[1] - body.y) < 3) threat = { ...p, text: "Something is coming", until: performance.now() + 2400 }; break; }
    case "bite": { const p = at(`pawn:${e.pawn}`, 1.5); swarm.get(e.pawn)?.swing(); audio.play("jaw", p, 0.9, 18); break; }
    case "scream": { const p = at(`pawn:${e.pawn}`, 1.6), far = Math.hypot(p.x - body.x, (p.y - 1.6 - body.y) * 2, p.z - body.z); swarm.get(e.pawn)?.scream(); audio.play("snarl", p, 2.6, 70); audio.play("charge", p, 1.4, 60); if (far < 16) { shake(0.3 * (1 - far / 16)); tear = Math.max(tear, 0.7 * (1 - far / 16)); } if (far < 45) threat = { ...p, text: "It's calling the others. Shoot it", until: performance.now() + 2200 }; break; }
    // The next wave: one far howl from the side it comes, then claws on concrete
    case "wave": { const p = { x: e.at[0], y: e.at[1] + 1.6, z: e.at[2] }; audio.play("snarl", p, 2.8, 95); audio.play("charge", p, 1.5, 80); for (let i = 0; i < 5; i++) setTimeout(() => audio.play("claw", { ...p, y: e.at[1] + 0.1 }, 1 + i * 0.25, 60), 900 + i * (330 - e.n * 50)); threat = { ...p, text: e.n < 3 ? "They're coming from there" : "The worst of them are coming", until: performance.now() + HUNTED.hush * 1000 + 1500 }; say(`Wave ${e.n} of 3`); break; }
    case "rise": { const p = at(`pawn:${e.pawn}`, 0.8); audio.play("creak", p, 1.2, 24); audio.play("snarl", p, 1.3, 30); break; }
    case "squeal": swarm.get(e.pawn)?.hurt(); audio.play("grunt", at(`pawn:${e.pawn}`, 1.4), 0.55, 18); break;
    case "splat": swarm.get(e.pawn)?.hurt(); audio.play("snarl", at(`pawn:${e.pawn}`, 1.2), 0.7, 24); break;
    // Zombies
    case "round": if (e.n) { audio.play("growl", { x: body.x + 14, y: 1.6, z: body.z + 9 }, 2.4, 90); audio.own("relay", 0.5); say(e.kind === "crawler" ? `Round ${e.n}. Crawlers, lots of them` : e.kind === "stalker" ? `Round ${e.n}. Stalkers. Stay together` : `Round ${e.n}`); } else { audio.own("solved", 0.45); say(`Round ${s.state.round} is over`); } break;
    case "buy": if (!mine) { if (e.ok) audio.play("take", at(e.id), 0.6, 14); if (e.ok && e.what === "power") { audio.own("relay", 1); say(`${nameOf(e.id)} turned the power on`); } break; } if (!e.ok) { audio.own("fail", 0.35); break; } audio.own(e.what === "power" ? "relay" : e.what === "door" ? "latch" : "take", e.what === "power" ? 1 : 0.7); say(e.what === "refill" ? "Filled up" : e.what === "power" ? "The power is on. Perks and the upgrade bench work now" : e.what === "door" ? "Way open" : e.what === "box" ? "Something is coming out" : e.what[0] === "+" ? `${WEAPONS[e.what.slice(1)].name} upgraded` : PERKS[e.what] ? `${PERKS[e.what].name}: ${PERKS[e.what].what.toLowerCase()}` : WEAPONS[e.what]?.name ?? ""); break;
    case "boost": audio.own("solved", 0.6); say(BOOSTS[e.what].name); break;
    case "plank": { const d = map.def.doors[e.door]; audio.play("knock", { x: d.at[0], y: d.at[1] + 1.2, z: d.at[2] }, 0.8, 16); break; }
    case "slip": { const t = map.def.terminals[s.state.terminals[e.spot]?.spot ?? 0].at; if (mine) audio.own("fail", 0.5); else audio.play("fail", { x: t[0], y: t[1], z: t[2] }, 0.9, HUNTED.slipNoise); break; }
    case "hunted": news(e.what); break;
    case "bang": { const p = { x: e.at[0], y: e.at[1], z: e.at[2] }; things.fx.bang(e.kind, p); audio.play("bang", p, e.kind === "flash" ? 2 : 0.6, SOUND.farRange); if (e.kind === "flash" && map.firstHit(world.camera.position, { ...p, y: p.y + 0.3 }, shutDoors(s.state)) >= 1) { const d = world.camera.position.distanceTo(p as any); dazzle = Math.max(dazzle, (hunter ? 1.6 : 0.8) * Math.max(0, 1 - d / 16)); shake(0.5 * Math.max(0, 1 - d / 14)); } break; }
    case "door": { const d = map.def.doors[e.door], p = { x: d.at[0], y: d.at[1] + 1, z: d.at[2] }; audio.play(e.how === "break" ? "crack" : e.how === "locked" ? "locked" : e.how === "card" || e.how === "pick" || e.how === "jam" ? "latch" : e.how === "barricade" ? "knock" : e.open ? "latch" : "wood", p, e.how === "break" ? 2 : 0.9, e.how === "break" ? SOUND.farRange : 16); if (e.how === "break") shake(0.35 * Math.max(0, 1 - Math.hypot(p.x - body.x, p.z - body.z) / 10)); break; }
    case "sense": { const p = { x: e.at[0], y: e.at[1], z: e.at[2] }; audio.play("sense", p, 1.4, 60); if (!hunter) { say("Your motion sensor picked something up"); threat = { ...p, text: "Movement", until: performance.now() + 3000 }; } break; }
    case "echo": if (!mine) break; things.fx.ping(e.at, 2); audio.own("ding", 0.6); if (!e.at.length) say("Nobody is moving nearby"); break;
    case "noise": { const p = { x: e.at[0], y: e.at[1] + 0.2, z: e.at[2] }; if (e.kind === "steps") for (const d of [0, 420, 860, 1270]) setTimeout(() => audio.play("boot", p, 0.9, SOUND.stepRange), d); else audio.play(e.kind === "door" ? "wood" : "reload", p, 0.9, SOUND.stepRange); break; }
    case "power": {
      const p = e.at ? { x: e.at[0], y: e.at[1] + 1, z: e.at[2] } : at(e.id, 1.8), far = Math.hypot(p.x - body.x, p.y - 1 - body.y, p.z - body.z), felt = (r: number) => (hunter ? 0.25 : 1) * Math.max(0, 1 - far / r);
      if (e.kind === "ambush") { audio.play(e.at ? "crack" : "creak", { ...p, y: p.y + (e.at ? 0 : 1.5) }, e.at ? 1.8 : 1.2, SOUND.farRange); if (e.at) shake(felt(14)); }
      else { if (mine) audio.own("growl", 0.7); else audio.play("growl", p, e.kind === "roar" ? 2.6 : 1.6, e.kind === "roar" ? 60 : SOUND.farRange); if (e.kind === "roar") { shake(felt(18)); tear = Math.max(tear, felt(18)); } else if (e.kind === "charge") shake(felt(14) * 0.5); }
      if (e.kind === "blackout" && far < POWER.blackoutRange) { darkUntil = performance.now() + 15 * 1000; if (!hunter) audio.play("relay", p, 1.6, 60); }
      if (e.kind === "static" && far < POWER.staticRange && !hunter) staticUntil = performance.now() + POWER.staticSeconds * 1000;
      break;
    }
    case "healed": if (mine) audio.own("saved", 0.35); break;
    case "down": if (mine) { audio.own("hurt", 1); say("You're down. Someone can still save you"); } else { audio.play("hurt", at(e.id), 1.4, 30); say(hunter ? `${nameOf(e.id)} is down` : `${nameOf(e.id)} is down and needs help`); } break;
    case "saved": audio.play("saved", at(e.id), 0.9, 20); say(mine ? "You're back on your feet" : `${nameOf(e.id)} is back up`); break;
    case "hide": case "unhide": if (mine) audio.own("latch", 0.4); else audio.play("latch", at(e.id), 0.7, 12); break;
    case "dry": if (mine) { audio.own("dry", 0.7); world.mine.dry(); } break;
    case "reload": if (!mine) audio.play("reload", at(e.id), 0.6, 14); break;
    case "take": if (mine) { audio.own("take", 0.5); say(nameItem(e.kind)); } else audio.play("take", at(e.id), 0.5, 10); break;
    case "swing": if (!mine) { people.get(e.id)?.swing(); audio.play("swing", at(e.id), 1, 14); } break;
    case "lunge": if (!mine) { people.get(e.id)?.swing(); audio.play("growl", at(e.id, 1.8), 1.6, SOUND.stepRange); } else audio.own("growl", 0.5); break;
    case "sneak": audio.silent(); if (mine) say("Nobody can hear you for now"); break;
    case "hurt": if (mine) { hurtAt = performance.now(); const by = "by" in e && e.by ? at(e.by) : null; flash("hurt", by ? from(by) : undefined); vr?.hurt(by ? from(by) : undefined); audio.own("hurt", 1); tear = 1; shake(0.7); if (by) { struck = from(by); kick = Math.sin(struck) * 0.09; pitchKick = -0.05;} else kick = 0.05; } else { audio.play(s.state.players.get(e.id)?.monster ? "grunt" : "hurt", at(e.id), .86, 20); people.get(e.id)?.hurt(); } break;
    case "hack": if (!mine) audio.play("beep", at(e.id), 0.5, 10); break;
    case "fail": { const t = map.def.terminals[s.state.terminals[e.spot]?.spot ?? 0].at; audio.play("fail", { x: t[0], y: t[1], z: t[2] }, 1.4, SOUND.farRange); if (hunter) threat = { x: t[0], z: t[2], text: "A computer jammed", until: performance.now() + 5000 }; else if (mine) say("Too slow. The monster heard that"); break; }
    case "solved": { if (isHunted()) { if (mine) audio.own("solved", 0.6); break; } const t = map.def.terminals[s.state.terminals[e.spot]?.spot ?? 0].at; if (mine) audio.own("solved", 0.6); else audio.play("solved", { x: t[0], y: t[1], z: t[2] }, 1, SOUND.stepRange); if (s.state.done < s.state.need) say(`${mine ? "Computer working" : `${nameOf(e.id)} got a computer working`}. ${s.state.need - s.state.done} to go`); break; }
    case "allDone": audio.own("door", 0.6); say(hunter ? "The exits and vault are open. Wreck a generator to shut one" : "Security override complete. Exits and vault open"); break;
    case "sabotage": { const [x, , z] = map.def.generators[e.what].at; audio.play("door", { x, y: 1, z }, 1.2, SOUND.farRange); if (!hunter) say(e.what === "exits" ? "Warning. Exit generator under attack" : "Warning. Vault generator under attack"); break; }
    case "exitsSealed": audio.own("door", 0.8); say(hunter ? "The exits are sealed. Keep them in" : "Emergency power failure. All exits sealed. Kill the monster to open them"); break;
    case "exitsBack": audio.own("door", 0.7); say("The monster is dead. The exits are open again"); break;
    case "vaultCut": say("Vault power lost. Evacuate now"); break;
    case "vaultSealed": audio.play("door", { x: map.def.gates.vault.c[0], y: 1.3, z: map.def.gates.vault.c[2] }, 2, 60); say("The vault is sealed"); break;
    case "ping": if (mine) loudNoise(e.at); break;
    case "spook": if (mine) spooked(e.what); break;
    case "order": if (mine) { ordersHeard(e.n); audio.own(e.n > 0 ? "growl" : "fail", 0.35); } break;
    case "kill": if (mine || e.by === s.id) audio.own(e.by === s.id ? "relay" : "hurt", 0.6); say(mine ? (e.by ? `${nameOf(e.by)} got you` : "It got you") : e.by === s.id ? `You got ${nameOf(e.id)}` : e.by ? `${nameOf(e.by)} got ${nameOf(e.id)}` : `It got ${nameOf(e.id)}`); break;
    case "died": { if (duel()) { audio.play("hurt", at(e.id), 1, 30); if (mine) died = performance.now(); break; } if (s.state.mode === "zombies") { audio.play(e.id === "computer" ? "snarl" : "hurt", at(e.id), 0.8, 30); if (e.id === "computer") say("The Alpha is dead"); else if (mine) { died = performance.now(); say(`You're dead. You come back next round if someone lasts`); } else say(`${nameOf(e.id)} is dead until the next round`); break; } const p = s.state.players.get(e.id); audio.play(p?.monster ? "snarl" : "hurt", at(e.id), 0.8, 30); if (mine) { died = performance.now(); if (!hunter) say("You didn't make it"); } else if (p?.monster) { if (s.state.exits !== "open" || s.state.done < s.state.terminals.length) say("The monster is dead"); } else say(`${nameOf(e.id)} is lost`); break; }
    case "out": if (mine && isHunted()) bank(me()!); say(mine ? `You got out with ${dollars(me()!.banked)}` : `${nameOf(e.id)} got out`); if (mine) { died = performance.now(); audio.own("solved", 0.5); } break;
  }
}

/** A scare someone with the admin panel sent you. */
function spooked(what: string) {
  const c = world.camera.position, bx = Math.sin(look.yaw), bz = Math.cos(look.yaw), behind = (d: number, up = -1.4) => ({ x: c.x + bx * d, y: c.y + up, z: c.z + bz * d });
  if (what === "dark") { darkUntil = performance.now() + 9000; staticUntil = darkUntil; audio.own("relay", 0.9); }
  else if (what === "steps") [0, 430, 850, 1240, 1600, 1900, 2150].forEach((t, i) => setTimeout(() => audio.play("boot", behind(6 - i * 0.75), 1.3, 20), t));
  else if (what === "breath") audio.play("breath", behind(0.5, 0), 1.8, 12);
  else haunt.soon(what as "face");
}
/** The one who is behind you and then isn't (haunt.ts). near, swarm: metres to the closest real ones. */
function haunted(near: number, swarm: number, dt: number, now: number, p: ReturnType<typeof me>, not: boolean) {
  const m = session!.state, cam = world.camera.position, shut = shutDoors(m); let real = Math.min(near, swarm); m.players.forEach((q) => { if (q.monster && q.status === "up") real = Math.min(real, Math.hypot(q.x - cam.x, q.z - cam.z)); });
  const ok = (m.mode === "heist" || m.mode === "hunted") && m.phase === "play" && !not && p?.status === "up" && p.hidden < 0 && m.stage !== "escape" && m.stage !== "quiet" && real > 20 && now - hurtAt > 10000 && !menu;
  if (m.phase !== "play" || not || p?.status !== "up") { if (haunt.on) unhaunt(); return; }
  const beat = haunt.update(dt, { w: map, shut, eye: cam, yaw: look.yaw, still: body.vx * body.vx + body.vz * body.vz < 0.3, ok }), at = { ...haunt.at, y: haunt.at.y + 1.8 };
  if (beat === "breath") audio.play("breath", at, haunt.how === "face" ? 1.4 : 1.1, 18); // the only hint that you should turn round
  if (beat === "seen") {
    if (haunt.how === "face") { audio.own("snarl", 1); audio.own("charge", 0.8); ghost?.scream(); ghost?.swing(); if (!calm.matches) { shake(0.8); tear = 1; } vr?.startle(); }
    else { audio.play("stalker", at, 1.5, 40); if (haunt.how === "corner") audio.play("claw", at, 1.1, 30); else { audio.own("relay", 0.45); if (!calm.matches) tear = Math.max(tear, 0.5); } }
  }
  if (haunt.on && !ghost) ghost = world.avatar("haunt", "", true, "", false, "alpha"); if (!haunt.on && ghost) { ghost.remove(); ghost = null; }
  // Right behind you he has bent down to look at you: his face has to be where your eyes are
  ghost?.set({ ...haunt.at, y: haunt.at.y - (haunt.how === "face" ? STOOP - 1.55 + (haunt.at.y + 1.55 - cam.y) : 0), yaw: haunt.yaw, pitch: 0 }, GHOST, dt);
}
const STOOP = 2.75; // how high his face is
const GHOST = { crouch: false, light: false, gun: "", parts: "", dead: false, down: false, leap: false, stunned: false, busy: false };

/** What Hunted says out loud. The words are always on screen too. */
function news(what: (GameEvent & { e: "hunted" })["what"]) {
  const m = session!.state, on = aboard(m, map.def.exitAreas, body);
  if (what === "soon") { audio.own("creak", 0.8); return say("Too quiet. Something is coming"); }
  if (what === "loose") { audio.own("growl", 0.8); tear = Math.max(tear, 0.5); return say("It's in here. It only leaves when one of you dies"); }
  if (what === "power") { audio.own("relay", 0.9); say("Power's back. The computer is starting up"); }
  else if (what === "upload") { audio.own("beep", 0.6); say("Sending. Don't let them break it"); }
  else if (what === "broken") { audio.own("alarm", 0.35); say("The computer is broken. Repair it to go on"); }
  else if (what === "repaired") say("Sending again");
  else if (what === "sent") { audio.own("solved", 0.6); say(`Authorization ${m.done} of 4. Supplies are by the computer`); }
  else if (what === "last") { audio.own("relay", 1); darkUntil = performance.now() + HUNTED.quiet * 1000 + 700; }
  else if (what === "alarm") { siren = 0; const t = "Final authorization accepted. Facility destruction sequence initiated. All remaining personnel must evacuate immediately."; say(t); try { const u = new SpeechSynthesisUtterance(t); u.lang = "en-US"; u.rate = 0.88; u.pitch = 0.35; u.volume = Math.min(1, Number($<HTMLInputElement>("volume").value)); speechSynthesis.speak(u); } catch {} }
  else if (what === "giant") { audio.play("growl", at(`pawn:${[...m.pawns].find(([, q]) => q.kind === "giant")?.[0]}`, 2), 3, 200); say("Something huge is in here. It's slow, so run and hide"); }
  else if (what === "giantHurt") { const left = [...m.pawns.values()].find((q) => q.kind === "giant")?.hp ?? 0; say(left > 60 ? "The giant is bleeding" : left > 35 ? "The giant is about half dead" : "The giant is nearly dead"); }
  else if (what === "giantDead") { audio.own("solved", 0.6); say("The giant is dead"); }
  else if (what === "alpha") { const id = [...m.players].find(([, q]) => q.monster)?.[0] ?? "computer", was = id !== "computer"; audio.play("growl", at(id, 2), 2.4, 90); tear = Math.max(tear, 0.5); say(me()?.monster ? "They armed the bomb. You are stronger now. Keep them off the elevator" : was ? "The Alpha is getting stronger" : "The Alpha is loose"); }
  else if (what === "called") { audio.own("door", 0.4); say(m.clock < HUNTED.arrive + 2 ? "The elevator is coming, but the bomb will be first" : `The elevator is coming. ${HUNTED.arrive} seconds`); }
  else if (what === "here") { const g = map.def.gates.exits[m.exit].c; audio.play("door", { x: g[0], y: g[1], z: g[2] }, 1.8, 70); say("The elevator is here"); }
  else if (what === "gone") { audio.own("door", 0.5); if (!on && me()?.status !== "out") say("The elevator left without you"); }
  else { dazzle = 1.6; shake(1); audio.own("bang", 1); }
}
/** Hunted: where you are needed, and what that room is called. */
function needed(): { at: { x: number; y: number; z: number }; name: string } | null {
  const m = session?.state; if (!m || m.mode !== "hunted" || m.phase !== "play") return null;
  if (m.stage === "escape") { if (m.lift === "gone") return null; const { c, s } = map.def.gates.exits[m.exit], [x0, x1, z0, z1] = map.def.exitAreas[m.exit], y = c[1] - s[1] / 2, in_ = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, k = m.lift === "here" ? 0.6 : -0.3; return { at: { x: c[0] + (in_.x - c[0]) * k, y, z: c[2] + (in_.z - c[2]) * k }, name: map.roomAt({ x: c[0] + (c[0] - in_.x) * 0.4, y: y + 0.5, z: c[2] + (c[2] - in_.z) * 0.4 })?.name ?? "" }; }
  const t = m.terminals[Math.min(3, m.done) * 2 + (m.stage === "power" ? 0 : 1)]; if (!t || m.stage === "quiet") return null; const s = map.def.terminals[t.spot], at = { x: s.at[0] + Math.sin(s.yaw) * 0.5, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 0.5 };
  return { at, name: map.roomAt({ ...at, y: at.y + 0.5 })?.name ?? "" };
}

/** How much more money someone needs, in Zombies. */
const short$ = (cost: number) => { const n = cost - (session?.state.points.get(session.id) ?? 0); return n > 0 ? `. You need ${dollars(n)} more` : ""; };
/** The line next to the thing you could use. */
function prompt() {
  if (pad.over && !vr) return pad.over === "ok" ? "Enter the code" : pad.over === "<" ? "Erase the last one" : `Press ${pad.over}`;
  const s = session, p = me(); if (!s || !p || isPuzzleOpen()) return "";
  const u = usable(s.state, p, !vr); if (!u) return "";
  if (u.kind === "sabotage") return p.using ? "Keep holding" : `Hold to wreck the ${u.what === "exits" ? "exit" : "vault"} generator`;
  if (u.kind === "terminal") return s.state.terminals[u.spot].kind === "power" ? "Restore the power" : "Use the computer";
  if (u.kind === "save") return p.using ? "Keep holding" : `Hold to save ${nameOf(u.id)}`;
  if (u.kind === "plank") return p.using ? "Keep holding" : "Hold to put the boards back";
  if (u.kind === "stall") { const { cost, name, no } = price(s.state, p, u); return no ? `${name}. ${no}` : cost ? `${name}, ${dollars(cost)}${short$(cost)}` : name; }
  if (u.kind === "door") {
    const d = s.state.doors[u.door]; if (Number(d.lock) > 0) return p.monster ? "Push through to break it down" : `Open the way, ${dollars(Number(d.lock))}${short$(Number(d.lock))}`; if (p.using) return "Keep still"; if (d.bar) return p.monster ? "Swing to break the barricade" : "Barricaded"; if (d.jam) return p.monster ? "Something is holding this door" : `Held shut for ${d.jam} s`; if (p.monster) return d.lock ? "Push through to break it down" : "Push through the door"; if (!d.lock) return d.open ? "Shut the door" : "Open the door";
    const mine = keyFor(p.cards, d.lock); return mine ? `Unlock with the ${CARDS[mine].name.toLowerCase()}` : p.gear.includes("lockpick") ? `Pick the lock, or find a ${needsCard(d.lock)}` : `Locked. Needs a ${needsCard(d.lock)}`;
  }
  if (u.kind === "start") return s.state.countdown ? "Stop the countdown" : "Start the round";
  if (u.kind === "map") return `Change the map: ${((l) => l[(l.findIndex((x) => x.id === s.state.map) + 1) % l.length])(duel() ? DUELS : MAPS).name.toLowerCase()}`;
  if (u.kind === "level") return `Computer monster: change to ${nextLevel(s.state.level)}`;
  if (u.kind === "ask") { const q = s.state.players.get(u.id)!, name = short(u.id); return q.asks === s.id ? `Let ${name} come with you` : q.follow === s.id ? `Tell ${name} to stop following` : `Ask ${name} to follow you`; }
  if (u.kind === "bench") return "Use the workbench";
  if (u.kind === "look") return "Change your look";
  if (u.kind === "shop") return s.state.mode === "heist" ? "Shop, for Hunted and Zombies" : "Shop, everything is free";
  if (u.kind === "hide") return "Hide in here";
  if (u.kind === "unhide") return "Climb out";
  if (u.kind === "search") return "Search this hiding place";
  if (u.kind === "lift") return "Call the elevator";
  if (u.kind === "repair") return p.using ? "Keep holding" : "Hold to repair the computer";
  const kind = s.state.items.get(u.id)!.kind, v = VALUABLES[kind], gun = WEAPONS[kind];
  if (gun) { const have = p[gun.slot]; return have === kind ? `Take the rounds from this ${small(gun.name)}` : have ? `Swap your ${small(WEAPONS[have].name)} for the ${small(gun.name)}` : `Take the ${small(gun.name)}`; }
  if (!v) return `Take the ${small(nameItem(kind))}`;
  const slots = `${v.slots} ${v.slots === 1 ? "slot" : "slots"}`;
  return hasRoom(p, kind) ? `Pick up ${v.name.toLowerCase()}, ${slots}` : `No room for the ${v.name.toLowerCase()}, it needs ${slots}`;
}

/** Aim assist: near a target you can really see, the stick slows down and leans toward it. Never through walls or smoke, never for the mouse. */
function steady(now: number) {
  assist.slow = 1; assist.pull = 0; const s = session, p = me(); if (!settings.assist || !padSeen || !s || !p || !playing() || p.status !== "up" || !armed()) return;
  const hunter = p.monster, gun = hunter ? null : WEAPONS[held(p)]; if (!hunter && !gun) return;
  const eye = world.camera.position, shut = shutDoors(s.state), range = hunter ? 7 : Math.min(60, gun!.far), wide = p.aiming ? 0.05 : 0.075; let best = 1;
  const test = (x: number, y: number, z: number, half: number) => {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.hypot(dx, dz); if (d > range || d < 0.6) return;
    let yaw = Math.atan2(-dx, -dz) - look.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); const pitch = Math.atan2(dy, d) - look.pitch, size = Math.atan(half / d), off = Math.hypot(yaw, pitch * 0.8) / (size + wide);
    if (off >= best || map.firstHit(eye, { x: x - dx * 0.04, y: y - dy * 0.04, z: z - dz * 0.04 }, shut) < 1 || smoky(s.state, eye, { x, y, z })) return;
    best = off; assist.yaw = yaw; assist.pitch = pitch;
  };
  if (phase() === "lobby") for (const t of map.def.props) { if (t.kind === "target") test(t.at[0], t.at[1] + 1.35, t.at[2], 0.23); }
  else for (const o of s.others.values()) { if ((o.p.monster === hunter && !duel()) || o.p.status !== "up" || o.p.hidden >= 0 || o.p.vanished || !o.snaps.length) continue; const q = where(o, now); test(q.x, q.y + (o.p.monster ? 1.45 : o.p.crouch ? 0.65 : 1.2), q.z, 0.35); }
  if (!hunter) for (const [id, snaps] of s.pawns) { if (!snaps.length || !s.state.pawns.get(id)?.hp) continue; const q = where({ snaps }, now); test(q.x, q.y + PAWNS[s.state.pawns.get(id)!.kind as "runner"].height * 0.62, q.z, 0.32); }
  if (best < 1) { const k = 1 - best; assist.slow = 1 - 0.5 * Math.min(1, k * 1.6); assist.pull = Math.min(1, 0.25 + k) * (p.aiming ? 1 : 0.7); }
}

let wasPhase = "", bail = 0, asked = "", died = 0, watch = "", heldFire = false, wait = 0, clawed = 0, kick = 0;
/** Once per frame: react to the round moving from waiting to playing to results. */
function follow() {
  const s = session; if (!s?.state.phase) return;
  const here = s instanceof Net ? placeOf(s.state) : s.state.map;
  if (here !== map.def.id) { soon(here, settle); return; }
  // While everyone waits, the next map is put together, so the round starts at once
  if (phase() === "lobby" && s instanceof Net && !world.ready(loadMap(s.state.map))) { soon(s.state.map, () => {}, true); return; }
  if (phase() !== wasPhase) {
    if (wasPhase && phase() !== "results") audio.hush();
    const first = !wasPhase; wasPhase = phase(); darkUntil = staticUntil = 0; unhaunt(); strides.clear(); threat = null; watch = ""; closePuzzle(); closeInventory(); closeBench(); closeWardrobe(); closeShop();
    scatter();
    if (phase() === "lobby" && isHunted()) s.ask("bring", picked(inMode()));
    toggles.crouch = false; toggles.light = true; settle();
    if (phase() === "play") { look.yaw = me()?.yaw ?? 0; look.pitch = 0; if (menu) resume(); }
    else if (phase() === "results") { died = died || performance.now(); setTimeout(() => { if (session === s && phase() === "results") openMenu(); }, 1800); }
    else { look.yaw = look.pitch = 0; if (!first && menu) resume(); }
  }
  const p = me(), spot = p?.using.startsWith("t") ? p.using : "";
  if (spot && !isPuzzleOpen() && asked !== spot && !menu) {
    asked = spot; clear(); const t = s.state.terminals[Number(spot.slice(1))];
    openPuzzle(t.kind === "power" ? makeBreakers(t.seed) : t.kind === "hack" ? { kind: "lanes", seed: t.seed, step: () => t.step } : makePuzzle(t.seed), (turns) => s.ask("solve", turns), () => { closePuzzle(); bail = 6; });
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (!spot) { asked = ""; if (isPuzzleOpen()) { closePuzzle(); clear(); lockMouse(canvas); } }
  if (isInventoryOpen() && (!p || p.status !== "up" || phase() !== "play" || menu)) closeInventory();
  if (isInventoryOpen()) drawInventory(s.state, p!);
  // The workbench opens when the rules say you are at one, and leaving it is the same nudge that leaves a computer
  const atBench = !!p?.using.startsWith("b") && p.status === "up" && !menu;
  if (atBench && vr && !leftBench) { leftBench = true; bail = 6; say("The workbench only works outside VR"); }
  else if (atBench && !isBenchOpen() && !leftBench) { clear(); openBench(s.state, p!, doAct, () => { leftBench = true; bail = 6; clear(); if (!menu) lockMouse(canvas); }); if (document.pointerLockElement) document.exitPointerLock(); }
  else if (!atBench) { leftBench = false; if (isBenchOpen()) closeBench(); }
  if (isBenchOpen()) drawBench(s.state, p!);
  const atMirror = p?.using === "look" && phase() === "lobby" && !menu;
  if (atMirror && vr && !leftMirror) { leftMirror = true; bail = 6; say("Change your look outside VR"); }
  else if (atMirror && !isWardrobeOpen() && !leftMirror) { clear(); openWardrobe(s.id, wears(s.id), (l) => s.ask("look", l), () => { leftMirror = true; bail = 6; clear(); if (!menu) lockMouse(canvas); }); if (document.pointerLockElement) document.exitPointerLock(); }
  const atShop = p?.using === "shop" && phase() === "lobby" && !menu;
  if (atShop && vr && !leftShop) { leftShop = true; bail = 6; say("The shop only works outside VR. You keep what you picked last"); }
  else if (atShop && !isShopOpen() && !leftShop) { clear(); openShop(inMode(), shopped, () => { leftShop = true; bail = 6; clear(); if (!menu) lockMouse(canvas); }); if (document.pointerLockElement) document.exitPointerLock(); }
  else if (!atShop) { leftShop = false; if (isShopOpen() && !menu) closeShop(); }
  if (!atMirror) { leftMirror = false; if (isWardrobeOpen()) closeWardrobe(); }
  if (spot && isPuzzleOpen()) puzzleTime(s.state.terminals[Number(spot.slice(1))].left);
}

let padHeld = false, toldWho: Session | null = null, toldVR = false;
/** Hangs the keypad where it belongs, and finds the key you look at. */
function keypad(_now: number) {
  const at = map.def.hall?.pad, wall = !!at && !!session && phase() === "lobby" && !menu; if (vr?.padding) return; // the headset has it in hand
  if (!wall) { if (pad.root.parent) { pad.root.removeFromParent(); pad.point(""); } return; }
  if (pad.root.parent !== world.scene) { world.scene.add(pad.root); pad.root.scale.setScalar(1); pad.root.position.set(at!.at[0], at!.at[1], at!.at[2]); pad.root.rotation.set(0, at!.yaw, 0); pad.root.updateMatrixWorld(); } if (vr) return;
  const c = world.camera, o = pad.root.worldToLocal(c.position.clone()), f = c.getWorldDirection(c.position.clone()).transformDirection(pad.root.matrixWorld.clone().invert()), t = f.z < -0.05 ? -o.z / f.z : 99; pad.point(playing() && o.z > 0 && t < 2.2 ? keyAt(o.x + f.x * t, o.y + f.y * t) : "");
}
function tickOnce() {
  copyBody(before, body);
  const i: Input = vr ? vr.sample(++seq) : sample(++seq), p = me();
  if (menu || isPuzzleOpen() || isInventoryOpen() || isBenchOpen() || isWardrobeOpen() || isShopOpen() || isOrdersOpen() || isAdminOpen()) { i.mx = i.mz = 0; i.buttons &= ~(1 | FIRE | USE | HEAL | SWAP | THROW | RELOAD | AIM); }
  if (bail > 0) { bail--; i.buttons = bail > 2 ? i.buttons & ~USE : i.buttons | USE; } // step away from the computer
  if (mode === "look") { if (!menu) step(body, i, { world: map, fly: true }); return; }
  if (!session || session.offline) return;
  if (!vr && i.buttons & USE && !padHeld && pad.over) pad.press(pad.over); padHeld = !!(i.buttons & USE);
  const herd = session.pawns.values().next().value, o = (session.others.values().next().value ?? (herd && { snaps: herd })) as { snaps: Snap[] } | undefined;
  i.at = o?.snaps.length ? where(o as any, performance.now()).tick : session.state.tick;
  // Your own shots and swings show at once instead of waiting for the server to confirm
  wait = Math.max(0, wait - DT);
  const kind = held(p), gun = kind ? fitted(kind, partsOf(p)) : undefined;
  // The monster winds up while the button is held and swings on letting go
  const letGo = heldFire && !(i.buttons & FIRE); if (p?.monster) windup = i.buttons & FIRE && p.cooldown <= 0 ? Math.min(1, windup + DT / 0.9) : letGo ? windup : 0;
  if (p?.status === "up" && armed() && (p.monster ? letGo : i.buttons & FIRE) && wait <= 0) {
    if (p.monster) { if (p.cooldown <= 0 && !p.lunge) { clawed = 1; wait = MONSTER.hitCooldown; audio.own("swing", 0.7); pitchKick = -0.03 - windup * 0.05; windup = 0; } }
    else if (gun && loaded(p) && (gun.auto || !heldFire) && !p.using && p.hidden < 0 && (!p.reloading || gun.each)) {
      wait = gun.interval; const k = gun.kick * (p.aiming ? 0.75 : 1);
      world.mine.shoot(gun.kick); audio.own(`shot:${kind}`, gun.noise < WEAPONS[kind].noise * 0.6 ? 0.4 : 0.95); shake(Math.min(0.4, gun.kick * 3.5)); world.flash.position.copy(muzzle()); world.flash.intensity = (26 + WEAPONS[kind].kick * 260) * (gun.flash ?? 1);
      // The view really climbs, then settles most of the way back, so long bursts have to be held down
      const side = (Math.random() - 0.5) * 2 * gun.side * (p.aiming ? 0.75 : 1); if (vr) vr.shoot(k, side); else { look.pitch = Math.min(1.5, look.pitch + k); climb += k * 0.65; look.yaw += side; drift += side * 0.5; }
      const c = world.camera, X = c.position.clone().setFromMatrixColumn(c.matrixWorld, 0), F = c.getWorldDirection(c.position.clone());
      if (vr) F.copy(vr.barrel); things.fx.puff(muzzle(), F); if (kind !== "revolver" && kind !== "double") things.fx.casing((vr ? vr.muzzle.clone().addScaledVector(F, -0.6) : c.position.clone()).addScaledVector(X, 0.12).addScaledVector(F, 0.3).add({ x: 0, y: -0.1, z: 0 } as any), X, body.y);
    }
  }
  if (p && p.status !== "up" && i.buttons & FIRE && !heldFire) watch = next();
  heldFire = !!(i.buttons & FIRE);
  session.send(i);
}
/** Who to watch after you're out: humans still inside. */
function next() { const l = [...(session?.others ?? [])].filter(([, o]) => !o.p.monster && o.p.status === "up").map(([id]) => id); return l.length ? l[(l.indexOf(watch) + 1) % l.length] : ""; }

const crowd: { x: number; y: number; z: number }[] = [];
let last = performance.now(), seen = 0; // behind the board the building is drawn every third frame, which is plenty for its edges
/** The page's own frames. A headset brings its own instead. */
let loop = 0;
const flat = () => { cancelAnimationFrame(loop); loop = requestAnimationFrame((now) => { if (vr || putting) return; flat(); frame(now); }); };
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); world.pace((now - last) / 1000); last = now;
  if (session || mode === "none") world.fetchHunted(session ? isHunted() || session.state.forms.size > 0 : chosenMode() !== "heist");
  if (vr) vr.read(dt); else { steady(now); pollPad(dt, playing(), act, aim); }
  follow();
  if (mode !== "none") { left += dt; while (left >= DT) { left -= DT; tickOnce(); } }

  const p = me(), hunter = !!p?.monster && phase() === "play", out = !!p && p.status !== "up" && phase() !== "lobby";
  if (duel() && !vr && map.def.id === session!.state.map) { const up = phase() === "play" && p?.status === "up"; if (up && !fresh) openLook(p!); fresh = up; }
  // Camera: between the last two ticks, plus any correction still easing out
  const k = left / DT, ease = Math.exp(-dt * 14), cam = world.camera;
  slip.x *= ease; slip.y *= ease; slip.z *= ease;
  const mix = (a: number, b: number) => a + (b - a) * k;
  const x = mix(before.x, body.x) + slip.x, y = mix(before.y, body.y) + slip.y, z = mix(before.z, body.z) + slip.z;
  camY = toggles.fly || Math.abs(y - camY) > 1 ? y : camY + (y - camY) * Math.min(1, dt * 16); // smooths each stair
  const tall = out ? 0.35 : hunter ? MONSTER.standEye : body.crouch ? HUMAN.crouchEye : HUMAN.standEye;
  eye += (tall - eye) * Math.min(1, dt * (out ? 5 : 12));
  const v = toggles.fly || out ? 0 : Math.hypot(body.vx, body.vz);
  const foot = Math.floor(bob / Math.PI); bob += v * dt * 1.55; const sway = Math.min(1, v / HUMAN.walk);
  if (playing() && Math.floor(bob / Math.PI) !== foot) { if (hunter) { if (!p!.sneak) audio.own("claw", .3); } else audio.ownStep(body.crouch ? 0.05 : body.sprint ? 0.42 : 0.24); }
  kick *= Math.exp(-dt * 7); pitchKick *= Math.exp(-dt * 9); trauma = Math.max(0, trauma - dt * 1.9); tear *= Math.exp(-dt * 4.5); dazzle = Math.max(0, dazzle - dt * 0.55);
  { const back = 1 - Math.exp(-dt * 7), d = climb * back, y = drift * back; look.pitch -= d; climb -= d; look.yaw -= y; drift -= y; }
  if (body.vy < -4) fell = Math.max(fell, -body.vy); else if (fell) { landed = Math.min(1, fell / 9); if (playing()) audio.ownStep(0.5); fell = 0; } landed *= Math.exp(-dt * 9);
  lean += ((v ? (body.vx * Math.cos(look.yaw) - body.vz * Math.sin(look.yaw)) / HUMAN.sprint : 0) - lean) * Math.min(1, dt * 7);
  if (vr) vr.place(mode === "none" ? { x: -1.4, y: 0, z: 5.6 } : { x, y: camY, z }, { kind: !out && !hunter && armed() && p?.hidden === -1 ? held(p) : "", parts: partsOf(p), out, hunter, hidden: !!p && p.hidden >= 0, crouch: body.crouch, speed: v }, dt);
  else if (mode === "none") {
    const t = calm.matches ? 0 : now / 1000; cam.position.set(-1.4 + Math.sin(t * 0.13) * 0.5, 1.6, 5.6); cam.rotation.set(-0.02, 0.3 + Math.sin(t * 0.17) * 0.12, 0);
  } else {
    cam.position.set(x, camY + eye + Math.abs(Math.sin(bob)) * 0.045 * sway, z);
    const q = calm.matches ? 0 : trauma * trauma, t = now / 1000, wob = (a: number, b: number) => (Math.sin(t * a) + Math.sin(t * b + a)) * 0.5, still = calm.matches ? 0 : 1 - world.mine.aim * 0.8;
    // A hand holds this camera: it breathes, leans into a strafe and gets thrown around
    cam.position.x += Math.cos(look.yaw) * Math.sin(bob) * 0.022 * sway * still; cam.position.z -= Math.sin(look.yaw) * Math.sin(bob) * 0.022 * sway * still; cam.position.y -= landed * 0.12;
    cam.rotation.set(look.pitch + pitchKick * still + (wob(1.1, 1.73) * 0.0022 + Math.abs(Math.cos(bob)) * 0.006 * sway) * still - landed * 0.05 + q * wob(41, 57) * 0.035, look.yaw + wob(0.83, 1.31) * 0.0018 * still + q * wob(47, 38) * 0.03, Math.sin(bob) * 0.006 * sway * still - lean * 0.018 * still + (calm.matches ? 0 : kick) + q * wob(35, 51) * 0.04);
  }
  let watching = "";
  if (out && !vr && !duel() && now - died > 2200) { // in a 1v1 that would show where the other one is
    if (!session!.others.has(watch) || session!.others.get(watch)!.p.status !== "up") watch = next();
    const o = session!.others.get(watch);
    if (o?.snaps.length) {
      const q = where(o, now), from = { x: q.x, y: q.y + 1.75, z: q.z }, c = Math.cos(look.pitch), to = { x: q.x + Math.sin(look.yaw) * c * 2.6, y: from.y - Math.sin(look.pitch) * 2.6, z: q.z + Math.cos(look.yaw) * c * 2.6 }, far = Math.max(0.1, map.firstHit(from, to, shutDoors(session!.state)) - 0.12);
      cam.position.set(from.x + (to.x - from.x) * far, from.y + (to.y - from.y) * far, from.z + (to.z - from.z) * far); watching = o.p.name;
    }
  }
  // You, for the mirror. At the dressing table the camera is where the mirror is, looking back at you
  const hall = map.def.hall; if (mirrored && (!hall || !p || phase() !== "lobby" || mirrored.look !== wears(session!.id) || (mirrored.plain && world.haveBody(false)))) { mirrored.remove(); mirrored = null; }
  if (hall && p && session && phase() === "lobby" && !vr) { // in a headset one eye would see it
    mirrored ??= world.avatar(session.id, "", false, wears(session.id), true); const at = hall.mirror, on = isWardrobeOpen(), nx = Math.sin(at.yaw), nz = Math.cos(at.yaw), here = on ? { x: at.at[0] + nx * 2.75, y: 0, z: at.at[2] + nz * 2.75, yaw: at.yaw + spin, pitch: 0 } : { x, y: camY, z, yaw: look.yaw, pitch: look.pitch };
    mirrored.set(here, { crouch: !on && body.crouch, light: toggles.light, gun: held(p), parts: partsOf(p), dead: false, down: false, leap: false, stunned: false, busy: false }, dt);
    if (on) { world.zoom(1.3); const wide = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect; cam.position.set(at.at[0] + nx * 0.3, 1.02, at.at[2] + nz * 0.3); cam.rotation.set(-0.03, at.yaw + Math.PI - (cam.aspect > 1 ? Math.atan(wide * 0.42) : 0), 0); }
    if (on !== !!fitting) { fitting = on ? 1 : 0; if (on) cam.layers.enable(1); else cam.layers.disable(1); }
  }
  music(session?.state ?? null, cam.position, dt, p && !p.monster ? (q) => { const a = { x: q.x, y: q.y + 1.6, z: q.z }, dx = a.x - cam.position.x, dz = a.z - cam.position.z, d = Math.hypot(dx, dz); return (-Math.sin(look.yaw) * dx - Math.cos(look.yaw) * dz) / (d || 1) > 0.6 && map.firstHit(cam.position, a, shutDoors(session!.state)) >= 1; } : undefined);
  audio.listen(map, cam.position.x, cam.position.y, cam.position.z, cam.rotation.y, cam.rotation.x, session ? shutDoors(session.state) : undefined);
  if (walker && playing()) walker.update(dt);
  world.marker.visible = !!walker && toggles.fly; if (walker) world.marker.position.set(walker.at.x, walker.at.y + 1, walker.at.z);

  // Hands
  const kind = !out && !hunter && armed() && p?.hidden === -1 ? held(p) : "", parts = kind ? partsOf(p) : "", gun = kind ? fitted(kind, parts) : undefined, sx = Math.sin(bob) * 0.012 * sway, sy = Math.abs(Math.cos(bob)) * 0.014 * sway, r = world.reach();
  const line = playing() ? prompt() : "";
  role.hunter = hunter; role.ready = !!line; role.looking = mode === "look"; role.boss = admin.on; if (!gun) lower();
  const turnX = Math.atan2(Math.sin(look.yaw - yawWas), Math.cos(look.yaw - yawWas)), turnY = look.pitch - pitchWas; yawWas = look.yaw; pitchWas = look.pitch;
  clawed = Math.max(0, clawed - dt * 2.4);
  world.mine.pose({ kind, parts, aiming: !!p?.aiming, sprint: body.sprint && v > 5, reload: p?.reloading ?? 0, each: !!gun?.each, dt, bobX: sx, bobY: sy, turnX, turnY, narrow: Math.min(1, Math.max(0.55, cam.aspect)), fall: landed, busy: !!p?.using });
  const optic = parts.split(",")[0], scoped = optic === "scope" ? Math.max(0, (world.mine.aim - 0.8) * 5) : 0; world.tape.scope.value = scoped; if (scoped > 0.5) world.mine.root.visible = false;
  const zoom = isWardrobeOpen() ? 1.3 : gun ? 1 + (gun.zoom - 1) * world.mine.aim : 1; world.zoom(zoom); look.slow = zoom ** 1.2;
  if (p?.reloading && gun && !vr) { const part = gun.each ? 1 : p.reloading < 15 ? 0 : p.reloading < 50 ? 1 : p.reloading < 82 ? 2 : 3; if (gun.each ? p.reloading < clicks : part > clicks) audio.own(gun.each ? "shell" : (["dry", "magout", "magin", "rack"] as const)[part], 0.6); clicks = gun.each ? p.reloading : part; } else clicks = 0;
  world.hand.position.set((gun && !gun.auto ? -r * 0.95 : r) + sx, -0.25 - sy - landed * 0.03, -0.55);
  world.hand.visible = !(p && p.hidden >= 0) && mode !== "none" && !toggles.fly && !hunter && !out && !(gun && WEAPONS[kind].slot === "primary") && !(gun && p!.reloading) && !(gun && world.mine.aim > 0.5);
  const reach = p?.lunge ? 1 : Math.sin(clawed * Math.PI) - windup * 0.45;
  world.claws.forEach((c, i) => { const s = i ? 1 : -1; c.visible = hunter && !out; c.position.set(s * (r * 1.1 - reach * 0.12) + sx, -0.34 - sy + reach * 0.17, -0.5 - reach * 0.18); c.rotation.set(reach * 0.35, s * (0.15 - reach * 0.4), 0); });
  // The camera's exposure: a wall right in front of you doesn't bleach the picture
  { const f = vr ? vr.ahead : cam.getWorldDirection(cam.position.clone()), a = vr ? vr.lamp : cam.position, far = map.firstHit(a, { x: a.x + f.x * 10, y: a.y + f.y * 10, z: a.z + f.z * 10 }, session ? shutDoors(session.state) : undefined) * 10; glare += (Math.min(1, 0.05 + (Math.min(far, 10) / 10) ** 1.15) - glare) * Math.min(1, dt * 7); }
  world.beam.intensity = (toggles.light && !hunter && !out && !(p && p.hidden >= 0)) || mode === "none" ? GLOOM.beam * glare * (now < staticUntil ? (Math.random() < 0.12 ? 0.5 : 0.03) : 1) * haunt.light : 0;
  gloom += ((now < darkUntil && !hunter ? 0 : session?.state.hush && !hunter ? 0.3 : 1) - gloom) * Math.min(1, dt * 5); world.dim(gloom * haunt.light); if (now < staticUntil) tear = Math.max(tear, 0.35);
  world.flash.intensity *= Math.exp(-dt * 26);
  { const u = world.tape, hp = p && !hunter && p.maxHp ? p.hp / p.maxHp : 1; const shut = p && p.hidden >= 0 && !out ? 1 : 0; u.slats.value += (shut - u.slats.value) * Math.min(1, dt * 10); u.glitch.value = calm.matches ? 0 : tear; u.white.value = Math.min(1, dazzle); u.low.value += ((p && !out && hp < 0.4 ? (0.4 - hp) * 1.6 : p?.status === "down" ? 0.8 : 0) - u.low.value) * Math.min(1, dt * 3); }

  const m = session?.state ?? null;
  things.update(m, dt, now, cam.position); crowd.length = 0; for (const l of [people, swarm]) for (const a of l.values()) if (a.root.visible) crowd.push(a.root.position); if (mode !== "none") crowd.push({ x: body.x, y: body.y, z: body.z });
  world.mood(m, dt, now, calm.matches, things.swung, crowd, m ? shutDoors(m) : []);
  if (m && phase() === "lobby") things.boards(m, session!.code, host());
  let near = 99, swarmNear = 99;
  if (session) {
    for (const [id, o] of session.others) {
      const tag = duel() && phase() !== "lobby" ? "" : o.p.name; // no names over heads in a 1v1
      const shape = m!.forms.get(id), form: ["" | "pawn" | "alpha", "runner"] = !o.p.monster ? ["", "runner"] : shape ? [shape === "him" ? "" : shape === "alpha" ? "alpha" : "pawn", (shape in PAWNS ? shape : "runner") as "runner"] : ["alpha", "runner"]; // the Alpha is the monster of Heist too (Gus)
      let a = people.get(id); if (a && (a.monster !== o.p.monster || (a.plain && world.haveBody(a.monster, form[0])) || a.look !== wears(id) || tagged.get(id) !== `${tag}|${form}`)) { a.remove(); people.delete(id); a = undefined; }
      if (!a) tagged.set(id, `${tag}|${form}`), people.set(id, (a = world.avatar(id, tag, o.p.monster, wears(id), false, ...form)));
      if (!o.snaps.length) continue;
      const q = where(o, now), dead = o.p.status === "dead";
      a.root.visible = o.p.status !== "out" && !(dead && o.p.hp > 0) && o.p.hidden < 0 && !o.p.vanished; if (!a.root.visible) continue; // got out, or arrived too late to play
      a.set(q, { crouch: o.p.crouch, light: o.p.light && o.p.connected, gun: held(o.p), parts: partsOf(o.p), dead, down: o.p.status === "down", leap: o.p.lunge > 0, stunned: o.p.stunned > 0, busy: !o.p.monster && !!o.p.using && o.p.using !== "look" }, dt);
      if (o.p.monster && !dead && !o.p.sneak) { const d = Math.hypot(q.x - cam.position.x, q.y + 1.9 - cam.position.y, q.z - cam.position.z); if (d < 15 && map.wallsBetween({ x: q.x, y: q.y + 1.9, z: q.z }, cam.position, shutDoors(m!)) === 0) near = d; }
      const s = strides.get(id) ?? { x: q.x, z: q.z, d: 0 }; strides.set(id, s);
      const moved = Math.hypot(q.x - s.x, q.z - s.z); s.x = q.x; s.z = q.z; if (moved < 1) s.d += moved;
      if (s.d > (o.p.monster ? SOUND.monsterStride : SOUND.stride) && !dead) {
        s.d = 0; const spot = { x: q.x, y: q.y + 0.1, z: q.z };
        if (o.p.monster) { if (!o.p.sneak) { audio.monsterStep(spot); shake(0.22 * Math.max(0, 1 - Math.hypot(q.x - cam.position.x, (q.y + 1.6 - cam.position.y) * 2, q.z - cam.position.z) / 13)); } }
        else audio.play("boot", spot, o.p.crouch ? 0.3 : o.p.sprint ? 1.15 : 0.8, o.p.crouch ? SOUND.crouchRange : SOUND.stepRange);
      }
    }
    for (const [id, snaps] of session.pawns) {
      const w = m!.pawns.get(id); let a = swarm.get(id); if (!w || !snaps.length) continue; if (a?.plain && world.haveBody(true, "pawn")) { a.remove(); a = undefined; } if (!a) swarm.set(id, (a = world.avatar(id, "", true, "", false, "pawn", w.kind as "runner")));
      const q = where({ snaps }, now), dead = w.hp <= 0; PAWN_STANCE.dead = dead; a.set(q, PAWN_STANCE, dt); if (dead) continue;
      swarmNear = Math.min(swarmNear, Math.hypot(q.x - cam.position.x, (q.y + 1.5 - cam.position.y) * 2, q.z - cam.position.z));
      const s = strides.get(`pawn:${id}`) ?? { x: q.x, z: q.z, d: 0 }; strides.set(`pawn:${id}`, s); const moved = Math.hypot(q.x - s.x, q.z - s.z); s.x = q.x; s.z = q.z; if (moved < 1) s.d += moved; const [stride, loud, heard] = PAWN_STEPS[w.kind] ?? PAWN_STEPS.runner; const quiet = w.kind === "stalker" && !a.root.userData.fast; a.root.userData.fast = moved / Math.max(dt, 0.001) > 4.4;
      if (s.d > stride) { s.d = 0; if (!quiet) audio.play(w.kind === "brute" || w.kind === "giant" ? "boot" : "claw", { x: q.x, y: q.y + 0.1, z: q.z }, loud, heard); if (w.kind === "giant") { shake(0.34 * Math.max(0, 1 - Math.hypot(q.x - cam.position.x, (q.y + 1.5 - cam.position.y) * 2, q.z - cam.position.z) / 20)); audio.play("creak", { x: q.x, y: q.y + 2, z: q.z }, 0.5, 40); } if (w.kind === "brute") shake(0.12 * Math.max(0, 1 - Math.hypot(q.x - cam.position.x, q.z - cam.position.z) / 9)); }
      // All you get from a stalker is its breath
      if (w.kind === "stalker" && (a.root.userData.breath = (a.root.userData.breath ?? 2) - dt) < 0) { a.root.userData.breath = 3.4; audio.play("breath", { x: q.x, y: q.y + 1.7, z: q.z }, 0.7, 10); }
    }
    for (const [id, a] of swarm) if (!session.pawns.has(id)) { a.remove(); swarm.delete(id); strides.delete(`pawn:${id}`); }
    for (const [id, a] of people) if (!session.others.has(id)) { a.remove(); people.delete(id); strides.delete(id); }
    haunted(near, swarmNear, dt, now, p, hunter || out);
    const danger = !hunter && !out && phase() === "play" && p?.hidden === -1 ? near : 99;
    audio.danger(danger, dt);
    if (hunter && !out && p) audio.shield(p.shield);
    if ((siren -= dt) < 0) { if (m!.vault === "closing" && m!.vaultLeft <= 8) { siren = m!.vaultLeft <= 3 ? 0.55 : 1; audio.play("alarm", { x: map.def.gates.vault.c[0], y: 3, z: map.def.gates.vault.c[2] }, 1.6, 70); } else if (m!.stage === "escape" && phase() === "play") { siren = 3.2; audio.own("alarm", 0.1); } else if (m!.lockLeft && phase() === "play") { siren = 3; audio.own("alarm", 0.12); } }
  }
  if (mode !== "none") {
    const urgent = m?.stage === "escape" || (swarmNear < 12 && !out) || (near < 15 && !out && p?.hidden === -1) || m?.vault === "closing" || !!m?.lockLeft || p?.using.startsWith("r:") || p?.status === "down";
    audio.room(map.roomAt(cam.position)?.kind ?? "", dt, urgent, now < darkUntil);
  }
  // Unsolved computers chirp, so in a place this big your ears lead you to the next one
  if (m && phase() === "play" && !hunter && (chirp -= dt) < 0) { chirp = 3.2; m.terminals.forEach((t) => { if (t.state !== "locked" && t.state !== "broken") return; const [tx, ty, tz] = map.def.terminals[t.spot].at; audio.play("beep", { x: tx, y: ty, z: tz }, 0.9, 20); }); }
  drawBubbles(cam, (id) => { const o = session?.others.get(id), a = people.get(id); return !hunter && !menu && o?.p.status === "up" && a?.root.visible ? a.root.position.clone().setY(a.root.position.y + 2.5) : null; }, (q) => map.firstHit(cam.position, { x: q.x, y: q.y - 0.9, z: q.z }, m ? shutDoors(m) : undefined) === 1, (id) => session?.others.get(id)?.p.asks === session!.id);
  world.alarm.position.set(map.def.gates.vault.c[0], 3.2, map.def.gates.vault.c[2]); world.alarm.intensity = m?.vault === "closing" ? 30 + 26 * Math.sin(now / 160) : m?.lockLeft ? 9 + 7 * Math.sin(now / 420) : 0;

  // Emergency lighting: the nearest red lamp turns, so its light sweeps along the walls
  if (m?.stage === "escape" && phase() === "play") { const at = world.beacon(cam.position.x, cam.position.y, cam.position.z); world.alarm.intensity = at ? (calm.matches ? 2.5 : 4) : 0; if (at) world.alarm.position.set(at[0] + (calm.matches ? 0 : Math.sin(now / 420) * 0.9), at[1] - 0.25, at[2] + (calm.matches ? 0 : Math.cos(now / 420) * 0.9)); }
  const goal = out || vr ? null : needed(); drawMarker(map, m!, cam, body, goal?.at ?? null, dt);
  tape(mode === "play" && phase() === "play" && !menu ? (ROUND.maxSeconds - m!.roundLeft) : null);
  // Words on screen
  const n = session && phase() === "lobby" && session instanceof Net ? [...session.others.values()].filter((o) => !o.p.bot).length + 1 : 0, robots = n ? session!.others.size + 1 - n : 0, e = cam.position, q = walker?.at;
  put("top", n ? `Room ${session!.code}   ${n} ${n === 1 ? "player" : "players"}${robots ? `, ${robots} ${robots === 1 ? "bot" : "bots"}` : ""}` : "");
  put("note", session?.offline ? "Connection lost. Reconnecting..." : session && [...session.others.values()].some((o) => !o.p.connected) ? "A player lost connection"
    : q ? `Sound test: ${Math.round(Math.hypot(q.x - e.x, q.y + 1 - e.y, q.z - e.z))} m away, ${map.wallsBetween({ x: q.x, y: q.y + 1, z: q.z }, e) ? "behind a wall" : "nothing in the way"}${walker!.sneaking ? `, silent for ${Math.ceil(walker!.sneaking)} s` : ""}` : toggles.fly ? "Flying" : "");
  if (threat && now > threat.until) threat = null;
  if (isAdminOpen()) { if (menu || !session) closeAdmin(); else drawAdmin(); }
  if (session !== toldWho || !!vr !== toldVR) { toldWho = session; toldVR = !!vr; session?.ask("act", { do: "headset", what: vr ? "on" : "off" }); } // who takes things by hand
  { const can = mode === "play" && !!session?.state.free.has(session.id); if (mode === "play" && can !== toggles.fly) { toggles.fly = can; clear(); } }
  keypad(now);
  if (isOrdersOpen()) { if (menu || !p?.monster || m?.phase !== "play") closeOrders(); else drawOrders(map, m, p, now); }
  drawMap(map, m, p, vr ? p?.yaw ?? 0 : look.yaw, now, !!vr);
  drawHud({ m, me: p, id: session?.id ?? "", prompt: line, aiming: !!gun && world.mine.aim > 0.5, touch: isTouch, pad: padSeen, watching, place: needed()?.name ?? "", threat: threat ? { angle: from(threat), text: threat.text } : null });
  for (const [id, on] of [["t-fly", mode === "look"], ["t-admin", admin.on && !!session], ["t-sneak", !!walker], ["t-fire", !!gun || (hunter && !out)], ["t-use", !!line], ["t-reload", !!gun && loaded(p!) < gun.magazine], ["t-aim", !!gun], ["t-swap", !!p?.primary && !!p.secondary && !out], ["t-bag", !!p && !hunter && !out && phase() === "play"], ["t-heal", !!p && !hunter && !out && phase() === "play" && ((p.bandages > 0 && p.hp < 75) || (p.medkits > 0 && p.hp < 100))], ["t-gear", (!!p?.gear || hunter) && !out], ["t-lunge", hunter && !out], ["t-sneak2", hunter && !out], ["t-crouch", !hunter && !out], ["t-light", !hunter && !out]] as const) { const b = $(id); if (b && b.hidden === on) b.hidden = !on; }
  $("t-sneak").classList.toggle("on", !!walker?.sneaking);
  for (const [id, on] of [["t-crouch", toggles.crouch], ["t-light", toggles.light], ["t-fly", toggles.fly]] as const) $(id).classList.toggle("on", on);
  drawBar();
  if (menu && !vr) { if (session) tally(); board?.frame(dt); }
  if (vr || !menu || seen++ % 3 === 0) world.draw(toggles.fly && mode === "look" ? "fly" : hunter ? "monster" : "human", mode !== "none" && !out && !isWardrobeOpen(), vr?.eye);
}
const said = new Map<string, string>();
function put(id: string, t: string) { if (said.get(id) === t) return; said.set(id, t); $(id).textContent = t; }
show();
flat();
if (import.meta.env.DEV || location.hash === "#dev") Object.assign(window, { below: { pad, admin, haunt, change, body, look, toggles, get session() { return session; }, get people() { return people; }, get walker() { return walker; }, get map() { return map; }, get vr() { return vr; }, world, audio, nowPlaying } });
