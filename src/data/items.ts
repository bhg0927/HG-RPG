/**
 * 장비 데이터: 기본 아이템, 등급, 랜덤 옵션.
 * 수치 조정은 이 파일에서 한다.
 */
export type Slot = 'weapon' | 'armor' | 'accessory';
export type StatKey = 'atk' | 'def' | 'hp' | 'crit' | 'moveSpeed' | 'attackSpeed';
export type Rarity = 0 | 1 | 2 | 3;

export interface ItemBase {
  id: string;
  name: string;
  slot: Slot;
  /** 0 = 시작 장비, 1 = 초원, 2 = 던전, 3 = 보스 */
  tier: number;
  stats: Partial<Record<StatKey, number>>;
  /** 보스만 떨어뜨림 */
  bossOnly?: boolean;
  /** 상점 기준가 (판매가는 일부) */
  price: number;
}

export const ITEM_BASES: ItemBase[] = [
  // 무기
  { id: 'rusty_sword', name: '녹슨 검', slot: 'weapon', tier: 0, stats: { atk: 3 }, price: 10 },
  { id: 'iron_sword', name: '철 검', slot: 'weapon', tier: 1, stats: { atk: 6 }, price: 60 },
  { id: 'goblin_cleaver', name: '고블린 식칼', slot: 'weapon', tier: 2, stats: { atk: 8, crit: 3 }, price: 110 },
  { id: 'knight_longsword', name: '기사의 장검', slot: 'weapon', tier: 3, stats: { atk: 11 }, price: 180 },
  { id: 'chief_greatblade', name: '족장의 대도', slot: 'weapon', tier: 3, stats: { atk: 14, crit: 2 }, bossOnly: true, price: 260 },
  // 갑옷
  { id: 'padded_armor', name: '누비 갑옷', slot: 'armor', tier: 0, stats: { def: 2, hp: 5 }, price: 15 },
  { id: 'leather_armor', name: '가죽 갑옷', slot: 'armor', tier: 1, stats: { def: 3, hp: 10 }, price: 60 },
  { id: 'chain_mail', name: '사슬 갑옷', slot: 'armor', tier: 2, stats: { def: 6, hp: 20 }, price: 120 },
  { id: 'guard_plate', name: '경비대 판금 갑옷', slot: 'armor', tier: 3, stats: { def: 9, hp: 35 }, price: 200 },
  // 장신구
  { id: 'copper_ring', name: '구리 반지', slot: 'accessory', tier: 1, stats: { crit: 3 }, price: 80 },
  { id: 'fang_necklace', name: '송곳니 목걸이', slot: 'accessory', tier: 2, stats: { atk: 2, crit: 3 }, price: 130 },
  { id: 'seal_charm', name: '봉인의 부적', slot: 'accessory', tier: 3, stats: { hp: 25, def: 2 }, price: 190 },
];

export const BASE_BY_ID: Record<string, ItemBase> = Object.fromEntries(ITEM_BASES.map((b) => [b.id, b]));

export interface RarityDef {
  name: string;
  color: string;
  /** 기본 능력치 배율 */
  mult: number;
  /** 랜덤 옵션 개수 */
  affixes: number;
  /** 뽑힐 가중치 */
  weight: number;
}

export const RARITIES: RarityDef[] = [
  { name: '일반', color: '#d9d4c7', mult: 1, affixes: 0, weight: 70 },
  { name: '고급', color: '#6fdc6f', mult: 1.15, affixes: 1, weight: 22 },
  { name: '희귀', color: '#5aa9ff', mult: 1.3, affixes: 2, weight: 7 },
  { name: '전설', color: '#ffb43a', mult: 1.5, affixes: 3, weight: 1 },
];

export const STAT_LABEL: Record<StatKey, string> = {
  atk: '공격력',
  def: '방어력',
  hp: '최대 체력',
  crit: '치명타',
  moveSpeed: '이동 속도',
  attackSpeed: '공격 속도',
};

/** % 로 표시하는 능력치 */
export const PERCENT_STATS: ReadonlySet<StatKey> = new Set<StatKey>(['crit', 'moveSpeed', 'attackSpeed']);

/** 랜덤 옵션 범위. 실제 값 = (min~max) + perTier × 아이템 단계 */
export const AFFIXES: Record<StatKey, { min: number; max: number; perTier: number }> = {
  atk: { min: 1, max: 2, perTier: 1 },
  def: { min: 1, max: 2, perTier: 1 },
  hp: { min: 5, max: 10, perTier: 5 },
  crit: { min: 2, max: 3, perTier: 1 },
  moveSpeed: { min: 3, max: 5, perTier: 1 },
  attackSpeed: { min: 3, max: 5, perTier: 1 },
};

export const SLOT_LABEL: Record<Slot, string> = { weapon: '무기', armor: '갑옷', accessory: '장신구' };
export const SLOTS: Slot[] = ['weapon', 'armor', 'accessory'];

export interface Affix {
  stat: StatKey;
  value: number;
}

export interface Item {
  uid: string;
  base: string;
  rarity: Rarity;
  /** 옵션 수치를 정한 단계 */
  tier: number;
  affixes: Affix[];
  /** 강화 수치 +0 ~ +10 */
  plus: number;
}

export const MAX_PLUS = 10;
