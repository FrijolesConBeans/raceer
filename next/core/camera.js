// Chase and cockpit cameras. pose = { pos, quat }, eye = driver's eye in car space.
import { Quaternion, Vector3 } from 'three';

export function createCamera(camera) {
  const q = new Quaternion(), turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -.02));
  const dir = new Vector3(0, 0, 1), pos = new Vector3(), want = new Vector3(), look = new Vector3(), fwd = new Vector3(), up = new Vector3(); let reach = 1, fresh = true, t = 0, yaw = 0, tilt = 0, idle = 9; const head = new Quaternion(), nod = new Quaternion(), Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
  const rig = {
    view: 'chase', snap() { fresh = true; yaw = tilt = 0; }, look: { x: 0, y: 0 }, // look: the right stick
    update(dt, pose, eye, kmh, heightAt, wallAt) { // wallAt(x, z): true inside a building
      t += dt; q.copy(pose.quat); const k = Math.min(1, kmh / 180), fov = (rig.view === 'chase' ? 62 + 13 * k : 66) + 8 * (rig.rush || 0);
      if (Math.abs(camera.fov - fov) > .05) { camera.fov = fresh ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
      fwd.set(0, 0, 1).applyQuaternion(q);
      if (rig.view === 'cockpit') {
        const shake = .004 * k; up.set(0, 1, 0).applyQuaternion(q);
        camera.position.copy(eye).applyQuaternion(q).add(pose.pos).addScaledVector(up, Math.sin(t * 47) * shake).addScaledVector(fwd, Math.sin(t * 31) * shake * .5);
        yaw = ease(yaw, -rig.look.x * 2, 11, dt); tilt = ease(tilt, rig.look.y * .55, 11, dt); // turn your head: it follows the stick and comes back with it
        camera.quaternion.copy(q).multiply(head.setFromAxisAngle(Y, yaw)).multiply(nod.setFromAxisAngle(X, tilt)).multiply(turn); fresh = true; return;
      }
      fwd.y = 0; fwd.normalize(); if (fresh) dir.copy(fwd);
      dir.lerp(fwd, 1 - Math.exp(-dt * 3.2)).normalize(); // the camera swings late, so slides read
      want.copy(pose.pos).addScaledVector(dir, -6); want.y += 2.2 + .5 * k; want.y = Math.max(want.y, heightAt(want.x, want.z) + .9);
      if (fresh) pos.copy(want); else pos.lerp(want, 1 - Math.exp(-dt * 9)); fresh = false;
      look.copy(pose.pos).addScaledVector(dir, 4); look.y += .9; camera.position.copy(pos);
      // Free look: the stick swings the camera round the car. Let go and it stays a moment, then swings back behind; standing still it stays.
      const { x, y } = rig.look; if (x || y) { idle = 0; yaw = Math.atan2(Math.sin(yaw - x * 2.9 * dt), Math.cos(yaw - x * 2.9 * dt)); tilt = clamp(tilt + y * 1.5 * dt, -.3, .85); } else if (kmh > 6 && (idle += dt) > .7) { yaw = ease(yaw, 0, 4.5, dt); tilt = ease(tilt, 0, 4.5, dt); }
      if (Math.abs(yaw) + Math.abs(tilt) > .002) {
        want.copy(pos).sub(pose.pos).applyAxisAngle(Y, yaw); const flat = Math.hypot(want.x, want.z), far = Math.hypot(flat, want.y), up = clamp(Math.atan2(want.y, flat) + tilt, .04, 1.25); want.set(want.x / flat * far * Math.cos(up), far * Math.sin(up), want.z / flat * far * Math.cos(up));
        const p = camera.position.copy(pose.pos).add(want); p.y = Math.max(p.y, heightAt(p.x, p.z) + .45); look.lerp(want.copy(pose.pos).setY(pose.pos.y + .55), Math.min(1, (Math.abs(yaw) + Math.abs(tilt)) * 1.4)); // more round the car itself, the further you look away
      }
      // A building between the camera and the car: move in front of it, quickly, and drift back out when it is clear.
      if (wallAt) {
        let clear = 1; for (const s of [.3, .45, .6, .75, .9, 1.05]) if (wallAt(pose.pos.x + (camera.position.x - pose.pos.x) * s, pose.pos.z + (camera.position.z - pose.pos.z) * s)) { clear = Math.max(.22, s - .17); break; }
        reach = ease(reach, clear, clear < reach ? 18 : 3, dt); if (reach < .995) camera.position.lerpVectors(want.copy(pose.pos).setY(pose.pos.y + .9 + .5 * (1 - reach)), camera.position, reach);
      }
      camera.lookAt(look);
    },
  };
  return rig;
}
