// How closed in the car is, from 0 (open country) to 1 (down in the underpass): how much of its own noise comes back. Plain numbers, no sound here.
const RAYS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * .7854), Math.sin(i * .7854)]);
export function spaceOf(place, p) {
  if (!p || !place) return 0; if (place.underpass && place.heightAt) { const y = place.heightAt(p.x, p.z, p.y); if (y < -1) return Math.min(1, .35 + -y / 5.2 * .65); }
  if (place.wallAt) { let near = 0; for (const [x, z] of RAYS) for (const [d, k] of [[9, .6], [15, .4]]) if (place.wallAt(p.x + x * d, p.z + z * d)) near += k; return Math.min(.42, near / RAYS.length * .5); }
  return { momiji: .10, akagi: .05 }[place.id] || .01; // trees give a little back, the desert nothing
}
