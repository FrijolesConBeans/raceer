import { MARK } from './street.js';
import { pin, patrolPin, shopPin } from './bigmap.js';
// The small map: the route (or the streets round you) turning with the car. Drawn from the place's own centre line.
export function createMap(cv) {
  const c = cv.getContext('2d'), R = 92; let paths = [], loop = null, place = null, marks = []; cv.width = cv.height = R * 4;
  const line = (list, w, color) => { c.lineWidth = w; c.strokeStyle = color; c.beginPath(); for (const p of list) { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); } c.stroke(); };
  // A chase needs as much room behind the car as ahead of it.
  function radar(pos, police, k) {
    const escaping = police.heat.away > 0;
    c.save();
    c.beginPath();
    c.arc(pos.x, pos.z, police.range, 0, 2 * Math.PI);
    c.fillStyle = escaping ? '#38dfa42e' : '#ff405437';
    c.fill();
    c.lineWidth = 3.6 / k;
    c.strokeStyle = '#10151baa';
    c.stroke();
    c.lineWidth = 1.9 / k;
    c.strokeStyle = escaping ? '#63ffbf' : '#ff6675';
    c.stroke();
    c.restore();
  }
  return {
    set(p, route) { place = p; cv.hidden = false; paths = p.roads ? p.roads.map(r => [...r.a, ...r.b]) : []; loop = route ? [p.centerline.flatMap((q, i) => i % 3 && i !== p.centerline.length - 1 ? [] : [q.x, q.z])] : null; marks = route ? [] : [...(p.spots || []), ...(p.shops || []), ...(p.traps || [])]; },
    clear() { cv.classList.remove('pursuit'); cv.hidden = true; },
    update(g) {
      if (!place) return;
      const expanded = !!g.police?.heat.level && !loop;
      cv.classList.toggle('pursuit', expanded);
      const offset = expanded ? 0 : R * .25;
      const { pos, quat: q } = g.pose, h = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), k = expanded ? .30 : place.roads ? .42 : .34; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
      c.save(); c.translate(R * 2, (R + offset) * 2); c.scale(2, 2); c.beginPath(); c.arc(0, -offset, R - 2, 0, 7); c.fillStyle = expanded ? '#10151be6' : '#10151bb0'; c.fill(); c.clip(); c.rotate(Math.PI + h); c.scale(k, k); c.translate(-pos.x, -pos.z); // up = the way the car points, +X = left
      c.lineCap = c.lineJoin = 'round'; if (paths.length) line(paths, expanded ? 11 : 9, expanded ? '#97a6b799' : '#8b93a077');
      const go = g.course?.line.length && !loop && [g.course.line.flatMap(p => [p.x, p.z])]; if (go) { line(go, 24, '#10151b'); line(go, 14, '#5fd4ea'); } if (loop) { line(loop, 26, '#10151b'); line(loop, 15, paths.length ? '#ffb35c' : '#f6ecd8'); }
      const dot = (x, z, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); }; for (const m of marks) if (!m.hidden && m.status !== 'locked') { if (m.shop) shopPin(c, m, 19, h); else if (m.trap) dot(m.x, m.z, 9, m.color); else dot(m.x, m.z, 15, MARK[m.status]?.color || '#ffb35c'); } if (loop) { const f = place.checkpoints.at(-1); dot(f.x ?? place.centerline[0].x, f.z ?? place.centerline[0].z, 13, '#d8381e'); }
      if (expanded) radar(pos, g.police, k);
      if (g.police) for (const u of g.police.units) patrolPin(c, u.car.pos.x, u.car.pos.z, expanded ? 17 : 13, u.pursuing);
      for (const r of g.rivals) if (r.pose) dot(r.pose.pos.x, r.pose.pos.z, 13, '#e0563c'); const f = g.friend?.puppet.state && g.friend.car.pos; if (f) dot(f.x, f.z, 15, '#5fd4ea'); c.restore();
      if (f) { const a = Math.PI + h, dx = (f.x - pos.x) * k, dz = (f.z - pos.z) * k, x = dx * Math.cos(a) - dz * Math.sin(a), y = dx * Math.sin(a) + dz * Math.cos(a) + offset, d = Math.hypot(x, y); if (d > R - 8) { c.save(); c.translate(R * 2, (R + offset) * 2); c.scale(2, 2); dot(x / d * (R - 9), y / d * (R - 9) - offset, 6, '#5fd4ea'); c.restore(); } } // too far for the map: their dot waits on the rim
      if (go) g.course.stops.slice(0, 3).reverse().forEach((s, i, all) => { const dx = (s.x - pos.x) * k, dz = (s.z - pos.z) * k, a = Math.PI + h, x = dx * Math.cos(a) - dz * Math.sin(a), y = dx * Math.sin(a) + dz * Math.cos(a) + offset, d = Math.hypot(x, y), f = Math.min(1, (R - 14) / d); if (f < 1 && i < all.length - 1) return; c.save(); c.translate(R * 2, (R + offset) * 2); c.scale(2, 2); pin(c, x * f, y * f - offset, 8, String(all.length - i)); c.restore(); }); // the next stop stays on the rim when it is far away
      c.translate(R * 2, (R + offset) * 2); c.scale(2, 2); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3.5); c.lineTo(-6, 7); c.closePath();
      if (expanded) { c.strokeStyle = '#10151b'; c.lineWidth = 3; c.stroke(); }
      c.fill();
    },
  };
}
