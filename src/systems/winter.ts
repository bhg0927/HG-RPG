/**
 * 긴 겨울 (순수 함수): 고개와 호수의 화톳불. 지피고, 지켜 내면 살아난다.
 */
import type { OpenFire } from '../data/frozen';
import { LAKE_FIRES } from '../data/lakeMap';
import { NAME_IDS, type WinterMove } from '../data/names';
import { FIRES } from '../data/passMap';

export interface WinterSave {
  /** 고개에서 살린 불 · 호수에서 살린 불 */
  fires: string[];
  lake: string[];
  /** 혹한을 골랐나 (고개와 큰사슴의 레벨이 오른다) */
  hard: boolean;
  /** 세기를 물어봤나 (처음 들어설 때 한 번) */
  asked: boolean;
  /** 찾은 겨울의 이름 조각 (data/names.ts) */
  names: WinterMove[];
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
  const w = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kept = (all: readonly OpenFire[], list: unknown, open: boolean) => {
    const out: string[] = [];
    if (open && Array.isArray(list)) for (const f of all) {
      if (!list.includes(f.id)) break;
      out.push(f.id);
    }
    return out;
  };
  const fires = kept(FIRES, w.fires, flags.dragonDefeated);
  return { fires, lake: kept(LAKE_FIRES, w.lake, flags.dragonDefeated && flags.stagDefeated), hard: !!flags.dragonDefeated && w.hard === true, asked: w.asked === true, names: flags.dragonDefeated && Array.isArray(w.names) ? NAME_IDS.filter((n) => (w.names as unknown[]).includes(n)) : [] };
}

/** 갈라지는 얼음: 불 곁의 플레이어 발밑이 갈라져 솟는다. 움직이면 피한다 */
export const CRACK = { firstMs: 4000, everyMs: 4200, delayMs: 950, radius: 20, extra: 2, atk: 11 };
/** 불을 덮치러 오는 큰 곰: 이 무리와 함께 온다. 불에 닿으면 불길이 줄어든다 */
export const BRUTE = { wave: 1, hp: 3.2, atk: 1.15, burnMs: 16000 };
/** 살얼음: 이만큼 이어서 밟고 있으면 깨진다 (ms) · 그 전에 금이 간다. atk 는 그 자리 몬스터 배율에 곱한다 */
export const THIN = { crackMs: 900, breakMs: 1700, healMs: 700, atk: 15, restMs: 2600 };

/** 살얼음을 밟고 있는 시간의 다음 값. 구르는 동안과 단단한 얼음에서는 빠르게 가라앉는다 */
export function thinStep(on: number, ms: number, thin: boolean, rolling: boolean): { on: number; broke: boolean } {
  if (!thin || rolling) return { on: Math.max(0, on - (ms * THIN.breakMs) / THIN.healMs), broke: false };
  const next = on + ms;
  return next >= THIN.breakMs ? { on: 0, broke: true } : { on: next, broke: false };
}

/** 불길이 오른 정도(0~1)의 다음 값. lost: 너무 멀어져 꺼졌다. cap: 장작이 허락하는 만큼 · gust: 돌풍이 분다 */
export function vigilStep(heat: number, ms: number, distance: number, foeAtFire: boolean, o: { cap?: number; gust?: boolean; /** 큰 곰이 불을 짓밟는다 */ brute?: boolean } = {}): { heat: number; lost: boolean } {
  if (distance > VIGIL.lose) return { heat: 0, lost: true };
  if (o.gust && distance > GUST.shield) return { heat: Math.max(0, heat - ms / GUST.burnMs), lost: false };
  if (o.brute) return { heat: Math.max(0, heat - ms / BRUTE.burnMs), lost: false };
  return { heat: distance <= VIGIL.near && !foeAtFire ? Math.max(heat, Math.min(o.cap ?? 1, heat + ms / VIGIL.ms)) : heat, lost: false };
}
