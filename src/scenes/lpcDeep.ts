import Phaser from 'phaser';
import { TILE } from '../config';
import { tileAt, type MapDef } from '../data/maps';
import { settings } from '../input/controls';
import { seededRng } from '../systems/loot';
import { drawRoof } from './lpcMine';

/**
 * 시련의 굴 · 봉인의 균열의 새 그림.
 * 들어갈 때마다 지도가 바뀌므로 글자만 보고 바위 벽, 옛 신전 바닥, 횃불, 계단을 알아서 놓는다.
 * 깊이에 따라 분위기가 바뀐다: 이끼 굴(1~) → 수정 굴(11~) → 잿불 굴(21~) → 심연(31~, 균열은 늘 심연)
 */
const PX = 32;
const K = TILE / PX;
const MINE = 'lpc-mine';
const DUN = 'lpc-dungeon';
const WOOD = 'lpc-forest';

type CanvasTex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => unknown;

export interface Theme {
  key: string;
  /** 바위 색 (회색조에 입힌다) · 어둡기 */
  rock: string;
  shade: string;
  /** 불꽃: 어두운 쪽부터 */
  fire: string[];
  /** 빛 (숫자 · rgb 글자) */
  glow: number;
  rgb: string;
  /** 바닥 틈 색 [가장자리, 속] · 수정 색 */
  crack: [string, string] | null;
  gem: number;
  shroom: number;
}

const THEMES: Theme[] = [
  { key: 'moss', rock: '#5e706a', shade: '#a9b8b0', fire: ['#0e4a44', '#1c9a86', '#58e0b8', '#d8fff0'], glow: 0x40d8b0, rgb: '80,230,190', crack: null, gem: 0x9affd8, shroom: 0.16 },
  { key: 'crystal', rock: '#5c6984', shade: '#a6b0c8', fire: ['#143a86', '#2f7ae0', '#74bcff', '#e8f8ff'], glow: 0x4aa0ff, rgb: '90,170,255', crack: null, gem: 0xffffff, shroom: 0.04 },
  { key: 'ember', rock: '#7a5c58', shade: '#b4a09c', fire: ['#8e2410', '#ee6420', '#ffb040', '#fff2c0'], glow: 0xff8a34, rgb: '255,130,50', crack: ['#94300f', '#f08030'], gem: 0xffb080, shroom: 0 },
  { key: 'abyss', rock: '#675a80', shade: '#a294b8', fire: ['#42148a', '#8a3ce0', '#c88cff', '#f8ecff'], glow: 0xa060ff, rgb: '170,100,255', crack: ['#4a1c86', '#b070ff'], gem: 0xe0a0ff, shroom: 0.05 },
];

export const isDeep = (map: MapDef) => map.id === 'deep';

export function deepTheme(map: MapDef): Theme {
  return map.rift ? THEMES[3] : THEMES[Math.min(3, Math.floor(((map.depth ?? 1) - 1) / 10))];
}

/** 색 불꽃 화로 (네 분위기 × 세 장면) */
export function makeDeepTextures(canvas: CanvasTex) {
  for (const t of THEMES) {
    for (const f of [0, 1, 2]) {
      canvas(`lpc-brazier-${t.key}${f}`, 24, 44, (g) => {
        const rect = (c: string, x: number, y: number, w: number, h: number) => {
          g.fillStyle = c;
          g.fillRect(x, y, w, h);
        };
        // 돌받침 화로
        rect('#0d0a12', 9, 28, 6, 14);
        rect('#4a4454', 10, 28, 4, 13);
        rect('#6e6678', 10, 28, 1, 13);
        rect('#0d0a12', 5, 39, 14, 4);
        rect('#565062', 6, 39, 12, 2);
        rect('#0d0a12', 3, 22, 18, 7);
        rect('#3c3646', 4, 23, 16, 5);
        rect('#847a90', 4, 23, 16, 1);
        rect(t.fire[1], 6, 22, 12, 1);
        const h = 20;
        const ph = f * 2.1;
        for (let y = 0; y < h; y++) {
          const k = y / h;
          const half = 6.5 * (1 - k ** 1.4) * (1 + 0.18 * Math.sin(y * 0.8 + ph));
          const sway = Math.sin(ph + k * 5) * 2.4 * k;
          for (let x = -Math.ceil(half); x <= half; x++) {
            const v = (1 - Math.abs(x) / Math.max(half, 0.5)) * 1.35 * (1 - k * 0.55);
            if (half < 0.7 || v <= 0) continue;
            g.fillStyle = t.fire[Math.min(3, Math.floor(v * 3.6))];
            g.fillRect(Math.round(12 + x + sway), 22 - y, 1, 1);
          }
        }
      });
    }
  }
}

