/** 새 그림 느낌으로 그린 초소 지하: 굵은 도트의 돌바닥 · 벽돌벽 (무료판에 던전 그림이 없어 직접 그린다) */
import type Phaser from 'phaser';
import { TILE } from '../config';
import { seededRng } from '../systems/loot';
import { softTexture } from './cute';
import { DungeonDecor, K, PX, VOID } from './lpcDungeon';

const INK = '#0e071b';
/** 도트 하나 = 그림 2픽셀 */
const dot = (g: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = c;
  g.fillRect(x * 2, y * 2, w * 2, h * 2);
};

/** 벽돌 한 칸 (폭 16도트). 위에는 밝은 갓돌 */
function bricks(g: CanvasRenderingContext2D, x: number, y: number, h: number, seed: number) {
  const rnd = seededRng(seed);
  dot(g, '#3a3654', x, y, 16, h);
  for (let r = 0, by = y + 6; by < y + h - 1; r++, by += 6) {
    for (let bx = r % 2 ? -4 : 0; bx < 16; bx += 8) {
      const x0 = Math.max(0, bx);
      const x1 = Math.min(16, bx + 7);
      const c = rnd() < 0.2 ? ['#77719a', '#8e88b2', '#5b5680'] : ['#68628c', '#7f78a4', '#504a74'];
      const bh = Math.min(5, y + h - 1 - by);
      dot(g, c[0], x + x0, by, x1 - x0, bh);
      dot(g, c[1], x + x0, by, x1 - x0, 1);
      if (bh === 5) dot(g, c[2], x + x0, by + 4, x1 - x0, 1);
    }
  }
  dot(g, '#a9a4c8', x, y, 16, 3);
  dot(g, '#c8c4e0', x, y, 16, 1);
  dot(g, '#7b75a0', x, y + 3, 16, 2);
  dot(g, INK, x, y + 5, 16, 1);
  dot(g, INK, x, y + h - 1, 16, 1);
}

export class DungeonCute extends DungeonDecor {
  protected override get kind() {
    return '-cute';
  }

  protected override dress(img: Phaser.GameObjects.Image, atlas: string, tex: string) {
    return img.setTexture(softTexture(this.scene, atlas, tex));
  }

  protected override lowWall(x: number, bottom: number) {
    const key = `cute-old-lowwall${x % 4}`;
    if (!this.scene.textures.exists(key)) {
      const c = document.createElement('canvas');
      c.width = PX;
      c.height = 48;
      bricks(c.getContext('2d')!, 0, 0, 24, x % 4 + 3);
      this.scene.textures.addCanvas(key, c);
    }
    this.scene.add.image(x * TILE, bottom - 24, key).setOrigin(0, 0).setScale(K).setDepth(bottom);
  }

