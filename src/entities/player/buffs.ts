/**
 * 버프의 동작. 켜져 있는지는 Player.buffOn 으로 보고, 수치는 data/buffs.ts.
 */
import { sfx } from '../../audio/sfx';
import { BUFF_FX, BUFFS, type BuffId } from '../../data/buffs';
import type { FxPal } from '../../fx/art';
import { fxOf } from '../../fx/fx';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';

const LOOK: Record<BuffId, { pal: FxPal; sound: Parameters<typeof sfx>[0]; text: string }> = {
  cry: { pal: 'fire', sound: 'roar', text: '#ff8a7a' },
  guard: { pal: 'gold', sound: 'success', text: '#ffd86a' },
  gale: { pal: 'ice', sound: 'dodge', text: '#9ff0d0' },
  infuse: { pal: 'violet', sound: 'bolt', text: '#cbb8ff' },
  counter: { pal: 'ice', sound: 'success', text: '#9fe0ff' },
};

/** 켜는 순간의 연출 (nth: 함께 켜진 것 가운데 몇째) */
export function castBuff(pl: Player, id: BuffId, nth = 0) {
  const d = BUFFS[id];
  const look = LOOK[id];
  const fx = fxOf(pl.scene);
  sfx(look.sound);
  if (id === 'cry') pl.scene.cameras.main.shake(160, 0.004);
  for (let k = 0; k < 2; k++) pl.scene.time.delayedCall(k * 130, () => fx.play('shock', look.pal, pl.x, pl.y, { size: 60 + k * 22, depth: 1.8 }));
  fx.flash(pl.x, pl.y - 5, d.color, 0.6, 1.5);
  pl.arena.floatText(pl.x, pl.y - 22 - nth * 11, d.name, look.text, 15);
}

/** 원소 부여: 화상 → 한기 → 감전이 1초씩 돌아가며 묻는다 */
export function infuseHit(pl: Player, e: Enemy, time: number) {
  if (!e.alive) return;
  const f = BUFF_FX.infuse;
  const turn = Math.floor(time / f.turnMs) % 3;
  if (turn === 0) pl.arena.techDot(e, 'fire', f.burnPerSec, f.ms);
  else if (turn === 1) e.slow(f.slow, f.ms);
  else pl.arena.shock(e, f.shock, f.ms);
}

/** 반격 태세: 맞는 순간 피해를 없애고 둘레를 크게 벤다 */
export function tryCounter(pl: Player, time: number, fromX: number, fromY: number): boolean {
  if (!pl.buffOn('counter') || pl.countersLeft <= 0) return false;
  const c = BUFF_FX.counter;
  pl.countersLeft--;
  if (pl.countersLeft <= 0) pl.endBuff('counter');
  pl.invulnUntil = time + c.invulnMs;
  pl.facing = Math.atan2(fromY - pl.y, fromX - pl.x);
  sfx('legend');
  pl.arena.floatText(pl.x, pl.y - 20, '반격!', '#9fe0ff', 16);
  pl.skin?.spin(220);
  pl.arena.playerStrike({ reach: c.reach, halfAngle: Math.PI, mult: c.mult, angle: pl.facing, heavy: true, forceCrit: true, knock: 1.2 });
  const fx = fxOf(pl.scene);
  fx.play('spin', 'gold', pl.x, pl.y - 4, { size: c.reach * 2.2, rot: pl.facing });
  fx.play('shock', 'ice', pl.x, pl.y, { size: c.reach * 2.2, depth: 1.8 });
  return true;
}
