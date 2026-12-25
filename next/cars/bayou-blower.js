// The Bayou's supercharger: comes up through the hood with its belt, pulleys and a three-mouth scoop. In the Houston career it is there only
// with the Race engine fitted. All bare metal and black, so repainting the car never touches it.
import * as T from 'three';

export function buildBlower(lite) {
  const root = new T.Group(), turning = new T.Group(), M = {}, n = lite ? 14 : 28; root.name = 'Blower'; turning.name = 'Blower pulley';
  for (const [k, color, roughness, metalness] of [['steel', 0xc3c8ce, .2, .95], ['cast', 0x6d7278, .42, .85], ['dark', 0x0b0c0e, .6, .1], ['gloss', 0x101215, .22, .5], ['rubber', 0x141416, .85, 0], ['red', 0x9c1712, .35, .3]]) M[k] = new T.MeshStandardMaterial({ color, roughness, metalness });
  const add = (g, m, into = root) => { const o = new T.Mesh(g, M[m]); o.name = `${into.name} | ${m}`; into.add(o); return o; };
  const slab = (pts, depth, y, m, bevel = .012) => add(new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: lite ? 1 : 3 }).rotateX(-Math.PI / 2).translate(0, y, 0), m); // drawn from above, z flipped
  const oval = (w, a, b, r) => { const out = []; for (const [cx, cz, from] of [[w - r, b - r, 0], [-w + r, b - r, 1], [-w + r, a + r, 2], [w - r, a + r, 3]]) for (let i = 0; i <= 6; i++) { const t = (from + i / 6) * Math.PI / 2; out.push([cx + Math.cos(t) * r, -(cz + Math.sin(t) * r)]); } return out; };
  // the hole: a steel rim with darkness inside, and the engine's own covers showing in it
  slab(oval(.335, .80, 1.60, .09), .012, .925, 'steel', .008); slab(oval(.310, .825, 1.575, .075), .010, .932, 'dark', .004);
  for (const s of [1, -1]) { add(new T.CapsuleGeometry(.045, .50, 4, n / 2).rotateX(Math.PI / 2).translate(s * .235, .952, 1.17), 'red'); for (let i = 0; i < 4; i++) add(new T.CylinderGeometry(.012, .012, .02, 8).translate(s * .235, 1.0, 1.36 - i * .125), 'steel'); }
  // manifold, then the case with its ribs: two rotors side by side make a peanut-shaped section
  slab(oval(.155, .90, 1.44, .03), .035, .945, 'cast');
  const section = new T.Shape(); section.absarc(.068, 0, .083, -Math.PI / 2, Math.PI / 2 + .35, false); section.absarc(-.068, 0, .083, Math.PI / 2 - .35, Math.PI * 1.5, false); section.closePath();
  const tube = (z0, z1, k, m) => add(new T.ExtrudeGeometry(section, { depth: z1 - z0, bevelEnabled: false, curveSegments: n / 2 }).scale(k, k, 1).translate(0, 1.058, z0), m);
  tube(.92, 1.40, 1, 'steel'); for (let i = 0; i < 9; i++) tube(.945 + i * .05, .957 + i * .05, 1.07, 'cast'); tube(1.40, 1.425, 1.10, 'steel'); tube(.90, .92, 1.10, 'steel');
  // top plate and the scoop: low at the back, open at the front with three round mouths
  slab(oval(.135, .94, 1.34, .03), .022, 1.135, 'cast', .005);
  { const side = new T.Shape(); side.moveTo(.93, 1.155); side.lineTo(1.375, 1.155); side.lineTo(1.405, 1.268); side.quadraticCurveTo(1.33, 1.292, 1.20, 1.285); side.quadraticCurveTo(1.0, 1.262, .93, 1.19); side.closePath();
    add(new T.ExtrudeGeometry(side, { depth: .33, bevelEnabled: true, bevelSize: .014, bevelThickness: .02, bevelSegments: lite ? 1 : 4, curveSegments: 12 }).rotateY(-Math.PI / 2).translate(.165, 0, 0), 'gloss'); }
  for (const x of [-.115, 0, .115]) { const tilt = -.26, put = g => g.rotateX(tilt).translate(x, 1.212, 1.408); add(put(new T.TorusGeometry(.046, .0075, 8, n)), 'steel'); add(put(new T.CircleGeometry(.045, n).translate(0, 0, .002)), 'dark'); add(put(new T.CylinderGeometry(.004, .004, .09, 6).rotateZ(Math.PI / 2).translate(0, 0, .006)), 'steel'); add(put(new T.CircleGeometry(.040, n, 0, Math.PI).translate(0, 0, .004)), 'red'); }
  // drive: the belt runs from the top pulley down to the crank, out of sight under the hood
  add(new T.CylinderGeometry(.050, .062, .07, n).rotateX(Math.PI / 2).translate(0, 1.058, 1.455), 'cast');
  { const belt = new T.Shape(), R = .082, up = 1.058, low = .86; belt.absarc(0, up, R, 0, Math.PI, false); belt.lineTo(-R, low); belt.lineTo(R, low); belt.closePath(); const hole = new T.Path(), r = .073; hole.absarc(0, up, r, 0, Math.PI, false); hole.lineTo(-r, low); hole.lineTo(r, low); hole.closePath(); belt.holes.push(hole); add(new T.ExtrudeGeometry(belt, { depth: .058, bevelEnabled: false, curveSegments: n }).translate(0, 0, 1.488), 'rubber'); }
  turning.position.set(0, 1.058, 1.517); add(new T.CylinderGeometry(.073, .073, .062, n).rotateX(Math.PI / 2), 'cast', turning); add(new T.TorusGeometry(.066, .007, 6, n).translate(0, 0, .033), 'steel', turning); add(new T.CylinderGeometry(.022, .026, .02, 12).rotateX(Math.PI / 2).translate(0, 0, .04), 'steel', turning);
  for (let i = 0; i < 5; i++) add(new T.CylinderGeometry(.011, .011, .006, 10).rotateX(Math.PI / 2).translate(Math.cos(i * 1.2566) * .043, Math.sin(i * 1.2566) * .043, .032), 'dark', turning);
  root.add(turning); return root;
}
