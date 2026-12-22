/**
 * 몬스터 변종: 있는 그림에 색과 행동을 하나씩 바꾼 것. 색만 봐도 무엇을 조심할지 알 수 있게 한다.
 * 도감 · 의뢰 · 전리품은 원래 종류로 친다. 수치는 원래 몬스터에 곱한다.
 */
export type VariantId = 'poison' | 'split' | 'mini' | 'king' | 'lancer' | 'horn';

export interface Variant {
  base: 'slime' | 'goblin';
  name: string;
  /** 새 그림의 초록을 바꿀 색: 색상(0~360) · 채도 배율 · 밝기 배율 */
  color: [number, number, number];
  /** 옛 그림에 입힐 색 */
  tint: number | null;
  scale: number;
  hp: number;
  atk: number;
  speed: number;
  /** 경험치 · 골드 배율 */
  reward: number;
  /** 이름표를 늘 띄운다 */
  title?: string;
  /** 처음 만났을 때 한 번 알려 주는 말 */
  hint?: string;
}

export const VARIANTS: Record<VariantId, Variant> = {
  poison: { base: 'slime', name: '독 슬라임', color: [285, 0.95, 1.05], tint: 0xd884ff, scale: 1, hp: 1.15, atk: 1, speed: 1, reward: 1.4, hint: '보랏빛 독 슬라임은 쓰러진 자리에 독 웅덩이를 남깁니다' },
  split: { base: 'slime', name: '분열 슬라임', color: [205, 1.1, 1.25], tint: 0x86d8ff, scale: 1.35, hp: 1.6, atk: 1.1, speed: 0.9, reward: 1.2, hint: '푸른 분열 슬라임은 쓰러지면 둘로 갈라집니다' },
  mini: { base: 'slime', name: '작은 슬라임', color: [205, 1.1, 1.25], tint: 0x86d8ff, scale: 0.75, hp: 0.4, atk: 0.7, speed: 1.3, reward: 0.25 },
  king: { base: 'slime', name: '왕슬라임', color: [338, 1, 1.3], tint: 0xffb0c8, scale: 2.5, hp: 14, atk: 1.7, speed: 0.95, reward: 3, title: '#ffb0c8', hint: '못의 주인, 왕슬라임입니다! 넓게 내려찍으니 붉은 원 밖으로 구르세요' },
  lancer: { base: 'goblin', name: '고블린 돌격병', color: [6, 1, 0.95], tint: 0xff9c78, scale: 1.05, hp: 1.2, atk: 1.1, speed: 1.05, reward: 1.4, hint: '붉은 돌격병은 멀리서 곧장 달려듭니다. 붉은 줄에서 옆으로 비키세요' },
  horn: { base: 'goblin', name: '고블린 나팔수', color: [46, 1.1, 1.1], tint: 0xffe06a, scale: 1, hp: 0.9, atk: 0.8, speed: 0.9, reward: 1.5, hint: '노란 나팔수가 둘레의 고블린을 불러 모읍니다. 먼저 쓰러뜨리세요' },
};
