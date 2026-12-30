// What you see while playing: small brass things in the corners, painted words, and nothing in the middle unless it matters.
import type { Match, Player } from "../../shared/state.ts";
import { HUMAN, MONSTER, NET as PISTOL, VALUABLES } from "../../shared/tuning.ts";
import { waiting } from "./board.ts";
import { measure, write } from "./letters.ts";

export type HudView = { m: Match | null; me: Player | null; id: string; prompt: string; aiming: boolean; touch: boolean; pad: boolean; watching: string; threat: { angle: number; text: string } | null };

/** Button names shown next to things you can do: keyboard, then controller. */
export const KEYS = { use: ["E", "X"], swing: ["Click", "RT"], lunge: ["Space", "RB"], sneak: ["Q", "LB"], reload: ["R", "X"], menu: ["Esc", "Start"] };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const was = new Map<string, unknown>();
const same = (key: string, v: unknown) => { if (was.get(key) === v) return true; was.set(key, v); return false; };
/** Shows a line, or hides it when there is nothing to say. */
const put = (id: string, text: string) => { if (same(id, text)) return; $(id).textContent = text; $(id).hidden = !text; };
const show = (id: string, on: boolean) => { if (!same(`${id}?`, on)) $(id).hidden = !on; };
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** A pit check worn on the screen: the number struck in the middle, and a bright rim that shortens as it runs down. */
function check(id: string, n: number, max: number, face: "brass" | "zinc" | "red", what: string) {
  show(id, max > 0); if (!max || same(id, `${n}/${max}${face}`)) return;
  const c = $<HTMLCanvasElement>(id), g = c.getContext("2d")!, m = 64, [hi, lo] = { brass: ["#dcb671", "#94702f"], zinc: ["#c9d0ce", "#7c8583"], red: ["#a5382a", "#5f1a10"] }[face];
  g.clearRect(0, 0, 128, 128); g.lineCap = g.lineJoin = "round";
  const metal = g.createRadialGradient(46, 36, 6, m, m, 74); metal.addColorStop(0, hi); metal.addColorStop(1, lo);
  g.fillStyle = "#0b0906"; g.beginPath(); g.arc(m, m, 63, 0, 7); g.fill();
  g.fillStyle = metal; g.beginPath(); g.arc(m, m, 49, 0, 7); g.fill();
  g.strokeStyle = "#f5f1e2"; g.lineWidth = 7; g.lineCap = "butt"; g.beginPath(); g.arc(m, m, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, n / max)); if (n) g.stroke(); g.lineCap = "round";
  g.fillStyle = "#0b0906"; g.beginPath(); g.arc(m, 27, 5.5, 0, 7); g.fill();
  const s = String(n), size = 34, x = m - measure(s, size) / 2;
  if (face !== "red") { g.strokeStyle = "#fff5"; write(g, s, x + 1.2, 53.2, size, 6, 1); }
  g.strokeStyle = face === "red" ? "#fff" : "#120d06"; write(g, s, x, 52, size, 6, 1);
  c.ariaLabel = `${what} ${n} of ${max}`;
}

