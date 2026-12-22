/**
 * 시련의 굴 한 번의 도전 (순수 함수): 시작한 층 · 지금 층 · 고른 축복.
 * 요새에 다녀오거나 껐다 켜도 이어지고, 굴에서 쓰러지거나 새로 시작하면 끝난다.
 */
import { BLESS_FX, BLESSING_BY_ID, BLESSINGS, type BlessingId } from '../data/blessings';
import { deepLevel } from './levels';
import { seededRng } from './loot';
import { deepWaypoints } from './travel';

/** 이 층부터 시작하면 건너뛴 몫으로 축복을 먼저 고른다 */
export const HEAD_START_FROM = 5;
export const HEAD_START_PICKS = 3;
/** 몇 층 내려갈 때마다 하나씩 고르나 */
export const PICK_EVERY = 3;
/** 한 도전에서 모을 수 있는 축복 */
export const PICK_MAX = 8;
export const OFFER_SIZE = 3;

export interface DeepRun {
  /** 고를 축복을 정하는 씨앗 (껐다 켜서 다시 뽑지 못하게) */
  seed: number;
  start: number;
  floor: number;
  picks: BlessingId[];
  /** 부활의 불씨를 이미 썼나 */
  reborn: boolean;
}

export function newDeepRun(start: number, seed: number): DeepRun {
  return { seed: Math.floor(seed) % 1e9, start, floor: start, picks: [], reborn: false };
}

/** 어떤 층에 들어감: 하던 도전의 그 층이거나 바로 다음 층이면 이어지고, 아니면 새 도전 */
export function enterFloor(run: DeepRun | null, depth: number, seed: number): DeepRun {
  if (run && (depth === run.floor || depth === run.floor + 1)) return { ...run, floor: depth };
  return newDeepRun(depth, seed);
}

/** 지금까지 받을 수 있는 축복 수 */
export function picksEarned(r: DeepRun): number {
  const head = r.start >= HEAD_START_FROM ? HEAD_START_PICKS : 0;
  return Math.min(PICK_MAX, head + Math.floor((r.floor - r.start) / PICK_EVERY));
}

/** 아직 안 고른 축복 수 */
export function picksDue(r: DeepRun): number {
  return Math.max(0, picksEarned(r) - r.picks.length);
}

/** 다음 축복까지 남은 층 (다 모았으면 0) */
export function floorsToNextPick(r: DeepRun): number {
  return picksEarned(r) >= PICK_MAX ? 0 : PICK_EVERY - ((r.floor - r.start) % PICK_EVERY);
}

/** 이번에 고를 셋. 같은 도전의 같은 차례면 늘 같다 */
export function blessingOffer(r: DeepRun): BlessingId[] {
  const pool = BLESSINGS.map((b) => b.id).filter((id) => !r.picks.includes(id));
  const rng = seededRng(r.seed + (r.picks.length + 1) * 7919);
  for (let i = 0; i < 5; i++) rng(); // 씨앗이 비슷하면 처음 값도 비슷하다
  const out: BlessingId[] = [];
  while (out.length < OFFER_SIZE && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

export function pickBlessing(r: DeepRun, id: string): boolean {
  if (picksDue(r) <= 0 || !blessingOffer(r).includes(id as BlessingId)) return false;
  r.picks.push(id as BlessingId);
  return true;
}

/** 내 레벨에 맞는 시작 층 (가 본 층 가운데) */
export function recommendedFloor(level: number, deepest: number): number {
  const list = deepWaypoints(Math.max(1, deepest)).filter((d) => deepLevel(d) <= level + 2);
  return list[list.length - 1] ?? 1;
}

/** 늘 켜져 있는 몫 (조건이 붙는 축복은 has 로 전투 쪽에서 본다) */
export interface BlessFx {
  has: ReadonlySet<BlessingId>;
  dmg: number;
  taken: number;
  hp: number;
  move: number;
  gold: number;
  fortune: number;
}

export function blessFx(picks: Iterable<BlessingId>): BlessFx {
  const has = new Set(picks);
  const F = BLESS_FX;
  return {
    has,
    dmg: (has.has('glass') ? F.glass.dmg : 0) + (has.has('greed') ? F.greed.dmg : 0),
    taken: (has.has('glass') ? F.glass.taken : 1) * (has.has('stone') ? F.stone.taken : 1),
    hp: (has.has('blood') ? F.blood.hp : 1) * (has.has('gale') ? F.gale.hp : 1),
    move: (has.has('stone') ? F.stone.move : 1) * (has.has('gale') ? F.gale.move : 1),
    gold: has.has('greed') ? F.greed.gold : 1,
    fortune: has.has('greed') ? F.greed.fortune : 1,
  };
}

export const NO_BLESS = blessFx([]);

export function sanitizeDeepRun(raw: unknown, deepest: number): DeepRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 0);
  const start = int(r.start);
  const floor = int(r.floor);
  if (start < 1 || floor < start || floor > Math.max(1, deepest)) return null;
  const out: DeepRun = { seed: Math.abs(int(r.seed)) % 1e9, start, floor, picks: [], reborn: r.reborn === true };
  const picks = Array.isArray(r.picks) ? r.picks.filter((x): x is BlessingId => typeof x === 'string' && Object.hasOwn(BLESSING_BY_ID, x)) : [];
  out.picks = [...new Set(picks)].slice(0, picksEarned(out));
  return out;
}
