// Chase and cockpit cameras. pose = { pos, quat }, eye = driver's eye in car space.
import { Quaternion, Vector3 } from 'three';

export function createCamera(camera) {
  const q = new Quaternion(), turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -.02));
  const dir = new Vector3(0, 0, 1), pos = new Vector3(), want = new Vector3(), look = new Vector3(), fwd = new Vector3(), up = new Vector3(); let fresh = true, t = 0;
  const rig = {
    view: 'chase', snap() { fresh = true; },
    update(dt, pose, eye, kmh, heightAt) {
      t += dt; q.copy(pose.quat); const k = Math.min(1, kmh / 180), fov = rig.view === 'chase' ? 62 + 13 * k : 66;
      if (Math.abs(camera.fov - fov) > .05) { camera.fov = fresh ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
      fwd.set(0, 0, 1).applyQuaternion(q);
      if (rig.view === 'cockpit') {
        const shake = .004 * k; up.set(0, 1, 0).applyQuaternion(q);
        camera.position.copy(eye).applyQuaternion(q).add(pose.pos).addScaledVector(up, Math.sin(t * 47) * shake).addScaledVector(fwd, Math.sin(t * 31) * shake * .5);
        camera.quaternion.copy(q).multiply(turn); fresh = true; return;
      }
      fwd.y = 0; fwd.normalize(); if (fresh) dir.copy(fwd);
      dir.lerp(fwd, 1 - Math.exp(-dt * 3.2)).normalize(); // the camera swings late, so slides read
      want.copy(pose.pos).addScaledVector(dir, -6); want.y += 2.2 + .5 * k; want.y = Math.max(want.y, heightAt(want.x, want.z) + .9);
      if (fresh) pos.copy(want); else pos.lerp(want, 1 - Math.exp(-dt * 9)); fresh = false;
      look.copy(pose.pos).addScaledVector(dir, 4); look.y += .9; camera.position.copy(pos); camera.lookAt(look);
    },
  };
  return rig;
}
