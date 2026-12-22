import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID, tileAt, type MapDef } from '../data/maps';
import { settings } from '../input/controls';
import { seededRng } from '../systems/loot';
import { drawRoof } from './lpcMine';

/**
 * 잿불 화산 · 용의 둥지의 새 그림.
 * X 바위 벽 · w 바닥 · & 용암 · = 돌다리 · P 흑요석 기둥 · R 바위 · * 분화구.
 * 벽과 바닥은 광산 조각을 잿빛으로 바꿔 쓰고, 용암은 lava.png, 다리 · 기둥 · 불꽃은 코드로 그린다.
 */
const PX = 32;
const K = TILE / PX;
const ATLAS = 'lpc-mine';

type Rnd = () => number;
type AutoTile = (g: CanvasRenderingContext2D, img: CanvasImageSource, inside: (x: number, y: number) => boolean, x: number, y: number, dx: number, dy: number) => void;
type CanvasTex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => unknown;

export function preloadVolcano(scene: Phaser.Scene) {
  scene.load.spritesheet('lpc-dragon', 'assets/lpc/dragon.png', { frameWidth: 205, frameHeight: 161 });
  scene.load.spritesheet('lpc-drake', 'assets/lpc/drake.png', { frameWidth: 104, frameHeight: 82 });
  scene.load.spritesheet('lpc-spirit', 'assets/lpc/spirit.png', { frameWidth: 64, frameHeight: 80 });
}

export const VOLCANO_KEYS = ['lpc-dragon', 'lpc-drake', 'lpc-spirit'];

export const isVolcano = (map: MapDef) => map.id === 'volcano' || map.id === 'peak';

const FIRE = ['#5a1010', '#b02a12', '#ee6420', '#ffa034', '#ffd968', '#fff6cc'];

/** 도트 불꽃: (cx, by) 가 밑동 */
function flame(g: CanvasRenderingContext2D, cx: number, by: number, w: number, h: number, ph: number) {
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const sway = Math.sin(ph + t * 5) * w * 0.22 * t;
    const half = w * 0.5 * (t < 0.2 ? 0.7 + t * 1.5 : 1 - ((t - 0.2) / 0.8) ** 1.3) * (1 + 0.16 * Math.sin(y * 0.55 + ph * 2));
    for (let x = -Math.ceil(half); x <= half; x++) {
      const v = (1 - Math.abs(x) / half) * 1.3 * (1 - t * 0.6);
      if (half < 0.8 || v <= 0) continue;
      g.fillStyle = FIRE[Math.max(0, Math.min(5, Math.floor(v * 5.4)))];
      g.fillRect(Math.round(cx + x + sway), Math.round(by - y), 1, 1);
    }
  }
}

function crater(g: CanvasRenderingContext2D, cx: number, cy: number) {
  const oval = (rx: number, ry: number, c: string, dy = 0) => {
    g.fillStyle = c;
    for (let y = -ry; y <= ry; y++) {
      const w = Math.round(rx * Math.sqrt(1 - (y / ry) ** 2) + Math.sin(y * 1.7) * 0.8);
      g.fillRect(cx - w, cy + y + dy, w * 2, 1);
    }
  };
  oval(15, 11, '#120a0e');
  oval(14, 10, '#54424c', -1);
  oval(13, 9, '#7a636c', -2);
  oval(10, 7, '#1c0a0c');
  oval(8, 5, '#8e2410', 1);
  oval(5, 3, '#ee6420', 1);
  oval(2, 1, '#ffd968', 1);
}

