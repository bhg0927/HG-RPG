/** 새 그림 느낌의 잿불 화산과 용의 둥지: 용암 · 돌다리 · 흑요석 기둥 · 분화구 · 불을 모두 도트로 직접 그린다 */
import { SOLID } from '../data/maps';
import { softTexture } from './cute';
import { drawBones } from './lpcDungeonCute';
import { mineTex } from './lpcMineCute';
import { canvas, CHUNK, type Each, PX, stamp } from './lpcOpen';
import { type LavaKit, OpenVolcano } from './lpcOpenCaves';
import { type Area, ashen, volcanoExits } from './lpcVolcano';

type G = CanvasRenderingContext2D;
type Rnd = () => number;
type At = (x: number, y: number) => string | undefined;

const INK = '#0e071b';
/** 불의 색: 바깥 → 가운데 */
const FIRE = ['#8e2430', '#d6482a', '#f6882c', '#ffca54', '#fff4be'];
const ROCK = ['#a08a94', '#75606e', '#4e3d4c', '#33263a'];

/** 도트 하나 = 그림 2픽셀. (x, y) 는 도트 좌표 */
const dot = (g: G, c: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x) * 2, Math.round(y) * 2, w * 2, h * 2);
};

// ---------------------------------------------------------------------------
// 움직이는 불: 분화구, 불덩이, 유성, 숨결, 기둥
// ---------------------------------------------------------------------------

/** 도트 불꽃: (cx, by) 가 밑동 */
export function flame(g: G, cx: number, by: number, w: number, h: number, ph: number, tone: readonly string[] = FIRE) {
  const half = (t: number) => (t < 0.25 ? 0.75 + t : Math.max(0, 1 - ((t - 0.25) / 0.75) ** 1.25)) * w * 0.5;
  const mid = (t: number) => cx + Math.sin(ph + t * 4.5) * w * 0.16 * t;
  for (let y = -1; y <= h; y++) {
    const t = y / h;
    const k = half(Math.min(1, Math.max(0, t)));
    for (let x = -Math.ceil(k) - 1; x <= k + 1; x++) {
      const q = 1 - Math.abs(x) / Math.max(0.5, k);
      const inside = y >= 0 && y < h && q > 0;
      const c = !inside ? null : t > 0.8 || q < 0.22 ? tone[1] : q < 0.5 || t > 0.6 ? tone[2] : q < 0.78 || t > 0.36 ? tone[3] : tone[4];
      if (c) dot(g, c, mid(t) + x, by - y);
    }
  }
}

function crater(g: G, cx: number, cy: number) {
  const oval = (c: string, rx: number, ry: number, dy = 0) => {
    for (let y = -ry; y <= ry; y++) {
      const w = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.5)) ** 2));
      dot(g, c, cx - w, cy + y + dy, w * 2, 1);
    }
  };
  oval(INK, 8, 6);
  oval(ROCK[2], 7, 5);
  oval(ROCK[0], 7, 4, -1);
  oval(ROCK[1], 6, 4);
  oval(INK, 5, 3);
  oval(FIRE[1], 4, 2);
  oval(FIRE[2], 3, 1);
  dot(g, FIRE[3], cx - 1, cy, 2, 1);
}

/** 혜성 모양 불덩이: 머리가 오른쪽 */
function comet(g: G, W: number, H: number, head: number, r: number, tail: number) {
  const cy = H / 2 - 0.5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - head;
      const wave = dx < 0 ? Math.sin(x * 0.9) * 0.8 : 0;
      const d = Math.hypot(dx > 0 ? dx : dx / tail, y - cy + wave) / r;
      if (d <= 1) dot(g, d > 0.82 ? FIRE[1] : d > 0.58 ? FIRE[2] : d > 0.32 ? FIRE[3] : FIRE[4], x, y);
    }
  }
}

