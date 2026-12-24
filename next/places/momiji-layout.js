// Momiji Pass: a gravel climb through the autumn forest. Wide traverses link the switchbacks, with shorter bends in the middle.
import { createStage, random } from './stage-layout.js';
const PASS = [[0, 0], [0, 90], [-32, 165], [-25, 230], [42, 277], [158, 270], [235, 235], [315, 251], [415, 300], [510, 287], [562, 316], [567, 368], [514, 412], [410, 408],
  [308, 372], [221, 391], [159, 452], [66, 460], [-28, 418], [-112, 420], [-166, 465], [-153, 526], [-72, 563], [38, 552], [124, 584], [222, 568], [312, 526], [396, 546],
  [445, 610], [521, 629], [582, 600], [642, 623], [658, 684], [593, 730], [478, 722], [381, 686], [296, 698], [230, 765], [142, 791], [38, 756], [-22, 781], [-64, 846], [-148, 869], [-229, 850]];
export const ridgeY = (x, z) => .21 * z + 9 * Math.sin(x * .021 + z * .012) + 6 * Math.sin(z * .022 - x * .014) + 2 * Math.cos(.046 * x + .04 * z);

function scenery({ centerline, nearest, length }) {
  const r = random(7), trees = [], rails = [];
  for (let i = 0; i < centerline.length; i += 2) for (const side of [-1, 1]) {
    const c = centerline[i]; if (r() < .16 || (c.s > 1100 && c.s < 1360 && side > 0)) continue; // a clearing with the view
    const off = side * (9 + r() * 8), x = c.x + c.dirZ * off, z = c.z - c.dirX * off; if (nearest(x, z).dist >= 8.8) trees.push({ x, z, r: .32, h: 10 + r() * 12, maple: r() < .32 });
  }
  for (const side of [-1, 1]) for (let i = 10; i < centerline.length - 10; i++) { // guard rails on the outside of the tight bends, one run after another
    const a = centerline[i - 9], b = centerline[i + 9], c = centerline[i], turn = a.dirZ * b.dirX - a.dirX * b.dirZ; if (Math.abs(turn) < .44 || side !== -Math.sign(turn)) continue;
    rails.push({ i, x: c.x + c.dirZ * side * 6.65, z: c.z - c.dirX * side * 6.65, side, y: c.y });
  }
  // Things built by hand beside the road, solid too: gates at the checkpoints, stone lanterns, a tea house in the clearing, a small shrine.
  const spot = (s, off) => { const c = centerline[Math.round(s / 2)]; return { s, x: c.x + c.dirZ * off, z: c.z - c.dirX * off, yaw: Math.atan2(c.dirX, c.dirZ), off }; }, gates = [.25, .5, .75].map(f => spot(length * f, 0));
  const lanterns = [40, 58, 76, ...gates.flatMap(g => [g.s - 26, g.s - 13, g.s + 13]), 1186, 1200, 1262, 1276, 2446, 2462, 2478, 3560, 3600, 3640, 3680].flatMap(s => [spot(s, 6.9), spot(s, -6.9)]).filter(l => !rails.some(r => Math.hypot(r.x - l.x, r.z - l.z) < 2.5));
  const house = spot(1231, 15.5), shrine = spot(2462, 13), legs = gates.flatMap(g => [spot(g.s, 6.7), spot(g.s, -6.7)]), by = (o, r, along = 0) => ({ x: o.x + Math.sin(o.yaw) * along, z: o.z + Math.cos(o.yaw) * along, r });
  const solid = [...legs.map(l => by(l, .42)), ...lanterns.map(l => by(l, .3)), ...[-4.6, 0, 4.6].map(a => by(house, 3.6, a)), by(shrine, 2)], free = trees.filter(t => ![...lanterns, ...legs].some(o => Math.hypot(o.x - t.x, o.z - t.z) < 1.6) && Math.hypot(house.x - t.x, house.z - t.z) > 12 && Math.hypot(shrine.x - t.x, shrine.z - t.z) > 6);
  return { trees: free, rails, obstacles: [...free, ...solid], built: { gates, lanterns, house, shrine } };
}
export const createMomijiLayout = () => createStage({ route: PASS, halfWidth: 5, height: s => s * .046 + 5 * Math.sin(s / 173) + 1.5 * Math.sin(s / 67), surface: () => 'dirt', off: 'verge', ground: ridgeY, blend: [7, 38], limit: 24, scenery });
