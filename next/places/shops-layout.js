// The career's buildings in Houston: where they stand and where you stop in front of them. Plain JS, metres, map frame (x east, z south).
// In each building's own frame u runs along the front and v goes into the building, so v < 0 is the forecourt.
const frame = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return { a, at: (u, v) => [x + c * u + s * v, z + s * u - c * v], local: (X, Z) => [(X - x) * c + (Z - z) * s, (X - x) * s - (Z - z) * c] }; };
const facing = (x, z, nx, nz) => frame(x, z, Math.atan2(nx, -nz)); // n points into the lot, away from the street

// Both lots are empty in the map data (checked against buildings, streets and water). Names are invented.
export const dealer = { ...facing(111.4, 215.8, -.565, .825), id: 'dealer', name: 'Dusk Motors', action: 'Enter dealership', w: 30, d: 18, h: 7.4, front: 9 };
export const parts = { ...facing(403.1, -203.1, -.57, .821), id: 'parts', name: 'Dusk Performance', action: 'Enter parts shop', w: 24, d: 16, h: 6.2, front: 9 };
export const built = [dealer, parts];
const rect = (b, u, v, w, d) => [b.at(u, v), b.at(u + w, v), b.at(u + w, v + d), b.at(u, v + d)];

export const footprints = built.map(b => [rect(b, -b.w / 2, 0, b.w, b.d), b.h, 'custom', b.name]);
export const posts = [rect(dealer, dealer.w / 2 - 1.37, -7.77, .34, .34), rect(parts, -parts.w / 2 + 1.24, -1.56, .72, .72)]; // the pole sign, and the tyres by the door
// Concrete you can drive on, from the street to the doors. Kept free of trees and poles.
const apron = (b, x, z, more) => { const [u, v] = b.local(x, z); return Math.abs(u) < b.w / 2 + more && v > -b.front - 1 - more && v < more; };
export const onApron = (x, z) => built.some(b => apron(b, x, z, 0));
export const keepClear = (x, z) => built.some(b => { const [u, v] = b.local(x, z); return Math.abs(u) < b.w / 2 + 3 && v > -b.front - 3 && v < b.d + 2; });

// Where you stop. The garage is Gus the Barber, whose building was here already.
export function shopSpots(gus) {
  const [gx, gz] = gus.at(-7, -5.6);
  return [
    { id: 'garage', name: 'Garage at Gus the Barber', label: 'Enter garage', x: gx, z: gz },
    ...built.map(b => { const [x, z] = b.at(0, -5.4); return { id: b.id, name: b.name, label: b.action, x, z }; }),
  ].map(s => ({ ...s, shop: true, color: { garage: '#ffb35c', dealer: '#7fd0ff', parts: '#ff7d5c' }[s.id] }));
}
