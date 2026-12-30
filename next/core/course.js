// A plotted course: stops you place on the map, joined by the shortest way along the streets. No screens here.
// Streets may be driven both ways, since there is no traffic. The course shrinks as you drive it and finds a new way if you leave it.
const key = p => p[0] + ',' + p[1], NEAR = 16, LOST = 45;

export function createCourse(roads) {
  const nodes = new Map(), node = p => { const k = key(p); let n = nodes.get(k); if (!n) nodes.set(k, n = { p, out: [] }); return n; };
  for (const r of roads) { const a = node(r.a), b = node(r.b); a.out.push({ to: b, r }); b.out.push({ to: a, r }); }
  // The nearest point on any street.
  function snap(x, z) { let best = null, d = Infinity, bx, bz, bu; for (const r of roads) { const u = Math.min(r.len, Math.max(0, (x - r.a[0]) * r.dx + (z - r.a[1]) * r.dz)), X = r.a[0] + r.dx * u, Z = r.a[1] + r.dz * u, q = Math.hypot(x - X, z - Z); if (q < d) { d = q; best = r; bx = X; bz = Z; bu = u; } } return best && { x: bx, z: bz, r: best, u: bu }; }
  // The shortest way between two snapped points: a list of { x, z, name }, name = the street that leads to that point.
  function way(from, to) {
    const end = { x: to.x, z: to.z, name: to.r.name }; if (from.r === to.r) return [end];
    const goal = { p: [to.x, to.z] }, best = new Map(), open = [], left = n => Math.hypot(n.p[0] - to.x, n.p[1] - to.z), add = (n, g, back, name) => { const old = best.get(n); if (old && old.g <= g) return; const e = { n, g, f: g + left(n), back, name }; best.set(n, e); let i = open.length; open.push(e); while (i) { const j = i - 1 >> 1; if (open[j].f <= e.f) break; open[i] = open[j]; i = j; } open[i] = e; };
    const pop = () => { const top = open[0], e = open.pop(); if (open.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= open.length) break; if (open[j + 1]?.f < open[j].f) j++; if (open[j].f >= e.f) break; open[i] = open[j]; i = j; } open[i] = e; } return top; };
    add(node(from.r.a), from.u, null, from.r.name); add(node(from.r.b), from.r.len - from.u, null, from.r.name); const A = node(to.r.a), B = node(to.r.b);
    while (open.length) { const e = pop(); if (best.get(e.n) !== e) continue; if (e.n === goal) { const list = [end]; for (let b = e.back; b; b = b.back) list.unshift({ x: b.n.p[0], z: b.n.p[1], name: b.name }); return list; }
      if (e.n === A) add(goal, e.g + to.u, e, to.r.name); if (e.n === B) add(goal, e.g + to.r.len - to.u, e, to.r.name); for (const { to: n, r } of e.n.out) add(n, e.g + r.len, e, r.name); }
    return [end];
  }
  let here = null, wait = 0, legs = [];
  const C = {
    stops: [], line: [], length: 0, version: 0, snap, way, // line: from the car to the last stop, { x, z, name }
    add(x, z) { const s = snap(x, z); C.stops.push(s); plan(); return s; }, undo() { C.stops.pop(); plan(); }, clear() { C.stops.length = 0; plan(); },
    from(x, z) { here = { x, z }; plan(); }, // where the car is now
    // Call while driving. Returns 'stop' when a stop is reached, 'done' at the last one.
    update(dt, x, z) {
      here = { x, z }; if (!C.stops.length) return null; const s = C.stops[0]; let got = null; wait -= dt;
      if (Math.hypot(s.x - x, s.z - z) < NEAR) { C.stops.shift(); legs.shift(); got = C.stops.length ? 'stop' : 'done'; join(); if (got === 'done') return got; }
      // cut off what is behind: the nearest piece of the next 300 m
      let at = 0, d = Infinity, X = x, Z = z, run = 0; for (let i = 0; i + 1 < C.line.length && run < 300; i++) { const a = C.line[i], b = C.line[i + 1], ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez) || 1e-6, u = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / (L * L))), q = Math.hypot(x - a.x - ex * u, z - a.z - ez * u); if (q < d - .01) { d = q; at = i; X = a.x + ex * u; Z = a.z + ez * u; } run += L; }
      if (d > LOST) { if (wait <= 0) { plan(); wait = 1; } } else { let drop = at; while (drop-- > 0) { C.line.splice(1, 1); legs[0]?.length > 1 && legs[0].shift(); } C.line[0] = { x: X, z: Z, name: C.line[1]?.name }; measure(); }
      return got;
    },
    // The next real turn: { side: 'left' | 'right', name, dist }, or null when it is straight on to the stop.
    turn() {
      let dist = 0; const L = C.line, to = C.stops[0]; for (let i = 0; i + 2 < L.length; i++) { const a = L[i], b = L[i + 1], c = L[i + 2]; dist += Math.hypot(b.x - a.x, b.z - a.z); if (to && Math.hypot(b.x - to.x, b.z - to.z) < .5) return null; if (Math.hypot(b.x - a.x, b.z - a.z) < .5) continue;
        const k = i + 2, cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), dot = (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z), bend = Math.abs(Math.atan2(cross, dot)); if (bend > .6 && bend < 2.9) return { side: cross > 0 ? 'right' : 'left', name: L[k].name, dist }; }
      return null;
    },
    next() { let d = 0; const s = C.stops[0]; if (!s) return 0; for (let i = 1; i < C.line.length; i++) { d += Math.hypot(C.line[i].x - C.line[i - 1].x, C.line[i].z - C.line[i - 1].z); if (Math.hypot(C.line[i].x - s.x, C.line[i].z - s.z) < .5) break; } return d; }, // metres to the next stop
  };
  function measure() { C.length = 0; for (let i = 1; i < C.line.length; i++) C.length += Math.hypot(C.line[i].x - C.line[i - 1].x, C.line[i].z - C.line[i - 1].z); }
  function join() { const start = here && snap(here.x, here.z); C.line = C.stops.length && start ? [{ x: start.x, z: start.z, name: start.r.name }, ...legs.flat()] : []; measure(); }
  function plan() { C.version++; let at = here && snap(here.x, here.z); legs = at ? C.stops.map(s => { const w = way(at, s); at = s; return w; }) : []; join(); }
  return C;
}

// The first part of a plotted course as a road race/line.js understands: a point every 2 m with the width of the street there.
export function coursePlace(points, city, reach = 1400) {
  const P = []; let left = 0, run = 0, all = true;
  for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i], len = Math.hypot(b.x - a.x, b.z - a.z); if (len < .01) continue; if (run > reach) { all = false; break; } const w = city.nearest((a.x + b.x) / 2, (a.z + b.z) / 2).r.w / 2; let d = left; for (; d < len; d += 2) P.push({ x: a.x + (b.x - a.x) * d / len, z: a.z + (b.z - a.z) * d / len, halfWidth: w }); left = d - len; run += len; }
  return { all, place: P.length < 12 ? null : { centerline: P, halfWidth: 5, flat: true, heightAt: city.heightAt, surfaceAt: city.surfaceAt, onRoad: (x, z, room) => city.nearest(x, z).edge < -room, nearest: (x, z) => { const n = city.nearest(x, z); return { y: city.roadHeight?.(n.r, x, z) || 0 }; } } };
}
