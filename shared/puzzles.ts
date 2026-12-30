// The six computer puzzles. The same seed always makes the same one, so the server checks an answer without sending a solution.
import { makeCircuit, powered, random, type Circuit } from "./circuit.ts";

export type Puzzle =
  | ({ kind: "circuit" } & Circuit) // answer: turns of all 20 tiles
  | { kind: "signal"; target: number[]; start: number[] } // answer: the three dials
  | { kind: "memory"; sequence: number[] } // answer: the squares pressed
  | { kind: "code"; columns: number[][]; target: number[] } // answer: where each column was stopped
  | { kind: "balance"; links: number[][]; goal: [number, number][]; start: number[] } // answer: the sliders
  | { kind: "firewall"; gaps: number[] }; // answer: the row the dot was on at each of the ten walls

const KINDS = ["circuit", "signal", "memory", "code", "balance", "firewall"] as const;

export const meters = (links: number[][], sliders: number[]) => links.map((row) => row.reduce((sum, link, j) => sum + link * sliders[j], 0));
const within = (v: number[], goal: [number, number][]) => v.every((x, i) => x >= goal[i][0] && x <= goal[i][1]);

export function makePuzzle(seed: number): Puzzle {
  const kind = KINDS[seed % KINDS.length];
  if (kind === "circuit") return { kind, ...makeCircuit(seed) };
  const rnd = random(seed), pick = (n: number) => Math.floor(rnd() * n), four = [0, 1, 2, 3];
  if (kind === "signal") {
    // A wave with almost no height would look the same at any speed, so height starts at 2
    const target = [pick(12), 2 + pick(10), pick(12)];
    return { kind, target, start: target.map((v) => (v + 1 + pick(11)) % 12) };
  }
  if (kind === "memory") {
    const sequence: number[] = [];
    for (let n = 5 + pick(3); sequence.length < n;) { const s = pick(16); if (s !== sequence.at(-1)) sequence.push(s); }
    return { kind, sequence };
  }
  if (kind === "code") {
    const columns = four.map(() => { const c = [0, 1, 2, 3, 4, 5, 6, 7]; for (let i = 7; i > 0; i--) { const j = pick(i + 1); [c[i], c[j]] = [c[j], c[i]]; } return c; });
    return { kind, columns, target: columns.map((c) => c[1 + pick(7)]) };
  }
  if (kind === "firewall") {
    // Each opening is near the one before, so the dot can always be steered across in time
    const gaps = [pick(10)];
    while (gaps.length < 10) gaps.push(Math.max(0, Math.min(9, gaps.at(-1)! + pick(7) - 3)));
    return { kind, gaps };
  }
  // Each slider drives its own meter and pushes the ones beside it, one way or the other
  const links = four.map((i) => four.map((j) => (i === j ? 2 : Math.abs(i - j) === 1 ? (rnd() < 0.5 ? -1 : 1) : 0)));
  // The goals are read off a real setting, so there is always an answer
  const goal = meters(links, four.map(() => pick(11))).map((v) => [v - 1, v + 1] as [number, number]);
  let start: number[];
  do start = four.map(() => pick(11)); while (within(meters(links, start), goal));
  return { kind: "balance", links, goal, start };
}

export function checkPuzzle(seed: number, answer: number[]): boolean {
  const p = makePuzzle(seed), ints = (n: number, most: number) => answer.length === n && answer.every((v) => Number.isInteger(v) && v >= 0 && v <= most);
  if (p.kind === "circuit") return ints(p.tiles.length, 1e9) && powered({ ...p, turns: answer }).done;
  if (p.kind === "signal") return ints(3, 11) && answer.every((v, i) => v === p.target[i]);
  if (p.kind === "memory") return ints(p.sequence.length, 15) && answer.every((v, i) => v === p.sequence[i]);
  if (p.kind === "code") return ints(4, 7) && p.columns.every((c, i) => c[answer[i]] === p.target[i]);
  if (p.kind === "firewall") return ints(10, 9) && answer.every((v, i) => v === p.gaps[i]);
  return ints(4, 10) && within(meters(p.links, answer), p.goal);
}
