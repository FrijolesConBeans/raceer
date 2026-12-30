// The Phase 1 test room: a hall, a blind corner, stairs up to a gallery and a crawl space back.
// Collision and rendering both read this list, so what you see is what you hit.
export type Box = { c: [number, number, number]; s: [number, number, number]; roof?: boolean };
type Hole = { from: number; to: number; bottom?: number; top: number };

export const boxes: Box[] = [];
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  boxes.push({ c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0] });

/** Ceilings are marked so fly mode can lift them off and look in from above. */
const roof = (...a: Parameters<typeof box>) => { box(...a); boxes[boxes.length - 1].roof = true; };

const H = 6; // building height
const T = 0.25; // half a wall's thickness

/** A wall along x or z with openings cut in it. Holes must be in order. */
function wall(axis: "x" | "z", at: number, from: number, to: number, holes: Hole[] = [], half = T) {
  const put = (a: number, b: number, y0: number, y1: number) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    if (axis === "x") box(a, b, y0, y1, at - half, at + half);
    else box(at - half, at + half, y0, y1, a, b);
  };
  let a = from;
  for (const h of holes) {
    put(a, h.from, 0, H);
    put(h.from, h.to, 0, h.bottom ?? 0);
    put(h.from, h.to, h.top, H);
    a = h.to;
  }
  put(a, to, 0, H);
}

// Shell
box(-16.5, 16.5, -0.5, 0, -20.5, 8.5);
roof(-16.5, 16.5, H, H + 0.5, -20.5, 8.5);
wall("x", 8, -16, 16);
wall("x", -20, -16, 16);
wall("z", -16, -20, 8);
wall("z", 16, -20, 8);

// Hall ceiling sits lower than the stairwell
roof(-15.75, 15.75, 4, 4.4, -5.75, 7.75);
roof(-9.2, 1.75, 3.2, 3.6, -10.4, -6.25);

// Hall to the back rooms: a doorway, and a crawl space you can only fit through crouched
wall("x", -6, -16, 16, [{ from: -5, to: -3, top: 2.4 }, { from: 9, to: 10.4, top: 1.2 }]);
box(8.6, 9, 0, 1.6, -8.6, -6.25);
box(10.4, 10.8, 0, 1.6, -8.6, -6.25);
box(8.6, 10.8, 1.2, 1.6, -8.6, -6.25);

// Blind corner, then the stairwell
wall("z", 2, -20, -6, [{ from: -19.2, to: -17, bottom: 3, top: 5.4 }]);
wall("x", -11, -9.6, 2, [], 0.6);

// Stairs up from the back of the stairwell to a landing
const STEPS = 16;
const flight = (put: (i: number, y: number) => void) => { for (let i = 0; i < STEPS; i++) put(i, (3 * (i + 1)) / STEPS); };
flight((i, y) => box(-8 + i * 0.375, -8 + (i + 1) * 0.375, 0, y, -19.75, -16.4));
box(-2, 1.75, 0, 3, -19.75, -16.4);
box(-2, 1.75, 3, 4, -16.6, -16.4); // landing rail

// Gallery over the far room, and stairs down
box(1.75, 9, 2.7, 3, -19.75, -16.4);
box(5.6, 9, 3, 4, -16.6, -16.4);
box(8.8, 9, 3, 4, -19.75, -16.6);
flight((i, y) => box(2.9, 5.6, 0, y, -10.4 - (i + 1) * 0.375, -10.4 - i * 0.375));
box(2.25, 2.9, 2.7, 4, -16.6, -16.4);

// Cover
box(-9, -7.6, 0, 1.1, 0.5, 3.4);
box(4.2, 6.6, 0, 1.3, -2.6, -1.4);
box(-1.2, -0.4, 0, 4, 2.6, 3.4);
box(11.5, 13.6, 0, 1.2, -14, -12);
box(-14.8, -13.4, 0, 1, -18.6, -16.6);

export const lamps: [number, number, number][] = [
  [-4, 3.5, 0.5],
  [9.7, 3.5, 1.5],
  [-12.5, 3.2, -13.5],
  [-0.6, 5.4, -18],
  [10.5, 2.4, -17.6],
];

export const spawns: [number, number, number][] = [
  [-2, 0, 6], [0.8, 0, 6], [-4.5, 0, 6], [3.4, 0, 6],
  [-2, 0, 4.4], [1.4, 0, 4.4], [-4.5, 0, 4.4], [3.4, 0, 4.4],
];
