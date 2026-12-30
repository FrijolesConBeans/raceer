// Where things lie at the start of a round. Spread by walking distance, so far districts and locked rooms are worth the trip.
import { fresh } from "./bag.ts";
import { AMMO_KINDS, GEAR, PARTS, WEAPONS } from "./items.ts";
import type { Spot } from "./maps/types.ts";
import { FLOOR_LOOT, VALUABLES } from "./tuning.ts";
import { enters, type World } from "./world.ts";

const LOCKED_BONUS = 40; // metres: how much further a locked spot counts

const found = new WeakMap<World, Map<Spot, number>>(); // the same spots are asked about every round

/** The grid point for a spot on a desk or shelf: the closest one that isn't the other side of a wall. */
function node(w: World, spot: Spot) {
  let known = found.get(w); if (!known) found.set(w, (known = new Map()));
  let i = known.get(spot); if (i === undefined) known.set(spot, (i = lookFor(w, spot)));
  return i;
}
function lookFor(w: World, [x, y, z]: Spot) {
  const { p, at } = w.nav(), eye = { x, y: y + 1, z };
  let best = -1, far = Infinity;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (const i of at.get(`${Math.floor(x) + dx},${Math.floor(z) + dz}`) ?? []) {
    const q = p[i], d = Math.hypot(q.x - x, q.z - z) + Math.abs(q.y - y) * 3;
    if (d < far && w.firstHit(eye, { x: q.x, y: q.y + 1.6, z: q.z }, w.doors) === 1) { far = d; best = i; }
  }
  return best < 0 ? w.nearest({ x, y, z }) : best;
}

/** Walking distance from the start when only these colours can be opened. Infinity: shut off. */
export function walking(w: World, open: Set<string>) {
  const { p, next, at } = w.nav(), shut = new Set<number>(); // grid steps that go through a locked door
  w.def.doors.forEach((door, n) => {
    if (!door.lock || open.has(door.lock)) return;
    const s = w.doors[n], reach = Math.ceil(door.w / 2) + 2;
    for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) for (const i of at.get(`${Math.floor(door.at[0]) + x},${Math.floor(door.at[2]) + z}`) ?? []) {
      for (let k = 0; k < 8; k++) { const j = next[i * 8 + k]; if (j >= 0 && enters(s, { ...p[i], y: p[i].y + 0.9 }, { ...p[j], y: p[j].y + 0.9 }) >= 0) shut.add(i * 8 + k); }
    }
  });
  const far = new Float64Array(p.length).fill(Infinity), start = node(w, w.def.spawns[0]), todo = [start];
  far[start] = 0;
  for (let n = 0; n < todo.length; n++) for (let k = 0; k < 8; k++) {
    const i = todo[n], j = next[i * 8 + k];
    if (j >= 0 && far[j] === Infinity && !shut.has(i * 8 + k)) { far[j] = far[i] + 1; todo.push(j); }
  }
  return (spot: Spot) => far[node(w, spot)];
}

type Place = { at: Spot; worth: number; locked: boolean };
export function lootRound(w: World, rnd: () => number, humans: number): [string, Spot][] {
  const { def } = w, out: [string, Spot][] = [], pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const colours = [...new Set(def.doors.flatMap((d) => d.lock ?? []))];
  const none = walking(w, new Set()), all = walking(w, new Set(colours)), [sx, , sz] = def.spawns[0];
  const places: Place[] = def.loot.map((at) => {
    const d = all(at), locked = d < Infinity && none(at) === Infinity;
    return { at, locked, worth: (d < Infinity ? d : Math.hypot(at[0] - sx, at[2] - sz)) + (locked ? LOCKED_BONUS : 0) };
  });
  let free = [...places];
  const claim = (q: Place) => { free.splice(free.indexOf(q), 1); return q; };
  /** n places spread from the nearest to the furthest, in that order. A small map runs out and doubles up. */
  const spread = (n: number) => {
    if (free.length < n) free = [...free, ...places];
    const sorted = [...free].sort((a, b) => a.worth - b.worth);
    return Array.from({ length: n }, (_, i) => claim(sorted[Math.floor(((i + rnd()) / n) * sorted.length)]));
  };

  // Cards first. Each goes somewhere the cards before it can already open, so none is ever stuck behind itself
  const open = new Set<string>();
  for (const colour of colours) {
    const can = walking(w, open), ok = free.filter((q) => can(q.at) < Infinity).sort((a, b) => a.worth - b.worth);
    const q = claim(pick(ok.length > 3 ? ok.slice(ok.length >> 1) : ok));
    out.push([`card:${colour}`, q.at]); open.add(colour);
  }

  // One gun each: a pistol close to the start, then rarer ones further out
  const near = free.filter((q) => !q.locked && Math.hypot(q.at[0] - sx, q.at[2] - sz) < 16);
  out.push(["pistol", claim(near.length ? pick(near) : free[0]).at]);
  const guns: string[] = [], most = Math.max(1, Math.floor(humans / 2)); // rifles and shotguns
  let big = 0;
  while (guns.length < humans - 1) {
    const pool = Object.keys(WEAPONS).filter((k) => !(big >= most && WEAPONS[k].slot === "primary" && k !== "smg")).flatMap((k) => Array<string>(5 - WEAPONS[k].rarity).fill(k));
    const k = pick(pool); if (WEAPONS[k].slot === "primary" && k !== "smg") big++;
    guns.push(k);
  }
  guns.sort((a, b) => WEAPONS[a].rarity - WEAPONS[b].rarity);
  spread(guns.length).forEach((q, i) => out.push([guns[i], q.at]));

  const ammo = ["pistol", ...guns].flatMap((k) => [WEAPONS[k].ammo, WEAPONS[k].ammo]);
  ammo.push(pick(AMMO_KINDS));
  const vests = Array.from({ length: Math.ceil(humans / 2) }, () => pick(["vest1", "vest1", "vest1", "vest2", "vest2", "vest3"])).sort((a, b) => fresh(a) - fresh(b));
  const things = [...ammo.map((a) => `ammo:${a}`), ...Array<string>(1 + humans).fill("bandage"), ...Array<string>(Math.ceil(humans / 3)).fill("medkit"), ...Array.from({ length: 1 + humans }, () => pick(Object.keys(GEAR))), ...Array.from({ length: 2 + humans }, () => `part:${pick(Object.keys(PARTS))}`)];
  spread(vests.length).forEach((q, i) => out.push([vests[i], q.at]));
  // Mixed up, so no kind always ends up furthest out
  for (let i = things.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [things[i], things[j]] = [things[j], things[i]]; }
  spread(things.length).forEach((q, i) => out.push([things[i], q.at]));

  const valuables = Array.from({ length: 9 + humans * 2 }, () => pick(FLOOR_LOOT)).map((k) => ({ k, rank: VALUABLES[k].value * (0.7 + rnd() * 0.6) })).sort((a, b) => a.rank - b.rank);
  spread(valuables.length).forEach((q, i) => out.push([valuables[i].k, q.at]));
  return out;
}
