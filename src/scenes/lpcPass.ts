/**
 * 눈 덮인 고개와 얼어붙은 호수의 그림: 있는 땅과 나무에 코드로 눈을 덮는다. 살아난 화톳불 둘레는 원래의 풀빛이 드러난다.
 * (받은 그림을 고친 결과는 게임 안에서만 만들어지고 파일로 남지 않는다)
 */
import Phaser from 'phaser';
import { TILE } from '../config';
import { lakeIce } from '../data/lakeMap';
import type { MapDef } from '../data/maps';
import { noiseOf } from '../data/openKit';
import { settings } from '../input/controls';
import { type Chunk, CPX, type Each, K, type Keep, OpenWorld, PX } from './lpcOpen';
import { OpenForestCute } from './lpcOpenForestCute';

/** 눈 덮인 곳: 고개 · 큰사슴의 벌판 · 호수 · 망루 */
export const isPass = (map: Pick<MapDef, 'id'>) => map.id === 'pass' || map.id === 'antler' || map.id === 'lake' || map.id === 'watch' || map.id === 'throne';

const hills = noiseOf(71);
const rough = noiseOf(72);

/** 호수의 얼음: 1 = 단단한 얼음, 2 = 살얼음. 가장자리를 조금 흩뜨려 칸 모양을 감춘다 */
function iceAt(map: MapDef, px: number, py: number): 0 | 1 | 2 {
  if (map.id !== 'lake') return 0;
  const w = (n: number) => (rough(px / 17 + n, py / 17) - 0.5) * 26;
  return lakeIce(Math.floor((px + w(0)) / PX), Math.floor((py + w(50)) / PX));
}

/** 불이 녹인 자리의 가장자리까지 (점). 0보다 작으면 녹은 곳 */
function cold(map: MapDef, px: number, py: number): number {
  if (iceAt(map, px, py)) return 99; // 언 호수에는 풀이 드러나지 않는다
  let best = 1e9;
  for (const h of map.open?.heat ?? []) best = Math.min(best, Math.hypot(px - (h.x + 0.5) * PX, py - (h.y + 0.5) * PX) - h.r * PX);
  return best + (rough(px / 22, py / 22) - 0.5) * 44;
}
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const SNOW = ['#b4c8e0', '#d8e4f2', '#e9f0f9', '#f8fbff'].map(hex);
const PATH = ['#97a5c0', '#b2bdd3', '#c5cee0', '#d6ddea'].map(hex);
const ICE = ['#7fb0d6', '#92c0e0', '#a4cee8', '#c4e4f4'].map(hex);
const THIN = ['#3f7ba6', '#4a89b4', '#5796c0'].map(hex);
const CRACK = [hex('#dcf4ff'), hex('#6fa6cc')];
const SLUSH = hex('#7f9c94');

/** 바닥에 눈을 덮는다. step: 그림의 점 하나가 몇 픽셀인가 */
function* frostGround(g: CanvasRenderingContext2D, map: MapDef, X: number, Y: number, step: number): Generator<void> {
  const ROWS = 32;
  for (let top = 0; top < CPX; top += ROWS) {
    const img = g.getImageData(0, top, CPX, ROWS);
    const d = img.data;
    for (let y = 0; y < ROWS; y += step) {
      for (let x = 0; x < CPX; x += step) {
        const wx = X * PX + x;
        const wy = Y * PX + top + y;
        const away = cold(map, wx, wy);
        if (away < 0) continue;
        const i = (y * CPX + x) * 4;
        const lum = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
        const path = d[i] > d[i + 1];
        const h = hills(wx / 90, wy / 60) * 0.7 + rough(wx / 14, wy / 9) * 0.3;
        const tone = lum < 78 ? 0 : h < 0.4 ? 1 : h < 0.6 ? 2 : 3;
        const ice = path || lum < 60 ? 0 : iceAt(map, wx, wy);
        if (ice) {
          // 결: 비스듬한 빛줄기 · 살얼음에는 촘촘한 금
          const vein = Math.abs(rough(wx / 34, wy / 26) - 0.5);
          const vein2 = Math.abs(hills(wx / 30 + 9, wy / 24) - 0.5);
          const crack = ice === 2 ? vein < 0.022 || vein2 < 0.022 : vein < 0.008;
          const shine = hills((wx + wy) / 26, (wy - wx) / 150);
          const c = crack ? CRACK[ice === 2 ? 0 : 1] : ice === 2 ? THIN[h < 0.42 ? 0 : h < 0.6 ? 1 : 2] : ICE[shine > 0.74 ? 3 : h < 0.4 ? 0 : h < 0.6 ? 1 : 2];
          for (let j = 0; j < step; j++) for (let k = 0; k < step; k++) {
            const o = ((y + j) * CPX + x + k) * 4;
            d[o] = c[0];
            d[o + 1] = c[1];
            d[o + 2] = c[2];
          }
          continue;
        }
        const c = away < 5 ? SLUSH : (path ? PATH : SNOW)[tone];
        for (let j = 0; j < step; j++) for (let k = 0; k < step; k++) {
          const o = ((y + j) * CPX + x + k) * 4;
          d[o] = c[0];
          d[o + 1] = c[1];
          d[o + 2] = c[2];
        }
      }
    }
    g.putImageData(img, 0, top);
    yield;
  }
}

