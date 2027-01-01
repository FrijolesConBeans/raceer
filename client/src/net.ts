// The link between this browser and a round: either a room on the server, or a round run right here when playing alone.
import { Client, type Room } from "@colyseus/sdk";
import { moveEnv, Game } from "../../shared/match.ts";
import { Match, type GameEvent, type Player } from "../../shared/state.ts";
import { copyBody, step, type Body, type Input } from "../../shared/sim.ts";
import { NET, TICK } from "../../shared/tuning.ts";

/** The game server. A page served by it talks back to the address it came from, so a network only has to allow that one name. Copies hosted elsewhere use the first of these. */
const HOMES = ["below.stavotests.com", "below-i0n4.onrender.com"];
const here = location.host, own = HOMES.includes(here) || /^(localhost|127\.|192\.168\.|10\.)/.test(here);
const url = import.meta.env.VITE_SERVER || (import.meta.env.DEV ? `ws://${location.hostname}:${NET.port}` : own ? `${location.protocol === "https:" ? "wss" : "ws"}://${here}` : `wss://${HOMES[0]}`);

export type Snap = { t: number; tick: number; x: number; y: number; z: number; yaw: number; pitch: number };
export type Other = { p: Player; snaps: Snap[] };
export type Hooks = {
  moved: (dx: number, dy: number, dz: number) => void; // how far the server's answer shifted us, so the camera can ease over it
  event: (e: GameEvent) => void;
  closed: () => void;
  admin: (a: { open: boolean; said: string }) => void; // the admin panel, for the one who opened it
};

export type Ask = "go" | "ready" | "bot" | "solve" | "act" | "map" | "level" | "kit" | "bots" | "look" | "mode" | "bring" | "giant" | "admin" | "boss";
export abstract class Session {
  others = new Map<string, Other>();
  /** Hunted's pawns, eased the same way as people. */
  pawns = new Map<string, Snap[]>();
  offline = false;
  pings: number[] = [];
  code = "";
  abstract readonly state: Match;
  abstract readonly id: string;
  constructor(public body: Body, protected hooks: Hooks) {}
  get me() { return this.state.players?.get(this.id) ?? null; }
  /** Can this player walk right now? */
  get active() { const p = this.me; return !!p && p.status === "up" && this.state.phase !== "results"; }
  abstract send(i: Input): void;
  abstract ask(what: Ask, value: unknown): void;
  abstract leave(): void;

  protected watch() {
    const t = performance.now(), tick = this.state.tick, seen = new Set<string>();
    this.state.players.forEach((p, id) => {
      if (id === this.id) return;
      seen.add(id);
      let o = this.others.get(id); if (!o || o.p !== p) this.others.set(id, (o = { p, snaps: [] }));
      const last = o.snaps.at(-1); if (last && Math.hypot(p.x - last.x, p.z - last.z) > 4) o.snaps.length = 0; // moved to a new start
      o.snaps.push({ t, tick, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });
      if (o.snaps.length > 12) o.snaps.shift();
    });
    for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
    this.state.pawns.forEach((p, id) => { let s = this.pawns.get(id); if (!s) this.pawns.set(id, (s = [])); s.push({ t, tick, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0 }); if (s.length > 12) s.shift(); });
    for (const id of this.pawns.keys()) if (!this.state.pawns.has(id)) this.pawns.delete(id);
  }
}

/** A room on the server. */
export class Net extends Session {
  private unsent: Input[] = [];
  private pending: Input[] = [];
  private sentAt = new Map<number, number>();

  private constructor(private room: Room<any, Match>, body: Body, hooks: Hooks) {
    super(body, hooks); this.code = room.roomId;
    room.onStateChange((s) => this.read(s));
    room.onMessage("e", (e: GameEvent) => hooks.event(e));
    room.onMessage("admin", (a: { open: boolean; said: string }) => hooks.admin(a));
    room.onDrop(() => { this.offline = true; });
    room.onReconnect(() => { this.offline = false; });
    room.onLeave(hooks.closed);
  }
  static async open(code: string | null, body: Body, hooks: Hooks) {
    const c = new Client(url);
    return new Net(code ? await c.joinById<Match>(code, {}, Match) : await c.create<Match>("below", {}, Match), body, hooks);
  }
  get state() { return this.room.state; }
  get id() { return this.room.sessionId; }
  leave() { this.room.leave().catch(() => {}); }
  ask(what: string, value: unknown) { this.room.send(what, value); }

