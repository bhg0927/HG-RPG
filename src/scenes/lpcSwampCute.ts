/** 새 그림으로 그린 안개 늪과 히드라의 둥지: 탁한 물, 널빤지 다리, 독 웅덩이, 연잎과 갈대, 도깨비불 */
import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID } from '../data/maps';
import { settings } from '../input/controls';
import { softTexture } from './cute';
import { drawBones } from './lpcDungeonCute';
import { type Chunk, CHUNK, CPX, type Each, K, type Keep, PX, stamp } from './lpcOpen';
import { OpenForestCute } from './lpcOpenForestCute';
import { SwampDecor } from './lpcSwamp';

const INK = '#0e071b';
const WOOD = [['#b98a5c', '#8c6246'], ['#a87a52', '#7c553f'], ['#c69a68', '#94694a']];

export class SwampCute extends OpenForestCute {
  protected override readonly look = { pine: [0xb8bc98, 0xa8b08e, 0xc4c4a0], leaf: [0xb4b080, 0xa4a478], rock: 0xc0c4b0, old: 0xc4c8ac, prop: 0xd4d6be, dead: [0.26, 0.4], pineRate: 0.4 };
  protected readonly mire = new SwampDecor(this.scene, this.map, (x, y) => this.at(x, y));
  private readonly wisps = new Map<Phaser.GameObjects.Image, { x: number; y: number; seed: number }>();

