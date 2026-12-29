/**
 * 요새의 편의 기능 규칙 (순수 함수): 분해 · 바꾸기 · 되사기 · 식사 · 허수아비, 그리고 요새 모습.
 */
import { MATERIAL_IDS, type MaterialId, type Materials } from '../data/crafting';
import type { Item } from '../data/items';
import {
  FAIL_REFUND, FINE, FINE_GEM_GRADE, FINE_ORE, FINE_TIER, type FineKind, INN_REST, MATERIAL_HOME, MATERIAL_PRICE, MEAL_BY_ID, MEAL_SHARE, type MealId,
  SALVAGE, SALVAGE_MAT, SOLD_KEEP, SWAP_RATE, SWAP_RATE_ORE,
} from '../data/services';
import { addMaterials, type Wallet } from './crafting';
import { sellPrice } from './items';
import { GEM_TYPES } from '../data/gems';
import { gemKey } from './gems';
import { rewardScale } from './levels';
import { type Drop, makeItem, type Rng, seededRng } from './loot';
import { rollRune } from './techs';

export interface TownState {
  /** 지금 듣는 식사 ('' = 없음) */
  meal: MealId | '';
  /** 그 식사가 한 번 쉬어도 남는가 */
  mealMore: boolean;
  /** 귀한 물건을 마지막으로 산 날 (-1 = 아직) */
  fine: number;
  /** 최근에 판 장비 (새것이 앞) */
  sold: Item[];
}

type Flags = { chiefDefeated: boolean; dragonDefeated: boolean };

export const newTown = (): TownState => ({ meal: '', mealMore: false, fine: -1, sold: [] });

export function sanitizeTown(raw: unknown, item: (r: unknown) => Item | null): TownState {
  const t = newTown();
  if (!raw || typeof raw !== 'object') return t;
  const r = raw as Record<string, unknown>;
  if (typeof r.meal === 'string' && Object.hasOwn(MEAL_BY_ID, r.meal)) t.meal = r.meal as MealId;
  t.mealMore = !!t.meal && r.mealMore === true;
  if (typeof r.fine === 'number' && Number.isInteger(r.fine) && r.fine >= 0) t.fine = r.fine;
  if (Array.isArray(r.sold)) t.sold = r.sold.slice(0, SOLD_KEEP).map(item).filter((i): i is Item => i !== null);
  return t;
}

// ---- 없앤 재건 ----

/** 전에 있던 「요새 재건」에 든 골드 · 재료 (단계마다). 돌려줄 때만 쓴다 */
const OLD_GOLD = [100, 900, 6000];
const OLD_COST: Record<string, Materials[]> = {
  smith: [{ fang: 8 }, { bone: 16 }, { scale: 12 }],
  shop: [{ fang: 10 }, { bone: 12, venom: 12 }, { scale: 12 }],
  inn: [{ fang: 6, pelt: 6 }, { venom: 24 }, { scale: 12 }],
  yard: [{ pelt: 8 }, { bone: 12 }, { scale: 14 }],
  tower: [{ fang: 10, pelt: 4 }, { bone: 10, venom: 24 }, { scale: 12 }],
  hall: [{ fang: 8, pelt: 10 }, { bone: 14, venom: 30 }, { scale: 18 }],
};

/** 옛 저장의 건물 단계에 든 값을 모두 더한다 */
export function rebuildRefund(raw: unknown): { gold: number; materials: Materials } {
  const built = ((raw as { built?: unknown } | null | undefined)?.built ?? {}) as Record<string, unknown>;
  const sum = { gold: 0, materials: {} as Materials };
  for (const [id, costs] of Object.entries(OLD_COST)) {
    const n = built[id];
    if (n !== 1 && n !== 2 && n !== 3) continue;
    costs.slice(0, n).forEach((c, i) => {
      sum.gold += OLD_GOLD[i];
      for (const [m, k] of Object.entries(c) as [MaterialId, number][]) sum.materials[m] = (sum.materials[m] ?? 0) + k;
    });
  }
  return sum;
}

