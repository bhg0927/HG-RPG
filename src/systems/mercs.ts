/**
 * 용병 계산 (순수 함수).
 */
import type { Materials } from '../data/crafting';
import { MERC_TRAIN_MAX, MERCS, type MercId } from '../data/mercs';

export interface MercState {
  owned: MercId[];
  active: MercId | null;
  train: Partial<Record<MercId, number>>;
}

export function newMercState(): MercState {
  return { owned: [], active: null, train: {} };
}

/** 훈련 비용 (현재 단계 → 다음 단계) */
export function trainCost(level: number): { gold: number; materials: Materials } {
  return { gold: 80 + 60 * level, materials: { bone: 1 + Math.floor(level / 2) } };
}

/** 훈련 1단계마다 피해 +8% */
export function mercDamage(playerAtk: number, id: MercId, trainLv: number): number {
  const lv = Math.max(0, Math.min(MERC_TRAIN_MAX, trainLv));
  return Math.max(1, Math.round(playerAtk * MERCS[id].power * (1 + 0.08 * lv)));
}

/** 훈련할수록 조금씩 빨라진다 (최대 30%) */
export function mercInterval(id: MercId, trainLv: number): number {
  return Math.round(MERCS[id].interval * (1 - Math.min(0.3, 0.015 * trainLv)));
}

export function sanitizeMercs(raw: unknown): MercState {
  const out = newMercState();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.owned)) out.owned = [...new Set(r.owned.filter((m): m is MercId => typeof m === 'string' && m in MERCS))];
  if (typeof r.active === 'string' && out.owned.includes(r.active as MercId)) out.active = r.active as MercId;
  const t = (r.train ?? {}) as Record<string, unknown>;
  for (const id of out.owned) {
    const v = t[id];
    if (typeof v === 'number' && Number.isFinite(v)) out.train[id] = Math.max(0, Math.min(MERC_TRAIN_MAX, Math.floor(v)));
  }
  return out;
}
