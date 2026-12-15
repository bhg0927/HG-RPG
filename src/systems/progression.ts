/**
 * 레벨과 능력치 계산 (순수 함수).
 */
import type { Item } from '../data/items';
import type { SkillRanks } from '../data/skills';
import { itemStats } from './items';
import { masteryBonus } from './growth';
import { skillEffects } from './skills';

export const MAX_LEVEL = 40;

/** 다음 레벨까지 필요한 경험치 */
export function expToNext(level: number): number {
  return Math.round(20 * Math.pow(level, 1.5));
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
export const SPEED_CAP = 1.4;

export function computeStats(level: number, equipped: Item[], skills: SkillRanks = {}, masteryLv = 0, bonus: { atkPct: number; hpPct: number } = { atkPct: 0, hpPct: 0 }): DerivedStats {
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
    maxHp: Math.round((b.maxHp + hp) * (1 + fx.hpPct + bonus.hpPct)),
    atk: Math.round((b.atk + atk) * (1 + fx.atkPct + mb.atkPct + bonus.atkPct)),
    def: b.def + def + fx.defAdd,
    crit: Math.min(CRIT_CAP, CRIT_BASE + crit / 100 + fx.critAdd + mb.critAdd),
    moveSpeed: Math.min(SPEED_CAP, 1 + move / 100),
    attackSpeed: Math.min(SPEED_CAP, 1 + aspd / 100),
  };
}
