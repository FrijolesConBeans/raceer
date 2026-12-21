// Dusk rally stages: point-to-point. Pure JS, no three.js. Y up, metres.
// Shared contract — see plan.md. Deterministic.

const CTRL = [ // x,z control points, start -> finish
  [0, 0], [0, 140], [15, 260], [70, 350], [170, 395], [280, 385], [350, 330],
  [370, 255], [420, 205], [490, 215], [505, 265], [460, 300], [450, 360],
  [500, 440], [600, 470], [700, 430], [740, 350], [800, 300], [880, 320],
  [900, 400], [860, 470], [880, 560], [960, 610], [1060, 600], [1120, 530],
  [1110, 440], [1160, 380], [1240, 400], [1270, 480], [1250, 580], [1290, 680],
  [1380, 720], [1480, 700], [1540, 640],
];
const STEP = 2;          // centerline sample spacing (m)

const TARMAC = [1350, 1900]; // stage distance range that is tarmac

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function roadY(s) { // elevation along the stage
  return 9 * Math.sin(s / 190) + 4 * Math.sin(s / 71 + 1.3) + 1.2 * Math.sin(s / 45 + 0.4) + s * 0.004;
}

export function duneY(x, z) { // raw desert terrain
  return 5 * Math.sin(x * 0.012 + 1.1) * Math.cos(z * 0.010) + 2.5 * Math.sin((x + z) * 0.027)
    + 1.2 * Math.sin(x * 0.061 - z * 0.043);
}

function smooth(e0, e1, x) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// A gravel climb through the autumn forest. Wide traverses link the
// switchbacks, with shorter bends through the middle of the stage.
const PASS = [
  [0,0],[0,90],[-32,165],[-25,230],[42,277],[158,270],[235,235],
  [315,251],[415,300],[510,287],[562,316],[567,368],[514,412],[410,408],
  [308,372],[221,391],[159,452],[66,460],[-28,418],[-112,420],[-166,465],
  [-153,526],[-72,563],[38,552],[124,584],[222,568],[312,526],[396,546],
  [445,610],[521,629],[582,600],[642,623],[658,684],[593,730],[478,722],
  [381,686],[296,698],[230,765],[142,791],[38,756],[-22,781],[-64,846],
  [-148,869],[-229,850]
];
export function ridgeY(x,z) {
  return .21*z + 9*Math.sin(x*.021+z*.012) + 6*Math.sin(z*.022-x*.014)
    + 2*Math.cos(.046*x+.04*z);
}

