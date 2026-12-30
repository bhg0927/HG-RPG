/**
 * 긴 겨울 (순수 함수): 눈 덮인 고개의 화톳불. 지피고, 지켜 내면 살아난다.
 */
import { FIRES, type FireId } from '../data/passMap';

export interface WinterSave {
  fires: FireId[];
  /** 혹한을 골랐나 (고개와 큰사슴의 레벨이 오른다) */
  hard: boolean;
  /** 세기를 물어봤나 (처음 들어설 때 한 번) */
  asked: boolean;
}

/** 이 레벨부터 혹한을 고를 수 있다 */
export const HARD_FROM = 55;

/** 불을 지키는 규칙. 거리는 게임 단위(16 = 한 칸) */
export const VIGIL = {
  /** 불길이 다 오르기까지 곁에서 지키는 시간 */
  ms: 30000,
  /** 이 안에 있어야 불길이 오른다 · 이보다 멀어지면 꺼진다 */
  near: 80,
  lose: 210,
  /** 몬스터가 이만큼 다가오면 불길이 멈춘다 */
  smother: 20,
  /** 무리가 몰려오는 때 (불길이 오른 정도) 와 마릿수 */
  waves: [[0, 5], [0.33, 7], [0.66, 9]] as [number, number][],
  /** 여럿이 오는 대신 하나하나는 조금 약하다 (둘러싸여 순식간에 쓰러지지 않게) */
  foe: { hp: 0.8, atk: 0.75 },
};

/** 벼랑 화톳불: 장작이 모자라면 불길이 그만큼에서 멈춘다. 둘레에 흩어진 더미를 하나씩 날라 온다 */
export const LOGS = { start: 0.25, each: 0.25, piles: 4, far: 118, take: 16, give: 34 };

/** 끝 화톳불: 돌풍이 불 때 바싹 붙어 막지 않으면 불길이 잦아든다 */
export const GUST = { firstMs: 5000, everyMs: 7500, warnMs: 1300, ms: 2600, shield: 38, burnMs: 11000 };

/** 불씨를 지핀 뒤 지난 시간 → 바람의 상태 */
export function gustAt(ms: number): 'calm' | 'warn' | 'blow' {
  const t = ms - GUST.firstMs;
  const n = ((t % GUST.everyMs) + GUST.everyMs) % GUST.everyMs;
  if (t >= 0 && n < GUST.ms) return 'blow';
  return t > -GUST.everyMs && n >= GUST.everyMs - GUST.warnMs ? 'warn' : 'calm';
}

/** 앞의 화톳불부터 차례로만 살아난다 (구역이 그렇게 막혀 있다) */
export function sanitizeWinter(raw: unknown, flags: Record<string, boolean>): WinterSave {
  const list = raw && typeof raw === 'object' ? (raw as { fires?: unknown }).fires : null;
  const fires: FireId[] = [];
  if (flags.dragonDefeated && Array.isArray(list)) for (const f of FIRES) {
    if (!list.includes(f.id)) break;
    fires.push(f.id);
  }
  const w = (raw && typeof raw === 'object' ? raw : {}) as { hard?: unknown; asked?: unknown };
  return { fires, hard: !!flags.dragonDefeated && w.hard === true, asked: w.asked === true };
}

/** 불길이 오른 정도(0~1)의 다음 값. lost: 너무 멀어져 꺼졌다. cap: 장작이 허락하는 만큼 · gust: 돌풍이 분다 */
export function vigilStep(heat: number, ms: number, distance: number, foeAtFire: boolean, o: { cap?: number; gust?: boolean } = {}): { heat: number; lost: boolean } {
  if (distance > VIGIL.lose) return { heat: 0, lost: true };
  if (o.gust && distance > GUST.shield) return { heat: Math.max(0, heat - ms / GUST.burnMs), lost: false };
  return { heat: distance <= VIGIL.near && !foeAtFire ? Math.max(heat, Math.min(o.cap ?? 1, heat + ms / VIGIL.ms)) : heat, lost: false };
}
