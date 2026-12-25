/**
 * 궁극기: 무기마다 하나. 위력은 모두 같고 연출만 다르다.
 */
import type { WeaponType } from './items';

export interface UltDef {
  name: string;
  desc: string;
  icon: string;
  color: number;
}

export const ULT: Record<WeaponType, UltDef> = {
  sword: { name: '천검난무', desc: '빛의 검이 화면 가득 쏟아집니다', icon: 'ico-ult-sword', color: 0xffe28a },
  axe: { name: '대지붕괴', desc: '땅을 쪼개 화면 전체를 뒤흔듭니다', icon: 'ico-ult-axe', color: 0xff9a4a },
  staff: { name: '유성우', desc: '하늘에서 불타는 별이 쏟아집니다', icon: 'ico-ult-staff', color: 0xb79bff },
};

export const ULT_FX = {
  level: 15,
  cooldownMs: 30000,
  /** 한 번의 대기에서 효과로 줄일 수 있는 최대 */
  maxCutMs: 10000,
  /** 공격력 배율 (모든 타격을 더한 값) */
  mult: 20,
  /** 나눠 때리는 횟수 */
  hits: 5,
  /** 한 번 쓸 때 보스가 받는 피해 상한 (최대 체력 비율). 단계 · 소환 패턴을 건너뛰지 못하게 */
  bossCap: 0.08,
  /** 힘을 모으는 시간, 때리는 간격 */
  windupMs: 420,
  gapMs: 170,
};

export function ultUnlocked(level: number): boolean {
  return level >= ULT_FX.level;
}

/** 궁극기 한 타의 피해: 보스면 (상한 ÷ 타수)를 넘지 못한다 */
export function ultHitDamage(dmg: number, boss: boolean, maxHp: number): number {
  return boss ? Math.max(1, Math.min(dmg, Math.floor((maxHp * ULT_FX.bossCap) / ULT_FX.hits))) : dmg;
}
