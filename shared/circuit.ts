// Circuit Link: turn the tiles until power runs from the left side to the right side.
export const COLS = 5, ROWS = 4;
/** Openings of each tile before turning, as bits: up 1, right 2, down 4, left 8. */
const SHAPES = { straight: 5, corner: 3, tee: 7 } as const;
export type Circuit = { tiles: number[]; turns: number[]; inRow: number; outRow: number };

export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const turned = (shape: number, turns: number) => { let s = shape; for (let i = 0; i < (turns & 3); i++) s = ((s << 1) | (s >> 3)) & 15; return s; };

/** The same seed always makes the same puzzle, so the server can check an answer without sending the solution. */
export function makeCircuit(seed: number): Circuit {
  const rnd = random(seed), pick = (n: number) => Math.floor(rnd() * n);
  const inRow = pick(ROWS), tiles: number[] = Array(COLS * ROWS).fill(0);
  // Wander from left to right, going up or down a little in each column
  let row = inRow, from = 8;
  for (let c = 0; c < COLS; c++) {
    const goal = pick(ROWS), way = Math.sign(goal - row);
    while (row !== goal) { tiles[row * COLS + c] = from | (way > 0 ? 4 : 1); from = way > 0 ? 1 : 4; row += way; }
    tiles[row * COLS + c] = from | 2; from = 8;
  }
  const outRow = row;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    tiles[i] = !t ? [SHAPES.straight, SHAPES.corner, SHAPES.corner, SHAPES.tee][pick(4)] : t === 5 || t === 10 ? SHAPES.straight : SHAPES.corner;
  }
  let turns: number[] = [];
  do turns = tiles.map(() => pick(4)); while (powered({ tiles, turns, inRow, outRow }).done);
  return { tiles, turns, inRow, outRow };
}

/** Which tiles have power, and whether it reaches the way out. */
export function powered(c: Circuit) {
  const lit: boolean[] = Array(COLS * ROWS).fill(false), shape = (i: number) => turned(c.tiles[i], c.turns[i]);
  const start = c.inRow * COLS, todo: number[] = [];
  if (shape(start) & 8) { lit[start] = true; todo.push(start); }
  while (todo.length) {
    const i = todo.pop()!, x = i % COLS, y = (i / COLS) | 0, s = shape(i);
    for (const [bit, dx, dy, back] of [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]]) {
      const nx = x + dx, ny = y + dy, n = ny * COLS + nx;
      if (s & bit && nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !lit[n] && shape(n) & back) { lit[n] = true; todo.push(n); }
    }
  }
  const end = c.outRow * COLS + COLS - 1;
  return { lit, done: lit[end] && (shape(end) & 2) !== 0 };
}
