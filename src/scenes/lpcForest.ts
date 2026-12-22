import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID, type MapDef } from '../data/maps';
import { settings } from '../input/controls';

/**
 * 검은 숲과 늑대 굴의 분위기: 푸른 어둠, 달빛 기둥, 안개, 고사리 · 버섯 · 마른 나무.
 * 나무와 바위 자리는 lpc.ts 가 정하고, 여기서는 모습과 덧그림만 맡는다.
 */
const PX = 32;
const K = TILE / PX;
const ATLAS = 'lpc-forest';

export function preloadForest(scene: Phaser.Scene) {
  scene.load.atlas(ATLAS, 'assets/lpc/forest.png', 'assets/lpc/forest.json');
  scene.load.spritesheet('lpc-wolf', 'assets/lpc/wolf.png', { frameWidth: 64, frameHeight: 80 });
  scene.load.spritesheet('lpc-bigwolf', 'assets/lpc/bigwolf.png', { frameWidth: 96, frameHeight: 120 });
  scene.load.spritesheet('lpc-slinger', 'assets/lpc/slinger.png', { frameWidth: 64, frameHeight: 64 });
}

export const FOREST_KEYS = [ATLAS, 'lpc-wolf', 'lpc-bigwolf', 'lpc-slinger'];

export const isForest = (map: MapDef) => map.id === 'forest' || map.id === 'den';

/** 나무에 입히는 색 (밤의 숲) */
const FOREST_TINTS = [0x86a8a0, 0x7596a0, 0x93ac98, 0x6a8c98];
/** 활엽수와 낮은 덤불: 원래 그림이 밝아서 더 어둡게 */
const FOREST_LEAF_TINTS = [0x54807e, 0x4c7484, 0x5e8878, 0x466c7c];

const DEAD = ['dead0', 'dead1', 'dead2', 'dead3', 'dead4', 'dead5'];
/** 그림 폭에서 줄기 가운데가 있는 자리 */
const TRUNK: Record<string, number> = { dead0: 0.36, dead1: 0.5, dead2: 0.48, dead3: 0.5, dead4: 0.5, dead5: 0.62 };

type At = (x: number, y: number) => string;

export class ForestDecor {
  private readonly shafts: { img: Phaser.GameObjects.Image; seed: number }[] = [];
  protected readonly mist: Phaser.GameObjects.Image[] = [];
  private readonly glows: { img: Phaser.GameObjects.Image; seed: number }[] = [];

  constructor(protected readonly scene: Phaser.Scene, protected readonly map: MapDef, protected readonly at: At) {}

  /** 침엽수 · 활엽수와 덤불 · 바위의 색, 마른 나무와 침엽수가 나올 비율 */
  readonly tints: number[] = FOREST_TINTS;
  readonly leafTints: number[] = FOREST_LEAF_TINTS;
  readonly rockTint: number = 0x9fb2c0;
  readonly deadRate: number = 0.09;
  readonly pineRate: number = 0.72;

  protected get W() {
    return this.map.rows[0].length;
  }
  protected get H() {
    return this.map.rows.length;
  }

  private add(name: string, x: number, y: number, depth = y) {
    return this.scene.add.image(x, y, ATLAS, name).setOrigin(0.5, 0.94).setScale(K).setDepth(depth);
  }

  // ---------- 서 있는 것 ----------

  deadTree(x: number, y: number, rnd: () => number) {
    const name = DEAD[Math.floor(rnd() * DEAD.length)];
    return this.add(name, x, y).setOrigin(TRUNK[name], 0.95).setTint(0x9aa6b4);
  }

  /** 막힌 덤불 칸 */
  bush(x: number, y: number, rnd: () => number) {
    const stump = rnd() < 0.35;
    const img = this.add(stump ? 'stump1' : rnd() < 0.5 ? 'bush0' : 'bush1', x, y + 1, y).setTint(0xb4c4c8);
    if (!stump) img.setScale(K * 0.85);
  }

  // ---------- 바닥 그림에 함께 굽는 것 ----------

