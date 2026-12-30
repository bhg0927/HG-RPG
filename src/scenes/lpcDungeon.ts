import Phaser from 'phaser';
import { tidy } from './cute';
import { TILE } from '../config';
import { tileAt, type MapDef } from '../data/maps';
import { DUNGEON_PROPS, type TownProp } from '../data/town';
import { settings } from '../input/controls';
import { seededRng } from '../systems/loot';

/**
 * 돌벽 던전의 새 그림 (지금은 무너진 초소 지하).
 * X 벽 · w 바닥 · P 기둥 · Y 소품을 보고 벽 앞면, 이끼, 횃불, 뼈 등을 알아서 놓는다.
 * 그림 조각은 public/assets/lpc/dungeon.png 와 town.png(벽돌 · 횃불 · 깃발 · 나무통).
 */
export const PX = 32;
export const K = TILE / PX;
const ATLAS = 'lpc-dungeon';
const TOWN = 'lpc-town';
export const VOID = '#120f19';

export function preloadDungeon(scene: Phaser.Scene) {
  scene.load.atlas(ATLAS, 'assets/lpc/dungeon.png', 'assets/lpc/dungeon.json');
}

export const DUNGEON_KEYS = [ATLAS];

export class DungeonDecor {
  protected readonly moving: { img: Phaser.GameObjects.Image; atlas: string; tex: string; frames: number; fps: number; seed: number; glow: Phaser.GameObjects.Image | null; frame?: string }[] = [];
  /** 횃불 자리 (그림 px): 바닥 그림에 빛 웅덩이를 남긴다 */
  protected readonly lights: { x: number; y: number; r: number }[] = [];
  protected readonly W: number;
  protected readonly H: number;

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly map: MapDef,
    protected readonly pad: { top: number; bottom: number },
    canvas: (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => void,
    protected readonly fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void,
  ) {
    this.H = map.rows.length;
    this.W = map.rows[0].length;
    this.walls();
    this.objects();
    const key = `lpc-ground-${map.id}${this.kind}`;
    if (!scene.textures.exists(key)) canvas(key, this.W * PX, (this.H + pad.top + pad.bottom) * PX, (g) => this.ground(g));
    scene.add.image(0, -pad.top * TILE, key).setOrigin(0, 0).setScale(K).setDepth(0);
  }

  /** 구운 바닥 이름에 붙는 말 */
  protected get kind() {
    return '';
  }
  /** 그림 하나를 입힌다 */
  protected dress(img: Phaser.GameObjects.Image, atlas: string, tex: string) {
    return img.setTexture(atlas, tex);
  }
  /** 낮은 벽의 앞면 */
  protected lowWall(x: number, bottom: number) {
    this.scene.add.image(x * TILE, bottom - 24, TOWN, 'wall').setOrigin(0, 0).setCrop(0, 0, 32, 48).setScale(K).setDepth(bottom);
  }

  protected at = (x: number, y: number) => tileAt(this.map, x, y);
  protected solid = (x: number, y: number) => {
    const c = this.map.rows[y]?.[x];
    return c === undefined || c === 'X';
  };
  protected exit = (x: number, y: number) => !!this.map.exits[this.at(x, y)];
  /** 아래가 트여서 앞면이 보이는 벽 */
  protected face = (x: number, y: number) => this.at(x, y) === 'X' && y + 1 < this.H && !this.solid(x, y + 1);

