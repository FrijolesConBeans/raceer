// What you see while playing: small plain drawings and numbers in the lower corners, and nothing in the middle unless it matters.
import type { Match, Player } from "../../shared/state.ts";
import { AMMO_KINDS, CARDS, GEAR, WEAPONS } from "../../shared/items.ts";
import { BOOSTS, DUEL, MONSTER, PERKS } from "../../shared/tuning.ts";
import { badge } from "./stands.ts";
import { track, waiting } from "./board.ts";
import { gun, icon } from "./icons.ts";
import { kit, POWERS } from "./kit.ts";

export type HudView = {
  m: Match | null; me: Player | null; id: string; prompt: string; aiming: boolean; touch: boolean; pad: boolean; watching: string; place?: string; // place: Hunted, the room where you are needed
 
  /** angle: radians clockwise from straight ahead (0 ahead, +PI/2 to the right) */
  threat: { angle: number; text: string } | null;
  /** The gear the throw button uses, if the game knows better than the bag screen does. */
  gearChosen?: string;
};

/** Button names shown next to things you can do: keyboard and mouse, then controller. */
export const KEYS = {
  use: ["E", "X"], swing: ["Click", "RT"], aim: ["Right click", "LT"], lunge: ["Space", "LT"], sneak: ["Q", "LB"], reload: ["R", "X"], menu: ["Esc", "Start"],
  bag: ["Tab", "View"], disrupt: ["G", "D-pad right"], swap: ["Q", "Y"], heal: ["H", "D-pad up"], gear: ["G", "LB"], nextGear: ["T", "RB"], crouch: ["C", "B"], light: ["F", "R3"],
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const was = new Map<string, unknown>();
const same = (key: string, v: unknown) => { if (was.get(key) === v) return true; was.set(key, v); return false; };
/** Shows a line, or hides it when there is nothing to say. */
const put = (id: string, text: string) => { if (same(id, text)) return; $(id).textContent = text; $(id).hidden = !text; };
const show = (id: string, on: boolean) => { if (!same(`${id}?`, on)) $(id).hidden = !on; };
const html = (id: string, key: string, make: () => string) => { if (!same(`${id}<`, key)) $(id).innerHTML = make(); };
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export const money = (n: number) => `$${n.toLocaleString("en-US")}`;
export const gearOf = (me: Player) => (me.gear ? me.gear.split(",").map((s) => { const [kind, n] = s.split(":"); return { kind, n: Number(n) || 1 }; }) : []);
let picked = "";
/** The bag screen and the next-gear key both say which gear is in hand. */
export const chooseGear = (kind: string) => { picked = kind; };
export const chosenGear = (me: Player, told = "") => { const l = gearOf(me); return (l.find((g) => g.kind === (told || me.chosen || picked)) ?? l[0])?.kind ?? ""; };
/** The one after the chosen gear, now chosen. */
export function nextGear(me: Player) { const l = gearOf(me), i = l.findIndex((g) => g.kind === chosenGear(me)); picked = l[(i + 1) % (l.length || 1)]?.kind ?? ""; return picked; }

// Touch buttons carry drawings; their names are in aria-label for screen readers
for (const [id, name] of [["t-fire", "fire"], ["t-aim", "aim"], ["t-reload", "reload"], ["t-swap", "swap"], ["t-use", "use"], ["t-bag", "bag"], ["t-admin", "crown"], ["t-heal", "medkit"], ["t-gear", "flash"], ["t-crouch", "crouch"], ["t-light", "light"], ["t-menu", "menu"], ["t-lunge", "lunge"], ["t-sneak2", "mute"], ["t-sneak", "mute"], ["t-fly", "fly"]]) { const b = document.getElementById(id); if (b) b.innerHTML = icon(name); }

/** A number with its drawing and a thin bar. */
function meter(id: string, name: string, n: number, max: number, what: string, low: boolean) {
  show(id, max > 0); if (!max) return;
  html(id, name, () => { was.delete(id); return `${icon(name)}<b></b><i><u></u></i>`; });
  if (same(id, `${n}/${max}/${low}`)) return;
  const e = $(id); e.children[1].textContent = String(n); (e.children[2].firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, n / max)})`;
  e.classList.toggle("low", low); e.ariaLabel = `${what} ${n} of ${max}`;
}

function weapons(me: Player, v: HudView) {
  const slots = [me.primary, me.secondary], held = me.hands === "primary" ? 0 : me.hands === "secondary" ? 1 : -1;
  const kind = held < 0 ? "" : slots[held], other = held < 0 ? slots[0] || slots[1] : slots[1 - held];
  html("other", other, () => gun(other)); show("other", !!other);
  show("ammo", !!kind);
  if (kind) {
    const w = WEAPONS[kind], mag = me.mags[held] ?? 0, spare = me.ammo[AMMO_KINDS.indexOf(w.ammo)] ?? 0;
    html("rounds", kind, () => gun(kind)); const endless = kind === "pistol" && v.m?.mode === "zombies" && v.m.phase === "play";
    if (!same("mag", `${kind}/${mag}/${endless || spare}/${me.reloading}`)) {
      // Reloading is read off the number itself: it fills from the bottom as the reload goes
      const e = $("mag"); e.textContent = String(me.reloading ? w.magazine : mag); e.dataset.n = e.textContent;
      e.classList.toggle("busy", !!me.reloading); e.classList.toggle("low", !me.reloading && mag <= w.magazine * 0.25);
      e.style.setProperty("--p", `${me.reloading}%`); e.ariaLabel = me.reloading ? `Reloading ${w.name}` : `${w.name}, ${mag} loaded`;
      $("spare").textContent = endless ? "∞" : String(spare); $("spare").ariaLabel = endless ? "Endless rounds" : `${spare} spare`;
    }
  }
  const gear = gearOf(me), on = chosenGear(me, v.gearChosen);
  html("gear", `${me.gear}|${on}`, () => [0, 1, 2].map((i) => { const g = gear[i]; return g ? `<span class="${g.kind === on ? "on" : ""}" role="img" aria-label="${GEAR[g.kind]?.name ?? g.kind}, ${g.n}${g.kind === on ? ", chosen" : ""}">${icon(g.kind)}<b>${g.n}</b></span>` : `<span class="empty"></span>`; }).join(""));
  show("gear", gear.length > 0);
}

/** What to do now, worked out from the round itself so it can't disagree with it. */
function goal(m: Match, me: Player, v: HudView): { clock: string; why: string; text: string; count: string; stays: boolean } {
  const all = [...m.players.values()], inside = all.filter((p) => !p.monster && p.status === "up").length;
  const none = { clock: "", why: "", text: "", count: "", stays: true };
  if (m.phase === "lobby") return { ...none, clock: m.countdown ? String(m.countdown) : "", text: m.countdown ? "Get ready" : waiting(m, v.id), count: "" };
  if (m.phase === "results") return { ...none, text: m.resultsLeft ? `Next round in ${m.resultsLeft} s` : "" };
  if (m.mode === "hunted") return hunted(m, me, v, inside);
  if (m.mode === "zombies") { const out = me.status === "dead"; return { clock: String(m.round || ""), why: m.round ? "Round" : "", text: out ? "You come back next round" : m.stage === "break" ? (m.round ? "Buy, board up, reload" : "They are coming. Find a wall to your back") : "", count: out && v.watching ? `Watching ${v.watching}` : m.stage === "fight" ? `${m.togo} left` : "", stays: out }; }
  if (m.mode === "duel") { const mine = m.kills.get(v.id) ?? 0, other = Math.max(0, ...[...m.players.keys()].filter((k) => k !== v.id).map((k) => m.kills.get(k) ?? 0)), dead = me.status === "dead", loose = m.stage === "hunt"; return { clock: `${mine} : ${other}`, why: `You : them. First to ${DUEL.kills}`, text: dead ? "You're dead. Back in a moment" : loose ? "Something is in here with you both" : "", count: "", stays: dead || loose }; }
  const late = m.exits !== "sealed" && !m.monsterDead && m.roundLeft > 0 && m.roundLeft <= 180;
  const [clock, why] = m.vault === "closing" ? [String(m.vaultLeft), "Vault seals"] : m.exits === "sealed" && m.lockLeft ? [minutes(m.lockLeft), me.monster ? "Until they lose" : "Time left"] : late ? [minutes(m.roundLeft), "Until the exits seal"] : ["", ""];
  if (me.status === "out" || me.status === "dead") return { clock, why, text: me.status === "out" ? (me.banked ? `You got out with ${money(me.banked)}` : "You got out") : "You're not coming back up", count: [v.watching && `Watching ${v.watching}`, `${inside} still inside`].filter(Boolean).join(". "), stays: true };
  const text = me.monster
    ? m.vault === "closing" ? "The vault is closing" : m.exits === "sealed" ? "The exits are sealed. Keep them in" : m.exits === "open" ? "The exits are open. Wreck the generator" : "Hunt them before the computers are done"
    : m.vault === "closing" ? "Get out of the vault" : m.exits === "sealed" ? "Kill the monster to open the exits" : m.exits === "open" ? (m.vault === "open" ? "The exits and the vault are open" : "Get out") : m.monsterDead ? `The monster is dead. Turn on ${m.need - m.done} more computer${m.need - m.done === 1 ? "" : "s"}` : m.done ? `${m.done} of ${m.need} computers on` : `Turn on any ${m.need} computers`;
  return { clock, why, text, count: "", stays: false };
}

/** Hunted always answers two things: where next, and how long is left. */
function hunted(m: Match, me: Player, v: HudView, inside: number) {
  if (me.monster) { const up = m.stage === "escape", dead = me.status === "dead"; return { clock: m.stage === "quiet" ? "" : minutes(m.clock), why: up ? "Until the bomb" : "Until they run out of time", text: dead ? "You're dead. Your map still gives orders" : up ? (m.lift === "here" ? `The elevator leaves in ${m.liftLeft} s` : "Keep them off the elevator") : m.stage === "upload" ? `They are at a computer${v.place ? `: ${v.place}` : ""}` : "Hunt them. Open your map to give orders", count: `${m.done} of 4 computers done. ${inside} left${m.stage === "upload" ? `. Sending ${m.upload}%` : ""}`, stays: true }; }
  const over = me.status === "out" || me.status === "dead", clock = m.stage === "quiet" ? "" : minutes(m.clock), why = m.stage === "escape" ? "Until the bomb" : "To finish all four", at = v.place ? `: ${v.place}` : "", n = `Computer ${Math.min(4, m.done + 1)} of 4`;
  if (over) return { clock: me.status === "out" ? "" : clock, why: me.status === "out" ? "" : why, text: me.status === "out" ? "You got out" : "You're not coming back up", count: [v.watching && `Watching ${v.watching}`, `${inside} still inside`].filter(Boolean).join(". "), stays: true };
  const [text, count] = m.stage === "power" ? [`Restore the power${at}`, n] : m.stage === "hack" ? [`Hack the computer${at}`, n] : m.stage === "upload" ? ["Defend the computer", `Sending ${m.upload}%. ${m.wave ? `Wave ${m.wave} of 3. ` : ""}Computer health ${m.panel}%`] : m.stage === "repair" ? ["Repair the computer", `Stopped at ${m.upload}%`] : m.stage === "quiet" ? ["", ""]
    : m.lift === "" ? [`Call the elevator${at}`, ""] : m.lift === "called" ? [`Get to the elevator${at}`, `Here in ${m.liftLeft} s`] : m.lift === "here" ? ["Get on the elevator", `Leaves in ${m.liftLeft} s`] : ["The elevator is gone", ""];
  return { clock, why, text, count, stays: true };
}

/** Zombies: everyone's money, what perks you have, and what is running. */
function purse(m: Match | null, id: string) {
  const on = m?.mode === "zombies" && m.phase === "play"; show("purse", on); if (!on) return;
  html("purse", `${[...m.points.values()]}|${[...m.players.keys()]}|${m.perks.get(id)}|${m.boost}`, () => {
    const chip = (k: string, name: string, tint: string, more = "") => `<span class="chip" role="img" aria-label="${name}${more && `, ${more} seconds`}"><img src="${face(k, tint)}" alt="">${more && `<i>${more}</i>`}</span>`;
    return `<b aria-label="Your money">${money(m.points.get(id) ?? 0)}</b>${[...m.players].filter(([k, p]) => k !== id && !p.monster).slice(0, 7).map(([k, p]) => `<em>${p.name.replace(" (bot)", "").replace(/[<&]/g, "")} ${money(m.points.get(k) ?? 0)}</em>`).join("")}<div>${(m.perks.get(id) ?? "").split(",").filter(Boolean).map((k) => chip(k, PERKS[k].name, PERKS[k].tint)).join("")}${m.boost.split(",").filter(Boolean).map((x) => { const [k, n] = x.split(":"); return chip(k, BOOSTS[k].name, BOOSTS[k].tint, n); }).join("")}</div>`;
  });
}
const faces = new Map<string, string>(), face = (k: string, tint: string) => { let u = faces.get(k); if (!u) faces.set(k, (u = badge(k, tint).toDataURL())); return u; };
let fadeGoal = 0;
function top(v: HudView) {
  const { m, me } = v, g = m && me ? goal(m, me, v) : { clock: "", why: "", text: "", count: "", stays: true };
  put("clock", g.clock); put("why", g.why); put("count", g.count);
  const urgent = m?.stage === "escape" || (m?.mode === "duel" && m.stage === "hunt") || (m?.mode === "hunted" && m.phase === "play" && m.clock <= 60) || m?.vault === "closing" || (!!m?.lockLeft && m.lockLeft <= 15);
  if (!same("urgent", urgent)) $("goal").classList.toggle("urgent", urgent);
  // The objective shows when it changes, then gets out of the way
  if (!same("aim-text", `${g.text}|${g.stays}`)) {
    const e = $("aim"); clearTimeout(fadeGoal); e.textContent = g.text; e.hidden = !g.text; e.classList.remove("gone");
    if (!g.stays) fadeGoal = window.setTimeout(() => e.classList.add("gone"), 6000);
  }
  const playing = !!m && !!me && m.phase === "play";
  // Heist: a mark for each one that is needed, the finished ones first and then those somebody is at
  const marks = !playing || m.exits !== "shut" ? [] : m.need ? Array.from({ length: m.need }, (_, i) => ({ state: i < m.done ? "done" : [...m.terminals].filter((t) => t.state === "busy" || t.state === "jammed")[i - m.done]?.state ?? "locked" })) : [...m.terminals].filter((t) => t.kind !== "power");
  show("marks", marks.length > 0);
  html("marks", marks.map((t) => t.state).join(), () => marks.map((t) => `<i class="${t.state}"></i>`).join(""));
  if (marks.length && !same("marks-label", m!.done)) $("marks").ariaLabel = `${m!.done} of ${marks.length} computers done`;
  const prey = playing && me.monster ? [...m.players.values()].filter((p) => !p.monster && (p.status === "up" || p.status === "down")).length : -1;
  show("prey", prey >= 0); if (prey >= 0) html("prey", String(prey), () => `${icon("person")}<b>${prey}</b><span class="sr">humans left</span>`);
}

/** The middle of the screen, only when something has happened to you. */
function state(v: HudView) {
  const { m, me } = v; let big = "", line = "", sub = "", bad = false;
  if (m && me && m.phase === "play" && me.status === "down") {
    const others = [...m.players.values()].filter((p) => !p.monster && p.status === "up"), helper = others.find((p) => p.using === `r:${v.id}`);
    const near = others.map((p) => ({ p, d: Math.round(Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z)) })).sort((a, b) => a.d - b.d)[0];
    big = String(me.bleed); line = "You're down"; bad = true;
    sub = helper ? `${helper.name} is helping you up, ${helper.progress}%` : v.m?.perks.get(v.id)?.includes("wind") ? "Second wind is getting you up" : near ? `${near.p.name} is closest, ${near.d} m away` : "Nobody is left to help";
  } else if (m && me && m.phase === "play" && me.monster && me.stunned) { line = "Stunned"; big = (me.stunned / 10).toFixed(1); }
  show("state", !!line); if (!line || same("state", `${big}|${line}|${sub}`)) return;
  const [l, b, s] = $("state").children as unknown as HTMLElement[]; l.textContent = line; b.textContent = big; s.textContent = sub; $("state").classList.toggle("bad", bad);
}

const DOING: Record<string, string> = { "g:vault": "Wrecking the vault generator", "g:exits": "Wrecking the exit generator", "h:bandage": "Bandaging", "h:medkit": "Using the medkit" };
/** Fills an element with words, putting a small drawing by the things that have one and a colour chip by each card. The word stays. */
function worded(e: HTMLElement, text: string) {
  e.replaceChildren(...text.split(/((?:green|blue|yellow|red|black) card)/i).map((part) => {
    const card = /^(\w+) card$/i.exec(part)?.[1].toLowerCase(); if (!card || !CARDS[card]) return part;
    const s = document.createElement("span"), chip = document.createElement("i"); s.className = "card-word"; chip.style.background = CARDS[card].colour; s.append(chip, part); return s;
  }));
  const thing = /barricade|jammer|workbench/i.exec(text)?.[0].toLowerCase(); if (thing) e.insertAdjacentHTML("afterbegin", icon(thing));
}
/** The thing you could use, or the thing you're in the middle of. */
function prompt(v: HudView, live: boolean) {
  const me = v.me, using = live ? me!.using : "";
  const doing = using.startsWith("r:") ? `Helping ${v.m!.players.get(using.slice(2))?.name ?? "them"} up` : /^w\d/.test(using) ? "Putting the boards back" : /^x\d/.test(using) ? "Repairing the computer" : /^d\d/.test(using) ? "Working on the door" : DOING[using] ?? "";
  const line = doing || (v.m?.phase === "play" && me?.status !== "up" ? "" : v.prompt), p = doing ? me!.progress : -1;
  const key = !doing && line ? (v.touch ? "touch" : KEYS.use[+v.pad]) : "";
  if (!same("prompt", `${key}|${line}`)) {
    const e = $("prompt"); e.hidden = !line; e.replaceChildren();
    if (key) { const k = document.createElement("kbd"); if (v.touch) k.innerHTML = icon("use"); else k.textContent = key; e.append(k); }
    const s = document.createElement("span"); worded(s, line); e.append(s, document.createElement("i"));
  }
  if (!same("progress", `${p}|${line}`)) { $("prompt").classList.toggle("doing", p >= 0); $("prompt").style.setProperty("--p", String(Math.max(0, p) / 100)); }
}

const TOUCH = ["t-fire", "t-lunge", "t-sneak2", "t-gear"], PRESS = ["swing", "lunge", "sneak", "disrupt"] as const;
/** Swing, then the three powers this monster picked, each with the seconds until it is ready. */
function powers(me: Player, v: HudView) {
  const x = me as Player, mine = (x.kit || kit()).split(",");
  const left = Array.from(x.powers);
  const waits = [me.cooldown ? (me.cooldown / 10).toFixed(1) : "", ...[0, 1, 2].map((i) => (left[i] > 0 ? String(Math.ceil(left[i])) : ""))];
  if (same("powers", `${waits}|${me.sneak}|${mine}|${v.pad}|${v.touch}`)) return;
  const names = ["Swing", ...mine.map((k) => POWERS[k]?.name ?? k)], pics = ["claw", ...mine];
  html("powers", `${v.pad}|${mine}`, () => names.map((name, i) => `<span role="img">${icon(pics[i])}<b></b><kbd>${KEYS[PRESS[i]][+v.pad]}</kbd><em>${name}</em></span>`).join(""));
  names.forEach((name, i) => {
    const on = mine[i - 1] === "stalker" && me.sneak > 0, n = on ? String(me.sneak) : waits[i], e = $("powers").children[i] as HTMLElement;
    e.className = on ? "on" : n ? "wait" : ""; e.children[1].textContent = n; e.ariaLabel = `${name}: ${on ? `on for ${n} seconds` : n ? `ready in ${n} seconds` : "ready"}`;
    // On a phone the buttons themselves say when they're ready
    const b = $(TOUCH[i]); b.dataset.wait = n; b.classList.toggle("wait", !!n && !on);
    if (i && b.dataset.power !== mine[i - 1]) { b.dataset.power = mine[i - 1]; b.innerHTML = icon(mine[i - 1]); b.ariaLabel = name; }
  });
}

let spread = -1, rounds = 0;
/** Four short ticks that open with the gun's hip spread and kick wider on each shot. While aiming, one small dot. */
function crosshair(v: HudView, live: boolean) {
  const me = v.me, held = !live || me!.monster ? -1 : me!.hands === "primary" ? 0 : me!.hands === "secondary" ? 1 : -1;
  const kind = held < 0 ? "" : held ? me!.secondary : me!.primary;
  show("dot", live); if (!same("aimed", v.aiming)) $("dot").classList.toggle("aimed", v.aiming);
  if (!same("cross", kind)) { spread = WEAPONS[kind] ? Math.round(4 + WEAPONS[kind].hip * 400) : 0; $("dot").classList.toggle("bare", !spread); $("dot").style.setProperty("--g", `${spread}px`); rounds = 0; }
  const n = held < 0 ? 0 : me!.mags[held] ?? 0;
  if (n < rounds && !calm.matches && !document.body.classList.contains("calm")) for (const t of $("dot").children) t.animate([{ translate: "0 -8px" }, { translate: "0 0" }], { duration: 180, easing: "ease-out" });
  rounds = n;
}

export function drawHud(v: HudView) {
  const { m, me } = v, live = !!m && !!me && m.phase !== "results" && me.status === "up", human = live && !me!.monster, beast = live && me!.monster;
  if (m) track(m); // the results screen wants to know how long everyone lasted
  if (!same("touch", v.touch)) $("hud").classList.toggle("thumbs", v.touch); // leaves room for the buttons
  if (!same("beast", !!beast)) {
    $("hud").classList.toggle("beast", !!beast); const b = $("t-fire"); b.innerHTML = icon(beast ? "claw" : "fire"); b.ariaLabel = beast ? "Swing" : "Fire";
    // The gear button is a power for the monster; give it its drawing and name back
    if (!beast) { delete b.dataset.wait; b.classList.remove("wait"); const g = $("t-gear"); g.innerHTML = icon("flash"); g.ariaLabel = "Use gear"; delete g.dataset.wait; delete g.dataset.power; g.classList.remove("wait"); }
  }
  top(v); state(v); purse(m, v.id);
  // One more hit of either kind would finish you
  const hurt = live && me!.hp <= (beast ? me!.maxHp * 0.25 : MONSTER.lungeHit);
  meter("health", "health", live ? me!.hp : 0, live ? me!.maxHp : 0, "Health", hurt);
  meter("shield", beast ? "shield" : "vest", beast ? me!.shield : human ? me!.vest : 0, beast ? me!.maxShield : human && me!.vest ? me!.vestMax : 0, beast ? "Shield" : "Armour", false);
  show("low", hurt);
  show("bag", human); if (!human) show("cards", false);
  if (human) {
    html("slugs", `${me!.bandages}/${me!.medkits}`, () => ([["bandage", me!.bandages, "Bandages"], ["medkit", me!.medkits, "Medkits"]] as const).map(([k, n, name]) => `<span class="${n ? "" : "none"}" role="img" aria-label="${name}: ${n}">${icon(k)}<b>${n}</b></span>`).join(""));
    html("cards", me!.cards, () => me!.cards.split(",").filter(Boolean).map((c) => `<span class="card-word"><i style="background:${CARDS[c]?.colour}"></i>${c[0].toUpperCase()}${c.slice(1)}<span class="sr"> card</span></span>`).join(""));
    show("cards", !!me!.cards);
    html("worth", String(me!.bagValue), () => (me!.bagValue ? `${icon("bag")}<b>${money(me!.bagValue)}</b>` : ""));
  }
  show("arms", human || (beast && !v.touch));
  show("powers", beast && !v.touch); if (beast) powers(me!, v);
  if (human) weapons(me!, v); else { show("ammo", false); show("other", false); show("gear", false); }
  crosshair(v, live);
  prompt(v, live);
  show("heard", !!v.threat);
  if (v.threat && !same("heard", `${v.threat.angle.toFixed(2)}${v.threat.text}`)) {
    $("heard").style.setProperty("--a", `${v.threat.angle}rad`); $("heard").lastElementChild!.textContent = v.threat.text;
  }
}

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** hurt: you took damage, from `angle` if known (clockwise from ahead). hit: yours landed. heal: health went up. */
export function flash(kind: "hurt" | "heal", angle?: number) {
  const e = $("hurt"); e.className = kind; e.getAnimations().forEach((a) => a.cancel());
  e.style.boxShadow = angle === undefined || kind !== "hurt" ? "" : `inset ${-Math.sin(angle) * 9}vmin ${Math.cos(angle) * 9}vmin 7vmin -3vmin var(--red-edge)`;
  e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: kind === "hurt" ? 700 : 400, easing: "ease-out" });
}

let fade = 0;
export function say(text: string) {
  const e = $("event"); clearTimeout(fade); worded(e, text); e.hidden = !text; e.classList.remove("gone");
  fade = window.setTimeout(() => { e.classList.add("gone"); fade = window.setTimeout(() => { e.hidden = true; }, 500); }, 4000);
}
