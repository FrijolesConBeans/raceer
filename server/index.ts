import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { BUILT, world } from "../shared/maps/index.ts";
import { NET } from "../shared/tuning.ts";
import { tryCode } from "./code.ts";
import { BelowRoom, taken } from "./room.ts";
import { loadCheck, selfCheck } from "./selfcheck.ts";

const page = fileURLToPath(new URL("../dist", import.meta.url));

export async function start(port: number) {
  // Everything slow about a map happens before anyone can join
  for (const { id } of BUILT) { const file = fileURLToPath(new URL(`../dist-nav/${id}.json`, import.meta.url)); if (existsSync(file)) world(id).loadNav(JSON.parse(readFileSync(file, "utf8"))); }
  const server = new Server({ transport: new WebSocketTransport(), greet: false, express: (app: express.Express) => {
    app.disable("x-powered-by");
    app.post("/admin", express.json({ limit: "1kb" }), (req, res) => { res.json({ said: tryCode(req.body?.code) }); }); // for playing alone, where there is no room to ask
    app.get("/health", (_req, res) => { res.send("ok"); });
    // The built game page, so one address serves both the page and the matches
    if (existsSync(page)) app.use(express.static(page, { setHeaders: (res, file) => { res.setHeader("Cache-Control", file.includes("/assets/") ? "public, max-age=31536000, immutable" : "no-cache"); } }));
  } } as any);
  server.define("below", BelowRoom);
  await server.listen(port);
  return server;
}

if (process.argv[1]?.endsWith("server/index.ts")) {
  const port = Number(process.env.PORT) || NET.port;
  await start(port);
  console.log(`BELOW server on port ${port}`);
  // On Render, prove the public address works once traffic has moved to this copy
  const url = process.env.RENDER_EXTERNAL_URL;
  if (url) setTimeout(async () => { for (const u of new Set([url, "https://below.stavotests.com"])) { console.log(`checking ${u}`); await selfCheck(u); } if (!taken.size) await loadCheck(url); }, 60_000).unref();
}