export class DeepDecor {
  private readonly fires: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null; seed: number }[] = [];
  private readonly soft: { glow: Phaser.GameObjects.Image; seed: number }[] = [];
  /** 불빛 자리 (그림 px) */
  protected readonly lights: { x: number; y: number; r: number; rgb: string }[] = [];
  protected readonly faces = new Set<string>();
  protected readonly W: number;
  protected readonly H: number;
  protected readonly t: Theme;
  protected readonly seed: number;

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly map: MapDef,
    protected readonly pad: { top: number; bottom: number },
    canvas: CanvasTex,
    protected readonly spikes: HTMLImageElement,
    private readonly fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void,
  ) {
    this.H = map.rows.length;
    this.W = map.rows[0].length;
    this.t = this.theme(map);
    // 지도마다 다른 무늬 (같은 지도면 같은 무늬)
    let h = map.depth ?? 1;
    for (const c of map.rows.join('')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    this.seed = h;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) for (let i = 0; i < this.tall(x, y); i++) this.faces.add(`${x},${y - i}`);
    this.walls();
    this.objects();
    // 지도가 매번 바뀌므로 바닥 그림도 늘 새로 그린다 (canvas 가 앞 그림을 지운다)
    canvas('lpc-ground-deep', this.W * PX, (this.H + pad.top + pad.bottom) * PX, (g) => this.ground(g));
    scene.add.image(0, -pad.top * TILE, 'lpc-ground-deep').setOrigin(0, 0).setScale(K).setDepth(0);
  }

  /** 분위기 (새 그림은 색이 다르다). 만드는 중에 부르므로 하위 클래스의 필드를 쓰면 안 된다 */
  protected theme(map: MapDef): Theme {
    return deepTheme(map);
  }

  /** 바위 조각 · 화로 그림의 이름 */
  protected get rockTex() {
    return MINE;
  }
  protected get fireTex() {
    return 'lpc-brazier-';
  }

  /** 소품 그림 (새 그림은 다듬어서 돌려준다) */
  protected piece(atlas: string, frame: string): [string, string?] {
    return [atlas, frame];
  }

  protected at = (x: number, y: number) => tileAt(this.map, x, y);
  protected solid = (x: number, y: number) => {
    const c = this.map.rows[y]?.[x];
    return c === undefined || c === 'X';
  };

  /** 아래가 트인 벽의 앞면 높이(칸). 앞면이 아니면 0 */
  protected tall(x: number, y: number): number {
    if (this.at(x, y) !== 'X' || y + 1 >= this.H || this.solid(x, y + 1)) return 0;
    let run = 1;
    while (run < 5 && this.solid(x, y - run)) run++;
    return run >= 4 ? 3 : Math.max(1, run - 1);
  }

  private put(g: CanvasRenderingContext2D, atlas: string, name: string, x: number, y: number, sy = 0, h?: number) {
    const f = this.scene.textures.getFrame(atlas, name);
    const ch = h ?? f.cutHeight - sy;
    g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY + sy, f.cutWidth, ch, Math.round(x), Math.round(y), f.cutWidth, ch);
  }

  private glow(x: number, y: number, scale: number, alpha: number, depth: number, color = this.t.glow) {
    if (settings.lowFx) return null;
    return this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(scale).setAlpha(alpha).setDepth(depth);
  }

  protected brazier(cx: number, bottom: number, depth: number) {
    const img = this.scene.add.image(cx, bottom, `${this.fireTex}${this.t.key}0`).setOrigin(0.5, 1).setScale(K).setDepth(depth);
    this.fires.push({ img, glow: this.glow(cx, bottom - 14, 1.7, 0.3, depth + 0.1), seed: cx * 0.7 + bottom });
    this.lights.push({ x: cx / K, y: bottom / K + 6, r: 175, rgb: this.t.rgb });
  }

  /** 벽 앞의 화로 · 수정 · 버섯 · 뼈 (벽 칸 안이라 길을 막지 않는다) */
  private walls() {
    const rnd = seededRng(this.seed);
    const t = this.t;
    let last = '';
    for (let y = 0; y < this.H; y++) {
      let since = 9;
      for (let x = 0; x < this.W; x++) {
        since++;
        const h = this.tall(x, y);
        const r = rnd();
        const pick = rnd();
        if (!h || [-1, 0, 1].some((d) => this.map.exits[this.at(x + d, y + 1) ?? ''])) continue;
        const cx = x * TILE + TILE / 2;
        const bottom = (y + 1) * TILE;
        // 화로는 여섯 칸쯤마다, 벽 모서리는 피해서
        if (since >= 6 && this.tall(x - 1, y) && this.tall(x + 1, y) && r < 0.6) {
          since = 0;
          this.brazier(cx, bottom, 0.8);
          continue;
        }
        if (since < 1) continue;
        let img: Phaser.GameObjects.Image | null = null;
        const kind = r < t.shroom ? 'shroom' : r < t.shroom + (t.key === 'crystal' ? 0.2 : 0.07) ? 'gem' : r < 0.34 ? 'rock' : r < 0.38 && h > 1 ? 'chain' : '';
        if (kind === 'shroom') img = this.scene.add.image(cx, bottom + 2, ...this.piece(WOOD, `shroom${Math.floor(pick * 6)}`)).setTint(t.gem);
        else if (kind === 'gem') img = this.scene.add.image(cx, bottom + 1, ...this.piece(MINE, ['crystal0', 'crystal1', 'crystal2'][Math.floor(pick * 3)])).setTint(t.gem);
        else if (kind === 'rock') img = this.scene.add.image(cx, bottom + 2, ...this.piece(MINE, `rock${Math.floor(pick * 6)}`)).setTint(Phaser.Display.Color.HexStringToColor(t.shade).color);
        else if (kind === 'chain') img = this.scene.add.image(cx, bottom - 4, ...this.piece(DUN, 'hanging'));
        if (!img) continue;
        img.setOrigin(0.5, 1).setScale(K).setDepth(0.8);
        if ((kind === 'gem' || kind === 'shroom') && last !== `${x - 1},${y}`) {
          last = `${x},${y}`;
          const glow = this.soft.length < 24 ? this.glow(cx, bottom - 5, 1.2, 0.24, 0.9) : null;
          if (glow) this.soft.push({ glow, seed: cx + bottom });
          this.lights.push({ x: cx / K, y: bottom / K + 4, r: 85, rgb: t.rgb });
        }
      }
    }
  }

  private objects() {
    const shade = Phaser.Display.Color.HexStringToColor(this.t.shade).color;
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const c = this.at(x, y);
        const cx = x * TILE + TILE / 2;
        const bottom = (y + 1) * TILE;
        if (c === 'P') {
          const broken = (x * 7 + y * 5) % 3 === 0;
          const img = this.scene.add.image(cx, bottom + 3, ...this.piece(DUN, broken ? 'pillar1' : 'pillar0')).setOrigin(0.5, 1).setScale(K).setDepth(bottom).setTint(shade);
          this.fade(img, 9, img.displayHeight);
        } else if (c === 'Z') {
          // 요새로 가는 푸른 문
          const glow = this.glow(cx, bottom - 8, 1.7, 0.35, 1.4, 0x5ab0ff);
          if (glow) this.soft.push({ glow, seed: x });
          this.lights.push({ x: cx / K, y: bottom / K - 12, r: 120, rgb: '90,176,255' });
        } else if (c === '>') this.lights.push({ x: cx / K, y: bottom / K - 16, r: 130, rgb: this.t.rgb });
        else if (c === '^') this.lights.push({ x: cx / K, y: bottom / K - 6, r: 150, rgb: '255,236,190' });
        else if (c === 'a') this.lights.push({ x: cx / K, y: bottom / K - 16, r: 150, rgb: this.t.rgb });
      }
    }
    if (!this.map.rift) return;
    // 균열: 봉인진 둘레에 화로 넷
    for (const [x, y] of [[7, 7.6], [19, 7.6], [7, 24], [19, 24]]) this.brazier(x * TILE, y * TILE, y * TILE);
  }

  // ---------------------------------------------------------------------------
  // 바닥 그림 한 장
  // ---------------------------------------------------------------------------

  private ground(g: CanvasRenderingContext2D) {
    const { W, H, pad } = this;
    const rnd = seededRng(this.seed + 5);
    const Y = (y: number) => (y + pad.top) * PX;
    const w = W * PX;
    const full = (H + pad.top + pad.bottom) * PX;
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, full);
    const cells = (fn: (x: number, y: number) => void) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(x, y);
    };
    const spot = (cx: number, cy: number, r: number, c: string, a: number) => {
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(${c},${a})`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    const open = (x: number, y: number) => !this.solid(x, y);
    cells((x, y) => open(x, y) && this.put(g, this.rockTex, 'floor', x * PX, Y(y)));
    this.slabs(g, Y, rnd);
    for (let i = 0; i < (W * H) / 10; i++) {
      const dark = rnd() < 0.6;
      spot(rnd() * w, Y(rnd() * H), 30 + rnd() * 70, dark ? '8,6,14' : '200,200,210', dark ? 0.3 : 0.12);
    }
    // 벽 앞면
    cells((x, y) => {
      const h = this.tall(x, y);
      if (h) this.put(g, this.rockTex, open(x - 1, y) ? 'wall0' : open(x + 1, y) ? 'wall2' : 'wall1', x * PX, Y(y - h + 1), (3 - h) * PX, h * PX);
    });
    this.dye(g, w, full);
    this.litter(g, Y, rnd);
    if (this.map.rift) this.seal(g, 13.5 * PX, Y(12.5), 150);

    // 벽 둘레 그늘
    const shade = (x: number, y: number, sw: number, sh: number, a: number, dx: number, dy: number) => {
      const grad = g.createLinearGradient(dx < 0 ? x + sw : x, y, dx > 0 ? x + sw : x, dy ? y + sh : y);
      grad.addColorStop(0, `rgba(5,3,10,${a})`);
      grad.addColorStop(1, 'rgba(5,3,10,0)');
      g.fillStyle = grad;
      g.fillRect(x, y, sw, sh);
    };
    cells((x, y) => {
      if (!open(x, y)) return;
      if (this.solid(x, y - 1)) shade(x * PX, Y(y), PX, 20, 0.6, 0, 1);
      if (this.solid(x - 1, y)) shade(x * PX, Y(y), 18, PX, 0.5, 1, 0);
      if (this.solid(x + 1, y)) shade((x + 1) * PX - 18, Y(y), 18, PX, 0.5, -1, 0);
    });
    this.exits(g, Y);
    this.darkness(g, w, full);

    // 바위 윗면은 맨 나중에 (빛이 벽 너머로 번지지 않게)
    const top = document.createElement('canvas');
    top.width = w;
    top.height = full;
    const q = top.getContext('2d')!;
    drawRoof(q, this.scene, W, H, pad, (x, y) => x < 0 || x >= W || (this.solid(x, y) && !this.faces.has(`${x},${y}`)));
    this.dye(q, w, full);
    g.drawImage(top, 0, 0);
    // 바깥으로 나가는 문은 벽 턱보다 앞에 보인다
    cells((x, y) => this.at(x, y) === '^' && this.up(g, x * PX, Y(y), this.tall(x, y - 1) > 1));
  }

  /** 갈색 바위를 분위기 색으로 (투명한 곳은 그대로) */
  protected dye(g: CanvasRenderingContext2D, w: number, h: number) {
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    copy.getContext('2d')!.drawImage(g.canvas, 0, 0);
    g.save();
    g.globalCompositeOperation = 'color';
    g.fillStyle = this.t.rock;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = this.t.shade;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(copy, 0, 0);
    g.restore();
  }

  /** 방 가운데에 남은 옛 신전의 판돌 바닥 (가장자리로 갈수록 깨져 있다) */
  protected slabs(g: CanvasRenderingContext2D, Y: (y: number) => number, rnd: () => number) {
    const inner = (x: number, y: number, r: number) => {
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (this.solid(x + a, y + b)) return false;
      return true;
    };
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const r = rnd();
        if (this.solid(x, y) || !inner(x, y, 1) || r > (inner(x, y, 2) ? 0.94 : 0.5)) continue;
        const px = x * PX;
        const py = Y(y);
        const v = Math.floor(rnd() * 26);
        g.fillStyle = '#1c1820';
        g.fillRect(px, py, PX, PX);
        g.fillStyle = `rgb(${104 + v},${100 + v},${106 + v})`;
        g.fillRect(px + 1, py + 1, 30, 30);
        g.fillStyle = `rgb(${142 + v},${138 + v},${142 + v})`;
        g.fillRect(px + 1, py + 1, 30, 1);
        g.fillRect(px + 1, py + 1, 1, 30);
        g.fillStyle = `rgb(${66 + v},${62 + v},${72 + v})`;
        g.fillRect(px + 2, py + 29, 29, 2);
        g.fillRect(px + 29, py + 2, 2, 29);
        for (let i = 0; i < 9; i++) {
          g.fillStyle = rnd() < 0.6 ? 'rgba(20,16,26,.3)' : 'rgba(235,235,240,.16)';
          g.fillRect(Math.round(px + 3 + rnd() * 24), Math.round(py + 3 + rnd() * 24), 2 + Math.floor(rnd() * 3), 1);
        }
        // 깨진 귀퉁이와 금
        if (rnd() < 0.4) {
          const n = 6 + Math.floor(rnd() * 9);
          const right = rnd() < 0.5;
          const low = rnd() < 0.5;
          g.fillStyle = '#221d26';
          for (let i = 0; i < n; i++) g.fillRect(right ? px + PX - n + i : px, low ? py + PX - 1 - i : py + i, n - i, 1);
        }
        if (rnd() < 0.25) {
          let cx = px + 4 + rnd() * 10;
          g.fillStyle = '#221d26';
          for (let i = 2; i < 30; i += 2) {
            g.fillRect(Math.round(cx), py + i, 1, 2);
            cx += (rnd() - 0.4) * 3;
          }
        }
        // 드물게 빛바랜 무늬
        if (rnd() < 0.06) {
          g.strokeStyle = 'rgba(24,18,30,.55)';
          g.lineWidth = 2;
          g.strokeRect(px + 9, py + 9, 14, 14);
          g.fillStyle = 'rgba(24,18,30,.55)';
          g.fillRect(px + 14, py + 14, 4, 4);
        }
      }
    }
  }

  /** 밟을 수 있는 자국: 틈 · 뼈 · 돌순 · 이끼 */
  protected litter(g: CanvasRenderingContext2D, Y: (y: number) => number, rnd: () => number) {
    const { t } = this;
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const r = rnd();
        if (this.solid(x, y) || 'P$Z>^1'.includes(this.at(x, y))) continue;
        const px = x * PX;
        const py = Y(y);
        const jx = px + (rnd() - 0.5) * 10;
        const jy = py + (rnd() - 0.5) * 10;
        const wall = this.solid(x - 1, y) || this.solid(x + 1, y);
        if (t.key === 'moss' && r > (wall ? 0.6 : 0.93)) {
          for (let i = 0; i < 46; i++) {
            const a = rnd() * Math.PI * 2;
            const d = rnd() * 17;
            g.fillStyle = ['rgba(34,84,58,.8)', 'rgba(62,130,82,.75)', 'rgba(118,190,112,.6)'][Math.floor(rnd() * 3)];
            g.fillRect(Math.round(px + 16 + Math.cos(a) * d), Math.round(py + 16 + Math.sin(a) * d * 0.8), 2, 2);
          }
        } else if (t.crack && r > 0.955) this.crack(g, px + 6 + rnd() * 20, py + 6 + rnd() * 20, rnd, t.crack);
        else if (r < 0.02) this.put(g, MINE, 'bones', jx, jy);
        else if (r < 0.028) this.put(g, MINE, 'helm', jx, jy);
        else if (r < 0.04) this.put(g, DUN, 'skull', jx + 3, jy);
        else if (wall && r < 0.1) g.drawImage(this.spikes, 64, 256, 32, 32, Math.round(jx), Math.round(jy), 32, 32);
        else if (r < 0.36) {
          for (let i = 0; i < 3; i++) {
            const qx = Math.round(px + rnd() * 28);
            const qy = Math.round(py + rnd() * 28);
            const s = 2 + Math.floor(rnd() * 3);
            g.fillStyle = 'rgba(8,5,12,.5)';
            g.fillRect(qx, qy + s - 1, s + 1, 2);
            g.fillStyle = t.rock;
            g.fillRect(qx, qy, s, s);
            g.fillStyle = t.shade;
            g.fillRect(qx, qy, s - 1, 1);
          }
        }
      }
    }
  }

  private crack(g: CanvasRenderingContext2D, x: number, y: number, rnd: () => number, [edge, core]: [string, string]) {
    let a = rnd() * Math.PI * 2;
    const n = 14 + Math.floor(rnd() * 14);
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      pts.push([Math.round(x), Math.round(y)]);
      if (i % 4 === 3) a += (rnd() - 0.5) * 2.2;
      x += Math.cos(a) * 2;
      y += Math.sin(a) * 1.4;
    }
    const mid = (i: number) => Math.min(i, n - 1 - i) / (n / 2);
    g.fillStyle = '#120c16';
    for (const [u, v] of pts) g.fillRect(u - 1, v - 1, 4, 3);
    pts.forEach(([u, v], i) => {
      if (mid(i) < 0.25) return;
      g.fillStyle = mid(i) > 0.6 ? core : edge;
      g.fillRect(u, v, 2, 1);
    });
  }

  /** 바닥에 새긴 봉인진 */
  protected seal(g: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
    const dot = (x: number, y: number, s: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x), Math.round(y), s, s);
    };
    const line = (c: string, s: number, off: number) => {
      const ring = (r: number, gap = 0) => {
        const n = Math.ceil(r * 5);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          if (gap && Math.floor((a / (Math.PI * 2)) * gap) % 2) continue;
          dot(cx + Math.cos(a) * r + off, cy + Math.sin(a) * r + off, s, c);
        }
      };
      ring(R);
      ring(R - 14);
      ring(R * 0.42, 24);
      // 다섯 봉인: 별 모양
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
        const b = a + (Math.PI * 4) / 5;
        const r = R - 14;
        const [x1, y1, x2, y2] = [Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r];
        const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1));
        for (let i = 0; i < n; i++) dot(cx + x1 + ((x2 - x1) * i) / n + off, cy + y1 + ((y2 - y1) * i) / n + off, s, c);
      }
      // 테두리 글자
      const rnd = seededRng(5);
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        for (let i = 0; i < 5; i++) dot(cx + Math.cos(a) * (R - 7) + (rnd() - 0.5) * 8 + off, cy + Math.sin(a) * (R - 7) + (rnd() - 0.5) * 8 + off, s, c);
      }
    };
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.2);
    grad.addColorStop(0, `rgba(${this.t.rgb},.26)`);
    grad.addColorStop(1, `rgba(${this.t.rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4);
    line('rgba(14,6,26,.8)', 4, -1);
    line('#8a4ce0', 2, 0);
  }

  private exits(g: CanvasRenderingContext2D, Y: (y: number) => number) {
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const c = this.at(x, y);
        const px = x * PX;
        const py = Y(y);
        if (c === '>') this.down(g, px + 16, py + 16);
        else if (c === 'Z') this.portal(g, px, py);
      }
    }
  }

  /** 요새로 가는 푸른 문 자리 */
  protected portal(g: CanvasRenderingContext2D, px: number, py: number) {
    for (const [r, col] of [[17, 'rgba(8,14,30,.7)'], [16, '#3a80cc'], [14, 'rgba(8,14,30,.6)']] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(px + 16, py + 20, r, r * 0.6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** 더 깊은 층으로: 돌테를 두른 내려가는 계단 */
  protected down(g: CanvasRenderingContext2D, cx: number, cy: number) {
    const w = 44;
    const h = 46;
    const x = cx - w / 2;
    const y = cy - h / 2;
    g.fillStyle = 'rgba(5,3,10,.6)';
    g.fillRect(x - 3, y + 2, w + 6, h + 3);
    g.fillStyle = '#17121c';
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = this.t.shade;
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.fillRect(x, y, w, 2);
    g.fillStyle = 'rgba(10,6,16,.45)';
    g.fillRect(x, y + h - 3, w, 3);
    for (let i = 1; i < 4; i++) {
      g.fillRect(x, y + i * 12, 6, 1);
      g.fillRect(x + w - 6, y + i * 12, 6, 1);
      g.fillRect(x + i * 11, y, 1, 6);
    }
    g.fillStyle = '#050308';
    g.fillRect(x + 6, y + 6, w - 12, h - 9);
    // 위에서 아래로 내려가며 어두워지는 디딤돌
    const n = 6;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const v = Math.round(18 + 128 * k);
      const inset = Math.round((1 - k) * 5);
      const sy = y + 7 + i * 6;
      g.fillStyle = `rgb(${v},${Math.round(v * 0.96)},${Math.round(v * 1.08)})`;
      g.fillRect(x + 6 + inset, sy, w - 12 - inset * 2, 4);
      g.fillStyle = `rgba(255,255,255,${0.1 + k * 0.25})`;
      g.fillRect(x + 6 + inset, sy, w - 12 - inset * 2, 1);
    }
  }

  /** 바깥으로: 벽에 난 문과 햇빛이 드는 돌계단 (벽이 낮으면 바닥에서 올라가는 짧은 계단) */
  protected up(g: CanvasRenderingContext2D, px: number, py: number, door: boolean) {
    const x = px + 2;
    const w = 28;
    const rise = door ? 40 : 6;
    const top = py - rise;
    const stone = (sx: number, sy: number, sw: number, sh: number) => {
      g.fillStyle = '#120d18';
      g.fillRect(sx - 1, sy - 1, sw + 2, sh + 2);
      g.fillStyle = this.t.shade;
      g.fillRect(sx, sy, sw, sh);
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.fillRect(sx, sy, sw, 1);
      g.fillStyle = 'rgba(10,6,16,.35)';
      g.fillRect(sx, sy + sh - 2, sw, 2);
    };
    // 문설주는 돌을 쌓은 모양
    for (let y = top; y < py + 6; y += 9) for (const sx of [x - 6, x + w]) stone(sx, y, 6, 8);
    if (door) stone(x - 8, top - 9, w + 16, 9);
    const steps = door ? 9 : 5;
    const h = (py + PX - 4 - top) / steps;
    for (let i = 0; i < steps; i++) {
      const k = i / (steps - 1); // 0 = 맨 위(바깥)
      const mix = (a: number, b: number) => Math.round(a + (b - a) * k);
      const y = Math.round(top + i * h);
      g.fillStyle = `rgb(${mix(255, 104)},${mix(240, 98)},${mix(196, 106)})`;
      g.fillRect(x, y, w, Math.ceil(h));
      g.fillStyle = `rgba(255,252,236,${0.55 - k * 0.3})`;
      g.fillRect(x, y, w, 1);
      g.fillStyle = `rgba(30,18,26,${0.25 + k * 0.4})`;
      g.fillRect(x, Math.round(y + h) - 2, w, 2);
    }
    // 앞바닥에 떨어지는 빛
    const beam = g.createLinearGradient(0, py + PX - 4, 0, py + PX * 3);
    beam.addColorStop(0, 'rgba(255,236,190,.3)');
    beam.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x, py + PX - 4);
    g.lineTo(x + w, py + PX - 4);
    g.lineTo(x + w + 26, py + PX * 3);
    g.lineTo(x, py + PX * 3);
    g.closePath();
    g.fill();
  }

  private darkness(g: CanvasRenderingContext2D, w: number, h: number) {
    const dark = document.createElement('canvas');
    dark.width = w;
    dark.height = h;
    const q = dark.getContext('2d')!;
    const pool = (c: CanvasRenderingContext2D, l: { x: number; y: number }, r: number, stops: [number, string][]) => {
      const cy = l.y + this.pad.top * PX;
      const grad = c.createRadialGradient(l.x, cy, 0, l.x, cy, r);
      for (const [k, s] of stops) grad.addColorStop(k, s);
      c.fillStyle = grad;
      c.fillRect(l.x - r, cy - r, r * 2, r * 2);
    };
    q.fillStyle = 'rgba(6,4,14,.46)';
    q.fillRect(0, 0, w, h);
    q.globalCompositeOperation = 'destination-out';
    for (const l of this.lights) pool(q, l, l.r, [[0, 'rgba(0,0,0,.95)'], [0.5, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]);
    g.drawImage(dark, 0, 0);
    for (const l of this.lights) pool(g, l, l.r * 0.85, [[0, `rgba(${l.rgb},.15)`], [1, `rgba(${l.rgb},0)`]]);
  }

  update(time: number) {
    for (const f of this.fires) {
      const key = `${this.fireTex}${this.t.key}${Math.floor(time / 130 + f.seed) % 3}`;
      if (f.img.texture.key !== key) f.img.setTexture(key);
      f.glow?.setAlpha(0.28 + 0.05 * Math.sin(time * 0.006 + f.seed) + 0.03 * Math.sin(time * 0.019 + f.seed));
    }
    for (const s of this.soft) s.glow.setAlpha(0.22 + 0.1 * Math.sin(time * 0.0018 + s.seed));
  }
}
