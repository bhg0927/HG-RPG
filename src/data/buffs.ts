/**
 * 버프: 무기와 상관없이 하나를 골라 두고, 버프 버튼으로 몇 초 동안 강해진다.
 * 동작은 entities/player/buffs.ts, 여기는 목록과 수치.
 */
export type BuffId = 'cry' | 'guard' | 'gale' | 'infuse' | 'counter';

export interface BuffDef {
  id: BuffId;
  name: string;
  desc: string;
  /** 이 레벨부터 쓸 수 있다 */
  level: number;
  /** 이어지는 시간 · 대기시간 (쓴 순간부터 함께 흐른다) */
  ms: number;
  cooldown: number;
  icon: string;
  color: number;
}

export const BUFF_FX = {
  cry: { dmg: 0.3, aspd: 0.25 },
  guard: { taken: 0.5 },
  gale: { move: 1.3, dodgeCd: 0.5 },
  infuse: { burnPerSec: 0.2, slow: 0.25, shock: 0.05, ms: 3000, turnMs: 1000 },
  counter: { max: 3, mult: 2.2, reach: 40, invulnMs: 450 },
} as const;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const F = BUFF_FX;

export const BUFFS: Record<BuffId, BuffDef> = {
  cry: { id: 'cry', name: '전투 함성', desc: `6초 동안 공격력 +${pct(F.cry.dmg)}, 공격 속도 +${pct(F.cry.aspd)}`, level: 1, ms: 6000, cooldown: 20000, icon: 'ico-cry', color: 0xff5a4a },
  guard: { id: 'guard', name: '수호 태세', desc: `6초 동안 받는 피해 −${pct(1 - F.guard.taken)}, 밀려나지 않음`, level: 8, ms: 6000, cooldown: 20000, icon: 'ico-guard', color: 0xffd86a },
  gale: { id: 'gale', name: '질풍', desc: `8초 동안 이동 속도 +${pct(F.gale.move - 1)}, 구르기 대기시간 −${pct(1 - F.gale.dodgeCd)}`, level: 14, ms: 8000, cooldown: 18000, icon: 'ico-dash', color: 0x9ff0d0 },
  infuse: { id: 'infuse', name: '원소 부여', desc: '8초 동안 공격에 화상 · 한기 · 감전이 1초씩 돌아가며 부여', level: 20, ms: 8000, cooldown: 20000, icon: 'ico-infuse', color: 0xb8a0ff },
  counter: { id: 'counter', name: '반격 태세', desc: `6초 동안 맞으면 피해를 막고 반격 (공격력 ${pct(F.counter.mult)}, 반드시 치명타, 최대 ${F.counter.max}회)`, level: 25, ms: 6000, cooldown: 20000, icon: 'ico-parry', color: 0x9fe0ff },
};

export const BUFF_IDS: BuffId[] = ['cry', 'guard', 'gale', 'infuse', 'counter'];

/** 지금 레벨에서 쓸 수 있는가 */
export function buffUnlocked(id: BuffId, level: number): boolean {
  return level >= BUFFS[id].level;
}

/** 지금 쓰는 버프 (고른 것이 잠겨 있으면 전투 함성) */
export function activeBuff(id: BuffId, level: number): BuffId {
  return buffUnlocked(id, level) ? id : 'cry';
}

/** 이 레벨부터 버프를 둘 고른다. 버튼 한 번에 함께 켜지고, 대기시간은 긴 쪽을 따른다 */
export const BUFF2_LEVEL = 65;

/** 버튼을 누르면 켜지는 버프들 */
export function activeBuffs(first: BuffId, second: BuffId | '', level: number): BuffId[] {
  const a = activeBuff(first, level);
  return second && second !== a && level >= BUFF2_LEVEL && buffUnlocked(second, level) ? [a, second] : [a];
}

export const sanitizeBuff2 = (v: unknown): BuffId | '' => (typeof v === 'string' && BUFF_IDS.includes(v as BuffId) ? (v as BuffId) : '');

/** 레벨이 from 에서 to 로 오르며 새로 열린 버프 */
export function buffsUnlockedBetween(from: number, to: number): BuffDef[] {
  return BUFF_IDS.map((id) => BUFFS[id]).filter((d) => d.level > from && d.level <= to);
}

/** 예전 보조 기술 → 그 자리를 이은 버프 */
const FROM_AUX: Record<string, BuffId> = { cry: 'cry', guard: 'guard', dash: 'gale', bomb: 'infuse' };

/** 저장에서 읽은 버프. 없으면 예전 보조 기술에서 옮긴다 */
export function sanitizeBuff(v: unknown, aux?: unknown): BuffId {
  if (typeof v === 'string' && (BUFF_IDS as string[]).includes(v)) return v as BuffId;
  return typeof aux === 'string' && Object.hasOwn(FROM_AUX, aux) ? FROM_AUX[aux] : 'cry';
}
