/**
 * 보스 무기 고유 기술의 이름표 · 룬 목록 · 레벨 보상.
 * 룬은 끼운 기술에만 붙는다 (평타 · 능력치에는 영향 없음: 강화 예산 원칙).
 */
import { RARITIES, type RegionId } from './items';
import { ULT_FX, ULT_LEVEL2 } from './ult';
import type { SetId } from './sets';
import type { BossId } from '../systems/awaken';

/** 보스 무기 고유 기술 (그 보스의 무기를 들고, 그 보스 각성 3단계를 잡으면 열린다) */
export type SigTechId = 'sigchief' | 'sigwolf' | 'siggolem' | 'sighydra' | 'sigwyrm';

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

// ---- 기술 룬 ----
/** 궁극기에 끼우는 룬 (앞 셋은 주력에도) */
export type TechRuneType = 'might' | 'wide' | 'flow' | 'ember' | 'siphon';
/** 주력 기술에만 끼우는 룬 (모양 · 속성을 바꾼다) */
export type ShapeRuneType = 'multi' | 'bounce' | 'pierce' | 'focus' | 'after' | 'haste' | 'thrift' | 'frost' | 'shock' | 'venom' | 'mana' | 'sniper' | 'bleed' | 'light' | 'surge' | 'charge' | 'orbit' | 'field' | 'ward';
export type RuneType = TechRuneType | ShapeRuneType;
export const TECH_RUNES: TechRuneType[] = ['might', 'wide', 'flow', 'ember', 'siphon'];
export const RUNE_TYPES: RuneType[] = [...TECH_RUNES, 'multi', 'bounce', 'pierce', 'focus', 'after', 'haste', 'thrift', 'frost', 'shock', 'venom', 'mana', 'sniper', 'bleed', 'light', 'surge', 'charge', 'orbit', 'field', 'ward'];
export const RUNE_MAX_GRADE = 4;
/** 전설 (수치는 희귀와 같다) */
export const RUNE_LEGEND = 4;
/** 각성 이 단계부터 보스가 전설 룬을 준다 */
export const LEGEND_DROP = { stage: 3, chance: 0.03 };
/** 등급 이름 · 색은 장비와 같다 (0번 자리는 비움) */
export const RUNE_GRADES = [null, ...RARITIES.slice(0, RUNE_MAX_GRADE)] as unknown as { name: string; color: string }[];

/** 묶음: 주공격에는 같은 묶음의 룬을 하나만 끼운다 (칸은 셋, 묶음은 넷) */
export type RuneGroup = 'force' | 'shape' | 'tint' | 'aid';
export const RUNE_GROUPS: Record<RuneGroup, { name: string; hint: string; types: RuneType[] }> = {
  force: { name: '힘', hint: '어떻게 세지나', types: ['might', 'focus', 'haste', 'mana', 'sniper', 'charge'] },
  shape: { name: '모양', hint: '어떻게 맞히나', types: ['multi', 'bounce', 'pierce', 'after', 'orbit', 'field'] },
  tint: { name: '속성', hint: '무엇을 묻히나', types: ['ember', 'frost', 'shock', 'venom', 'bleed'] },
  aid: { name: '도움', hint: '무엇이 편해지나', types: ['wide', 'thrift', 'ward', 'light', 'surge'] },
};
export const RUNE_GROUP_IDS = Object.keys(RUNE_GROUPS) as RuneGroup[];
/** 궁극기 전용 룬(순환 · 흡수)은 묶음이 없다 */
export const groupOf = (t: RuneType): RuneGroup | null => RUNE_GROUP_IDS.find((g) => RUNE_GROUPS[g].types.includes(t)) ?? null;

export interface RuneDef {
  name: string;
  /** 등급별 값 */
  values: [number, number, number];
  /** 설명 ({v} 자리에 값의 %, {s} 자리에 값 그대로) */
  desc: string;
  color: string;
  /** 주력 기술에 끼웠을 때 값 · 설명이 다르면 */
  main?: { values: [number, number, number]; desc: string };
}

