import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID, type MapDef } from '../data/maps';
import { settings } from '../input/controls';
import { ForestDecor } from './lpcForest';

/**
 * 안개 늪과 히드라의 둥지: 탁한 초록 물, 널빤지 다리, 부글대는 독 웅덩이, 물에 잠긴 마른 나무, 도깨비불.
 * 풀 · 덤불 · 마른 나무 그림은 검은 숲의 것을 함께 쓴다.
 */
const PX = 32;
const ATLAS = 'lpc-forest';

export function preloadSwamp(scene: Phaser.Scene) {
  scene.load.spritesheet('lpc-toad', 'assets/lpc/toad.png', { frameWidth: 120, frameHeight: 144 });
  scene.load.spritesheet('lpc-witch', 'assets/lpc/witch.png', { frameWidth: 128, frameHeight: 128 });
  scene.load.spritesheet('lpc-hydra', 'assets/lpc/hydra.png', { frameWidth: 192, frameHeight: 176 });
}

export const SWAMP_KEYS = ['lpc-toad', 'lpc-witch', 'lpc-hydra'];

export const isSwamp = (map: MapDef) => map.id === 'swamp' || map.id === 'lair';

/** 푸른 물을 탁한 늪물로 (물가의 풀은 그대로) */
export function swampWater(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const D = d.data;
  for (let i = 0; i < D.length; i += 4) {
    if (!D[i + 3] || D[i + 2] <= D[i + 1] || D[i + 2] <= D[i]) continue;
    const l = D[i] * 0.3 + D[i + 1] * 0.59 + D[i + 2] * 0.11;
    D[i] = 30 + l * 0.5;
    D[i + 1] = 48 + l * 0.62;
    D[i + 2] = 40 + l * 0.4;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** 마른 흙길을 젖은 진흙빛으로 */
export function swampMud(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(66,54,40,0.62)';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** 독 웅덩이 한 개를 도트로 그린다 (가장자리가 울퉁불퉁한 타원) */
export function drawPoison(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rnd: () => number) {
  const wob = Array.from({ length: 4 }, () => rnd() * Math.PI * 2);
  for (let y = -Math.ceil(ry * 1.25); y <= ry * 1.25; y++) {
    for (let x = -Math.ceil(rx * 1.25); x <= rx * 1.25; x++) {
      const a = Math.atan2(y / ry, x / rx);
      const edge = 1 + 0.1 * Math.sin(a * 3 + wob[0]) + 0.07 * Math.sin(a * 5 + wob[1]);
      const d = Math.hypot(x / rx, y / ry) / edge;
      if (d > 1) continue;
      const band = d + 0.07 * Math.sin(x * 0.5 + wob[2]) * Math.sin(y * 0.6 + wob[3]);
      g.fillStyle = d > 0.9 ? '#1f2d12' : d > 0.8 ? '#4b6a1c' : band > 0.58 ? '#6f9c25' : band > 0.3 ? '#8fc231' : '#a9da45';
      g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const q = 0.25 + rnd() * 0.42;
    const bx = Math.round(cx + Math.cos(a) * rx * q);
    const by = Math.round(cy + Math.sin(a) * ry * q);
    const s = rnd() < 0.5 ? 4 : 3;
    g.fillStyle = '#4b6a1c';
    g.fillRect(bx, by, s, s);
    g.fillStyle = '#d3f27c';
    g.fillRect(bx, by, s - 1, s - 1);
    g.fillStyle = '#f8ffd8';
    g.fillRect(bx, by, 1, 1);
  }
}

export class SwampDecor extends ForestDecor {
  override readonly tints = [0x8a9a7c, 0x7a8c78, 0x96a080, 0x70806c];
  override readonly leafTints = [0x66784e, 0x5a6e52, 0x707e50, 0x546648];
  override readonly rockTint = 0xa4ac90;
  override readonly deadRate = 0.3;
  override readonly pineRate = 0.35;
  private readonly wisps: { img: Phaser.GameObjects.Image; x: number; y: number; seed: number }[] = [];

  private get lair() {
    return this.map.id === 'lair';
  }

  override deadTree(x: number, y: number, rnd: () => number) {
    return super.deadTree(x, y, rnd).setTint(0x98a088);
  }

  /** 물속에 선 마른 나무: 밑동에 물결 고리 */
  waterTree(x: number, y: number, rnd: () => number) {
    this.scene.add.ellipse(x, y - 1, 15, 5, 0xb4c890, 0.28).setDepth(0.6);
    return this.deadTree(x, y, rnd).setFlipX(rnd() < 0.5);
  }

  /** 마른 땅 군데군데의 진흙 (널길과 이어지게) */
  mud(x: number, y: number) {
    if (this.at(x, y) !== '.' && this.at(x, y) !== 'c') return false;
    if (this.lair) return Math.hypot((x - 12.5) / 7, (y - 10) / 6) < 1;
    return Math.sin(x * 0.83 + y * 0.31) + Math.sin(y * 0.97 - x * 0.22) > 0.75;
  }

  /** 널빤지 다리. 옆으로 긴 다리는 널을 세로로, 위아래로 긴 다리는 가로로 깐다 */
  boardwalk(g: CanvasRenderingContext2D, padTop: number, rnd: () => number) {
    const { at } = this;
    const run = (x: number, y: number, dx: number, dy: number) => {
      let n = 0;
      while (n < 9 && at(x + dx * (n + 1), y + dy * (n + 1)) === '=') n++;
      return n;
    };
    const cells: [number, number][] = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (at(x, y) === '=') cells.push([x, y]);
    // 물 위로 드리운 그림자와 기둥
    for (const [x, y] of cells) {
      if (at(x, y + 1) !== '~') continue;
      const dx = x * PX;
      const dy = (y + 1 + padTop) * PX;
      g.fillStyle = 'rgba(8,16,8,0.45)';
      g.fillRect(dx, dy - 2, PX, 9);
      g.fillStyle = '#2a1c12';
      g.fillRect(dx + 5, dy - 4, 5, 13);
      g.fillStyle = '#5c4028';
      g.fillRect(dx + 6, dy - 4, 2, 11);
    }
    const tones = ['#7d5c3a', '#6e5033', '#8a6842', '#64482f', '#77603f'];
    for (const [x, y] of cells) {
      const flat = run(x, y, 1, 0) + run(x, y, -1, 0) >= run(x, y, 0, 1) + run(x, y, 0, -1);
      const dx = x * PX;
      const dy = (y + padTop) * PX;
      const open = (a: number, b: number) => at(x + a, y + b) === '~';
      for (let i = 0; i < 4; i++) {
        const tone = tones[Math.floor(rnd() * tones.length)];
        const a = open(flat ? 0 : -1, flat ? -1 : 0) ? Math.floor(rnd() * 5) - 1 : 0;
        const b = open(flat ? 0 : 1, flat ? 1 : 0) ? Math.floor(rnd() * 5) - 1 : 0;
        // (u, v): u 는 널의 폭 방향, v 는 널의 길이 방향
        const box = (u: number, v: number, w: number, h: number, c: string) => {
          g.fillStyle = c;
          if (flat) g.fillRect(dx + u, dy + v, w, h);
          else g.fillRect(dx + v, dy + u, h, w);
        };
        const u = i * 8;
        const len = PX - a - b;
        box(u, a, 8, len, '#21160e');
        box(u + 1, a + 1, 7, len - 2, tone);
        box(u + 1, a + 1, 1, len - 2, 'rgba(255,230,180,0.22)');
        box(u + 7, a + 1, 1, len - 2, 'rgba(0,0,0,0.25)');
        box(u + 3 + (i % 2), a + 4 + Math.floor(rnd() * 6), 1, 8 + Math.floor(rnd() * 8), 'rgba(30,18,8,0.4)');
        box(u + 4, 4, 1, 1, '#1a120c');
        box(u + 4, 27, 1, 1, '#1a120c');
        if (rnd() < 0.3) box(u + 1, rnd() < 0.5 ? a + 1 : PX - b - 7, 5, 5, 'rgba(92,122,52,0.75)');
      }
    }
  }

  override ground(g: CanvasRenderingContext2D, padTop: number, rnd: () => number, isPath: (x: number, y: number) => boolean) {
    const { W, H, at } = this;
    const pick = (list: string[]) => list[Math.floor(rnd() * list.length)];
    this.boardwalk(g, padTop, rnd);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = at(x, y);
        const cx = x * PX + 16 + (rnd() - 0.5) * 14;
        const cy = (y + padTop) * PX + 26 + (rnd() - 0.5) * 10;
        const r = rnd();
        const side = (k: string) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a, y + b) === k);
        if (c === '~') {
          if (r < 0.16) this.put(g, ATLAS, pick(['lily0', 'lily1']), cx, cy);
          else if (r < 0.34) {
            // 개구리밥
            for (let i = 0; i < 26; i++) {
              g.fillStyle = ['#7d9a3a', '#93ae48', '#62802e'][Math.floor(rnd() * 3)];
              g.fillRect(Math.round(cx + (rnd() + rnd() - 1) * 24), Math.round(cy - 12 + (rnd() + rnd() - 1) * 13), 2, 2);
            }
          } else if (r < 0.4 && !side('.')) this.put(g, ATLAS, pick(['reed0', 'reed1']), cx, cy);
          continue;
        }
        if (SOLID.has(c) || c === '=' || c === '%' || this.map.exits[c]) continue;
        const bank = side('~');
        const edge = side('T');
        if (this.lair && r > 0.9) this.put(g, 'lpc-dungeon', pick(['bones', 'bones', 'skull', 'bonepile']), cx, cy, rnd() < 0.5);
        else if (bank && r < 0.42) this.put(g, ATLAS, pick(['reed0', 'reed1']), cx, cy, rnd() < 0.5);
        else if (isPath(x, y)) {
          if (r > 0.94) this.put(g, ATLAS, pick(['stick0', 'stick1']), cx, cy);
        } else if (r < (edge ? 0.3 : 0.12)) this.put(g, ATLAS, pick(['fern0', 'fern1', 'fern2', 'fern3', 'fern4']), cx, cy, rnd() < 0.5);
        else if (r < (edge ? 0.4 : 0.17)) this.put(g, ATLAS, pick(['shroom0', 'shroom2', 'shroom3', 'shroom4', 'shroom5']), cx, cy);
        else if (r < 0.21) this.put(g, ATLAS, pick(['stick0', 'stick1', 'leaf0', 'thorn']), cx, cy, rnd() < 0.5);
      }
    }
  }

  /** 흐린 초록빛으로 가라앉힌 뒤, 독 웅덩이는 눈에 띄게 그 위에 그린다 */
  override night(g: CanvasRenderingContext2D, padTop: number, h: number, rnd: () => number) {
    const w = this.W * PX;
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = this.lair ? '#8f9c84' : '#a3ac90';
    g.fillRect(0, 0, w, h);
    g.restore();
    // 옅은 안개빛: 짙은 풀색을 누르고 물빛을 띄운다
    g.fillStyle = 'rgba(122,122,74,0.2)';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        if (this.at(x, y) !== '%') continue;
        const cx = x * PX + 16;
        const cy = (y + padTop) * PX + 17;
        const glow = g.createRadialGradient(cx, cy, 6, cx, cy, 44);
        glow.addColorStop(0, 'rgba(170,230,70,0.3)');
        glow.addColorStop(1, 'rgba(170,230,70,0)');
        g.fillStyle = glow;
        g.fillRect(cx - 44, cy - 44, 88, 88);
        drawPoison(g, cx, cy, 16, 12, rnd);
      }
    }
    if (!this.lair) return;
    const cx = w / 2;
    const cy = (10 + padTop) * PX;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 300);
    grad.addColorStop(0, 'rgba(206,232,150,0.16)');
    grad.addColorStop(1, 'rgba(206,232,150,0)');
    g.fillStyle = grad;
    g.fillRect(cx - 300, cy - 300, 600, 600);
  }

  /** 도깨비불 · 낮게 깔린 안개 · 독 웅덩이의 거품 */
  override ambience(rnd: () => number) {
    if (settings.lowFx) return;
    const { scene, W, H, at } = this;
    let left = this.lair ? 4 : 14;
    for (let tries = 0; tries < 300 && left > 0; tries++) {
      const x = 2 + Math.floor(rnd() * (W - 4));
      const y = 3 + Math.floor(rnd() * (H - 5));
      if (at(x, y) !== '~') continue;
      left--;
      const p = { x: x * TILE + 8, y: y * TILE };
      const img = scene.add.image(p.x, p.y, 'glow').setTint(0xa8ff8a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75).setDepth(p.y + 12);
      this.wisps.push({ img, ...p, seed: rnd() * 9 });
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (at(x, y) !== '%') continue;
        const bub = scene.add.circle(x * TILE + 8, y * TILE + 9, 1.5, 0xd3f27c, 0.9).setStrokeStyle(0.5, 0x4b6a1c, 1).setDepth(1.4).setScale(0);
        const again = () => bub.setPosition(x * TILE + 4 + Math.random() * 8, y * TILE + 6 + Math.random() * 5).setAlpha(0.9);
        scene.tweens.add({ targets: bub, scale: 1.3, alpha: { from: 0.9, to: 0 }, duration: 900, delay: rnd() * 1600, repeat: -1, repeatDelay: 500 + rnd() * 1100, onRepeat: again });
      }
    }
    const n = this.lair ? 3 : 8;
    for (let i = 0; i < n; i++) {
      this.mist.push(scene.add.image(rnd() * W * TILE, ((i + 0.5) / n) * H * TILE, 'lpc-mist').setTint(0xd2e0b4).setScale(1.5 + rnd() * 0.9, 0.85).setAlpha(this.lair ? 0.26 : 0.4).setDepth(8450));
    }
  }

  override update(time: number, delta: number) {
    super.update(time, delta);
    for (const w of this.wisps) {
      const t = time * 0.0005 + w.seed;
      w.img.setPosition(w.x + Math.sin(t * 1.7) * 14, w.y - 4 + Math.sin(t * 2.9) * 5).setAlpha(0.4 + 0.3 * Math.sin(t * 5));
    }
  }

}
