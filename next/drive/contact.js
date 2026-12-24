// Cars against solid things and each other, seen from above. Pure JS. Every function returns how hard it hit in m/s (0 = no hit).
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const headingOf = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
const frame = car => { const h = headingOf(car.quat); return { s: Math.sin(h), c: Math.cos(h), L: car.spec.dims[0] / 2, W: car.spec.dims[1] / 2 }; };
export function corners(car) { // the car's outline, with the middle of each side so thin things can't slip in between
  const { s, c, L, W } = frame(car), out = []; for (const [l, f] of [[W, L], [W, -L], [-W, L], [-W, -L], [W, 0], [-W, 0], [0, L], [0, -L]]) out.push([car.pos.x + l * c + f * s, car.pos.z - l * s + f * c]); return out;
}
// Push the car out along (nx, nz) at the point (x, z), with a bounce, a scrape and a turn.
export function push(car, x, z, nx, nz, depth, bounce = .22, rub = .3) {
  car.pos.x += nx * depth; car.pos.z += nz * depth;
  const rx = x - car.pos.x, rz = z - car.pos.z, vx = car.vel.x + car.angVel.y * rz, vz = car.vel.z - car.angVel.y * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
  const { mass: m, Iyy: I } = car.spec, tx = -nz, tz = nx, arm = (ax, az) => rz * ax - rx * az, mass = (ax, az) => 1 / (1 / m + arm(ax, az) ** 2 / I);
  const j = -(1 + bounce) * vn * mass(nx, nz), f = clamp(-(vx * tx + vz * tz) * mass(tx, tz), -rub * j, rub * j), X = nx * j + tx * f, Z = nz * j + tz * f;
  car.vel.x += X / m; car.vel.z += Z / m; car.angVel.y += arm(X, Z) / I; return -vn;
}
export function hitCircle(car, x, z, r) { // a tree, rock or post
  const dx = x - car.pos.x, dz = z - car.pos.z; if (dx * dx + dz * dz > (r + 3.2) ** 2) return 0;
  const { s, c, L, W } = frame(car), l = dx * c - dz * s, f = dx * s + dz * c, pl = clamp(l, -W, W), pf = clamp(f, -L, L); let nl = pl - l, nf = pf - f, d = Math.hypot(nl, nf), depth = r - d;
  if (depth <= 0) return 0;
  if (d < 1e-4) { if (W - Math.abs(l) < L - Math.abs(f)) { nl = -Math.sign(l || 1); nf = 0; depth = r + W - Math.abs(l); } else { nl = 0; nf = -Math.sign(f || 1); depth = r + L - Math.abs(f); } d = 1; }
  nl /= d; nf /= d; return push(car, car.pos.x + pl * c + pf * s, car.pos.z - pl * s + pf * c, nl * c + nf * s, -nl * s + nf * c, depth);
}
export function hitWall(car, a, b, nx, nz, thick = 1.6) { // a wall from a to b, solid on the side away from (nx, nz)
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; let deep = 0, at = null;
  for (const [x, z] of corners(car)) { const t = ((x - a.x) * dx + (z - a.z) * dz) / L2, d = -((x - a.x) * nx + (z - a.z) * nz); if (t >= 0 && t <= 1 && d > deep && d < thick) { deep = d; at = [x, z]; } }
  return at ? push(car, at[0], at[1], nx, nz, deep, .12, .16) : 0;
}