  /** 풀은 누렇게, 물은 탁하게, 길은 젖은 진흙으로 */
  protected override tileSheet() {
    const img = super.tileSheet() as HTMLImageElement;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height);
    const d = px.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, a, b] = [d[i], d[i + 1], d[i + 2]];
      if (!d[i + 3] || r + a + b < 90) continue;
      if (b > r * 1.6 && b > a * 1.2) [d[i], d[i + 1], d[i + 2]] = [30 + a * 0.24, 34 + a * 0.52, 46 + a * 0.3];
      else if (a > r) [d[i], d[i + 1], d[i + 2]] = [r * 1.05 + 22, a * 0.84 + 4, b * 0.8];
      else [d[i], d[i + 1], d[i + 2]] = [r * 0.62, a * 0.64, b * 0.72];
    }
    g.putImageData(px, 0, 0);
    return c;
  }

  /** 마녀의 오두막은 요새의 집과 다르게 */
  protected override propLook(atlas: string, frame: string) {
    return super.propLook(atlas, frame === 'house-d' && this.scene.textures.get('cute-props').has('house-witch') ? 'house-witch' : frame);
  }

  protected override mud(x: number, y: number) {
    return this.mire.mud(x, y);
  }

  protected override air() {
    for (let i = 0; i < 5; i++) this.drift.push({ img: this.scene.add.image(0, 0, 'lpc-mist').setTint(0xdce8c4).setScale(1.5 + (i % 3) * 0.35, 0.85).setAlpha(0.3).setDepth(8450), x: i * 190, y: i * 165, vx: 0.004 });
  }

  /** 널빤지 다리 (도트 하나 = 그림 2픽셀). 옆으로 긴 다리는 널을 세로로 깐다 */
  protected override bridges(g: CanvasRenderingContext2D, each: Each) {
    const is = (x: number, y: number) => this.at(x, y) === '=';
    const wet = (x: number, y: number) => this.at(x, y) === '~';
    const dot = (c: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = c;
      g.fillRect(x, y, w * 2, h * 2);
    };
    const run = (x: number, y: number, dx: number, dy: number) => {
      let n = 0;
      while (n < 9 && is(x + dx * (n + 1), y + dy * (n + 1))) n++;
      return n;
    };
    each(1, (x, y, dx, dy) => {
      if (!is(x, y) || !wet(x, y + 1)) return;
      dot('rgba(14,20,30,.4)', dx, dy + PX, 16, 4);
      dot(INK, dx + 4, dy + PX - 2, 4, 6);
      dot('#7c553f', dx + 6, dy + PX - 2, 2, 5);
    });
    each(0, (x, y, dx, dy) => {
      if (!is(x, y)) return;
      const rnd = this.rng(x, y, 10);
      const flat = run(x, y, 1, 0) + run(x, y, -1, 0) >= run(x, y, 0, 1) + run(x, y, 0, -1);
      // (u, v): u 는 널의 폭 방향, v 는 널의 길이 방향
      const box = (c: string, u: number, v: number, w: number, h: number) => (flat ? dot(c, dx + u * 2, dy + v * 2, w, h) : dot(c, dx + v * 2, dy + u * 2, h, w));
      const a = flat ? wet(x, y - 1) : wet(x - 1, y);
      const b = flat ? wet(x, y + 1) : wet(x + 1, y);
      for (let i = 0; i < 3; i++) {
        const [u, w] = [[0, 5], [5, 6], [11, 5]][i];
        const [lit, low] = WOOD[Math.floor(rnd() * 3)];
        const top = a ? Math.floor(rnd() * 2) : 0;
        const end = 16 - (b ? Math.floor(rnd() * 2) : 0);
        box(INK, u, top, w, end - top);
        const [v0, v1] = [top + (a ? 1 : 0), end - (b ? 1 : 0)];
        box(low, u, v0, w - 1, v1 - v0);
        box(lit, u, v0, w - 2, v1 - v0);
        box(low, u + 1, 4 + Math.floor(rnd() * 5), 1, 3);
        if (a) box('#5c4038', u + 1, 2, 1, 1);
        if (b) box('#5c4038', u + 1, 13, 1, 1);
        if (rnd() < 0.22) box('#6f8f4a', u, rnd() < 0.5 ? v0 : v1 - 3, w - 1, 2);
      }
    });
  }

  /** 연잎 · 개구리밥 */
  protected override lilies(g: CanvasRenderingContext2D, X: number, Y: number) {
    for (let y = Y - 1; y <= Y + CHUNK; y++) {
      for (let x = X - 1; x <= X + CHUNK; x++) {
        const r = this.rng(x, y, 5);
        if (this.at(x, y) !== '~') continue;
        const k = r();
        const [cx, cy] = [(x - X) * PX + 16 + (r() - 0.5) * 12, (y - Y) * PX + 16 + (r() - 0.5) * 12];
        if (k < 0.13) this.pic(g, r() < 0.5 ? 'lily0' : 'lily1', cx, cy + 12);
        else if (k < 0.26) {
          for (let i = 0; i < 9; i++) {
            g.fillStyle = ['#8aa24e', '#a2b85c', '#6e8a48'][Math.floor(r() * 3)];
            g.fillRect(Math.round(cx / 2 + (r() + r() - 1) * 10) * 2, Math.round(cy / 2 + (r() + r() - 1) * 6) * 2, 4, 2);
          }
        }
      }
    }
  }
  private pic(g: CanvasRenderingContext2D, frame: string, cx: number, bottom: number) {
    const img = this.scene.textures.get(softTexture(this.scene, 'lpc-forest', frame)).getSourceImage() as HTMLCanvasElement;
    g.drawImage(img, Math.round((cx - img.width / 2) / 2) * 2, Math.round((bottom - img.height) / 2) * 2);
  }

  /** 흐린 초록빛으로 조금 가라앉히고, 독 웅덩이는 눈에 띄게 그 위에 */
  protected override night(g: CanvasRenderingContext2D, _X: number, _Y: number, each: Each) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#ccd2ba';
    g.fillRect(0, 0, CPX, CPX);
    g.restore();
    each(2, (x, y, dx, dy) => {
      if (this.at(x, y) !== '%') return;
      g.drawImage(this.toxic, dx - 28, dy - 28);
      this.puddle(g, dx / 2 + 8, dy / 2 + 8, this.rng(x, y, 11));
    });
  }
  private readonly toxic = stamp(44, [[0, 'rgba(190,240,90,0.34)'], [1, 'rgba(190,240,90,0)']]);

  /** 독 웅덩이 (도트 좌표) */
  private puddle(g: CanvasRenderingContext2D, cx: number, cy: number, r: () => number) {
    const dot = (c: string, x: number, y: number, w = 1, h = 1) => {
      g.fillStyle = c;
      g.fillRect(Math.round(cx + x) * 2, Math.round(cy + y) * 2, w * 2, h * 2);
    };
    const [p, q] = [r() * 6.28, r() * 6.28];
    for (let y = -7; y <= 7; y++) {
      for (let x = -9; x <= 9; x++) {
        const a = Math.atan2(y / 5.6, x / 7.8);
        const d = Math.hypot(x / 7.8, y / 5.6) / (1 + 0.1 * Math.sin(a * 3 + p) + 0.06 * Math.sin(a * 5 + q));
        if (d <= 1) dot(d > 0.86 ? '#26351a' : d > 0.7 && y > 0 ? '#b8e05a' : d > 0.7 ? '#5c8226' : d > 0.42 ? '#7fae34' : '#98c93e', x, y);
      }
    }
    for (let i = 0; i < 3; i++) {
      const [x, y] = [(r() - 0.5) * 8, (r() - 0.5) * 5];
      dot('#5c8226', x, y, 2, 2);
      dot('#dcf58e', x, y);
    }
  }

  protected override stand(chunk: Chunk, add: Keep) {
    super.stand(chunk, add);
    const { scene, H } = this;
    const old = (x: number, y: number, frame: string, depth = y) => add(scene.add.image(x, y, softTexture(scene, 'lpc-forest', frame)).setOrigin(0.5, 1).setScale(K).setDepth(depth).setTint(this.look.old));
    for (let y = Math.max(0, chunk.cy * CHUNK); y < Math.min(H, (chunk.cy + 1) * CHUNK); y++) {
      for (let x = chunk.cx * CHUNK; x < (chunk.cx + 1) * CHUNK; x++) {
        const c = this.at(x, y);
        const [cx, by] = [x * TILE + 8, (y + 1) * TILE];
        const r = this.rng(x, y, 12);
        if (c === '%') this.bubble(add, x, y, r);
        if (c === '~') {
          if (r() < 0.05 && y > 3 && [1, 2, 3].every((up) => this.isWater(x, y - up)) && !this.nearCliff(x, y)) {
            // 물속에 선 마른 나무 (뒤로 네 칸이 물이라 길을 가리지 않는다)
            add(scene.add.ellipse(cx, by - 1, 15, 5, 0xc4d8a8, 0.28).setDepth(0.6));
            const t = old(cx, by, ['dead1', 'dead3', 'dead4'][Math.floor(r() * 3)]).setFlipX(r() < 0.5);
            chunk.trees.push({ img: t, cx, half: 20, tall: 60 });
          } else if (!settings.lowFx && r() < 0.012) {
            const img = add(scene.add.image(cx, by, 'glow').setTint(0xa8ff8a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75).setDepth(by + 12));
            this.wisps.set(img, { x: cx, y: by - TILE, seed: r() * 9 });
            img.once('destroy', () => this.wisps.delete(img));
          }
        } else if (!SOLID.has(c) && !'%=:'.includes(c) && !this.map.exits[c]) {
          const bank = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.at(x + a, y + b) === '~');
          if (bank && r() < 0.3) old(cx + (r() - 0.5) * 8, by - 1, r() < 0.5 ? 'reed0' : 'reed1');
        }
      }
    }
  }

  private bubble(add: Keep, x: number, y: number, r: () => number) {
    if (settings.lowFx || r() > 0.5) return;
    const bub = add(this.scene.add.rectangle(x * TILE + 8, y * TILE + 9, 2, 2, 0xdcf58e).setStrokeStyle(0.5, 0x5c8226, 1).setDepth(1.4).setScale(0));
    const again = () => bub.setPosition(x * TILE + 4 + Math.random() * 8, y * TILE + 6 + Math.random() * 5).setAlpha(0.9);
    const tw = this.scene.tweens.add({ targets: bub, scale: 1.3, alpha: { from: 0.9, to: 0 }, duration: 900, delay: r() * 1600, repeat: -1, repeatDelay: 500 + r() * 1100, onRepeat: again });
    bub.once('destroy', () => tw.remove());
  }

  protected override lively(time: number) {
    super.lively(time);
    for (const [img, w] of this.wisps) {
      const t = time * 0.0005 + w.seed;
      img.setPosition(w.x + Math.sin(t * 1.7) * 14, w.y - 4 + Math.sin(t * 2.9) * 5).setAlpha(0.4 + 0.3 * Math.sin(t * 5));
    }
  }
}

