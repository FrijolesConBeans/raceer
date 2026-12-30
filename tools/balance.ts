// Rounds against the computer monster with scripted first-timers, to see how long a round runs and who gets out.
// They don't know the map: they wander into rooms they haven't seen, head for a computer only once they hear or see it,
// pick up what they pass, run when chased and sometimes hide.
// Run: npx tsx tools/balance.ts [rounds] [map] [humans] [easy|normal|hard]   (no map or humans: both maps with 1, 3 and 7)
import { existsSync, readFileSync } from "node:fs";
import { Game, shutDoors, usable } from "../shared/match.ts";
import { gear, list } from "../shared/bag.ts";
import { AMMO_KINDS, WEAPONS } from "../shared/items.ts";
import { AIM, FIRE, HEAL, RELOAD, SPRINT, SWAP, USE, type Input } from "../shared/sim.ts";
import { HUMAN, ROUND, TICK } from "../shared/tuning.ts";
import { enters, type Point } from "../shared/world.ts";
import { MAPS, world } from "../shared/maps/index.ts";
import type { Spot } from "../shared/maps/types.ts";
import type { Player } from "../shared/state.ts";
import { answer } from "../test/rig.ts";

for (const { id } of MAPS) { const file = new URL(`../dist-nav/${id}.json`, import.meta.url); if (existsSync(file)) world(id).loadNav(JSON.parse(readFileSync(file, "utf8"))); }

const HEARS = 20, SEES = 40; // metres: a computer's chirp, and how far off one is noticed
const flat = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const far3 = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y - b.y) * 3, a.z - b.z);
const eye = (p: Point) => ({ x: p.x, y: p.y + HUMAN.standEye, z: p.z });

type Goal = { kind: "room" | "computer" | "item" | "save" | "exit" | "flee" | "hide"; at: Point; key: string };
type Mind = {
  id: string; goal: Goal | null; path: Point[]; seen: Set<string>; known: Set<number>; skip: Set<string>; locked: Set<number>;
  held: number; puzzle: number; hp: number; hit: number; threat: number; hidden: number; was: Point; checked: number;
};

