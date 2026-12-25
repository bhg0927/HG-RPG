/**
 * 전투 효과 그림: 여러 장짜리 도트 애니메이션을 코드로 그린다 (새 그림과 같은 2배 해상도 → 0.5배로 띄운다).
 * 모양(어디가 얼마나 밝은가)은 한 번만 계산하고, 색판만 바꿔 무기 · 속성별로 쓴다.
 */
import Phaser from 'phaser';

type RGBA = [number, number, number, number];
/** 어두운 가장자리 → 밝은 가운데 */
const PAL = {
  steel: [[70, 110, 170, 110], [130, 180, 230, 200], [200, 228, 250, 240], [255, 255, 255, 255]],
  gold: [[190, 110, 30, 120], [240, 180, 70, 210], [255, 230, 140, 245], [255, 255, 240, 255]],
  blood: [[110, 16, 24, 130], [190, 40, 44, 215], [255, 120, 100, 245], [255, 236, 220, 255]],
  earth: [[74, 48, 28, 130], [140, 96, 56, 215], [214, 164, 100, 240], [255, 232, 180, 255]],
  fire: [[110, 24, 14, 150], [206, 62, 20, 225], [255, 146, 40, 245], [255, 226, 120, 255], [255, 255, 236, 255]],
  poison: [[24, 60, 30, 150], [54, 128, 46, 220], [130, 206, 66, 240], [214, 255, 140, 255]],
  arcane: [[38, 44, 130, 130], [80, 110, 226, 215], [150, 196, 255, 245], [244, 252, 255, 255]],
  violet: [[56, 24, 110, 140], [120, 66, 214, 220], [190, 146, 255, 245], [250, 240, 255, 255]],
  ice: [[40, 92, 150, 120], [96, 172, 226, 210], [176, 228, 250, 240], [255, 255, 255, 255]],
} satisfies Record<string, RGBA[]>;
export type FxPal = keyof typeof PAL;

/** 0 = 비어 있음, 0~1 = 가장자리~가운데. x, y 는 -1~1, t 는 0~1 */
type Field = (x: number, y: number, t: number) => number;

const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
/** 부드러운 얼룩 (0~1) */
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * u;
  const b = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * u;
  return a + (b - a) * v;
}
const out = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** 초승달 베기: 칼끝이 앞서가고 꼬리가 뒤따라 사라진다 */
const sweep = (half: number, thick: number): Field => (x, y, t) => {
  const r = Math.hypot(x, y);
  if (r > 0.97 || r < 0.97 - thick) return 0;
  const head = -half + 2 * half * out(t * 1.7 + 0.25);
  const tail = -half + 2 * half * out(t * 1.1 - 0.32);
  let a = Math.atan2(y, x);
  if (half > Math.PI * 0.9) while (a < -half) a += Math.PI * 2;
  if (a > head || a < tail || head - tail < 0.02) return 0;
  const u = (a - tail) / (head - tail);
  const w = thick * Math.pow(u, 0.8) * Math.min(1, (1 - u) * 9 + 0.15) * (1 - t * 0.4);
  const d = (0.97 - r) / Math.max(0.001, w);
  if (d > 1) return 0;
  // 속도감: 안쪽은 결이 갈라진다
  const streak = noise(r * 26, a * 1.5) * 0.45 * d;
  return Math.max(0, (1 - d) * (0.55 + 0.45 * u) + 0.18 - streak - t * 0.12);
};

