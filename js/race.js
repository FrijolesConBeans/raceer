import { CARS, createCar, stepCar, resetCar, steerLock } from './physics.js';
// City races on the Houston streets: a route through real corners, lap-aware progress, a road corridor with
// side-street barriers, and AI opponents ported from Apex GT's stepAI (rail cars: target speed from corner radius,
// skill and rubber band, slipstream, lane changes to pass and hold a car's width alongside, push-apart contact).

// Routes drawn by Gus on the in-game map (Dec 2026), snapped to the real streets.
export const RACES = {
  sprint: { name: 'Houston Sprint', laps: 1, open: true,
    via: [['Milam Street', 'Prairie Street', [-595, -421]], ['Prairie Street', 'Main Street', [-422, -302]], ['Main Street', 'Rusk Street', [-598, -47]], ['Rusk Street', 'San Jacinto Street', [-435, 66]], ['San Jacinto Street', 'McKinney Street', [-550, 232]], ['McKinney Street', 'Avenida de Las Americas', [-28, 477]], ['Avenida de Las Americas', 'Rusk Street', [32, 390]], ['Rusk Street', 'Chartres Street', [229, 526]], ['Chartres Street', 'Preston Street', [461, 187]], ['Preston Street', 'Saint Emanuel Street', [542, 242]]] },
  market: { name: 'Market Square Circuit', laps: 3, open: false, start: [-450, -442],
    via: [['Travis Street', 'Capitol Street', [-632, -192]], ['Capitol Street', 'Main Street', [-552, -137]], ['Main Street', 'Texas Avenue', [-494, -221]], ['Texas Avenue', 'Main Street', [-483, -213]], ['Main Street', 'Capitol Street', [-541, -129]], ['Capitol Street', 'San Jacinto Street', [-378, -17]], ['San Jacinto Street', 'Prairie Street', [-260, -191]], ['Prairie Street', 'La Branch Street', [-10, -17]], ['La Branch Street', 'Preston Street', [46, -100]], ['Preston Street', 'Crawford Street', [131, -42]], ['Crawford Street', 'Congress Street', [187, -125]], ['Congress Street', 'Austin Street', [22, -240]], ['Austin Street', 'Franklin Street', [77, -323]], ['Franklin Street', 'Travis Street', [-342, -613]]] },
  circuit: { name: 'Downtown Circuit', laps: 3, open: false, start: [-407, -158],
    via: [['Fannin Street', 'Lamar Street', [-691, 257]], ['Lamar Street', 'La Branch Street', [-358, 488]], ['La Branch Street', 'McKinney Street', [-301, 404]], ['McKinney Street', 'Avenida de Las Americas', [-28, 477]], ['Avenida de Las Americas', 'Texas Avenue', [142, 218]], ['Texas Avenue', 'Crawford Street', [12, 129]], ['Crawford Street', 'Preston Street', [131, -42]], ['Preston Street', 'Caroline Street', [-120, -214]], ['Caroline Street', 'Franklin Street', [-6, -381]], ['Franklin Street', 'San Jacinto Street', [-88, -437]], ['San Jacinto Street', 'Preston Street', [-203, -273]], ['Preston Street', 'Fannin Street', [-284, -331]]] },
  dallas: { name: 'Dallas Street Circuit', laps: 3, open: false, start: [-542, 481],
    via: [['Caroline Street', 'Capitol Street', [-295, 40]], ['Capitol Street', 'Main Street', [-541, -129]], ['Main Street', 'Walker Street', [-656, 37]], ['Walker Street', 'Fannin Street', [-577, 92]], ['Fannin Street', 'Dallas Street', [-748, 340]], ['Dallas Street', 'Caroline Street', [-580, 455]]] },
  eado: { name: 'EaDo Circuit', laps: 3, open: false, start: [-17, -7],
    via: [['La Branch Street', 'Texas Avenue', [-73, 70]], ['Texas Avenue', 'Chartres Street', [347, 353]], ['Chartres Street', 'Ruiz Street', [693, -146]], ['Ruiz Street', 'Frontage Road', [610, -203]], ['Frontage Road', 'North Hamilton Street', [592, -183]], ['North Hamilton Street', 'Commerce Street', [549, -121]], ['Commerce Street', 'Jackson Street', [383, -234]], ['Jackson Street', 'Franklin Street', [329, -153]], ['Franklin Street', 'Austin Street', [77, -323]], ['Austin Street', 'Preston Street', [-37, -158]], ['Preston Street', 'La Branch Street', [46, -100]]] },
};
const DS = 2, GRID = 6;