/** 흑요석 기둥: 모난 돌기둥 셋, 틈으로 불빛이 샌다 (20×38도트) */
function obelisk(g: G, kind: number) {
  for (const [y, x, w] of [[34, 2, 16], [35, 1, 18], [36, 3, 14]]) dot(g, 'rgba(14,7,27,.4)', x, y, w, 1);
  const col = (x: number, w: number, h: number) => {
    const b = 36;
    for (let k = 0; k < w; k++) {
      const top = b - h + Math.abs(k - Math.floor(w * 0.35));
      const edge = k === 0 || k === w - 1;
      dot(g, INK, x + k, top - 1, 1, b - top + 1);
      if (edge) continue;
      dot(g, k < w * 0.4 ? '#8d7ba6' : k < w * 0.7 ? '#5d4c78' : '#3c2f56', x + k, top, 1, b - top - 1);
      if (k < w * 0.4) dot(g, '#c4b4d6', x + k, top, 1, 2);
    }
    dot(g, '#3c2f56', x + 1, b - 3, w - 2, 2);
  };
  col(1, 6, kind ? 23 : 16);
  col(12, 7, kind ? 15 : 22);
  col(5, 9, kind ? 31 : 34);
  for (const [x, y, h] of [[8, 24, 5], [10, 17, 6], [3, 28, 3], [15, 27, 4]]) {
    dot(g, FIRE[1], x, y, 1, h);
    dot(g, FIRE[3], x, y + 1, 1, h - 2);
  }
}

export function makeCuteFire(canvas: (key: string, w: number, h: number, draw: (g: G) => void) => unknown) {
  canvas('cute-vent-down', 32, 32, (g) => crater(g, 8, 9));
  canvas('cute-vent-up', 32, 64, (g) => {
    crater(g, 8, 25);
    flame(g, 3, 26, 5, 12, 2);
    flame(g, 13, 26, 5, 14, 4);
    flame(g, 8, 27, 12, 26, 0.6);
  });
  canvas('cute-fireball', 32, 20, (g) => comet(g, 16, 10, 11, 4.6, 2.3));
  canvas('cute-meteor', 72, 36, (g) => {
    comet(g, 36, 18, 26, 8.8, 2.9);
    for (let y = -6; y <= 6; y++) {
      for (let x = -6; x <= 6; x++) {
        const m = Math.hypot(x, y);
        if (m <= 6) dot(g, m > 5 ? INK : y < -2 ? ROCK[0] : y < 2 ? ROCK[1] : ROCK[2], 27 + x, 8 + y);
      }
    }
    for (const [x, y] of [[-2, 1], [-1, 0], [0, 1], [2, -2], [3, 2]]) dot(g, FIRE[2], 27 + x, 8 + y);
  });
  for (const i of [0, 1]) canvas(`cute-obelisk${i}`, 40, 76, (g) => obelisk(g, i));
  for (const i of [0, 1, 2]) canvas(`cute-puff${i}`, 24, 26, (g) => flame(g, 6, 12, 9 - i, 11, i * 2.1));
}

// ---------------------------------------------------------------------------
// 바닥
// ---------------------------------------------------------------------------

/** 용암 조각 한 벌 (autoTile 배치): (0,0) 작은 웅덩이, 오른쪽 위 2×2 안쪽 모서리, 아래 3×3 테두리 */
function lavaSheet() {
  const { c, g } = canvas(96, 192);
  const wave = (t: number) => Math.round(0.9 * Math.sin((t * Math.PI) / 4) + 0.6 * Math.sin((t * Math.PI) / 8 + 1));
  /** d = 물가에서 안쪽으로 몇 도트 */
  const paint = (x: number, y: number, d: number) => {
    if (d < 1) return;
    dot(g, d < 2 ? INK : d < 3 ? '#5c1c2c' : d < 5 ? FIRE[0] : d < 7 ? FIRE[1] : '#ee6c2a', x, y);
  };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) paint(x, y, (7.9 - Math.hypot(x - 7.5, (y - 7.5) * 1.15)) * 1.35);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) paint(16 + x, y, Math.hypot(x - 15.5, y - 15.5) - 1);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 48; x++) {
      const [u, v] = [Math.min(x, 47 - x), Math.min(y, 47 - y)];
      const d = Math.min(u + wave(y), v + wave(x));
      paint(x, 32 + y, u < 6 && v < 6 ? Math.min(d, 6 - Math.hypot(6 - u, 6 - v) + 0.4) : d);
    }
  }
  return c;
}

/** 용암 위의 밝은 물결 (칸마다 다르게) */
function glint(g: G, x: number, y: number, r: Rnd) {
  const [a, b] = [x + 2 + r() * 6, y + 3 + r() * 8];
  const n = 3 + Math.floor(r() * 4);
  dot(g, FIRE[2], a - 1, b, n + 2, 1);
  dot(g, FIRE[3], a, b, n, 1);
  dot(g, FIRE[2], a + 2, b + 1, n - 1, 1);
  if (r() < 0.4) dot(g, FIRE[4], a + 1, b, 1, 1);
}

