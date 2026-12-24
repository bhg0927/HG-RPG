/**
 * 요새 재건: 건물 여섯, 값, 좋아지는 점. 수치 조정은 이 파일에서.
 * 규칙은 systems/rebuild.ts. 공격력 · 체력 같은 능력치는 주지 않는다 (편의만).
 */
import type { MaterialId, Materials } from './crafting';
import type { RegionId } from './items';

export type BuildingId = 'smith' | 'shop' | 'inn' | 'yard' | 'tower' | 'hall';
/** 0 = 폐허, 1 · 2 · 3 = 지은 단계 (3단계는 엔딩 뒤) */
export type Built = 1 | 2 | 3;
export type Stage = 0 | Built;
export const STAGES = [1, 2, 3] as const;
export const TOP_STAGE = 3;

export interface BuildingDef {
  id: BuildingId;
  name: string;
  /** 어디에 있는지 */
  where: string;
  /** 단계마다 좋아지는 점 */
  gains: [string, string, string];
  /** 카드에 보일 그림 (전리품 · 장비 그림 이름) */
  art: string;
}

export const BUILDINGS: BuildingDef[] = [
  { id: 'smith', name: '대장간', where: '고른의 화덕', gains: ['안 쓰는 장비를 분해해 재료로 돌려받기', '재료를 다른 재료로 바꾸기', '강화에 실패해도 골드 절반을 돌려받기'], art: 'iron_sword' },
  { id: 'shop', name: '잡화점', where: '브람의 노점', gains: ['실수로 판 장비를 판 값에 되사기', '가 본 지역의 재료를 골드로 사기', '하루에 하나, 「귀한 물건」 사기'], art: 'bag' },
  { id: 'inn', name: '여관', where: '북동쪽 큰 집', gains: ['골드를 내고 10분 기다리지 않고 쉬기', '식사 고르기: 물약 · 재료 · 골드를 더 줍기', '식사 효과가 한 번 더 쉴 때까지 이어지기'], art: 'potion' },
  { id: 'yard', name: '훈련장', where: '남동쪽 과녁', gains: ['허수아비를 때려 내 피해 재 보기', '용병 훈련에 드는 뼛조각이 절반', '잡아 본 우두머리와 연습하기 (보상 없음)'], art: 'woodsman_axe' },
  { id: 'tower', name: '파수탑', where: '성문 왼쪽', gains: ['오늘 어느 지역에 거인이 깨어났는지 보기', '오늘 밤 사냥꾼이 나올 지역 보기', '지역마다 다음에 올 날씨 보기'], art: 'moon_pendant' },
  { id: 'hall', name: '기사단 회관', where: '북서쪽 큰 집', gains: ['지난 이야기 다시 보기', '얻은 칭호와 거인 전리품 전시', '금빛 깃발. 여섯 채를 다 지으면 기념 장면'], art: 'guard_helm' },
];
export const BUILDING_BY_ID = Object.fromEntries(BUILDINGS.map((b) => [b.id, b])) as Record<BuildingId, BuildingDef>;
export const BUILDING_IDS = BUILDINGS.map((b) => b.id);

/** 단계가 열리는 때 */
export const STAGE_UNLOCK: Record<Built, { flag: 'chiefDefeated' | 'golemDefeated' | 'dragonDefeated'; text: string }> = {
  1: { flag: 'chiefDefeated', text: '고블린 족장을 쓰러뜨리면 열립니다' },
  2: { flag: 'golemDefeated', text: '광산의 골렘을 쓰러뜨리면 열립니다' },
  3: { flag: 'dragonDefeated', text: '흑요 드래곤을 쓰러뜨리면 열립니다' },
};

/** 건물 하나에 드는 골드 (설계안 3장) */
export const STAGE_GOLD: Record<Built, number> = { 1: 100, 2: 900, 3: 6000 };

/**
 * 드는 재료. npm run materials 로 잰 그 구간의 평균 수확에 맞췄다: 여섯 채를 모두 지어도 3분의 1에서 5분의 2쯤.
 * 단계마다 앞 재료만 드는 건물을 섞어, 보스를 잡고 돌아오자마자 몇 채는 바로 지을 수 있게 한다.
 */
