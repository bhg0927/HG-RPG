/**
 * 보석 규칙 (순수 함수): 이름, 홈, 합치기, 떨어뜨리기.
 */
import { GEM_GRADE_NAMES, GEM_MAX_GRADE, GEM_TYPES, GEMS, mergeGold, type GemType } from '../data/gems';
import type { Item } from '../data/items';
import type { Rng } from './loot';

export type GemBag = Record<string, number>;

export function gemKey(type: GemType, grade: number): string {
  return `${type}${grade}`;
}

export function parseGem(key: string): { type: GemType; grade: number } | null {
  const m = /^([a-z]+)([1-5])$/.exec(key);
  if (!m || !(GEM_TYPES as string[]).includes(m[1])) return null;
  return { type: m[1] as GemType, grade: Number(m[2]) };
}

export function gemName(key: string): string {
  const g = parseGem(key);
  if (!g) return '?';
  const pre = GEM_GRADE_NAMES[g.grade];
  return `${pre ? pre + ' ' : ''}${GEMS[g.type].name}`;
}

export function gemStat(key: string): { stat: string; value: number } | null {
  const g = parseGem(key);
  if (!g) return null;
  return { stat: GEMS[g.type].stat, value: GEMS[g.type].values[g.grade - 1] };
}

/** 홈 수: 희귀 1, 전설 2 */
export function socketCount(item: Item): number {
  return item.rarity >= 3 ? 2 : item.rarity === 2 ? 1 : 0;
}

export function canMerge(bag: GemBag, key: string, gold: number): boolean {
  const g = parseGem(key);
  return !!g && g.grade < GEM_MAX_GRADE && (bag[key] ?? 0) >= 3 && gold >= mergeGold(g.grade);
}

/** 3개 → 한 등급 위 1개. 새 보석 키를 돌려준다 (bag 을 바꾼다) */
export function merge(bag: GemBag, key: string): string | null {
  const g = parseGem(key);
  if (!g || g.grade >= GEM_MAX_GRADE || (bag[key] ?? 0) < 3) return null;
  bag[key] -= 3;
  if (bag[key] <= 0) delete bag[key];
  const up = gemKey(g.type, g.grade + 1);
  bag[up] = (bag[up] ?? 0) + 1;
  return up;
}

export type GemSource = 'normal' | 'champion' | 'boss';

/** 몬스터가 떨어뜨리는 보석. tier = 지도 단계 (시련의 굴은 층으로 환산) */
export function rollGem(tier: number, source: GemSource, rng: Rng, fortune = 0): string | null {
  const chance = (source === 'boss' ? 1 : source === 'champion' ? 0.45 : 0.033) * (1 + fortune);
  if (rng() >= chance) return null;
  let grade = 1 + Math.floor((Math.max(1, tier) - 1) / 3);
  if (rng() < 0.3) grade--;
  if (source === 'boss') grade++;
  grade = Math.max(1, Math.min(source === 'boss' ? 4 : 3, grade));
  const type = GEM_TYPES[Math.floor(rng() * GEM_TYPES.length)];
  return gemKey(type, grade);
}

export function sanitizeGemBag(raw: unknown): GemBag {
  const out: GemBag = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseGem(k) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    const n = Math.max(0, Math.min(999, Math.floor(v)));
    if (n > 0) out[k] = n;
  }
  return out;
}

/** 보석 그림 색 */
export function gemColor(key: string): string {
  const g = parseGem(key);
  return g ? GEMS[g.type].color : '#ffffff';
}

/** 장비에 박힌 보석을 주머니로 돌려준다 (팔기·버리기 전에). 돌려준 개수 */
export function returnGems(bag: GemBag, item: Item): number {
  const gems = item.gems ?? [];
  for (const g of gems) if (parseGem(g)) bag[g] = (bag[g] ?? 0) + 1;
  delete item.gems;
  return gems.length;
}
