/**
 * 레벨과 능력치 계산 (순수 함수).
 */
import { ASPD_CAP } from '../config';
import { type Item, OPT_CAP, OPT_KEYS, type OptKey } from '../data/items';
import type { SkillRanks } from '../data/skills';
import { itemStats } from './items';
import { masteryBonus } from './growth';
import { skillEffects } from './skills';
import { rewardScale } from './levels';
import { baseMana, MANA } from './mana';

export const MAX_LEVEL = 80;

/**
 * 다음 레벨까지 필요한 경험치.
 * "그 레벨에 맞는 지역의 보통 몬스터를 몇 마리 잡아야 하나"로 정한다:
 * 3레벨 약 12마리 → 20레벨 약 32마리 → 44레벨 약 61마리.
 * 44부터는 다시 줄어 57레벨 뒤로 25마리: 긴 겨울(44 → 80)이 본편보다 길어지지 않게.
 */
export function expToNext(level: number): number {
  const L = Math.max(1, level);
  const kills = L <= 44 ? 8 + 1.2 * L : Math.max(25, 60.8 * Math.pow(0.93, L - 44));
  const mobExp = 7 + 0.6 * L;
  return Math.round(kills * mobExp * rewardScale(L).exp);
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

/** 잠깐 효과(광란 · 함성 …)까지 더한 공격 속도. 배율이 아니라 더하기 */
export function totalAttackSpeed(base: number, buffs: number[]): number {
  return Math.min(ASPD_CAP.total, buffs.reduce((a, b) => a + b, base));
}

export interface DerivedStats {
  maxHp: number;
  atk: number;
  def: number;
  /** 0 ~ 1 */
  crit: number;
  /** 치명타가 터졌을 때 배율 (1.5 + 상한을 넘은 치명타의 절반) */
  critDmg: number;
  /** 배율 (1 = 기본) */
  moveSpeed: number;
  attackSpeed: number;
  maxMana: number;
  /** 초당 마나 회복 (기본 포함) */
  manaRegen: number;
  /** 적중 · 처치 때 마나 (장비 몫만) */
  manaHit: number;
  manaKill: number;
  /** 부위 옵션 합계 (상한까지) */
  opt: OptStats;
}

export type OptStats = Record<OptKey, number>;

export function baseStats(level: number) {
  return {
    maxHp: 100 + 12 * (level - 1),
    atk: 10 + 2 * (level - 1),
    def: 5 + (level - 1),
  };
}

export const CRIT_BASE = 0.1;
export const CRIT_CAP = 0.6;
export const CRIT_DMG = 1.5;
/** 상한을 넘은 치명타 확률이 치명타 피해로 바뀌는 비율 */
export const CRIT_OVERFLOW = 0.5;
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
  const opt = Object.fromEntries(OPT_KEYS.map((k) => [k, 0])) as OptStats;
  const mana = { max: baseMana(level), regen: MANA.regen, hit: 0, kill: 0 };
  for (const item of equipped) {
    const s = itemStats(item);
    hp += s.hp ?? 0;
    atk += s.atk ?? 0;
    def += s.def ?? 0;
    crit += s.crit ?? 0;
    move += s.moveSpeed ?? 0;
    aspd += s.attackSpeed ?? 0;
    mana.max += s.mana ?? 0;
    mana.regen += s.manaRegen ?? 0;
    mana.hit += s.manaHit ?? 0;
    mana.kill += s.manaKill ?? 0;
    for (const k of OPT_KEYS) opt[k] = Math.min(OPT_CAP[k], opt[k] + (s[k] ?? 0));
  }
  const rawCrit = CRIT_BASE + crit / 100 + fx.critAdd + mb.critAdd + (bonus.critAdd ?? 0);
  return {
    maxHp: Math.round((b.maxHp + hp) * (1 + fx.hpPct + (bonus.hpPct ?? 0))),
    atk: Math.round((b.atk + atk) * (1 + fx.atkPct + mb.atkPct + (bonus.atkPct ?? 0))),
    def: b.def + def + fx.defAdd + (bonus.defAdd ?? 0),
    crit: Math.min(CRIT_CAP, rawCrit),
    critDmg: CRIT_DMG + Math.max(0, rawCrit - CRIT_CAP) * CRIT_OVERFLOW + opt.critDmg / 100,
    moveSpeed: Math.min(SPEED_CAP, 1 + move / 100 + fx.movePct + (bonus.movePct ?? 0)),
    attackSpeed: Math.min(ASPD_CAP.base, 1 + aspd / 100 + fx.aspdPct + (bonus.aspdPct ?? 0)),
    maxMana: mana.max,
    manaRegen: mana.regen,
    manaHit: mana.hit,
    manaKill: mana.kill,
    opt,
  };
}
