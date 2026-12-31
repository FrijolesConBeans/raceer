// Zombies: part of the hospital's ground floor, cut off from the rest. Doors with a price open more of it; monsters break in from the dark behind the boards.
import { LOOKS } from "./hospital.ts";
import { Kit } from "./kit.ts";
import type { Facing, MapDef, Spot } from "./types.ts";

/** Dark rooms two squares across, behind a boarded doorway: name, corner, and the room they break into. */
const PENS: [string, number, number, string][] = [
  ["p1", 25, 43, "reception"], ["p2", 33, 43, "reception"], ["p3", 22, 40, "reception"], ["p4", 42, 37, "cafe"], ["p5", 42, 43, "chapel"], ["p6", 38, 48, "chapel"], ["p7", 42, 32, "street"], ["p8", 19, 30, "street"], ["p9", 19, 39, "admin"],
  ["p10", 8, 34, "outpat"], ["p11", 13, 38, "outpat"], ["p12", 10, 16, "west"], ["p13", 5, 18, "ward"], ["p14", 1, 24, "ward"], ["p15", 5, 29, "ward"], ["p16", 18, 23, "xray"], ["p17", 16, 17, "middle"], ["p18", 25, 17, "middle"], ["p19", 20, 22, "lifts"],
  ["p20", 20, 27, "pharmacy"], ["p21", 30, 16, "center"], ["p22", 34, 17, "waiting"], ["p23", 46, 23, "minor"], ["p24", 41, 19, "minor"], ["p25", 39, 29, "scan"],
];
export function clinic(): MapDef {
  const k = new Kit(-58, -46, 23, { ...Object.fromEntries(Object.entries(LOOKS).map(([k, l]) => [k, { ...l, cold: true }])), den: { floor: "concrete", wall: "brick", ceil: "concrete", light: "dark" } });
  const T = { tint: "teal" }, Y = { tint: "yellow" }, R = { tint: "red" }, W = { tint: "green" };
  k.room("reception", 0, "Reception", "reception", [[24, 34, 12, 9]], T); k.room("exitF", 0, "Front doors", "exit", [[29, 43, 2, 4]]); k.room("cafe", 0, "Coffee shop", "canteen", [[36, 34, 6, 5]], T); k.room("chapel", 0, "Chapel", "chapel", [[36, 39, 6, 9]], T);
  k.room("street", 0, "Main street", "hall", [[18, 32, 24, 2]], T); k.room("admin", 0, "Admissions", "office", [[18, 34, 6, 5]], T); k.room("pharmacy", 0, "Pharmacy", "pharmacy", [[22, 25, 8, 7]], T);
  k.room("outpat", 0, "Outpatients", "waiting", [[10, 32, 8, 6]], W); k.room("west", 0, "West wing", "hall", [[10, 18, 2, 14]], W); k.room("ward", 0, "Ward 1", "ward", [[3, 20, 7, 9]], W); k.room("xray", 0, "X-ray", "xray", [[12, 21, 6, 7]], W);
  k.room("middle", 0, "Middle corridor", "hall", [[12, 19, 18, 2]], Y); k.room("lifts", 0, "Elevator lobby", "lifts", [[22, 21, 8, 4]], Y); k.room("center", 0, "Center corridor", "hall", [[30, 18, 2, 14]], Y);
  k.room("waiting", 0, "Waiting room", "waiting", [[32, 19, 7, 6]], R); k.room("scan", 0, "Scanner", "clean", [[32, 25, 7, 7]], R); k.room("minor", 0, "Surgery", "theatre", [[39, 21, 7, 7]], R);
  const L = k.link.bind(k);
  L("reception", "cafe", "wide", 0.5); L("reception", "exitF", "gate"); L("reception", "admin", "window", 0.3); L("reception", "street", "door", 0.4, "750"); L("cafe", "street", "door", 0.5, "750"); L("reception", "chapel", "door", 0.5, "1000"); L("cafe", "chapel", "door", 0.3, "750");
  L("street", "admin", "wide", 0.5); L("street", "center", "door", 0, "1000"); L("street", "outpat", "door", 0, "1000"); L("street", "pharmacy", "door", 0.4, "1250"); L("street", "scan", "door", 0.6, "1250");
  L("outpat", "west", "wide", 0); L("west", "ward", "door", 0.6, "1000"); L("west", "xray", "door", 0.6, "1000"); L("west", "middle", "door", 0, "1250"); L("xray", "middle", "arch", 0.6);
  L("center", "lifts", "wide", 0.5); L("lifts", "middle", "wide", 0.6); L("center", "middle", "wide", 0); L("center", "pharmacy", "door", 0.5, "1250"); L("center", "waiting", "door", 0.4, "1250"); L("waiting", "scan", "wide", 0.5); L("waiting", "minor", "door", 0.6, "1500");
  for (const [id, x, z, into] of PENS) { k.room(id, 0, "Outside", "den", [[x, z, 2, 2]]); L(id, into, "door", 0.5, "boards"); }
  const map = k.finish("clinic", "The hospital", { spawn: "reception", monster: "ward", exits: ["exitF"], marks: ["reception", "chapel", "outpat", "pharmacy", "minor", "scan", "ward", "lifts"], custom: (kit) => {
    const wall = (room: string, kind: string) => { if (!kit.hang(kit.get(room), kind, 1, 1.15)) throw new Error(`no wall for ${kind} in ${room}`); const { at: [x, , z], yaw } = kit.props.at(-1)!, a = x + Math.sin(yaw) * 0.9, b = z + Math.cos(yaw) * 0.9; kit.get(room).taken.push({ x0: a - 1.1, x1: a + 1.1, z0: b - 1.1, z1: b + 1.1, soft: true, h: 0 }); } /* nothing gets put in front of it */, floor = (room: string, kind: string, as = kind) => { const was = kit.props.length; if (!kit.spread(kit.get(room), kind, 1, 1.5)) throw new Error(`no space for ${as} in ${room}`); kit.props[was].kind = as; };
    for (const [r, g, c] of [["reception", "revolver", 500], ["cafe", "double", 900], ["street", "compact", 1000], ["outpat", "smg", 1200], ["center", "smg", 1200], ["lifts", "drum", 1800], ["xray", "rifle", 1750], ["scan", "rifle", 1750]] as const) wall(r, `zgun:${g}:${c}`);
    wall("scan", "zpower"); floor("minor", "zforge"); for (const [r, p] of [["reception", "wind"], ["chapel", "blood"], ["ward", "trigger"], ["lifts", "hands"], ["outpat", "feet"]]) floor(r, "zperk", `zperk:${p}`); for (const r of ["street", "chapel", "xray", "waiting"]) floor(r, "zbox");
    for (const r of ["reception", "chapel", "outpat", "ward", "pharmacy", "lifts", "waiting", "minor"]) floor(r, "zammo"); // last, so nothing else moves
  } });
  const all = (kind: string) => map.props.filter((p) => p.kind.split(":")[0] === kind), face = (p: { at: Spot; yaw: number }): Facing => ({ at: p.at, yaw: p.yaw }), holes = map.doors.flatMap((d, i) => (d.lock === "boards" ? [i] : []));
  return { ...map, loot: [], hides: [], horde: {
    guns: all("zgun").map((p) => ({ ...face(p), kind: p.kind.split(":")[1], cost: Number(p.kind.split(":")[2]) })), perks: all("zperk").map((p) => ({ ...face(p), kind: p.kind.split(":")[1] })), boxes: all("zbox").map(face), ammo: all("zammo").map(face), power: face(all("zpower")[0]), forge: face(all("zforge")[0]), holes,
    pens: holes.map((i) => { const [x, , z] = map.doors[i].at; return PENS.map(([, a, b]): Spot => [k.X(a) + 2, 0, k.Z(b) + 2]).sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z))[0]; }),
  } };
}