/** 나무 · 바위 · 소품에 눈이 얹힌 그림 (한 번만 만든다. 지역을 떠나면 다른 다듬은 그림과 함께 지워진다) */
function snowTexture(scene: Phaser.Scene, tex: string, frame: string): string {
  const key = `cute-old-snow-${tex}-${frame}`;
  if (scene.textures.exists(key)) return key;
  const f = scene.textures.get(tex).get(frame);
  const W = f.cutWidth;
  const H = f.cutHeight;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, W, H, 0, 0, W, H);
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const src = d.slice();
  const full = (x: number, y: number) => y >= 0 && src[(y * W + x) * 4 + 3] > 140;
  for (let x = 0; x < W; x++) {
    let run = 99; // 위쪽 빈 곳에서 몇 점째인가
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4;
      if (!full(x, y)) {
        run = 0;
        continue;
      }
      run++;
      const l = 0.3 * src[i] + 0.59 * src[i + 1] + 0.11 * src[i + 2];
      const cap = 5 + ((x >> 1) * 7) % 5;
      const leaf = src[i + 1] >= src[i] && src[i + 1] > src[i + 2] * 0.85;
      if (l < 34) continue; // 둘레선은 그대로
      if (run <= cap || (leaf && l > 104)) {
        const t = Math.min(1, 0.62 + l / 400 + (run <= cap ? 0.2 : 0));
        d[i] = 150 + 98 * t;
        d[i + 1] = 172 + 80 * t;
        d[i + 2] = 200 + 55 * t;
      } else {
        // 나머지는 차갑게 가라앉힌다
        d[i] = l * 0.55 + src[i] * 0.3;
        d[i + 1] = l * 0.6 + src[i + 1] * 0.36;
        d[i + 2] = Math.min(255, l * 0.75 + src[i + 2] * 0.35 + 10);
      }
    }
  }
  g.putImageData(img, 0, 0);
  scene.textures.addCanvas(key, c);
  return key;
}

const BARE = /^(daisy|flower|mushroom|shroom|fern|carrot|wheat|lily)/;
/** 추운 자리에 선 것이면 눈을 얹는다. 꽃과 버섯은 눈에 덮여 보이지 않는다 */
function frost<T extends Phaser.GameObjects.GameObject>(scene: Phaser.Scene, map: MapDef, o: T): T {
  const img = o as unknown as Phaser.GameObjects.Image;
  if (!img.texture || cold(map, (img.x / TILE) * PX, (img.y / TILE) * PX - 8) < 0) return o;
  const tex = img.texture.key;
  const frame = img.frame.name;
  const name = frame === '__BASE' ? tex.replace(/^cute-old-lpc-\w+?-/, '') : frame;
  if (tex === 'glow' || BARE.test(name)) img.setVisible(false);
  else if (tex !== '__WHITE' && !tex.includes('snow')) img.setTexture(snowTexture(scene, tex, frame));
  return o;
}

