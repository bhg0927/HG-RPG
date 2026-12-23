/**
 * 주력 기술: 공격 버튼에 등록해 두고 평타처럼 계속 쓰는 기술 (v0.8 S1).
 * - 한 번 쓸 때마다 마나가 든다. 마나가 모자라면 같은 버튼에서 평타가 나간다 (규칙은 systems/mana.ts).
 * - 세 번째(휩쓸기는 여섯 번째)는 늘 「묵직한 한 방」: 막타에 붙는 특성 · 전설 효과가 그대로 통한다.
 * - 특수 기술(기술 버튼)에 붙는 룬 · 특성 · 세트는 주력 기술에 영향을 주지 않는다.
 */
import type { WeaponType } from './items';
import type { SigTechId } from './techs';

export type MainId = 'spin' | 'lunge' | 'wave' | 'slam' | 'whirl' | 'throw' | 'fireball' | 'chain' | 'frost' | SigMainId;

/** 보스 무기의 주력 기술 (고유 기술과 같은 조건으로 열린다) */
export type SigMainId = 'mchief' | 'mwolf' | 'mgolem' | 'mhydra' | 'mwyrm';

export interface MainBeat {
  /** 한 적에게 들어가는 공격력 배율 (여러 번 맞히는 기술은 모두 더한 값) */
  mult: number;
  /** 다음 공격까지 (ms, 공격 속도로 줄어든다) */
  interval: number;
  heavy: boolean;
}

export interface MainDef {
  id: MainId;
  /** 무기 (보스 기술은 밸런스 계산에서 견줄 평타) */
  weapon: WeaponType;
  name: string;
  desc: string;
  icon: string;
  /** 한 번 쓸 때 드는 마나 */
  cost: number;
  /** 열리는 무기 숙련 레벨 */
  mastery: number;
  /** 자동 조준 · 자동 공격 거리 */
  range: number;
  /** 한 번의 피해를 몇 번에 나눠 맞히나 */
  hits: number;
  /** 한 번 쓸 때 닿는 적 수 (밸런스 계산용 어림값, 무리 넷 기준) */
  cleave: number;
  beats: MainBeat[];
}

/** 약 · 약 · 강 세 박자 */
const three = (a: number, b: number, ia: number, ib: number): MainBeat[] => [
  { mult: a, interval: ia, heavy: false },
  { mult: a, interval: ia, heavy: false },
  { mult: b, interval: ib, heavy: true },
];