export const REBUILD_COST: Record<BuildingId, [Materials, Materials, Materials]> = {
  smith: [{ fang: 8 }, { bone: 16 }, { scale: 12 }],
  shop: [{ fang: 10 }, { bone: 12, venom: 12 }, { scale: 12 }],
  inn: [{ fang: 6, pelt: 6 }, { venom: 24 }, { scale: 12 }],
  yard: [{ pelt: 8 }, { bone: 12 }, { scale: 14 }],
  tower: [{ fang: 10, pelt: 4 }, { bone: 10, venom: 24 }, { scale: 12 }],
  hall: [{ fang: 8, pelt: 10 }, { bone: 14, venom: 30 }, { scale: 18 }],
};

// ---- 대장간 ----
/** 분해: 장비 등급마다 돌려받는 지역 재료 · 철광석. 만드는 데 든 것보다 늘 적다 */
export const SALVAGE: { mat: number; ore: number }[] = [{ mat: 1, ore: 0 }, { mat: 2, ore: 0 }, { mat: 2, ore: 1 }, { mat: 3, ore: 3 }];
/** 장비 단계마다 나오는 지역 재료 */
export const SALVAGE_MAT: MaterialId[] = ['jelly', 'jelly', 'fang', 'fang', 'pelt', 'pelt', 'bone', 'venom', 'scale'];
/** 재료 바꾸기: 몇 개를 내고 하나를 받나. 철광석은 귀해서 더 든다 */
export const SWAP_RATE = 3;
export const SWAP_RATE_ORE = 5;

/** 3단계: 강화에 실패했을 때 돌려받는 골드 비율. 엔딩 뒤에만 열려 본편의 강해지는 속도는 그대로다 */
export const FAIL_REFUND = 0.5;

// ---- 잡화점 ----
/** 되살 수 있게 남겨 두는 장비 수 */
export const SOLD_KEEP = 8;
/** 재료 하나 값: 대장간 제작 단계마다. 사서 만든 장비를 되팔아도 남지 않는 값이다. 철광석은 팔지 않는다 */
export const MATERIAL_PRICE = [10, 10, 10, 12, 16, 26, 44, 66, 90];

/** 귀한 물건: 게임 속 하루에 하나. 날짜로 정해지므로 껐다 켜도 같다. 전설 · 세트 · 5등급 보석은 팔지 않는다 */
export type FineKind = 'gear' | 'gem' | 'rune' | 'ore';
export const FINE: Record<FineKind, { price: number; weight: number }> = {
  gear: { price: 4500, weight: 4 },
  gem: { price: 2400, weight: 3 },
  rune: { price: 3000, weight: 2 },
  ore: { price: 1500, weight: 2 },
};
export const FINE_GEM_GRADE = 4;
export const FINE_ORE = 10;
export const FINE_TIER = 8;

// ---- 여관 ----
/** 쉬는 값 = 이 값 × 내 레벨의 골드 배율. 낮밤을 돌려 거인만 잡는 것이 이득이 되지 않게 */
export const INN_REST = 40;
/** 식사 값은 쉬는 값의 절반 */
export const MEAL_SHARE = 0.5;
export type MealId = 'stew' | 'pie' | 'honey';
export const MEALS: { id: MealId; name: string; desc: string; kind: 'potion' | 'material' | 'gold'; bonus: number; art: string }[] = [
  { id: 'stew', name: '약초 스튜', desc: '떨어지는 물약 +10%', kind: 'potion', bonus: 0.1, art: 'potion' },
  { id: 'pie', name: '사냥꾼의 파이', desc: '떨어지는 재료 +15%', kind: 'material', bonus: 0.15, art: 'pelt' },
  { id: 'honey', name: '꿀 바른 빵', desc: '떨어지는 골드 +10%', kind: 'gold', bonus: 0.1, art: 'coin' },
];
export const MEAL_BY_ID = Object.fromEntries(MEALS.map((m) => [m.id, m])) as Record<MealId, (typeof MEALS)[number]>;

// ---- 훈련장 ----
/** 허수아비 피해를 재는 시간 */
export const DUMMY_MS = 10000;

/** 재료가 나는 지역 (가 본 뒤에야 사고 바꿀 수 있다). 박쥐 날개는 시련의 굴 */
export const MATERIAL_HOME: Partial<Record<MaterialId, RegionId | 'deep'>> = { jelly: 'field', fang: 'field', pelt: 'forest', bone: 'mine', venom: 'swamp', scale: 'volcano', wing: 'deep' };