/** 불 그림들: 분화구, 불덩이, 유성, 숨결 */
export function makeVolcanoTextures(canvas: CanvasTex) {
  canvas('lpc-vent-down', 32, 32, (g) => crater(g, 16, 18));
  canvas('lpc-vent-up', 32, 64, (g) => {
    crater(g, 16, 50);
    flame(g, 16, 54, 25, 52, 0.6);
    flame(g, 7, 54, 10, 22, 2);
    flame(g, 25, 54, 10, 26, 4);
  });
  canvas('lpc-fireball', 32, 20, (g) => {
    for (let x = 0; x < 32; x++) for (let y = 0; y < 20; y++) {
      const dx = x - 22;
      const r = dx > 0 ? Math.hypot(dx, y - 10) / 9 : Math.hypot(dx / 2.5, y - 10 + Math.sin(x * 0.7) * 1.2) / 9;
      const v = 1.12 - r;
      if (v <= 0.1) continue;
      g.fillStyle = FIRE[Math.min(5, Math.floor(v * 5.5))];
      g.fillRect(x, y, 1, 1);
    }
  });
  canvas('lpc-meteor', 72, 36, (g) => {
    for (let x = 0; x < 72; x++) for (let y = 0; y < 36; y++) {
      const dx = x - 53;
      const r = dx > 0 ? Math.hypot(dx, y - 18) / 17 : Math.hypot(dx / 3, y - 18 + Math.sin(x * 0.4) * 2) / 17;
      const v = 1.05 - r;
      if (v <= 0.06) continue;
      g.fillStyle = FIRE[Math.min(4, Math.floor(v * 5))];
      g.fillRect(x, y, 1, 1);
    }
    for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
      const m = Math.hypot(x, y) + ((x * 3 + y * 5) & 3) * 0.5;
      if (m > 10.5) continue;
      g.fillStyle = m > 9 ? '#160b10' : (x * 2 + y * 3) % 11 === 0 ? '#ffa034' : y < -3 ? '#75606a' : y < 3 ? '#4a3a44' : '#2c2029';
      g.fillRect(55 + x, 18 + y, 1, 1);
    }
  });
  for (const i of [0, 1, 2]) canvas(`lpc-puff${i}`, 24, 26, (g) => flame(g, 12, 24, 18 - i * 2, 22, i * 2.1));
}