/** 용암의 물결과 그 위에 뜬 식은 딱지 */
function crust(g: G, at: At, area: Area, Y: (y: number) => number, rndAt: (x: number, y: number) => Rnd) {
  for (let y = area.y0; y <= area.y1; y++) {
    for (let x = area.x0; x <= area.x1; x++) {
      if (at(x, y) !== '&') continue;
      if (![0, 1, -1].every((a) => [0, 1, -1].every((b) => '&='.includes(at(x + a, y + b) ?? ' ')))) continue;
      const r = rndAt(x, y);
      const [dx, dy] = [x * 16, Y(y) / 2];
      const k = r();
      // 어두운 물결
      if (r() < 0.55) dot(g, '#dc5626', dx + r() * 9, dy + r() * 14, 4 + r() * 4, 1);
      if (k < 0.62) glint(g, dx, dy, r);
      else if (k < 0.8 && at(x + 1, y) === '&' && at(x, y + 1) === '&') {
        const [cx, cy, rx] = [dx + 6 + r() * 5, dy + 7 + r() * 4, 3 + Math.floor(r() * 4)];
        for (let b = -3; b <= 3; b++) {
          const w = Math.round(rx * Math.sqrt(1 - (b / 3.5) ** 2));
          dot(g, FIRE[0], cx - w - 1, cy + b + 1, w * 2 + 2, 1);
        }
        for (let b = -2; b <= 2; b++) {
          const w = Math.round(rx * Math.sqrt(1 - (b / 2.6) ** 2));
          dot(g, b < 0 ? ROCK[2] : ROCK[3], cx - w, cy + b, w * 2, 1);
        }
      }
    }
  }
}

/** 용암을 건너는 돌다리: 모서리가 닳은 돌판 */
function causeway(g: G, at: At, area: Area, Y: (y: number) => number, rndAt: (x: number, y: number) => Rnd) {
  const each = (fn: (x: number, y: number, dx: number, dy: number) => void) => {
    for (let y = area.y0; y <= area.y1; y++) for (let x = area.x0; x <= area.x1; x++) if (at(x, y) === '=') fn(x, y, x * 16, Y(y) / 2);
  };
  // 옆면 (아래가 용암이면 두께가 보인다)
  each((x, y, dx, dy) => {
    if (at(x, y + 1) !== '&') return;
    dot(g, INK, dx, dy + 16, 16, 6);
    dot(g, ROCK[2], dx, dy + 16, 16, 4);
    dot(g, ROCK[3], dx, dy + 19, 16, 1);
    for (const k of [5, 12]) dot(g, INK, dx + k, dy + 16, 1, 4);
    dot(g, FIRE[1], dx, dy + 21, 16, 1);
  });
  each((x, y, dx, dy) => {
    const r = rndAt(x, y);
    dot(g, INK, dx, dy, 16, 16);
    const cut = 6 + Math.floor(r() * 5);
    const rows = r() < 0.55 ? [[0, 8, cut], [8, 8, 16 - cut]] : [[0, 16, cut]];
    for (const [oy, h, c] of rows) {
      for (const [ox, w] of [[0, c], [c, 16 - c]]) {
        const [lit, mid, low] = r() < 0.35 ? ['#c4aeb0', '#9c868e', '#75606e'] : ['#b39da2', '#8c7680', '#665260'];
        dot(g, mid, dx + ox, dy + oy, w - 1, h - 1);
        dot(g, lit, dx + ox, dy + oy, w - 1, 1);
        dot(g, lit, dx + ox, dy + oy, 1, h - 2);
        dot(g, low, dx + ox, dy + oy + h - 2, w - 1, 1);
        if (r() < 0.4) dot(g, low, dx + ox + 1 + r() * (w - 4), dy + oy + 3 + r() * (h - 7), 2, 1);
      }
    }
    if (at(x - 1, y) === '&') dot(g, INK, dx, dy, 1, 16);
    if (at(x, y - 1) === '&') dot(g, INK, dx, dy, 16, 1);
  });
}

