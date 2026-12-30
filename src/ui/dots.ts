/** 코드로 찍는 작은 도트 그림 (지도 · 첫 화면). 모두 직접 그린 것이라 이 저장소에 두어도 된다 */
export type Ctx = CanvasRenderingContext2D;

export function sheet(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

/** 자리마다 늘 같은 난수 (0~1) */
export function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 부드럽게 이어지는 난수 (0~1) */
export function noise(x: number, y: number, s = 0): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s) * (1 - u) + hash(x0 + 1, y0, s) * u;
  const b = hash(x0, y0 + 1, s) * (1 - u) + hash(x0 + 1, y0 + 1, s) * u;
  return a * (1 - v) + b * v;
}

export const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 점무늬로 섞기: t 가 클수록 자주 참 */
export const dither = (x: number, y: number, t: number) => t * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;

/** 계단진 도형을 찍는 붓 (번짐 없음) */
export class Pen {
  constructor(readonly g: Ctx) {}
  r(x: number, y: number, w: number, h: number, c: string) {
    this.g.fillStyle = c;
    this.g.fillRect(Math.round(x), Math.round(y), w, h);
    return this;
  }
  disc(cx: number, cy: number, rx: number, ry: number, c: string) {
    this.g.fillStyle = c;
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)));
      this.g.fillRect(Math.round(cx - w), y, w * 2 + 1, 1);
    }
    return this;
  }
  /** 꼭대기 (x, y) 에서 아래로 벌어지는 산. 오른쪽은 그늘 */
  hill(x: number, y: number, h: number, half: number, c: string, shade: string, seed = 0, top = 0) {
    for (let i = 0; i < h; i++) {
      const w = top + ((half - top) * i) / h;
      const l = Math.round(x - w - hash(i >> 1, seed) * 1.4);
      const r = Math.round(x + w + hash(i >> 1, seed + 5) * 1.4);
      const m = Math.round(x + (hash(i >> 1, seed + 9) - 0.3) * 3 + i * 0.12);
      this.r(l, y + i, Math.max(1, m - l), 1, c);
      this.r(m, y + i, Math.max(1, r - m + 1), 1, shade);
    }
    return this;
  }
}

/** 그린 것 둘레에 짙은 테를 두른 그림 */
export function sprite(w: number, h: number, ink: string, draw: (p: Pen) => void): HTMLCanvasElement {
  const [c, g] = sheet(w, h);
  draw(new Pen(g));
  const d = g.getImageData(0, 0, w, h).data;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  g.fillStyle = ink;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.fillRect(x, y, 1, 1);
  return c;
}

/** 글자로 적은 그림 */
export function letters(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  const [c, g] = sheet(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (!pal[ch]) return;
    g.fillStyle = pal[ch];
    g.fillRect(x, y, 1, 1);
  }));
  return c;
}

export const roundTree = (r: number, dark: string, mid: string, lite: string, ink: string) =>
  sprite(r * 2 + 5, r * 2 + 6, ink, (p) => {
    const c = r + 2;
    p.r(c - 1, r * 2, 2, 4, '#7a4a2c').disc(c, r + 1, r, r, dark).disc(c, r, r - 0.6, r - 1, mid).disc(c - r * 0.3, r - r * 0.35, r * 0.45, r * 0.4, lite);
  });

export const pine = (h: number, dark: string, mid: string, ink: string) =>
  sprite(Math.round(h * 0.8) + 4, h + 4, ink, (p) => {
    const c = Math.round(h * 0.4) + 1;
    p.r(c, h - 1, 2, 3, '#6a4028');
    for (let i = 0; i < h - 1; i++) {
      const w = Math.max(0, Math.round(((i % (h / 2.4)) * 0.45 + i * 0.22)));
      p.r(c - w, 1 + i, w * 2 + 2, 1, dark).r(c - w, 1 + i, w + 1, 1, mid);
    }
  });
