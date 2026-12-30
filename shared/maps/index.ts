import { World } from "../world.ts";
import { bunker } from "./bunker.ts";
import { hospital } from "./hospital.ts";
import { testMap } from "./test.ts";
import type { MapDef } from "./types.ts";

/** Maps players can pick, in menu order. "test" is the small building the tests use. */
export const MAPS: { id: string; name: string }[] = [{ id: "bunker", name: "The bunker" }, { id: "hospital", name: "The hospital" }];
const make: Record<string, () => MapDef> = { bunker, hospital, test: testMap };
const loaded = new Map<string, World>();
/** Builds a map the first time it is asked for and keeps it. */
export function world(id: string) { let w = loaded.get(id); if (!w) loaded.set(id, (w = new World((make[id] ?? make.bunker)()))); return w; }