/** 벌겋게 갈라진 틈. (x, y) 는 그림 픽셀 */
export function crack(g: G, x: number, y: number, r: Rnd, edge = FIRE[0], core = FIRE[2]) {
  let [px, py] = [x / 2, y / 2];
  let a = r() * Math.PI * 2;
  const n = 7 + Math.floor(r() * 6);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    pts.push([Math.round(px), Math.round(py)]);
    if (i % 3 === 2) a += (r() - 0.5) * 2.2;
    px += Math.cos(a) * 1.4;
    py += Math.sin(a);
  }
  for (const [u, v] of pts) dot(g, '#3a2432', u - 1, v, 3, 1), dot(g, '#3a2432', u, v - 1, 1, 3);
  pts.forEach(([u, v], i) => i > 0 && i < n - 1 && dot(g, i > 2 && i < n - 3 ? core : edge, u, v));
}

function pebbles(g: G, x: number, y: number, r: Rnd) {
  for (let i = r() < 0.5 ? 1 : 2; i > 0; i--) {
    const [px, py, s] = [Math.round(x / 2 + r() * 13), Math.round(y / 2 + r() * 13), 1 + Math.floor(r() * 2)];
    dot(g, 'rgba(20,10,28,.4)', px, py + s, s + 1, 1);
    dot(g, ROCK[1], px, py, s + 1, s);
    dot(g, ROCK[0], px, py, s, 1);
  }
}

/** 용의 둥지 입구: 이빨이 솟은 용 아가리. (cx, by) 는 문턱 가운데 (그림 픽셀) */
function mouth(g: G, cx: number, by: number) {
  const [x, y] = [cx / 2, by / 2];
  const half = (i: number, w: number, h: number) => Math.round(w * Math.sqrt(Math.max(0, 1 - Math.max(0, (i - h * 0.3) / (h * 0.72)) ** 2)));
  const arch = (c: string, w: number, h: number) => {
    for (let i = 0; i < h; i++) dot(g, c, x - half(i, w, h), y - 1 - i, half(i, w, h) * 2, 1);
  };
  arch(INK, 23, 43);
  arch(ROCK[1], 22, 42);
  arch(ROCK[2], 20, 39);
  for (const [a, b] of [[-20, 8], [-19, 20], [-13, 33], [2, 38], [14, 32], [18, 18], [18, 6]]) dot(g, ROCK[0], x + a, y - b, 4, 2);
  arch(INK, 17, 35);
  arch('#3a1420', 16, 34);
  arch('#6e1f28', 14, 27);
  arch(FIRE[1], 11, 18);
  arch(FIRE[2], 8, 11);
  arch(FIRE[3], 5, 5);
  // 위 · 아래 이빨
  for (const [ox, h, up] of [[-11, 8, 1], [-4, 6, 1], [4, 6, 1], [11, 8, 1], [-12, 7, 0], [12, 7, 0]]) {
    for (let i = -1; i < h; i++) {
      const w = Math.max(0, Math.round((1 - i / h) * 2.4));
      const ty = up ? y - 33 + Math.abs(ox) * 0.7 + i : y - 1 - i;
      dot(g, INK, x + ox - w - 1, ty, w * 2 + 3, 1);
      if (i >= 0) dot(g, '#f6ead0', x + ox - w, ty, w * 2 + 1, 1);
      if (i >= 0 && w) dot(g, '#c8a894', x + ox + w, ty);
    }
  }
  const beam = g.createRadialGradient(cx, by, 0, cx, by, 120);
  beam.addColorStop(0, 'rgba(255,130,50,.35)');
  beam.addColorStop(1, 'rgba(255,130,50,0)');
  g.fillStyle = beam;
  g.fillRect(cx - 120, by, 240, 120);
}

export class VolcanoCute extends OpenVolcano {
  protected override readonly soot = stamp(96, [[0, 'rgba(30,14,40,.2)'], [1, 'rgba(30,14,40,0)']]);
  private readonly lavaTiles = lavaSheet();
  protected override readonly kit: LavaKit = {
    crack,
    pebbles,
    crust,
    causeway,
    exits: (g, map, Y) => volcanoExits(g, map, Y, mouth),
    bones: (g, x, y, r) => drawBones(g, x / 2, y / 2, r()),
    sheet: () => this.lavaTiles,
    pillar: 'cute-obelisk',
  };

  /** 바위와 바닥은 보랏빛이 도는 재색으로 */
  protected override rockSheet() {
    const img = this.scene.textures.getFrame(mineTex(this.scene), 'roof').source.image as HTMLImageElement;
    const { c, g } = canvas(img.width, img.height);
    g.drawImage(img, 0, 0);
    ashen(g, img.width, img.height, false);
    return c;
  }

