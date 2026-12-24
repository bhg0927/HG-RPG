/**
 * 요새 재건 규칙 (순수 함수): 짓기, 모습, 분해 · 바꾸기 · 되사기 · 식사 · 허수아비.
 */
import { MATERIAL_IDS, type MaterialId, type Materials, type Recipe } from '../data/crafting';
import type { Item } from '../data/items';
import {
  BUILDING_IDS, BUILDINGS, type BuildingId, type Built, FAIL_REFUND, FINE, FINE_GEM_GRADE, FINE_ORE, FINE_TIER, type FineKind, INN_REST, MATERIAL_HOME, MATERIAL_PRICE, MEAL_BY_ID, MEAL_SHARE, type MealId, REBUILD_COST,
  SALVAGE, SALVAGE_MAT, SOLD_KEEP, type Stage, STAGE_GOLD, STAGE_UNLOCK, STAGES, SWAP_RATE, SWAP_RATE_ORE, TOP_STAGE,
} from '../data/rebuild';
import { addMaterials, canAfford, pay, type Wallet } from './crafting';
import { sellPrice } from './items';
import { GEM_TYPES } from '../data/gems';
import { gemKey } from './gems';
import { rewardScale } from './levels';
import { type Drop, makeItem, type Rng, seededRng } from './loot';
import { rollRune } from './techs';

export interface TownState {
  built: Record<BuildingId, Stage>;
  /** 지금 듣는 식사 ('' = 없음). 다음에 쉴 때까지 */
  meal: MealId | '';
  /** 그 식사가 한 번 쉬어도 남는가 (여관 3단계) */
  mealMore: boolean;
  /** 귀한 물건을 마지막으로 산 날 (-1 = 아직) */
  fine: number;
  /** 최근에 판 장비 (새것이 앞) */
  sold: Item[];
  /** 촌장이 재건을 알려 준 단계 */
  told: Stage;
}

type Flags = { chiefDefeated: boolean; golemDefeated: boolean; dragonDefeated: boolean };

export const newTown = (): TownState => ({ built: { smith: 0, shop: 0, inn: 0, yard: 0, tower: 0, hall: 0 }, meal: '', mealMore: false, fine: -1, sold: [], told: 0 });

/** 지금 지을 수 있는 가장 높은 단계 */
export const openStage = (f: Flags): Stage => STAGES.reduce<Stage>((top, n) => (top === n - 1 && f[STAGE_UNLOCK[n].flag] ? n : top), 0);

export function sanitizeTown(raw: unknown, f: Flags, item: (r: unknown) => Item | null): TownState {
  const t = newTown();
  if (!raw || typeof raw !== 'object') return t;
  const r = raw as Record<string, unknown>;
  const top = openStage(f);
  const stage = (v: unknown): Stage => (STAGES.includes(v as Built) ? (Math.min(v as Built, top) as Stage) : 0);
  const b = (r.built ?? {}) as Record<string, unknown>;
  for (const id of BUILDING_IDS) t.built[id] = stage(b[id]);
  if (typeof r.meal === 'string' && Object.hasOwn(MEAL_BY_ID, r.meal)) t.meal = r.meal as MealId;
  t.mealMore = !!t.meal && r.mealMore === true;
  if (typeof r.fine === 'number' && Number.isInteger(r.fine) && r.fine >= 0) t.fine = r.fine;
  if (Array.isArray(r.sold)) t.sold = r.sold.slice(0, SOLD_KEEP).map(item).filter((i): i is Item => i !== null);
  t.told = stage(r.told);
  return t;
}

// ---- 짓기 ----

/** 다음 단계의 값 (다 지었으면 null) */
export function nextCost(t: TownState, id: BuildingId): (Recipe & { stage: Built }) | null {
  const now = t.built[id];
  if (now >= TOP_STAGE) return null;
  const stage = (now + 1) as Built;
  return { id, name: '', desc: '', kind: 'reroll', stage, gold: STAGE_GOLD[stage], cost: REBUILD_COST[id][stage - 1] };
}

