// Nitrous: while the button is held and there is some left, the engine makes more torque. It drives the car through its own spec, so the
// driving model itself knows nothing about it. No three.js here.
export function createNitrous(car) {
  const plain = car.spec, N = plain.nitrous; if (!N) return null;
  const pushed = { ...plain, torque: plain.torque * (1 + N.push) };
  let left = N.tank, empty = false; // empty: ran dry, wait for a quarter tank before it works again, so it doesn't stutter
  const n = {
    active: false, get share() { return left / N.tank; },
    update(dt, want, throttle) {
      n.active = want && !empty && left > 0 && throttle > .3 && car.gear > 0;
      if (n.active) { left = Math.max(0, left - dt); if (!left) empty = true; } else { left = Math.min(N.tank, left + N.tank / N.refill * dt); if (left > N.tank * .25) empty = false; }
      car.spec = n.active ? pushed : plain;
    },
  };
  return n;
}
