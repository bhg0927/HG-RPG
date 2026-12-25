/**
 * 주공격 기술의 몸짓: 무기 휘두르기 · 지팡이 겨누기 · 밀림. 판정에는 손대지 않는다.
 * 박자(c.at)가 홀수면 반대쪽으로 휘두른다 → 약 · 약 · 강이 서로 다른 동작이 된다.
 */
import { fxOf } from '../../fx/fx';
import type { Player } from '../Player';
import type { Cast } from './mainCast';

/** 휘두르는 방향: 1 = 시계 방향, -1 = 반대 */
export const swingDir = (c: Cast) => (c.at % 2 ? -1 : 1);

/** 손에 든 무기(도끼 · 지팡이)를 from → to 로 휘두르고 잠깐 그대로 둔다 */
export function wield(pl: Player, o: { from: number; to: number; ms: number; hold?: number; scale?: number; ease?: string }) {
  const { scene, sword } = pl;
  scene.tweens.killTweensOf(sword);
  sword.setVisible(true).setScale(o.scale ?? 1.5).setRotation(o.from);
  scene.tweens.add({
    targets: sword,
    rotation: o.to,
    duration: Math.max(1, o.ms),
    ease: o.ease ?? 'Cubic.easeOut',
    onComplete: () => void scene.tweens.add({ targets: sword, scale: (o.scale ?? 1.5) * 0.9, duration: Math.max(1, o.hold ?? 100), onComplete: () => sword.setVisible(false) }),
  });
}

/** 바라보는 쪽의 반대로 밀렸다 돌아온다 (d < 0 이면 앞으로) */
export const recoil = (pl: Player, d: number, ms = 150) => pl.skin?.nudge(-Math.cos(pl.facing) * d, -Math.sin(pl.facing) * d * 0.7, ms);

/** 지팡이 끝 자리 */
export const staffTip = (pl: Player) => ({ x: pl.x + (pl.skin?.shift.x ?? 0) + Math.cos(pl.facing) * 15, y: pl.y - 6 + (pl.skin?.shift.y ?? 0) + Math.sin(pl.facing) * 13 });

/**
 * 지팡이로 겨눠 쏜다. wait = 힘을 모으는 시간 (0 이면 곧바로). 박자마다 좌우로 번갈아 휘두른다.
 */
export function aimStaff(pl: Player, c: Cast, color: number, wait = 0) {
  const dir = swingDir(c);
  const hold = Math.min(200, c.ms * 0.3);
  pl.skin?.attack(wait + Math.min(c.ms * 0.55, 280), pl.facing, { hitAt: wait, cw: dir > 0 });
  if (wait > 0) {
    // 머리 위로 치켜들었다가 내지른다
    const up = -Math.PI / 2;
    wield(pl, { from: up, to: up + 0.15, ms: wait, hold: 1, scale: 1.4, ease: 'Linear' });
    fxOf(pl.scene).charge(() => ({ x: pl.x + (pl.skin?.shift.x ?? 0), y: pl.y - 22 + (pl.skin?.shift.y ?? 0) }), color, wait, 1.5);
    recoil(pl, 3, wait * 1.5);
    pl.scene.time.delayedCall(wait, () => {
      if (pl.dead || !pl.active) return;
      wield(pl, { from: pl.facing - dir * 1.1, to: pl.facing, ms: 60, hold, scale: 1.4 });
      muzzle(pl, color, 1.6);
      recoil(pl, 6);
    });
    return;
  }
  wield(pl, { from: pl.facing - dir * 1, to: pl.facing + dir * 0.12, ms: 80, hold, scale: 1.25 });
  muzzle(pl, color, 1);
  recoil(pl, 3, 130);
}

/** 지팡이 끝의 번쩍임 */
function muzzle(pl: Player, color: number, k: number) {
  const { x, y } = staffTip(pl);
  fxOf(pl.scene).flash(x, y, color, 0.8, k);
  fxOf(pl.scene).play('impact', 'steel', x, y, { size: 20 * k, rot: pl.facing, tint: color, ms: 130 });
}

/** 기술 도중에도 살아 있을 때만 */
export const soon = (pl: Player, ms: number, f: () => void) => {
  if (ms <= 0) f();
  else pl.scene.time.delayedCall(ms, () => void (!pl.dead && pl.active && f()));
};
