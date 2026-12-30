/** 새 그림 느낌의 시련의 굴 · 봉인의 균열: 둥근 돌벽과 옛 신전 바닥을 굵은 도트로 그리고 깊이마다 색을 바꾼다 */
import type { MapDef } from '../data/maps';
import { softTexture } from './cute';
import { DeepDecor, deepTheme, type Theme } from './lpcDeep';
import { drawBones } from './lpcDungeonCute';
import { mineTex } from './lpcMineCute';
import { crack, flame } from './lpcVolcanoCute';

type G = CanvasRenderingContext2D;
type Rnd = () => number;

const INK = '#0e071b';

/** 도트 하나 = 그림 2픽셀 */
const dot = (g: G, c: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x) * 2, Math.round(y) * 2, w * 2, h * 2);
};

interface Look {
  /** 바위 색 · 밝기 */
  rock: string;
  shade: string;
  /** 불꽃: 바깥 → 가운데 */
  fire: readonly string[];
  /** 돌: 밝은 · 중간 · 어두운 */
  stone: readonly [string, string, string];
  gem: number;
}
const LOOKS: Record<string, Look> = {
  moss: { rock: '#5c8a72', shade: '#d0dcd2', fire: ['#0e4a44', '#1a7f72', '#34c49a', '#8cf0bc', '#eafff0'], stone: ['#b4c4b0', '#83987f', '#566a5c'], gem: 0xa8ffd8 },
  crystal: { rock: '#5c74a4', shade: '#b6c0d8', fire: ['#143a86', '#2a62c8', '#4aa4f4', '#a0dcff', '#f0fcff'], stone: ['#b0c0e0', '#7e90ba', '#525f8c'], gem: 0xffffff },
  ember: { rock: '#a86a58', shade: '#dcc8c0', fire: ['#8e2430', '#d6482a', '#f6882c', '#ffca54', '#fff4be'], stone: ['#d4b0a0', '#a07c74', '#6c4e52'], gem: 0xffb890 },
  abyss: { rock: '#75609c', shade: '#a99dbc', fire: ['#42148a', '#6e2cc4', '#a45cf0', '#dcaeff', '#fbf0ff'], stone: ['#c4b0dc', '#9078b0', '#5e4a80'], gem: 0xe4b0ff },
};

/** 색 불꽃 화로 (네 분위기 × 세 장면) */
export function makeCuteBraziers(canvas: (key: string, w: number, h: number, draw: (g: G) => void) => unknown) {
  for (const [key, { fire, stone }] of Object.entries(LOOKS)) {
    for (const f of [0, 1, 2]) {
      canvas(`cute-brazier-${key}${f}`, 28, 52, (g) => {
        // 돌기둥 받침과 넓은 그릇
        dot(g, INK, 3, 22, 8, 4);
        dot(g, stone[1], 4, 22, 6, 3);
        dot(g, stone[2], 4, 24, 6, 1);
        dot(g, INK, 4, 17, 6, 5);
        dot(g, stone[1], 5, 17, 4, 5);
        dot(g, stone[0], 5, 17, 1, 5);
        dot(g, INK, 1, 12, 12, 5);
        dot(g, INK, 2, 17, 10, 1);
        dot(g, stone[1], 2, 13, 10, 3);
        dot(g, stone[0], 2, 13, 10, 1);
        dot(g, stone[2], 3, 16, 8, 1);
        dot(g, fire[1], 3, 12, 8, 1);
        flame(g, 6.5, 12, 9 - (f === 1 ? 1 : 0), 12, f * 2.1, fire);
      });
    }
  }
}

export class DeepCute extends DeepDecor {
  protected override theme(map: MapDef): Theme {
    const t = deepTheme(map);
    const { rock, shade, gem } = LOOKS[t.key];
    return { ...t, rock, shade, gem };
  }

  protected override get rockTex() {
    return mineTex(this.scene);
  }

  protected override get fireTex() {
    return 'cute-brazier-';
  }

  protected override piece(atlas: string, frame: string): [string, string?] {
    return atlas === 'lpc-mine' ? [mineTex(this.scene), frame] : [softTexture(this.scene, atlas, frame)];
  }

  private get stone() {
    return LOOKS[this.t.key].stone;
  }