export const RUNES: Record<RuneType, RuneDef> = {
  might: { name: '위력의 룬', values: [0.15, 0.25, 0.35], desc: '궁극기 피해 +{v}%', color: '#ff8a6a', main: { values: [0.06, 0.11, 0.16], desc: '피해 +{v}%' } },
  wide: { name: '확장의 룬', values: [0.15, 0.25, 0.35], desc: '궁극기 범위 +{v}%. 화면 전체를 때리는 궁극기는 그 절반만큼 피해 증가', color: '#7ad0ff', main: { values: [0.12, 0.2, 0.28], desc: '범위 · 거리 +{v}%' } },
  flow: { name: '순환의 룬', values: [0.1, 0.15, 0.2], desc: '궁극기 대기시간 −{v}% (아무리 줄여도 20초)', color: '#b8ff8a' },
  ember: { name: '불길의 룬', values: [0.6, 0.9, 1.3], desc: '궁극기에 맞은 적 3초간 화상 (초당 공격력 {v}%)', color: '#ffb43a', main: { values: [0.2, 0.34, 0.55], desc: '맞은 적 3초간 화상 (초당 공격력 {v}%)' } },
  siphon: { name: '흡수의 룬', values: [0.03, 0.045, 0.06], desc: '궁극기가 적을 맞힐 때마다 최대 체력의 {v}% 회복 (한 번에 다섯 번까지)', color: '#e08aff' },
  multi: { name: '갈래의 룬', values: [0.74, 0.82, 0.9], desc: '세 갈래로 발사. 한 갈래의 피해는 {v}%, 같은 적은 한 번만 적중', color: '#ffd84a' },
  bounce: { name: '튕김의 룬', values: [0.5, 0.65, 0.8], desc: '맞힌 뒤 가까운 다른 적에게 튐 (피해 {v}%). 처음 피해 −8%', color: '#7affc8' },
  pierce: { name: '관통의 룬', values: [0.9, 0.95, 1], desc: '적 둘을 더 관통. 피해는 {v}%', color: '#d8e4f0' },
  focus: { name: '집중의 룬', values: [0.14, 0.2, 0.26], desc: '피해 +{v}%, 대신 범위 −25%', color: '#ff5a7a' },
  after: { name: '여진의 룬', values: [0.4, 0.55, 0.7], desc: '묵직한 한 방 자리가 잠시 뒤 다시 폭발 (그 한 방의 {v}%). 공격 속도 −8%', color: '#d8a060' },
  haste: { name: '속사의 룬', values: [0.18, 0.23, 0.28], desc: '공격 속도 +{v}%, 한 번의 피해 −12%. 마나도 그만큼 빨리 소모', color: '#fff27a' },
  thrift: { name: '절약의 룬', values: [0.18, 0.27, 0.36], desc: '마나 소모 −{v}%', color: '#5a9cff' },
  frost: { name: '서리의 룬', values: [0.2, 0.28, 0.36], desc: '얼음 속성: 맞은 적 {v}% 느려짐, 묵직한 한 방에 잠깐 빙결 (보스는 얼지 않음)', color: '#a8e8ff' },
  shock: { name: '감전의 룬', values: [0.05, 0.08, 0.11], desc: '번개 속성: 맞은 적이 3초간 받는 모든 피해 +{v}%', color: '#a08aff' },
  venom: { name: '맹독의 룬', values: [0.3, 0.35, 0.39], desc: '독 속성: 바로 주는 피해 −20%, 대신 독이 5번까지 누적 (다 쌓이면 이 기술 피해의 {v}% 추가)', color: '#8ee05a' },
  mana: { name: '마력의 룬', values: [0.15, 0.2, 0.25], desc: '피해 +{v}%, 대신 마나 소모 +40%', color: '#4a7aff' },
  sniper: { name: '저격의 룬', values: [0.12, 0.18, 0.24], desc: '적이 멀수록 피해 증가, 최대 +{v}% (바로 앞의 적에게는 0%)', color: '#c8b48a' },
  bleed: { name: '핏빛의 룬', values: [0.2, 0.34, 0.55], desc: '맞은 적 3초간 출혈 (초당 공격력 {v}%). 가득 쌓아 터뜨리면 체력 회복', color: '#e04a5a' },
  light: { name: '경쾌의 룬', values: [0.3, 0.4, 0.5], desc: '묵직한 한 방을 맞히면 구르기 대기 −{s}초', color: '#8af0d8' },
  surge: { name: '기세의 룬', values: [0.15, 0.2, 0.25], desc: '묵직한 한 방을 맞히면 궁극기 대기 −{s}초 (아무리 줄여도 20초)', color: '#ff9ae0' },
  charge: { name: '충전의 룬', values: [0.4, 0.55, 0.7], desc: '0.9초 공격을 쉬면 다음 공격이 바로 묵직한 한 방이 되고, 그 피해 +{v}%', color: '#ffd060' },
  orbit: { name: '위성의 룬', values: [0.07, 0.1, 0.12], desc: '구슬 셋이 몸을 돌다가 묵직한 한 방마다 가까운 적에게 날아감 (구슬마다 그 한 방의 {v}%)', color: '#c89aff' },
  field: { name: '장판의 룬', values: [0.06, 0.08, 0.1], desc: '묵직한 한 방 자리에 2초 장판, 네 번 타격 (각 {v}%). 속성 룬의 상태도 묻힘. 장판은 둘까지', color: '#e0b45a' },
  ward: { name: '수호의 룬', values: [0.2, 0.27, 0.35], desc: '묵직한 한 방을 맞히면 2.5초간 받는 피해 −{v}% (6초에 한 번)', color: '#8fd0ff' },
};