// Shortest path over the street graph between consecutive named corners (a corner's [x, z] picks which crossing of the two streets).
function routePoints(base, via, open) {
  const nodes = [...base.junctions.values()], key = p => p.join();
  const corner = ([a, b], near) => nodes.filter(j => { const n = j.list.map(r => r.name); return n.includes(a) && n.includes(b); })
    .sort((p, q) => Math.hypot(p.p[0] - near[0], p.p[1] - near[1]) - Math.hypot(q.p[0] - near[0], q.p[1] - near[1]))[0];
  const path = (from, to) => {
    const dist = new Map([[key(from.p), 0]]), prev = new Map(), todo = [[0, from.p]];
    while (todo.length) {
      todo.sort((a, b) => a[0] - b[0]); const [d, p] = todo.shift(), k = key(p);
      if (k === key(to.p)) break; if (d > dist.get(k)) continue;
      for (const r of base.junctions.get(k).list) {
        const q = key(r.a) === k ? r.b : r.a, nd = d + r.len;
        if (nd < (dist.get(key(q)) ?? Infinity)) { dist.set(key(q), nd); prev.set(key(q), p); todo.push([nd, q]); }
      }
    }
    const out = [to.p]; let k = key(to.p);
    while (prev.has(k)) { const p = prev.get(k); out.unshift(p); k = key(p); }
    if (key(out[0]) !== key(from.p)) throw new Error('No street route ' + from.p + ' -> ' + to.p);
    return out;
  };
  const js = []; let near = nodes[0].p;
  for (const v of via) { const j = corner(v, v[2] || (js.length ? js[js.length - 1].p : near)); if (!j) throw new Error('No corner ' + v.join(' x ')); js.push(j); near = j.p; }
  if (!open) js.push(js[0]);
  const pts = [];
  for (let i = 1; i < js.length; i++) pts.push(...path(js[i - 1], js[i]).slice(i > 1 ? 1 : 0));
  if (!open) pts.pop();
  return { pts, corners: js };
}

function resample(pts, open) {
  const loop = open ? pts : pts.concat([pts[0]]), out = [];
  let s = 0;
  for (let i = 1; i < loop.length; i++) {
    const [ax, az] = loop[i - 1], [bx, bz] = loop[i], l = Math.hypot(bx - ax, bz - az);
    for (let t = out.length ? (out.length * DS - s) : 0; t < l; t += DS) out.push({ x: ax + (bx - ax) * t / l, z: az + (bz - az) * t / l });
    s += l;
  }
  if (open) out.push({ x: loop[loop.length - 1][0], z: loop[loop.length - 1][1] });
  return out;
}

