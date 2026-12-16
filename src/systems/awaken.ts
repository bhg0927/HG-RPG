/**
 * 각성한 흑요 드래곤 (엔딩 뒤 재도전 난이도). 순수 함수.
 * 처음 쓰러뜨린 뒤부터 드래곤은 「각성 단계」만큼 강해져서 돌아온다.
 * 지금 열린 가장 높은 단계를 잡으면 다음 단계가 열린다. 낮은 단계로 골라 싸울 수도 있다.
 */
import type { EnemyStats } from '../config';

export const AWAKEN_MAX = 20;

export interface AwakenState {
  /** 열린 가장 높은 단계 (0 = 아직 엔딩 전) */
  unlocked: number;
  /** 지금 고른 단계 (1 ~ unlocked) */
  pick: number;
}

export function newAwaken(): AwakenState {
  return { unlocked: 0, pick: 0 };
}

/** 단계별 배율. 1단계에 체력 ×2, 그 뒤 단계마다 체력 ×1.22, 공격 ×1.08 (보스 수치가 지역 레벨 기준으로 바뀐 v0.3 에 맞춤) */
export function awakenScale(level: number) {
  const L = Math.max(0, Math.min(AWAKEN_MAX, Math.floor(level)));
  if (L === 0) return { hp: 1, atk: 1, def: 0, pace: 1, exp: 1, gold: 1, bonusItems: 0 };
  return {
    hp: 2 * Math.pow(1.22, L - 1),
    atk: 1.3 * Math.pow(1.08, L - 1),
    def: 6 * L,
    /** 공격 준비 동작이 빨라진다 (최대 1.4배) */
    pace: Math.min(1.4, 1 + 0.04 * L),
    exp: 1 + 0.5 * L,
    gold: 1 + 0.3 * L,
    /** 추가로 떨어지는 전설 장비 수 */
    bonusItems: 1 + Math.floor(L / 4),
  };
}

export function awakenedDragon(base: EnemyStats, level: number): EnemyStats {
  const sc = awakenScale(level);
  if (level <= 0) return { ...base };
  return {
    ...base,
    name: `${base.name} · 각성 ${level}`,
    hp: Math.round(base.hp * sc.hp),
    atk: Math.round(base.atk * sc.atk),
    def: base.def + sc.def,
  };
}

/** 드래곤을 쓰러뜨렸을 때 단계 갱신. 새로 열린 단계가 있으면 그 번호를 돌려준다 */
export function onDragonKill(st: AwakenState, foughtLevel: number): number | null {
  if (st.unlocked === 0) {
    st.unlocked = 1;
    st.pick = 1;
    return 1;
  }
  if (foughtLevel >= st.unlocked && st.unlocked < AWAKEN_MAX) {
    st.unlocked++;
    st.pick = st.unlocked; // 다음엔 새 단계로
    return st.unlocked;
  }
  return null;
}

export function sanitizeAwaken(raw: unknown, dragonDefeated: boolean): AwakenState {
  const r = (raw ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 0);
  // 이 기능이 생기기 전 엔딩을 본 저장: 1단계부터
  const unlocked = Math.max(dragonDefeated ? 1 : 0, Math.min(AWAKEN_MAX, n(r.unlocked)));
  const pick = unlocked === 0 ? 0 : Math.max(1, Math.min(unlocked, n(r.pick) || unlocked));
  return { unlocked, pick };
}
