// Works out where the monster can walk on every map, so the server only has to read it.
import { mkdirSync, writeFileSync } from "node:fs";
import { BUILT, world } from "../shared/maps/index.ts";
mkdirSync("dist-nav", { recursive: true });
for (const { id } of BUILT) { const t = Date.now(), d = world(id).saveNav(); writeFileSync(`dist-nav/${id}.json`, JSON.stringify(d)); console.log(`${id}: ${d.p.length / 3} places to walk, ${Date.now() - t} ms`); }