const FIELDS: Record<string, { w: number; h: number; n: number; ms: number; f: Field }> = {
  /** 검: 얇고 날카롭게 */
  slash: { w: 104, h: 104, n: 6, ms: 190, f: sweep(1.35, 0.52) },
  /** 도끼: 두껍고 넓게 */
  cleave: { w: 124, h: 124, n: 7, ms: 260, f: sweep(1.75, 0.7) },
  /** 한 바퀴 */
  spin: { w: 168, h: 168, n: 8, ms: 320, f: sweep(Math.PI * 1.05, 0.44) },
  /** 찌르기: 앞으로 길게 뻗는 빛줄기 */
  thrust: {
    w: 144, h: 44, n: 6, ms: 200,
    f: (x, y, t) => {
      const head = -1 + 2 * out(t * 2 + 0.2);
      const tail = -1 + 2 * out(t * 1.4 - 0.35);
      if (x > head || x < tail) return 0;
      const u = (x - tail) / Math.max(0.01, head - tail);
      const w = 0.62 * Math.pow(u, 0.6) * Math.min(1, (1 - u) * 5) * (1 - t * 0.5);
      return Math.max(0, 1.1 - Math.abs(y) / Math.max(0.01, w));
    },
  },
  /** 타격: 뾰족한 별 → 가운데가 비며 흩어진다 */
  impact: {
    w: 72, h: 72, n: 5, ms: 150,
    f: (x, y, t) => {
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const ray = Math.pow(Math.abs(Math.cos(a * 2 + 0.5)), 9) * 0.95 + Math.pow(Math.abs(Math.cos(a * 3.5 + 1.9)), 12) * 0.7;
      const R = (0.24 + ray) * (0.45 + 0.55 * out(t * 2.2 + 0.2));
      const hole = t * 0.85 * (0.5 + ray * 0.5);
      if (r > R || r < hole) return 0;
      return Math.max(0, (1 - r / R) * 1.25 + 0.15 - t * 0.25);
    },
  },
  /** 땅을 따라 퍼지는 충격파 (비스듬히 본 납작한 고리) */
  shock: {
    w: 176, h: 116, n: 8, ms: 380,
    f: (x, y, t) => {
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const R = 0.18 + 0.78 * out(t * 1.15 + 0.08) + (noise(a * 5 + 20, t * 3) - 0.5) * 0.09;
      const w = 0.34 * (1 - t * 0.72);
      const d = (R - r) / w;
      if (d < 0 || d > 1) return 0;
      const n = noise(Math.cos(a) * 7 + 9, Math.sin(a) * 7 + r * 5 + 9);
      if (n < t * 0.95 - 0.12 + d * 0.25) return 0;
      return 1 - d * 0.8 - t * 0.3;
    },
  },
  /** 폭발: 부풀었다가 얼룩지며 꺼진다 */
  blast: {
    w: 128, h: 128, n: 9, ms: 360,
    f: (x, y, t) => {
      const r = Math.hypot(x, y * 1.05);
      const a = Math.atan2(y, x);
      const lump = noise(Math.cos(a) * 2.6 + 5, Math.sin(a) * 2.6 + 5) * 0.32;
      const R = (0.34 + 0.52 * out(t * 1.8)) * (0.84 + lump);
      if (r > R) return 0;
      const n = noise(x * 5 + 11, y * 5 + 11 + t * 2.4) * 0.65 + noise(x * 11 + 3, y * 11 + t * 4) * 0.35;
      const gone = Math.max(0, t - 0.3) * 1.45;
      if (n < gone) return 0;
      return Math.max(0.02, 1.15 - (r / R) * 0.75 - t * 0.85 + (n - 0.5) * 0.5);
    },
  },
  /** 날아가는 탄: 오른쪽이 앞, 꼬리가 일렁인다 */
  orb: {
    w: 72, h: 40, n: 4, ms: 240,
    f: (x, y, t) => {
      const yy = y * 0.95;
      const hx = 0.5;
      const head = Math.hypot((x - hx) * 1.8, yy) / 0.78;
      if (head < 1) return 1.15 - head * 0.8;
      if (x > hx || x < -0.98) return 0;
      const u = (x + 1) / (hx + 1);
      const wob = Math.sin(x * 7 + t * Math.PI * 2) * 0.13 * (1 - u);
      const w = 0.72 * Math.pow(u, 1.2) * (0.7 + 0.5 * noise(x * 6 + t * 8, y * 4 + 4));
      const d = Math.abs(yy - wob) / Math.max(0.01, w);
      return d < 1 ? (1 - d) * u * 0.85 + 0.05 : 0;
    },
  },
  /** 얼음 기둥: 솟았다가 부서진다 */
  ice: {
    w: 128, h: 96, n: 8, ms: 460,
    f: (x, y, t) => {
      let best = 0;
      for (let i = 0; i < 9; i++) {
        const bx = (hash(i, 3) * 2 - 1) * 0.78;
        const by = 0.15 + hash(i, 7) * 0.7 - Math.abs(bx) * 0.12;
        const h = (0.45 + hash(i, 11) * 0.65) * out(t * 3 + 0.15);
        const u = (by - y) / h;
        if (u < 0 || u > 1) continue;
        const cx = bx + bx * 0.35 * u;
        const w = 0.105 * (1 - u) + 0.012;
        const d = (x - cx) / w;
        if (Math.abs(d) > 1) continue;
        if (t > 0.45 && hash(Math.floor(x * 22) + i, Math.floor(y * 16)) < (t - 0.45) * 1.9) continue;
        best = Math.max(best, d < -0.15 ? 0.95 : d < 0.35 ? 0.62 : 0.35);
      }
      return best;
    },
  },
  /** 하늘에서 떨어지는 빛의 검 (아래가 칼끝) */
  blade: {
    w: 26, h: 92, n: 1, ms: 200,
    f: (x, y) => {
      const ax = Math.abs(x);
      if (y > -0.5) {
        const w = 0.42 * Math.min(1, (0.99 - y) * 3.2);
        return ax < w ? (ax < w * 0.35 ? 1 : 0.62) : ax < w + 0.18 && y < 0.92 ? 0.12 : 0;
      }
      if (y > -0.6) return ax < 0.92 ? 0.8 : 0;
      if (y > -0.9) return ax < 0.16 ? 0.45 : 0;
      return Math.hypot(x, (y + 0.93) * 3.5) < 0.26 ? 0.9 : 0;
    },
  },
  /** 날아가는 칼바람: 오른쪽이 앞, 뒤로 바람결이 흩날린다 */
  crescent: {
    w: 88, h: 104, n: 4, ms: 200,
    f: (x, y, t) => {
      const cx = x + 0.62;
      const r = Math.hypot(cx, y);
      const a = Math.atan2(y, cx);
      const k = Math.cos(Math.min(1, Math.abs(a) / 1.3) * (Math.PI / 2));
      const w = 0.62 * Math.pow(k, 0.8);
      const d = (0.98 - r) / Math.max(0.001, w);
      if (Math.abs(a) > 1.3 || d < 0) return 0;
      if (d < 0.55) return 1.1 - d * 1.1;
      // 안쪽은 결을 따라 갈라지며 뒤로 흐른다
      const n = noise(r * 9 + t * 12, a * 7 + 9);
      return d < 1.7 && n > 0.28 + (d - 0.55) * 0.5 ? 0.62 - d * 0.3 : 0;
    },
  },
  /** 뿜는 불길: 왼쪽 끝에서 오른쪽으로 부채꼴 */
  jet: {
    w: 128, h: 104, n: 8, ms: 300,
    f: (x, y, t) => {
      const u = (x + 1) / 2;
      const head = out(t * 2.4 + 0.2);
      const tail = Math.max(0, t - 0.4) * 1.5;
      if (u > head * (0.72 + 0.28 * noise(y * 5 + 2, t * 5)) * (1 - y * y * 0.25) || u < tail * 0.8) return 0;
      const w = 0.1 + 0.84 * Math.pow(u, 0.85);
      const d = Math.abs(y) / w;
      if (d > 1) return 0;
      const n = noise(u * 7 - t * 9, y * 5 + 7) * 0.6 + noise(u * 15 - t * 16, y * 11 + 3) * 0.4;
      const v = 1.25 - d * 0.65 - u * 0.5 - t * 0.5 + (n - 0.5) * 1.1;
      return v < 0.16 ? 0 : v;
    },
  },
  /** 물어뜯기: 위아래 이빨이 다물린다 (오른쪽이 앞) */
  bite: {
    w: 88, h: 88, n: 7, ms: 230,
    f: (x, y, t) => {
      const open = 0.62 * (1 - out(t * 3)) + 0.02;
      const fade = Math.max(0, t - 0.55) * 1.9;
      const ax = x * 0.95;
      if (Math.abs(ax) > 0.86) return 0;
      const gum = open + 0.44 * Math.sqrt(Math.max(0, 1 - ax * ax)) * 0.85;
      const s = Math.abs(y);
      const u = (ax + 0.86) * (y < 0 ? 3.2 : 3.2) + (y < 0 ? 0 : 0.5);
      const f = Math.abs((u % 1) - 0.5) * 2;
      const big = Math.floor(u) % 2 ? 1 : 0.72;
      const tip = gum - 0.56 * big * (1 - f) - 0.04;
      if (s > gum + 0.07 || s < tip) return 0;
      if (fade > 0 && hash(Math.floor(x * 20), Math.floor(y * 20)) < fade) return 0;
      return s > gum ? 0.35 : 0.98 - (f > 0.5 ? 0.35 : 0) - t * 0.2;
    },
  },
  /** 앞으로 뻗는 땅의 균열 (왼쪽에서 오른쪽) */
  fissure: {
    w: 176, h: 64, n: 1, ms: 900,
    f: (x, y) => {
      const u = (x + 1) / 2;
      const bend = (noise(u * 7, 3) - 0.5) * 0.7 * Math.min(1, u * 4);
      const w = (0.2 * (1 - u) + 0.05) * (0.7 + 0.6 * noise(u * 18, 8));
      const d = Math.abs(y - bend);
      if (d < w) return d < w * 0.5 ? 0.95 : 0.4;
      for (let i = 0; i < 6; i++) {
        const at = 0.12 + i * 0.14;
        const k = (u - at) / 0.16;
        if (k < 0 || k > 1) continue;
        const y0 = (noise(at * 7, 3) - 0.5) * 0.7;
        const b = y0 + (i % 2 ? 1 : -1) * k * 0.62;
        if (Math.abs(y - b) < 0.07 * (1 - k) + 0.02) return 0.6;
      }
      return 0;
    },
  },
  /** 갈라진 땅 */
  crack: {
    w: 176, h: 116, n: 1, ms: 900,
    f: (x, y) => {
      const r = Math.hypot(x, y);
      if (r > 0.96) return 0;
      const a = Math.atan2(y, x);
      let best = 0;
      for (let i = 0; i < 9; i++) {
        const base = (Math.PI * 2 * i) / 9 + (hash(i, 1) - 0.5) * 0.5;
        const len = 0.55 + hash(i, 5) * 0.42;
        if (r > len) continue;
        const bend = (noise(r * 6 + i * 13, i) - 0.5) * 0.75;
        let d = a - base - bend;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const w = 0.05 * (1 - r / len) + 0.012;
        const k = Math.abs(d) * r;
        if (k < w) best = Math.max(best, k < w * 0.45 ? 0.95 : 0.4);
      }
      return best;
    },
  },
};
export type FxShape = 'slash' | 'cleave' | 'spin' | 'thrust' | 'impact' | 'shock' | 'blast' | 'orb' | 'ice' | 'blade' | 'crack' | 'crescent' | 'jet' | 'bite' | 'fissure';

