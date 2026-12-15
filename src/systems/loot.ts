/**
 * 전리품 뽑기. 난수 함수(rng)를 받아서 테스트에서 결과를 고정할 수 있다.
 */
import type { MaterialId, Materials } from '../data/crafting';
import { AFFIXES, ITEM_BASES, RARITIES, type Item, type ItemBase, type Rarity, type Slot, type StatKey, type WeaponType } from '../data/items';

export type Rng = () => number;

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pickWeighted<T>(list: readonly T[], weight: (t: T) => number, rng: Rng): T {
  const total = list.reduce((s, t) => s + weight(t), 0);
  let r = rng() * total;
  for (const t of list) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return list[list.length - 1];
}

export function rollRarity(rng: Rng, minRarity: Rarity = 0): Rarity {
  const options = RARITIES.map((r, i) => ({ i: i as Rarity, w: r.weight })).filter((o) => o.i >= minRarity);
  return pickWeighted(options, (o) => o.w, rng).i;
}

let uidCounter = 0;
export function newUid(rng: Rng = Math.random): string {
  uidCounter = (uidCounter + 1) % 1296;
  return Date.now().toString(36) + uidCounter.toString(36) + Math.floor(rng() * 1e6).toString(36);
}

export interface MakeItemOptions {
  minRarity?: Rarity;
  allowBoss?: boolean;
  baseId?: string;
  rarity?: Rarity;
  slot?: Slot;
  /** 무기 종류 고정 */
  weapon?: WeaponType;
}

/** 기본 아이템은 6단계까지. 그보다 깊으면 6단계 아이템에 더 센 옵션이 붙는다 */
export const MAX_BASE_TIER = 7;

/** 단계(tier)에 맞는 아이템 하나 */
export function makeItem(tier: number, rng: Rng, opts: MakeItemOptions = {}): Item {
  let base = opts.baseId ? ITEM_BASES.find((b) => b.id === opts.baseId) : undefined;
  if (!base) {
    const top = Math.max(1, Math.min(tier, MAX_BASE_TIER));
    const fits = (b: ItemBase) =>
      b.tier >= 1 &&
      (!b.bossOnly || opts.allowBoss) &&
      (!opts.slot || b.slot === opts.slot) &&
      (!opts.weapon || (b.slot === 'weapon' && (b.weapon ?? 'sword') === opts.weapon));
    let candidates = ITEM_BASES.filter((b) => fits(b) && b.tier <= top && b.tier >= top - 1);
    if (candidates.length === 0) {
      // 그 단계에 없는 종류 (예: 낮은 단계의 도끼) → 가장 가까운 단계
      const all = ITEM_BASES.filter((b) => fits(b) && !b.bossOnly);
      const near = Math.min(...all.map((b) => Math.abs(b.tier - top)));
      candidates = all.filter((b) => Math.abs(b.tier - top) === near);
    }
    // 보스 전용은 잘 안 나오게, 높은 단계가 조금 더 잘 나오게
    base = pickWeighted(candidates, (b) => (b.bossOnly ? 1.5 : b.tier === top ? 2 : 1), rng);
  }
  const rarity = opts.rarity ?? rollRarity(rng, opts.minRarity ?? 0);
  const affixTier = Math.max(0, tier);
  const pool = Object.keys(AFFIXES) as StatKey[];
  const affixes = [];
  for (let i = 0; i < RARITIES[rarity].affixes && pool.length > 0; i++) {
    const stat = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const def = AFFIXES[stat];
    affixes.push({ stat, value: randInt(rng, def.min, def.max) + def.perTier * affixTier });
  }
  return { uid: newUid(rng), base: base.id, rarity, tier: affixTier, affixes, plus: 0 };
}

export interface DropTable {
  exp: number;
  gold: [number, number];
  itemChance: number;
  potionChance: number;
  minRarity?: Rarity;
  allowBoss?: boolean;
  /** 확정 물약 수 */
  potions?: number;
  materials?: { id: MaterialId; chance: number; min: number; max: number }[];
}

export interface Drop {
  exp: number;
  gold: number;
  items: Item[];
  potions: number;
  materials: Materials;
}

export function rollDrop(table: DropTable, tier: number, rng: Rng): Drop {
  const items: Item[] = [];
  if (rng() < table.itemChance) {
    items.push(makeItem(tier, rng, { minRarity: table.minRarity, allowBoss: table.allowBoss }));
  }
  const potions = (table.potions ?? 0) + (rng() < table.potionChance ? 1 : 0);
  const materials: Materials = {};
  for (const m of table.materials ?? []) {
    if (rng() < m.chance) materials[m.id] = (materials[m.id] ?? 0) + randInt(rng, m.min, m.max);
  }
  return { exp: table.exp, gold: randInt(rng, table.gold[0], table.gold[1]), items, potions, materials };
}

/** 테스트·지도 장식용 결정적 난수 */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