export const MAINS: Record<MainId, MainDef> = {
  spin: { id: 'spin', weapon: 'sword', name: '회전 베기', desc: '한 바퀴씩 돌며 둘레를 모두 벱니다', icon: 'ico-spin', cost: 7, mastery: 1, range: 30, hits: 1, cleave: 3.5, beats: three(1.6, 2.7, 430, 620) },
  lunge: { id: 'lunge', weapon: 'sword', name: '돌진 찌르기', desc: '짧게 파고들며 줄지은 적을 꿰뚫습니다. 한 적에게 가장 셉니다', icon: 'ico-lunge', cost: 8, mastery: 3, range: 62, hits: 1, cleave: 2, beats: three(2.1, 3.3, 440, 640) },
  wave: { id: 'wave', weapon: 'sword', name: '칼바람', desc: '칼바람을 날려 멀리 있는 적까지 벱니다 (최대 4마리 관통)', icon: 'ico-wave', cost: 8, mastery: 6, range: 90, hits: 1, cleave: 2.2, beats: three(1.7, 2.8, 420, 640) },
  slam: { id: 'slam', weapon: 'axe', name: '대지 강타', desc: '느리고 묵직하게 땅을 내려찍습니다. 세 번째는 적을 잠깐 기절시킵니다', icon: 'ico-slam', cost: 13, mastery: 1, range: 32, hits: 1, cleave: 3.5, beats: three(2.9, 4.3, 760, 980) },
  whirl: {
    id: 'whirl',
    weapon: 'axe',
    name: '휩쓸기',
    desc: '누르고 있는 동안 돌면서 걸어 다닙니다. 둘레의 적을 계속 벱니다',
    icon: 'ico-whirl',
    cost: 4,
    mastery: 3,
    range: 34,
    hits: 1,
    cleave: 3.2,
    beats: [...Array.from({ length: 5 }, () => ({ mult: 0.7, interval: 240, heavy: false })), { mult: 1.4, interval: 240, heavy: true }],
  },
  throw: { id: 'throw', weapon: 'axe', name: '투척 도끼', desc: '도끼를 던져 갈 때 한 번, 돌아올 때 한 번 맞힙니다', icon: 'ico-throw', cost: 10, mastery: 6, range: 86, hits: 2, cleave: 2.4, beats: three(2, 3, 560, 760) },
  fireball: { id: 'fireball', weapon: 'staff', name: '화염구', desc: '불덩이가 터지며 주변까지 태웁니다. 맞은 적은 3초간 화상', icon: 'ico-fireball', cost: 10, mastery: 1, range: 112, hits: 1, cleave: 2.4, beats: three(1.7, 2.6, 600, 820) },
  chain: { id: 'chain', weapon: 'staff', name: '번개 사슬', desc: '번개가 적 셋 사이를 튑니다. 세 번째는 다섯까지', icon: 'ico-chain', cost: 9, mastery: 3, range: 110, hits: 1, cleave: 3.3, beats: three(1.4, 2.1, 500, 740) },
  frost: { id: 'frost', weapon: 'staff', name: '서리 장판', desc: '적 발밑에 작은 얼음 장판을 연달아 깝니다. 위에 선 적은 느려집니다', icon: 'ico-frost', cost: 11, mastery: 6, range: 108, hits: 3, cleave: 3, beats: three(1.95, 2.6, 700, 900) },
  mchief: { id: 'mchief', weapon: 'sword', name: '왕의 행진', desc: '발을 구를 때마다 충격파가 앞으로 세 걸음 뻗어 나갑니다', icon: 'ico-sigchief', cost: 8, mastery: 0, range: 58, hits: 1, cleave: 2.9, beats: three(2.15, 3.45, 440, 640) },
  mwolf: {
    id: 'mwolf',
    weapon: 'axe',
    name: '늑대의 사냥',
    desc: '가까운 적에게 달려들며 빠르게 물어뜯습니다. 한 적에게 아주 셉니다',
    icon: 'ico-sigwolf',
    cost: 4.5,
    mastery: 0,
    range: 60,
    hits: 1,
    cleave: 1.8,
    beats: [...Array.from({ length: 4 }, () => ({ mult: 1.22, interval: 260, heavy: false })), { mult: 2.35, interval: 330, heavy: true }],
  },
  mgolem: { id: 'mgolem', weapon: 'axe', name: '심장석 고동', desc: '몸 둘레로 파동이 두 겹 퍼집니다. 두 번째 파동은 훨씬 멀리 닿습니다', icon: 'ico-siggolem', cost: 12, mastery: 0, range: 32, hits: 2, cleave: 3.3, beats: three(3.15, 4.8, 740, 960) },
  mhydra: { id: 'mhydra', weapon: 'staff', name: '세 머리의 독침', desc: '독침 셋이 가까운 적을 하나씩 쫓아갑니다. 적이 하나면 셋 다 맞습니다. 맞은 적은 중독', icon: 'ico-sighydra', cost: 9.5, mastery: 0, range: 115, hits: 3, cleave: 2.1, beats: three(2.25, 3.4, 580, 800) },
  mwyrm: {
    id: 'mwyrm',
    weapon: 'sword',
    name: '용의 숨결',
    desc: '누르고 있는 동안 걸어 다니며 앞쪽으로 불길을 뿜습니다. 맞은 적은 화상',
    icon: 'ico-sigwyrm',
    cost: 4.2,
    mastery: 0,
    range: 56,
    hits: 1,
    cleave: 2.8,
    beats: [...Array.from({ length: 5 }, () => ({ mult: 1.13, interval: 250, heavy: false })), { mult: 2.1, interval: 300, heavy: true }],
  },
};

/** 보스 기술에는 진화가 없는 대신, 진화한 기술과 견주도록 처음부터 세다 */
export const isSigMain = (id: MainId): id is SigMainId => MAINS[id].mastery === 0;

export const SIG_MAIN: Record<SigTechId, SigMainId> = { sigchief: 'mchief', sigwolf: 'mwolf', siggolem: 'mgolem', sighydra: 'mhydra', sigwyrm: 'mwyrm' };

export const MAINS_OF: Record<WeaponType, MainId[]> = {
  sword: ['spin', 'lunge', 'wave'],
  axe: ['slam', 'whirl', 'throw'],
  staff: ['fireball', 'chain', 'frost'],
};

/** 전투 수치 */
export const MAIN_FX = {
  /** 이만큼 쉬면 박자를 처음부터 */
  resetMs: 1100,
  spin: { reach: 30, heavyReach: 34 },
  lunge: { reach: 46, halfAngle: 0.36, dash: 34, dashMs: 110 },
  wave: { speed: 250, radius: 11, heavyRadius: 16, pierce: 4 },
  slam: { radius: 32, heavyRadius: 38, stunMs: 500 },
  whirl: { reach: 32, moveFactor: 0.75 },
  throw: { radius: 11, speed: 280 },
  fireball: { speed: 230, radius: 20, heavyRadius: 28, burnPerSec: 0.25, burnMs: 3000 },
  chain: { jumps: 3, heavyJumps: 5, range: 70 },
  frost: { radius: 24, heavyRadius: 30, ticks: 3, tickMs: 330, slow: 0.3, slowMs: 900 },
  mchief: { steps: [18, 37, 56], radius: 17, gapMs: 55 },
  mwolf: { radius: 17, dash: 46, dashMs: 90 },
  mgolem: { radii: [32, 52], split: [0.6, 0.4], gapMs: 170 },
  mhydra: { darts: 3, speed: 260, radius: 15, poisonPerSec: 0.2, poisonMs: 3000 },
  mwyrm: { reach: 56, halfAngle: 0.6, burnPerSec: 0.2, burnMs: 3000, moveFactor: 0.75 },
};

/** 지금 든 무기의 숙련으로 막 열린 주력 기술 */
export function mainUnlockedAt(weapon: WeaponType, mastery: number): MainDef | null {
  return MAINS_OF[weapon].map((id) => MAINS[id]).find((d) => d.mastery === mastery) ?? null;
}
