import { Client, type Room } from "@colyseus/sdk";
import { Match } from "../../shared/state.ts";
import { copyBody, step, type Body, type Input } from "../../shared/sim.ts";
import { NET } from "../../shared/tuning.ts";

const url = import.meta.env.VITE_SERVER || `${location.protocol === "https:" ? "wss" : "ws"}://${import.meta.env.DEV ? `${location.hostname}:${NET.port}` : location.host}`;

export type Snap = { t: number; x: number; y: number; z: number; yaw: number; pitch: number };
export type Other = { name: string; snaps: Snap[]; crouch: boolean; sprint: boolean; light: boolean; connected: boolean };

export class Net {
  others = new Map<string, Other>();
  seq = 0;
  offline = false;
  pings: number[] = []; // ms from sending an input to the server using it
  private sentAt = new Map<number, number>();
  private unsent: Input[] = [];
  private pending: Input[] = [];

  /** `moved` is told how far the server's answer shifted us, so the camera can ease over it. */
  private constructor(private room: Room<any, Match>, private body: Body, private moved: (dx: number, dy: number, dz: number) => void, closed: () => void) {
    room.onStateChange((s) => this.read(s));
    room.onDrop(() => { this.offline = true; });
    room.onReconnect(() => { this.offline = false; });
    room.onLeave(closed);
  }

  static async open(code: string | null, body: Body, moved: (dx: number, dy: number, dz: number) => void, closed: () => void) {
    const c = new Client(url);
    const room = code ? await c.joinById<Match>(code, {}, Match) : await c.create<Match>("below", {}, Match);
    return new Net(room, body, moved, closed);
  }

  get code() { return this.room.roomId; }
  get count() { return this.others.size + 1; }
  leave() { this.room.leave().catch(() => {}); }

  send(i: Input) {
    if (this.offline) return;
    this.pending.push(i); this.unsent.push(i);
    if (this.pending.length > 240) this.pending.shift();
    if (this.unsent.length >= 2) { this.room.send("i", this.unsent); this.unsent = []; this.sentAt.set(i.seq, performance.now()); }
  }

  private read(state: Match) {
    const t = performance.now(), seen = new Set<string>();
    state.players.forEach((p, id) => {
      seen.add(id);
      if (id === this.room.sessionId) {
        // Start from what the server says, then replay the inputs it hasn't used yet
        for (const [seq, at] of this.sentAt) if (seq <= p.seq) { this.pings.push(t - at); if (this.pings.length > 200) this.pings.shift(); this.sentAt.delete(seq); }
        const { x, y, z } = this.body, { yaw, pitch } = this.body;
        copyBody(this.body, p as unknown as Body);
        this.pending = this.pending.filter((i) => i.seq > p.seq);
        for (const i of this.pending) step(this.body, i);
        if (!this.pending.length) { this.body.yaw = yaw; this.body.pitch = pitch; }
        this.moved(x - this.body.x, y - this.body.y, z - this.body.z);
        return;
      }
      let o = this.others.get(id);
      if (!o) this.others.set(id, (o = { name: p.name, snaps: [], crouch: false, sprint: false, light: true, connected: true }));
      o.crouch = p.crouch; o.sprint = p.sprint; o.light = p.light; o.connected = p.connected;
      o.snaps.push({ t, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });
      if (o.snaps.length > 12) o.snaps.shift();
    });
    for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
  }
}

/** Where another player was a moment ago, which hides the gaps between server updates. */
export function where(o: Other, now: number): Snap {
  const t = now - NET.patchMs * 2.2, s = o.snaps;
  for (let i = s.length - 1; i > 0; i--) {
    const a = s[i - 1], b = s[i];
    if (a.t > t) continue;
    const k = Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)), mix = (p: number, q: number) => p + (q - p) * k;
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { t, x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: a.yaw + turn * k, pitch: mix(a.pitch, b.pitch) };
  }
  return s[0];
}
