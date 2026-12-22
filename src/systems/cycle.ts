/**
 * 회차: 한 회차 안에서 보스 5마리를 모두 다시 쓰러뜨리면 다음 회차가 열린다.
 * 회차가 오를수록 모든 몬스터가 세지고, 보상도 늘고, 보스는 더 빨리 광폭해진다.
 * 캐릭터(레벨·장비·스킬·숙련)와 열린 지역은 그대로 이어진다. 순수 함수.
 */
import { RAGE } from '../config';

export const CYCLE_BOSSES = ['chief', 'bigwolf', 'golem', 'hydra', 'dragon'] as const;
export type CycleBoss = (typeof CYCLE_BOSSES)[number];
export const CYCLE_MAX = 99;

/** 회차 1 단계 오를 때마다 늘어나는 양 (조정은 여기서) */
export const CYCLE_STEP = {
  hp: 0.45, // 체력 +45%
  atk: 0.3, // 공격력 +30%
  def: 8, // 방어력 +8
  reward: 0.4, // 경험치·골드 +40%
  rageSooner: 0.1, // 광폭화까지 시간 -10% (최소 50%)
  rageHp: 0.04, // 광폭화 체력 기준 +4%p (최대 40%)
};

export function cycleScale(cycle: number) {
  const n = Math.max(0, Math.floor(cycle) - 1);
  return {
    hp: 1 + CYCLE_STEP.hp * n,
    atk: 1 + CYCLE_STEP.atk * n,
    def: CYCLE_STEP.def * n,
    reward: 1 + CYCLE_STEP.reward * n,
  };
}

/** 이 회차의 광폭화 기준: 체력 비율, 싸움 시간(ms) */
export function rageFor(cycle: number, boss: string) {
  const n = Math.max(0, Math.floor(cycle) - 1);
  return {
    hpBelow: Math.min(0.4, RAGE.hpBelow + CYCLE_STEP.rageHp * n),
    afterMs: (RAGE.afterMs[boss] ?? 90000) * Math.max(0.5, 1 - CYCLE_STEP.rageSooner * n),
  };
}

export function isCycleBoss(kind: string): kind is CycleBoss {
  return (CYCLE_BOSSES as readonly string[]).includes(kind);
}

/** 보스 처치 기록. 이번 처치로 회차의 보스를 모두 잡았으면 true */
export function recordCycleBoss(list: CycleBoss[], kind: string): boolean {
  if (!isCycleBoss(kind) || list.includes(kind)) return false;
  list.push(kind);
  return list.length === CYCLE_BOSSES.length;
}

export function canAdvanceCycle(cycle: number, list: CycleBoss[]) {
  return cycle < CYCLE_MAX && CYCLE_BOSSES.every((b) => list.includes(b));
}

export function sanitizeCycleBosses(v: unknown): CycleBoss[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is CycleBoss => typeof x === 'string' && isCycleBoss(x)))];
}

/** 회차가 생기기 전 저장: 이미 잡은 보스를 1회차 처치로 친다 */
export function cycleBossesFromFlags(f: { chiefDefeated: boolean; wolfDefeated: boolean; golemDefeated: boolean; hydraDefeated: boolean; dragonDefeated: boolean }): CycleBoss[] {
  const out: CycleBoss[] = [];
  if (f.chiefDefeated) out.push('chief');
  if (f.wolfDefeated) out.push('bigwolf');
  if (f.golemDefeated) out.push('golem');
  if (f.hydraDefeated) out.push('hydra');
  if (f.dragonDefeated) out.push('dragon');
  return out;
}
