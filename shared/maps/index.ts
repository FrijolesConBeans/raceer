import { World } from "../world.ts";
import { bunker } from "./bunker.ts";
import { clinic } from "./clinic.ts";
import { hospital } from "./hospital.ts";
import { lobby } from "./lobby.ts";
import { testMap } from "./test.ts";
import type { MapDef } from "./types.ts";

/** Maps players can pick, in menu order. "test" is the small building the tests use. */
export const MAPS: { id: string; name: string }[] = [{ id: "bunker", name: "The bunker" }, { id: "hospital", name: "The hospital" }];
/** Where people are right now: the hall while they wait, the round's map otherwise. */
export const placeOf = (m: { phase: string; map: string }) => (m.phase === "lobby" ? "lobby" : m.map);
/** Every map with a round in it, the one only Zombies uses too. */
export const BUILT = [...MAPS, { id: "clinic", name: "The hospital" }];
const make: Record<string, () => MapDef> = { bunker, clinic, hospital, lobby, test: testMap };
const loaded = new Map<string, World>();
/** Builds a map the first time it is asked for and keeps it. */
export function world(id: string) { let w = loaded.get(id); if (!w) loaded.set(id, (w = new World((make[id] ?? make.bunker)()))); return w; }