  protected put(g: CanvasRenderingContext2D, atlas: string, name: string, cx: number, cy: number, flip = false) {
    const f = this.scene.textures.getFrame(atlas, name);
    g.save();
    g.translate(Math.round(cx), Math.round(cy));
    if (flip) g.scale(-1, 1);
    g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, -Math.round(f.cutWidth / 2), -f.cutHeight, f.cutWidth, f.cutHeight);
    g.restore();
  }

  ground(g: CanvasRenderingContext2D, padTop: number, rnd: () => number, isPath: (x: number, y: number) => boolean) {
    const { W, H, at } = this;
    const den = this.map.id === 'den';
    const pick = (list: string[]) => list[Math.floor(rnd() * list.length)];
    const ferns = ['fern0', 'fern1', 'fern2', 'fern3', 'fern4'];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = at(x, y);
        const cx = x * PX + 16 + (rnd() - 0.5) * 14;
        const cy = (y + padTop) * PX + 26 + (rnd() - 0.5) * 10;
        const r = rnd();
        if (c === '~') {
          if (r < 0.22) this.put(g, ATLAS, pick(['lily0', 'lily1']), cx, cy);
          continue;
        }
        if (SOLID.has(c) || isPath(x, y) || this.map.exits[c]) continue;
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, y + b) === 'T');
        const pond = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, y + b) === '~');
        if (pond && r < 0.4) this.put(g, ATLAS, pick(['reed0', 'reed1']), cx, cy);
        else if (den && r > 0.93) this.put(g, 'lpc-dungeon', pick(['bones', 'bones', 'skull', 'stain']), cx, cy);
        else if (den && edge && r > 0.86) this.put(g, 'lpc-dungeon', 'bonepile', cx, cy);
        else if (r < (edge ? 0.34 : 0.09)) this.put(g, ATLAS, pick(ferns), cx, cy, rnd() < 0.5);
        else if (r < (edge ? 0.42 : 0.12)) this.put(g, ATLAS, pick(['shroom0', 'shroom2', 'shroom3', 'shroom4', 'shroom5']), cx, cy);
        else if (r < (edge ? 0.47 : 0.17)) this.put(g, ATLAS, pick(['leaf0', 'stick0', 'stick1', 'leaf0']), cx, cy, rnd() < 0.5);
        else if (edge && r < 0.52) this.put(g, ATLAS, 'thorn', cx, cy, rnd() < 0.5);
      }
    }
  }

  /** 밤빛: 전체를 푸르게 가라앉히고, 길과 빈터에는 달빛 웅덩이 */
  night(g: CanvasRenderingContext2D, padTop: number, h: number, rnd: () => number) {
    const w = this.W * PX;
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#7391a8';
    g.fillRect(0, 0, w, h);
    g.restore();
    const spots: [number, number][] = [];
    for (let y = 1; y < this.H - 1; y++) {
      for (let x = 1; x < this.W - 1; x++) {
        const path = this.at(x, y) === ':';
        if (!SOLID.has(this.at(x, y)) && rnd() < (path ? 0.16 : 0.018)) spots.push([x * PX + 16, (y + padTop) * PX + 16]);
      }
    }
    if (this.map.id === 'den') spots.push([w / 2, (8 + padTop) * PX]);
    for (const [x, y] of spots) {
      const r = this.map.id === 'den' ? 210 : 90 + rnd() * 70;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(190,226,255,0.17)');
      grad.addColorStop(1, 'rgba(190,226,255,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  // ---------- 공기 ----------

  /** 빛나는 버섯 · 달빛 기둥 · 안개 */
  ambience(rnd: () => number) {
    const { scene, W, H, at } = this;
    let left = this.map.id === 'den' ? 6 : 16;
    for (let tries = 0; tries < 400 && left > 0; tries++) {
      const x = 1 + Math.floor(rnd() * (W - 2));
      const y = 2 + Math.floor(rnd() * (H - 4));
      if (SOLID.has(at(x, y)) || at(x, y) === ':' || !(at(x - 1, y) === 'T' || at(x + 1, y) === 'T')) continue;
      left--;
      const cx = x * TILE + 8;
      const cy = y * TILE + 13;
      this.add('shroom1', cx, cy);
      if (settings.lowFx) continue;
      const img = scene.add.image(cx, cy - 5, 'glow').setTint(0x46d8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(1).setAlpha(0.3).setDepth(cy + 1);
      this.glows.push({ img, seed: rnd() * 9 });
    }
    if (settings.lowFx) return;
    for (let i = 0; i < (this.map.id === 'den' ? 3 : 9); i++) {
      const img = scene.add
        .image((0.1 + rnd() * 0.8) * W * TILE, ((i + 0.6) / (this.map.id === 'den' ? 3 : 9)) * H * TILE, 'lpc-moonbeam')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.9 + rnd() * 0.5, 1.2)
        .setDepth(8400);
      this.shafts.push({ img, seed: rnd() * 9 });
    }
    for (let i = 0; i < (this.map.id === 'den' ? 2 : 5); i++) {
      this.mist.push(scene.add.image(rnd() * W * TILE, ((i + 0.5) / 5) * H * TILE, 'lpc-mist').setScale(1.5 + rnd() * 0.8, 0.8).setAlpha(this.map.id === 'den' ? 0.2 : 0.3).setDepth(8450));
    }
  }

  update(time: number, delta: number) {
    const width = this.W * TILE;
    for (const s of this.shafts) s.img.setAlpha(0.2 + 0.1 * Math.sin(time * 0.0006 + s.seed));
    for (const m of this.mist) {
      m.x += delta * 0.004;
      if (m.x - m.displayWidth / 2 > width) m.x = -m.displayWidth / 2;
    }
    for (const g of this.glows) g.img.setAlpha(0.26 + 0.1 * Math.sin(time * 0.002 + g.seed));
  }
}
