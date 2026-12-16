/**
 * 레벨과 능력치 계산 (순수 함수).
 */
import type { Item } from '../data/items';
import type { SkillRanks } from '../data/skills';
import { itemStats } from './items';
import { masteryBonus } from './growth';
import { skillEffects } from './skills';

export const MAX_LEVEL = 40;

/**
 * 다음 레벨까지 필요한 경험치.
 * 뒤 단계 지역일수록 몬스터 경험치가 크게 늘어 레벨이 너무 빨리 올라서,
 * 레벨마다 6%씩 더 무겁게 했다 → 지역마다 한 레벨에 일반 몬스터 약 15~30마리.
 */
export const EXP_GROWTH = 0.06;
export function expToNext(level: number): number {
  return Math.round(20 * Math.pow(level, 1.5) * (1 + EXP_GROWTH * (level - 1)));
}

export function addExp(level: number, exp: number, gain: number): { level: number; exp: number; gained: number } {
  let lv = level;
  let e = exp + Math.max(0, gain);
  let gained = 0;
  while (lv < MAX_LEVEL && e >= expToNext(lv)) {
    e -= expToNext(lv);
    lv++;
    gained++;
  }
  if (lv >= MAX_LEVEL) e = 0;
  return { level: lv, exp: e, gained };
}

export interface DerivedStats {
  maxHp: number;
  atk: number;
  def: number;
  /** 0 ~ 1 */
  crit: number;
  /** 배율 (1 = 기본) */
  moveSpeed: number;
  attackSpeed: number;
}

export function baseStats(level: number) {
  return {
    maxHp: 100 + 12 * (level - 1),
    atk: 10 + 2 * (level - 1),
    def: 5 + (level - 1),
  };
}

export const CRIT_BASE = 0.1;
export const CRIT_CAP = 0.6;
export const SPEED_CAP = 1.5;

/** 장비·스킬 밖에서 오는 능력치 보너스 (도감·세트·잔불 각인) */
export interface StatBonus {
  atkPct?: number;
  hpPct?: number;
  defAdd?: number;
  critAdd?: number;
  movePct?: number;
  aspdPct?: number;
}

export function computeStats(level: number, equipped: Item[], skills: SkillRanks = {}, masteryLv = 0, bonus: StatBonus = {}): DerivedStats {
  const fx = skillEffects(skills);
  const mb = masteryBonus(masteryLv);
  const b = baseStats(level);
  let hp = 0;
  let atk = 0;
  let def = 0;
  let crit = 0;
  let move = 0;
  let aspd = 0;
  for (const item of equipped) {
    const s = itemStats(item);
    hp += s.hp ?? 0;
    atk += s.atk ?? 0;
    def += s.def ?? 0;
    crit += s.crit ?? 0;
    move += s.moveSpeed ?? 0;
    aspd += s.attackSpeed ?? 0;
  }
  return {
    maxHp: Math.round((b.maxHp + hp) * (1 + fx.hpPct + (bonus.hpPct ?? 0))),
    atk: Math.round((b.atk + atk) * (1 + fx.atkPct + mb.atkPct + (bonus.atkPct ?? 0))),
    def: b.def + def + fx.defAdd + (bonus.defAdd ?? 0),
    crit: Math.min(CRIT_CAP, CRIT_BASE + crit / 100 + fx.critAdd + mb.critAdd + (bonus.critAdd ?? 0)),
    moveSpeed: Math.min(SPEED_CAP, 1 + move / 100 + fx.movePct + (bonus.movePct ?? 0)),
    attackSpeed: Math.min(SPEED_CAP, 1 + aspd / 100 + fx.aspdPct + (bonus.aspdPct ?? 0)),
  };
}