  send(i: Input) {
    if (this.offline) return;
    if (this.active) step(this.body, i, moveEnv(this.state, this.me!, i));
    this.pending.push(i); this.unsent.push(i);
    if (this.pending.length > 240) this.pending.shift();
    if (this.unsent.length >= 2) { this.room.send("i", this.unsent); this.unsent = []; this.sentAt.set(i.seq, performance.now()); }
  }

  private read(state: Match) {
    this.watch();
    const p = state.players.get(this.id); if (!p) return;
    const now = performance.now();
    for (const [seq, at] of this.sentAt) if (seq <= p.seq) { this.pings.push(now - at); if (this.pings.length > 200) this.pings.shift(); this.sentAt.delete(seq); }
    // Start from what the server says, then replay the inputs it hasn't used yet
    const { x, y, z, yaw, pitch } = this.body;
    copyBody(this.body, p as unknown as Body);
    this.pending = this.pending.filter((i) => i.seq > p.seq);
    if (this.active) for (const i of this.pending) step(this.body, i, moveEnv(state, p, i));
    if (!this.pending.length) { this.body.yaw = yaw; this.body.pitch = pitch; }
    this.hooks.moved(x - this.body.x, y - this.body.y, z - this.body.z);
  }
}

/** Alone against the computer. The same rules as the server, run in this browser. */
export class Practice extends Session {
  readonly id = "me";
  private game: Game; private n = 0; private boss = false;
  private hunting: boolean;
  constructor(map: string, level: string, body: Body, hooks: Hooks, bots = 0, hunting = false, kit = "", mode = "heist", private bring = () => "", giant = false) {
    super(body, hooks); this.hunting = hunting && bots > 0;
    this.game = new Game((e) => hooks.event(e)); this.game.setLevel(level); this.game.setMode(mode); this.game.setMap(map); this.game.setGiant(giant);
    this.game.join(this.id, "You"); this.game.setBots(bots); this.game.kit(this.id, kit);
  }
  get state() { return this.game.state; }
  leave() {}
  ask(what: string, value: unknown) { const g = this.game; if (what === "solve") g.solve(this.id, value); else if (what === "ready") g.ready(this.id, value === true); else if (what === "act") g.act(this.id, value); else if (what === "map") g.setMap(String(value));
    else if (what === "boss") { if (this.boss) this.hooks.admin({ open: true, said: g.admin.act(this.id, value) }); }
    else if (what === "admin") void fetch("/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: value }) }).then((r) => r.json()).then(({ said }) => { this.boss = said === "ok"; this.hooks.admin({ open: this.boss, said }); }, () => this.hooks.admin({ open: false, said: "Couldn't reach the server" })); }
  send(i: Input) {
    const { x, y, z } = this.body, was = this.state.phase;
    this.game.input(this.id, [i]); this.game.tick();
    if (this.state.phase === "lobby") { this.game.setBot(!this.hunting, this.hunting); this.game.bring(this.id, this.bring()); this.game.start(); } // alone there is nobody to wait for
    copyBody(this.body, this.me as unknown as Body);
    if (was !== this.state.phase || Math.hypot(x - this.body.x, z - this.body.z) > 2) this.hooks.moved(x - this.body.x, y - this.body.y, z - this.body.z);
    if (++this.n % Math.round((NET.patchMs / 1000) * TICK) === 0) this.watch();
  }
}

/** Where another player was a moment ago, which hides the gaps between updates. */
export function where(o: { snaps: Snap[] }, now: number): Snap {
  const t = now - NET.patchMs * 2.2, s = o.snaps;
  for (let i = s.length - 1; i > 0; i--) {
    const a = s[i - 1], b = s[i];
    if (a.t > t) continue;
    const k = Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)), mix = (p: number, q: number) => p + (q - p) * k;
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { t, tick: mix(a.tick, b.tick), x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: a.yaw + turn * k, pitch: mix(a.pitch, b.pitch) };
  }
  return s[0];
}
