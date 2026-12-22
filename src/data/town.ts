/** 요새 소품: 왼쪽 아래 칸(x, y)과 차지하는 칸 수. frames 가 여럿이면 깜빡이며 움직인다 */
export interface TownProp {
  x: number;
  y: number;
  w?: number;
  tex: string;
  frames?: number;
  fps?: number;
  /** 빛 색 */
  glow?: number;
  /** 빛 높이 (게임 단위) */
  glowY?: number;
}

const lamp = (x: number, y: number): TownProp => ({ x, y, tex: 'lamp', frames: 3, fps: 5, glow: 0xffd070, glowY: 26 });

export const TOWN_PROPS: TownProp[] = [
  // 상인의 노점
  { x: 6, y: 9, w: 2, tex: 'stall' },
  { x: 8, y: 9, tex: 'barrels' },
  // 대장간
  { x: 15, y: 10, w: 2, tex: 'forge', frames: 3, fps: 7, glow: 0xff8030, glowY: 12 },
  { x: 16, y: 11, tex: 'anvil' },
  // 용병대장의 훈련터 (모닥불 옆)
  { x: 20, y: 19, tex: 'target' },
  { x: 18, y: 20, tex: 'rack' },
  // 큰길 등불
  lamp(10, 4),
  lamp(13, 4),
  lamp(10, 9),
  lamp(13, 9),
  lamp(10, 18),
  lamp(13, 18),
  // 남쪽 마당
  { x: 3, y: 19, w: 2, tex: 'hay' },
  { x: 5, y: 20, w: 2, tex: 'haycart' },
  { x: 18, y: 17, w: 2, tex: 'cart' },
  { x: 16, y: 20, tex: 'fire', frames: 5, fps: 9, glow: 0xff9040, glowY: 8 },
  { x: 17, y: 19, tex: 'logs' },
  { x: 5, y: 17, tex: 'haypile' },
];

/** 무너진 초소 지하의 소품 (벽 가까이에만: 싸울 자리를 막지 않게) */
export const DUNGEON_PROPS: TownProp[] = [
  { x: 2, y: 1, tex: 'barrels' },
  { x: 12, y: 1, w: 3, tex: 'bench' },
  { x: 1, y: 8, w: 2, tex: 'bed' },
  { x: 14, y: 10, tex: 'barrel' },
  { x: 1, y: 16, tex: 'boil', frames: 4, fps: 7, glow: 0xff8030, glowY: 3 },
  { x: 14, y: 16, w: 2, tex: 'bed' },
  { x: 1, y: 18, tex: 'bonepile' },
  { x: 15, y: 18, tex: 'barrels' },
  { x: 1, y: 26, tex: 'skulls' },
  { x: 15, y: 26, tex: 'bonepile' },
  { x: 1, y: 34, tex: 'bonepile' },
  { x: 15, y: 34, tex: 'skulls' },
];

/** 버려진 광산 · 무쇠 채굴장의 소품 (지도의 Y 칸과 짝) */
export const MINE_PROPS: Record<string, TownProp[]> = {
  mine: [
    { x: 9, y: 2, w: 2, tex: 'cartsg' },
    { x: 1, y: 7, tex: 'rock1' },
    { x: 10, y: 7, tex: 'box0' },
    { x: 21, y: 1, w: 2, tex: 'iron' },
    { x: 21, y: 8, tex: 'rock3' },
    { x: 36, y: 8, tex: 'crystal2' },
    { x: 1, y: 14, w: 2, tex: 'coal' },
    { x: 12, y: 14, tex: 'box1' },
    { x: 11, y: 26, w: 2, tex: 'carts' },
    { x: 18, y: 15, w: 2, tex: 'cartsg' },
    { x: 36, y: 15, tex: 'box2' },
    { x: 18, y: 22, tex: 'rock0' },
    { x: 35, y: 22, w: 2, tex: 'copper' },
    { x: 1, y: 31, tex: 'crystal2' },
    { x: 12, y: 31, w: 2, tex: 'carts' },
    { x: 24, y: 31, tex: 'box0' },
    { x: 28, y: 26, w: 2, tex: 'gold' },
    { x: 28, y: 37, tex: 'crystal2' },
  ],
  quarry: [
    { x: 1, y: 1, w: 2, tex: 'coal' },
    { x: 21, y: 1, w: 2, tex: 'gold' },
    { x: 1, y: 20, tex: 'rock4' },
    { x: 22, y: 20, tex: 'crystal2' },
    { x: 1, y: 10, tex: 'crystal2' },
    { x: 22, y: 10, tex: 'slab' },
  ],
};