/** 히드라의 둥지: 진흙 웅덩이 한가운데에 흐린 빛이 고이고 뼈가 흩어져 있다 */
export class LairCute extends SwampCute {
  private readonly pool = stamp(128, [[0, 'rgba(222,244,170,0.2)'], [0.6, 'rgba(222,244,170,0.1)'], [1, 'rgba(222,244,170,0)']]);

  /** 가운데 진흙 바닥. 독 웅덩이 칸도 함께 덮어 둘레에 풀 테두리가 생기지 않게 */
  protected override mud(x: number, y: number) {
    return !SOLID.has(this.at(x, y)) && Math.hypot((x - 12.5) / 7, (y - 10) / 6) < 1.04;
  }

  protected override night(g: CanvasRenderingContext2D, X: number, Y: number, each: Each) {
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < this.W && y < this.H && !SOLID.has(this.at(x, y)) && this.at(x, y) !== '%';
    each(0, (x, y, dx, dy) => {
      const r = this.rng(x, y, 31);
      if (free(x, y) && free(x, y + 1) && r() < 0.05) drawBones(g, dx / 2, dy / 2, r());
    });
    super.night(g, X, Y, each);
    const [cx, cy] = [(this.W / 2 - X) * PX, (10 - Y) * PX];
    g.drawImage(this.pool, cx - 320, cy - 230, 640, 460);
  }
}
