// Fewer triangles, same shape. Called by guns.py: node simplify.mjs <in> <out> <target> <error>. Needs `npm i meshoptimizer` somewhere on NODE_PATH's import path (MESHOPT=<folder>).
import { readFileSync, writeFileSync } from "node:fs";
const { MeshoptSimplifier: M } = await import(`${process.env.MESHOPT}/node_modules/meshoptimizer/index.js`); await M.ready;
const [, , from, to, target, error] = process.argv, b = readFileSync(from), n = b.readUInt32LE(0), P = new Float32Array(b.buffer.slice(b.byteOffset + 4, b.byteOffset + 4 + n * 12)), A = new Float32Array(b.buffer.slice(b.byteOffset + 4 + n * 12, b.byteOffset + 4 + n * 20)), I = new Uint32Array(b.buffer.slice(b.byteOffset + 4 + n * 20, b.byteOffset + b.length));
const want = Math.min(I.length, Math.round(Number(target)) * 3), slack = Number(error);
// Permissive may close the seams these models are full of; weighing the texture position keeps the paint where it belongs
const [out] = M.simplifyWithAttributes(I, P, 3, A, 2, [1.5, 1.5], null, want, slack, ["Permissive"]); writeFileSync(to, Buffer.from(out.buffer, out.byteOffset, out.byteLength));
