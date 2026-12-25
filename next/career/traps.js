// Speed traps of the Houston career: where they stand, which way the street runs, and the speeds that count, in mph (one, two, three stars).
// Each is near the middle of a long straight, so it works both ways. Three stars needs a fast car. None stands near the school on Milby.
export const TRAPS = [
  { id: 'sanjacinto', name: 'San Jacinto Street', x: -408.9, z: 27.4, dx: 0.565, dz: -0.825, w: 10.65, mph: [95, 125, 160] }, // 670 m run-up
  { id: 'canal', name: 'Canal Street', x: 1687.0, z: 448.2, dx: 0.823, dz: 0.568, w: 10.65, mph: [90, 125, 155] }, // 614 m run-up
  { id: 'texas', name: 'Texas Avenue', x: -279.4, z: -71.1, dx: 0.825, dz: 0.565, w: 13.9, mph: [90, 125, 160] }, // 622 m run-up
  { id: 'capitol', name: 'Capitol Street', x: -336.5, z: 11.5, dx: -0.823, dz: -0.567, w: 13.9, mph: [90, 120, 150] }, // 551 m run-up
  { id: 'fannin', name: 'Fannin Street', x: -493.5, z: -27.9, dx: -0.564, dz: 0.826, w: 13.9, mph: [85, 120, 150] }, // 522 m run-up
  { id: 'chartres', name: 'Chartres Street', x: 336.6, z: 368.0, dx: 0.564, dz: -0.826, w: 13.9, mph: [85, 120, 150] }, // 522 m run-up
  { id: 'rusk', name: 'Rusk Street', x: -226.4, z: 211.0, dx: 0.822, dz: 0.570, w: 10.65, mph: [85, 115, 140] }, // 452 m run-up
  { id: 'commerce', name: 'Commerce Street', x: 259.1, z: -322.0, dx: -0.827, dz: -0.562, w: 10.65, mph: [85, 115, 140] }, // 442 m run-up
  { id: 'preston', name: 'Preston Street', x: -423.1, z: -425.4, dx: 0.775, dz: 0.631, w: 10.65, mph: [85, 115, 140] }, // 445 m run-up
  { id: 'hamilton', name: 'Hamilton Street', x: 406.8, z: 87.3, dx: -0.563, dz: 0.826, w: 10.65, mph: [70, 95, 115] }, // 253 m run-up
];
// Paid once for each new star: cash and reputation.
export const TRAP_PAY = [[400, 15], [900, 30], [2000, 60]];

// Watches one car cross the traps. Returns { trap, mph } on the step it passes one.
export function createTraps(traps = TRAPS) {
  let last = null;
  return {
    reset() { last = null; },
    update(car) {
      const { x, z } = car.pos, now = traps.map(t => ({ along: (x - t.x) * t.dx + (z - t.z) * t.dz, side: Math.abs((x - t.x) * t.dz - (z - t.z) * t.dx) }));
      const i = last ? now.findIndex((n, k) => n.side < traps[k].w / 2 + 3 && Math.abs(n.along) < 8 && Math.sign(n.along) !== Math.sign(last[k].along) && Math.abs(last[k].along) < 8) : -1;
      last = now; return i < 0 ? null : { trap: traps[i], mph: Math.hypot(car.vel.x, car.vel.z) * 2.23694 };
    },
  };
}
