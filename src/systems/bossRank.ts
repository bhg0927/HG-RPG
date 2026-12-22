/**
 * 보스 다시 도전 단계 (순수 함수).
 * 잡을 때마다 한 단계 오르고(최대 10), 그 보스에게 쓰러지면 한 단계 내려간다.
 * 단계가 높을수록 보스는 세지고 보상은 커진다.
 */
export const BOSS_KINDS = ['chief', 'bigwolf', 'golem', 'hydra', 'dragon'] as const;
export type BossKind = (typeof BOSS_KINDS)[number];
export type BossRanks = Partial<Record<BossKind, number>>;

export const BOSS_RANK_MAX = 10;

export function isBossKind(k: string): k is BossKind {
  return (BOSS_KINDS as readonly string[]).includes(k);
}

export function rankOf(ranks: BossRanks, kind: string): number {
  return isBossKind(kind) ? ranks[kind] ?? 0 : 0;
}

/** 단계에 따른 보스 강함 */
export function bossRankScale(rank: number) {
  const r = Math.max(0, Math.min(BOSS_RANK_MAX, rank));
  return { hp: 1 + 0.4 * r, atk: 1 + 0.12 * r };
}

/** 단계에 따른 보상 */
export function bossRankReward(rank: number) {
  const r = Math.max(0, Math.min(BOSS_RANK_MAX, rank));
  return {
    exp: 1 + 0.3 * r,
    gold: 1 + 0.5 * r,
    /** 희귀·전설 가중치 */
    luck: 1 + 0.12 * r,
    /** 세트 조각 확률에 더함 */
    setChance: 0.04 * r,
    /** 덤 보석 수 */
    gems: r >= 3 ? 1 : 0,
    /** 덤 장비: 5단계부터 희귀 이상, 10단계는 전설 확정 */
    bonusItem: (r >= BOSS_RANK_MAX ? 3 : r >= 5 ? 2 : 0) as 0 | 2 | 3,
  };
}

export function rankUp(ranks: BossRanks, kind: string): number {
  if (!isBossKind(kind)) return 0;
  const next = Math.min(BOSS_RANK_MAX, (ranks[kind] ?? 0) + 1);
  ranks[kind] = next;
  return next;
}

export function rankDown(ranks: BossRanks, kind: string): number {
  if (!isBossKind(kind)) return 0;
  const next = Math.max(0, (ranks[kind] ?? 0) - 1);
  ranks[kind] = next;
  return next;
}

export function bossRankLabel(rank: number): string {
  return rank > 0 ? `★${rank}` : '';
}

export function sanitizeBossRanks(raw: unknown): BossRanks {
  const out: BossRanks = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const k of BOSS_KINDS) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(BOSS_RANK_MAX, Math.floor(v));
  }
  return out;
}