export function createCityRace(base, kind) {
  const R = RACES[kind], open = R.open, { pts, corners } = routePoints(base, R.via, open);
  let cl = resample(pts, open);
  // Circuit: the start line goes where Gus drew it (R.start), else 120 m down the first straight so the grid isn't in a corner.
  if (!open) {
    const k = R.start ? cl.reduce((b, p, i) => Math.hypot(p.x - R.start[0], p.z - R.start[1]) < Math.hypot(cl[b].x - R.start[0], cl[b].z - R.start[1]) ? i : b, 0) : Math.round(120 / DS);
    cl = cl.slice(k).concat(cl.slice(0, k));
  }
  const N = cl.length, at = i => cl[open ? Math.max(0, Math.min(N - 1, i)) : ((i % N) + N) % N];
  cl.forEach((p, i) => {
    const a = at(i - 1), b = at(i + 1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    Object.assign(p, { y: 0, dirX: (b.x - a.x) / l, dirZ: (b.z - a.z) / l, s: i * DS, w: base.nearest(p.x, p.z).r.w });
  });
  const L = open ? (N - 1) * DS : N * DS, laps = R.laps;
  // AI racing line: the route smoothed into arcs, with a speed limit from its curvature.
  const line = cl.map(p => ({ x: p.x, z: p.z }));
  for (let pass = 0; pass < 8; pass++) {
    const copy = line.map(p => ({ ...p }));
    for (let i = 0; i < N; i++) { if (open && (i < 3 || i > N - 4)) continue; let x = 0, z = 0; for (let k = -3; k <= 3; k++) { const q = copy[open ? i + k : ((i + k) % N + N) % N]; x += q.x; z += q.z; } line[i].x = x / 7; line[i].z = z / 7; }
  }
  // Lateral room at each point: how far left/right of the line a car (half width 1.05 m) stays on real road.
  // Where the smoothed line itself leaves the road, fall back to the street centre there.
  const latLo = [], latHi = [];
  for (let i = 0; i < N; i++) {
    const c = cl[i], room = () => { let lo = null, hi = null; for (let l = -c.w / 2; l <= c.w / 2; l += .25) {
      if (base.nearest(line[i].x + c.dirZ * l, line[i].z - c.dirX * l, true).edge < -1.05) { lo ??= l; hi = l; } } return [lo, hi]; };
    let [lo, hi] = room(); if (lo == null || base.nearest(line[i].x, line[i].z, true).edge > -1.05) { line[i] = { x: c.x, z: c.z }; [lo, hi] = room(); }
    latLo[i] = lo ?? -.5; latHi[i] = hi ?? .5;
  }
  const lineAt = i => line[open ? Math.max(0, Math.min(N - 1, i)) : ((i % N) + N) % N];
  const curv = line.map((_, i) => {
    const a = lineAt(i - 3), b = lineAt(i), c = lineAt(i + 3), h1 = Math.atan2(b.x - a.x, b.z - a.z), h2 = Math.atan2(c.x - b.x, c.z - b.z);
    return Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)) / (6 * DS);
  });

  // Spatial hash over the route for nearest().
  const cell = 24, grid = new Map(), gk = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
  cl.forEach((p, i) => { for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) { const k = gk(p.x + dx * cell, p.z + dz * cell); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  function nearest(x, z) {
    let best = Infinity, bi = 0, bt = 0;
    for (const i of grid.get(gk(x, z)) || cl.keys()) {
      const a = cl[i], b = at(i + 1); if (open && i === N - 1) continue;
      const ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / l2));
      const d = (x - a.x - ex * t) ** 2 + (z - a.z - ez * t) ** 2; if (d < best) { best = d; bi = i; bt = t; }
    }
    const a = cl[bi], b = at(bi + 1);
    return { i: bi, s: a.s + bt * DS, dist: Math.sqrt(best), sx: a.x + (b.x - a.x) * bt, sz: a.z + (b.z - a.z) * bt, w: a.w };
  }
  // Cumulative distance: laps keep adding up, so lap 3 of 3 finishes at 3 L.
  function advance(prev, n) {
    if (open) return Math.abs(n.s - prev) < 40 ? Math.max(prev - 40, n.s) : prev;
    const s = n.s + Math.round((prev - n.s) / L) * L;
    return Math.abs(s - prev) < 40 ? Math.max(-40, s) : prev;
  }
  // Keep the car on the race streets: the road plus most of the sidewalk.
  const limit = n => n.w / 2 + 2.2;
  function contain(car) {
    const n = nearest(car.pos.x, car.pos.z), lim = limit(n);
    if (n.dist > lim) {
      const nx = (car.pos.x - n.sx) / n.dist, nz = (car.pos.z - n.sz) / n.dist;
      car.pos.x = n.sx + nx * lim; car.pos.z = n.sz + nz * lim;
      const out = car.vel.x * nx + car.vel.z * nz;
      if (out > 0) { car.vel.x -= 1.2 * out * nx; car.vel.z -= 1.2 * out * nz; car.angVel.y *= .7; }
    }
  }
  // Grid: two columns behind the start line, 8 m per row. Slot 5 (last) is the player's.
  const s0 = open ? 34 : 0;
  function slot(k) {
    const s = s0 - 10 - Math.floor(k / 2) * 8, i = Math.round((open ? s : (s + L)) / DS), p = at(i), lat = (k % 2 ? -1 : 1) * Math.min(2.6, p.w / 4);
    return { s, lat, x: p.x + p.dirZ * lat, z: p.z - p.dirX * lat, heading: Math.atan2(p.dirX, p.dirZ) };
  }
  const me = slot(GRID - 1);
  const finishS = open ? L - 20 : laps * L;
  const checkpoints = open ? [.35, .7, 1].map(t => ({ ...cl[Math.round(t * (N - 1) - (t === 1 ? 10 : 0))], s: t === 1 ? finishS : t * L, finish: t === 1 }))
    : Array.from({ length: laps * 2 }, (_, k) => ({ ...cl[Math.round(((k + 1) % 2 ? .5 : 0) * N) % N], s: (k + 1) * L / 2, finish: k === laps * 2 - 1 }));
  return {
    id: 'houston-' + kind, name: R.name, race: kind, laps, open, lapLength: L, base, centerline: cl, finishS, halfWidth: 7, obstacles: [], checkpoints,
    start: { pos: { x: me.x, y: .63, z: me.z }, heading: me.heading }, slot, nearest, advance, contain, limit, heightAt: () => 0, surfaceAt: () => 'tarmac',
    // The circuit grid sits just behind the line: count it as negative distance, not most of a lap.
    progressAt: (x, z) => { const s = nearest(x, z).s; return !open && s > L / 2 ? s - L : s; }, line, latLo, latHi, curv, lineAt, corners, startS: s0,
  };
}