const LEVEL = process.argv[5] ?? "normal";
export function play(seed: number, map: string, humans: number) {
  const g = new Game(() => {}, seed), m = g.state;
  m.map = map; g.setLevel(LEVEL);
  for (let i = 0; i < humans; i++) g.join(`p${i}`, "");
  g.setBot(true); for (let i = 0; i < humans; i++) g.ready(`p${i}`, true);
  while (m.phase !== "play") g.tick();
  const w = g.world, { def } = w, hunter = m.players.get("computer")!;
  let n = 0; const rnd = () => (n = (Math.imul(n + seed * 7919 + 1, 48271) >>> 0) % 2147483647) / 2147483647;
  for (let i = 0; i < 8; i++) rnd();
  const front = (s: { at: Spot; yaw: number }): Point => ({ x: s.at[0] + Math.sin(s.yaw) * 0.9, y: s.at[1] - 1.45, z: s.at[2] + Math.cos(s.yaw) * 0.9 });
  const rooms = def.rooms.filter((r) => r.kind !== "crawl" && r.kind !== "shaft" && r.kind !== "vault")
    .map((r) => ({ name: r.name, key: `${r.name}|${r.area[0]}|${r.area[2]}|${r.y}`, at: { x: (r.area[0] + r.area[1]) / 2, y: r.y, z: (r.area[2] + r.area[3]) / 2 } }));
  const clear = (a: Point, b: Point) => w.firstHit(eye(a), eye(b), shutDoors(m)) === 1;
  const minds: Mind[] = Array.from({ length: humans }, (_, i) => ({ id: `p${i}`, goal: null, path: [], seen: new Set(), known: new Set(), skip: new Set(), locked: new Set(), held: 0, puzzle: 0, hp: 100, hit: -1e9, threat: -1e9, hidden: 0, was: { x: 0, y: 0, z: 0 }, checked: 0 }));

  function go(mind: Mind, p: Player, goal: Goal) {
    mind.goal = goal;
    // Doors found locked are remembered and walked round
    const no = [...mind.locked].map((d) => w.doors[d]);
    mind.path = w.path(p, goal.at, no.length ? (q) => !no.some((s) => q.x > s.x0 - 0.45 && q.x < s.x1 + 0.45 && q.z > s.z0 - 0.45 && q.z < s.z1 + 0.45 && q.y > s.y0 - 1 && q.y < s.y1) : undefined);
    mind.was = { x: p.x, y: p.y, z: p.z }; mind.checked = 0;
    if (!mind.path.length && flat(p, goal.at) > 2) { mind.skip.add(goal.key); mind.goal = null; }
  }

  /** Where to run: somewhere away from it, better still out of its sight. */
  function escape(p: Player) {
    const { p: nodes } = w.nav(); let best: Point | null = null, score = -1e9;
    for (let k = 0, tries = 0; k < 30 && tries < 4000; tries++) {
      const q = nodes[Math.floor(rnd() * nodes.length)], d = flat(p, q);
      if (d < 10 || d > 30 || Math.abs(q.y - p.y) > 2) continue;
      k++;
      const toward = ((q.x - p.x) * (hunter.x - p.x) + (q.z - p.z) * (hunter.z - p.z)) / (d * (flat(p, hunter) || 1));
      const s = flat(q, hunter) - toward * 20 + (clear(q, hunter) ? 0 : 15);
      if (s > score) { score = s; best = q; }
    }
    return best;
  }

  function think(mind: Mind, p: Player, t: number): Input {
    const i: Input = { seq: t + 1, mx: 0, mz: 0, yaw: p.yaw, pitch: 0, buttons: 0, at: m.tick };
    const press = (b: number) => { if (t - mind.held >= 20) { i.buttons |= b; mind.held = t; } };
    const face = (q: Point) => { i.yaw = Math.atan2(p.x - q.x, p.z - q.z); };
    if (p.status === "down") {
      const mate = [...m.players.values()].find((q) => !q.monster && q.status === "up");
      if (mate && flat(p, mate) > 1.5) { face(mate); i.mz = 1; }
      return i;
    }
    if (p.hp < mind.hp) mind.hit = t;
    mind.hp = p.hp;
    if (p.hidden >= 0) { if (t > mind.hidden) press(USE); return i; }

    const d = flat(p, hunter), sees = hunter.status === "up" && !hunter.vanished && d < 18 && Math.abs(hunter.y - p.y) < 3 && clear(p, hunter);
    if (sees || t - mind.hit < 2) mind.threat = t;
    const chased = t - mind.threat < 6 * TICK;

    if (p.using[0] === "t") {
      if (sees && d < 8) { i.mz = -1; return i; } // drops it and backs off
      if (!mind.puzzle) mind.puzzle = t + Math.round((20 + rnd() * 10) * TICK);
      else if (t >= mind.puzzle) {
        const good = answer(m.terminals[Number(p.using.slice(1))].seed);
        g.solve(mind.id, rnd() < 1 / 6 ? good.map((v, k) => (k ? v : v + 1)) : good);
        mind.puzzle = 0; mind.goal = null;
      }
      return i;
    }
    mind.puzzle = 0;
    if (t % (90 * TICK) === 0) for (const key of mind.skip) if (key[0] === "t" || key[0] === "x") mind.skip.delete(key); // tries again later
    if (p.using) return i; // bandaging or saving: holds still
    if (p.using === "" && mind.goal?.kind === "save") i.buttons |= USE;

    // Notices: rooms walked into, computers heard or seen
    if (t % 30 === 0) {
      for (const r of def.rooms) if (p.x > r.area[0] && p.x < r.area[1] && p.z > r.area[2] && p.z < r.area[3] && Math.abs(p.y - r.y) < 2) mind.seen.add(`${r.name}|${r.area[0]}|${r.area[2]}|${r.y}`);
      m.terminals.forEach((term, k) => { if (mind.known.has(k)) return; const at = front(def.terminals[term.spot]), far = far3(p, at); if (far < HEARS || (far < SEES && Math.abs(at.y - p.y) < 2 && clear(p, at))) mind.known.add(k); });
    }

    const mag = p.hands ? p.mags[p.hands === "primary" ? 0 : 1] : 0;
    if (chased) {
      const w0 = p.hands ? WEAPONS[p[p.hands as "primary"]] : null, spare = w0 ? p.ammo[AMMO_KINDS.indexOf(w0.ammo)] : 0;
      if (!p.hands && (p.primary || p.secondary)) press(SWAP);
      // Stands and shoots at first; once hit, runs
      if (sees && d < 12 && d > 3 && mag && t - mind.hit > 4 * TICK) {
        face(hunter); i.yaw += Math.sin(t / 7) * 0.07; i.buttons |= AIM | (t % 30 < 15 ? FIRE : 0); i.mz = d < 7 ? -1 : 0; mind.goal = null; return i;
      }
      if (w0 && !mag && spare && !p.reloading) press(RELOAD);
      if (!sees && t - mind.threat > 2 * TICK && mind.goal?.kind !== "hide") {
        const h = def.hides.findIndex((x, k) => Math.abs(x.at[1] - p.y) < 1.5 && Math.hypot(x.at[0] - p.x, x.at[2] - p.z) < 6 && !mind.skip.has(`h${k}`));
        if (h >= 0) {
          mind.skip.add(`h${h}`);
          const x = def.hides[h];
          if (rnd() < 0.35) go(mind, p, { kind: "hide", at: { x: x.at[0] + Math.sin(x.yaw) * 0.9, y: x.at[1], z: x.at[2] + Math.cos(x.yaw) * 0.9 }, key: `h${h}` });
        }
      }
      if (mind.goal?.kind !== "flee" && mind.goal?.kind !== "hide") { const to = escape(p); if (to) go(mind, p, { kind: "flee", at: to, key: "flee" }); }
    } else {
      if (mind.goal?.kind === "flee") mind.goal = null;
      if (p.hp < 70 && p.bandages + p.medkits > 0) press(HEAL);
      if (p.hands && !mag && !p.reloading && t % 120 === 0) press(RELOAD);
      if (t % 30 === 0 && mind.goal?.kind !== "save") {
        const mate = [...m.players.entries()].find(([, q]) => !q.monster && q.status === "down" && flat(p, q) < 15 && Math.abs(q.y - p.y) < 2 && (p.medkits > 0 || p.bandages >= 2));
        if (mate) go(mind, p, { kind: "save", at: { x: mate[1].x, y: mate[1].y, z: mate[1].z }, key: `s${mate[0]}` });
      }
      // Something worth taking close by
      if (t % 30 === 15 && (!mind.goal || mind.goal.kind === "room")) {
        for (const [key, x] of m.items) if (!mind.skip.has(key) && Math.abs(x.y - p.y) < 1.9 && Math.hypot(x.x - p.x, x.z - p.z) < 6 && w.firstHit(eye(p), { x: x.x, y: x.y + 0.2, z: x.z }, shutDoors(m)) === 1) { go(mind, p, { kind: "item", at: { x: x.x, y: p.y, z: x.z }, key }); break; }
      }
      // A computer it knows of beats wandering
      if (t % 30 === 0 && (!mind.goal || mind.goal.kind === "room")) {
        const open = [...mind.known].filter((k) => m.terminals[k].state === "locked" && !mind.skip.has(`t${k}`)).map((k) => ({ k, at: front(def.terminals[m.terminals[k].spot]) })).sort((a, b) => far3(p, a.at) - far3(p, b.at))[0];
        if (open) go(mind, p, { kind: "computer", at: open.at, key: `t${open.k}` });
      }
      if (!mind.goal && m.exits === "open") {
        const out = def.exitAreas.map(([x0, x1, z0, z1], k) => ({ k, at: { x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2 } })).filter((o) => !mind.skip.has(`x${o.k}`)).sort((a, b) => flat(p, a.at) - flat(p, b.at))[0];
        if (out) go(mind, p, { kind: "exit", at: out.at, key: `x${out.k}` });
      }
      if (!mind.goal) {
        let fresh = rooms.filter((r) => !mind.seen.has(r.key) && !mind.skip.has(r.key));
        // Seen it all: starts over
        if (!fresh.length) { mind.seen.clear(); mind.skip.clear(); fresh = rooms; }
        const next = fresh.sort((a, b) => far3(p, a.at) - far3(p, b.at)).slice(0, 4);
        const r = next[Math.floor(rnd() * next.length)];
        go(mind, p, { kind: "room", at: r.at, key: r.key });
      }
    }

    const goal = mind.goal; if (!goal) return i;
    while (mind.path.length && flat(p, mind.path[0]) < 0.5) mind.path.shift();
    const next = mind.path[0] ?? goal.at, left = flat(p, goal.at);
    const arrive = goal.kind === "item" || goal.kind === "save" ? 1.5 : goal.kind === "room" ? 1.6 : 0.6;
    if (left > arrive || Math.abs(goal.at.y - p.y) > 1.5) {
      face(next); i.mz = 1;
      if (goal.kind === "flee" || (goal.kind === "exit" && t % (20 * TICK) < 6 * TICK)) i.buttons |= SPRINT;
      // A shut door on the way
      const dx = next.x - p.x, dz = next.z - p.z, len = Math.hypot(dx, dz) || 1, ahead = { x: p.x + (dx / len) * 1.2, y: p.y + 1, z: p.z + (dz / len) * 1.2 };
      const door = w.doors.findIndex((s, k) => !m.doors[k].open && enters(s, { x: p.x, y: p.y + 1, z: p.z }, ahead) >= 0);
      if (door >= 0) {
        const lock = m.doors[door].lock;
        if (m.doors[door].bar || m.doors[door].jam || (lock && !list(p.cards).includes(lock) && !gear(p).has("lockpick"))) { mind.locked.add(door); mind.goal = null; } // picks again, going round it
        else press(USE);
      }
      mind.checked += 1;
      if (mind.checked > 4 * TICK) { if (flat(p, mind.was) < 1) { mind.skip.add(goal.key); mind.goal = null; } mind.was = { x: p.x, y: p.y, z: p.z }; mind.checked = 0; }
      // Room centres under furniture can't be stood on
      if (goal.kind === "room" && !mind.path.length && left < 3) { mind.seen.add(goal.key); mind.goal = null; }
    } else if (goal.kind === "computer") {
      const k = Number(goal.key.slice(1)), spot = def.terminals[m.terminals[k].spot];
      if (m.terminals[k].state !== "locked") mind.goal = null;
      else { face({ x: spot.at[0], y: p.y, z: spot.at[2] }); if (usable(m, p)?.kind === "terminal") press(USE); else i.mz = 0.4; }
    } else if (goal.kind === "item") {
      face(goal.at);
      const u = usable(m, p);
      if (u?.kind === "item") press(USE);
      if (t - mind.held === 0 || !m.items.has(goal.key)) { mind.skip.add(goal.key); mind.goal = null; }
    } else if (goal.kind === "save") {
      face(goal.at); i.buttons |= USE; const q = m.players.get(goal.key.slice(1)); if (q?.status !== "down") mind.goal = null;
    } else if (goal.kind === "hide") {
      face(def.hides[Number(goal.key.slice(1))] ? { x: def.hides[Number(goal.key.slice(1))].at[0], y: p.y, z: def.hides[Number(goal.key.slice(1))].at[2] } : goal.at);
      if (usable(m, p)?.kind === "hide") press(USE);
      mind.hidden = t + Math.round((8 + rnd() * 12) * TICK); if (t - mind.held === 0) mind.goal = null;
    } else {
      mind.seen.add(goal.key); mind.goal = null;
    }
    return i;
  }

  let t = 0, contacts = 0, first = -1, lastSeen = -1e9, doneAt = -1, aliveAtDone = 0;
  for (; m.phase === "play" && t < 3600 * TICK; t++) {
    for (const mind of minds) { const p = m.players.get(mind.id)!; if (p.status === "up" || p.status === "down") g.input(mind.id, [think(mind, p, t)]); }
    g.tick();
    if (doneAt < 0 && m.done === m.terminals.length) { doneAt = t / TICK; aliveAtDone = minds.filter((x) => { const s = m.players.get(x.id)!.status; return s === "up" || s === "down"; }).length; }
    // A contact: it lays eyes on someone after at least 20 s of seeing nobody
    if (t % 15 === 0 && hunter.status === "up" && minds.some((mind) => { const p = m.players.get(mind.id)!; return p.status === "up" && g.canSee(hunter, p); })) {
      if (t - lastSeen > 20 * TICK) { contacts++; if (first < 0) first = t / TICK; }
      lastSeen = t;
    }
  }
  const out = minds.filter((x) => m.players.get(x.id)!.status === "out").length;
  return { out: out / humans, doneAt, aliveAtDone, humansOut: out, seconds: t / TICK, first: first < 0 ? t / TICK : first, contacts, done: m.done / m.terminals.length, killed: m.monsterDead, timeUp: t / TICK >= ROUND.maxSeconds };
}

