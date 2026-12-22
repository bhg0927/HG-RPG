/**
 * 아이템 계산 (화면과 분리된 순수 함수).
 */
import {
  AWK_MULT,
  BASE_BY_ID,
  MAX_PLUS,
  PERCENT_STATS,
  RARITIES,
  STAT_LABEL,
  type Item,
  type ItemBase,
  type StatKey,
  type WeaponType,
} from '../data/items';

import { SET_OF_BASE } from '../data/sets';
import { gemStat } from './gems';

export type StatMap = Partial<Record<StatKey, number>>;

export function getBase(item: Item): ItemBase {
  const b = BASE_BY_ID[item.base];
  if (!b) throw new Error(`알 수 없는 아이템: ${item.base}`);
  return b;
}

/** 강화 1단계당 기본 능력치 +10% */
export const PLUS_BONUS = 0.1;

/** 각성한 세트 조각의 기본 능력치 배율 */
function awkMult(item: Item): number {
  return item.awk ? (AWK_MULT[getBase(item).tier] ?? 1) : 1;
}

/** 아이템 하나가 주는 능력치 합계 */
export function itemStats(item: Item): StatMap {
  const base = getBase(item);
  const mult = RARITIES[item.rarity].mult * (1 + PLUS_BONUS * item.plus) * awkMult(item);
  const out: StatMap = {};
  for (const [k, v] of Object.entries(base.stats) as [StatKey, number][]) {
    out[k] = Math.round(v * mult);
  }
  for (const a of item.affixes) out[a.stat] = (out[a.stat] ?? 0) + a.value;
  for (const g of item.gems ?? []) {
    const gs = gemStat(g);
    if (gs) out[gs.stat as StatKey] = (out[gs.stat as StatKey] ?? 0) + gs.value;
  }
  return out;
}

export function itemName(item: Item): string {
  const plus = item.plus > 0 ? `+${item.plus} ` : '';
  return `${plus}${item.awk ? '각성한 ' : ''}${getBase(item).name}`;
}

export function rarityColor(item: Item): string {
  return RARITIES[item.rarity].color;
}

export function formatStat(stat: StatKey, value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${STAT_LABEL[stat]} ${sign}${value}${PERCENT_STATS.has(stat) ? '%' : ''}`;
}

/** 표시용 능력치 줄 (기본 능력치 먼저, 옵션은 따로) */
export function statLines(item: Item): { base: string[]; affix: string[] } {
  const base = getBase(item);
  const mult = RARITIES[item.rarity].mult * (1 + PLUS_BONUS * item.plus) * awkMult(item);
  return {
    base: (Object.entries(base.stats) as [StatKey, number][]).map(([k, v]) => formatStat(k, Math.round(v * mult))),
    affix: item.affixes.map((a) => formatStat(a.stat, a.value)),
  };
}

export function sellPrice(item: Item): number {
  const base = getBase(item);
  return Math.max(1, Math.round(base.price * 0.3 * RARITIES[item.rarity].mult * (1 + item.plus * 0.25) + item.affixes.length * 5 + (item.power ? 150 : 0)));
}

/** 한 번에 팔아도 되는 장비인지: 전설 · 세트 · 강화 · 보석 · 지금보다 강한 장비(gain > 0)는 남긴다 */
export function bulkSellable(item: Item, gain: number): boolean {
  return item.rarity < 3 && item.plus === 0 && !item.awk && !item.gems?.length && !SET_OF_BASE[item.base] && gain <= 0;
}

/** 강화 비용 (현재 +n → +n+1) */
export function enhanceCost(item: Item): number {
  const base = getBase(item);
  return Math.round((20 + base.tier * 15) * (item.plus + 1) * RARITIES[item.rarity].mult);
}

/** 강화 성공 확률. 실패해도 단계가 내려가지는 않는다 */
export function enhanceChance(plus: number): number {
  if (plus >= MAX_PLUS) return 0;
  const table = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
  return table[plus];
}

/** 무기 종류 (무기가 없으면 검으로 친다) */
export function weaponTypeOf(item: Item | undefined): WeaponType {
  return (item && getBase(item).weapon) || 'sword';
}