// Barriers across every side street that meets the route, plus chequered start and finish lines.
export function buildRaceDecor(THREE, track) { // three.js passed in so the route code also runs in Node tests
  const g = new THREE.Group(), base = track.base, onRoute = new Set(), bars = [];
  for (let i = 0; i < track.centerline.length; i++) { const p = track.centerline[i]; onRoute.add(base.nearest(p.x, p.z).r); }
  for (const j of base.junctions.values()) {
    if (j.list.length < 2 || track.nearest(j.p[0], j.p[1]).dist > 3) continue;
    const routeW = Math.max(...j.list.filter(r => onRoute.has(r)).map(r => r.w), 8);
    for (const r of j.list) {
      if (onRoute.has(r)) continue;
      const out = r.a.join() === j.p.join() ? 1 : -1, w = r.w + 1;
      // At a skew junction the inner end of a board can still cut the corner.
      // Slide it down the blocked street until its whole width clears the race.
      for (let d = routeW / 2 + 2.8; d <= r.len - 2; d += .25) {
        const x = j.p[0] + r.dx * out * d, z = j.p[1] + r.dz * out * d;
        let clear = true;
        for (let k = -10; k <= 10; k++) {
          const n = track.nearest(x + r.dz * w * k / 20, z - r.dx * w * k / 20);
          if (n.dist < track.limit(n) + .15) { clear = false; break; }
        }
        if (!clear) continue;
        bars.push({ x, z, ang: Math.atan2(r.dx, r.dz), w, street: r });
        break;
      }
    }
  }
  const board = new THREE.BoxGeometry(1, 1, 1), orange = new THREE.MeshBasicMaterial({ color: 0xff6a1a }), white = new THREE.MeshBasicMaterial({ color: 0xf4efe6 });
  const A = new THREE.InstancedMesh(board, orange, bars.length * 2 || 1), B = new THREE.InstancedMesh(board, white, bars.length || 1), o = new THREE.Object3D();
  bars.forEach((b, k) => {
    o.rotation.set(0, b.ang, 0);
    for (const [y, h, m, idx] of [[.55, .32, A, k * 2], [.98, .32, A, k * 2 + 1], [.77, .12, B, k]]) { o.position.set(b.x, y, b.z); o.scale.set(b.w, h, .22); o.updateMatrix(); m.setMatrixAt(idx, o.matrix); }
  });
  A.userData.barriers = B.userData.barriers = bars;
  A.count = bars.length * 2; B.count = bars.length; g.add(A, B);
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8; const c = cv.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; c.fillRect(x * 4, y * 4, 4, 4); }
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const lineAt = s => { const n = track.centerline, i = Math.round(s / DS) % n.length, p = n[i]; const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, 1.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(p.dirX, p.dirZ)); m.position.set(p.x, .06, p.z); g.add(m); }; // plane width runs across the road
  lineAt(track.startS); if (track.open) lineAt(track.finishS);
  g.visible = false; return { group: g, barriers: bars.length };
}

