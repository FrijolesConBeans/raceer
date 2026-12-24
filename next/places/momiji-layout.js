// Momiji Pass: a gravel climb through the autumn forest. Wide traverses link the switchbacks, with shorter bends in the middle.
import { createStage, random } from './stage-layout.js';
const PASS = [[0, 0], [0, 90], [-32, 165], [-25, 230], [42, 277], [158, 270], [235, 235], [315, 251], [415, 300], [510, 287], [562, 316], [567, 368], [514, 412], [410, 408],
  [308, 372], [221, 391], [159, 452], [66, 460], [-28, 418], [-112, 420], [-166, 465], [-153, 526], [-72, 563], [38, 552], [124, 584], [222, 568], [312, 526], [396, 546],
  [445, 610], [521, 629], [582, 600], [642, 623], [658, 684], [593, 730], [478, 722], [381, 686], [296, 698], [230, 765], [142, 791], [38, 756], [-22, 781], [-64, 846], [-148, 869], [-229, 850]];
export const ridgeY = (x, z) => .21 * z + 9 * Math.sin(x * .021 + z * .012) + 6 * Math.sin(z * .022 - x * .014) + 2 * Math.cos(.046 * x + .04 * z);

function scenery({ centerline, nearest }) {
  const r = random(7), trees = [], rails = [];
  for (let i = 0; i < centerline.length; i += 2) for (const side of [-1, 1]) {
    const c = centerline[i]; if (r() < .16 || (c.s > 1100 && c.s < 1360 && side > 0)) continue; // a clearing with the view
    const off = side * (9 + r() * 8), x = c.x + c.dirZ * off, z = c.z - c.dirX * off; if (nearest(x, z).dist >= 8.8) trees.push({ x, z, r: .32, h: 10 + r() * 12, maple: r() < .32 });
  }
  for (const side of [-1, 1]) for (let i = 10; i < centerline.length - 10; i++) { // guard rails on the outside of the tight bends, one run after another
    const a = centerline[i - 9], b = centerline[i + 9], c = centerline[i], turn = a.dirZ * b.dirX - a.dirX * b.dirZ; if (Math.abs(turn) < .44 || side !== -Math.sign(turn)) continue;
    rails.push({ i, x: c.x + c.dirZ * side * 6.65, z: c.z - c.dirX * side * 6.65, side, y: c.y });
  }
  return { trees, rails, obstacles: trees };
}
export const createMomijiLayout = () => createStage({ route: PASS, halfWidth: 5, height: s => s * .046 + 5 * Math.sin(s / 173) + 1.5 * Math.sin(s / 67), surface: () => 'dirt', off: 'verge', ground: ridgeY, blend: [7, 38], limit: 24, scenery });
