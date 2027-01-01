// What every room's lamps are doing right now, worked out from the round itself, so someone who reconnects or arrives late sees
// the same as everyone else. Nothing here changes the round: it only paints it.
import { TICK } from "../../shared/tuning.ts";
import { circuits, REST } from "../../shared/lightmap.ts";
import type { Match } from "../../shared/state.ts";
import type { World } from "../../shared/world.ts";

type Colour = [number, number, number];
/** The three to turn when it is too dark or too bright. beam: the flashlight. emergency: the red lamps of the escape. lamps: every ordinary lamp in a round. */
export const GLOOM = { lamps: 0.16, beam: 125, emergency: 0.26, trace: 1.75, ward: 0.45 }; // trace: how much of the shapes shows with no light at all. Gus: barely see without a flashlight, but enough to move around. ward: the blue tubes in Zombies, which light the room hard (Gus)
const HALL = ["corridor", "hall", "tunnel", "stairs", "lobby"], WHITE: Colour = [1, 1, 1], OFF: Colour = [0, 0, 0];
const chance = (n: number, k: number) => { const v = Math.sin(n * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); };

export function wiring(w: World) {
  const { rooms, lamps, terminals } = w.def, wire = circuits(w), home = lamps.map((l, i) => (wire[i] < rooms.length ? wire[i] : wire[i] === REST ? REST : rooms.indexOf(w.roomAt({ x: l.at[0], y: l.at[1] - 0.6, z: l.at[2] })!)));
  const middle = rooms.map((r) => ({ x: (r.area[0] + r.area[1]) / 2, y: r.y, z: (r.area[2] + r.area[3]) / 2 })), now = new Float32Array(256 * 3).fill(1), goal = new Float32Array(256 * 3).fill(1), since = new Map<number, number>();
  const spots = terminals.map((t) => ({ x: t.at[0] + Math.sin(t.yaw) * 0.6, y: t.at[1] - 1.45, z: t.at[2] + Math.cos(t.yaw) * 0.6 })), gateRoom = (area: readonly number[]) => rooms.flatMap((r, i) => (r.area[0] >= area[0] - 0.1 && r.area[1] <= area[1] + 0.1 && r.area[2] >= area[2] - 0.1 && r.area[3] <= area[3] + 0.1 && (r.kind === "exit" || r.kind === "vault") ? [i] : []));
  const exits = w.def.exitAreas.map(gateRoom), vault = gateRoom(w.def.vaultArea), site = new Map<string, number[]>(), start = w.def.spawns[0];
  /** The rooms a breaker feeds: its own, the computer's, and the ones close to either. Never where people start, and never stairs. */
  const fed = (a: number, b: number) => { const k = `${a}|${b}`; let l = site.get(k); if (!l) { l = rooms.flatMap((r, i) => { const near = (s: number) => { const q = spots[s], dx = Math.max(r.area[0] - q.x, 0, q.x - r.area[1]), dz = Math.max(r.area[2] - q.z, 0, q.z - r.area[3]); return Math.abs(r.y - q.y) < 2 && Math.hypot(dx, dz) < 5; }; return r.kind !== "stairs" && r.kind !== "exit" && (near(a) || near(b)) && !(start[0] > r.area[0] && start[0] < r.area[1] && start[2] > r.area[2] && start[2] < r.area[3] && Math.abs(start[1] - r.y) < 1) ? [i] : []; }); site.set(k, l); } return l; };
  let first = true, was = "";
  return {
    /** Colour and strength of each circuit, three numbers each. */
    now, wire,
    /** What lamp n gives at this moment, 0 to about 2. */
    lamp: (n: number) => (wire[n] === REST ? 1 : (now[wire[n] * 3] + now[wire[n] * 3 + 1] + now[wire[n] * 3 + 2]) / 3),
    /** Lamps burning red for the escape, for the turning beacon. */
    red: (n: number) => home[n] < rooms.length && goal[home[n] * 3] > 0.3 && goal[home[n] * 3 + 1] < 0.3 * goal[home[n] * 3],
    update(m: Match | null, dt: number, t: number, calm: boolean) {
      const set = (i: number, c: Colour, k = 1) => { goal[i * 3] = c[0] * k; goal[i * 3 + 1] = c[1] * k; goal[i * 3 + 2] = c[2] * k; }, on = m && m.phase !== "lobby" ? m : null, key = on ? `${on.phase}${on.mode}${w.def.id}` : "", jump = first || key !== was; first = false; was = key; if (jump) since.clear();
      for (let i = 0; i < rooms.length; i++) set(i, WHITE, w.def.id === "lobby" ? 1 : GLOOM.lamps);
      if (on) {
        // No light leaks out of what is still shut: the vault and the ways out only show once their doors move
        const vaultOn = on.vault === "open" ? 1 : on.vault === "closing" ? 0.25 + 0.75 * Math.min(1, on.vaultLeft / 10) : 0; for (const i of vault) set(i, [1.5, 1.05, 0.6], vaultOn);
        exits.forEach((l, n) => { for (const i of l) set(i, WHITE, on.exits === "open" ? 0.9 : on.lift === "here" && n === on.exit ? 1.5 : 0); });
        if (on.mode === "zombies") rooms.forEach((r, i) => { // dim until someone turns the power on; what is behind the boards stays black
          const one = on.stage === "fight" && on.round % 4 === 0 && on.round % 5 !== 0; if (r.kind === "den") set(i, OFF); else if (one) set(i, [1.5, 0.3, 0.18], GLOOM.ward * (on.power ? 1.2 : 0.8)); else set(i, [0.6, 0.88, 1.36], GLOOM.ward * (r.area[1] - r.area[0] > 5 && r.area[3] - r.area[2] > 5 ? 1.7 : 1) * (on.power ? 1.4 : chance(i, 5) < 0.3 && r.kind !== "reception" ? 0.5 : 1)); // a big room has fewer tubes for its size than a hall
        });
        // 1v1: everything fails for a few seconds now and then, the same for both, and it goes red while something is loose
        if (on.mode === "duel") { const cut = (on.tick / TICK) % 47 > 42; rooms.forEach((_, i) => set(i, on.stage === "hunt" ? [1.5, 0.3, 0.18] : WHITE, cut ? 0.03 : GLOOM.lamps * 2)); }
        if (on.mode === "hunted" && on.terminals.length === 8) {
          const late = on.stage === "escape", done = on.done;
          // Lights fail one bank of halls at a time as the bunker gives out, and the way back is on batteries before the last one
          if (!late) rooms.forEach((r, i) => { if (!HALL.includes(r.kind) || r.kind === "stairs") return; if (done >= 3) set(i, [1, 0.3, 0.16], GLOOM.emergency); else if (done >= 1 && chance(i, 1) < 0.35) set(i, OFF); });
          for (let s = 0; s < 4; s++) {
            const a = on.terminals[s * 2], l = fed(a.spot, on.terminals[s * 2 + 1].spot); if (a.state !== "done") { since.delete(s); if (!late) for (const i of l) set(i, OFF); continue; }
            if (!since.has(s)) since.set(s, jump ? t - 99 : t); const age = t - since.get(s)!; if (late || (done >= 3 && s < 3)) continue;
            // One catches at once, others hesitate, each with one soft dip
            for (const i of l) { const wait = i === l[0] ? 0.05 : 0.25 + chance(i, 2) * 1.7, on_ = age - wait; set(i, WHITE, on_ < 0 ? 0 : !calm && on_ > 0.12 && on_ < 0.34 ? GLOOM.lamps * 0.25 : GLOOM.lamps * 1.8); } // power back is worth something
          }
          if (on.stage === "quiet") for (let i = 0; i < rooms.length; i++) set(i, OFF);
          if (late) rooms.forEach((r, i) => { if (r.kind === "exit") return; const hall = HALL.includes(r.kind), breathe = calm ? 1 : 0.8 + 0.2 * Math.sin(t * 1.7 + i); if (hall ? chance(i, 3) < 0.72 : chance(i, 3) < 0.3) set(i, [1.15, 0.13, 0.07], GLOOM.emergency * breathe); else set(i, OFF); });
        }
      }
      const k = jump ? 1 : Math.min(1, dt * 14), all = [0, 0, 0]; for (let i = 0; i < rooms.length * 3; i++) { now[i] += (goal[i] - now[i]) * k; all[i % 3] += now[i] / rooms.length; } for (let c = 0; c < 3; c++) now[REST * 3 + c] = all[c]; // light nobody owns goes with the building as a whole
      // A tired tube follows its room, and now and then dips a few times
      for (let n = 0, o = 0; n < wire.length; n++) if (wire[n] >= rooms.length && wire[n] !== REST) { const s = t + o++ * 7.7, dip = !calm && Math.sin(s * 1.3) + Math.sin(s * 0.47 + 2) > 0.75 ? 1 - 0.8 * Math.max(0, Math.sin(s * 23) * Math.sin(s * 13.3 + 1)) : 1; for (let c = 0; c < 3; c++) now[wire[n] * 3 + c] = (home[n] < rooms.length && home[n] >= 0 ? now[home[n] * 3 + c] : 1) * dip; }
    },
    middle,
  };
}
export type Wiring = ReturnType<typeof wiring>;
