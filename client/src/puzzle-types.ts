// Temporary copy of the shapes in TEAM.md. Swap for: import type { Puzzle } from "../../shared/puzzles.ts"; then delete this file.
import type { Circuit } from "../../shared/circuit.ts";
export type Puzzle =
  | ({ kind: "circuit" } & Circuit)
  | { kind: "signal"; target: number[]; start: number[] }
  | { kind: "memory"; sequence: number[] }
  | { kind: "code"; columns: number[][]; target: number[] }
  | { kind: "balance"; links: number[][]; goal: [number, number][]; start: number[] };
