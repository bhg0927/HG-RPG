/**
 * 보스 각성 (엔딩 뒤 재도전 난이도). 순수 함수.
 * - 드래곤을 처음 쓰러뜨리면 보스 다섯이 모두 각성한다. 단계는 보스마다 따로.
 * - 열린 가장 높은 단계를 잡으면 다음 단계가 열린다. 0단계(원래 모습)나 낮은 단계로 골라 싸울 수도 있다.
 * - 긴 겨울의 셋은 「이름 없는 겨울」을 처음 쓰러뜨리면 따로 각성한다. 자기 모습 그대로 레벨 80에서 시작해 완만하게 오른다.
 * - 각성한 보스는 지역과 상관없이 「용의 둥지」(드래곤) 급에서 시작한다.
 *   원래 수치에 배율만 곱하면 초반 보스는 만렙에게 한두 대거리라 다시 잡을 뜻이 없다.
 */
import { BIGWOLF, CHIEF, DRAGON, GOLEM, HYDRA, NAMELESS, STAG, VICE, type EnemyStats } from '../config';
import { bossStats, levelGap, rewardScale, ZONE_LEVEL } from './levels';

export const AWAKEN_MAX = 20;
/** 각성 보스의 기준 레벨 (= 용의 둥지) */
export const AWAKEN_LEVEL = ZONE_LEVEL.peak;

/** 긴 겨울 보스의 각성 레벨 (= 만렙) */
export const WINTER_AWAKEN_LEVEL = 80;

export type CoreBoss = 'chief' | 'bigwolf' | 'golem' | 'hydra' | 'dragon';
export type WinterBoss = 'stag' | 'vice' | 'nameless';
export type BossId = CoreBoss | WinterBoss;
export const isWinterBoss = (k: string): k is WinterBoss => k === 'stag' || k === 'vice' || k === 'nameless';
/** 각성한 보스의 레벨. 균열에서는 모두 용의 둥지 급 */
export const awakenLevelOf = (id: string, rift = false) => (isWinterBoss(id) && !rift ? WINTER_AWAKEN_LEVEL : AWAKEN_LEVEL);

export interface BossInfo {
  id: BossId;
  short: string;
  where: string;
  base: EnemyStats;
  /** 각성했을 때(긴 겨울의 셋은 균열에서만) 드래곤 대비 체력 · 공격 */
  hp: number;
  atk: number;
}

/** 움직임이 빠른 보스일수록 때릴 틈이 적으므로 체력을 낮게 */
export const BOSSES: BossInfo[] = [
  { id: 'chief', short: '고블린 족장', where: '초소 지하', base: CHIEF.stats, hp: 0.75, atk: 0.85 },
  { id: 'bigwolf', short: '거대 늑대', where: '늑대 굴', base: BIGWOLF.stats, hp: 0.75, atk: 0.85 },
  { id: 'golem', short: '골렘', where: '채굴장', base: GOLEM.stats, hp: 0.95, atk: 1 },
  { id: 'hydra', short: '히드라', where: '히드라 둥지', base: HYDRA.stats, hp: 0.9, atk: 0.95 },
  { id: 'dragon', short: '흑요 드래곤', where: '용의 둥지', base: DRAGON.stats, hp: 1, atk: 1 },
  { id: 'stag', short: '서리뿔 큰사슴', where: '큰사슴의 벌판', base: STAG.stats, hp: 0.95, atk: 1 },
  { id: 'vice', short: '얼어붙은 부단장', where: '북쪽 망루', base: VICE.stats, hp: 0.85, atk: 0.95 },
  { id: 'nameless', short: '이름 없는 겨울', where: '겨울의 왕좌', base: NAMELESS.stats, hp: 1, atk: 1 },
];
export const BOSS_IDS = BOSSES.map((b) => b.id);
/** 봉인석 파편을 품었던 다섯 · 긴 겨울의 셋 */
export const CORE_IDS = BOSS_IDS.filter((b) => !isWinterBoss(b));
export const WINTER_IDS = BOSS_IDS.filter(isWinterBoss);
export const BOSS_INFO: Record<BossId, BossInfo> = Object.fromEntries(BOSSES.map((b) => [b.id, b])) as Record<BossId, BossInfo>;

export interface AwakenEntry {
  /** 열린 가장 높은 단계 (0 = 아직 엔딩 전) */
  unlocked: number;
  /** 지금 고른 단계 (0 = 원래 모습 ~ unlocked) */
  pick: number;
}
export type AwakenState = Record<BossId, AwakenEntry>;

export function newAwaken(): AwakenState {
  return Object.fromEntries(BOSS_IDS.map((id) => [id, { unlocked: 0, pick: 0 }])) as AwakenState;
}

/** 단계별 배율. 1단계에 체력 ×2.6, 그 뒤 단계마다 체력 ×1.22, 공격 ×1.08 */
export function awakenScale(level: number, winter = false) {
  const L = Math.max(0, Math.min(AWAKEN_MAX, Math.floor(level)));
  if (L === 0) return { hp: 1, atk: 1, def: 0, pace: 1, exp: 1, gold: 1, bonusItems: 0 };
  return {
    // 긴 겨울의 셋은 이미 만렙 보스라 완만하게
    hp: winter ? 1.15 * Math.pow(1.13, L - 1) : 2.6 * Math.pow(1.22, L - 1),
    atk: winter ? 1.05 * Math.pow(1.04, L - 1) : 1.32 * Math.pow(1.08, L - 1),
    def: winter ? 3 * L : 6 * L,
    /** 공격 준비 동작이 빨라진다 (최대 1.4배) */
    pace: Math.min(1.4, 1 + 0.04 * L),
    exp: 1 + 0.5 * L,
    gold: 1 + 0.3 * L,
    /** 추가로 떨어지는 전설 장비 수 */
    bonusItems: 1 + Math.floor(L / 4),
  };
}

