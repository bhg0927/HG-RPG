/**
 * 무기 종류별 싸우는 방식.
 */
import { AXE, type ComboStep, PLAYER, STAFF } from '../../config';
import { perks, weaponType } from '../../state/game';

/** 숙련 해금에 따른 연속 공격 */
function comboFor(base: ComboStep[], extra: ComboStep, on: boolean): ComboStep[] {
  return on ? [...base, extra] : base;
}

/** 무기 종류별 싸우는 방식 */
export function moveset() {
  const pk = perks();
  if (weaponType() === 'staff') return { combo: STAFF.combo, resetMs: STAFF.comboResetMs, skill: STAFF.skill, knock: 0.5, tex: 'staff' };
  if (weaponType() === 'axe') return { combo: comboFor(AXE.combo, AXE.spin, pk.combo), resetMs: AXE.comboResetMs, skill: AXE.skill, knock: AXE.knockback, tex: 'axe' };
  return { combo: comboFor(PLAYER.combo, PLAYER.thrust, pk.combo), resetMs: PLAYER.comboResetMs, skill: PLAYER.skill, knock: 1, tex: 'sword' };
}
