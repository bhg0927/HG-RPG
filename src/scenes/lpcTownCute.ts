/** 새 그림(Cute Fantasy)으로 그린 변경 요새의 바닥 · 성벽 · 나무 · 꽃 */
import type Phaser from 'phaser';
import { TILE } from '../config';
import { type MapDef, SOLID } from '../data/maps';
import { seededRng } from '../systems/loot';
import { soften } from './cute';
import { drawTownWalls, witherGround } from './lpcTown';

const PX = 32;
const K = TILE / PX;
type At = (x: number, y: number) => string;
type Auto = (g: CanvasRenderingContext2D, img: CanvasImageSource, inside: (x: number, y: number) => boolean, x: number, y: number, dx: number, dy: number) => void;
type Pad = { top: number; bottom: number };

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
};
const isDirt = (map: MapDef, at: At) => (x: number, y: number) => {
  const c = at(x, y);
  if (y === 12 && x >= 17 && x <= 19) return true; // 오른쪽 작은 집 앞까지 잇는다
  return c === ':' || !!map.exits[c] || ('a!'.includes(c) && [at(x - 1, y), at(x + 1, y), at(x, y - 1)].includes(':'));
};

export function cuteTownGround(scene: Phaser.Scene, map: MapDef, pad: Pad, worn: number, at: At, autoTile: Auto) {
  const key = `lpc-ground-town-cute${worn}`;
  const W = map.rows[0].length;
  const rows = map.rows.length + pad.top + pad.bottom;
  for (const k of scene.textures.getTextureKeys()) if (k.startsWith('lpc-ground-town-') && k !== key) scene.textures.remove(k);
  if (!scene.textures.exists(key)) {
    const tiles = scene.textures.get('cute-tiles').getSourceImage() as HTMLImageElement;
    const [c, g] = canvas(W * PX, rows * PX);
    g.imageSmoothingEnabled = false;
    const [path, pg] = canvas(96, 192);
    pg.drawImage(tiles, 0, 0, 96, 192, 0, 0, 96, 192);
    const dirt = isDirt(map, at);
    for (let y = -pad.top; y < rows - pad.top; y++) {
      for (let x = 0; x < W; x++) {
        const rnd = seededRng(x * 131 + (y + 9) * 977);
        const dx = x * PX;
        const dy = (y + pad.top) * PX;
        g.drawImage(tiles, 192, 0, PX, PX, dx, dy, PX, PX);
        if (rnd() < 0.08) g.drawImage(tiles, 192 + Math.floor(rnd() * 3) * PX, 32, PX, PX, dx, dy, PX, PX);
        if (!dirt(x, y)) continue;
        const whole = [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => dirt(x + i, y + j)));
        if (whole && rnd() < 0.2) g.drawImage(path, Math.floor(rnd() * 3) * PX, 5 * PX, PX, PX, dx, dy, PX, PX);
        else autoTile(g, path, dirt, x, y, dx, dy);
      }
    }
    if (worn) witherGround(g, c.width, c.height, worn);
    const [w, wg] = canvas(c.width, c.height);
    drawTownWalls(wg, scene, map, pad.top, worn);
    g.drawImage(w, 0, 0); // 그늘처럼 옅은 부분은 그대로
    g.drawImage(soften(w, 0, 0, w.width, w.height, false, 0.9, 1.16), 0, 0);
    scene.textures.addCanvas(key, c);
  }
  scene.add.image(0, -pad.top * TILE, key).setOrigin(0, 0).setScale(K).setDepth(0);
}

const FLOWERS = ['daisy0', 'daisy1', 'daisy2', 'flower0', 'flower1', 'flower2', 'flower3', 'flower4', 'flower5'];

export function cuteTownPlants(scene: Phaser.Scene, map: MapDef, pad: Pad, at: At, fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void) {
  const H = map.rows.length;
  const put = (x: number, y: number, frame: string, depth = y) => scene.add.image(x, y, 'cute-props', frame).setOrigin(0.5, 1).setScale(K).setDepth(depth);
  const tree = (x: number, y: number) => at(x, y) === 'T';
  const dirt = isDirt(map, at);
  for (let y = 0; y < H + pad.bottom + 1; y++) {
    for (let x = 0; x < map.rows[0].length; x++) {
      const c = at(x, y);
      const cx = x * TILE + TILE / 2;
      const by = (y + 1) * TILE;
      const rnd = seededRng(x * 577 + y * 193);
      if (c === 'T') {
        const lone = !tree(x - 1, y) && !tree(x + 1, y) && !tree(x, y - 1) && !tree(x, y + 1);
        if (!lone && (x + y) % 2) continue;
        const t = put(cx, by, !lone && rnd() < 0.5 ? 'oak-small' : 'oak');
        fade(t, t.displayWidth * 0.45, t.displayHeight - 6);
      } else if (y >= H) continue;
      else if (c === 'B') put(cx, by, 'oak-small');
      else if (!SOLID.has(c) && !dirt(x, y) && (c === ',' || (c === '.' && rnd() < 0.12))) {
        const n = c === ',' ? 2 : 1;
        for (let i = 0; i < n; i++) put(cx + (rnd() - 0.5) * 12, by - 1 - rnd() * 9, c === '.' && rnd() < 0.5 ? `grass${Math.floor(rnd() * 3)}` : FLOWERS[Math.floor(rnd() * FLOWERS.length)], 0.6);
      }
    }
  }
}
