// Where things lie at the start of a round. What is behind a door follows its card colour; the rest is spread by walking
// distance, so far districts are worth the trip.
import { fresh } from "./bag.ts";
import { AMMO_KINDS, CARDS, GEAR, PARTS, WEAPONS } from "./items.ts";
import { inside, type Clearance, type Room, type Spot } from "./maps/types.ts";
import { FLOOR_LOOT, ROUND, VALUABLES } from "./tuning.ts";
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

const PASSAGE = ["corridor", "hall", "tunnel", "stairs", "crawl", "shaft"];
/** Where two colours guard one room, the rarer card wins. */
const RANK = Object.keys(CARDS) as Clearance[];
const RARE = ["ring", "bar", "papers", "artifact"];

/** Which rooms each colour guards: of the two sides of a locked door, the one you can't simply walk into. */
function guarded(w: World, none: (s: Spot) => number, all: (s: Spot) => number) {
  const out = new Map<Room, Clearance>(), middle = (r: Room): Spot => [(r.area[0] + r.area[1]) / 2, r.y, (r.area[2] + r.area[3]) / 2];
  for (const { at: [x, y, z], along, lock } of w.def.doors) {
    if (!lock) continue;
    let sides = [-0.7, 0.7].flatMap((o) => w.roomAt({ x: x + (along === "z" ? o : 0), y: y + 0.5, z: z + (along === "x" ? o : 0) }) ?? []);
    const shut = sides.filter((r) => none(middle(r)) === Infinity);
    if (shut.length) sides = shut;
    const rooms = sides.filter((r) => !PASSAGE.includes(r.kind)), far = (rooms.length ? rooms : sides).sort((a, b) => all(middle(b)) - all(middle(a)));
    // Two ordinary rooms and both open to all: nothing says which one the door is for
    if (!far.length || (!shut.length && rooms.length !== 1)) continue;
    const had = out.get(far[0]);
    if (!had || RANK.indexOf(lock as Clearance) > RANK.indexOf(had as Clearance)) out.set(far[0], lock as Clearance);
  }
  return out;
}