  protected override propLook(atlas: string, frame: string) {
    if (atlas === 'mine') return { tex: mineTex(this.scene), frame };
    return this.scene.textures.get('cute-props').has(frame) ? { tex: 'cute-props', frame } : { tex: softTexture(this.scene, `lpc-${atlas}`, frame), frame: undefined };
  }
}

/** 용의 둥지: 용이 모아 둔 금화 더미와 뼈, 한가운데의 붉은 빛 */
export class PeakCute extends VolcanoCute {
  private readonly pool = stamp(128, [[0, 'rgba(255,150,70,0.2)'], [0.6, 'rgba(255,120,50,0.09)'], [1, 'rgba(255,110,50,0)']]);

  protected override *draw(g: G, X: number, Y: number, each: Each): Generator<void> {
    yield* super.draw(g, X, Y, each);
    each(0, (x, y, dx, dy) => {
      const r = this.rng(x, y, 41);
      const free = (b: number) => !SOLID.has(this.cell(x, y + b) ?? 'X') && !'&*u'.includes(this.cell(x, y + b) ?? 'X');
      if (free(0) && free(1) && r() < 0.045) drawBones(g, dx / 2, dy / 2, r());
    });
    for (const [cx, cy, w] of [[7.4, 3.2, 22], [20.6, 3.2, 22], [14, 2.9, 36], [3.6, 12.6, 15], [24.4, 13.2, 16]]) {
      if (cx > X - 5 && cx < X + CHUNK + 5 && cy > Y - 4 && cy < Y + CHUNK + 4) this.hoard(g, (cx - X) * 16, (cy - Y) * 16, w);
    }
    g.drawImage(this.pool, (this.W / 2 - X) * PX - 330, (9 - Y) * PX - 250, 660, 500);
  }

  /** 금화 더미 (도트 좌표, w = 폭의 절반) */
  private hoard(g: G, cx: number, cy: number, w: number) {
    const r = this.rng(Math.round(w), Math.round(w * 3), 42);
    const h = Math.round(w * 0.46);
    const half = (y: number, k = 0) => Math.round((w + k) * Math.sqrt(Math.max(0, 1 - ((h * 0.35 - y) / (h * 1.35 + k)) ** 2)) * (y > 0 ? 1 - (y / h) * 0.25 : 1));
    for (let y = -h - 1; y <= h * 0.35 + 1; y++) dot(g, INK, cx - half(y, 1), cy + y, half(y, 1) * 2, 1);
    for (let y = -h; y <= h * 0.35; y++) dot(g, y > 0 ? '#b87322' : '#e2a032', cx - half(y), cy + y, half(y) * 2, 1);
    for (let i = 0; i < w * 5; i++) {
      const y = -h + r() * h * 1.35;
      const x = (r() * 2 - 1) * Math.max(0, half(y) - 3);
      const lit = r() + (x < 0 ? 0.25 : 0) - (y > 0 ? 0.35 : 0);
      dot(g, lit > 0.6 ? '#ffd65c' : '#c88426', cx + x, cy + y, 3, 2);
      dot(g, lit > 0.6 ? '#fff4be' : '#e8ae40', cx + x, cy + y, 2, 1);
    }
    const coin = (x: number, y: number) => {
      dot(g, INK, x - 1, y - 1, 5, 4);
      dot(g, '#ffd65c', x, y, 3, 2);
      dot(g, '#fff4be', x, y, 1, 1);
    };
    for (let i = 0; i < w * 0.35; i++) coin(cx + (r() < 0.5 ? -1 : 1) * (w + r() * 6), cy + r() * 5);
    for (const [ox, oy, c, l] of [[-0.42, -0.28, '#d83a50', '#ffb0b4'], [0.34, -0.3, '#2f94dc', '#c0ecff'], [0.04, -0.1, '#38b464', '#c0ffd4']] as const) {
      const [x, y] = [Math.round(cx + ox * w), Math.round(cy + oy * w)];
      dot(g, INK, x - 1, y, 6, 3);
      dot(g, INK, x, y - 1, 4, 5);
      dot(g, c, x, y, 4, 3);
      dot(g, l, x, y, 2, 1);
    }
  }
}