/** 얼음 기둥 세 가지 */
export function iceTexture(scene: Phaser.Scene, n: number): string {
  const key = `ice-block${n}`;
  if (scene.textures.exists(key)) return key;
  const W = 18;
  const H = 24;
  const small = document.createElement('canvas');
  small.width = W;
  small.height = H;
  const g = small.getContext('2d')!;
  const shard = (x: number, w: number, h: number) => {
    const top = H - 2 - h;
    for (let i = 0; i < h; i++) {
      const half = Math.min(w, 1 + Math.floor(i * 0.7));
      const l = x + Math.floor((w - half) / 2);
      const r = (c: string, a: number, b: number) => ((g.fillStyle = c), g.fillRect(a, top + i, b, 1));
      r('#2f5f8e', l - 1, half + 2);
      r('#8fd0ee', l, half);
      r('#d9f4ff', l, Math.max(1, Math.floor(half * 0.4)));
      if (half > 3) r('#5fa6d2', l + half - 1, 1);
    }
    g.fillStyle = '#ffffff';
    g.fillRect(x + Math.floor(w / 2) - 1, top + 2, 1, Math.floor(h / 3));
  };
  g.fillStyle = 'rgba(60,96,140,0.35)';
  g.fillRect(1, H - 3, W - 2, 3);
  const sets: [number, number, number][][] = [[[2, 6, 14], [10, 6, 12], [5, 8, 21]], [[1, 6, 17], [11, 5, 15], [6, 7, 13]], [[9, 7, 19], [2, 7, 13], [7, 5, 9]]];
  for (const [x, w, h] of sets[n]) shard(x, w, h);
  const big = document.createElement('canvas');
  big.width = W * 2;
  big.height = H * 2;
  const b = big.getContext('2d')!;
  b.imageSmoothingEnabled = false;
  b.drawImage(small, 0, 0, W * 2, H * 2);
  scene.textures.addCanvas(key, big);
  return key;
}
function putIce(scene: Phaser.Scene, chunk: Chunk, size: number, at: (x: number, y: number) => string, add: Keep) {
  for (let y = chunk.cy * size; y < (chunk.cy + 1) * size; y++) {
    for (let x = chunk.cx * size; x < (chunk.cx + 1) * size; x++) {
      if (y < 0 || at(x, y) !== 'I') continue;
      const by = (y + 1) * TILE;
      add(scene.add.image(x * TILE + TILE / 2, by + 1, iceTexture(scene, (x * 5 + y * 3) % 3)).setOrigin(0.5, 1).setScale(K).setDepth(by));
    }
  }
}

/** 예전 그림(LPC)으로 */
export class OpenPass extends OpenWorld {
  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    yield* super.draw(g, X, Y, each);
    yield* frostGround(g, this.map, X, Y, 1);
  }
  protected override stand(chunk: Chunk, add: Keep) {
    super.stand(chunk, (o) => add(frost(this.scene, this.map, o)));
    putIce(this.scene, chunk, this.size, (x, y) => this.at(x, y), add);
  }
  protected override placed(chunk: Chunk, add: Keep) {
    super.placed(chunk, (o) => add(frost(this.scene, this.map, o)));
  }
}

/** 새 그림(Cute Fantasy)으로 */
export class PassCute extends OpenForestCute {
  protected override readonly look = { pine: [0xffffff, 0xeaf2fa, 0xf4f8ff], leaf: [0xffffff, 0xeef4fa], rock: 0xffffff, old: 0xe8f0f8, prop: 0xffffff, dead: [0.06, 0.4], pineRate: 0.94 };

  protected override air() {
    if (settings.lowFx) return;
    for (let i = 0; i < 3; i++) this.drift.push({ img: this.scene.add.image(0, 0, 'lpc-mist').setScale(1.6 + (i % 2) * 0.5, 0.8).setAlpha(0.28).setDepth(8450), x: i * 260, y: 90 + i * 250, vx: 0.012 });
  }
  /** 검은 숲의 밤빛 대신 눈 */
  protected override night() {}
  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    yield* super.draw(g, X, Y, each);
    yield* frostGround(g, this.map, X, Y, 2);
  }
  protected override stand(chunk: Chunk, add: Keep) {
    super.stand(chunk, (o) => {
      const img = o as unknown as Phaser.GameObjects.Image;
      // 빛나는 버섯은 검은 숲의 것
      if (img.texture?.key === 'glow' || img.texture?.key.includes('shroom')) img.setVisible(false);
      return add(frost(this.scene, this.map, o));
    });
    putIce(this.scene, chunk, this.size, (x, y) => this.at(x, y), add);
  }
  protected override placed(chunk: Chunk, add: Keep) {
    super.placed(chunk, (o) => add(frost(this.scene, this.map, o)));
  }
}
