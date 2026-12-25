/**
 * 겨누기 · 멈춤 · 날아가는 도끼: 주력 기술과 궁극기가 함께 쓴다.
 */
import { sfx } from '../../audio/sfx';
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

/**
 * 도끼가 날아갔다 돌아온다. hit 은 매 순간 불리고, skip 은 갈 때 · 올 때 따로 (적마다 한 번씩).
 * trail = 바람 고리와 받아 내는 동작까지 (여러 갈래면 하나만)
 */
export function flyAxe(pl: Player, ang: number, range: number, speed: number, scale: number, hit: (x: number, y: number, skip: Set<Enemy>) => void, look: { tint?: number; trail?: boolean; heavy?: boolean; cw?: boolean } = {}) {
  const { tint, trail = true, heavy = false, cw = true } = look;
  const scene = pl.scene;
  const fx = fxOf(scene);
  const sx = pl.x;
  const sy = pl.y - 5;
  const tx = sx + Math.cos(ang) * range;
  const ty = sy + Math.sin(ang) * range;
  const axe = scene.add.image(sx, sy, 'axe').setDepth(9000).setScale(scale).setRotation(ang);
  if (tint !== undefined) axe.setTint(tint);
  let ringAt = 0;
  let traceAt = 0;
  const outSkip = new Set<Enemy>();
  const backSkip = new Set<Enemy>();
  const turn = (cw ? 1 : -1) * 0.5;
  const hitAt = (skip: Set<Enemy>) => {
    if (!axe.active || pl.dead) return;
    axe.rotation += turn;
    const { now } = scene.time;
    if (now > traceAt) {
      traceAt = now + 40;
      fx.trace(axe, 0.35, 140, 0.9);
    }
    if (trail && now > ringAt) {
      ringAt = now + 65;
      fx.play('slash', heavy && tint === undefined ? 'fire' : 'steel', axe.x, axe.y, { tint, size: heavy ? 46 : 32, rot: axe.rotation, flip: !cw, depth: 8999, ms: 130, alpha: 0.8, follow: axe });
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
      if (trail) fx.flash(axe.x, axe.y, tint ?? (heavy ? 0xffb060 : 0xe8f0ff), 0.4, heavy ? 1.4 : 0.9);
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
        onComplete: () => {
          axe.destroy();
          if (!trail || pl.dead || !pl.active) return;
          // 받아 낸다: 손이 살짝 밀리고 불꽃
          pl.skin?.nudge(-Math.cos(ang) * (heavy ? 5 : 3), -Math.sin(ang) * 2, 130);
          fx.play('impact', 'steel', pl.x + Math.cos(ang) * 7, pl.y - 6 + Math.sin(ang) * 6, { size: heavy ? 26 : 18, tint });
          sfx('catch');
        },
      });
    },
  });
}