export class VolcanoDecor {
  private readonly glows: { img: Phaser.GameObjects.Image; seed: number; base: number }[] = [];
  private readonly W: number;
  private readonly H: number;
  private readonly peak: boolean;
  /** 벽 앞면이 차지한 칸 */
  private readonly faces = new Set<string>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: MapDef,
    private readonly pad: { top: number; bottom: number },
    canvas: CanvasTex,
    private readonly autoTile: AutoTile,
    private readonly lavaSheet: HTMLImageElement,
    private readonly fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void,
  ) {
    this.H = map.rows.length;
    this.W = map.rows[0].length;
    this.peak = map.id === 'peak';
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) for (let i = 0; i < this.tall(x, y); i++) this.faces.add(`${x},${y - i}`);
    const key = `lpc-ground-${map.id}`;
    if (!scene.textures.exists(key)) canvas(key, this.W * PX, (this.H + pad.top + pad.bottom) * PX, (g) => this.ground(g));
    scene.add.image(0, -pad.top * TILE, key).setOrigin(0, 0).setScale(K).setDepth(0);
    if (!scene.textures.exists('lpc-obelisk0')) for (const i of [0, 1]) canvas(`lpc-obelisk${i}`, 40, 76, (g) => this.obelisk(g, i));
    this.objects();
  }

  private at = (x: number, y: number) => tileAt(this.map, x, y);
  private exit = (x: number, y: number) => !!this.map.exits[this.map.rows[y]?.[x] ?? ''];
  private solid = (x: number, y: number): boolean => {
    const c = this.map.rows[y]?.[x];
    if (c === undefined) return !(y >= this.H && this.exit(x, this.H - 1)) && !(y >= this.H && this.exit(x, this.H - 2));
    if (y === this.H - 1 && this.exit(x, y - 1)) return false; // 아래 출구 앞은 지도 끝까지 트인다
    return c === 'X' || (y < 3 && this.exit(x, y));
  };
  private lava = (x: number, y: number) => {
    const c = this.at(x, y);
    return c === '&' || c === '=';
  };

  /** 아래가 트인 벽의 앞면 높이(칸) */
  private tall(x: number, y: number): number {
    if (!this.solid(x, y) || y + 1 >= this.H || this.solid(x, y + 1)) return 0;
    return y < 3 ? 3 : 1;
  }

  private put(g: CanvasRenderingContext2D, name: string, x: number, y: number, sy = 0, h?: number) {
    const f = this.scene.textures.getFrame(ATLAS, name);
    const ch = h ?? f.cutHeight - sy;
    g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY + sy, f.cutWidth, ch, Math.round(x), Math.round(y), f.cutWidth, ch);
  }

  // ---------------------------------------------------------------------------
  // 바닥 그림 한 장
  // ---------------------------------------------------------------------------

  private ground(g: CanvasRenderingContext2D) {
    const { W, H, pad, at } = this;
    const rnd = seededRng(W * 53 + H * 11);
    const Y = (y: number) => (y + pad.top) * PX;
    const full = (H + pad.top + pad.bottom) * PX;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W * PX, full);
    const cells = (fn: (x: number, y: number) => void) => {
      for (let y = -pad.top; y < H + pad.bottom; y++) for (let x = 0; x < W; x++) fn(x, y);
    };
    const spot = (cx: number, cy: number, r: number, c: string, a: number) => {
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(${c},${a})`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    cells((x, y) => !this.solid(x, y) && this.put(g, 'floor', x * PX, Y(y)));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const h = this.tall(x, y);
        if (h) this.put(g, !this.solid(x - 1, y) ? 'wall0' : !this.solid(x + 1, y) ? 'wall2' : 'wall1', x * PX, Y(y - h + 1), (3 - h) * PX, h * PX);
      }
    }
    this.ashen(g, W * PX, full);
    // 재와 그을음
    for (let i = 0; i < (W * H) / 9; i++) {
      const dark = rnd() < 0.6;
      spot(rnd() * W * PX, Y(rnd() * H), 30 + rnd() * 80, dark ? '12,6,10' : '190,150,140', dark ? 0.34 : 0.16);
    }
    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        const c = at(x, y);
        if (SOLID.has(c) || c === '=' || c === '*' || this.exit(x, y)) continue;
        const r = rnd();
        const near = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => at(x + a, y + b) === '&'));
        if (r < (near ? 0.11 : 0.016)) this.crack(g, x * PX + rnd() * 24, Y(y) + 6 + rnd() * 20, rnd);
        else if (r < 0.4) this.pebbles(g, x * PX, Y(y), rnd);
        else if (this.peak && r > 0.955) this.put(g, rnd() < 0.7 ? 'bones' : 'helm', x * PX, Y(y));
        else if (!this.peak && r > 0.985) this.put(g, 'bones', x * PX, Y(y));
      }
    }
    if (this.peak) this.hoard(g, Y, rnd);
    // 벽 아래 그늘
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (this.solid(x, y) || !this.solid(x, y - 1)) continue;
        const grad = g.createLinearGradient(0, Y(y), 0, Y(y) + 22);
        grad.addColorStop(0, 'rgba(8,3,6,.6)');
        grad.addColorStop(1, 'rgba(8,3,6,0)');
        g.fillStyle = grad;
        g.fillRect(x * PX, Y(y), PX, 22);
      }
    }
    // 용암과 그 빛
    // 두 칸 폭이 안 되는 끄트머리는 작은 웅덩이로
    const wide = (x: number, y: number) => this.lava(x, y) && [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => [0, 1].every((i) => [0, 1].every((j) => this.lava(x + a + i, y + b + j))));
    cells((x, y) => {
      if (!this.lava(x, y)) return;
      if (wide(x, y)) this.autoTile(g, this.lavaSheet, wide, x, y, x * PX, Y(y));
      else g.drawImage(this.lavaSheet, 0, 0, 32, 32, x * PX, Y(y), 32, 32);
    });
    this.crust(g, Y, rnd);
    this.causeway(g, Y, rnd);
    g.save();
    g.globalCompositeOperation = 'lighter';
    cells((x, y) => {
      if (at(x, y) !== '&') return;
      const shore = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.lava(x + a, y + b));
      if (shore) spot(x * PX + 16, Y(y) + 16, 92, '255,84,20', 0.075);
    });
    if (this.peak) spot((W * PX) / 2, Y(9), 330, '255,110,50', 0.13);
    g.restore();
    // 바위 윗면은 맨 나중에 덮는다 (빛과 그을음이 벽 밖으로 번지지 않게)
    const top = document.createElement('canvas');
    top.width = W * PX;
    top.height = full;
    const q = top.getContext('2d')!;
    drawRoof(q, this.scene, W, H, pad, (x, y) => x < 0 || x >= W || (this.solid(x, y) && !this.faces.has(`${x},${y}`)));
    this.ashen(q, W * PX, full);
    g.drawImage(top, 0, 0);
    this.exits(g, Y);
  }

  /** 갈색 흙을 잿빛 현무암으로 (투명한 곳은 그대로) */
  private ashen(g: CanvasRenderingContext2D, w: number, h: number) {
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    copy.getContext('2d')!.drawImage(g.canvas, 0, 0);
    g.save();
    g.globalCompositeOperation = 'color';
    g.fillStyle = '#6e5a63';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = this.peak ? '#a08d92' : '#a9979a';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(copy, 0, 0);
    g.restore();
  }

  /** 벌겋게 갈라진 틈 */
  private crack(g: CanvasRenderingContext2D, x: number, y: number, rnd: Rnd) {
    let px = Math.round(x);
    let py = Math.round(y);
    let a = rnd() * Math.PI * 2;
    const n = 14 + Math.floor(rnd() * 16);
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      pts.push([Math.round(px), Math.round(py)]);
      if (i % 4 === 3) a += (rnd() - 0.5) * 2.2;
      px += Math.cos(a) * 2;
      py += Math.sin(a) * 1.4;
    }
    const edge = (i: number) => Math.min(i, n - 1 - i) / (n / 2);
    pts.forEach(([u, v], i) => {
      const w = edge(i) > 0.35 ? 3 : 2;
      g.fillStyle = '#1a0f14';
      g.fillRect(u - 1, v - 1, w + 1, w);
    });
    pts.forEach(([u, v], i) => {
      if (edge(i) < 0.3) return;
      g.fillStyle = edge(i) > 0.7 ? '#e8752a' : '#94300f';
      g.fillRect(u, v, 2, 1);
    });
  }

  private pebbles(g: CanvasRenderingContext2D, x: number, y: number, rnd: Rnd) {
    for (let i = 0; i < 3; i++) {
      const px = Math.round(x + rnd() * 28);
      const py = Math.round(y + rnd() * 28);
      const s = 2 + Math.floor(rnd() * 4);
      g.fillStyle = 'rgba(8,4,8,.55)';
      g.fillRect(px, py + s - 1, s + 1, 2);
      g.fillStyle = rnd() < 0.5 ? '#6b5a63' : '#51434c';
      g.fillRect(px, py, s, s);
      g.fillStyle = '#94828a';
      g.fillRect(px, py, s - 1, 1);
    }
  }

  /** 용이 모아 둔 금화 (바닥에 깔린 그림) */
  private hoard(g: CanvasRenderingContext2D, Y: (y: number) => number, rnd: Rnd) {
    for (const [cx, cy, r] of [[7.4, 3.3, 46], [19.8, 3.3, 50], [13.6, 3, 78], [3.4, 12.6, 34], [23.6, 13.2, 36]]) {
      const bx = cx * PX;
      const by = Y(cy);
      const h = r * 0.42;
      const coin = (x: number, y: number, lit: number) => {
        g.fillStyle = '#4a2806';
        g.fillRect(x - 1, y, 6, 4);
        g.fillStyle = lit > 0.66 ? '#ffd660' : lit > 0.33 ? '#dd9a28' : '#a86a18';
        g.fillRect(x, y, 4, 3);
        g.fillStyle = lit > 0.33 ? '#fff2b4' : '#dd9a28';
        g.fillRect(x, y, 2, 1);
      };
      g.fillStyle = 'rgba(8,3,6,.5)';
      g.beginPath();
      g.ellipse(bx, by + 3, r * 1.12, r * 0.3, 0, 0, Math.PI * 2);
      g.fill();
      // 둔덕: 위에서 아래로 동전을 쌓는다
      for (let y = -h; y <= r * 0.22; y += 2) {
        const w = y < 0 ? r * Math.sqrt(Math.max(0, 1 - (y / h) ** 2)) ** 1.5 : r * Math.sqrt(1 - (y / (r * 0.26)) ** 2);
        for (let x = -w; x <= w; x += 3.4) coin(Math.round(bx + x + (rnd() - 0.5) * 3), Math.round(by + y + (rnd() - 0.5) * 2), rnd() * 0.75 + (x < 0 ? 0.25 : 0.05) - (y > 0 ? 0.15 : 0));
      }
      for (let i = 0; i < r * 0.5; i++) {
        const a = rnd() * Math.PI * 2;
        const d = r * (1 + rnd() * 0.6);
        coin(Math.round(bx + Math.cos(a) * d), Math.round(by + Math.abs(Math.sin(a)) * d * 0.4), rnd());
      }
      for (const [ox, oy, c, l] of [[-0.35, -0.2, '#c8283c', '#ff9aa4'], [0.3, -0.26, '#2a8ad8', '#c0ecff'], [0.05, 0.05, '#2fa860', '#b8ffd0']] as const) {
        const x = Math.round(bx + ox * r);
        const y = Math.round(by + oy * r);
        g.fillStyle = '#1a0a10';
        g.fillRect(x - 1, y - 1, 7, 7);
        g.fillStyle = c;
        g.fillRect(x, y, 5, 5);
        g.fillStyle = l;
        g.fillRect(x + 1, y + 1, 2, 2);
      }
    }
  }

  /** 용암 위에 뜬 식은 딱지 */
  private crust(g: CanvasRenderingContext2D, Y: (y: number) => number, rnd: Rnd) {
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const inner = [0, 1, -1].every((a) => [0, 1, -1].every((b) => this.at(x + a, y + b) === '&'));
        if (!inner || rnd() > 0.3) continue;
        const cx = x * PX + 8 + rnd() * 16;
        const cy = Y(y) + 8 + rnd() * 16;
        const rx = 6 + rnd() * 9;
        const ry = rx * 0.55;
        for (let b = -ry; b <= ry; b++) {
          const w = Math.round(rx * Math.sqrt(1 - (b / ry) ** 2) + (rnd() - 0.5) * 3);
          if (w < 1) continue;
          g.fillStyle = '#5a1812';
          g.fillRect(Math.round(cx - w - 1), Math.round(cy + b), w * 2 + 2, 1);
          g.fillStyle = b < -ry * 0.3 ? '#4a3640' : '#33242d';
          g.fillRect(Math.round(cx - w), Math.round(cy + b), w * 2, 1);
        }
      }
    }
  }

  /** 용암을 건너는 돌다리: 두꺼운 현무암 판 */
  private causeway(g: CanvasRenderingContext2D, Y: (y: number) => number, rnd: Rnd) {
    const cells: [number, number][] = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (this.at(x, y) === '=') cells.push([x, y]);
    // 옆면 (아래가 용암이면 두께가 보인다)
    for (const [x, y] of cells) {
      if (this.at(x, y + 1) !== '&') continue;
      g.fillStyle = '#180c10';
      g.fillRect(x * PX, Y(y + 1), PX, 11);
      g.fillStyle = '#3d2a31';
      g.fillRect(x * PX, Y(y + 1), PX, 8);
      g.fillStyle = 'rgba(255,110,40,.55)';
      g.fillRect(x * PX, Y(y + 1) + 7, PX, 2);
    }
    for (const [x, y] of cells) {
      const dx = x * PX;
      const dy = Y(y);
      g.fillStyle = '#1b1015';
      g.fillRect(dx, dy, PX, PX);
      const split = 12 + Math.floor(rnd() * 8);
      const rows = rnd() < 0.5 ? [[0, 16], [16, 16]] : [[0, 32]];
      for (const [oy, h] of rows) {
        const cut = rows.length > 1 && oy ? PX - split : split;
        for (const [ox, w] of [[0, cut], [cut, PX - cut]]) {
          const v = Math.floor(rnd() * 18);
          g.fillStyle = `rgb(${98 + v},${82 + v},${88 + v})`;
          g.fillRect(dx + ox + 1, dy + oy + 1, w - 2, h - 2);
          g.fillStyle = `rgb(${134 + v},${116 + v},${120 + v})`;
          g.fillRect(dx + ox + 1, dy + oy + 1, w - 2, 2);
          g.fillStyle = 'rgba(20,10,16,.35)';
          g.fillRect(dx + ox + 1, dy + oy + h - 4, w - 2, 3);
          for (let i = 0; i < 4; i++) g.fillRect(Math.round(dx + ox + 3 + rnd() * (w - 7)), Math.round(dy + oy + 4 + rnd() * (h - 9)), 2, 1);
        }
      }
      for (const [a, ex] of [[-1, 0], [1, PX - 3]]) {
        if (this.at(x + a, y) !== '&') continue;
        g.fillStyle = '#c24a1c';
        g.fillRect(dx + ex + (a > 0 ? 2 : 0), dy, 1, PX);
        g.fillStyle = '#1b1015';
        g.fillRect(dx + ex + (a > 0 ? 0 : 1), dy, 2, PX);
      }
    }
  }

  private exits(g: CanvasRenderingContext2D, Y: (y: number) => number) {
    for (let y = 0; y < this.H; y++) {
      const first = [...this.map.rows[y]].findIndex((c) => !!this.map.exits[c]);
      if (first < 0) continue;
      const n = [...this.map.rows[y]].filter((c) => !!this.map.exits[c]).length;
      const x = first * PX;
      const w = n * PX;
      if (y < 3) {
        // 용의 둥지로 들어가는 굴: 안쪽이 벌겋게 달아 있다
        const cx = x + w / 2;
        const by = Y(y + 1);
        for (let i = 0; i < 92; i++) {
          const half = Math.round(40 * Math.sqrt(1 - ((i - 20) / 74) ** 2) + Math.sin(i * 0.5) * 2);
          if (i < 86) {
            g.fillStyle = '#150a0e';
            g.fillRect(cx - half, by - i, half * 2, 1);
          }
          const inn = half - 9;
          if (i < 74 && inn > 0) {
            const t = i / 74;
            g.fillStyle = `rgb(${Math.round(226 - t * 190)},${Math.round(92 - t * 78)},${Math.round(34 - t * 20)})`;
            g.fillRect(cx - inn, by - i, inn * 2, 1);
          }
        }
        // 이빨처럼 솟은 바위
        for (const [ox, h, up] of [[-26, 20, 1], [-13, 13, 1], [13, 14, 1], [26, 21, 1], [-24, 15, 0], [24, 15, 0]]) {
          for (let i = 0; i < h; i++) {
            const half = Math.round((1 - i / h) * 5);
            const ty = up ? by - 70 + Math.abs(ox) * 0.45 + i : by - i;
            g.fillStyle = '#1b1015';
            g.fillRect(cx + ox - half, Math.round(ty), half * 2 + 1, 1);
            g.fillStyle = '#6b5a63';
            if (half > 1) g.fillRect(cx + ox - half + 1, Math.round(ty), half, 1);
          }
        }
        const beam = g.createRadialGradient(cx, by, 0, cx, by, 130);
        beam.addColorStop(0, 'rgba(255,120,40,.4)');
        beam.addColorStop(1, 'rgba(255,120,40,0)');
        g.fillStyle = beam;
        g.fillRect(cx - 130, by, 260, 130);
      } else {
        const grad = g.createLinearGradient(0, Y(y), 0, Y(y + 2));
        grad.addColorStop(0, 'rgba(235,205,190,.16)');
        grad.addColorStop(1, 'rgba(0,0,0,.65)');
        g.fillStyle = grad;
        g.fillRect(x, Y(y), w, PX * 2);
        g.fillStyle = '#000';
        g.fillRect(x, Y(y + 2), w, PX * 7);
      }
    }
  }

  /** 흑요석 기둥: 모난 돌기둥 묶음, 틈으로 불빛이 샌다 */
  private obelisk(g: CanvasRenderingContext2D, i: number) {
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.beginPath();
    g.ellipse(20, 71, 18, 5, 0, 0, Math.PI * 2);
    g.fill();
    const col = (x: number, w: number, h: number) => {
      const b = 73;
      for (let k = 0; k < w; k++) {
        const top = b - h + Math.abs(k - w * 0.4) * 0.9;
        const t = k / w;
        g.fillStyle = k === 0 || k === w - 1 ? '#0d080d' : t < 0.22 ? '#8a7884' : t < 0.55 ? '#55465a' : '#30263a';
        g.fillRect(x + k, Math.round(top), 1, Math.round(b - top));
        g.fillStyle = '#0d080d';
        g.fillRect(x + k, Math.round(top) - 1, 1, 1);
      }
    };
    col(12, 14, i ? 60 : 68);
    col(4, 11, i ? 46 : 34);
    col(24, 12, i ? 30 : 44);
    for (const [x, y, h] of [[15, 62, 10], [25, 52, 14], [18, 36, 7]]) {
      g.fillStyle = '#a8300f';
      g.fillRect(x, y - h, 2, h);
      g.fillStyle = '#ff9a3c';
      g.fillRect(x, y - h + 2, 1, h - 4);
    }
  }

  // ---------------------------------------------------------------------------
  // 서 있는 것과 움직이는 것
  // ---------------------------------------------------------------------------

  private glow(x: number, y: number, scale: number, base: number, seed: number) {
    const img = this.scene.add.image(x, y, 'glow').setTint(0xff6a24).setBlendMode(Phaser.BlendModes.ADD).setScale(scale).setAlpha(base).setDepth(0.9);
    this.glows.push({ img, seed, base });
  }

  private objects() {
    const { scene, W, H, at } = this;
    const rnd = seededRng(W * 19 + H * 41);
    let bubbles = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = at(x, y);
        const cx = x * TILE + TILE / 2;
        const by = (y + 1) * TILE;
        if (c === 'P') {
          const img = scene.add.image(cx, by, `lpc-obelisk${(x + y) % 2}`).setOrigin(0.5, 0.96).setScale(K).setDepth(by);
          this.fade(img, 11, img.displayHeight);
          if (!settings.lowFx) this.glow(cx, by - 3, 1.1, 0.24, x + y);
        } else if (c === 'R') {
          scene.add.image(cx, by, ATLAS, `rock${Math.floor(rnd() * 6)}`).setOrigin(0.5, 0.96).setScale(K * 1.25).setDepth(by).setTint(0x9a8890);
        } else if (c === '&' && !settings.lowFx) {
          const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.lava(x + a, y + b));
          if (edge && (x * 7 + y * 5) % 11 === 0) this.glow(cx, by - 8, 2.3, 0.2, x * 1.3 + y);
          if (edge || bubbles >= 34 || rnd() > 0.16) continue;
          bubbles++;
          const bub = scene.add.circle(cx, by - 8, 2.4, 0xffc850, 1).setStrokeStyle(0.7, 0x9a2410, 1).setDepth(0.7).setScale(0);
          const move = () => bub.setPosition(cx + (Math.random() - 0.5) * 12, by - 8 + (Math.random() - 0.5) * 10);
          scene.tweens.add({ targets: bub, scale: { from: 0, to: 1.25 }, alpha: { from: 1, to: 0.1 }, duration: 1100, delay: rnd() * 2500, repeat: -1, repeatDelay: 500 + rnd() * 1800, ease: 'Quad.easeIn', onRepeat: move });
        }
      }
    }
  }

  update(time: number) {
    for (const g of this.glows) g.img.setAlpha(g.base + 0.09 * Math.sin(time * 0.0022 + g.seed));
  }
}
