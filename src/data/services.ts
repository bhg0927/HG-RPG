/**
 * 요새의 편의 기능 수치: 분해 · 재료 교환 · 되사기 · 귀한 물건 · 여관과 식사 · 허수아비. 수치 조정은 이 파일에서.
 * 규칙은 systems/services.ts. 공격력 · 체력 같은 능력치는 주지 않는다 (편의만).
 */
import type { MaterialId } from './crafting';
import type { RegionId } from './items';

// ---- 대장간 ----
/** 분해: 장비 등급마다 돌려받는 지역 재료 · 철광석. 만드는 데 든 것보다 늘 적다 */
export const SALVAGE: { mat: number; ore: number }[] = [{ mat: 1, ore: 0 }, { mat: 2, ore: 0 }, { mat: 2, ore: 1 }, { mat: 3, ore: 3 }];
/** 장비 단계마다 나오는 지역 재료 */
export const SALVAGE_MAT: MaterialId[] = ['jelly', 'jelly', 'fang', 'fang', 'pelt', 'pelt', 'bone', 'venom', 'scale'];
/** 재료 바꾸기: 몇 개를 내고 하나를 받나. 철광석은 귀해서 더 든다 */
export const SWAP_RATE = 3;
export const SWAP_RATE_ORE = 5;

/** 강화에 실패했을 때 돌려받는 골드 비율. 엔딩 뒤에만 열려 본편의 강해지는 속도는 그대로다 */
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
