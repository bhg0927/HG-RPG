/**
 * 스킬 트리 규칙 (순수 함수).
 */
import { SKILL_BY_ID, SKILLS, type SkillId, type SkillRanks } from '../data/skills';

export function rankOf(ranks: SkillRanks, id: SkillId): number {
  return ranks[id] ?? 0;
}

/** 레벨 1에서 0, 레벨이 오를 때마다 1 */
export function pointsTotal(level: number): number {
  return Math.max(0, level - 1);
}

export function pointsSpent(ranks: SkillRanks): number {
  return SKILLS.reduce((s, d) => s + rankOf(ranks, d.id), 0);
}

export function pointsLeft(level: number, ranks: SkillRanks): number {
  return pointsTotal(level) - pointsSpent(ranks);
}

export type LearnCheck = { ok: true } | { ok: false; reason: string };

export function canLearn(level: number, ranks: SkillRanks, id: SkillId): LearnCheck {
  const def = SKILL_BY_ID[id];
  if (rankOf(ranks, id) >= def.max) return { ok: false, reason: '최대 단계' };
  if (pointsLeft(level, ranks) <= 0) return { ok: false, reason: '포인트 부족' };
  if (def.requires && rankOf(ranks, def.requires.id) < def.requires.rank) {
    return { ok: false, reason: `${SKILL_BY_ID[def.requires.id].name} ${def.requires.rank}단계 필요` };
  }
  return { ok: true };
}

/** 배운 결과를 새 객체로 돌려준다. 배울 수 없으면 그대로 */
export function learn(level: number, ranks: SkillRanks, id: SkillId): SkillRanks {
  if (!canLearn(level, ranks, id).ok) return ranks;
  return { ...ranks, [id]: rankOf(ranks, id) + 1 };
}

/** 스킬 초기화 비용 */
export function resetCost(level: number): number {
  return 30 * level;
}

export interface SkillEffects {
  atkPct: number;
  critAdd: number;
  finisherMult: number;
  spinMult: number;
  spinCdMs: number;
  spinRadiusPct: number;
  hpPct: number;
  defAdd: number;
  healOnKillPct: number;
}

export function skillEffects(ranks: SkillRanks): SkillEffects {
  const r = (id: SkillId) => rankOf(ranks, id);
  return {
    atkPct: 0.05 * r('sharp'),
    critAdd: 0.03 * r('precision'),
    finisherMult: 0.25 * r('finisher'),
    spinMult: 0.35 * r('spin_power'),
    spinCdMs: 500 * r('spin_fast'),
    spinRadiusPct: 0.15 * r('spin_wide'),
    hpPct: 0.06 * r('vigor'),
    defAdd: 2 * r('guard'),
    healOnKillPct: 0.02 * r('lifesteal'),
  };
}

/** 저장 데이터에서 읽은 값을 검증 */
export function sanitizeRanks(raw: unknown): SkillRanks {
  const out: SkillRanks = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const def of SKILLS) {
    const v = (raw as Record<string, unknown>)[def.id];
    if (typeof v === 'number' && Number.isFinite(v)) out[def.id] = Math.max(0, Math.min(def.max, Math.floor(v)));
  }
  return out;
}