export function report(map: string, humans: number, rounds: number) {
  const all = Array.from({ length: rounds }, (_, k) => play(k + 1, map, humans));
  const mean = (f: (r: (typeof all)[number]) => number) => all.reduce((s, r) => s + f(r), 0) / rounds;
  const mid = (f: (r: (typeof all)[number]) => number) => all.map(f).sort((a, b) => a - b)[rounds >> 1];
  return `${map.padEnd(8)} ${humans} humans, ${rounds} rounds: out ${Math.round(100 * mean((r) => r.out))}%, round ${(mean((r) => r.seconds) / 60).toFixed(1)} min (middle ${(mid((r) => r.seconds) / 60).toFixed(1)}), ` +
    `first contact ${(mid((r) => r.first) / 60).toFixed(1)} min, contacts ${mean((r) => r.contacts).toFixed(1)} (one every ${(mean((r) => r.seconds) / Math.max(0.1, mean((r) => r.contacts)) / 60).toFixed(1)} min), ` +
    `computers ${Math.round(100 * mean((r) => r.done))}%, ran to the time limit ${Math.round(100 * mean((r) => +r.timeUp))}%`;
}

if (process.argv[1]?.endsWith("balance.ts")) {
  const rounds = Number(process.argv[2]) || 30, maps = process.argv[3] ? [process.argv[3]] : MAPS.map((x) => x.id), sizes = process.argv[4] ? [Number(process.argv[4])] : [1, 3, 7];
  for (const map of maps) for (const humans of sizes) console.log(report(map, humans, rounds));
}