/** 각성한 보스 수치 (level 1 이상) */
export function awakenedBoss(id: BossId, level: number, prefix = ''): EnemyStats {
  const b = BOSS_INFO[id];
  if (isWinterBoss(id) && !prefix) {
    // 제 모습 그대로 레벨 80에서
    const ref = bossStats(b.base, 'throne', WINTER_AWAKEN_LEVEL);
    const sc = awakenScale(level, true);
    return { ...b.base, name: `${b.base.name} · 각성 ${level}`, hp: Math.round(ref.hp * sc.hp), atk: Math.round(ref.atk * sc.atk), def: b.base.def + sc.def };
  }
  const ref = bossStats(DRAGON.stats, 'peak');
  const sc = awakenScale(level);
  return {
    ...b.base,
    name: prefix ? `${prefix} ${b.base.name}` : `${b.base.name} · 각성 ${level}`,
    hp: Math.round(ref.hp * b.hp * sc.hp),
    atk: Math.round(ref.atk * b.atk * sc.atk),
    def: b.base.def + sc.def,
  };
}

/** 각성 · 균열 보스 경험치. 만렙이면 레벨 차로 1/10이 되는 것을 절반까지만 줄인다 */
export function awakenedExp(id: BossId, level: number, playerLv: number, rift = false): number {
  const at = awakenLevelOf(id, rift);
  const gap = Math.max(0.5, levelGap(playerLv, at).exp);
  return Math.round(800 * BOSS_INFO[id].hp * rewardScale(at).exp * awakenScale(level).exp * gap);
}

/** 쓰러뜨린 가장 높은 단계 */
export function clearedStage(st: AwakenState, id: BossId): number {
  return Math.max(0, st[id].unlocked - 1);
}

/** 보스를 쓰러뜨렸을 때 단계 갱신. 새로 열린 단계가 있으면 그 번호를 돌려준다 */
export function onBossKill(st: AwakenState, id: BossId, foughtLevel: number): number | null {
  if (id === 'dragon' && st.dragon.unlocked === 0) {
    // 엔딩: 보스 다섯이 모두 각성한다
    for (const b of CORE_IDS) st[b] = { unlocked: Math.max(1, st[b].unlocked), pick: Math.max(1, st[b].pick) };
    return 1;
  }
  if (id === 'nameless' && st.nameless.unlocked === 0) {
    // 종막: 긴 겨울의 셋이 각성한다
    for (const b of WINTER_IDS) st[b] = { unlocked: 1, pick: 1 };
    return 1;
  }
  const e = st[id];
  if (foughtLevel > 0 && foughtLevel >= e.unlocked && e.unlocked <= AWAKEN_MAX) {
    // 20단계까지 잡으면 unlocked 는 21 (= 모두 정복). 고르는 단계는 20까지
    e.unlocked++;
    if (e.unlocked > AWAKEN_MAX) return null;
    e.pick = e.unlocked; // 다음엔 새 단계로
    return e.unlocked;
  }
  return null;
}

/** 고를 수 있는 가장 높은 단계 */
export function maxPick(e: AwakenEntry): number {
  return Math.min(AWAKEN_MAX, e.unlocked);
}

export function sanitizeAwaken(raw: unknown, dragonDefeated: boolean, winterEnded = false): AwakenState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // 예전 저장: 드래곤 하나만 { unlocked, pick }
  const src: Record<string, unknown> = 'unlocked' in r ? { dragon: r } : r;
  const out = newAwaken();
  for (const id of BOSS_IDS) {
    const e = (src[id] && typeof src[id] === 'object' ? src[id] : {}) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : null);
    const unlocked = (isWinterBoss(id) ? winterEnded : dragonDefeated) ? Math.max(1, Math.min(AWAKEN_MAX + 1, n(e.unlocked) ?? 1)) : 0;
    const top = Math.min(AWAKEN_MAX, unlocked);
    out[id] = { unlocked, pick: Math.max(0, Math.min(top, n(e.pick) ?? top)) };
  }
  return out;
}

// ---- 봉인의 균열 (시련의 굴 깊은 층의 보스 방) ----
export const RIFT_FROM = 30;
export const RIFT_EVERY = 5;

export function isRift(depth: number): boolean {
  return depth >= RIFT_FROM && depth % RIFT_EVERY === 0;
}

/** 균열 보스의 강함 = 각성 몇 단계인가 (30층 2단계, 5층마다 +2) */
export function riftStage(depth: number): number {
  return Math.min(AWAKEN_MAX, 2 + 2 * Math.max(0, Math.floor((depth - RIFT_FROM) / RIFT_EVERY)));
}

// ---- 봉인 수호자 세트 ----
/** 각성 3단계(균열은 모두)부터 봉인 세트 조각이 떨어질 확률 */
export function sealedChance(stage: number, rift: boolean): number {
  if (rift) return 0.5;
  return stage >= 3 ? Math.min(0.6, 0.25 + 0.03 * (stage - 3)) : 0;
}
