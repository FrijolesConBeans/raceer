// What a person can wear. A look is five numbers, "head,top,legs,shoes,skin", or "" to be given one by who they are.
export const LOOK: { name: string; of: string[] }[] = [
  { name: "Head", of: ["Long hair", "Short hair", "Hard hat", "Helmet", "Beard", "Mohawk", "Neat hair", "Straw hat"] },
  { name: "Top", of: ["T-shirt", "Hoodie", "Safety vest", "Tactical jacket", "Field jacket", "Leather vest", "Suit jacket", "Overalls top"] },
  { name: "Legs", of: ["Jeans", "Shorts", "Work pants", "Tactical pants", "Cargo pants", "Ripped jeans", "Dress pants", "Overalls"] },
  { name: "Shoes", of: ["Red sneakers", "Purple sneakers", "Work boots", "Combat boots", "Hiking boots", "Black shoes", "Dress shoes", "Brown boots"] },
  { name: "Skin", of: ["Light", "Medium", "Tan", "Brown", "Dark"] },
];
export function readLook(s: unknown): number[] | null {
  if (typeof s !== "string" || s.length > 12) return null; const n = s.split(",").map(Number);
  return n.length === LOOK.length && n.every((v, i) => Number.isInteger(v) && v >= 0 && v < LOOK[i].of.length) ? n : null;
}
/** The look someone gets if they never pick one. The same on every screen, because it comes from who they are. */
export function givenLook(id: string): number[] {
  let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); const n = (h ^ (h >>> 13)) >>> 0;
  return LOOK.map((p, i) => (n >>> (i * 3)) % p.of.length);
}
export const lookOf = (id: string, look = "") => readLook(look) ?? givenLook(id);