type Place = { at: Spot; worth: number; locked: boolean; colour?: Clearance };
export function lootRound(w: World, rnd: () => number, humans: number): [string, Spot][] {
  const { def } = w, out: [string, Spot][] = [], pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const colours = [...new Set(def.doors.flatMap((d) => d.lock ?? []))];
  const none = walking(w, new Set()), all = walking(w, new Set(colours)), [sx, , sz] = def.spawns[0];
  const rooms = guarded(w, none, all);
  // Rooms further in have no locked door of their own: the card they need is the one without which you can't get there
  const without = colours.map((c) => [c, walking(w, new Set(colours.filter((x) => x !== c)))] as const).sort((a, b) => RANK.indexOf(a[0] as Clearance) - RANK.indexOf(b[0] as Clearance));
  const places: Place[] = def.loot.map((at) => {
    const d = all(at), locked = d < Infinity && none(at) === Infinity;
    let colour: Clearance | undefined;
    for (const [room, c] of rooms) if (inside(room.area, { x: at[0], z: at[2] }) && at[1] > room.y - 1 && at[1] < room.y + room.h) colour = c;
    if (!colour && locked) for (const [c, walk] of without) if (walk(at) === Infinity) colour = c as Clearance; // the rarest one needed
    return { at, locked, colour, worth: (d < Infinity ? d : Math.hypot(at[0] - sx, at[2] - sz)) + (locked ? LOCKED_BONUS : 0) };
  });
  let free = [...places];
  const room = ({ at: [x, y, z] }: Place) => w.roomAt({ x, y: y + 0.3, z }), used = new Set<Room | null>(); // rooms with something in already
  const claim = (q: Place) => { free.splice(free.indexOf(q), 1); used.add(room(q)); return q; };
  /** n places spread from the nearest to the furthest, in that order. A small map runs out and doubles up. */
  const spread = (n: number) => {
    const open = places.filter((q) => !q.colour); // doubling up never crowds what is behind a door
    while (free.length < n) free = [...free, ...(open.length ? open : places)];
    const sorted = [...free].sort((a, b) => a.worth - b.worth);
    return Array.from({ length: n }, (_, i) => {
      // One step of the way out each, an empty room if that step has one
      const step = sorted.slice(Math.floor((i / n) * sorted.length), Math.max(Math.floor((i / n) * sorted.length) + 1, Math.floor(((i + 1) / n) * sorted.length)));
      const empty = step.filter((q) => !used.has(room(q)));
      return claim(pick(empty.length ? empty : step));
    });
  };

  // Cards first. Each goes somewhere the cards before it can already open, so none is ever stuck behind itself
  const open = new Set<string>();
  for (const colour of RANK) { // all five, every round (Gus). Lowest first, so a high one lies deeper in
    const can = walking(w, open), ok = free.filter((q) => can(q.at) < Infinity).sort((a, b) => a.worth - b.worth);
    const q = claim(pick(ok.length > 3 ? ok.slice(ok.length >> 1) : ok));
    out.push([`card:${colour}`, q.at]); for (const c of RANK) { open.add(c); if (c === colour) break; } // it opens the ones below it too
  }

  // Gus: simple guns lie around the building, up to four pistols, three SMGs and one rifle. One pistol is always close to the start
  const near = free.filter((q) => !q.locked && !q.colour && Math.hypot(q.at[0] - sx, q.at[2] - sz) < 16);
  out.push(["pistol", claim(near.length ? pick(near) : free[0]).at]);
  const upTo = (low: number, high: number) => (humans >= 4 ? high : low + Math.floor(rnd() * (high - low + 1)));
  const loose = [...Array<string>(upTo(1, 3)).fill("pistol"), ...Array<string>(upTo(1, 3)).fill("").map(() => pick(["smg", "compact"])), ...Array<string>(upTo(0, 1)).fill("rifle")]; // cheap to dear, so the rifle is a long way off. Small guns of either kind count as SMGs
  // The strong ones stay in the armory
  const guns: string[] = [], most = 1 + Math.ceil(humans / 2), strong = Object.keys(WEAPONS).filter((k) => k !== "pistol" && WEAPONS[k].ammo !== "smg"); let big = 0;
  while (guns.length < humans + 2) { const k = pick(strong.filter((x) => big < most || WEAPONS[x].slot === "secondary").flatMap((x) => Array<string>(5 - WEAPONS[x].rarity).fill(x))); if (WEAPONS[k].slot === "primary") big++; guns.push(k); }
  const mix = <T>(list: T[]) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const some = <T>(n: number, from: () => T) => Array.from({ length: n }, from);
  const fits = [...new Set(["pistol", ...loose, ...guns])].map((k) => WEAPONS[k].ammo);
  const ammo = Array.from({ length: 20 + humans * 2 }, (_, i) => fits[i % fits.length]); // every gun gets its boxes, turn about
  ammo.push(pick(AMMO_KINDS));
  const vests = some(1 + Math.ceil(humans / 2), () => pick(["vest1", "vest1", "vest1", "vest2", "vest2", "vest3"])).sort((a, b) => fresh(b) - fresh(a));
  const parts = some(4 + humans, () => `part:${pick(Object.keys(PARTS))}`), tools = some(5 + humans, () => pick(Object.keys(GEAR)));
  const bandages = Array<string>(12 + humans * 2).fill("bandage"), medkits = Array<string>(1 + Math.ceil(humans / 2)).fill("medkit"), rounds = ammo.map((a) => `ammo:${a}`);
  const value = (k: string) => VALUABLES[k].value;
  const valuables = some(33 + humans * 2, () => pick(FLOOR_LOOT)).sort((a, b) => value(a) - value(b));

  // Behind each colour of door, what that colour is for. Whatever finds no room there is spread like before
  const left = [guns, vests, parts, tools, bandages, medkits, rounds, valuables];
  const behind = (colour: Clearance, ...lists: string[][]) => {
    const held = new Map<Room | null, number>();
    for (const q of mix(free.filter((p) => p.colour === colour))) {
      const here = held.get(room(q)) ?? 0; if (here >= 3) continue; // enough in one room, the rest is for the others
      // Turn about, so a small room holds a bit of each
      const list = lists.find((l) => l.length); if (!list) return;
      lists.push(...lists.splice(lists.indexOf(list), 1));
      out.push([list.pop()!, claim(q).at]); held.set(room(q), here + 1);
    }
  };
  guns.sort((a, b) => WEAPONS[a].rarity - WEAPONS[b].rarity); vests.reverse(); // both are taken from the end: best first
  behind("red", guns, vests, parts);
  if (colours.includes("red")) guns.length = 0; // no room left in there: better none than one lying in a hallway
  guns.unshift(...loose);
  // Rounds only for guns that are really there
  const there = [...new Set([...out.map(([k]) => k), ...guns])].filter((k) => WEAPONS[k]).map((k) => WEAPONS[k].ammo as string);
  rounds.forEach((r, i) => { if (i < rounds.length - 1 && !there.includes(r.slice(5))) rounds[i] = `ammo:${pick(there)}`; });
  // Only a few rare finds, all behind black. They take the place of common ones
  const black = free.filter((q) => q.colour === "black").length, rare = some(Math.min(black, 3 + Math.floor(humans / 3)), () => pick(RARE)).sort((a, b) => value(a) - value(b));
  valuables.splice(0, rare.length);
  behind("black", rare);
  behind("blue", medkits, rounds, bandages);
  behind("yellow", tools);
  // Common things only: cheapest first
  valuables.reverse(); behind("green", bandages, valuables, rounds); valuables.reverse();

  // Everything still in hand goes out by distance, the better of each kind further away
  const plain = free.filter((q) => !q.colour); if (plain.length) free = plain;
  const [g, v, p, t, b, m, r, val] = left;
  spread(g.length).forEach((q, i) => out.push([g[i], q.at]));
  spread(v.length).forEach((q, i) => out.push([v[i], q.at]));
  // Mixed up, so no kind always ends up furthest out
  const things = mix([...r, ...b, ...m, ...t, ...p]);
  spread(things.length).forEach((q, i) => out.push([things[i], q.at]));
  const worth = [...val, ...rare].sort((a, b) => value(a) - value(b));
  spread(worth.length).forEach((q, i) => out.push([worth[i], q.at]));
  return out;
}

