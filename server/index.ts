import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { NET } from "../shared/tuning.ts";
import { BelowRoom } from "./room.ts";

export async function start(port: number) {
  const server = new Server({ transport: new WebSocketTransport(), greet: false } as any);
  server.define("below", BelowRoom);
  await server.listen(port);
  return server;
}

if (process.argv[1]?.endsWith("server/index.ts")) {
  const port = Number(process.env.PORT) || NET.port;
  await start(port);
  console.log(`BELOW server on port ${port}`);
}
