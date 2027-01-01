import { Room, type Client } from "colyseus";
import { Game } from "../shared/match.ts";
import { tryCode } from "./code.ts";
import type { Match } from "../shared/state.ts";
import { NET, TICK } from "../shared/tuning.ts";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
/** Codes of the rooms open right now. */
export const taken = new Set<string>();
const newCode = () => {
  for (;;) {
    let c = "";
    for (let i = 0; i < NET.codeLength; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    if (!taken.has(c)) return c;
  }
};
const cleanName = (n: unknown) => String(n ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 16);

/** A private room. All rules live in shared/match.ts; this only connects people to them. */
export class BelowRoom extends Room<{ state: Match }> {
  maxClients = NET.maxPlayers;
  patchRate = NET.patchMs;
  private game = new Game((ev) => {
    // What the echo shows is for the monster's eyes only
    if (ev.e === "say") { for (const c of this.clients) if (!this.state.players.get(c.sessionId)?.monster) c.send("e", ev, { afterNextPatch: true }); }
    else if (ev.e === "echo" || ev.e === "ping" || ev.e === "order" || ev.e === "spook") this.clients.getById(ev.id)?.send("e", ev, { afterNextPatch: true });
    else this.broadcast("e", ev, { afterNextPatch: true });
  });
  state = this.game.state;
  private admins = new Set<string>(); private carry = 0; private load = { ticks: 0, ms: 0, worst: 0, lost: 0 };

  async onCreate() {
    this.roomId = newCode();
    taken.add(this.roomId);
    await this.setPrivate(true);
    this.onMessage("i", (c: Client, list: unknown) => this.game.input(c.sessionId, list));
    const host = (c: Client) => c.sessionId === this.state.host;
    this.onMessage("go", (c: Client) => this.game.go(c.sessionId));
    this.onMessage("bot", (c: Client, who: unknown) => { if (host(c)) this.game.setBot(who === "computer", who === "host"); });
    this.onMessage("bots", (c: Client, n: unknown) => { if (host(c)) this.game.setBots(n); });
    this.onMessage("map", (c: Client, id: unknown) => { if (host(c)) this.game.setMap(String(id)); });
    this.onMessage("level", (c: Client, l: unknown) => { if (host(c)) this.game.setLevel(String(l)); });
    this.onMessage("giant", (c: Client, on: unknown) => { if (host(c)) this.game.setGiant(on); });
    this.onMessage("mode", (c: Client, mode: unknown) => { if (host(c)) this.game.setMode(String(mode)); });
    this.onMessage("bring", (c: Client, gun: unknown) => this.game.bring(c.sessionId, gun));
    this.onMessage("kit", (c: Client, kit: unknown) => this.game.kit(c.sessionId, kit));
    this.onMessage("look", (c: Client, look: unknown) => this.game.dress(c.sessionId, look));
    this.onMessage("act", (c: Client, msg: unknown) => this.game.act(c.sessionId, msg));
    this.onMessage("solve", (c: Client, turns: unknown) => this.game.solve(c.sessionId, turns));
    // The admin panel: the code opens it for this person in this room, and only they hear back
    this.onMessage("admin", (c: Client, code: unknown) => { const how = tryCode(code); if (how === "ok") this.admins.add(c.sessionId); c.send("admin", { open: how === "ok", said: how }); });
    this.onMessage("boss", (c: Client, msg: unknown) => { if (this.admins.has(c.sessionId)) c.send("admin", { open: true, said: this.game.admin.act(c.sessionId, msg) }); });
    this.setSimulationInterval((ms) => {
      this.load.lost += Math.max(0, this.carry + ms - 250); this.carry = Math.min(this.carry + ms, 250);
      while (this.carry >= 1000 / TICK) { this.carry -= 1000 / TICK; const t = performance.now(); this.game.tick(); const took = performance.now() - t, l = this.load; l.ticks++; l.ms += took; l.worst = Math.max(l.worst, took); }
      if (this.load.ticks >= 40 * TICK) { const l = this.load; if (this.state.phase === "play") console.log(`${this.roomId}: load with ${this.state.bots} bots, tick ${(l.ms / l.ticks).toFixed(2)} ms, slowest ${l.worst.toFixed(0)} ms, fell ${Math.round(l.lost)} ms behind in 40 s`); this.load = { ticks: 0, ms: 0, worst: 0, lost: 0 }; }
    }, 1000 / TICK);
  }

  onJoin(client: Client, options?: { name?: unknown }) {
    this.game.join(client.sessionId, cleanName(options?.name));
    console.log(`${this.roomId}: ${this.clients.length} in room`);
  }
  onDrop(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    this.game.pickHost();
    this.allowReconnection(client, NET.reconnectSeconds);
  }
  onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = true;
  }
  onLeave(client: Client) { this.admins.delete(client.sessionId); this.game.leave(client.sessionId); }
  onDispose() { taken.delete(this.roomId); }
}
