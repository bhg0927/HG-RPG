/**
 * 제작 규칙 (순수 함수).
 */
import { MATERIAL_IDS, type Materials, type Recipe } from '../data/crafting';
import { BASE_BY_ID, type Affix, type Item } from '../data/items';
import { rollItemAffixes, type Rng } from './loot';

export interface Wallet {
  gold: number;
  materials: Materials;
}

export function canAfford(w: Wallet, r: Recipe): boolean {
  if (w.gold < r.gold) return false;
  return MATERIAL_IDS.every((m) => (w.materials[m] ?? 0) >= (r.cost[m] ?? 0));
}

/** 비용을 치른다. 모자라면 false 이고 아무것도 바뀌지 않는다 */
export function pay(w: Wallet, r: Recipe): boolean {
  if (!canAfford(w, r)) return false;
  w.gold -= r.gold;
  for (const m of MATERIAL_IDS) {
    const c = r.cost[m] ?? 0;
    if (c > 0) w.materials[m] = (w.materials[m] ?? 0) - c;
  }
  return true;
}

export function addMaterials(w: Wallet, got: Materials) {
  for (const m of MATERIAL_IDS) {
    const n = got[m] ?? 0;
    if (n > 0) w.materials[m] = Math.min(999, (w.materials[m] ?? 0) + n);
  }
}

/** 옵션을 새로 뽑는다. lock = 그대로 둘 줄 번호 (옛 장비도 다시 뽑으면 전용 옵션 줄이 생긴다) */
export function rerollAffixes(item: Item, rng: Rng, lock: number | null = null): Affix[] {
  const affix = lock === null ? undefined : item.affixes[lock];
  return rollItemAffixes(BASE_BY_ID[item.base].slot, item.rarity, item.tier, rng, affix && { affix, index: lock! });
}

/** 대장간에서 만드는 장비의 단계: 2에서 시작해 보스 다섯을 잡을 때마다 +1, 시련의 굴 4층마다 +1 (최대 8). 9단계는 큰사슴을 잡은 뒤 */
export function craftTier(chiefDefeated: boolean, deepest: number, wolfDefeated = false, golemDefeated = false, hydraDefeated = false, dragonDefeated = false, stagDefeated = false): number {
  if (stagDefeated) return 9;
  return Math.min(8, 2 + (chiefDefeated ? 1 : 0) + (wolfDefeated ? 1 : 0) + (golemDefeated ? 1 : 0) + (hydraDefeated ? 1 : 0) + (dragonDefeated ? 1 : 0) + Math.floor(deepest / 4));
}