/** What to do now, worked out from the round itself so it can't disagree with it. */
function goal(m: Match, me: Player, v: HudView): [clock: string, text: string, count: string] {
  const all = [...m.players.values()], inside = all.filter((p) => !p.monster && p.status === "up").length, total = m.terminals.length;
  if (m.phase === "lobby") return [m.countdown ? String(m.countdown) : "", m.countdown ? "Get ready" : waiting(m, v.id), !m.countdown && !me.ready && !v.touch ? `Get ready on the board: ${KEYS.menu[+v.pad]}` : ""];
  if (m.phase === "results") return ["", m.resultsLeft ? `Next round in ${m.resultsLeft} s` : "", ""];
  const clock = m.vault === "closing" ? String(m.vaultLeft) : m.exits === "sealed" ? minutes(m.lockLeft) : "";
  if (me.status !== "up") return [clock, `${me.status === "out" ? `You got out${me.banked ? ` with $${me.banked.toLocaleString("en-US")}` : ""}.` : "You're not coming back up."}${v.watching ? ` Watching ${v.watching}` : ""}`, `${people(inside)} still inside`];
  const late = m.exits !== "sealed" && !m.monsterDead && m.roundLeft > 0 && m.roundLeft <= 180 ? `The exits seal in ${minutes(m.roundLeft)}` : "";
  if (me.monster) return [clock,
    m.vault === "closing" ? "The vault is closing" : m.exits === "sealed" ? "The exits are sealed. Time is on your side" : m.exits === "open" ? "The exits are open. Break the generator to trap them" : "Hunt them before the computers are done",
    late || `${people(inside)} left inside${m.exits === "shut" ? `, ${m.done} of ${total} computers done` : ""}`];
  return [clock,
    m.vault === "closing" ? "The vault is closing. Get out of it" : m.exits === "sealed" ? "The exits are sealed. Kill the monster to open them" : m.exits === "open" ? (m.vault === "open" ? "The exits and the vault are open" : "The exits are open. Get out") : "Get the computers running",
    late || (m.exits === "shut" ? `${m.done} of ${total} done${m.monsterDead ? ". The monster is dead" : ""}` : m.monsterDead ? "The monster is dead" : "")];
}

/** The bag, one brass slug per thing, as long as the slots it takes. */
function bag(me: Player) {
  if (same("bag", `${me.bag}|${me.bagValue}`)) return;
  const things = me.bag ? me.bag.split(",") : [], slug = (n: number, cls: string) => { const i = document.createElement("i"); i.className = cls; i.style.setProperty("--n", String(n)); return i; };
  $("slugs").replaceChildren(...things.map((k) => slug(VALUABLES[k]?.slots ?? 1, "full")), ...Array.from({ length: Math.max(0, HUMAN.bagSlots - me.bagSlots) }, () => slug(1, "")));
  $("slugs").ariaLabel = `Bag: ${me.bagSlots} of ${HUMAN.bagSlots} slots used`; $("slugs").role = "img";
  $("worth").textContent = me.bagSlots ? `$${me.bagValue.toLocaleString("en-US")}` : "Bag empty";
}
function ammo(me: Player) {
  if (same("ammo", `${me.mag}/${me.reserve}/${me.reloading}`)) return;
  const box = $("rounds"); if (!box.childElementCount) box.innerHTML = "<i></i>".repeat(PISTOL.magazine);
  // While reloading the row fills back up at the speed the reload is really going
  const shown = me.reloading ? Math.floor((me.reloading / 100) * PISTOL.magazine) : me.mag;
  [...box.children].forEach((r, i) => r.classList.toggle("in", i < shown)); box.classList.toggle("busy", !!me.reloading);
  $("mag").classList.toggle("busy", !!me.reloading); $("mag").textContent = me.reloading ? "Reloading" : String(me.mag); $("spare").textContent = me.reloading ? "" : `and ${me.reserve} spare`;
}
function powers(me: Player, v: HudView) {
  const wait = (n: number) => (n > 0 ? `${n} s` : "Ready"), states = [me.cooldown ? `${(me.cooldown / 10).toFixed(1)} s` : "Ready", wait(Math.ceil(me.lungeWait)), me.sneak ? `Silent, ${me.sneak} s` : wait(me.sneakWait)];
  if (same("powers", states.join() + v.pad + v.touch)) return;
  if (!v.touch) [KEYS.swing, KEYS.lunge, KEYS.sneak].forEach((k, i) => { const [, key, state] = $<HTMLTableElement>("powers").rows[i].cells; key.textContent = k[+v.pad]; state.textContent = states[i]; state.className = states[i] === "Ready" ? "" : "wait"; });
  // On a phone the buttons themselves say when they're ready
  else ([["t-lunge", "Lunge"], ["t-sneak2", "Go silent"]] as const).forEach(([id, name], i) => { const s = states[i + 1]; $(id).textContent = s === "Ready" ? name : s.replace(", ", " "); $(id).classList.toggle("wait", s !== "Ready"); });
}

