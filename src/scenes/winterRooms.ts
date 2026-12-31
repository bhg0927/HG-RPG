/**
 * 긴 겨울 보스방 셋의 꾸밈: 큰사슴의 벌판 · 북쪽 망루 · 겨울의 왕좌 (그림은 art/rooms/build.py).
 * 싸움에 걸리지 않게 벽과 가장자리의 막힌 칸에만 세운다.
 */
import Phaser from 'phaser';
import { TILE } from '../config';
import { type MapDef, tileAt } from '../data/maps';
import { noiseOf } from '../data/openKit';
import { type Chunk, K, type Keep, PX } from './lpcOpen';

export const ROOMS = 'lpc-winter-rooms';
type Room = 'antler' | 'watch' | 'throne';
export const isRoom = (map: Pick<MapDef, 'id'>) => map.id === 'antler' || map.id === 'watch' || map.id === 'throne';

/** [가운데 칸 x, 바닥 칸 y, 그림, 뒤집기] */
type Piece = readonly [number, number, string, boolean?];
const PIECES: Record<Room, readonly Piece[]> = {
  antler: [[4, 4, 'oldtree'], [25, 4, 'cairn'], [4, 19, 'cairn', true], [25, 19, 'oldtree', true], [2, 10, 'antlers'], [27, 13, 'antlers', true], [2, 15, 'antlers', true]],
  watch: [[5, 2, 'tower'], [21, 2, 'bell'], [4, 4, 'swords'], [25, 4, 'banner'], [4, 9, 'banner', true], [25, 9, 'post'], [4, 14, 'post'], [25, 14, 'swords', true], [4, 19, 'banner', true], [25, 19, 'banner']],
  throne: [[8, 2, 'column'], [23, 2, 'column', true], [7, 4, 'column'], [24, 4, 'column', true], [7, 21, 'broken'], [24, 21, 'broken', true]],
};
const raw = (map: MapDef, x: number, y: number) => tileAt(map, x, y);
const pieceAt = (map: MapDef, x: number, y: number) => PIECES[map.id as Room].find((p) => p[0] === x && p[1] === y);

/** 따로 그리는 칸은 '그림이 있는 막힌 칸'(Y)으로 읽혀 바위나 얼음을 겹쳐 그리지 않는다 */
export function roomCell(map: MapDef, x: number, y: number, c: string): string {
  if (!isRoom(map)) return c;
  // 아래쪽 첫 줄은 비워 벽과 사람이 나무에 묻히지 않게 한다
  if (c === 'T' && y >= map.rows.length - 2 && y <= map.rows.length) return 'Y';
  return c === 'R' || (c === 'I' && pieceAt(map, x, y)) ? 'Y' : c;
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const SLAB = ['#8792ae', '#9aa5bf', '#a8b3ca', '#b5bfd4'].map(hex);
const JOINT = hex('#6d7898');
const FROZEN = ['#5f80b2', '#6a8cbc', '#7698c6', '#86a7d0'].map(hex);
const SEAM = hex('#4f70a4');
const drift = noiseOf(81);
const fine = noiseOf(82);

/** 방마다 다른 바닥 (그림의 점 자리). null 이면 눈밭 그대로 */
export function roomFloor(map: MapDef, px: number, py: number, path: boolean, tone: number): number[] | null {
  if (map.id !== 'watch' && map.id !== 'throne') return null;
  const x = px >> 1;
  const y = py >> 1;
  const bare = drift(px / 120, py / 90) * 0.75 + fine(px / 16, py / 12) * 0.25;
  if (map.id === 'watch') {
    // 눈이 걷힌 자리에 드러난 마당 돌
    const out = py < PX * 1.5 || py > (map.rows.length - 2) * PX || px < PX * 1.5 || px > (map.rows[0].length - 1.5) * PX;
    if (out || (!path && bare > 0.5)) return null;
    const row = Math.floor(y / 12);
    const across = x + (row % 2) * 11;
    const n = fine(Math.floor(across / 22) * 7.3, row * 5.1);
    return y % 12 === 0 || across % 22 === 0 ? JOINT : SLAB[Math.min(3, Math.floor(n * 4))];
  }
  // 왕좌: 마름모로 깐 얼음 바닥, 가장자리에는 눈이 쌓였다
  const W = map.rows[0].length * PX;
  const H = map.rows.length * PX;
  const edge = Math.hypot((px - W / 2) / (W / 2), (py - H / 2) / (H / 2));
  if (edge + (bare - 0.5) * 0.7 > 0.86) return null;
  const [u, v] = [x + y * 1.4, x - y * 1.4].map(Math.round);
  const cell = ((Math.floor(u / 34) + Math.floor(v / 34)) % 2 + 2) % 2;
  return ((u % 34) + 34) % 34 < 1 || ((v % 34) + 34) % 34 < 1 ? SEAM : FROZEN[Math.max(0, Math.min(3, cell + (tone > 2 ? 1 : 0) + (fine(px / 40, py / 30) > 0.7 ? 1 : 0)))];
}

export function dressRoom(scene: Phaser.Scene, map: MapDef, chunk: Chunk, size: number, add: Keep) {
  const put = (x: number, y: number, frame: string, flip = false) => {
    const by = (y + 1) * TILE;
    const img = add(scene.add.image(x * TILE + TILE / 2, by + 2, ROOMS, frame).setOrigin(0.5, 1).setScale(K).setDepth(by).setFlipX(flip));
    // 키 큰 것 뒤에 서면 비쳐 보인다
    if (img.displayHeight > 50) chunk.trees.push({ img, cx: img.x, half: img.displayWidth * 0.42, tall: img.displayHeight - 6 });
  };
  const H = map.rows.length;
  const wall = (x: number, y: number) => raw(map, x, y) === 'R';
  for (let y = Math.max(0, chunk.cy * size); y < Math.min(H, (chunk.cy + 1) * size); y++) {
    for (let x = chunk.cx * size; x < (chunk.cx + 1) * size; x++) {
      const piece = pieceAt(map, x, y);
      if (piece) put(x, y, piece[2], piece[3]);
      if (map.id !== 'watch' || piece || !wall(x, y)) continue;
      const [l, r] = [wall(x - 1, y), wall(x + 1, y)];
      if (!l && !r) put(x, y, 'post');
      else if (y === 2) continue; // 탑과 종이 선 자리
      else if (l && r && x % 2 === 0) put(x, y, y > H / 2 ? `low${(x >> 1) % 2}` : `wall${(x * 3 + 1) % 5 % 3}`);
    }
  }
}