export function createTrack(stage='rally') {
  const forest = stage === 'momiji', HALF_W = forest ? 5 : 4.5;
  const route = forest ? PASS : CTRL;
  // 1. dense spline, 2. resample at STEP spacing by arc length
  const dense = [];
  const P = [route[0], ...route, route.at(-1)];
  for (let i = 1; i < P.length - 2; i++)
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      dense.push([catmull(P[i - 1][0], P[i][0], P[i + 1][0], P[i + 2][0], t), catmull(P[i - 1][1], P[i][1], P[i + 1][1], P[i + 2][1], t)]);
    }
  dense.push(route.at(-1));
  const pts = [];
  let carry = 0; // distance travelled since the last emitted point
  pts.push({ x: dense[0][0], z: dense[0][1], s: 0 });
  for (let i = 1; i < dense.length; i++) {
    const [ax, az] = dense[i - 1], [bx, bz] = dense[i];
    const L = Math.hypot(bx - ax, bz - az);
    let d = STEP - carry;
    for (; d <= L; d += STEP) pts.push({ x: ax + (bx - ax) * d / L, z: az + (bz - az) * d / L, s: pts.length * STEP });
    carry = L - (d - STEP);
  }
  const centerline = pts.map((p, i) => {
    const n = pts[Math.min(i + 1, pts.length - 1)], b = pts[Math.max(i - 1, 0)];
    const dx = n.x - b.x, dz = n.z - b.z, L = Math.hypot(dx, dz) || 1;
    const surface = forest ? 'gravel' : p.s >= TARMAC[0] && p.s <= TARMAC[1] ? 'tarmac' : 'packed';
    const elevation = forest ? p.s*.046 + 5*Math.sin(p.s/173) + 1.5*Math.sin(p.s/67) : roadY(p.s);
    return { x: p.x, y: elevation, z: p.z, s: p.s, dirX: dx / L, dirZ: dz / L, halfWidth: HALF_W, surface };
  });
  const length = centerline[centerline.length - 1].s;

  // spatial grid of centerline indices
  const CELL = 24, grid = new Map();
  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  centerline.forEach((p, i) => {
    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });

  // nearest point on the centerline (segment projection). Returns {i, s, lateral, dist}
  function nearest(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 8 && best < 0; r += 3)
      for (let ix = cx - r; ix <= cx + r; ix++)
        for (let iz = cz - r; iz <= cz + r; iz++) {
          const list = grid.get(key(ix, iz)); if (!list) continue;
          for (const i of list) { const p = centerline[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
        }
    if (best < 0) centerline.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }); // far off-road: full scan
    // project onto neighbouring segment
    let i = best;
    const p = centerline[i];
    let along = (x - p.x) * p.dirX + (z - p.z) * p.dirZ;
    if (along < 0 && i > 0) { i--; along += STEP; }
    along = Math.max(0, Math.min(STEP, along));
    const a = centerline[i], b = centerline[Math.min(i + 1, centerline.length - 1)];
    const t = along / STEP;
    const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
    const lateral = (x - px) * a.dirZ - (z - pz) * a.dirX; // + = LEFT of travel (right-handed, Y up)
    return { i, t, s: a.s + along, lateral, dist: Math.hypot(x - px, z - pz), y: a.y + (b.y - a.y) * t };
  }

  function heightAt(x, z) {
    const n = nearest(x, z);
    if (forest) {
      const w = smooth(7,38,n.dist);
      return n.y*(1-w) + ridgeY(x,z)*w;
    }
    const dune = duneY(x, z) + (n.dist > 120 ? Math.min(n.dist - 120, 400) * 0.08 : 0); // rise away from road
    if (n.dist > 200) return dune;
    const w = smooth(HALF_W + 1, HALF_W + 16, n.dist);
    const roadH = n.y - (n.dist > HALF_W ? 0.15 : 0);
    return roadH * (1 - w) + dune * w;
  }

  function surfaceAt(x, z) {
    const n = nearest(x, z);
    if (n.dist <= HALF_W) return centerline[n.i].surface;
    if (forest) return 'verge';
    return 'sand';
  }

  function normalAt(x, z) {
    const e = 0.5;
    const hx = heightAt(x + e, z) - heightAt(x - e, z), hz = heightAt(x, z + e) - heightAt(x, z - e);
    const nx = -hx, ny = 2 * e, nz = -hz, L = Math.hypot(nx, ny, nz);
    return { x: nx / L, y: ny / L, z: nz / L };
  }

  const at = (s) => centerline[Math.max(0, Math.min(centerline.length - 1, Math.round(s / STEP)))];
  const pose = (s) => { const p = at(s); return { pos: { x: p.x, y: p.y + 0.6, z: p.z }, heading: Math.atan2(p.dirX, p.dirZ) }; };
  const START_S = 10, FINISH_S = length - 20;
  const checkpoints = [0.25, 0.5, 0.75].map(f => ({ s: Math.round(length * f / STEP) * STEP }))
    .concat([{ s: FINISH_S, finish: true }])
    .map(c => { const p = at(c.s); return { ...c, x: p.x, y: p.y, z: p.z, dirX: p.dirX, dirZ: p.dirZ, halfWidth: HALF_W + 3 }; });

  // rocks off the road (collision cylinders)
  const r = rng(7), obstacles = [], trees = [], rails = [];
  if (forest) {
    // Share tree trunks and the outside barriers with the collision model.
    for(let i=0;i<centerline.length;i+=2){
      const c=centerline[i];
      for(const side of [-1,1]){
        if(r()<.16 || (c.s>1100 && c.s<1360 && side>0)) continue;
        const off=side*(9+r()*8);
        const x=c.x+c.dirZ*off,z=c.z-c.dirX*off;
        if(nearest(x,z).dist<8.8)continue;
        const tree={x,z,r:.32,h:10+r()*12,maple:r()<.32};
        trees.push(tree);obstacles.push(tree);
      }
    }
    for(let i=10;i<centerline.length-10;i++){
      const a=centerline[i-9],b=centerline[i+9],c=centerline[i];
      const turn=a.dirZ*b.dirX-a.dirX*b.dirZ;
      if(Math.abs(turn)<.44)continue;
      const side=-Math.sign(turn),off=side*6.65;
      const x=c.x+c.dirZ*off,z=c.z-c.dirX*off;
      rails.push({i,x,z,side,y:c.y});
      obstacles.push({x,z,r:.31});
    }
  } else {
    for (let k = 0; obstacles.length < 260 && k < 4000; k++) {
      const c = centerline[Math.floor(r() * centerline.length)];
      const side = r() < 0.5 ? -1 : 1, off = HALF_W + 5 + r() * 40;
      const x = c.x + c.dirZ * off * side, z = c.z - c.dirX * off * side;
      if (nearest(x, z).dist < HALF_W + 4) continue;
      obstacles.push({ x, z, r: 0.6 + r() * 1.6 });
    }
  }
  return {
    id:forest ? stage : undefined, trees, rails, length, centerline, halfWidth: HALF_W, tarmac: forest ? null : TARMAC,
    start: pose(START_S), finishS: FINISH_S, checkpoints, obstacles,
    heightAt, surfaceAt, normalAt, nearest,
    progressAt: (x, z) => nearest(x, z).s,
  };
}