// ---- 모습 ----

export interface TownLook {
  /** 화덕에 불이 붙었나 (족장을 잡으면) */
  forge: boolean;
  /** 성문에 금빛 깃발 (드래곤을 잡으면) */
  crown: boolean;
}

export const townLook = (f: Flags): TownLook => ({ forge: f.chiefDefeated, crown: f.dragonDefeated });

// ---- 대장간 ----

/** 분해하면 돌려받는 재료 */
export function salvage(item: Item): Materials {
  const { mat, ore } = SALVAGE[item.rarity];
  const m = SALVAGE_MAT[Math.min(item.tier, SALVAGE_MAT.length - 1)];
  return { [m]: mat, ...(ore ? { ore } : {}) };
}

/** 강화에 실패하면 돌려받는 골드의 비율 (엔딩 뒤) */
export const failRefund = (f: { dragonDefeated: boolean }) => (f.dragonDefeated ? FAIL_REFUND : 0);

/** 가 본 지역에서 나는 재료 (철광석은 어디서나) */
export function knownMaterials(s: { visited: string[]; deepest: number }): MaterialId[] {
  return MATERIAL_IDS.filter((m) => {
    const home = MATERIAL_HOME[m];
    return !home || home === 'field' || (home === 'deep' ? s.deepest > 0 : s.visited.includes(home));
  });
}

export const swapRate = (to: MaterialId) => (to === 'ore' ? SWAP_RATE_ORE : SWAP_RATE);

/** 재료를 n 번 바꾼다 */
export function swapMaterials(s: Wallet, from: MaterialId, to: MaterialId, n = 1): boolean {
  const need = swapRate(to) * n;
  if (from === to || n < 1 || (s.materials[from] ?? 0) < need || (s.materials[to] ?? 0) + n > 999) return false;
  s.materials[from] = (s.materials[from] ?? 0) - need;
  addMaterials(s, { [to]: n });
  return true;
}

// ---- 잡화점 ----

/** 판 장비를 적어 둔다 (오래된 것부터 잊는다) */
export function rememberSold(t: TownState, item: Item) {
  t.sold = [item, ...t.sold.filter((i) => i.uid !== item.uid)].slice(0, SOLD_KEEP);
}

/** 판 값 그대로 되산다. 골드가 모자라면 null */
export function buyBack(s: { gold: number; town: TownState }, uid: string): Item | null {
  const it = s.town.sold.find((i) => i.uid === uid);
  if (!it || s.gold < sellPrice(it)) return null;
  s.gold -= sellPrice(it);
  s.town.sold = s.town.sold.filter((i) => i !== it);
  return it;
}

export const materialPrice = (craftTier: number) => MATERIAL_PRICE[Math.min(craftTier, MATERIAL_PRICE.length - 1)];

export function buyMaterial(s: Wallet, m: MaterialId, n: number, craftTier: number): boolean {
  const cost = materialPrice(craftTier) * n;
  if (m === 'ore' || n < 1 || s.gold < cost || (s.materials[m] ?? 0) + n > 999) return false;
  s.gold -= cost;
  addMaterials(s, { [m]: n });
  return true;
}

export interface FineGood {
  kind: FineKind;
  price: number;
  item?: Item;
  /** 보석 · 룬 이름 */
  key?: string;
}

/** 그날의 귀한 물건. 같은 날이면 언제 봐도 같다 */
export function fineOf(day: number): FineGood {
  const rng = seededRng(day * 7919 + 101);
  const kinds = Object.keys(FINE) as FineKind[];
  let r = rng() * kinds.reduce((n, k) => n + FINE[k].weight, 0);
  const kind = kinds.find((k) => (r -= FINE[k].weight) < 0) ?? 'ore';
  const good: FineGood = { kind, price: FINE[kind].price };
  if (kind === 'gear') good.item = makeItem(FINE_TIER, rng, { rarity: 2 });
  if (kind === 'gem') good.key = gemKey(GEM_TYPES[Math.floor(rng() * GEM_TYPES.length)], FINE_GEM_GRADE);
  if (kind === 'rune') good.key = rollRune(60, 'boss', rng)!;
  return good;
}

