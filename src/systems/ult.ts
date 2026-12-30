/**
 * 궁극기 수치 (순수 함수): 룬 · 특성 · 숙련 · 세트를 모두 셈한 위력 · 대기 · 범위.
 */
import type { WeaponType } from '../data/items';
import { ULT_FX, ULTS, ULTS_OF, type UltId, ultUnlocked } from '../data/ult';
import type { SigTechId } from '../data/techs';
import type { SkillEffects } from './skills';
import type { MasteryTechFx, RuneFx, TechState } from './techs';

export interface UltNumbers {
  /** 피해에 곱하는 값 */
  dmg: number;
  /** 보스가 한 번에 받는 상한 */
  cap: number;
  cooldownMs: number;
  range: number;
}

/** 지금 쓰는 궁극기 (고른 게 잠겨 있으면 화면 전체형) */
export function activeUlt(st: TechState, weapon: WeaponType, level: number, sig: SigTechId | null = null): UltId {
  if (st.sigUlt && sig) return sig;
  const p = st.ult[weapon];
  return p && ULTS[p].weapon === weapon && ultUnlocked(level, p) ? p : ULTS_OF[weapon][0];
}

/** extraCd = 용병 조합 · 축복이 줄이는 비율 */
export function ultNumbers(id: UltId, o: { fx: SkillEffects; rune: RuneFx; mastery: MasteryTechFx; techPct: number; level?: number; extraCd?: number }): UltNumbers {
  const u = ULTS[id];
  const { fx, rune, mastery } = o;
  // 화면 전체형은 더 넓힐 데가 없으니 확장의 룬이 절반만큼 피해로 바뀐다
  const wide = u.kind === 'screen' ? rune.rangePct / 2 : 0;
  const dmg = fx.techMult * (1 + fx.ultPct) * (1 + rune.dmgPct + wide + mastery.linkPct + o.techPct);
  return {
    dmg,
    cap: Math.min(ULT_FX.capMax, u.cap * (1 + Math.max(0, dmg - 1) / 2)),
    cooldownMs: Math.max(ULT_FX.minMs, Math.round(((o.level ?? 1) >= ULT_FX.fastLevel ? ULT_FX.fastMs : ULT_FX.cooldownMs) * (1 - rune.cdPct - mastery.cdPct - (o.extraCd ?? 0)) - fx.ultCdMs)),
    range: 1 + rune.rangePct,
  };
}
