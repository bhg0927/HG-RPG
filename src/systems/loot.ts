/**
 * 전리품 뽑기. 난수 함수(rng)를 받아서 테스트에서 결과를 고정할 수 있다.
 */
import type { MaterialId, Materials } from '../data/crafting';
import { affixWeight, ITEM_BASES, OWN_RARITY, RARITIES, rollAffix, SLOT_AFFIXES, slotPool, SLOTS, type Affix, type Item, type ItemBase, type Rarity, type Slot, type StatKey, type WeaponType } from '../data/items';
import { POWERS, type PowerId } from '../data/powers';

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

/** luck: 희귀·전설 가중치 배율 */
export function rollRarity(rng: Rng, minRarity: Rarity = 0, luck = 1): Rarity {
  const options = RARITIES.map((r, i) => ({ i: i as Rarity, w: r.weight * (i >= 2 ? luck : 1) })).filter((o) => o.i >= minRarity);
  return pickWeighted(options, (o) => o.w, rng).i;
}

/** 전설이 안 나온 채 장비가 이만큼 떨어지면 다음 장비는 반드시 전설 */
export const PITY_MAX = 90;
/** 전설 없이 떨어진 장비 수에 따른 행운 (점점 잘 나온다) */
export function pityLuck(pity: number): number {
  return 1 + Math.max(0, pity) / 40;
}

/** 전설 고유 효과 고르기 (부위에 맞는 것) */
export function rollPower(slot: Slot, rng: Rng): PowerId {
  const list = POWERS.filter((p) => p.slot === slot && !p.only);
  return list[Math.floor(rng() * list.length)].id;
}

/** 4단계부터 무기가 나오는 비율. 나머지 부위는 고르게 나눈다 (그 전에는 모두 고르게) */
export const WEAPON_SHARE = 0.34;
/** 부위를 먼저 고른다: 장비 종류 수와 상관없이 원하는 부위를 노릴 수 있게 */
export function rollSlot(tier: number, rng: Rng): Slot {
  const rest = SLOTS.length - 1;
  const weapon = tier >= 4 ? WEAPON_SHARE : 1 / SLOTS.length;
  return pickWeighted(SLOTS, (s) => (s === 'weapon' ? weapon : (1 - weapon) / rest), rng);
}

/** 칸이 늘어난 만큼 장비가 더 자주 떨어진다 */
export const ITEM_DROP_MULT = 1.7;

let uidCounter = 0;
export function newUid(rng: Rng = Math.random): string {
  uidCounter = (uidCounter + 1) % 1296;
  return Date.now().toString(36) + uidCounter.toString(36) + Math.floor(rng() * 1e6).toString(36);
}

/** 그 부위의 옵션 n개: 종류는 겹치지 않게 (taken = 이미 있는 종류) */
export function rollAffixes(slot: Slot, n: number, tier: number, rng: Rng, taken: readonly StatKey[] = []): Affix[] {
  let pool = slotPool(slot).filter((s) => !taken.includes(s));
  const out: Affix[] = [];
  while (out.length < n && pool.length > 0) {
    const stat = pickWeighted(pool, affixWeight, rng);
    pool = pool.filter((s) => s !== stat);
    out.push(rollAffix(stat, tier, rng()));
  }
  return out;
}

/** 부위 전용 옵션 한 줄 */
export function rollOwn(slot: Slot, tier: number, rng: Rng, taken: readonly StatKey[]): Affix {
  const pool = SLOT_AFFIXES[slot].own.filter((s) => !taken.includes(s));
  return { ...rollAffix(pickWeighted(pool, affixWeight, rng), tier, rng()), own: true };
}

/**
 * 장비 하나의 옵션 전부: 등급만큼 + 희귀부터 전용 한 줄(맨 끝).
 * keep = 잠근 줄 (그대로 두고 나머지만 새로 뽑는다)
 */
export function rollItemAffixes(slot: Slot, rarity: Rarity, tier: number, rng: Rng, keep?: { affix: Affix; index: number }): Affix[] {
  const locked = keep?.affix;
  const n = RARITIES[rarity].affixes;
  // 전용 줄을 먼저 정해야 보통 옵션이 전용 종류를 모두 써 버리지 않는다
  const own = rarity < OWN_RARITY ? null : locked?.own ? locked : rollOwn(slot, tier, rng, locked ? [locked.stat] : []);
  const taken = [own?.stat, locked?.stat].filter((s): s is StatKey => !!s);
  const out = rollAffixes(slot, n - (locked && !locked.own ? 1 : 0), tier, rng, taken);
  if (locked && !locked.own) out.splice(Math.min(keep!.index, out.length), 0, locked);
  return own ? [...out, own] : out;
}

export interface MakeItemOptions {
  minRarity?: Rarity;
  allowBoss?: boolean;
  baseId?: string;
  rarity?: Rarity;
  slot?: Slot;
  /** 무기 종류 고정 */
  weapon?: WeaponType;
  /** 희귀·전설 가중치 배율 */
  luck?: number;
}

/** 기본 아이템은 6단계까지. 그보다 깊으면 6단계 아이템에 더 센 옵션이 붙는다 */
export const MAX_BASE_TIER = 8;

/** 단계(tier)에 맞는 아이템 하나 */
export function makeItem(tier: number, rng: Rng, opts: MakeItemOptions = {}): Item {
  let base = opts.baseId ? ITEM_BASES.find((b) => b.id === opts.baseId) : undefined;
  if (!base) {
    const top = Math.max(1, Math.min(tier, MAX_BASE_TIER));
    const slot = opts.slot ?? (opts.weapon ? 'weapon' : rollSlot(top, rng));
    const fits = (b: ItemBase) =>
      b.tier >= 1 &&
      (!b.bossOnly || opts.allowBoss) &&
      !b.sealed &&
      !b.region &&
      b.slot === slot &&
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
  const rarity = opts.rarity ?? rollRarity(rng, opts.minRarity ?? 0, opts.luck ?? 1);
  const affixTier = Math.max(0, tier);
  const affixes = rollItemAffixes(base.slot, rarity, affixTier, rng);
  const item: Item = { uid: newUid(rng), base: base.id, rarity, tier: affixTier, affixes, plus: 0 };
  const power = base.power ?? (rarity >= 3 ? rollPower(base.slot, rng) : undefined);
  if (power) item.power = power;
  return item;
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

export interface DropLuck {
  /** 장비가 떨어질 확률 배율 */
  itemChance?: number;
  /** 희귀·전설 가중치 배율 */
  luck?: number;
  /** 전설 없이 떨어진 장비 수 (PITY_MAX 이상이면 전설 확정) */
  pity?: number;
}

export function rollDrop(table: DropTable, tier: number, rng: Rng, dl: DropLuck = {}): Drop {
  const items: Item[] = [];
  if (rng() < table.itemChance * ITEM_DROP_MULT * (dl.itemChance ?? 1)) {
    const pity = dl.pity ?? 0;
    items.push(
      makeItem(tier, rng, {
        minRarity: table.minRarity,
        allowBoss: table.allowBoss,
        luck: (dl.luck ?? 1) * pityLuck(pity),
        rarity: pity >= PITY_MAX ? 3 : undefined,
      }),
    );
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
