/**
 * 성장 체감 장치 (순수 함수): 전투력, 무기 숙련도, 연속 처치.
 *
 * - 전투력: 능력치를 한 숫자로. 장비·레벨·스킬·숙련이 오르면 바로 숫자가 오른다.
 * - 숙련도: 그 무기로 쓰러뜨린 수만큼 영원히 쌓인다 (레벨 상한 이후에도 계속 강해지는 길).
 * - 연속 처치: 짧은 간격으로 계속 잡으면 경험치 보너스, 고비마다 골드 보상.
 */
import type { WeaponType } from '../data/items';
import type { DerivedStats } from './progression';

/** 전투력 = 공격 쪽 × 12 + 버티기 쪽 × 1.2 */
export function powerOf(s: DerivedStats): number {
  const offense = s.atk * (1 + s.crit * 0.5) * s.attackSpeed;
  const defense = s.maxHp * (1 + s.def / 100);
  return Math.round(offense * 12 + defense * 1.2 + (s.moveSpeed - 1) * 150);
}

// ---- 숙련도 ----
export const MASTERY_MAX = 50;

/** 숙련 레벨 L 까지 필요한 누적 처치 수: 12 × L × (L+1) / 2  (1 → 12, 5 → 180, 10 → 660, 20 → 2520) */
export function masteryKillsFor(level: number): number {
  return (12 * level * (level + 1)) / 2;
}

export function masteryLevel(kills: number): number {
  let lv = 0;
  while (lv < MASTERY_MAX && kills >= masteryKillsFor(lv + 1)) lv++;
  return lv;
}

/** 숙련 보너스: 레벨마다 공격력 +1%, 5레벨마다 치명타 +1% */
export function masteryBonus(level: number): { atkPct: number; critAdd: number } {
  const lv = Math.max(0, Math.min(MASTERY_MAX, Math.floor(level)));
  return { atkPct: lv * 0.01, critAdd: Math.floor(lv / 5) * 0.01 };
}

export type Mastery = Partial<Record<WeaponType, number>>;

// ---- 연속 처치 ----
/** 다음 처치까지 허용 시간 */
export const COMBO_WINDOW_MS = 4000;
/** 연속 처치 경험치 보너스: 1회당 +2%, 최대 +60% */
export function comboExpBonus(combo: number): number {
  return Math.min(0.6, Math.max(0, combo - 1) * 0.02);
}
/** 보상 고비 */
export const COMBO_MILESTONES = [10, 25, 50, 100, 200];
export function comboMilestoneGold(combo: number, tier: number): number {
  return Math.round(combo * (2 + tier));
}
