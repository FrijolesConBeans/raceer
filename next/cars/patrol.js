// Police-only fittings. Reuse the light rival bodies and lights, without changing a player's car.
import * as T from 'three';
import { halo } from './kit.js';

export function outfit(view, svj) {
  const group = view.group, y = svj ? 1.15 : 1.31, z = svj ? .13 : -.31;
  const box = (w, h, depth, color, x, height) => {
    const part = new T.Mesh(new T.BoxGeometry(w, h, depth), new T.MeshBasicMaterial({ color, toneMapped: false }));
    part.position.set(x, height, z);
    group.add(part);
    return part;
  };
  box(1.12, .08, .24, 0x101822, 0, y);
  const lights = [0xff213e, 0x207bff].map((color, i) => {
    const x = i ? -.3 : .3, bar = box(.52, .11, .21, color, x, y + .085);
    const glow = new T.Sprite(new T.SpriteMaterial({ map: halo(), color, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    glow.position.copy(bar.position);
    glow.position.y += .055; glow.scale.setScalar(3.5); group.add(glow);
    return { color, bar, glow };
  });
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f4f5ee'; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#174794'; ctx.fillRect(0, 110, 512, 18);
  ctx.fillStyle = '#101822'; ctx.font = 'italic 900 124px Arial,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('POLICE', 256, 101, 482);
  const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace;
  const badge = new T.MeshBasicMaterial({ map, toneMapped: false });
  for (const side of [-1, 1]) {
    const door = new T.Mesh(new T.PlaneGeometry(1.32, .33), badge);
    door.position.set(side * (svj ? 1.02 : .918), svj ? .51 : .55, -.05);
    door.rotation.y = side * Math.PI / 2; group.add(door);
  }
  view.flash = (active, t) => lights.forEach(({ color, bar, glow }, i) => {
    const on = active && Math.floor(t * 5) % 2 === i;
    glow.visible = on;
    bar.material.color.setHex(on ? 0xffffff : color).multiplyScalar(on ? 1 : .65);
  });
}
