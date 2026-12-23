/**
 * 특수 기술 변형과 기술 룬 (v0.3 P2).
 * - 무기마다 기술 3종 중 하나를 골라 쓴다. 버튼은 그대로 1개.
 * - 룬은 「지금 쓰는 기술」에만 붙는다 (평타 · 능력치에는 영향 없음: 강화 예산 원칙).
 */
import type { WeaponType } from './items';
import { ULT_FX } from './ult';
import type { SetId } from './sets';
import type { BossId } from '../systems/awaken';

export type TechId =
  | 'spin' // 검: 회전 베기
  | 'lunge' // 검: 돌진 찌르기
  | 'parry' // 검: 반격 자세
  | 'slam' // 도끼: 대지 강타
  | 'whirl' // 도끼: 휩쓸기
  | 'throw' // 도끼: 투척 도끼
  | 'frost' // 지팡이: 서리 장판
  | 'fireball' // 지팡이: 화염구
  | 'chain' // 지팡이: 번개 사슬
  | SigTechId;

/** 보스 무기 고유 기술 (그 보스의 무기를 들고, 그 보스 각성 3단계를 잡으면 열린다) */
export type SigTechId = 'sigchief' | 'sigwolf' | 'siggolem' | 'sighydra' | 'sigwyrm';

export interface TechDef {
  id: TechId;
  /** 무기 종류 (null = 보스 무기 고유 기술) */
  weapon: WeaponType | null;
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
  sigchief: { id: 'sigchief', weapon: null, name: '왕의 호령', desc: '발을 굴러 앞으로 뻗는 충격파 (공격력 330%, 0.7초 기절)', level: 1, cooldown: 5500, icon: 'ico-sigchief' },
  sigwolf: { id: 'sigwolf', weapon: null, name: '송곳니 연격', desc: '가까운 적들 사이를 뛰어다니며 5번 뭅니다 (한 번 공격력 95%). 그동안 맞지 않습니다', level: 1, cooldown: 6000, icon: 'ico-sigwolf' },
  siggolem: { id: 'siggolem', weapon: null, name: '심장석 파동', desc: '둘레로 파동이 두 번 퍼집니다 (한 번 공격력 190%, 두 번째는 더 넓고 0.8초 기절)', level: 1, cooldown: 6500, icon: 'ico-siggolem' },
  sighydra: { id: 'sighydra', weapon: null, name: '맹독 분출', desc: '적이 있는 곳에 독을 터뜨립니다 (공격력 220%). 맞은 적은 4초간 중독 (초당 50%)', level: 1, cooldown: 6000, icon: 'ico-sighydra' },
  sigwyrm: { id: 'sigwyrm', weapon: null, name: '용염 베기', desc: '앞쪽으로 넓게 용의 불길을 뿜습니다 (공격력 290%). 맞은 적은 3초간 화상 (초당 40%)', level: 1, cooldown: 5500, icon: 'ico-sigwyrm' },
};

/** 무기 세트(보스) → 고유 기술 */
export const SIG_OF_SET: Partial<Record<SetId, { tech: SigTechId; boss: BossId; who: string }>> = {
  chief: { tech: 'sigchief', boss: 'chief', who: '고블린 족장' },
  wolf: { tech: 'sigwolf', boss: 'bigwolf', who: '거대 늑대' },
  golem: { tech: 'siggolem', boss: 'golem', who: '골렘' },
  hydra: { tech: 'sighydra', boss: 'hydra', who: '히드라' },
  wyrm: { tech: 'sigwyrm', boss: 'dragon', who: '드래곤' },
};
/** 고유 기술이 열리는 각성 단계 */
export const SIG_STAGE = 3;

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
  sigchief: { steps: [20, 42, 64], radius: 18, gapMs: 90, mult: 3.3, stunMs: 700 },
  sigwolf: { bites: 5, gapMs: 110, range: 90, mult: 0.95 },
  siggolem: { radii: [36, 58], gapMs: 320, mult: 1.9, stunMs: 800 },
  sighydra: { range: 120, radius: 38, mult: 2.2, poisonPerSec: 0.5, poisonMs: 4000 },
  sigwyrm: { reach: 62, halfAngle: 0.75, mult: 2.9, burnPerSec: 0.4, burnMs: 3000 },
};

// ---- 기술 룬 ----
/** 특수 기술에 끼우는 룬 */
export type TechRuneType = 'might' | 'wide' | 'flow' | 'ember' | 'siphon';
/** 주력 기술에만 끼우는 룬 (모양 · 속성을 바꾼다) */
export type ShapeRuneType = 'multi' | 'bounce' | 'pierce' | 'focus' | 'after' | 'haste' | 'thrift' | 'frost' | 'shock' | 'venom';
export type RuneType = TechRuneType | ShapeRuneType;
export const TECH_RUNES: TechRuneType[] = ['might', 'wide', 'flow', 'ember', 'siphon'];
export const RUNE_TYPES: RuneType[] = [...TECH_RUNES, 'multi', 'bounce', 'pierce', 'focus', 'after', 'haste', 'thrift', 'frost', 'shock', 'venom'];
export const RUNE_MAX_GRADE = 3;
export const RUNE_GRADE_NAMES = ['', '', '빛나는', '찬란한'];

