import * as T from 'three';

// Measure the rim once in car space. World bounds change with the car's
// heading and include the steering column, which can push grips off the rim.
export function measureWheel(look) {
  let node;
  look.group.traverseVisible(o => { if (!node && /^(Steering$|16[ _]\|)/.test(o.name)) node = o; });
  if (!node) return null;
  look.holder.updateMatrixWorld(true);
  const inverse = look.holder.matrixWorld.clone().invert();
  const points = [], p = new T.Vector3(), box = new T.Box3();
  node.traverseVisible(o => {
    if (!o.isMesh) return;
    const m = new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m);
      box.expandByPoint(p);
      points.push(p.x, p.y, p.z);
    }
  });
  const c = box.getCenter(new T.Vector3()), outer = (box.max.x - box.min.x) / 2;
  if (!(outer > .10 && outer < .26)) return null;
  // Fit the wheel's tilt from the top and bottom edges, away from the hub.
  const top = new T.Box3(), bottom = new T.Box3();
  for (let i = 0; i < points.length; i += 3) {
    p.fromArray(points, i);
    if (p.y > box.max.y - .012) top.expandByPoint(p);
    if (p.y < box.min.y + .012) bottom.expandByPoint(p);
  }
  const hi = top.getCenter(new T.Vector3()), lo = bottom.getCenter(new T.Vector3());
  c.z = (hi.z + lo.z) / 2;
  const u = new T.Vector3(-1, 0, 0), v = new T.Vector3(0, hi.y - lo.y, hi.z - lo.z).normalize();
  return { c, u, v, a: u.clone().cross(v), r: outer - .015, name: node.name };
}