export function drawHud(v: HudView) {
  const { m, me } = v, live = !!m && !!me && m.phase === "play" && me.status === "up", human = live && !me!.monster, beast = live && me!.monster;
  if (!same("touch", v.touch)) $("hud").classList.toggle("thumbs", v.touch); // leaves room for the buttons
  const [clock, text, count] = m && me ? goal(m, me, v) : ["", "", ""];
  put("clock", clock); put("aim", text); put("count", count);
  if (!same("monster", !!beast)) { $("t-fire").textContent = beast ? "Swing" : "Fire"; $("hud").classList.toggle("beast", !!beast); }
  // One more hit of either kind would finish you: the check turns over to its red side
  check("health", live ? me!.hp : 0, live ? me!.maxHp : 0, beast ? "brass" : me && me.hp <= MONSTER.lungeHit ? "red" : "brass", "Health");
  check("shield", beast ? me!.shield : 0, beast ? me!.maxShield : 0, "zinc", "Shield");
  show("bag", human); if (human) bag(me!);
  show("ammo", human && me!.gun); if (human && me!.gun) ammo(me!);
  show("powers", beast && !v.touch); if (beast) powers(me!, v);
  show("dot", human && me!.gun); if (!same("aiming", v.aiming)) $("dot").classList.toggle("aim", v.aiming);

  // Wrecking a generator takes over the prompt, since that is the thing you're doing
  const wreck = beast && me!.using.startsWith("g:"), use = v.prompt && !v.touch ? KEYS.use[+v.pad] : "";
  const line = wreck ? `Wrecking the ${me!.using === "g:vault" ? "vault" : "exit"} generator, ${me!.progress}%` : v.prompt;
  if (!same("prompt", `${use}|${line}`)) {
    $("prompt").hidden = !line; $("prompt").replaceChildren(line);
    if (use && !wreck) { const k = document.createElement("kbd"); k.textContent = use; $("prompt").prepend(k); }
  }
  if (!same("wreck", wreck ? me!.progress : -1)) { $("prompt").classList.toggle("wreck", wreck); $("prompt").style.setProperty("--p", `${wreck ? me!.progress : 0}%`); }

  show("heard", !!v.threat);
  if (v.threat && !same("heard", `${v.threat.angle.toFixed(2)}${v.threat.text}`)) {
    $("heard").style.setProperty("--a", `${v.threat.angle}rad`); $("heard").lastElementChild!.textContent = v.threat.text;
  }
}

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** hurt: you took damage. hit: yours landed. heal: health went up. */
export function flash(kind: "hurt" | "hit" | "heal") {
  if (kind === "hit") { const d = document.createElement("i"); d.className = "hit"; $("hud").append(d); setTimeout(() => d.remove(), 160); return; }
  $("hurt").className = kind; $("hurt").getAnimations().forEach((a) => a.cancel());
  $("hurt").animate([{ opacity: calm.matches ? 0.5 : 1 }, { opacity: 0 }], { duration: kind === "hurt" ? 520 : 400, easing: "ease-out" });
  if (kind === "hurt" && !calm.matches) $("health").animate([{ rotate: "0deg" }, { rotate: "16deg" }, { rotate: "-11deg" }, { rotate: "5deg" }, { rotate: "0deg" }], { duration: 620, easing: "ease-out" });
}

let fade = 0;
export function say(text: string) {
  const e = $("event"); clearTimeout(fade); e.textContent = text; e.hidden = !text; e.classList.remove("gone");
  fade = window.setTimeout(() => { e.classList.add("gone"); fade = window.setTimeout(() => { e.hidden = true; }, 500); }, 4000);
}
