/**
 * 지역 한정 장비 규칙 (순수 함수): 넓은 지역마다 다섯 개, 그 지역에서만 나온다.
 * 등급과 상관없이 정해진 고유 효과가 붙어 있어서, 원하는 효과를 노리고 찾아갈 수 있다.
 */
import { BASE_BY_ID, type Item, ITEM_BASES, type ItemBase, type RegionId } from '../data/items';
import { MAPS } from '../data/maps';
import { makeItem, type Rng } from './loot';

export const REGIONS: RegionId[] = ['field', 'forest', 'mine', 'swamp', 'volcano'];
export const REGIONAL = Object.fromEntries(REGIONS.map((r) => [r, ITEM_BASES.filter((b) => b.region === r && !b.giant)])) as Record<RegionId, ItemBase[]>;

/** 어디서 나오나: 강적 · 야영지 상자 · 보물 상자 · 야영지 대장과 강화 몬스터 · 보통 몬스터 */
export type RegionalSource = 'king' | 'camp' | 'chest' | 'elite' | 'mob';
export const REGIONAL_CHANCE: Record<RegionalSource, number> = { king: 0.3, camp: 0.22, chest: 0.06, elite: 0.05, mob: 0.002 };
/** 이미 가진 것만 남았을 때는 덜 나온다 (가방이 넘치지 않게) */
const AGAIN = 0.5;

const isRegion = (map: string): map is RegionId => map in REGIONAL;

/** 그 지역에서 찾은 개수 */
export const regionalFound = (map: RegionId, found: readonly string[]) => REGIONAL[map].filter((b) => found.includes(b.id)).length;

/**
 * 지역 장비를 뽑는다. 안 나오면 null.
 * 강적의 대표 장비는 강적만 떨어뜨리고, 처음 잡을 때는 반드시 나온다. 나머지는 아직 못 찾은 것부터.
 */
export function rollRegional(map: string, source: RegionalSource, found: readonly string[], rng: Rng, luck = 1, boost = 1): Item | null {
  if (!isRegion(map)) return null;
  const list = REGIONAL[map];
  const signature = list.find((b) => b.king)!;
  const make = (b: ItemBase) => makeItem(b.tier, rng, { baseId: b.id, minRarity: 2, luck });
  if (source === 'king' && !found.includes(signature.id)) return make(signature);
  const pool = source === 'king' ? list : list.filter((b) => !b.king);
  const fresh = pool.filter((b) => !found.includes(b.id));
  if (rng() >= REGIONAL_CHANCE[source] * boost * (fresh.length ? 1 : AGAIN)) return null;
  const from = fresh.length ? fresh : pool;
  return make(from[Math.floor(rng() * from.length)]);
}

/** 「검은 숲 한정」. 지역 장비가 아니면 null */
export function regionTag(baseId: string): string | null {
  const b = BASE_BY_ID[baseId];
  return b?.region ? `${MAPS[b.region].name} ${b.giant ? '거인 장비' : '한정'}` : null;
}
