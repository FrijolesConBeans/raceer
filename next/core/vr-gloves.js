// A single mesh per hand. The two poses have the same vertices so curling
// the fingers only changes a morph weight, even with two views to draw.
import * as T from 'three';

function pose(closed) {
  const positions = [], normals = [], colors = [];
  const leather = 0x262e3a, pad = 0x454e59, seam = 0xff772d, rubber = 0x11151b;
  const unit = new T.SphereGeometry(1, 10, 7).toNonIndexed();
  // Right hand. Local Y runs along the rim, positive Z points to the driver.
  function part(color, x, y, z, w, h, l, tilt = 0) {
    const shape = unit.clone().scale(w, h, l).rotateY(tilt).translate(x, y, z);
    positions.push(...shape.attributes.position.array);
    normals.push(...shape.attributes.normal.array);
    const tint = new T.Color(color);
    for (let i = 0; i < shape.attributes.position.count; i++) colors.push(tint.r, tint.g, tint.b);
    shape.dispose();
  }
  part(leather, 36, 0, 11, 20, 47, 49, .21);
  part(pad, 44, 0, 33, 17, 39, 24, .28);
  for (let i = 0; i < 4; i++) {
    part(pad, 29, 30 - i * 19, 22, 15, 9, 20, -.28);
    part(seam, 32, 30 - i * 19, 38, 8, 3, 4);
  }
  part(rubber, 52, -7, 61, 24, 39, 24, -.15);
  part(seam, 51, -7, 59, 25, 40, 7);
  part(pad, 52, 1, 7, 6, 32, 31);
  for (let i = 0; i < 4; i++) {
    const y = 31 - i * 20, length = [24, 27, 24, 19][i];
    part(pad, 39, y, -19, 14, 11, 16);
    part(leather, closed ? 16 : 27, y, closed ? -30 : -40, 11, 10, length, closed ? 1.22 : .35);
    part(i === 0 ? seam : rubber, closed ? -10 : 18, y, closed ? -27 : -58, 10, 10, 12, -.55);
    part(leather, closed ? -24 : 10, y, closed ? -12 : -69, 10, 10, length * .77, closed ? -.5 : .72);
  }
  part(pad, 6, 31, 29, 26, 15, 15, -.03);
  part(leather, -19, 39, closed ? 18 : 27, 22, 12, 13, closed ? -.65 : -.2);
  unit.dispose();
  return { position: new T.Float32BufferAttribute(positions.map(x => x / 1000), 3),
    normal: new T.Float32BufferAttribute(normals, 3), color: new T.Float32BufferAttribute(colors, 3) };
}

export function makeGloves() {
  const flat = pose(false), fist = pose(true), geo = new T.BufferGeometry();
  for (const key of Object.keys(flat)) geo.setAttribute(key, flat[key]);
  for (const key of ['position', 'normal']) geo.morphAttributes[key] = [fist[key]];
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .73, emissive: 0x10131a });
  return { mesh: () => new T.Mesh(geo, mat), dispose() { geo.dispose(); mat.dispose(); } };
}
