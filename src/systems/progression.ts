/**
 * 레벨과 능력치 계산 (순수 함수).
 */
import type { Item } from '../data/items';
import { itemStats } from './items';

export const MAX_LEVEL = 30;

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

export function computeStats(level: number, equipped: Item[]): DerivedStats {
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
    maxHp: b.maxHp + hp,
    atk: b.atk + atk,
    def: b.def + def,
    crit: Math.min(CRIT_CAP, CRIT_BASE + crit / 100),
    moveSpeed: Math.min(SPEED_CAP, 1 + move / 100),
    attackSpeed: Math.min(SPEED_CAP, 1 + aspd / 100),
  };
}
