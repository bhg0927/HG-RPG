/**
 * 긴 겨울 (순수 함수): 눈 덮인 고개의 화톳불. 지피고, 지켜 내면 살아난다.
 */
import { FIRES, type FireId } from '../data/passMap';

export interface WinterSave {
  fires: FireId[];
}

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
  waves: [[0, 3], [0.33, 4], [0.66, 5]] as [number, number][],
};

/** 앞의 화톳불부터 차례로만 살아난다 (구역이 그렇게 막혀 있다) */
export function sanitizeWinter(raw: unknown, flags: Record<string, boolean>): WinterSave {
  const list = raw && typeof raw === 'object' ? (raw as { fires?: unknown }).fires : null;
  const fires: FireId[] = [];
  if (flags.dragonDefeated && Array.isArray(list)) for (const f of FIRES) {
    if (!list.includes(f.id)) break;
    fires.push(f.id);
  }
  return { fires };
}

/** 불길이 오른 정도(0~1)의 다음 값. lost: 너무 멀어져 꺼졌다 */
export function vigilStep(heat: number, ms: number, distance: number, foeAtFire: boolean): { heat: number; lost: boolean } {
  if (distance > VIGIL.lose) return { heat: 0, lost: true };
  return { heat: distance <= VIGIL.near && !foeAtFire ? Math.min(1, heat + ms / VIGIL.ms) : heat, lost: false };
}
