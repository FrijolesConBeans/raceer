// Dev only: made-up states so every screen can be looked at without a round. uitest.html?s=<name>[&bg=bright][&touch]
import type { Match, Player } from "../../shared/state.ts";
import { makeCircuit } from "../../shared/circuit.ts";
import type { HudView } from "./hud.ts";
import type { Puzzle } from "./puzzle.ts";

async function run() {
  const q = new URLSearchParams(location.search), name = q.get("s") ?? "human", touch = q.has("touch"), bright = q.get("bg") === "bright";
  const page = new DOMParser().parseFromString(await (await fetch("./index.html")).text(), "text/html");
  page.querySelectorAll("script").forEach((s) => s.remove());
  document.body.innerHTML = page.body.innerHTML;
  const $ = (id: string) => document.getElementById(id)!;

  // A concrete wall, dim or lit, for the words to fight against
  const bg = $("view") as HTMLCanvasElement;
  bg.width = innerWidth; bg.height = innerHeight;
  const g = bg.getContext("2d")!; let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const base = bright ? 196 : 30;
  g.fillStyle = `rgb(${base},${base},${base - 6})`; g.fillRect(0, 0, bg.width, bg.height);
  for (let i = 0; i < 2600; i++) { const v = base + (rnd() - 0.5) * 70; g.fillStyle = `rgba(${v},${v},${v - 6},.35)`; const s = 4 + rnd() * rnd() * 90; g.fillRect(rnd() * bg.width, rnd() * bg.height, s, s * rnd()); }
  g.fillStyle = bright ? "#0002" : "#0007"; for (let x = 0; x < bg.width; x += 220) g.fillRect(x, 0, 3, bg.height); g.fillRect(0, bg.height * 0.68, bg.width, 4);
  g.fillStyle = bright ? "#fffc" : "#fff1"; g.fillRect(bg.width * 0.3, 0, bg.width * 0.12, bg.height * 0.2);

  const hud = await import("./hud.ts"), board = await import("./board.ts"), inv = await import("./inventory.ts"), puzzle = await import("./puzzle.ts");
  await import("./settings.ts");
  const bench = await import("./bench.ts");

  const player = (o: Partial<Record<keyof Player, unknown>> = {}) => ({
    name: "You", x: 0, y: 0, z: 0, monster: false, status: "up", connected: true, ready: true, hp: 100, maxHp: 100, shield: 0, maxShield: 0,
    primary: "double", secondary: "revolver", hands: "secondary", mags: [3, 4], ammo: [0, 18, 0, 11, 0], reloading: 0, vest: 22, vestMax: 30, bandages: 3, medkits: 1,
    gear: "flash:2,lockpick:1,barricade:1", cards: "green,blue,red", parts1: "dot,,,quiet", parts2: ",,,", spare: "scope,vertical,holo,long", kit: "charge,echo,roar", powers: [7, 0, 22], chosen: "", stunned: 0, cooldown: 0, sneak: 0, sneakWait: 0, lungeWait: 0, bag: "artifact,bar,watch,phone", bagSlots: 8, bagValue: 5695, banked: 0, using: "", progress: 0, bleed: 0, ...o,
  }) as unknown as Player;
  const terminals = ["done", "done", "locked", "jammed", "locked"].map((state) => ({ state }));
  const match = (me: Player, o: Partial<Record<keyof Match, unknown>> = {}, others: Player[] = [player({ name: "Sam", x: 1 }), player({ name: "Priya", x: 9, z: 8 }), player({ name: "Dee", monster: true })]) => ({
    map: "bunker", phase: "play", players: new Map([["me", me], ...others.map((p) => [p.name, p] as [string, Player])]), terminals, done: 2, need: 5, exits: "shut", vault: "shut", vaultLeft: 0, lockLeft: 0, roundLeft: 900, monsterDead: false, countdown: 0, resultsLeft: 0, tick: 0, ...o,
  }) as unknown as Match;
  const view = (me: Player, m: Match, o: Partial<HudView> = {}): HudView => ({ m, me, id: "me", prompt: "", aiming: false, touch, pad: false, watching: "", threat: null, ...o });

  // The manager's recording marks, so nothing gets placed under them
  document.body.insertAdjacentHTML("beforeend", `<div id="tape"><p id="tape-rec"><i></i>Rec</p><p id="tape-time">00:04:12</p></div>`);
  const unhide = (ids: string[]) => ids.forEach((i) => { $(i).hidden = false; });
  const screen = (me: Player, m = match(me), o: Partial<HudView> = {}) => {
    $("menu").hidden = true; $("hud").hidden = false; $("touch").hidden = !touch; hud.drawHud(view(me, m, o));
    $("t-fly").hidden = true;
    const up = me.status === "up";
    if (up) unhide(me.monster ? ["t-fire", "t-lunge", "t-sneak2", "t-gear"] : ["t-fire", "t-aim", "t-reload", "t-swap", "t-use", "t-bag", "t-heal", "t-gear"]);
    for (const id of ["t-crouch", "t-light"]) $(id).hidden = me.monster || !up;
  };
  const sprint = () => { $("sprint").innerHTML = "<i></i>".repeat(20); $("sprint").classList.add("on"); [...$("sprint").children].forEach((e, i) => { (e as HTMLElement).style.opacity = i < 13 ? "1" : ".12"; }); };

  const PUZZLES: Record<string, Puzzle> = {
    circuit: { kind: "circuit", ...makeCircuit(12) },
    signal: { kind: "signal", target: [4, 8, 3], start: [2, 5, 0] },
    memory: { kind: "memory", sequence: [0, 5, 10, 15, 6, 9] },
    code: { kind: "code", columns: [0, 1, 2, 3].map((c) => Array.from({ length: 8 }, (_, i) => (i + c * 2) % 8)), target: [2, 5, 1, 7] },
    firewall: { kind: "firewall", gaps: [4, 2, 6, 7, 3, 1, 5, 8, 6, 2] },
    balance: { kind: "balance", links: [[2, 1, 0, 0], [1, 2, -1, 0], [0, -1, 2, 1], [0, 0, 1, 2]], goal: [[10, 14], [6, 9], [8, 12], [15, 19]], start: [2, 3, 4, 5] },
  };

  const states: Record<string, () => void> = {
    human: () => { const me = player(); screen(me, match(me), { prompt: "Take the revolver" }); sprint(); hud.say("Sam got a computer working"); },
    reload: () => { const me = player({ reloading: 55, hp: 32, vest: 0, hands: "primary", mags: [1, 4] }); screen(me, match(me), { threat: { angle: 1.6, text: "Gunfire" } }); hud.flash("hurt", 1.57); document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 100; }); },
    doing: () => { const me = player({ using: "h:medkit", progress: 62, hp: 48 }); screen(me); },
    timer: () => { const me = player(); screen(me, match(me, { vault: "closing", vaultLeft: 7 })); },
    lockdown: () => { const me = player(); screen(me, match(me, { exits: "sealed", lockLeft: 72 })); },
    down: () => { const me = player({ status: "down", bleed: 23 }); screen(me, match(me, {}, [player({ name: "Sam", using: "r:me", progress: 40 }), player({ name: "Dee", monster: true })])); },
    watching: () => { const me = player({ status: "dead", hp: 0 }); screen(me, match(me), { watching: "Priya" }); },
    monster: () => { const me = player({ monster: true, hp: 210, maxHp: 250, shield: 40, maxShield: 100, lungeWait: 7.2 }); screen(me); },
    stunned: () => { const me = player({ monster: true, hp: 60, maxHp: 250, shield: 0, maxShield: 100, stunned: 18, cooldown: 9, sneakWait: 24 }); screen(me); },
    lobby: () => { const me = player({ ready: false }); screen(me, match(me, { phase: "lobby" })); },
    bag: () => { const me = player(); screen(me); inv.openInventory(match(me), me, (a, b) => console.log(a, b)); inv.inventoryAct("down"); inv.inventoryAct("accept"); },
    bench: () => { const me = player(); screen(me); bench.openBench(match(me), me, (a, b) => console.log(a, b)); setInterval(() => bench.drawBench(match(me), me), 100); },
    door: () => { const me = player(); screen(me, match(me), { prompt: "Locked. It needs a red card" }); hud.say("Sam picked up the blue card"); },
    bagfull: () => { const me = player({ bag: "laptop,laptop,laptop,ring", bagSlots: 10, bagValue: 3150, secondary: "", ammo: [20, 12, 18, 40, 11, 25, 5], bandages: 5 }); screen(me); inv.openInventory(match(me), me, () => {}); },
    ...Object.fromEntries(Object.entries(PUZZLES).map(([k, p]) => [k, () => { const me = player({ using: "t0" }); screen(me); puzzle.openPuzzle(p, (a) => console.log("answer", JSON.stringify(a)), puzzle.closePuzzle); puzzle.puzzleTime(k === "balance" ? 8 : 34); }])),
    menu: () => {},
    menulobby: () => { const me = player({ ready: false }); $("leave").hidden = $("resume").hidden = $("ready").hidden = $("vsbot").hidden = false; $("practice").hidden = $("solo").hidden = $("host").hidden = true; board.drawLobby(match(me, { phase: "lobby", vsBot: false }), "me"); },
    results: () => {
      const me = player({ bag: "artifact,bar,watch,watch" }), sam = player({ name: "Sam" }), dee = player({ name: "Dee", monster: true });
      const m = match(me, {}, [sam, dee]); board.track(m); Object.assign(m, { tick: 60 * 251 }); board.track(m); Object.assign(sam, { status: "dead", hp: 0 }); Object.assign(m, { tick: 60 * 372 }); board.track(m); Object.assign(me, { status: "out", banked: 5650 });
      Object.assign(m, { phase: "results", resultsLeft: 19 }); $("leave").hidden = $("resume").hidden = false; $("practice").hidden = $("solo").hidden = $("host").hidden = true; board.drawResults(m, "me");
    },
    settings: () => $("settingsbtn").click(),
    menupowers: () => { $("powersbtn").hidden = false; $("powersbtn").click(); },
  };
  if (name.startsWith("menu") || name === "results" || name === "settings") {
    $("tape").remove(); $("thumbs").hidden = !touch; $("keys").hidden = touch;
    const hung = board.board($("board") as HTMLCanvasElement, $("menu")); $("menu").classList.add("lit");
    states[name](); hung.refresh(); addEventListener("resize", () => hung.refresh());
    const loop = () => { hung.frame(0.016); requestAnimationFrame(loop); }; hung.aim(innerWidth / 2, innerHeight / 3); loop();
  } else states[name]();
  Object.assign(window, { ui: { hud, inv, puzzle } });
}
run();