/** 게임에서 쓰는 모양 × 색 */
const USED: Record<FxShape, FxPal[]> = {
  slash: ['steel', 'gold', 'blood', 'fire'],
  cleave: ['earth', 'gold', 'fire'],
  spin: ['steel', 'gold', 'earth', 'fire', 'ice'],
  thrust: ['steel', 'gold', 'blood'],
  impact: ['steel', 'gold', 'earth', 'fire', 'poison', 'arcane', 'violet', 'ice', 'blood'],
  shock: ['earth', 'fire', 'gold', 'ice', 'violet', 'arcane'],
  blast: ['fire', 'poison', 'arcane', 'violet', 'earth'],
  orb: ['fire', 'arcane', 'violet', 'poison'],
  ice: ['ice'],
  blade: ['gold'],
  crack: ['earth', 'fire'],
  crescent: ['steel', 'gold'],
  jet: ['fire', 'steel'],
  bite: ['steel', 'gold', 'blood'],
  fissure: ['earth', 'fire'],
};

/** 만들어 둔 조합인가. 없으면 그 모양의 첫 색 (그림 없음 상자가 보이지 않게) */
export function fxPal(shape: FxShape, pal: FxPal): FxPal {
  if (USED[shape].includes(pal)) return pal;
  console.error(`효과 그림 없음: ${shape} ${pal}`);
  return USED[shape][0];
}

