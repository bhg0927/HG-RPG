/**
 * 넓은 지도의 탐험 기록 (순수 함수): 밝힌 구역, 찾은 명소와 길잡이 돌, 오늘 연 상자.
 */
import { MAPS, type FixedMapId } from '../data/maps';

/** 지도를 밝히는 단위 (칸) */
export const SEEN_CELL = 8;
/** 이만큼(칸) 둘레가 밝혀진다 */
export const SEEN_RADIUS = 11;

export interface RegionLog {
  /** 밝힌 칸 번호 */
  seen: number[];
  places: string[];
  stones: string[];
  /** 상자마다 마지막으로 연 날 (20261222) */
  chests: Record<string, number>;
}
export type ExploreLog = Partial<Record<FixedMapId, RegionLog>>;

export const newRegionLog = (): RegionLog => ({ seen: [], places: [], stones: [], chests: {} });

export function regionLog(log: ExploreLog, id: FixedMapId): RegionLog {
  return (log[id] ??= newRegionLog());
}

/** 폰 날짜 기준 오늘 */
export const dayKey = (d: Date = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

/** 하루에 한 번: 마지막으로 연 날이 오늘이 아니면 다시 열린다 */
export const chestReady = (log: RegionLog, id: string, day = dayKey()) => log.chests[id] !== day;

/** 둘레를 밝힌다. 새로 밝힌 것이 있으면 참 */
export function reveal(log: RegionLog, tx: number, ty: number, w: number, h: number): boolean {
  const cw = Math.ceil(w / SEEN_CELL);
  const ch = Math.ceil(h / SEEN_CELL);
  const known = new Set(log.seen);
  const before = known.size;
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      if (Math.hypot((cx + 0.5) * SEEN_CELL - tx, (cy + 0.5) * SEEN_CELL - ty) <= SEEN_RADIUS) known.add(cy * cw + cx);
    }
  }
  if (known.size === before) return false;
  log.seen = [...known];
  return true;
}

/** 외부에서 온 기록 정리 */
export function sanitizeExplore(raw: unknown): ExploreLog {
  const out: ExploreLog = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const m of Object.values(MAPS)) {
    const r = (raw as Record<string, unknown>)[m.id] as Partial<Record<keyof RegionLog, unknown>> | undefined;
    if (!m.open || !r || typeof r !== 'object') continue;
    const cells = Math.ceil(m.rows[0].length / SEEN_CELL) * Math.ceil(m.rows.length / SEEN_CELL);
    const pick = (v: unknown, ok: string[]) => (Array.isArray(v) ? ok.filter((id) => v.includes(id)) : []);
    const log = newRegionLog();
    if (Array.isArray(r.seen)) log.seen = [...new Set(r.seen.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < cells))];
    log.places = pick(r.places, m.open.places.map((p) => p.id));
    log.stones = pick(r.stones, (m.open.buried ?? m.open.stones).map((p) => p.id));
    const ch = (r.chests ?? {}) as Record<string, unknown>;
    for (const c of m.open.chests) if (Number.isInteger(ch[c.id])) log.chests[c.id] = ch[c.id] as number;
    out[m.id as FixedMapId] = log;
  }
  return out;
}