export interface RuneDef {
  name: string;
  /** 등급별 값 */
  values: [number, number, number];
  /** 설명 ({v} 자리에 값) */
  desc: string;
  color: string;
  /** 주력 기술에 끼웠을 때 값 · 설명이 다르면 */
  main?: { values: [number, number, number]; desc: string };
}

export const RUNES: Record<RuneType, RuneDef> = {
  might: { name: '위력의 룬', values: [0.15, 0.25, 0.35], desc: '기술 피해 +{v}%', color: '#ff8a6a', main: { values: [0.06, 0.1, 0.14], desc: '피해 +{v}%' } },
  wide: { name: '확장의 룬', values: [0.15, 0.25, 0.35], desc: '기술 범위 · 거리 +{v}%', color: '#7ad0ff', main: { values: [0.12, 0.2, 0.28], desc: '범위 · 거리 +{v}%' } },
  flow: { name: '순환의 룬', values: [0.1, 0.15, 0.2], desc: '기술 대기시간 −{v}%', color: '#b8ff8a' },
  ember: { name: '불길의 룬', values: [0.25, 0.35, 0.5], desc: '기술에 맞은 적이 3초간 불탑니다 (초당 공격력 {v}%)', color: '#ffb43a', main: { values: [0.2, 0.32, 0.45], desc: '맞은 적이 3초간 불탑니다 (초당 공격력 {v}%)' } },
  siphon: { name: '흡수의 룬', values: [0.01, 0.015, 0.02], desc: '기술이 적을 맞힐 때마다 최대 체력의 {v}% 회복 (한 번에 최대 5명)', color: '#e08aff' },
  multi: { name: '갈래의 룬', values: [0.74, 0.82, 0.9], desc: '세 갈래로 나갑니다. 한 갈래의 피해는 {v}%, 같은 적은 한 번만 맞습니다', color: '#ffd84a' },
  bounce: { name: '튕김의 룬', values: [0.5, 0.65, 0.8], desc: '맞힌 뒤 가까운 다른 적에게 튑니다 (피해 {v}%). 처음 피해 −8%', color: '#7affc8' },
  pierce: { name: '관통의 룬', values: [0.9, 0.95, 1], desc: '적 둘을 더 뚫고 지나갑니다. 피해는 {v}%', color: '#d8e4f0' },
  focus: { name: '집중의 룬', values: [0.14, 0.2, 0.26], desc: '피해 +{v}%, 대신 범위 −25%', color: '#ff5a7a' },
  after: { name: '여진의 룬', values: [0.4, 0.55, 0.7], desc: '묵직한 한 방 자리가 잠시 뒤 또 터집니다 (그 한 방의 {v}%). 공격 속도 −8%', color: '#d8a060' },
  haste: { name: '속사의 룬', values: [0.18, 0.23, 0.28], desc: '공격 속도 +{v}%, 한 번의 피해 −12%. 마나도 그만큼 빨리 씁니다', color: '#fff27a' },
  thrift: { name: '절약의 룬', values: [0.18, 0.27, 0.36], desc: '마나를 {v}% 덜 씁니다', color: '#5a9cff' },
  frost: { name: '서리의 룬', values: [0.2, 0.28, 0.36], desc: '얼음 속성: 맞은 적이 {v}% 느려지고, 묵직한 한 방에 잠깐 얼어붙습니다 (보스는 얼지 않음)', color: '#a8e8ff' },
  shock: { name: '감전의 룬', values: [0.05, 0.08, 0.12], desc: '번개 속성: 맞은 적이 3초간 받는 모든 피해 +{v}%', color: '#a08aff' },
  venom: { name: '맹독의 룬', values: [0.3, 0.36, 0.42], desc: '독 속성: 바로 주는 피해 −20%, 대신 독이 5번까지 쌓입니다 (다 쌓이면 이 기술 피해의 {v}%가 더 들어감)', color: '#8ee05a' },
};

/** 주력 기술의 룬 칸이 열리는 레벨 */
export const MAIN_SLOT_LEVELS = [5, 15, 30];

/** 특수 기술의 룬 칸이 열리는 레벨 */
export const RUNE_SLOT_LEVELS = [30, 50];

/** 합치기 비용 (같은 룬 3개 → 다음 등급) */
export function runeMergeGold(grade: number): number {
  return grade === 1 ? 400 : 1500;
}

/** 레벨 구간 보상 (레벨이 오를 때 알려 주고, 스킬 창에 다음 보상을 보여 준다) */
export const LEVEL_REWARDS: { level: number; text: string }[] = [
  { level: 5, text: '주력 룬 첫째 칸 · 첫 룬 하나 고르기' },
  { level: ULT_FX.level, text: '필살기: 화면의 적을 한꺼번에 (대기 60초) · 주력 룬 둘째 칸' },
  { level: 20, text: '핵심 특성 (스킬 트리 맨 아래)' },
  { level: 25, text: '기술 변형 ①: 무기마다 두 번째 기술' },
  { level: 30, text: '특수 룬 첫째 칸 · 주력 룬 셋째 칸 · 용병 2명 동행' },
  { level: 45, text: '기술 변형 ②: 무기마다 세 번째 기술' },
  { level: 50, text: '특수 룬 둘째 칸' },
  { level: 55, text: '용병 고유 기술 대기 −30%' },
  { level: 60, text: '잔불 각인 (끝없는 성장)' },
];