export type BuildState = 'done' | 'locked' | 'poor' | 'ready';
export function buildState(s: Wallet & { town: TownState; flags: Flags }, id: BuildingId): BuildState {
  const c = nextCost(s.town, id);
  if (!c) return 'done';
  if (!s.flags[STAGE_UNLOCK[c.stage].flag]) return 'locked';
  return canAfford(s, c) ? 'ready' : 'poor';
}

/** 값을 치르고 한 단계 짓는다. 못 지으면 null 이고 아무것도 바뀌지 않는다 */
export function construct(s: Wallet & { town: TownState; flags: Flags }, id: BuildingId): Stage | null {
  const c = nextCost(s.town, id);
  if (!c || buildState(s, id) !== 'ready' || !pay(s, c)) return null;
  s.town.built[id] = c.stage;
  return c.stage;
}

export const anyReady = (s: Wallet & { town: TownState; flags: Flags }) => BUILDINGS.some((b) => buildState(s, b.id) === 'ready');

// ---- 모습 ----

export interface TownLook {
  built: Record<BuildingId, Stage>;
  /** 땅과 성벽: 0 메마르고 무너짐, 1 고치는 중, 2 온전함 */
  ground: 0 | 1 | 2;
  /** 켜진 등불 수 (0~6) */
  lamps: number;
  /** 남쪽 작은 집 둘 가운데 다시 선 집 */
  cottages: 0 | 1 | 2;
  /** 성벽의 푸른 깃발 */
  flags: boolean;
  /** 여섯 채를 모두 3단계로: 성문에 금빛 깃발 */
  crown: boolean;
  /** 화덕에 불이 붙었나 (족장을 잡으면) */
  forge: boolean;
}

export function townLook(t: TownState, forge: boolean): TownLook {
  const n = (st: number) => BUILDING_IDS.filter((id) => t.built[id] >= st).length;
  const one = n(1);
  const two = n(2);
  return { built: { ...t.built }, ground: one >= 6 ? 2 : one >= 3 ? 1 : 0, lamps: one, cottages: two >= 4 ? 2 : two >= 2 ? 1 : 0, flags: two >= 6, crown: wholeTown(t), forge };
}

/** 여섯 채를 모두 끝까지 지었다 */
export const wholeTown = (t: TownState) => BUILDING_IDS.every((id) => t.built[id] >= TOP_STAGE);

// ---- 대장간 ----

/** 분해하면 돌려받는 재료 */
export function salvage(item: Item): Materials {
  const { mat, ore } = SALVAGE[item.rarity];
  const m = SALVAGE_MAT[Math.min(item.tier, SALVAGE_MAT.length - 1)];
  return { [m]: mat, ...(ore ? { ore } : {}) };
}

/** 강화에 실패하면 돌려받는 골드의 비율 */
export const failRefund = (t: TownState) => (t.built.smith >= 3 ? FAIL_REFUND : 0);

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

/** 귀한 물건을 산다. 못 사면 null 이고 아무것도 바뀌지 않는다. 장비는 돌려주기만 하고 가방에 넣는 것은 부르는 쪽이 */
export function buyFine(s: Wallet & { town: TownState; gems: Record<string, number>; techs: { bag: Record<string, number> } }, day: number): FineGood | null {
  const g = fineOf(day);
  if (s.town.built.shop < 3 || s.town.fine >= day || s.gold < g.price) return null;
  s.gold -= g.price;
  s.town.fine = day;
  if (g.kind === 'ore') addMaterials(s, { ore: FINE_ORE });
  if (g.kind === 'gem') s.gems[g.key!] = (s.gems[g.key!] ?? 0) + 1;
  if (g.kind === 'rune') s.techs.bag[g.key!] = (s.techs.bag[g.key!] ?? 0) + 1;
  return g;
}

// ---- 여관 ----

/** 식사를 먹는다. 여관 3단계면 한 번 쉬어도 남는다 */
export function eatMeal(t: TownState, meal: MealId) {
  t.meal = meal;
  t.mealMore = t.built.inn >= 3;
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

/** 용병 훈련에 드는 뼛조각: 훈련장 2단계면 절반 (올림) */
export const trainBones = (bones: number, t: TownState) => (t.built.yard >= 2 ? Math.ceil(bones / 2) : bones);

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
