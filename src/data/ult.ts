/**
 * 궁극기: 무기마다 둘 (화면 전체형 · 한 적 집중형), 보스 무기는 고유 궁극기 하나 더.
 * 세 갈래가 저마다 좋은 자리가 다르다: 화면 전체 = 무리, 집중 = 보스, 보스 고유 = 넓게 + 상태.
 */
import type { WeaponType } from './items';
import type { SigTechId } from './techs';

export type WeaponUltId = 'blades' | 'moonflash' | 'quake' | 'mountain' | 'meteor' | 'thunder';
export type UltId = WeaponUltId | SigTechId;

export interface UltDef {
  id: UltId;
  /** 무기 (null = 보스 무기 고유) */
  weapon: WeaponType | null;
  level: number;
  name: string;
  desc: string;
  icon: string;
  color: number;
  /** screen 화면 전체 · duel 한 적 집중 · area 둘레 */
  kind: 'screen' | 'duel' | 'area';
  /** 공격력 배율 (모든 타격을 더한 값) */
  mult: number;
  /** 타격마다 나눠 갖는 몫 (합 1) */
  beats: number[];
  gapMs: number;
  /** 보스가 한 번에 받는 피해 상한 (최대 체력 비율). 단계 · 소환 패턴을 건너뛰지 못하게 */
  cap: number;
  /** 닿는 거리 (화면 전체형은 안 씀) */
  reach: number;
  /** 집중형: 표적 둘레 적이 받는 몫과 거리 */
  splash?: { share: number; range: number };
  /** 마지막 한 방의 기절 */
  stunMs?: number;
}

export const ULT_LEVEL2 = 45;

export const ULT_FX = {
  level: 15,
  /** 이 레벨부터 대기시간이 짧아진다 */
  fastLevel: 70,
  fastMs: 24000,
  cooldownMs: 30000,
  /** 룬 · 특성 · 처치로 아무리 줄여도 이만큼은 기다린다 */
  minMs: 20000,
  /** 위력을 올렸을 때 보스 상한도 절반만큼 오르지만 여기까지 */
  capMax: 0.12,
  /** 힘을 모으는 시간 */
  windupMs: 420,
  /** 마지막 한 방이 묻히는 상태 */
  dot: { perSec: 0.5, ms: 5000, shock: 0.1 },
};

const even = (n: number) => Array.from({ length: n }, () => 1 / n);
const SCREEN = { kind: 'screen', mult: 20, beats: even(5), gapMs: 170, cap: 0.08, reach: 0, level: ULT_FX.level } as const;
const DUEL = { kind: 'duel', mult: 34, cap: 0.11, reach: 150, level: ULT_LEVEL2 } as const;
const AREA = { kind: 'area', weapon: null, mult: 24, cap: 0.09, level: ULT_FX.level } as const;

export const ULTS: Record<UltId, UltDef> = {
  blades: { ...SCREEN, id: 'blades', weapon: 'sword', name: '천검난무', desc: '화면 가득 쏟아지는 빛의 검 (모든 적에게 공격력 2,000%)', icon: 'ico-ult-sword', color: 0xffe28a },
  quake: { ...SCREEN, id: 'quake', weapon: 'axe', name: '대지붕괴', desc: '땅을 쪼개 화면 전체를 뒤흔드는 일격 (모든 적에게 공격력 2,000%)', icon: 'ico-ult-axe', color: 0xff9a4a },
  meteor: { ...SCREEN, id: 'meteor', weapon: 'staff', name: '유성우', desc: '하늘에서 쏟아지는 불타는 별 (모든 적에게 공격력 2,000%)', icon: 'ico-ult-staff', color: 0xb79bff },
  moonflash: {
    ...DUEL, id: 'moonflash', weapon: 'sword', name: '월영난무', desc: '가장 강한 적 하나를 그림자처럼 오가며 난도질 (공격력 3,400%, 둘레 적 30%). 끝에 출혈', icon: 'ico-ult-sword2', color: 0xbfd8ff,
    beats: [...Array.from({ length: 7 }, () => 0.09), 0.37], gapMs: 105, splash: { share: 0.3, range: 46 },
  },
  mountain: {
    ...DUEL, id: 'mountain', weapon: 'axe', name: '파산격', desc: '가장 강한 적 하나에게 내려찍기 세 번 (공격력 3,400%, 둘레 적 30%). 끝에 1.5초 기절', icon: 'ico-ult-axe2', color: 0xffb060,
    beats: [0.18, 0.22, 0.6], gapMs: 330, splash: { share: 0.3, range: 60 }, stunMs: 1500,
  },
  thunder: {
    ...DUEL, id: 'thunder', weapon: 'staff', name: '뇌신창', desc: '가장 강한 적 하나에게 벼락 여섯 번 (공격력 3,400%, 둘레 적 30%). 끝에 감전', icon: 'ico-ult-staff2', color: 0x8fb8ff,
    beats: [...Array.from({ length: 5 }, () => 0.12), 0.4], gapMs: 135, splash: { share: 0.3, range: 80 }, stunMs: 400,
  },
  sigchief: { ...AREA, id: 'sigchief', name: '왕의 호령', desc: '발을 굴러 퍼뜨리는 세 겹 충격파 (둘레에 공격력 2,400%). 끝에 1.5초 기절', icon: 'ico-sigchief', color: 0xffd060, beats: [0.25, 0.3, 0.45], gapMs: 260, reach: 120, stunMs: 1500 },
  sigwolf: { ...AREA, id: 'sigwolf', name: '송곳니 연격', desc: '가까운 적 셋 사이를 뛰어다니며 열 번 물기 (모두 합쳐 공격력 3,000%). 문 자리마다 출혈', icon: 'ico-sigwolf', color: 0xff8080, mult: 30, beats: even(10), gapMs: 95, reach: 140 },
  siggolem: { ...AREA, id: 'siggolem', name: '심장석 파동', desc: '둘레로 네 번 퍼지는 파동 (공격력 2,400%). 끝에 1.5초 기절', icon: 'ico-siggolem', color: 0xff9a5a, beats: even(4), gapMs: 230, reach: 120, stunMs: 1500 },
  sighydra: { ...AREA, id: 'sighydra', name: '맹독 분출', desc: '적 다섯의 발밑에서 솟구치는 독 (공격력 2,400%). 끝에 5초 중독 (초당 50%)', icon: 'ico-sighydra', color: 0x9ae04a, beats: even(4), gapMs: 200, reach: 170 },
  sigwyrm: { ...AREA, id: 'sigwyrm', name: '용염 베기', desc: '앞쪽으로 길게 뿜는 용의 불길 (공격력 2,400%). 끝에 5초 화상 (초당 50%)', icon: 'ico-sigwyrm', color: 0xff8a3a, beats: even(6), gapMs: 130, reach: 160 },
};

export const ULTS_OF: Record<WeaponType, WeaponUltId[]> = {
  sword: ['blades', 'moonflash'],
  axe: ['quake', 'mountain'],
  staff: ['meteor', 'thunder'],
};

export function ultUnlocked(level: number, id?: UltId): boolean {
  return level >= (id ? ULTS[id].level : ULT_FX.level);
}

/** 궁극기 한 타의 피해: 보스면 그 타격 몫의 상한을 넘지 못한다 */
export function ultHitDamage(dmg: number, boss: boolean, maxHp: number, cap: number): number {
  return boss ? Math.max(1, Math.min(dmg, Math.floor(maxHp * cap))) : dmg;
}
