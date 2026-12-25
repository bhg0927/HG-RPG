/**
 * 상태 연계 (순수 함수). 주력 · 평타로 때릴수록 묻은 상태가 3단계까지 깊어지고,
 * 가득 찬 적은 묵직한 한 방에 터지고(버프 중이면 더 세게), 궁극기가 닿으면 찬 만큼 모두 터진다. 판정은 scenes/world/combat.ts 가 한다.
 */
import type { SkillEffects } from './skills';

export type StateId = 'burn' | 'chill' | 'shock' | 'bleed' | 'poison';

export const STATES: Record<StateId, { name: string; color: number; burst: string; desc: string }> = {
  burn: { name: '화상', color: 0xff8a3a, burst: '폭발!', desc: '불길이 터져 둘레까지 피해' },
  chill: { name: '한기', color: 0x7fd8ff, burst: '파쇄!', desc: '얼음이 깨지며 큰 피해, 얼거나 기절한 적에게는 1.6배' },
  shock: { name: '감전', color: 0xb8a0ff, burst: '방전!', desc: '둘레 적 셋에게 번개와 감전이 퍼짐' },
  bleed: { name: '출혈', color: 0xe04848, burst: '파열!', desc: '상처가 터지고 체력을 조금 되찾음' },
  poison: { name: '중독', color: 0x8ee05a, burst: '전염!', desc: '독이 둘레 적 셋에게 옮겨붙음' },
};
export const STATE_IDS = Object.keys(STATES) as StateId[];

export const MAX_DEPTH = 3;
/** 깊이 1 · 2 · 3단계에서 터지는 세기 */
export const DEPTH_POWER = [0.4, 0.7, 1] as const;

/** 배율은 모두 공격력의 몇 배 (깊이 3단계 기준) */
export const BURST = {
  /** 터진 적이 받는 피해 */
  self: { burn: 1.9, chill: 2.4, shock: 1.3, bleed: 1.9, poison: 1.6 } as Record<StateId, number>,
  frozen: 1.6,
  /** 둘레 적이 받는 피해 */
  burnSplash: 0.25,
  shockArc: 0.35,
  spread: 3,
  range: 60,
  shockPct: 0.05,
  shockMs: 3000,
  /** 출혈을 터뜨리면 되찾는 최대 체력 (기술 한 번에 healTargets 명까지) */
  bleedHeal: 0.02,
  healTargets: 3,
  /** 때릴 때 깊어지는 것은 적마다 이 시간에 한 번 */
  deepenMs: 250,
  /** 깊은 상처 */
  bleedMs: 3000,
  /** 연쇄 반응: 궁극기 대기 줄임 (한 번에 cutTargets 명까지) */
  cutMs: 800,
  cutTargets: 3,
  /** 묵직한 한 방이 터뜨리는 세기: 평소 · 버프 중 (궁극기는 늘 1) */
  heavyPower: 0.4,
  buffPower: 1,
  /** 묵직한 한 방으로 터진 적은 이 시간 동안 다시 터지지 않는다 */
  againMs: 4000,
};

/** 숙련 15: 묵직한 한 방에 이어지는 충격 */
export const WAVE15 = { everyMs: 4000, mult: 1.5, radius: { sword: 74, axe: 56, staff: 50 }, slow: 0.35, slowMs: 1500 };

/** 묵직한 한 방이 가득 찬 상태를 터뜨리는 세기 */
export const heavyBurst = (buffOn: boolean, detonator: number | null) => (buffOn ? BURST.buffPower : Math.max(BURST.heavyPower, detonator ?? 0));

/** 한 대 맞은 뒤의 깊이. 묻은 상태가 없으면 0 */
export const deepen = (depth: number, stained: boolean): number => (stained ? Math.min(MAX_DEPTH, Math.max(1, depth) + 1) : 0);

/** 상태 하나가 터질 때 그 적이 받는 배율 */
export function burstMult(id: StateId, depth: number, fx: SkillEffects, frozen = false): number {
  const d = DEPTH_POWER[Math.max(1, Math.min(MAX_DEPTH, depth)) - 1];
  return BURST.self[id] * (id === 'chill' && frozen ? BURST.frozen : 1) * d * (1 + fx.burstPct) * fx.techMult;
}
