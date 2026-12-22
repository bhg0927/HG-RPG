/**
 * 보조 기술: 무기와 상관없이 쓰는 두 번째 기술 (하나만 골라 낀다).
 */
export type AuxId = 'dash' | 'guard' | 'bomb' | 'cry';

export interface AuxDef {
  id: AuxId;
  name: string;
  desc: string;
  /** 이 레벨부터 쓸 수 있다 */
  level: number;
  cooldown: number;
}

export const AUX: Record<AuxId, AuxDef> = {
  dash: { id: 'dash', name: '돌진 베기', desc: '앞으로 빠르게 돌진하며 지나치는 적을 벱니다 (돌진 중 무적)', level: 1, cooldown: 6000 },
  guard: { id: 'guard', name: '수호 태세', desc: '3초 동안 받는 피해 60% 감소, 밀려나지 않음', level: 8, cooldown: 14000 },
  bomb: { id: 'bomb', name: '화염병', desc: '가까운 적에게 던져 폭발 + 바닥에 불이 남습니다', level: 14, cooldown: 9000 },
  cry: { id: 'cry', name: '전투 함성', desc: '6초 동안 공격력 +30%, 공격 속도 +25%', level: 20, cooldown: 20000 },
};

export const AUX_IDS: AuxId[] = ['dash', 'guard', 'bomb', 'cry'];

export const AUX_FX = {
  dash: { ms: 200, speed: 300, mult: 1.6, radius: 13 },
  guard: { ms: 3000, taken: 0.4 },
  bomb: { range: 110, radius: 28, mult: 2.2, flight: 360, fires: 5 },
  cry: { ms: 6000, dmg: 0.3, aspd: 0.25 },
} as const;

/** 지금 레벨에서 쓸 수 있는가 */
export function auxUnlocked(id: AuxId, level: number) {
  return level >= AUX[id].level;
}

/** 레벨이 오르며 새로 열린 보조 기술 */
export function auxUnlockedAt(level: number): AuxDef | null {
  return AUX_IDS.map((id) => AUX[id]).find((d) => d.level === level && d.level > 1) ?? null;
}

/** 레벨이 from 에서 to 로 오르며 새로 열린 보조 기술 */
export function auxUnlockedBetween(from: number, to: number): AuxDef[] {
  return AUX_IDS.map((id) => AUX[id]).filter((d) => d.level > from && d.level <= to);
}

export function sanitizeAux(v: unknown): AuxId {
  return typeof v === 'string' && (AUX_IDS as string[]).includes(v) ? (v as AuxId) : 'dash';
}
