import { Room, type Client } from "colyseus";
import { Game } from "../shared/match.ts";
import type { Match } from "../shared/state.ts";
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
const cleanName = (n: unknown) => String(n ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 16);

/** A private room. All rules live in shared/match.ts; this only connects people to them. */
export class BelowRoom extends Room<{ state: Match }> {
  maxClients = NET.maxPlayers;
  patchRate = NET.patchMs;
  private game = new Game((ev) => {
    // What the echo shows is for the monster's eyes only
    if (ev.e === "echo") this.clients.getById(ev.id)?.send("e", ev, { afterNextPatch: true });
    else this.broadcast("e", ev, { afterNextPatch: true });
  });
  state = this.game.state;
  private carry = 0;

  async onCreate() {
    this.roomId = newCode();
    taken.add(this.roomId);
    await this.setPrivate(true);
    this.onMessage("i", (c: Client, list: unknown) => this.game.input(c.sessionId, list));
    const host = (c: Client) => c.sessionId === this.state.host;
    this.onMessage("go", (c: Client) => this.game.go(c.sessionId));
    this.onMessage("bot", (c: Client, yes: unknown) => { if (host(c)) this.game.setBot(yes === true); });
    this.onMessage("map", (c: Client, id: unknown) => { if (host(c)) this.game.setMap(String(id)); });
    this.onMessage("level", (c: Client, l: unknown) => { if (host(c)) this.game.setLevel(String(l)); });
    this.onMessage("kit", (c: Client, kit: unknown) => this.game.kit(c.sessionId, kit));
    this.onMessage("act", (c: Client, msg: unknown) => this.game.act(c.sessionId, msg));
    this.onMessage("solve", (c: Client, turns: unknown) => this.game.solve(c.sessionId, turns));
    this.setSimulationInterval((ms) => {
      this.carry = Math.min(this.carry + ms, 250);
      while (this.carry >= 1000 / TICK) { this.carry -= 1000 / TICK; this.game.tick(); }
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
  onLeave(client: Client) { this.game.leave(client.sessionId); }
  onDispose() { taken.delete(this.roomId); }
}