const fronts = new WeakMap<World, { at: Spot[]; open: number[] }>();
/** at: where you stand to use each computer. open: the ones anybody can walk to without a card. */
export function reachable(w: World) {
  let r = fronts.get(w); if (r) return r;
  const at = w.def.terminals.map((s): Spot => [s.at[0] + Math.sin(s.yaw) * 0.9, s.at[1] - 1.45, s.at[2] + Math.cos(s.yaw) * 0.9]), none = walking(w, new Set());
  // Two of the desks have furniture so close that nobody can walk right up to them
  const standable = (i: number) => { const q = w.nav().p[w.nearest({ x: at[i][0], y: at[i][1], z: at[i][2] })]; return Math.hypot(q.x - at[i][0], q.z - at[i][2]) < 1.9; };
  fronts.set(w, (r = { at, open: at.map((_, i) => i).filter((i) => none(at[i]) < Infinity && standable(i)) })); return r;
}

/** Which computers a round needs: none locked away, none near the start, and spread over the floors and districts. */
export function computers(w: World, rnd: () => number, n: number, roomy?: { area: number; side: number }): number[] {
  const { at, open: all } = reachable(w), open = [...all], [sx, sy, sz] = w.def.spawns[0];
  const away = (i: number) => Math.hypot(at[i][0] - sx, at[i][1] - sy, at[i][2] - sz);
  const room = (i: number) => w.roomAt({ x: at[i][0], y: at[i][1] + 0.5, z: at[i][2] })?.name;
  let free = open.filter((i) => away(i) >= ROUND.firstComputer);
  if (roomy) { const big = free.filter((i) => { const r = w.roomAt({ x: at[i][0], y: at[i][1] + 0.5, z: at[i][2] }), a = r ? r.area[1] - r.area[0] : 0, b = r ? r.area[3] - r.area[2] : 0; return a * b >= roomy.area && Math.min(a, b) >= roomy.side; }); if (big.length >= n) free = big; }
  if (free.length < n) free = open.sort((a, b) => away(b) - away(a)).slice(0, n); // a small map has nowhere far enough
  const chosen: number[] = [], level = (i: number) => Math.round(at[i][1]);
  while (chosen.length < n && free.length) {
    // Furthest from the ones picked so far, a floor not used yet first, two to a room only if there is no other choice
    const score = (i: number) => Math.min(100, ...chosen.map((j) => Math.hypot(at[i][0] - at[j][0], (at[i][1] - at[j][1]) * 6, at[i][2] - at[j][2])))
      + (chosen.some((j) => level(j) === level(i)) ? 0 : 1000) - (chosen.some((j) => room(j) === room(i)) ? 10000 : 0);
    const best = free.map((i) => [score(i), i]).sort((a, b) => b[0] - a[0]).slice(0, chosen.length ? 3 : free.length);
    const [, i] = best[Math.floor(rnd() * best.length)];
    chosen.push(i); free = free.filter((x) => x !== i);
  }
  return chosen;
}
