/**
 * 마나 규칙 (순수 함수): 주력 기술만 마나를 쓴다. 특수 · 보조 기술과 필살기는 대기시간만 있다.
 *
 * 공격 버튼은 하나: 마나가 있으면 주력 기술, 바닥나면 평타가 나가며 마나를 되찾고,
 * 어느 정도 차면 다시 주력 기술로 돌아온다. (한 번 쓸 만큼 찰 때마다 바뀌면 동작이 뚝뚝 끊기므로 여유를 둔다)
 */
import { MAINS, MAINS_OF, type MainId } from '../data/mains';
import type { WeaponType } from '../data/items';

export const MANA = {
  /** 레벨 1 최대 마나, 레벨마다 늘어나는 양 */
  base: 60,
  perLevel: 1,
  /** 초당 저절로 차는 마나 */
  regen: 4,
  /** 평타가 맞을 때 되찾는 마나 (장비의 「적중 시 마나」는 여기에 더한다) */
  basicHit: 3,
  /** 적중 시 마나는 이 간격마다 한 번 (빠르게 여러 번 맞히는 기술이 공짜가 되지 않게) */
  hitEveryMs: 400,
  /** 바닥난 뒤 최대 마나의 이만큼 차면 주력 기술로 돌아온다 (적어도 세 번 쓸 만큼) */
  resume: 0.4,
  /** 안전 지대에서 차는 속도 (배) */
  townRegen: 8,
};

export function baseMana(level: number): number {
  return MANA.base + MANA.perLevel * (Math.max(1, level) - 1);
}

/** 바닥난 뒤 주력 기술을 다시 쓰기까지 필요한 마나 */
export function resumeMana(cost: number, max: number): number {
  return Math.min(max, Math.max(cost * 3, max * MANA.resume));
}

/** 이번 공격에 주력 기술이 나가는가. dry = 바닥나서 평타로 되찾는 중 */
export function mainReady(dry: boolean, mana: number, cost: number, max: number): boolean {
  return mana >= (dry ? resumeMana(cost, max) : cost);
}

export function mainUnlocked(id: MainId, masteryLv: number): boolean {
  return masteryLv >= MAINS[id].mastery;
}

/** 등록해 둔 주력 기술 (없거나 잠겼으면 null = 평타) */
export function activeMain(picks: Partial<Record<WeaponType, MainId>>, weapon: WeaponType, masteryLv: number): MainId | null {
  const id = picks[weapon];
  return id && MAINS[id]?.weapon === weapon && mainUnlocked(id, masteryLv) ? id : null;
}

export function sanitizeMains(raw: unknown): Partial<Record<WeaponType, MainId>> {
  const out: Partial<Record<WeaponType, MainId>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const w of Object.keys(MAINS_OF) as WeaponType[]) {
    const id = (raw as Record<string, unknown>)[w];
    if (typeof id === 'string' && (MAINS_OF[w] as string[]).includes(id)) out[w] = id as MainId;
  }
  return out;
}

export interface ManaStats {
  manaRegen: number;
  manaHit: number;
}

/** 초당 마나 흐름: 계속 때릴 때 주력 기술이 쓰는 양과 되찾는 양 */
export function manaFlow(id: MainId, st: ManaStats, attackSpeed: number, basicPerSec: number, mod: { speed: number; cost: number } = { speed: 1, cost: 1 }): { drain: number; mainGain: number; basicGain: number; uptime: number } {
  const d = MAINS[id];
  const casts = (d.beats.length * 1000 * attackSpeed * mod.speed) / d.beats.reduce((s, b) => s + b.interval, 0);
  const cap = 1000 / MANA.hitEveryMs;
  const drain = casts * d.cost * mod.cost;
  const mainGain = st.manaRegen + Math.min(casts * d.hits, cap) * st.manaHit;
  const basicGain = st.manaRegen + Math.min(basicPerSec * attackSpeed, cap) * (MANA.basicHit + st.manaHit);
  // 주력으로 쓰는 시간 비율 u: u × (쓰는 양 − 되찾는 양) = (1 − u) × 평타로 되찾는 양
  const net = drain - mainGain;
  return { drain, mainGain, basicGain, uptime: net <= 0 ? 1 : basicGain / (net + basicGain) };
}
