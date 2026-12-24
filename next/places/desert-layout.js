// The Desert: a fast packed-sand stage with one stretch of tarmac, dunes on both sides.
import { createStage, random } from './stage-layout.js';
const DUNES = [[0, 0], [0, 140], [15, 260], [70, 350], [170, 395], [280, 385], [350, 330], [370, 255], [420, 205], [490, 215], [505, 265], [460, 300], [450, 360], [500, 440], [600, 470], [700, 430], [740, 350],
  [800, 300], [880, 320], [900, 400], [860, 470], [880, 560], [960, 610], [1060, 600], [1120, 530], [1110, 440], [1160, 380], [1240, 400], [1270, 480], [1250, 580], [1290, 680], [1380, 720], [1480, 700], [1540, 640]];
export const duneY = (x, z) => 5 * Math.sin(x * .012 + 1.1) * Math.cos(z * .01) + 2.5 * Math.sin((x + z) * .027) + 1.2 * Math.sin(x * .061 - z * .043);

function scenery({ centerline, nearest, halfWidth }) {
  const r = random(7), obstacles = []; // rocks
  for (let k = 0; obstacles.length < 260 && k < 4000; k++) {
    const c = centerline[Math.floor(r() * centerline.length)], off = (r() < .5 ? -1 : 1) * (halfWidth + 5 + r() * 40), x = c.x + c.dirZ * off, z = c.z - c.dirX * off;
    if (nearest(x, z).dist >= halfWidth + 4) obstacles.push({ x, z, r: .6 + r() * 1.6 });
  }
  return { obstacles };
}
export const createDesertLayout = () => createStage({ route: DUNES, halfWidth: 4.5, height: s => 9 * Math.sin(s / 190) + 4 * Math.sin(s / 71 + 1.3) + 1.2 * Math.sin(s / 45 + .4) + s * .004, surface: s => s >= 1350 && s <= 1900 ? 'tarmac' : 'packed',
  off: 'sand', ground: (x, z, d) => duneY(x, z) + Math.max(0, Math.min(d - 120, 400)) * .08, blend: [5.5, 20.5], kerb: .15, limit: 75, scenery }); // the land rises far from the road