// ---- AI opponents (Apex GT stepAI, on the route instead of a track spline) ----
const NAMES = ['Rosa', 'Theo', 'Kaito', 'Marisol', 'Dmitri', 'Nadia', 'Luca', 'Imani'];
// Pace of a quick human, not of the physics limit: ~0.85 g in corners, gentler acceleration and top speed.
const PERF = { gt: { vmax: 48, acc: 4.6, lat: 8.2 }, c5: { vmax: 53, acc: 5, lat: 8 }, m4: { vmax: 55, acc: 5.3, lat: 8.8 } };
// Race AI: real cars on the same physics as the player, steered by a computer driver (pure pursuit on the racing line,
// a speed plan from the corner radius, gentle lane changes to pass). Contact is car against car, so pushing a rival
// shoves its body, it doesn't teleport. The same driver can later chase the player (cops).
const AI_LAT = .68, AI_BRAKE = 6.5; // AI plans corners at 68% of its grip and brakes at 6.5 m/s2, so it arrives slow enough to hold the line
const AI_INPUT = { mode: 'houston', style: 'realistic', handling: 'grip', gamepad: true, assists: { tcs: true, stability: true, abs: true } };
export function createAI(track, cars, makeView) {
  const N = track.centerline.length, open = track.open, R = 1.05; // two circles of radius R per car, 1.15 m ahead and behind the centre
  const wrap = i => open ? Math.max(0, Math.min(N - 1, i)) : ((i % N) + N) % N;
  const ais = cars.map((id, k) => {
    const p = PERF[id] || PERF.gt, sl = track.slot(k), skill = .9 + .05 * ((k * 37) % 10) / 10;
    // Corner speed: grip limit, and no faster than the steering lock (which shrinks with speed) can turn that radius.
    const lockV = c => { let u = p.vmax; while (u > 4 && Math.tan(steerLock(u)) / 2.7 < Math.abs(c) * 1.15) u -= .5; return u; };
    const v = track.curv.map(c => Math.min(p.vmax, lockV(c), Math.sqrt(AI_LAT * p.lat / Math.max(Math.abs(c), 1e-4))));
    const back = () => { for (let i = open ? N - 2 : N - 1; i >= 0; i--) { const b = open ? i + 1 : (i + 1) % N; v[i] = Math.min(v[i], Math.sqrt(v[b] ** 2 + 2 * AI_BRAKE * DS)); } };
    back(); if (!open) back();
    const car = createCar(CARS[id], { pos: { x: sl.x, y: .63, z: sl.z }, heading: sl.heading });
    return { id, name: NAMES[k % NAMES.length], view: makeView(id), car, s: sl.s, lat: sl.lat, lane: sl.lat, v: 0, prof: v, p, skill, fin: null, stuck: 0, laneT: 0 };
  });
  const fwd = c => { const q = c.quat; return [2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)]; };
  const lineP = (i, lat) => { const c = track.centerline[wrap(i)], l = track.lineAt(wrap(i)); return [l.x + c.dirZ * lat, l.z - c.dirX * lat]; };
  function drive(a, dt, mode, others, playerS) {
    const c = a.car, n = track.nearest(c.pos.x, c.pos.z), sp = Math.hypot(c.vel.x, c.vel.z), [fx, fz] = fwd(c);
    a.s = track.advance(a.s, n); a.v = sp; a.lat = (c.pos.x - n.sx) * track.centerline[n.i].dirZ - (c.pos.z - n.sz) * track.centerline[n.i].dirX;
    if (mode === 'count' || (a.fin != null && open)) return { ...AI_INPUT, throttle: 0, brake: 0, handbrake: true, steer: 0 }; // brake at rest would reverse
    // Lane: stay on the line; pull out to pass a slower car just ahead, back in when clear. Only re-decide every 0.4 s.
    a.laneT -= dt;
    if (a.laneT <= 0) {
      a.laneT = .4; let lane = 0;
      for (const o of others) { if (o === a) continue; const d = o.s - a.s; if (d > 2 && d < 22 && Math.abs(o.lat - a.lat) < 2.4 && o.v < sp + 1.5) lane = o.lat > 0 ? -3.2 : 3.2; }
      a.lane = Math.max(track.latLo[n.i] + 1, Math.min(track.latHi[n.i] - 1, lane));
    }
    const look = 5 + .42 * sp, i = n.i + Math.round(look / DS), [tx, tz] = lineP(i, a.lane), dx = tx - c.pos.x, dz = tz - c.pos.z;
    const alpha = Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz); // target bearing, + = to the left
    const wheel = Math.atan(2 * 2.7 * Math.sin(alpha) / Math.max(look, 1)); // pure pursuit steer angle
    const steer = Math.max(-1, Math.min(1, -wheel / Math.max(.12, steerLock(sp)) + .08 * c.angVel.y)); // yaw damping: + angVel.y is a left turn, left steer is negative
    // Speed: the plan a little way ahead, rubber-banded gently toward the player, slowed if a car is right in front.
    let plan = Infinity; for (let k = 1, end = Math.round((sp * .5 + 6) / DS); k <= end; k++) plan = Math.min(plan, a.prof[wrap(n.i + k)]);
    let tg = plan * a.skill * Math.max(.92, Math.min(1.06, 1 + (playerS - a.s) / 400 * .06));
    if (a.fin != null) tg *= .6;
    for (const o of others) { if (o === a) continue; const d = o.s - a.s, dl = Math.abs(o.lat - a.lat);
      if (d > 0 && d < 9 && dl < 2) tg = Math.min(tg, o.v - .5);                                        // tuck in behind
      else if (d > 0 && d < 5 && dl < 3.2 && Math.abs(track.curv[wrap(n.i + 8)]) > .02) tg = Math.min(tg, o.v - 1); } // corner ahead: the car half a length back gives way
    const err = tg - sp;
    return { ...AI_INPUT, throttle: err > 0 ? Math.min(1, .35 + err * .35) : 0, brake: err < -.8 ? Math.min(1, -err * .3) : 0, steer };
  }
  // Car against car: push the two circles apart and trade the closing speed (a soft, mostly inelastic bump).
  function bump(A, B, mA, mB) {
    const [ax, az] = fwd(A), [bx, bz] = fwd(B);
    for (const ka of [-1.15, 1.15]) for (const kb of [-1.15, 1.15]) {
      const px = A.pos.x + ax * ka, pz = A.pos.z + az * ka, qx = B.pos.x + bx * kb, qz = B.pos.z + bz * kb, dx = qx - px, dz = qz - pz, d = Math.hypot(dx, dz);
      if (d >= 2 * R || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d, over = 2 * R - d, wa = mB / (mA + mB), wb = mA / (mA + mB);
      A.pos.x -= nx * over * wa; A.pos.z -= nz * over * wa; B.pos.x += nx * over * wb; B.pos.z += nz * over * wb;
      const vn = (B.vel.x - A.vel.x) * nx + (B.vel.z - A.vel.z) * nz;
      if (vn < 0) { const j = -1.2 * vn; A.vel.x -= nx * j * wa; A.vel.z -= nz * j * wa; B.vel.x += nx * j * wb; B.vel.z += nz * j * wb; A.angVel.y *= .85; B.angVel.y *= .85; }
      return 1;
    }
    return 0;
  }
  const ghost = new Map();
  function step(dt, mode, pl, playerS, raceT) {
    for (const a of ais) {
      const inp = drive(a, dt, mode, ais, playerS);
      stepCar(a.car, inp, track, dt); track.contain(a.car);
      if (!Number.isFinite(a.car.pos.x + a.car.vel.x)) resetCar(a.car, track);
      // Stuck (wall, spun round): after 3 s, put it back on the line facing the right way.
      const [fx, fz] = fwd(a.car), c = track.centerline[track.nearest(a.car.pos.x, a.car.pos.z).i];
      const queued = ais.some(o => o !== a && o.s - a.s > 0 && o.s - a.s < 12); // waiting behind a car is not stuck
      a.stuck = mode === 'race' && a.fin == null && ((a.v < 1.5 && !queued) || fx * c.dirX + fz * c.dirZ < -.2) ? a.stuck + dt : 0;
      if (a.stuck > 3) { resetCar(a.car, track); a.stuck = 0; }
      if (a.fin == null && a.s >= track.finishS) a.fin = raceT;
    }
    // Two AI cars locked together for over a second (wedged in a corner) stop colliding with each other for 2 s, like a real game's ghosting.
    for (let x = 0; x < ais.length; x++) for (let y = x + 1; y < ais.length; y++) {
      const key = x * 8 + y, g = ghost.get(key) || { t: 0, off: 0 };
      if (g.off > 0) { g.off -= dt; ghost.set(key, g); continue; }
      const hit = bump(ais[x].car, ais[y].car, CARS[ais[x].id].mass || 1500, CARS[ais[y].id].mass || 1500);
      g.t = hit && ais[x].v + ais[y].v < 8 ? g.t + dt : 0; if (g.t > 1) { g.t = 0; g.off = 2; } ghost.set(key, g);
    }
  }
  function render(applyPose) { for (const a of ais) applyPose(a.view, a.car.pos, a.car.quat, a.car); }
  function collide(car) { let hit = 0; for (const a of ais) hit |= bump(car, a.car, car.spec.mass || 1500, CARS[a.id].mass || 1500); return hit; }
  function standings(playerS, playerFin, name) {
    return [{ name, me: true, fin: playerFin, s: playerS }].concat(ais.map(a => ({ name: a.name, fin: a.fin, s: a.s, id: a.id })))
      .sort((a, b) => (a.fin != null && b.fin != null) ? a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.s - a.s);
  }
  return { ais, step, render, collide, standings, lateral(x, z) { const n = track.nearest(x, z), c = track.centerline[n.i]; return (x - n.sx) * c.dirZ - (z - n.sz) * c.dirX; } };
}
