/**
 * 성장 체감 장치 (순수 함수): 전투력, 무기 숙련도, 연속 처치.
 *
 * - 전투력: 능력치를 한 숫자로. 장비·레벨·스킬·숙련이 오르면 바로 숫자가 오른다.
 * - 숙련도: 그 무기로 쓰러뜨린 수만큼 영원히 쌓인다 (레벨 상한 이후에도 계속 강해지는 길).
 * - 연속 처치: 짧은 간격으로 계속 잡으면 경험치 보너스, 고비마다 골드 보상.
 */
import type { WeaponType } from '../data/items';
import { MANA } from './mana';
import type { DerivedStats, OptStats } from './progression';

/** 마나가 공격에 보태는 몫 (주력 기술을 더 오래 쓰는 만큼, 최대 +25%) */
export function manaWorth(s: Pick<DerivedStats, 'maxMana' | 'manaRegen' | 'manaHit' | 'manaKill'>): number {
  return Math.min(0.25, Math.max(0, s.manaRegen - MANA.regen) * 0.011 + s.manaHit * 0.018 + s.manaKill * 0.004 + Math.max(0, s.maxMana - MANA.base) * 0.0008);
}

/** 피해 옵션이 전체 피해를 몇 배로 만드나 (켜져 있는 시간 · 차지하는 몫만큼 친 추정) */
export function optWorth(o: OptStats): number {
  return 1 + (o.mainDmg * 0.7 + o.stateDmg * 0.2 + o.ultDmg * 0.2 + o.bossDmg * 0.3 + o.rollDmg * 0.3 + (o.ultCd + o.buffMs + o.buffCd) * 0.15) / 100;
}

/** 장비 비교의 세 줄: 공격 · 생존 · 편의 */
export function sidesOf(s: DerivedStats): { offense: number; defense: number; ease: number } {
  const o = s.opt;
  return {
    offense: (1 + manaWorth(s)) * s.atk * (1 + s.crit * (s.critDmg - 1)) * s.attackSpeed * optWorth(o),
    defense: ((s.maxHp + o.killHp * 6) * (1 + s.def / 100) * (1 + (o.potion * 0.15 + o.trapRes * 0.1) / 100)) / (1 - o.guard / 100),
    ease: s.moveSpeed + (o.dodgeCd + o.gold * 0.5) / 100,
  };
}

/** 전투력 = 공격 쪽 × 12 + 버티기 쪽 × 1.2 + 편의 */
export function powerOf(s: DerivedStats): number {
  const { offense, defense, ease } = sidesOf(s);
  return Math.round(offense * 12 + defense * 1.2 + (ease - 1) * 150);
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

/** 숙련 보너스: 레벨마다 공격력 +0.6%, 5레벨마다 치명타 +1% */
export function masteryBonus(level: number): { atkPct: number; critAdd: number } {
  const lv = Math.max(0, Math.min(MASTERY_MAX, Math.floor(level)));
  return { atkPct: lv * 0.006, critAdd: Math.floor(lv / 5) * 0.01 };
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

// ---- 숙련 해금: 한 무기를 오래 쓰면 새 동작이 열린다 ----
export interface MasteryUnlock {
  lv: number;
  name: string;
  desc: string;
}
export const MASTERY_UNLOCKS: Record<WeaponType, MasteryUnlock[]> = {
  sword: [
    { lv: 5, name: '4연격', desc: '3번째 베기 뒤 강한 찌르기가 이어집니다' },
    { lv: 15, name: '검기', desc: '4초마다 한 번, 묵직한 한 방에 검기가 사방으로 퍼집니다 (공격력 150%)' },
    { lv: 30, name: '일섬', desc: '치명타 피해 1.5배 → 2.1배' },
    { lv: 40, name: '연환', desc: '버프를 쓰면 다음 공격 3번의 피해 +40%' },
    { lv: 50, name: '검성', desc: '검을 들면 버프 · 궁극기 대기시간 −10%' },
  ],
  axe: [
    { lv: 5, name: '회전 내려찍기', desc: '2번째 공격 뒤 360도 내려찍기가 이어집니다' },
    { lv: 15, name: '여진', desc: '4초마다 한 번, 묵직한 한 방 자리에 충격이 또 옵니다 (공격력 150%)' },
    { lv: 30, name: '분쇄', desc: '기절한 적에게 주는 피해 +70%' },
    { lv: 40, name: '대지의 분노', desc: '도끼로 거는 기절 시간 +50%' },
    { lv: 50, name: '거인', desc: '도끼를 들면 궁극기 · 상태 폭발 피해 +25%' },
  ],
  staff: [
    { lv: 5, name: '관통탄', desc: '마법탄이 적 하나를 뚫고 더 날아갑니다' },
    { lv: 15, name: '서리 폭발', desc: '4초마다 한 번, 묵직한 한 방 자리에 서리가 터집니다 (공격력 150%, 느려짐)' },
    { lv: 30, name: '삼중탄', desc: '3번째 큰 마법탄이 세 갈래로 날아갑니다' },
    { lv: 40, name: '마력 순환', desc: '궁극기로 적을 쓰러뜨릴 때마다 궁극기 대기 −1초' },
    { lv: 50, name: '대마법사', desc: '지팡이를 들면 궁극기 · 상태 폭발 피해 +25%' },
  ],
};

export interface MasteryPerks {
  /** 1단계: 새 연속 공격 */
  combo: boolean;
  /** 2단계: 기술 강화 */
  skill: boolean;
  /** 3단계: 궁극 */
  cap: boolean;
}

export function masteryPerks(level: number): MasteryPerks {
  return { combo: level >= 5, skill: level >= 15, cap: level >= 30 };
}

/** 방금 오른 숙련 레벨에서 열린 해금 (없으면 null) */
export function unlockAt(weapon: WeaponType, level: number): MasteryUnlock | null {
  return MASTERY_UNLOCKS[weapon].find((u) => u.lv === level) ?? null;
}

/** 다음 해금 */
export function nextUnlock(weapon: WeaponType, level: number): MasteryUnlock | null {
  return MASTERY_UNLOCKS[weapon].find((u) => u.lv > level) ?? null;
}
