/**
 * 거인의 하루와 보상 (순수 함수).
 * 아침이 되고 잠시 뒤 일어나 낮과 노을에 걸어 다니고, 밤과 새벽에는 바위 더미처럼 잔다. 하루에 한 번만 잡을 수 있다.
 */
import { GIANT_GEAR_CHANCE, GIANTS, HEART_COST } from '../data/giants';
import { type Item, ITEM_BASES, type ItemBase, type RegionId } from '../data/items';
import { dayIndex, phaseAt } from './daytime';
import { makeItem, type Rng } from './loot';

/** 아침이 되고 나서 일어나기까지 */
export const WAKE_AFTER_MS = 2 * 60000;

/** gone = 오늘은 이미 잡았다 */
export type GiantState = 'asleep' | 'awake' | 'gone';

export function giantState(clock: number, killedDay: number | undefined): GiantState {
  if (killedDay !== undefined && dayIndex(clock) <= killedDay) return 'gone';
  const { phase, at, left } = phaseAt(clock);
  if (phase === 'dusk') return 'awake';
  // 낮: 지나간 시간 = 남은 시간 × 진행 / (1 − 진행)
  if (phase === 'day') return at > 0 && (left * at) / (1 - at) >= WAKE_AFTER_MS ? 'awake' : 'asleep';
  return 'asleep';
}

export const giantGear = (region: RegionId): ItemBase[] => ITEM_BASES.filter((b) => b.giant && b.region === region);

const make = (b: ItemBase, rng: Rng, luck: number) => makeItem(b.tier, rng, { baseId: b.id, minRarity: 2, luck });

/** 거인을 잡은 보상: 심장석은 늘 하나. 장비는 처음엔 반드시, 그다음부터는 가끔 (아직 없는 것부터) */
export function giantReward(region: RegionId, found: readonly string[], first: boolean, rng: Rng, luck = 1): { hearts: number; item: Item | null } {
  const list = giantGear(region);
  if (!list.length || (!first && rng() >= GIANT_GEAR_CHANCE)) return { hearts: 1, item: null };
  const fresh = list.filter((b) => !found.includes(b.id));
  const pool = fresh.length ? fresh : list;
  return { hearts: 1, item: make(pool[Math.floor(rng() * pool.length)], rng, luck) };
}

/** 그 지역의 거인을 잡아 본 적이 있는가 (쉬운 거인만 잡아서 뒤 지역 장비를 만들지 못하게) */
export const beaten = (s: { giants: Partial<Record<RegionId, number>> }, region: RegionId) => s.giants[region] !== undefined;

/** 대장간: 심장석으로 원하는 거인 장비를 만든다. 모자라면 null */
export function tradeHearts(s: { hearts: number; giants: Partial<Record<RegionId, number>> }, baseId: string, rng: Rng): Item | null {
  const base = ITEM_BASES.find((b) => b.id === baseId && b.giant);
  if (!base || s.hearts < HEART_COST || !beaten(s, base.region!)) return null;
  s.hearts -= HEART_COST;
  return make(base, rng, 1);
}

/** 지금 거인이 있는 지역 */
export const GIANT_REGIONS = Object.keys(GIANTS) as RegionId[];
