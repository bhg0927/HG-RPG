/**
 * 스킬 트리 규칙 (순수 함수).
 */
import { SKILL_BY_ID, SKILLS, type SkillId, type SkillRanks } from '../data/skills';

export function rankOf(ranks: SkillRanks, id: SkillId): number {
  return ranks[id] ?? 0;
}

/** 레벨 1에서 0, 레벨이 오를 때마다 1 */
/** 40레벨까지는 레벨마다 1점, 그 뒤로는 2레벨마다 1점 (60레벨에 49점: 다 찍을 수는 없다) */
export function pointsTotal(level: number): number {
  const L = Math.max(1, Math.floor(level));
  return L <= 40 ? L - 1 : 39 + Math.floor((L - 40) / 2);
}

export function pointsSpent(ranks: SkillRanks): number {
  return SKILLS.reduce((s, d) => s + rankOf(ranks, d.id), 0);
}

export function pointsLeft(level: number, ranks: SkillRanks): number {
  return pointsTotal(level) - pointsSpent(ranks);
}

/** 단계만큼 곱한 효과 (부호나 % 가 붙은 수만. 「3초 출혈」 같은 시간은 그대로) */
export const perAt = (per: string, rank: number) =>
  per.replace(/([+-]?)(\d+(?:\.\d+)?)(%?)/g, (m, sign: string, n: string, p: string) => (sign || p ? `${sign}${Number((Number(n) * rank).toFixed(1))}${p}` : m));

export type LearnCheck = { ok: true } | { ok: false; reason: string };

/** 같은 갈래에서 이미 고른 핵심 특성 */
export function keystoneOf(ranks: SkillRanks, col: number): SkillId | null {
  const k = SKILLS.find((d) => d.keystone && d.col === col && rankOf(ranks, d.id) > 0);
  return k ? k.id : null;
}

export function canLearn(level: number, ranks: SkillRanks, id: SkillId): LearnCheck {
  const def = SKILL_BY_ID[id];
  if (rankOf(ranks, id) >= def.max) return { ok: false, reason: '최대 단계' };
  if (def.keystone && keystoneOf(ranks, def.col)) return { ok: false, reason: '이미 다른 특성 선택' };
  if (def.minLevel && level < def.minLevel) return { ok: false, reason: `레벨 ${def.minLevel} 필요` };
  if (def.requires && rankOf(ranks, def.requires.id) < def.requires.rank) {
    return { ok: false, reason: `${SKILL_BY_ID[def.requires.id].name} ${def.requires.rank}단계 필요` };
  }
  if (pointsLeft(level, ranks) <= 0) return { ok: false, reason: '포인트 부족' };
  return { ok: true };
}

/** 배운 결과를 새 객체로 돌려준다. 배울 수 없으면 그대로 */
export function learn(level: number, ranks: SkillRanks, id: SkillId): SkillRanks {
  if (!canLearn(level, ranks, id).ok) return ranks;
  return { ...ranks, [id]: rankOf(ranks, id) + 1 };
}

/** 「추천대로 찍기」 순서. 핵심 특성은 싸우는 방식을 바꾸므로 직접 고르게 남긴다 */
const ADVICE: readonly [SkillId, number][] = [
  ['sharp', 3], ['vigor', 3], ['spin_power', 1], ['burst', 2], ['precision', 2], ['focus', 2], ['guard', 2], ['finisher', 2], ['deepcut', 1],
  ['focus', 3], ['burst', 3], ['spin_fast', 2], ['sharp', 6], ['vigor', 6], ['harvest', 1], ['lifesteal', 1], ['spin_wide', 1], ['exploit', 1],
  ['focus', 5], ['deepcut', 3], ['burst', 5], ['guard', 4], ['sharp', 10], ['precision', 8], ['vigor', 10], ['finisher', 5],
];

/** 남은 포인트를 추천 순서로 찍는다. 이미 찍은 것은 그대로 */
export function autoLearn(level: number, ranks: SkillRanks): SkillRanks {
  let out = ranks;
  for (const [id, to] of ADVICE) {
    while (rankOf(out, id) < to) {
      const next = learn(level, out, id);
      if (next === out) break;
      out = next;
    }
  }
  return out;
}