export const fxKey = (shape: FxShape, pal: FxPal) => `fx-${shape}-${pal}`;
export const fxMs = (shape: FxShape) => FIELDS[shape].ms;

/** 시작할 때 한 번: 그림과 애니메이션을 만든다 */
export function makeFxArt(scene: Phaser.Scene) {
  for (const [shape, pals] of Object.entries(USED) as [FxShape, FxPal[]][]) {
    const d = FIELDS[shape];
    const W = d.w * d.n;
    const field = new Float32Array(W * d.h);
    for (let k = 0; k < d.n; k++) {
      const t = d.n === 1 ? 0 : k / d.n;
      for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) field[y * W + k * d.w + x] = d.f(((x + 0.5) / d.w) * 2 - 1, ((y + 0.5) / d.h) * 2 - 1, t);
    }
    for (const pal of pals) {
      const key = fxKey(shape, pal);
      if (scene.textures.exists(key)) continue;
      const tex = scene.textures.createCanvas(key, W, d.h)!;
      const g = tex.getContext();
      const img = g.createImageData(W, d.h);
      const cols = PAL[pal];
      for (let i = 0; i < field.length; i++) {
        const v = field[i];
        if (v <= 0) continue;
        const c = cols[Math.min(cols.length - 1, Math.floor(v * cols.length))];
        img.data.set(c, i * 4);
      }
      g.putImageData(img, 0, 0);
      for (let k = 0; k < d.n; k++) tex.add(k, 0, k * d.w, 0, d.w, d.h);
      tex.refresh();
      if (d.n > 1) scene.anims.create({ key, frames: Array.from({ length: d.n }, (_, k) => ({ key, frame: k })), duration: d.ms, repeat: shape === 'orb' || shape === 'crescent' ? -1 : 0 });
    }
  }
}
