/**
 * 아이템 계산 (화면과 분리된 순수 함수).
 */
import {
  AWK_MULT,
  BASE_BY_ID,
  EXTRA_SLOTS,
  MAX_PLUS,
  affixRange,
  type Affix,
  MINUS_STATS,
  PERCENT_STATS,
  RISE_MULT,
  RARITIES,
  STAT_LABEL,
  type Item,
  type ItemBase,
  type StatKey,
  type WeaponType,
} from '../data/items';

import type { Recipe } from '../data/crafting';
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

/** 각성 · 승급한 장비의 기본 능력치 배율 */
function awkMult(item: Item): number {
  return (item.awk ? (AWK_MULT[getBase(item).tier] ?? 1) : 1) * (item.up ? RISE_MULT : 1);
}

/** 승급할 수 있는 장비: 8단계이거나, 각성해서 8단계만큼 강한 것 */
export function canRise(item: Item): boolean {
  return !item.up && (getBase(item).tier === 8 || !!item.awk);
}

/** 승급 비용 (무기 · 갑옷 · 장신구 / 나머지 부위) */
export function riseCost(item: Item): Recipe {
  const small = EXTRA_SLOTS.includes(getBase(item).slot);
  return { id: 'rise', name: '승급', desc: '8단계 장비를 9단계로', kind: 'rise', cost: small ? { rime: 6, ore: 3 } : { rime: 10, ore: 6 }, gold: small ? 2500 : 5000 };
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
  return `${plus}${item.up ? '서리 벼린 ' : ''}${item.awk ? '각성한 ' : ''}${getBase(item).name}`;
}

export function formatStat(stat: StatKey, value: number): string {
  const sign = MINUS_STATS.has(stat) ? '−' : value >= 0 ? '+' : '';
  return `${STAT_LABEL[stat]} ${sign}${Number(value.toFixed(1))}${PERCENT_STATS.has(stat) ? '%' : ''}`;
}

/** 옵션 한 줄: 글 · 그 단계의 범위 · 범위 안의 자리(0~1) */
export function affixInfo(a: Affix, tier: number): { text: string; range: string; top: number } {
  const [lo, hi] = affixRange(a.stat, tier);
  return { text: formatStat(a.stat, a.value), range: `${lo}~${hi}`, top: hi > lo ? Math.min(1, Math.max(0, (a.value - lo) / (hi - lo))) : 1 };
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

/** 한 번에 팔아도 되는 장비인지: 전설 · 세트 · 지역 한정 · 강화 · 보석 · 지금보다 강한 장비(gain > 0)는 남긴다 */
export function bulkSellable(item: Item, gain: number): boolean {
  return item.rarity < 3 && item.plus === 0 && !item.awk && !item.up && !item.gems?.length && !SET_OF_BASE[item.base] && !getBase(item).region && gain <= 0;
}

/** 강화 비용 (현재 +n → +n+1). 새 부위 넷은 절반 */
export function enhanceCost(item: Item): number {
  const base = getBase(item);
  const half = EXTRA_SLOTS.includes(base.slot) ? 0.5 : 1;
  return Math.round((20 + base.tier * 15) * (item.plus + 1) * RARITIES[item.rarity].mult * half);
}

/** 강화 성공 확률. 실패해도 단계가 내려가지는 않는다 */
export function enhanceChance(plus: number): number {
  if (plus >= MAX_PLUS) return 0;
  const table = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
  return table[plus];
}

/** 이 장비를 +from 에서 +to 까지 올리는 데 드는 평균 골드 (실패까지 셈). refund: 실패할 때 돌려받는 비율 */
export function enhanceWorth(item: Item, from: number, to: number, refund = 0): number {
  let sum = 0;
  for (let n = from; n < to; n++) sum += enhanceCost({ ...item, plus: n }) * (1 + (1 / enhanceChance(n) - 1) * (1 - refund));
  return sum;
}

/** 강화 옮기기: 같은 부위이고 가져올 쪽이 더 높아야 한다 */
export function canTransfer(from: Item, to: Item): boolean {
  return from.uid !== to.uid && getBase(from).slot === getBase(to).slot && from.plus > to.plus;
}

/**
 * 강화 옮기기 비용: 직접 올릴 때와 값어치의 차이. 비슷한 장비끼리는 10%만.
 * (싼 장비를 강화해서 비싼 장비로 옮기는 지름길을 막는다)
 */
export function transferCost(from: Item, to: Item, refund = 0): number {
  const need = enhanceWorth(to, to.plus, from.plus, refund);
  return Math.round(Math.max(need * 0.1, need - enhanceWorth(from, 0, from.plus, refund)));
}

/** 비교용: 두 장비의 강화를 높은 쪽으로 맞춘 사본 (원래 장비는 그대로) */
export function evenedPlus(a: Item, b: Item): [Item, Item] {
  const plus = Math.max(a.plus, b.plus);
  return [{ ...a, plus }, { ...b, plus }];
}

/** 강화 단계를 옮긴다. 원래 장비는 +0 이 된다 */
export function transferPlus(from: Item, to: Item): boolean {
  if (!canTransfer(from, to)) return false;
  to.plus = from.plus;
  from.plus = 0;
  return true;
}

/** 무기 종류 (무기가 없으면 검으로 친다) */
export function weaponTypeOf(item: Item | undefined): WeaponType {
  return (item && getBase(item).weapon) || 'sword';
}
