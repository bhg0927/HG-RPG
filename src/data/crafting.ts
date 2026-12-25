/**
 * 재료와 제작법 (대장간). 수치 조정은 이 파일에서.
 */
import type { Slot, WeaponType } from './items';

export type MaterialId = 'jelly' | 'fang' | 'wing' | 'pelt' | 'bone' | 'venom' | 'scale' | 'ore';

export const MATERIALS: Record<MaterialId, { name: string; color: string; from: string }> = {
  jelly: { name: '슬라임 젤리', color: '#6fe0a0', from: '슬라임' },
  fang: { name: '고블린 송곳니', color: '#f0e6c8', from: '고블린' },
  wing: { name: '박쥐 날개', color: '#c58ab0', from: '박쥐 (시련의 굴)' },
  pelt: { name: '늑대 가죽', color: '#b9a48a', from: '늑대 (검은 숲)' },
  bone: { name: '뼛조각', color: '#e8e2cc', from: '해골 병사 (광산)' },
  venom: { name: '독샘', color: '#9ad04a', from: '독두꺼비 · 늪 마녀 (안개 늪)' },
  scale: { name: '용비늘', color: '#e0603a', from: '드레이크 · 화염 정령 (잿불 화산)' },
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
  /** 무기 종류 고정 (도끼 제작) */
  weapon?: WeaponType;
}

export const RECIPES: Recipe[] = [
  { id: 'potion', name: '물약 달이기', desc: '물약 1개', cost: { jelly: 2 }, gold: 5, kind: 'potion' },
  { id: 'weapon', name: '무기 벼리기', desc: '무작위 검 (고급 이상)', cost: { fang: 4, ore: 2 }, gold: 60, kind: 'item', slot: 'weapon', weapon: 'sword' },
  { id: 'armor', name: '갑옷 짓기', desc: '무작위 갑옷 (고급 이상)', cost: { jelly: 4, ore: 3 }, gold: 60, kind: 'item', slot: 'armor' },
  { id: 'axe', name: '도끼 벼리기', desc: '무작위 양손 도끼 (고급 이상)', cost: { pelt: 4, ore: 3 }, gold: 120, kind: 'item', slot: 'weapon', weapon: 'axe' },
  { id: 'staff', name: '지팡이 깎기', desc: '무작위 마법 지팡이 (고급 이상)', cost: { venom: 4, bone: 2, ore: 2 }, gold: 160, kind: 'item', slot: 'weapon', weapon: 'staff' },
  { id: 'accessory', name: '장신구 세공', desc: '무작위 장신구 (고급 이상)', cost: { wing: 3, ore: 2 }, gold: 60, kind: 'item', slot: 'accessory' },
  { id: 'helmet', name: '투구 두드리기', desc: '무작위 투구 (고급 이상)', cost: { fang: 2, ore: 2 }, gold: 60, kind: 'item', slot: 'helmet' },
  { id: 'gloves', name: '장갑 꿰매기', desc: '무작위 장갑 (고급 이상)', cost: { jelly: 2, fang: 2, ore: 1 }, gold: 60, kind: 'item', slot: 'gloves' },
  { id: 'boots', name: '신발 짓기', desc: '무작위 신발 (고급 이상)', cost: { jelly: 3, ore: 2 }, gold: 60, kind: 'item', slot: 'boots' },
  { id: 'ring', name: '반지 세공', desc: '무작위 반지 (고급 이상)', cost: { wing: 2, ore: 2 }, gold: 60, kind: 'item', slot: 'ring' },
];

/** 한 줄을 잠그고 다시 뽑을 때 */
export const REROLL_LOCK: Recipe = { id: 'reroll', name: '재련 (한 줄 잠금)', desc: '한 줄은 두고 다시 뽑기', cost: { ore: 4 }, gold: 60, kind: 'reroll' };
/** 재련: 고급 이상 장비의 랜덤 옵션을 다시 뽑는다 */
export const REROLL: Recipe = { id: 'reroll', name: '재련', desc: '랜덤 옵션 다시 뽑기', cost: { ore: 2 }, gold: 30, kind: 'reroll' };