/** 스킬 초기화 비용 (빌드를 바꿔 보기 쉽게 싸게) */
export function resetCost(level: number): number {
  return 10 * level;
}

export interface SkillEffects {
  atkPct: number;
  critAdd: number;
  finisherMult: number;
  /** 궁극기 피해 (+0.12 = 12%) */
  ultPct: number;
  ultCdMs: number;
  buffCdMs: number;
  /** 버프 지속 */
  buffMs: number;
  /** 버프가 켜진 동안의 피해 (소용돌이) */
  buffDmg: number;
  hpPct: number;
  defAdd: number;
  healOnKillPct: number;
  /** 핵심 특성 */
  finisherCrit: number;
  aspdPct: number;
  movePct: number;
  pull: boolean;
  killCdMs: number;
  dmgTaken: number;
  dodgeCdPct: number;
  dodgeStrike: boolean;
  /** 주력 기술 피해 (+0.04 = 4%) */
  mainPct: number;
  /** 묵직한 한 방의 출혈: 초당 공격력 배율 */
  bleedPerSec: number;
  /** 상태 폭발 피해 */
  burstPct: number;
  /** 가득 찬 상태를 터뜨리는 공격의 치명타 */
  fullCrit: number;
  /** 터뜨린 적마다 회복 (최대 체력 비율) */
  burstHeal: number;
  /** 궁극기 · 상태 폭발에 곱하는 값 (한 우물) */
  techMult: number;
  chainReact: boolean;
}

export function skillEffects(ranks: SkillRanks): SkillEffects {
  const r = (id: SkillId) => rankOf(ranks, id);
  const k = (id: SkillId) => r(id) > 0;
  return {
    atkPct: 0.03 * r('sharp'),
    critAdd: 0.02 * r('precision'),
    finisherMult: 0.25 * r('finisher') + (k('ks_executioner') ? 0.6 : 0),
    ultPct: 0.12 * r('spin_power'),
    ultCdMs: 500 * r('spin_fast'),
    buffCdMs: 1000 * r('spin_fast'),
    buffMs: 700 * r('spin_wide'),
    buffDmg: k('ks_vortex') ? 0.15 : 0,
    hpPct: 0.05 * r('vigor') + (k('ks_bulwark') ? 0.2 : 0),
    defAdd: 2 * r('guard'),
    healOnKillPct: 0.02 * r('lifesteal'),
    finisherCrit: k('ks_executioner') ? 0.25 : 0,
    aspdPct: k('ks_tempest') ? 0.2 : 0,
    movePct: k('ks_tempest') ? 0.1 : 0,
    pull: k('ks_vortex'),
    killCdMs: k('ks_flow') ? 700 : 0,
    dmgTaken: k('ks_bulwark') ? 0.12 : 0,
    dodgeCdPct: k('ks_dancer') ? 0.45 : 0,
    dodgeStrike: k('ks_dancer'),
    mainPct: 0.04 * r('focus') + (k('ks_devotion') ? 0.2 : 0),
    bleedPerSec: 0.08 * r('deepcut'),
    burstPct: 0.15 * r('burst'),
    fullCrit: 0.1 * r('exploit'),
    burstHeal: 0.007 * r('harvest'),
    techMult: k('ks_devotion') ? 0.6 : 1,
    chainReact: k('ks_chainreact'),
  };
}

/** 저장 데이터에서 읽은 값을 검증. 핵심 특성은 갈래마다 하나만 남긴다 */
export function sanitizeRanks(raw: unknown): SkillRanks {
  const out: SkillRanks = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const def of SKILLS) {
    const v = (raw as Record<string, unknown>)[def.id];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const n = Math.max(0, Math.min(def.max, Math.floor(v)));
    if (n <= 0) continue;
    if (def.keystone && keystoneOf(out, def.col)) continue;
    out[def.id] = n;
  }
  return out;
}

/** 포인트보다 많이 찍혀 있으면 (예전 저장) 전부 돌려준다 */
export function fitRanks(level: number, ranks: SkillRanks): SkillRanks {
  return pointsSpent(ranks) > pointsTotal(level) ? {} : ranks;
}