  protected override ground(g: CanvasRenderingContext2D) {
    const { W, H, pad } = this;
    const full = (H + pad.top + pad.bottom) * PX;
    const Y = (y: number) => (y + pad.top) * 16;
    g.fillStyle = VOID;
    g.fillRect(0, 0, W * PX, full);
    const cells = (fn: (x: number, y: number, rnd: () => number) => void) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(x, y, seededRng(x * 131 + y * 977 + 5));
    };
    // 바닥: 평평한 돌판에 이음새, 드문드문 금 간 돌과 이끼
    cells((x, y, rnd) => {
      if (this.solid(x, y)) return;
      const [px, py] = [x * 16, Y(y)];
      const c = rnd() < 0.24 ? '#8781a4' : '#7f799d';
      dot(g, c, px, py, 16, 16);
      dot(g, '#6b658a', px, py + 15, 16, 1);
      dot(g, '#6b658a', px + ((x + y) % 2 ? 15 : 7), py, 1, 15);
      dot(g, '#938db0', px, py, 5, 1);
      const r = rnd();
      if (r < 0.1) for (let i = 0; i < 6; i++) dot(g, '#5a5478', px + 3 + i, py + 5 + ((i * 3) % 4), 1, 2);
      else if (r < 0.17) {
        dot(g, '#5a5478', px + 4, py + 8, 4, 3);
        dot(g, '#a9a4c8', px + 4, py + 7, 4, 2);
        dot(g, '#a9a4c8', px + 10, py + 10, 2, 1);
      }
      if (r > 0.965 && !this.exit(x, y) && !'PY'.includes(this.at(x, y))) this.bones(g, px, py, rnd());
      if ((this.solid(x - 1, y) || this.solid(x + 1, y)) && rnd() < 0.3) {
        const mx = this.solid(x - 1, y) ? px : px + 10;
        for (let i = 0; i < 9; i++) dot(g, ['#1e6f50', '#33984b', '#5ac54f'][i % 3], mx + Math.floor(rnd() * 5), py + 2 + Math.floor(rnd() * 11), 2, 1);
      }
    });
    this.carpet(g, Y);
    // 벽 밑 그늘
    cells((x, y) => {
      if (this.solid(x, y)) return;
      if (this.solid(x, y - 1) && !this.exit(x, y)) dot(g, 'rgba(24,14,48,.42)', x * 16, Y(y), 16, 5);
      if (this.solid(x - 1, y)) dot(g, 'rgba(24,14,48,.3)', x * 16, Y(y), 3, 16);
    });
    this.dim(g, full);
    // 벽: 옆벽은 갓돌만, 앞면은 벽돌
    cells((x, y) => {
      if (this.at(x, y) === 'X') dot(g, VOID, x * 16, Y(y), 16, 16);
    });
    cells((x, y) => {
      if (this.at(x, y) !== 'X' || this.face(x, y)) return;
      const open = (nx: number) => nx >= 0 && nx < W && (!this.solid(nx, y) || this.face(nx, y));
      const cap = (cx: number) => {
        dot(g, INK, cx, Y(y), 6, 16);
        dot(g, '#a9a4c8', cx + 1, Y(y), 4, 16);
        dot(g, '#c8c4e0', cx + 1, Y(y), 1, 16);
        dot(g, '#7b75a0', cx + 1, Y(y) + 7, 4, 1);
        dot(g, '#7b75a0', cx + 1, Y(y) + 15, 4, 1);
      };
      if (open(x + 1)) cap(x * 16 + 10);
      if (open(x - 1)) cap(x * 16);
      if (!this.solid(x, y - 1)) {
        dot(g, INK, x * 16, Y(y), 16, 6);
        dot(g, '#a9a4c8', x * 16, Y(y) + 1, 16, 4);
        dot(g, '#c8c4e0', x * 16, Y(y) + 1, 16, 1);
        dot(g, '#7b75a0', x * 16 + 7, Y(y) + 1, 1, 4);
      }
    });
    cells((x, y) => {
      if (this.face(x, y) && this.solid(x, y - 1)) bricks(g, x * 16, Y(y) - 20, 36, x * 7 + y);
    });
    this.steps(g, Y);
  }

  /** 어둠: 횃불 둘레만 밝고 따뜻하게 */
  private dim(g: CanvasRenderingContext2D, full: number) {
    const c = document.createElement('canvas');
    c.width = this.W * PX;
    c.height = full;
    const q = c.getContext('2d')!;
    q.fillStyle = 'rgba(20,11,50,.56)';
    q.fillRect(0, 0, c.width, full);
    q.globalCompositeOperation = 'destination-out';
    const spot = (t: CanvasRenderingContext2D, r: number, stops: [number, string][]) => {
      for (const l of this.lights) {
        const cy = l.y + this.pad.top * PX;
        const grad = t.createRadialGradient(l.x, cy, 0, l.x, cy, l.r * r);
        for (const [o, s] of stops) grad.addColorStop(o, s);
        t.fillStyle = grad;
        t.fillRect(l.x - l.r * r, cy - l.r * r, l.r * r * 2, l.r * r * 2);
      }
    };
    spot(q, 1, [[0, 'rgba(0,0,0,.95)'], [0.5, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]);
    g.drawImage(c, 0, 0);
    spot(g, 0.85, [[0, 'rgba(255,160,70,.26)'], [1, 'rgba(255,160,70,0)']]);
  }

  /** 바닥에 흩어진 뼈와 해골 */
  private bones(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
    const [a, b] = ['#e8e4d8', '#a9a4b8'];
    if (r < 0.5) {
      dot(g, INK, x + 2, y + 5, 11, 4);
      dot(g, a, x + 3, y + 6, 9, 1);
      dot(g, b, x + 3, y + 7, 9, 1);
      for (const e of [2, 11]) dot(g, a, x + e, y + 5, 2, 1), dot(g, b, x + e, y + 8, 2, 1);
    } else {
      dot(g, INK, x + 5, y + 3, 7, 9);
      dot(g, INK, x + 4, y + 4, 9, 5);
      dot(g, a, x + 6, y + 4, 5, 5);
      dot(g, a, x + 5, y + 5, 7, 3);
      dot(g, b, x + 6, y + 9, 5, 2);
      dot(g, INK, x + 6, y + 6, 2, 2);
      dot(g, INK, x + 9, y + 6, 2, 2);
      for (const e of [7, 9]) dot(g, INK, x + e, y + 10, 1, 1);
    }
  }

  /** 족장의 방: 붉은 양탄자 */
  private carpet(g: CanvasRenderingContext2D, Y: (y: number) => number) {
    for (let y = 0; y < this.H; y++) {
      const x = this.map.rows[y].indexOf('C');
      if (x < 0) continue;
      const [px, py, w, h] = [(x - 2) * 16, Y(y - 3), 80, 96];
      dot(g, INK, px - 1, py - 1, w + 2, h + 2);
      dot(g, '#8a2a3e', px, py, w, h);
      dot(g, '#f0b541', px + 3, py + 3, w - 6, h - 6);
      dot(g, '#c43a4a', px + 5, py + 5, w - 10, h - 10);
      dot(g, '#d9565a', px + 5, py + 5, w - 10, 2);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) dot(g, '#a8324a', px + 12 + i * 12, py + 13 + j * 13, 6, 6);
      for (let i = 0; i < w; i += 4) for (const e of [py - 3, py + h + 1]) dot(g, '#f0b541', px + i + 1, e, 2, 2);
    }
  }

  private steps(g: CanvasRenderingContext2D, Y: (y: number) => number) {
    const xs = [...this.map.rows[0]].flatMap((c, x) => (this.map.exits[c] ? [x] : []));
    if (!xs.length) return;
    const [x, w] = [xs[0] * 16, xs.length * 16];
    const tone = ['#fff4cf', '#f4e2b8', '#dccba8', '#c2b39c', '#a79c95', '#928a94'];
    tone.forEach((c, i) => {
      dot(g, c, x, Y(-2) + i * 8, w, 8);
      dot(g, 'rgba(255,255,255,.45)', x, Y(-2) + i * 8, w, 1);
      dot(g, 'rgba(24,14,48,.35)', x, Y(-2) + i * 8 + 7, w, 1);
    });
    for (const s of [x - 6, x + w]) {
      dot(g, INK, s, Y(-2), 6, 48);
      dot(g, '#a9a4c8', s + 1, Y(-2), 4, 48);
      dot(g, '#c8c4e0', s + 1, Y(-2), 1, 48);
    }
    for (let i = 0; i < 4; i++) dot(g, 'rgba(255,236,176,.13)', x - 6 + i * 3, Y(1), w + 12 - i * 6, 58 - i * 10);
  }
}
