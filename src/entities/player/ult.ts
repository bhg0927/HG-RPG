/**
 * 궁극기: 화면에 보이는 적 전부를 여러 번 때린다. 쓰는 동안은 맞지 않는다.
 */
import { sfx } from '../../audio/sfx';
import { ULT, ULT_FX, ultUnlocked } from '../../data/ult';
import { fxOf } from '../../fx/fx';
import { run, weaponType } from '../../state/game';
import type { Player } from '../Player';
import { lockFor } from './techs';

export function useUlt(pl: Player, time: number): boolean {
  if (!ultUnlocked(run.save.level) || run.save.ultCd > 0) return false;
  const w = weaponType();
  const u = ULT[w];
  const scene = pl.scene;
  run.save.ultCd = ULT_FX.cooldownMs;
  const total = ULT_FX.windupMs + ULT_FX.gapMs * ULT_FX.hits;
  lockFor(pl, total);
  pl.invulnUntil = Math.max(pl.invulnUntil, time + total + 200);
  pl.onUlt(time + total);
  sfx('ultCharge');
  pl.arena.onUltStart(u.name, u.color, total);
  fxOf(scene).ultCharge(pl.x, pl.y - 6, u.color, ULT_FX.windupMs, total);
  pl.skin?.attack(ULT_FX.windupMs, pl.facing);

  for (let i = 0; i < ULT_FX.hits; i++) {
    scene.time.delayedCall(ULT_FX.windupMs + i * ULT_FX.gapMs, () => {
      if (pl.dead || !pl.active) return;
      const last = i === ULT_FX.hits - 1;
      if (w === 'axe') pl.skin?.attack(ULT_FX.gapMs, pl.facing);
      else pl.skin?.spin(ULT_FX.gapMs);
      fxOf(scene).ultWave(w, pl.x, pl.y, pl.arena.enemiesNear(pl.x, pl.y, 230), i, last);
      sfx(last ? 'ultEnd' : w === 'sword' ? 'spin' : 'explode');
      pl.arena.playerUlt(ULT_FX.mult / ULT_FX.hits, last);
    });
  }
  return true;
}
