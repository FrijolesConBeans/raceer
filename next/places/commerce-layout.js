// Gus the Barber and Cohn House on Commerce Street: where they stand, for both the look and the collisions. Plain JS, metres.
// In each frame x runs to the viewer's right and z goes into the building. Map frame: x east, z south.
import { lowered } from './franklin-corner.js';
import { footprints, posts, keepClear, onApron } from './shops-layout.js';
const frame = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return { a, at: (u, v) => [x + c * u + s * v, z + s * u - c * v], local: (X, Z) => [(X - x) * c + (Z - z) * s, (X - x) * s - (Z - z) * c] }; };
const block = (x, z, u, v, a) => frame(...frame(x, z, .601).at(u, -v), a), rect = ({ at }, x, z, w, d) => [at(x, z), at(x + w, z), at(x + w, z + d), at(x, z + d)];
export const gus = block(301.7, -293.09, 42.55, 12.7, .601 + Math.PI), cohn = block(549.08, -121.38, 20.3, 23.2, .601 + Math.PI / 2 + .34);
export const places = [[...gus.at(5, 0), 'Gus the Barber'], [...cohn.at(0, 4), 'Cohn House']];
// The survey's footprints include roofs over open parking, so three of them are replaced by the real walls.
const REPLACED = [[321.27, -218.53], [304.43, -275.65], [556.22, -96.03]];
export const buildings = source => source.buildings.filter(([p]) => !p.some(([x, z]) => REPLACED.some(([a, b]) => a === x && b === z))).map(lowered)
  .concat([[rect(gus, 0, 0, 30.4, 46), 13, 'custom', 'Eller Wagon Works'], [rect(gus, -15.75, 8.2, 15.75, 29), 10, 'custom', 'Covered parking rear wall'], [rect(cohn, -8, -5, 16, 21), 11, 'custom', 'Cohn House']], footprints);
export const solids = [rect(gus, .05, -2.9, 30.35, 2.9), rect(gus, -10.6, .35, 1.85, 4.18), rect(gus, -15, 4, 2.05, 2.8), ...[-15.5, -10.3, -5.1, -.16].map(x => rect(gus, x - .16, -2.15, .32, .36)), ...[-10.96, -4.88].map(x => rect(gus, x - .15, -4.1, .3, .3)), ...posts]; // porch, stairs, posts
export function driveway(x, z) { if (onApron(x, z)) return true; if (Math.abs(x - places[0][0]) > 32) return false; const [u, v] = gus.local(x, z); return u >= -15.8 && u <= .05 && v >= -8 && v <= 8.2; }
export function clearFrontage(x, z) { if (keepClear(x, z)) return true; const [u, v] = gus.local(x, z), [i, j] = cohn.local(x, z); return (u > -17 && u < 31 && v > -9 && v < 6) || (i > -13 && i < 12 && j > -14 && j < 18); } // keep trees and poles out of here
