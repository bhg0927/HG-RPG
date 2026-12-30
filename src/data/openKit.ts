/**
 * 넓은 지도(128×128)를 짜는 도구: 길 · 빈터 · 소품 · 야영지 · 몬스터 자리.
 * 난수는 정해진 씨앗 값에서 뽑으므로 늘 같은 지도가 나온다.
 */
import type { NormalKind } from './foes';
import type { OpenFire } from './passMap';
import type { VariantId } from './variants';

export const N = 128;
export type Pt = [number, number];

/** 넓은 지도의 소품 (왼쪽 아래 칸 기준). 막힌 칸은 지도에 Y 로 적힌다 */
export interface OpenProp {
  x: number;
  y: number;
  /** 가로 칸 수 */
  w: number;
  atlas: 'town' | 'dungeon' | 'forest' | 'mine' | 'winter';
  tex: string;
  frames?: number;
  fps?: number;
  glow?: number;
  /** 키가 커서 플레이어를 가리면 비친다 */
  tall?: boolean;
}

export interface OpenPlace {
  id: string;
  name: string;
  x: number;
  y: number;
  /** 이 안(칸)에 들어오면 발견 */
  r: number;
  kind: 'big' | 'small' | 'camp' | 'cave';
}

export interface OpenSpawn {
  x: number;
  y: number;
  kind: NormalKind;
  variant?: VariantId;
  elite?: boolean;
  /** 야영지 번호: 모두 쓰러뜨리면 그 야영지의 상자가 열린다 */
  camp?: string;
}

export interface OpenChest {
  id: string;
  x: number;
  y: number;
  camp?: string;
}

export interface OpenStone {
  id: string;
  name: string;
  x: number;
  y: number;
  /** 이 돌로 이동할 때 서는 자리의 글자 */
  arrive: string;
}

export interface OpenArea {
  id: string;
  name: string;
  level: number;
}

export interface OpenInfo {
  /** 지도의 판. 자리를 고치면 1 올린다 (저장된 귀환 자리를 입구로 되돌리기 위해) */
  rev: number;
  props: OpenProp[];
  places: OpenPlace[];
  spawns: OpenSpawn[];
  chests: OpenChest[];
  stones: OpenStone[];
  areaAt(tx: number, ty: number): OpenArea;
  /** 눈 덮인 고개의 화톳불 · 살아난 불이 녹인 자리 (칸) */
  fires?: OpenFire[];
  /** 아직 눈에 묻힌 것까지 모든 길잡이 돌 */
  buried?: OpenStone[];
  heat?: { x: number; y: number; r: number }[];
}

