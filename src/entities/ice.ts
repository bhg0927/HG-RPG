/**
 * 바닥에서 솟는 얼음 가시: 붉은 원 예고 → 솟아오름. 큰사슴 · 부단장 · 갈라지는 얼음이 함께 쓴다.
 */
import type Phaser from 'phaser';
import { iceTexture } from '../scenes/lpcPass';

export interface IceSpike {
  radius: number;
  delayMs: number;
  /** 솟는 순간. 부른 쪽이 살아 있는지 · 맞았는지는 여기서 본다 */
  onRise: (x: number, y: number) => void;
  /** 거짓이면 솟지 않고 사라진다 */
  still?: () => boolean;
}

export function iceSpike(scene: Phaser.Scene, x: number, y: number, o: IceSpike) {
  const { radius: r, delayMs } = o;
  const ring = scene.add.circle(x, y, r, 0x8fd8ff, 0.2).setStrokeStyle(1.5, 0xff5040, 0.9).setDepth(1.6);
  const fill = scene.add.circle(x, y, 1, 0xff5040, 0.3).setDepth(1.6);
  scene.tweens.add({ targets: fill, radius: r, duration: delayMs });
  scene.time.delayedCall(delayMs, () => {
    scene.tweens.killTweensOf(fill);
    ring.destroy();
    fill.destroy();
    if (o.still && !o.still()) return;
    const ice = scene.add.image(x, y + 5, iceTexture(scene, Math.floor(Math.random() * 3))).setOrigin(0.5, 1).setScale((0.5 * r) / 17, 0).setDepth(y + 3);
    scene.tweens.add({ targets: ice, scaleY: (0.75 * r) / 17, duration: 90, yoyo: true, hold: 260, onComplete: () => ice.destroy() });
    o.onRise(x, y);
  });
}