  /** 옛 신전 바닥: 이가 맞는 판돌. 가장자리로 갈수록 빠져 있다 (색은 나중에 dye 가 입힌다) */
  protected override slabs(g: G, Y: (y: number) => number, rnd: Rnd) {
    const inner = (x: number, y: number, r: number) => {
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (this.solid(x + a, y + b)) return false;
      return true;
    };
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const r = rnd();
        if (this.solid(x, y) || !inner(x, y, 1) || r > (inner(x, y, 2) ? 0.94 : 0.5)) continue;
        const [dx, dy] = [x * 16, Y(y) / 2];
        const [lit, mid, low] = rnd() < 0.3 ? ['#c2b8bc', '#a89ea6', '#847a88'] : ['#b4aab0', '#9a9098', '#7a707e'];
        dot(g, '#5c505e', dx, dy, 16, 16);
        dot(g, mid, dx, dy, 15, 15);
        dot(g, lit, dx, dy, 15, 1);
        dot(g, lit, dx, dy, 1, 14);
        dot(g, low, dx + 1, dy + 14, 14, 1);
        for (const [a, b] of [[0, 0], [14, 0], [0, 14], [14, 14]]) dot(g, '#5c505e', dx + a, dy + b);
        const k = rnd();
        if (k < 0.16) {
          // 금
          let cx = dx + 4 + Math.floor(rnd() * 6);
          for (let i = 1; i < 13; i += 2) {
            dot(g, '#5c505e', cx, dy + i, 1, 2);
            cx += Math.floor(rnd() * 3) - 1;
          }
        } else if (k < 0.3) {
          // 깨진 귀퉁이
          const n = 4 + Math.floor(rnd() * 3);
          const right = rnd() < 0.5;
          for (let i = 0; i < n; i++) dot(g, '#5c505e', right ? dx + 15 - n + i : dx, dy + 14 - i, n - i, 1);
        } else if (k < 0.36) {
          // 빛바랜 무늬
          dot(g, low, dx + 4, dy + 4, 7, 7);
          dot(g, mid, dx + 5, dy + 5, 5, 5);
          dot(g, low, dx + 7, dy + 7, 1, 1);
        } else for (let i = 0; i < 2; i++) dot(g, rnd() < 0.5 ? low : lit, dx + 2 + rnd() * 10, dy + 2 + rnd() * 10, 2, 1);
      }
    }
  }

  protected override litter(g: G, Y: (y: number) => number, rnd: Rnd) {
    const { t } = this;
    const [lit, mid, low] = this.stone;
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const r = rnd();
        if (this.solid(x, y) || 'P$Z>^1'.includes(this.at(x, y))) continue;
        const [dx, dy] = [x * 16, Y(y) / 2];
        const wall = this.solid(x - 1, y) || this.solid(x + 1, y);
        if (t.key === 'moss' && r > (wall ? 0.6 : 0.94)) this.moss(g, dx + 8, dy + 8, rnd);
        else if (t.crack && r > 0.955) crack(g, dx * 2 + 6 + rnd() * 20, dy * 2 + 6 + rnd() * 20, rnd, ...t.crack);
        else if (t.key === 'crystal' && r > (wall ? 0.9 : 0.985)) {
          // 바닥에서 돋은 작은 수정
          for (const [a, h] of [[3, 4], [6, 7], [9, 3]]) {
            dot(g, INK, dx + a - 1, dy + 12 - h, 4, h + 1);
            dot(g, '#4a8ae0', dx + a, dy + 12 - h, 2, h);
            dot(g, '#a8e0ff', dx + a, dy + 12 - h, 1, h - 1);
          }
        } else if (r < 0.028) drawBones(g, dx, dy, rnd());
        else if (wall && r < 0.1) {
          // 돌순
          const [cx, h] = [dx + 5 + Math.floor(rnd() * 6), 6 + Math.floor(rnd() * 4)];
          dot(g, 'rgba(14,7,27,.4)', cx - 4, dy + 13, 10, 2);
          for (let i = 0; i < h; i++) {
            const w = Math.max(0, Math.round((1 - i / h) * 3));
            dot(g, INK, cx - w - 1, dy + 13 - i, w * 2 + 3, 1);
            dot(g, mid, cx - w, dy + 13 - i, w * 2 + 1, 1);
            dot(g, lit, cx - w, dy + 13 - i, Math.max(1, w), 1);
          }
        } else if (r < 0.26) {
          for (let i = 0; i < 2; i++) {
            const [qx, qy, s] = [dx + rnd() * 13, dy + rnd() * 13, 1 + Math.floor(rnd() * 2)];
            dot(g, 'rgba(14,7,27,.4)', qx, qy + s, s + 1, 1);
            dot(g, i ? low : mid, qx, qy, s + 1, s);
            dot(g, lit, qx, qy, s, 1);
          }
        }
      }
    }
  }

  /** 이끼 덩이: 둥근 잎 뭉치 */
  private moss(g: G, cx: number, cy: number, rnd: Rnd) {
    for (let i = 0; i < 5; i++) {
      const a = rnd() * Math.PI * 2;
      const [x, y, s] = [Math.round(cx + Math.cos(a) * 5), Math.round(cy + Math.sin(a) * 4), 2 + Math.floor(rnd() * 2)];
      dot(g, '#1e6f50', x - s, y - s + 1, s * 2 + 1, s * 2);
      dot(g, '#1e6f50', x - s - 1, y - s + 2, s * 2 + 3, s * 2 - 2);
      dot(g, '#33984b', x - s, y - s + 1, s * 2, s * 2 - 2);
      dot(g, '#5ac54f', x - s + 1, y - s + 1, s, 1);
    }
    if (rnd() < 0.3) dot(g, '#fff4be', cx + rnd() * 4, cy - 2, 1, 1);
  }

  /** 바닥에 새긴 봉인진 */
  protected override seal(g: G, cx: number, cy: number, R: number) {
    const lit: [number, number][] = [];
    const [x0, y0, r0] = [cx / 2, cy / 2, R / 2];
    const ring = (r: number, gap = 0) => {
      const n = Math.ceil(r * 7);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        if (!gap || Math.floor((i / n) * gap) % 2) lit.push([Math.round(x0 + Math.cos(a) * r), Math.round(y0 + Math.sin(a) * r)]);
      }
    };
    ring(r0);
    ring(r0 - 8);
    ring(r0 * 0.4, 24);
    const p = (k: number) => [x0 + Math.cos(-Math.PI / 2 + (k * Math.PI * 2) / 5) * (r0 - 8), y0 + Math.sin(-Math.PI / 2 + (k * Math.PI * 2) / 5) * (r0 - 8)];
    for (let k = 0; k < 5; k++) {
      const [[x1, y1], [x2, y2]] = [p(k), p(k + 2)];
      const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1));
      for (let i = 0; i < n; i++) lit.push([Math.round(x1 + ((x2 - x1) * i) / n), Math.round(y1 + ((y2 - y1) * i) / n)]);
    }
    // 두 테 사이의 글자
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      const [x, y] = [Math.round(x0 + Math.cos(a) * (r0 - 4)), Math.round(y0 + Math.sin(a) * (r0 - 4))];
      for (const [i, j] of [[0, -1], [0, 0], [0, 1], [k % 2 ? 1 : -1, k % 3 - 1]]) lit.push([x + i, y + j]);
    }
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.2);
    grad.addColorStop(0, `rgba(${this.t.rgb},.26)`);
    grad.addColorStop(1, `rgba(${this.t.rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4);
    for (const [x, y] of lit) dot(g, '#33204e', x - 1, y - 1, 3, 3);
    for (const [x, y] of lit) dot(g, '#dcaeff', x, y);
  }

  /** 요새로 가는 푸른 문 자리 */
  protected override portal(g: G, px: number, py: number) {
    const [cx, cy] = [px / 2 + 8, py / 2 + 10];
    for (const [c, rx, ry] of [[INK, 10, 6], ['#8ad8ff', 9, 5], ['#3a80cc', 8, 4], ['#1c3a78', 6, 3]] as const) {
      for (let y = -ry; y <= ry; y++) {
        const w = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.5)) ** 2));
        dot(g, c, cx - w, cy + y, w * 2, 1);
      }
    }
  }

  /** 돌 하나 (도트) */
  private block(g: G, x: number, y: number, w: number, h: number) {
    const [lit, mid, low] = this.stone;
    dot(g, INK, x - 1, y - 1, w + 2, h + 2);
    dot(g, mid, x, y, w, h);
    dot(g, lit, x, y, w, 1);
    dot(g, lit, x, y, 1, h - 1);
    dot(g, low, x, y + h - 1, w, 1);
  }

  /** 더 깊은 층으로: 돌테를 두른 내려가는 계단 */
  protected override down(g: G, px: number, py: number) {
    const [x, y] = [px / 2 - 12, py / 2 - 12];
    dot(g, 'rgba(14,7,27,.45)', x - 2, y + 2, 28, 26);
    for (let i = 0; i < 4; i++) {
      this.block(g, x + i * 6, y, 5, 4);
      this.block(g, x, y + i * 6, 4, 5);
      this.block(g, x + 19, y + i * 6, 4, 5);
    }
    dot(g, INK, x + 4, y + 4, 15, 20);
    const [lit, mid, low] = this.stone;
    for (let i = 0; i < 5; i++) {
      const cut = Math.max(0, 3 - i);
      dot(g, i > 2 ? mid : low, x + 5 + cut, y + 6 + i * 4, 13 - cut * 2, 2);
      dot(g, i > 2 ? lit : i ? mid : low, x + 5 + cut, y + 6 + i * 4, 13 - cut * 2, 1);
    }
  }

  /** 바깥으로: 햇빛이 드는 돌계단과 문설주 */
  protected override up(g: G, px: number, py: number, door: boolean) {
    const [x, by] = [px / 2 + 1, py / 2 + 15];
    const steps = door ? 8 : 4;
    const top = by - steps * 4;
    for (let y = top; y < by - 6; y += 6) for (const sx of [x - 4, x + 14]) this.block(g, sx, y, 4, 5);
    if (door) this.block(g, x - 5, top - 5, 24, 4);
    const tone = ['#fff4cf', '#f4e2b8', '#dccba8', '#c2b39c', '#a79c95', '#928a94', '#847c8c', '#786f84'];
    for (let i = 0; i < steps; i++) {
      dot(g, tone[door ? i : i * 2], x, top + i * 4, 14, 4);
      dot(g, 'rgba(255,255,255,.4)', x, top + i * 4, 14, 1);
      dot(g, 'rgba(24,14,48,.4)', x, top + i * 4 + 3, 14, 1);
    }
    for (let i = 0; i < 3; i++) dot(g, 'rgba(255,236,176,.12)', x - 3 + i * 2, by, 20 - i * 4, 26 - i * 7);
  }
}