/** 귀한 물건을 산다 (엔딩 뒤). 못 사면 null 이고 아무것도 바뀌지 않는다. 장비는 돌려주기만 하고 가방에 넣는 것은 부르는 쪽이 */
export function buyFine(s: Wallet & { town: TownState; flags: { dragonDefeated: boolean }; gems: Record<string, number>; techs: { bag: Record<string, number> } }, day: number): FineGood | null {
  const g = fineOf(day);
  if (!s.flags.dragonDefeated || s.town.fine >= day || s.gold < g.price) return null;
  s.gold -= g.price;
  s.town.fine = day;
  if (g.kind === 'ore') addMaterials(s, { ore: FINE_ORE });
  if (g.kind === 'gem') s.gems[g.key!] = (s.gems[g.key!] ?? 0) + 1;
  if (g.kind === 'rune') s.techs.bag[g.key!] = (s.techs.bag[g.key!] ?? 0) + 1;
  return g;
}

// ---- 여관 ----

/** 식사를 먹는다. 한 번은 쉬어도 남는다 */
export function eatMeal(t: TownState, meal: MealId) {
  t.meal = meal;
  t.mealMore = true;
}

/** 쉬었을 때: 새로 먹은 것이 있으면 그것, 없으면 남은 횟수를 하나 쓴다 */
export function restMeal(t: TownState, meal: MealId | '') {
  if (meal) return eatMeal(t, meal);
  if (!t.mealMore) t.meal = '';
  t.mealMore = false;
}

/** 식사가 언제까지 가나 */
export const mealUntil = (t: TownState) => (t.mealMore ? '두 번 쉴 때까지' : '다음에 쉴 때까지');

export const restPrice = (level: number) => Math.round((INN_REST * rewardScale(level).gold) / 5) * 5;
export const mealPrice = (level: number) => Math.round((restPrice(level) * MEAL_SHARE) / 5) * 5;

/** 식사 효과를 전리품에 더한다. 재료 · 물약은 하나마다 확률로 하나 더 */
export function mealDrop(drop: Drop, meal: MealId | '', rng: Rng): Drop {
  if (!meal) return drop;
  const { kind, bonus } = MEAL_BY_ID[meal];
  const more = (n: number) => {
    let k = n;
    for (let i = 0; i < n; i++) if (rng() < bonus) k++;
    return k;
  };
  if (kind === 'gold') return { ...drop, gold: Math.floor(drop.gold * (1 + bonus) + rng()) };
  if (kind === 'potion') return { ...drop, potions: more(drop.potions) };
  return { ...drop, materials: Object.fromEntries(Object.entries(drop.materials).map(([m, n]) => [m, more(n ?? 0)])) };
}

// ---- 훈련장 ----

/** 용병 훈련에 드는 뼛조각: 절반 (올림) */
export const trainBones = (bones: number) => Math.ceil(bones / 2);

/** 허수아비: 첫 타부터 정한 시간 동안 들어간 피해를 센다 */
export class DamageMeter {
  private from = -1;
  total = 0;
  hits = 0;
  /** 끝난 마지막 측정 */
  last: { total: number; hits: number; perSec: number } | null = null;

  constructor(private readonly ms: number) {}

  get running() {
    return this.from >= 0;
  }

  add(now: number, amount: number) {
    this.tick(now);
    if (this.from < 0) {
      this.from = now;
      this.total = this.hits = 0;
    }
    this.total += amount;
    this.hits++;
  }

  /** 시간이 다 됐으면 결과를 남기고 참 */
  tick(now: number): boolean {
    if (this.from < 0 || now - this.from < this.ms) return false;
    this.last = { total: this.total, hits: this.hits, perSec: Math.round((this.total / this.ms) * 1000) };
    this.from = -1;
    return true;
  }

  left(now: number): number {
    return this.from < 0 ? 0 : Math.max(0, this.ms - (now - this.from));
  }
}