export function rngOf(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 부드러운 잡음 (0~1) */
export function noiseOf(seed: number) {
  const rnd = rngOf(seed);
  const G = 64;
  const grid = Array.from({ length: G * G }, rnd);
  const at = (x: number, y: number) => grid[(((y % G) + G) % G) * G + (((x % G) + G) % G)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = ease(x - ix);
    const fy = ease(y - iy);
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
}


/** size: 한 변의 칸 수 (16의 배수) */
export class Builder {
  readonly g: string[][];
  readonly rnd: () => number;
  readonly props: OpenProp[] = [];
  readonly places: OpenPlace[] = [];
  readonly spawns: OpenSpawn[] = [];
  readonly chests: OpenChest[] = [];
  readonly stones: OpenStone[] = [];
  /** 손댄 칸: 나무 · 바위 · 몬스터를 두지 않는다 */
  private kept = new Uint8Array(0);
  private seen = new Uint8Array(0);

  /** base: 밑바탕 글자, floor: 빈터의 바닥 글자, solid: clear 가 덮지 않는 칸 */
  constructor(seed: number, readonly base: string, readonly floor: string, private readonly path = ':=~', readonly size = N) {
    this.g = Array.from({ length: size }, () => Array<string>(size).fill(base));
    this.kept = new Uint8Array(size * size);
    this.seen = new Uint8Array(size * size);
    this.rnd = rngOf(seed);
  }

  inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < this.size && y < this.size;
  at = (x: number, y: number) => this.g[y]?.[x] ?? '';
  set = (x: number, y: number, c: string) => {
    if (this.inMap(x, y)) this.g[y][x] = c;
  };
  keep = (x: number, y: number) => {
    if (this.inMap(x, y)) this.kept[y * this.size + x] = 1;
  };
  isKept = (x: number, y: number) => !this.inMap(x, y) || this.kept[y * this.size + x] === 1;

  /** 꺾은선을 조금 휘어 칸으로 옮긴다 (폭 2칸의 왼쪽 위) */
  trace(lines: Pt[][]): Pt[] {
    const road: Pt[] = [];
    for (const line of lines) {
      for (let i = 0; i + 1 < line.length; i++) {
        const [x0, y0] = line[i];
        const [x1, y1] = line[i + 1];
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5);
        const straight = x0 === x1;
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          // 가운데로 갈수록 조금 휘게. 곧은 세로길(다리)은 그대로
          const bend = straight ? 0 : Math.sin(t * Math.PI) * 2.4 * (i % 2 ? 1 : -1);
          const dx = x1 - x0;
          const dy = y1 - y0;
          const len = Math.hypot(dx, dy) || 1;
          road.push([Math.round(x0 + dx * t - (dy / len) * bend), Math.round(y0 + dy * t + (dx / len) * bend)]);
        }
      }
    }
    return road;
  }

  /** 길을 놓는다. tile 이 칸마다 글자를 정한다 */
  roads(lines: Pt[][], tile: (x: number, y: number) => string, width = 2) {
    for (const [x, y] of this.trace(lines)) {
      for (let j = 0; j < width; j++) for (let i = 0; i < width; i++) this.set(x + i, y + j, tile(x + i, y + j));
      for (let j = -1; j < width + 1; j++) for (let i = -1; i < width + 1; i++) this.keep(x + i, y + j);
    }
  }

  /** 둥근 빈터 */
  clear = (cx: number, cy: number, r: number, c = this.floor) => {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (!this.inMap(x, y) || Math.hypot(x - cx, y - cy) > r + 0.3) continue;
        if (!this.path.includes(this.g[y][x])) this.g[y][x] = c;
        this.keep(x, y);
      }
    }
  };
  /** 소품. h 는 막히는 세로 칸 수 (0 = 밟고 지나감) */
  prop = (atlas: OpenProp['atlas'], tex: string, x: number, y: number, w = 1, h = 1, extra: Partial<OpenProp> = {}) => {
    this.props.push({ x, y, w, atlas, tex, ...extra });
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y - j, 'Y');
  };
  fire = (x: number, y: number) => this.prop('town', 'fire', x, y, 1, 1, { frames: 5, fps: 9, glow: 0xff9040 });
  place = (id: string, name: string, x: number, y: number, r: number, kind: OpenPlace['kind']) => this.places.push({ id, name, x, y, r, kind });
  chest = (id: string, x: number, y: number, camp?: string) => {
    this.chests.push({ id, x, y, camp });
    this.keep(x, y);
  };
  foe = (x: number, y: number, kind: OpenSpawn['kind'], more: Partial<OpenSpawn> = {}) => this.spawns.push({ x, y, kind, ...more });
  stone = (id: string, name: string, x: number, y: number, arrive: string) => {
    this.clear(x, y + 1, 2);
    this.set(x, y, '@');
    this.set(x, y + 2, arrive);
    this.stones.push({ id, name, x, y, arrive });
  };
  /** 글자 그림을 그대로 찍는다 (빈칸은 건너뜀) */
  stamp = (x0: number, y0: number, rows: string[]) =>
    rows.forEach((r, j) =>
      [...r].forEach((c, i) => {
        if (c === ' ') return;
        this.set(x0 + i, y0 + j, c);
        this.keep(x0 + i, y0 + j);
      }),
    );
  /** 옆으로 난 출구. 안쪽 네 번째 칸이 도착 자리 */
  side = (x: number, y: number, dir: 1 | -1, c: string, arrive: string) => {
    for (let k = 0; k < 6; k++) for (let j = -1; j < 4; j++) this.set(x - dir * k, y + j, j === -1 || j === 3 ? (k < 3 ? 'T' : '.') : k < 2 ? c : ':');
    this.set(x - dir * 4, y + 1, arrive);
  };

  /** 걸어서 못 가는 자투리 땅을 메운다 */
  seal(sx: number, sy: number, floors: string, fill: string) {
    const { g, chests, size: N } = this;
    const solid = new Set(['T', '~', 'R', 'B', 'Y', '@', 'X', 'P', '&']);
    for (const c of chests) this.set(c.x, c.y, this.floor);
    const block = new Set(chests.map((c) => `${c.x},${c.y}`));
    const seen = (this.seen = new Uint8Array(N * N));
    const queue: Pt[] = [[sx, sy]];
    seen[sy * N + sx] = 1;
    while (queue.length) {
      const [x, y] = queue.pop()!;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Pt[]) {
        if (!this.inMap(nx, ny) || seen[ny * N + nx] || solid.has(g[ny][nx]) || block.has(`${nx},${ny}`)) continue;
        seen[ny * N + nx] = 1;
        queue.push([nx, ny]);
      }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!seen[y * N + x] && floors.includes(g[y][x]) && !block.has(`${x},${y}`)) this.set(x, y, fill);
  }
  reach = (x: number, y: number) => this.inMap(x, y) && this.seen[y * this.size + x] === 1;

  /** 들판의 몬스터 무리: CELL 칸마다 한 무리. pick 이 한 마리씩 정한다 */
  herds(entry: Pt, ok: (c: string) => boolean, pack: (x: number, y: number, roll: number) => { n: number; pick: (i: number, v: number) => { kind: NormalKind; variant?: VariantId } }, CELL = 10) {
    const { rnd, reach, g, size: N } = this;
    const near = (x: number, y: number, list: { x: number; y: number }[], d: number) => list.some((o) => Math.hypot(o.x - x, o.y - y) < d);
    const fixed = this.spawns.slice();
    for (let cy = 0; cy < N / CELL; cy++) {
      for (let cx = 0; cx < N / CELL; cx++) {
        const x = Math.floor(cx * CELL + 1 + rnd() * (CELL - 2));
        const y = Math.floor(cy * CELL + 1 + rnd() * (CELL - 2));
        const roll = rnd();
        if (!reach(x, y) || near(x, y, fixed, CELL - 1) || near(x, y, this.stones, 7) || Math.hypot(x - entry[0], y - entry[1]) < 9 || !ok(g[y][x])) continue;
        const { n, pick } = pack(x, y, roll);
        for (let i = 0, tries = 0; i < n && tries < 20; tries++) {
          const sx = x + Math.round((rnd() - 0.5) * 5);
          const sy = y + Math.round((rnd() - 0.5) * 5);
          if (!reach(sx, sy) || !ok(g[sy][sx])) continue;
          const { kind, variant } = pick(i, rnd());
          this.foe(sx, sy, kind, variant ? { variant } : {});
          i++;
        }
      }
    }
  }

  /** calm: 길잡이 돌 둘레 이만큼(칸)은 비운다. 이동하자마자 싸우지 않게 */
  done(rev: number, areaAt: OpenInfo['areaAt'], calm = 0): { rows: string[]; open: OpenInfo } {
    const { props, places, spawns, chests, stones } = this;
    return { rows: this.g.map((r) => r.join('')), open: { rev, props, places, spawns: spawns.filter((s) => this.reach(s.x, s.y) && !stones.some((t) => Math.hypot(t.x - s.x, t.y + 2 - s.y) < calm)), chests, stones, areaAt } };
  }
}
