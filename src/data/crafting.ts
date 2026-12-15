/**
 * 재료와 제작법 (대장간). 수치 조정은 이 파일에서.
 */
import type { Slot } from './items';

export type MaterialId = 'jelly' | 'fang' | 'wing' | 'ore';

export const MATERIALS: Record<MaterialId, { name: string; color: string; from: string }> = {
  jelly: { name: '슬라임 젤리', color: '#6fe0a0', from: '슬라임' },
  fang: { name: '고블린 송곳니', color: '#f0e6c8', from: '고블린' },
  wing: { name: '박쥐 날개', color: '#c58ab0', from: '박쥐 (시련의 굴)' },
  ore: { name: '철광석', color: '#a8b5c8', from: '보물 상자 · 정예 · 족장' },
};
export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];

export type Materials = Partial<Record<MaterialId, number>>;

export interface Recipe {
  id: string;
  name: string;
  desc: string;
  cost: Materials;
  gold: number;
  /** potion = 물약 1개, item = 해당 칸 장비 (고급 이상), reroll = 장착 장비의 옵션 다시 뽑기 */
  kind: 'potion' | 'item' | 'reroll';
  slot?: Slot;
}

export const RECIPES: Recipe[] = [
  { id: 'potion', name: '물약 달이기', desc: '물약 1개', cost: { jelly: 2 }, gold: 5, kind: 'potion' },
  { id: 'weapon', name: '무기 벼리기', desc: '무작위 무기 (고급 이상)', cost: { fang: 4, ore: 2 }, gold: 60, kind: 'item', slot: 'weapon' },
  { id: 'armor', name: '갑옷 짓기', desc: '무작위 갑옷 (고급 이상)', cost: { jelly: 4, ore: 3 }, gold: 60, kind: 'item', slot: 'armor' },
  { id: 'accessory', name: '장신구 세공', desc: '무작위 장신구 (고급 이상)', cost: { wing: 3, ore: 2 }, gold: 60, kind: 'item', slot: 'accessory' },
];

/** 재련: 고급 이상 장비의 랜덤 옵션을 다시 뽑는다 */
export const REROLL: Recipe = { id: 'reroll', name: '재련', desc: '랜덤 옵션 다시 뽑기', cost: { ore: 2 }, gold: 30, kind: 'reroll' };
