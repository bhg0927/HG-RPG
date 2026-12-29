/** 새 그림 느낌의 광산 조각: 바닥 · 벽은 직접 그리고, 소품은 예전 그림을 다듬어 같은 이름으로 담는다 */
import type Phaser from 'phaser';
import type { MapDef } from '../data/maps';
import { seededRng } from '../systems/loot';
import { isCute, soften } from './cute';

const OLD = 'lpc-mine';
const KEY = 'cute-old-mine-atlas';
const INK = '#0e071b';

/** 도트 하나 = 그림 2픽셀 */
const pen = (g: CanvasRenderingContext2D, ox: number, oy: number) => (c: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = c;
  g.fillRect(ox + x * 2, oy + y * 2, w * 2, h * 2);
};
type Pen = ReturnType<typeof pen>;

function floor(d: Pen) {
  d('#9c7462', 0, 0, 16, 16);
  for (const [x, y, w] of [[2, 3, 3], [10, 6, 2], [5, 11, 2], [12, 13, 3]]) d('#8a6354', x, y, w, 1);
  for (const [x, y] of [[8, 2], [1, 8], [13, 10], [7, 14]]) d('#b08a74', x, y);
}

/** 둥근 돌을 쌓은 벽 (16×48도트). 이웃 칸과 이어지게 돌은 칸 폭에 맞춘다 */
function wall(d: Pen, side: number) {
  const rnd = seededRng(41);
  d('#4a2c36', 0, 0, 16, 48);
  for (let r = 0; r < 6; r++) {
    const y = r * 8;
    for (const [x, w] of r % 2 ? [[0, 4], [5, 11]] : [[0, 9], [10, 6]]) {
      const [lit, mid, low] = rnd() < 0.3 ? ['#bc8266', '#9a6452', '#764844'] : ['#a87058', '#8a584a', '#6a403e'];
      d(mid, x, y + 1, w, 6);
      d(lit, x, y + 1, w - 1, 2);
      d(low, x, y + 6, w, 1);
      d('#4a2c36', x + w - 1, y + 1);
      d('#4a2c36', x, y + 6);
    }
  }
  d(INK, 0, 47, 16, 1);
  if (side < 0) {
    d(INK, 0, 0, 1, 48);
    d('#b98468', 1, 0, 1, 47);
  }
  if (side > 0) {
    d(INK, 15, 0, 1, 48);
    d('#5a3438', 13, 0, 2, 47);
  }
}

/** 나무 버팀목: 양쪽 기둥과 위의 들보 */
function wood(d: Pen, part: number) {
  d(INK, 0, 2, 16, 8);
  d('#b87a4a', 0, 3, 16, 6);
  d('#d89c60', 0, 3, 16, 1);
  d('#8a5438', 0, 7, 16, 2);
  for (const x of [4, 11]) d('#8a5438', x, 5, 3, 1);
  if (part === 1) return;
  const x = part === 0 ? 2 : 8;
  d(INK, x, 9, 6, 39);
  d('#b87a4a', x + 1, 9, 4, 38);
  d('#d89c60', x + 1, 9, 1, 38);
  d('#8a5438', x + 4, 9, 1, 38);
  for (const y of [16, 27, 38]) d('#8a5438', x + 2, y, 1, 4);
  d('#6a6f8a', x + 1, 9, 4, 3);
  d('#a8b0c8', x + 1, 9, 4, 1);
}

/** 이 지도에서 쓸 광산 그림의 이름. 새 그림 지역이면 처음 부를 때 한 벌을 만든다 */
export function mineTex(scene: Phaser.Scene): string {
  if (!isCute((scene as unknown as { map?: MapDef }).map)) return OLD;
  const { textures } = scene;
  if (textures.exists(KEY)) return KEY;
  const old = textures.get(OLD);
  const img = old.getSourceImage() as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const tex = textures.addCanvas(KEY, c)!;
  for (const name of old.getFrameNames()) {
    const f = old.get(name);
    const [x, y, w, h] = [f.cutX, f.cutY, f.cutWidth, f.cutHeight];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const d = pen(g, x, y);
    if (name === 'floor') floor(d);
    else if (/^wall\d/.test(name)) wall(d, Number(name[4]) - 1);
    else if (/^wood\d/.test(name)) {
      wall(d, 0);
      wood(d, Number(name[4]));
    } else {
      const line = !/^(roof|inner|rail|gate|beam)/.test(name);
      g.drawImage(soften(img, x, y, w, h, line), x - (line ? 2 : 0), y - (line ? 2 : 0));
    }
    g.restore();
    tex.add(name, 0, x, y, w, h);
  }
  tex.refresh();
  return KEY;
}
