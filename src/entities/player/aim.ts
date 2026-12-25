/**
 * 겨누기 · 멈춤 · 날아가는 도끼: 주력 기술과 궁극기가 함께 쓴다.
 */
import { fxOf } from '../../fx/fx';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';

export function aimNearest(pl: Player, range: number): Enemy | null {
  const t = pl.arena.nearestEnemy(pl.x, pl.y, range);
  if (t) pl.facing = Math.atan2(t.y - pl.y, t.x - pl.x);
  return t;
}

export function lockFor(pl: Player, ms: number) {
  const time = pl.scene.time.now;
  pl.attackLockUntil = time + ms;
  pl.nextAttackAt = time + ms + 40;
}

/** 도끼가 날아갔다 돌아온다. hit 은 매 순간 불리고, skip 은 갈 때 · 올 때 따로 (적마다 한 번씩) */
export function flyAxe(pl: Player, range: number, speed: number, scale: number, hit: (x: number, y: number, skip: Set<Enemy>) => void, look: { tint?: number; trail?: boolean } = {}) {
  const { tint, trail = true } = look;
  const scene = pl.scene;
  const sx = pl.x;
  const sy = pl.y - 5;
  const tx = sx + Math.cos(pl.facing) * range;
  const ty = sy + Math.sin(pl.facing) * range;
  pl.skin?.attack(200, pl.facing);
  const axe = scene.add.image(sx, sy, 'axe').setDepth(9000).setScale(scale);
  if (tint !== undefined) axe.setTint(tint);
  let trailAt = 0;
  const outSkip = new Set<Enemy>();
  const backSkip = new Set<Enemy>();
  const hitAt = (skip: Set<Enemy>) => {
    if (!axe.active || pl.dead) return;
    axe.rotation += 0.5;
    if (trail && scene.time.now > trailAt) {
      trailAt = scene.time.now + 55;
      fxOf(scene).play('spin', tint === undefined ? 'earth' : 'steel', axe.x, axe.y, { tint, size: 40, rot: axe.rotation, depth: 8999, ms: 150, alpha: 0.85 });
    }
    hit(axe.x, axe.y + 4, skip);
  };
  const outMs = (range / speed) * 1000;
  scene.tweens.add({
    targets: axe,
    x: tx,
    y: ty,
    duration: outMs,
    ease: 'Sine.easeOut',
    onUpdate: () => hitAt(outSkip),
    onComplete: () => {
      if (!axe.active) return;
      const back = { t: 0 };
      const fx0 = axe.x;
      const fy0 = axe.y;
      scene.tweens.add({
        targets: back,
        t: 1,
        duration: outMs,
        ease: 'Sine.easeIn',
        onUpdate: () => {
          if (!axe.active) return;
          axe.setPosition(fx0 + (pl.x - fx0) * back.t, fy0 + (pl.y - 5 - fy0) * back.t);
          hitAt(backSkip);
        },
        onComplete: () => axe.destroy(),
      });
    },
  });
}
