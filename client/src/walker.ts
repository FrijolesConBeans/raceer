// Sound test: something you can't see walks the whole building, so you can check direction, walls and stealth by ear.
import { MONSTER, SOUND } from "../../shared/tuning.ts";
import { play } from "./audio.ts";

const route: [number, number, number][] = [
  [-4, 0, 1], [-4, 0, -8.3], [-12, 0, -8.5], [-12, 0, -15], [-9.5, 0, -18], [-8, 0, -18], [-2, 3, -18], [4.2, 3, -18], [4.2, 3, -16.4], [4.2, 0, -10.4],
  [4.2, 0, -8.5], [7.5, 0, -10.5], [9.7, 0, -9.4], [9.7, 0, -4], [9, 0, 4], [1.5, 0, 5], [-2.5, 0, 1],
];

export class Walker {
  at = { x: route[0][0], y: route[0][1], z: route[0][2] };
  sneaking = 0; // seconds of silence left
  cooldown = 0;
  private leg = 0; private along = 0; private stride = 0; private call = 3;
  private hush: (() => void) | null = null;

  sneak() {
    if (this.cooldown > 0) return;
    this.sneaking = MONSTER.stalkerSeconds; this.cooldown = MONSTER.stalkerCooldown; this.hush?.(); this.hush = null;
  }
  stop() { this.hush?.(); }

  update(dt: number) {
    this.sneaking = Math.max(0, this.sneaking - dt); this.cooldown = Math.max(0, this.cooldown - dt);
    const a = route[this.leg], b = route[(this.leg + 1) % route.length], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.along += MONSTER.walk * SOUND.testPace * dt; this.stride += MONSTER.walk * SOUND.testPace * dt;
    const k = Math.min(1, this.along / len);
    this.at.x = a[0] + (b[0] - a[0]) * k; this.at.y = a[1] + (b[1] - a[1]) * k; this.at.z = a[2] + (b[2] - a[2]) * k;
    if (k === 1) { this.leg = (this.leg + 1) % route.length; this.along = 0; }
    if (this.stride > SOUND.monsterStride) { this.stride = 0; if (!this.sneaking) play("claw", { ...this.at, y: this.at.y + 0.1 }, 1, SOUND.stepRange); }
    this.call -= dt;
    if (this.call < 0) { this.call = 13 + Math.random() * 8; if (!this.sneaking) this.hush = play("stalker", { ...this.at, y: this.at.y + 1.8 }, 1.9, SOUND.farRange); }
  }
}