/** 주력 기술의 룬 칸이 열리는 레벨 */
export const MAIN_SLOT_LEVELS = [5, 15, 30];

/** 궁극기의 룬 칸이 열리는 레벨 */
export const RUNE_SLOT_LEVELS = [30, 50];

/** 합치기 비용 (같은 룬 3개 → 다음 등급) */
export function runeMergeGold(grade: number): number {
  return grade === 1 ? 400 : grade === 2 ? 1500 : 5000;
}

/** 바꾸기: 같은 등급의 남는 룬 SWAP_COUNT 개 → 원하는 종류 하나 */
export const RUNE_SWAP_COUNT = 5;
export const runeSwapGold = (grade: number) => [0, 200, 600, 2000][grade];

/** 지역 주제 룬: 그 지역에서 나오는 룬의 RUNE_THEME_SHARE 가 여기서 나온다 */
export const RUNE_THEME_SHARE = 0.6;
export const RUNE_THEMES: Record<RegionId, RuneType[]> = {
  field: ['might', 'haste', 'thrift', 'wide', 'sniper', 'light'],
  forest: ['bleed', 'multi', 'bounce', 'light', 'charge', 'after'],
  mine: ['after', 'focus', 'shock', 'pierce', 'ward', 'mana'],
  swamp: ['venom', 'frost', 'siphon', 'field', 'bounce', 'surge'],
  volcano: ['ember', 'mana', 'focus', 'flow', 'surge', 'orbit'],
};
/** 보스 방은 그 지역에 딸린다 */
const REGION_OF_ROOM: Record<string, RegionId> = { dungeon: 'field', den: 'forest', quarry: 'mine', lair: 'swamp', peak: 'volcano' };
export const runeTheme = (mapId: string): RuneType[] | null => RUNE_THEMES[(REGION_OF_ROOM[mapId] ?? mapId) as RegionId] ?? null;

/** 레벨 구간 보상 (레벨이 오를 때 알려 주고, 스킬 창에 다음 보상을 보여 준다) */
export const LEVEL_REWARDS: { level: number; text: string }[] = [
  { level: 5, text: '주력 룬 첫째 칸 · 첫 룬 하나 고르기' },
  { level: ULT_FX.level, text: '궁극기: 화면의 적을 한꺼번에 (대기 30초) · 주력 룬 둘째 칸' },
  { level: 20, text: '핵심 특성 (스킬 트리 맨 아래)' },
  { level: 30, text: '궁극기 룬 첫째 칸 · 주력 룬 셋째 칸 · 용병 2명 동행' },
  { level: ULT_LEVEL2, text: '무기별 둘째 궁극기 (한 적 집중형)' },
  { level: 50, text: '궁극기 룬 둘째 칸' },
  { level: 55, text: '용병 고유 기술 대기 −30%' },
  { level: 60, text: '잔불 각인 (끝없는 성장)' },
];
