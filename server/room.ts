import { Room, type Client } from "colyseus";
import { spawns } from "../shared/map.ts";
import { cleanInput, newBody, step, type Input } from "../shared/sim.ts";
import { Match, Player } from "../shared/state.ts";
import { NET, TICK } from "../shared/tuning.ts";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const taken = new Set<string>();
const newCode = () => {
  for (;;) {
    let c = "";
    for (let i = 0; i < NET.codeLength; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    if (!taken.has(c)) return c;
  }
};

type Seat = { queue: Input[]; budget: number; last: number; spawn: number };

export class BelowRoom extends Room<{ state: Match }> {
  maxClients = NET.maxPlayers;
  patchRate = NET.patchMs;
  state = new Match();
  private seats = new Map<string, Seat>();
  private carry = 0;

  async onCreate() {
    this.roomId = newCode();
    taken.add(this.roomId);
    await this.setPrivate(true);

    this.onMessage("i", (client: Client, list: unknown) => {
      const seat = this.seats.get(client.sessionId);
      if (!seat || !Array.isArray(list)) return;
      for (const raw of list.slice(0, TICK)) {
        const i = cleanInput(raw);
        if (!i || i.seq <= seat.last || i.seq > 0xffffffff) continue;
        seat.last = i.seq;
        seat.queue.push(i);
      }
      if (seat.queue.length > TICK) seat.queue.splice(0, seat.queue.length - TICK);
    });

    this.setSimulationInterval((ms) => {
      this.carry = Math.min(this.carry + ms, 250);
      while (this.carry >= 1000 / TICK) { this.carry -= 1000 / TICK; this.tick(); }
    }, 1000 / TICK);
  }

  /** One tick of real time buys each player one tick of movement, so sending inputs faster gains nothing. */
  private tick() {
    for (const [id, seat] of this.seats) {
      const p = this.state.players.get(id);
      if (!p) continue;
      seat.budget = Math.min(NET.catchUpTicks, seat.budget + 1);
      while (seat.budget >= 1 && seat.queue.length) {
        const i = seat.queue.shift()!;
        seat.budget--;
        step(p, i);
        p.seq = i.seq;
      }
    }
  }

  onJoin(client: Client, options?: { name?: unknown }) {
    const used = new Set([...this.seats.values()].map((s) => s.spawn));
    const spawn = spawns.findIndex((_, i) => !used.has(i));
    const p = new Player();
    Object.assign(p, newBody(spawns[spawn]), { seq: 0, connected: true });
    p.name = String(options?.name ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 16) || `Player ${spawn + 1}`;
    this.state.players.set(client.sessionId, p);
    this.seats.set(client.sessionId, { queue: [], budget: 0, last: 0, spawn });
    console.log(`${this.roomId}: ${this.seats.size} in room`);
  }

  onDrop(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    this.allowReconnection(client, NET.reconnectSeconds);
  }

  onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = true;
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.seats.delete(client.sessionId);
  }

  onDispose() { taken.delete(this.roomId); }
}