  protected put(g: CanvasRenderingContext2D, atlas: string, name: string, x: number, y: number, h?: number) {
    const f = this.scene.textures.getFrame(atlas, name);
    const ch = h ?? f.cutHeight;
    g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, ch, Math.round(x), Math.round(y), f.cutWidth, ch);
  }

  protected add(atlas: string, tex: string, cx: number, bottom: number, depth = bottom) {
    return this.dress(this.scene.add.image(cx, bottom, atlas, tex), atlas, tex).setOrigin(0.5, 1).setScale(K).setDepth(depth);
  }

  protected animate(img: Phaser.GameObjects.Image, tex: string, frames: number, fps: number, seed: number, glow?: { x: number; y: number; color: number }) {
    const g =
      glow && !settings.lowFx
        ? this.scene.add.image(glow.x, glow.y, 'glow').setTint(glow.color).setBlendMode(Phaser.BlendModes.ADD).setScale(1.7).setAlpha(0.3).setDepth(img.depth + 1)
        : null;
    this.moving.push({ img, atlas: this.scene.textures.get(ATLAS).has(`${tex}0`) ? ATLAS : TOWN, tex, frames, fps, seed, glow: g });
  }

  /** 벽 앞면: 위가 막힌 벽은 높게, 방 사이 벽은 낮게(뒤에 서면 발만 가려진다). 횃불 · 깃발 · 사슬도 건다 */
  protected walls() {
    const rnd = seededRng(this.W * 53 + this.H * 7);
    const mid = this.W / 2;
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        if (!this.face(x, y)) continue;
        const bottom = (y + 1) * TILE;
        const tall = this.solid(x, y - 1);
        const cx = x * TILE + TILE / 2;
        if (!tall) this.lowWall(x, bottom);
        const top = tall ? 0.7 : bottom + 0.1;
        // 문 · 출구에서 떨어진 정도로 자리를 정하면 좌우가 가지런하다
        const off = Math.abs(x + 0.5 - mid);
        const slot = Math.round(off * 2) / 2;
        if (slot === 3 || slot === 6) {
          const img = this.add(TOWN, 'torch0', cx, bottom - (tall ? 12 : 5), top);
          this.animate(img, 'torch', 3, 8, x * 3 + y, { x: cx, y: bottom - (tall ? 23 : 16), color: 0xff9a3c });
          this.lights.push({ x: cx / K, y: bottom / K + 14, r: 150 });
        } else if (slot === 4 && (y === 0 || this.map.rows[y].includes('3'))) {
          this.add(TOWN, 'banner', cx, bottom - (tall ? 8 : -2), top).setTint(0xb0a0a8);
        } else if (slot === 5 && rnd() < 0.75) {
          if (tall) this.add(ATLAS, 'hanging', cx, bottom - 4, top);
          else this.add(ATLAS, 'chains', cx, bottom - 3, top);
        }
        // 구석 거미줄
        if (tall && this.solid(x - 1, y + 1)) tidy(this.scene.add.image(x * TILE, bottom - 34, ATLAS, 'web-l'), false).setOrigin(0, 0).setScale(K).setDepth(0.7).setAlpha(0.75);
        if (tall && this.solid(x + 1, y + 1)) tidy(this.scene.add.image((x + 1) * TILE, bottom - 34, ATLAS, 'web-r'), false).setOrigin(1, 0).setScale(K).setDepth(0.7).setAlpha(0.75);
      }
    }
  }

  protected objects() {
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        if (this.at(x, y) !== 'P') continue;
        const broken = (x * 7 + y * 5) % 4 === 0;
        const img = this.add(ATLAS, broken ? 'pillar1' : 'pillar0', x * TILE + TILE / 2, (y + 1) * TILE + 3, (y + 1) * TILE);
        this.fade(img, 9, img.displayHeight);
      }
    }
    if (this.map.id !== 'dungeon') return;
    for (const p of DUNGEON_PROPS) this.prop(p);
  }

  protected prop(p: TownProp) {
    const cx = (p.x + (p.w ?? 1) / 2) * TILE;
    const bottom = (p.y + 1) * TILE;
    const atlas = this.scene.textures.get(ATLAS).has(p.frames ? `${p.tex}0` : p.tex) ? ATLAS : TOWN;
    const img = this.add(atlas, p.frames ? `${p.tex}0` : p.tex, cx, bottom);
    if (!p.frames) return;
    this.animate(img, p.tex, p.frames, p.fps ?? 6, p.x + p.y, p.glow ? { x: cx, y: bottom - (p.glowY ?? 8), color: p.glow } : undefined);
    if (p.glow) this.lights.push({ x: cx / K, y: bottom / K, r: 120 });
  }

  // ---------------------------------------------------------------------------
  // 바닥 그림 한 장
  // ---------------------------------------------------------------------------

  protected ground(g: CanvasRenderingContext2D) {
    const { W, H, pad } = this;
    const rnd = seededRng(W * 211 + H * 13 + this.map.id.length);
    const Y = (y: number) => (y + pad.top) * PX;
    const full = (H + pad.top + pad.bottom) * PX;
    g.fillStyle = VOID;
    g.fillRect(0, 0, W * PX, full);
    const cells = (fn: (x: number, y: number) => void) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(x, y);
    };

    // 바닥 돌 + 큰 판돌 이음새
    cells((x, y) => {
      if (this.solid(x, y)) return;
      const r = rnd();
      this.put(g, ATLAS, r < 0.05 ? 'floor1' : r < 0.1 ? `floor${2 + Math.floor(rnd() * 3)}` : 'floor0', x * PX, Y(y));
      if (rnd() < 0.5) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '255,245,230' : '10,8,24'},${0.03 + rnd() * 0.06})`;
        g.fillRect(x * PX, Y(y), PX, PX);
      }
      g.fillStyle = 'rgba(16,12,28,.42)';
      if (rnd() < 0.7) g.fillRect(x * PX, Y(y), PX, 1);
      if (rnd() < 0.7) g.fillRect(x * PX, Y(y), 1, PX);
      g.fillStyle = 'rgba(230,225,240,.07)';
      g.fillRect(x * PX, Y(y) + 1, PX, 1);
    });
    this.rug(g, Y);
    this.litter(g, Y, rnd);

    // 벽 둘레 그늘
    const shade = (x: number, y: number, w: number, h: number, a: number, dx: number, dy: number) => {
      const grad = g.createLinearGradient(dx < 0 ? x + w : x, dy < 0 ? y + h : y, dx > 0 ? x + w : x, dy > 0 ? y + h : y);
      grad.addColorStop(0, `rgba(6,4,16,${a})`);
      grad.addColorStop(1, 'rgba(6,4,16,0)');
      g.fillStyle = grad;
      g.fillRect(x, y, w, h);
    };
    cells((x, y) => {
      if (this.solid(x, y)) return;
      if (this.solid(x, y - 1) && !this.exit(x, y)) shade(x * PX, Y(y), PX, 20, 0.6, 0, 1);
      if (this.solid(x - 1, y)) shade(x * PX, Y(y), 18, PX, 0.5, 1, 0);
      if (this.solid(x + 1, y)) shade((x + 1) * PX - 18, Y(y), 18, PX, 0.5, -1, 0);
    });

    // 어둠: 횃불 둘레만 밝게
    const dark = document.createElement('canvas');
    dark.width = W * PX;
    dark.height = full;
    const q = dark.getContext('2d')!;
    q.fillStyle = 'rgba(9,7,26,.5)';
    q.fillRect(0, 0, dark.width, full);
    q.globalCompositeOperation = 'destination-out';
    for (const l of this.lights) {
      const cy = l.y + pad.top * PX;
      const grad = q.createRadialGradient(l.x, cy, 0, l.x, cy, l.r);
      grad.addColorStop(0, 'rgba(0,0,0,.95)');
      grad.addColorStop(0.5, 'rgba(0,0,0,.5)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      q.fillStyle = grad;
      q.fillRect(l.x - l.r, cy - l.r, l.r * 2, l.r * 2);
    }
    g.drawImage(dark, 0, 0);
    for (const l of this.lights) {
      const cy = l.y + pad.top * PX;
      const grad = g.createRadialGradient(l.x, cy, 0, l.x, cy, l.r * 0.8);
      grad.addColorStop(0, 'rgba(255,150,60,.2)');
      grad.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = grad;
      g.fillRect(l.x - l.r, cy - l.r, l.r * 2, l.r * 2);
    }

    // 벽: 옆벽 윗면, 아래쪽 벽 윗면, 높은 앞면
    cells((x, y) => {
      if (this.at(x, y) !== 'X') return;
      g.fillStyle = VOID;
      g.fillRect(x * PX, Y(y), PX, PX);
    });
    cells((x, y) => {
      if (this.at(x, y) !== 'X' || this.face(x, y)) return;
      if (!this.solid(x, y - 1)) this.put(g, TOWN, 'wall', x * PX, Y(y), 16);
      const open = (nx: number) => !this.solid(nx, y) || this.face(nx, y);
      if (open(x + 1) && x + 1 < W) this.put(g, TOWN, 'side', (x + 1) * PX - 12, Y(y));
      if (open(x - 1) && x > 0) this.put(g, TOWN, 'side', x * PX, Y(y));
    });
    cells((x, y) => {
      if (this.face(x, y) && this.solid(x, y - 1)) this.put(g, TOWN, 'wall', x * PX, Y(y) - 2 * PX);
    });
    this.stairs(g, Y);
  }

  /** 족장의 방: 낡은 붉은 양탄자 */
  protected rug(g: CanvasRenderingContext2D, Y: (y: number) => number) {
    for (let y = 0; y < this.H; y++) {
      const x = this.map.rows[y].indexOf('C');
      if (x < 0) continue;
      const f = this.scene.textures.getFrame(ATLAS, 'rug');
      const img = f.source.image as HTMLImageElement;
      const cols = 5;
      const rows = 6;
      const x0 = (x - 2) * PX;
      const y0 = Y(y - 3);
      g.save();
      g.globalAlpha = 0.88;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const sx = i === 0 ? 0 : i === cols - 1 ? 2 : 1;
          const sy = j === 0 ? 0 : j === rows - 1 ? 2 : 1;
          g.drawImage(img, f.cutX + sx * PX, f.cutY + sy * PX, PX, PX, x0 + i * PX, y0 + j * PX, PX, PX);
        }
      }
      g.restore();
      // 해지고 얼룩진 자국
      const rnd = seededRng(77);
      for (let i = 0; i < 70; i++) {
        g.fillStyle = i % 3 ? 'rgba(30,8,14,.3)' : 'rgba(110,104,116,.5)';
        const edge = i % 2 ? (rnd() < 0.5 ? rnd() * 10 : cols * PX - rnd() * 10) : rnd() * cols * PX;
        g.fillRect(Math.round(x0 + edge), Math.round(y0 + rnd() * rows * PX), 2 + Math.floor(rnd() * 5), 1 + Math.floor(rnd() * 3));
      }
    }
  }

  /** 이끼 · 얼룩 · 뼈 (밟을 수 있는 자국) */
  protected litter(g: CanvasRenderingContext2D, Y: (y: number) => number, rnd: () => number) {
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        if (this.solid(x, y) || this.exit(x, y) || 'PY123'.includes(this.at(x, y))) continue;
        const byWall = this.solid(x - 1, y) || this.solid(x + 1, y);
        const r = rnd();
        const jx = x * PX + (rnd() - 0.5) * 10;
        const jy = Y(y) + (rnd() - 0.5) * 10;
        if (byWall && r < 0.22) {
          g.globalAlpha = 0.8;
          this.put(g, ATLAS, 'moss', jx, jy, 32);
          g.globalAlpha = 1;
        } else if (r < 0.03) this.put(g, ATLAS, 'stain', jx, jy);
        else if (r < 0.05) this.put(g, ATLAS, 'blob', jx, jy);
        else if (r < 0.085) this.put(g, ATLAS, 'bones', jx + 4, jy + 4);
        else if (byWall && r < 0.26) this.put(g, ATLAS, 'skull', jx + 3, jy);
      }
    }
  }

  /** 위로 나가는 돌계단과 바깥 햇빛 */
  protected stairs(g: CanvasRenderingContext2D, Y: (y: number) => number) {
    const row = [...this.map.rows[0]];
    const first = row.findIndex((c) => !!this.map.exits[c]);
    if (first < 0) return;
    let last = first;
    while (this.map.exits[row[last + 1]]) last++;
    const x = first * PX;
    const w = (last - first + 1) * PX;
    const top = Y(-2);
    const n = 12;
    for (let i = 0; i < n; i++) {
      const t = 1 - i / (n - 1); // 위쪽일수록 밝다
      const c = (a: number, b: number) => Math.round(a + (b - a) * t);
      g.fillStyle = `rgb(${c(96, 236)},${c(90, 214)},${c(104, 170)})`;
      g.fillRect(x, top + i * 8, w, 8);
      g.fillStyle = `rgba(255,250,230,${0.12 + 0.3 * t})`;
      g.fillRect(x, top + i * 8, w, 2);
      g.fillStyle = `rgba(20,14,30,${0.55 - 0.3 * t})`;
      g.fillRect(x, top + i * 8 + 7, w, 1);
    }
    for (const px of [x - 12, x + w]) {
      this.put(g, TOWN, 'side', px, top);
      this.put(g, TOWN, 'side', px, top + 32);
      this.put(g, TOWN, 'side', px, top + 64);
    }
    // 방 안으로 쏟아지는 빛
    const beam = g.createLinearGradient(0, Y(0), 0, Y(6));
    beam.addColorStop(0, 'rgba(255,232,170,.42)');
    beam.addColorStop(1, 'rgba(255,232,170,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x, Y(1));
    g.lineTo(x + w, Y(1));
    g.lineTo(x + w + 50, Y(6));
    g.lineTo(x - 50, Y(6));
    g.closePath();
    g.fill();
  }

  update(time: number) {
    for (const m of this.moving) {
      const f = `${m.tex}${Math.floor((time * m.fps) / 1000 + m.seed) % m.frames}`;
      if (m.frame !== f) this.dress(m.img, m.atlas, (m.frame = f));
      m.glow?.setAlpha(0.27 + 0.06 * Math.sin(time * 0.007 + m.seed) + 0.03 * Math.sin(time * 0.021 + m.seed));
    }
  }
}
