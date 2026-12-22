/**
 * 무기 종류별 싸우는 방식과 지금 쓰는 기술.
 */
import { AXE, type ComboStep, PLAYER, STAFF } from '../../config';
import { TECHS, type TechId } from '../../data/techs';
import { perks, run, weaponType } from '../../state/game';
import { activeTech, sigOf } from '../../systems/techs';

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

/** 지금 쓰는 기술 (무기 · 고른 변형 · 레벨) */
export function currentTech(): TechId {
  const sig = sigOf(run.save.equip.weapon?.base, run.save.awaken);
  return activeTech(run.save.techs, weaponType(), run.save.level, sig?.open ? sig.tech : null);
}

/** HUD 기술 버튼 이름 */
export function currentSkillName() {
  return TECHS[currentTech()].name;
}
