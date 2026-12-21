// Chase + cockpit camera. update(dt, carPose{pos,quat}, carView{cockpit}, speedKmh, heightAt?) ; toggle() ; mode 'chase'|'cockpit'
// Use camera.near <= 0.1. Cockpit pos = carPose.pos + quat * cockpit.position (does not need matrixWorld).
import * as THREE from 'three';

export function createCameraRig(camera) {
  const rig = { mode: 'chase' }, dir = new THREE.Vector3(0, 0, 1), pos = new THREE.Vector3(), look = new THREE.Vector3();
  const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.02), q = new THREE.Quaternion(), fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const detailQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.408,-.596,0,'YXZ'));
  const roadQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.178,0,0));
  let snap = true, t = 0;
  rig.snap = () => {snap=true};
  rig.toggle = () => { rig.mode = rig.mode === 'chase' ? 'cockpit' : 'chase'; snap = true; return rig.mode; };
  rig.update = (dt, pose, view, speed = 0, heightAt) => {
    t += dt; q.set(pose.quat.x, pose.quat.y, pose.quat.z, pose.quat.w);
    fwd.set(0, 0, 1).applyQuaternion(q); fwd.y = 0; fwd.normalize();
    const side=rig.detail&&view.side;
    const k = Math.min(1,speed/180), fov=rig.mode==='chase'?62+13*k:
      side?Math.max(33,2*Math.atan(.46/camera.aspect)*180/Math.PI):view.side?64:80;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
    if (rig.mode === 'cockpit') {
      tmp.copy(side?view.side:view.cockpit.position).applyQuaternion(q).add(pose.pos);
      const a = 0.004 * k + 0.0008; // tiny speed shake in car-local axes
      tmp.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), Math.sin(t * 47) * a).addScaledVector(fwd, Math.sin(t * 31) * a * 0.5);
      camera.position.copy(tmp); camera.quaternion.copy(q).multiply(flip).multiply(side?detailQ:view.side?roadQ:pitch); dir.copy(fwd); snap = true; return;
    }
    if (snap) { dir.copy(fwd); snap = false; pos.set(0, 1e9, 0); }
    dir.lerp(fwd, 1 - Math.exp(-dt * 3.2)).normalize(); // yaw lag so slides read
    tmp.copy(pose.pos).addScaledVector(dir, -6); tmp.y += 2.2 + 0.5 * k;
    if (heightAt) tmp.y = Math.max(tmp.y, heightAt(tmp.x, tmp.z) + 0.9);
    if (pos.y > 1e8) pos.copy(tmp); else pos.lerp(tmp, 1 - Math.exp(-dt * 9));
    look.copy(pose.pos).addScaledVector(dir, 4); look.y += 0.9;
    camera.position.copy(pos); camera.lookAt(look);
  };
  return rig;
}
