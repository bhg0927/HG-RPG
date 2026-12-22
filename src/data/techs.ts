/**
 * 무기 기술 변형과 기술 룬 (v0.3 P2).
 * - 무기마다 기술 3종 중 하나를 골라 쓴다. 버튼은 그대로 1개.
 * - 룬은 「지금 쓰는 기술」에만 붙는다 (평타 · 능력치에는 영향 없음: 강화 예산 원칙).
 */
import type { WeaponType } from './items';

export type TechId =
  | 'spin' // 검: 회전 베기
  | 'lunge' // 검: 돌진 찌르기
  | 'parry' // 검: 반격 자세
  | 'slam' // 도끼: 대지 강타
  | 'whirl' // 도끼: 휩쓸기
  | 'throw' // 도끼: 투척 도끼
  | 'frost' // 지팡이: 서리 장판
  | 'fireball' // 지팡이: 화염구
  | 'chain'; // 지팡이: 번개 사슬

export interface TechDef {
  id: TechId;
  weapon: WeaponType;
  name: string;
  desc: string;
  /** 열리는 레벨 */
  level: number;
  /** 기본 대기시간 (ms) */
  cooldown: number;
  /** HUD 버튼 그림 */
  icon: string;
}

export const TECHS: Record<TechId, TechDef> = {
  spin: { id: 'spin', weapon: 'sword', name: '회전 베기', desc: '한 바퀴 돌며 주변을 모두 벱니다 (공격력 220%)', level: 1, cooldown: 4000, icon: 'ico-spin' },
  lunge: {
    id: 'lunge',
    weapon: 'sword',
    name: '돌진 찌르기',
    desc: '앞으로 미끄러지며 길 위의 적을 모두 꿰뚫습니다 (공격력 260%). 맞은 적은 3초간 출혈 (초당 30%). 돌진 중엔 맞지 않습니다',
    level: 25,
    cooldown: 4500,
    icon: 'ico-lunge',
  },
  parry: {
    id: 'parry',
    weapon: 'sword',
    name: '반격 자세',
    desc: '0.8초 동안 막는 자세. 그사이 맞으면 피해를 없애고 큰 반격 (공격력 450%, 반드시 치명타). 아무도 안 때리면 가벼운 베기',
    level: 45,
    cooldown: 5000,
    icon: 'ico-parry',
  },
  slam: { id: 'slam', weapon: 'axe', name: '대지 강타', desc: '내려찍어 주변 적을 기절시킵니다 (공격력 290%)', level: 1, cooldown: 5200, icon: 'ico-slam' },
  whirl: {
    id: 'whirl',
    weapon: 'axe',
    name: '휩쓸기',
    desc: '세 바퀴 연달아 돕니다 (한 바퀴 공격력 130%). 마지막 바퀴에 적을 끌어당깁니다',
    level: 25,
    cooldown: 6000,
    icon: 'ico-whirl',
  },
  throw: {
    id: 'throw',
    weapon: 'axe',
    name: '투척 도끼',
    desc: '도끼를 던져 갈 때 한 번, 돌아올 때 한 번 맞힙니다 (각 공격력 190%)',
    level: 45,
    cooldown: 4500,
    icon: 'ico-throw',
  },
  frost: { id: 'frost', weapon: 'staff', name: '서리 장판', desc: '적 발밑에 얼음 장판: 여러 번 피해를 주고 얼립니다', level: 1, cooldown: 6500, icon: 'ico-frost' },
  fireball: {
    id: 'fireball',
    weapon: 'staff',
    name: '화염구',
    desc: '큰 불덩이를 날려 크게 터뜨립니다 (공격력 320%). 맞은 적은 3초간 화상 (초당 40%)',
    level: 25,
    cooldown: 6000,
    icon: 'ico-fireball',
  },
  chain: {
    id: 'chain',
    weapon: 'staff',
    name: '번개 사슬',
    desc: '번개가 적 사이를 5번 튑니다 (한 번 공격력 160%, 잠깐 기절)',
    level: 45,
    cooldown: 5500,
    icon: 'ico-chain',
  },
};

export const TECHS_OF: Record<WeaponType, TechId[]> = {
  sword: ['spin', 'lunge', 'parry'],
  axe: ['slam', 'whirl', 'throw'],
  staff: ['frost', 'fireball', 'chain'],
};

/** 전투 수치 */
export const TECH_FX = {
  lunge: { length: 72, speed: 340, width: 16, mult: 2.6, bleedPerSec: 0.3, bleedMs: 3000 },
  parry: { ms: 800, counterMult: 4.5, counterReach: 40, invulnMs: 600, missMult: 1.2 },
  whirl: { spins: 3, gapMs: 230, reach: 34, mult: 1.3 },
  throw: { range: 110, radius: 12, speed: 260, mult: 1.9 },
  fireball: { range: 130, speed: 220, radius: 40, mult: 3.2, burnPerSec: 0.4, burnMs: 3000 },
  chain: { jumps: 5, range: 80, firstRange: 130, mult: 1.6, stunMs: 300 },
};

// ---- 기술 룬 ----
export type RuneType = 'might' | 'wide' | 'flow' | 'ember' | 'siphon';
export const RUNE_TYPES: RuneType[] = ['might', 'wide', 'flow', 'ember', 'siphon'];
export const RUNE_MAX_GRADE = 3;
export const RUNE_GRADE_NAMES = ['', '', '빛나는', '찬란한'];

export interface RuneDef {
  name: string;
  /** 등급별 값 */
  values: [number, number, number];
  /** 설명 ({v} 자리에 값) */
  desc: string;
  color: string;
}

export const RUNES: Record<RuneType, RuneDef> = {
  might: { name: '위력의 룬', values: [0.15, 0.25, 0.35], desc: '기술 피해 +{v}%', color: '#ff8a6a' },
  wide: { name: '확장의 룬', values: [0.15, 0.25, 0.35], desc: '기술 범위 · 거리 +{v}%', color: '#7ad0ff' },
  flow: { name: '순환의 룬', values: [0.1, 0.15, 0.2], desc: '기술 대기시간 −{v}%', color: '#b8ff8a' },
  ember: { name: '불길의 룬', values: [0.25, 0.35, 0.5], desc: '기술에 맞은 적이 3초간 불탑니다 (초당 공격력 {v}%)', color: '#ffb43a' },
  siphon: { name: '흡수의 룬', values: [0.01, 0.015, 0.02], desc: '기술이 적을 맞힐 때마다 최대 체력의 {v}% 회복 (한 번에 최대 5명)', color: '#e08aff' },
};

/** 룬 칸이 열리는 레벨 */
export const RUNE_SLOT_LEVELS = [30, 50];

/** 합치기 비용 (같은 룬 3개 → 다음 등급) */
export function runeMergeGold(grade: number): number {
  return grade === 1 ? 400 : 1500;
}

/** 레벨 구간 보상 (레벨이 오를 때 알려 주고, 스킬 창에 다음 보상을 보여 준다) */
export const LEVEL_REWARDS: { level: number; text: string }[] = [
  { level: 20, text: '핵심 특성 (스킬 트리 맨 아래)' },
  { level: 25, text: '기술 변형 ①: 무기마다 두 번째 기술' },
  { level: 30, text: '기술 룬 첫째 칸 · 용병 2명 동행' },
  { level: 45, text: '기술 변형 ②: 무기마다 세 번째 기술' },
  { level: 50, text: '기술 룬 둘째 칸' },
  { level: 55, text: '용병 고유 기술 대기 −30%' },
  { level: 60, text: '잔불 각인 (끝없는 성장)' },
];
