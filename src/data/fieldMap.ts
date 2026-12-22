/**
 * 넓은 변경 초원 (128×128). 명소는 손으로 놓고, 그 사이의 숲 · 바위 · 꽃은 정해진 씨앗 값으로 채운다.
 * 늘 같은 지도가 나온다. 글자의 뜻은 data/maps.ts 와 같다.
 *
 * 자리를 고치면 FIELD_REV 를 1 올린다 (저장된 귀환 자리를 입구로 되돌리기 위해).
 */
import type { VariantId } from './variants';

export const FIELD_REV = 2;
const N = 128;

/** 넓은 지도의 소품 (왼쪽 아래 칸 기준). 막힌 칸은 지도에 Y 로 적힌다 */
export interface OpenProp {
  x: number;
  y: number;
  /** 가로 칸 수 */
  w: number;
  atlas: 'town' | 'dungeon' | 'forest' | 'mine';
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
  kind: 'slime' | 'goblin';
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
  props: OpenProp[];
  places: OpenPlace[];
  spawns: OpenSpawn[];
  chests: OpenChest[];
  stones: OpenStone[];
  areaAt(tx: number, ty: number): OpenArea;
}

const SOUTH: OpenArea = { id: 'south', name: '강 남쪽 초원', level: 2 };
const NORTH: OpenArea = { id: 'north', name: '강 북쪽 들판', level: 5 };

function rngOf(seed: number) {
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
function noiseOf(seed: number) {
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

/** 다리 (왼쪽 칸). 폭 2칸 */
const BRIDGES = [27, 63, 104];

function riverY(x: number): number {
  // 다리 둘레는 곧게 편다
  for (const b of BRIDGES) if (Math.abs(x - b - 0.5) <= 5) x = b;
  return Math.round(63 + 4 * Math.sin(x / 17) + 2 * Math.sin(x / 7 + 1));
}

type Pt = [number, number];
const ROADS: Pt[][] = [
  // 요새 → 가운데 다리 → 초소 입구
  [[63, 127], [63, 108], [58, 92], [63, 78], [63, 50], [57, 36], [63, 20], [63, 10]],
  // 검은 숲
  [[61, 44], [42, 51], [22, 46], [0, 48]],
  // 잿불 화산 · 시련의 굴
  [[57, 36], [82, 34], [98, 27], [114, 18], [127, 16]],
  [[98, 27], [104, 18], [104, 10]],
  // 안개 늪
  [[58, 92], [82, 94], [104, 90], [127, 91]],
  // 농장 → 서쪽 다리
  [[58, 92], [42, 96], [28, 91], [27, 78], [27, 48]],
  // 동쪽 다리
  [[104, 90], [104, 78], [104, 50], [98, 27]],
];

export function buildField(): { rows: string[]; open: OpenInfo } {
  const g: string[][] = Array.from({ length: N }, () => Array<string>(N).fill('.'));
  const rnd = rngOf(20261222);
  const wood = noiseOf(11);
  const fine = noiseOf(12);
  const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N;
  const set = (x: number, y: number, c: string) => {
    if (inMap(x, y)) g[y][x] = c;
  };
  /** 손댄 칸: 나무 · 바위 · 몬스터를 두지 않는다 */
  const kept = new Uint8Array(N * N);
  const keep = (x: number, y: number) => {
    if (inMap(x, y)) kept[y * N + x] = 1;
  };
  const isKept = (x: number, y: number) => !inMap(x, y) || kept[y * N + x] === 1;

  // ---- 길 ----
  const road: Pt[] = [];
  for (const line of ROADS) {
    for (let i = 0; i + 1 < line.length; i++) {
      const [x0, y0] = line[i];
      const [x1, y1] = line[i + 1];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5);
      const straight = x0 === x1;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        // 가운데로 갈수록 조금 휘게. 다리를 건너는 곧은 길은 그대로
        const bend = straight ? 0 : Math.sin(t * Math.PI) * 2.4 * (i % 2 ? 1 : -1);
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        road.push([Math.round(x0 + dx * t - (dy / len) * bend), Math.round(y0 + dy * t + (dx / len) * bend)]);
      }
    }
  }
  for (const [x, y] of road) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) set(x + i, y + j, ':');
    for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) keep(x + i, y + j);
  }

  // ---- 강과 다리 ----
  for (let x = 0; x < N; x++) {
    const y = riverY(x);
    const bridge = BRIDGES.some((b) => x === b || x === b + 1);
    // 옆 칸과 높이가 다르면 이어지게 채운다
    const y0 = Math.min(y, riverY(Math.min(N - 1, x + 1))) - 1;
    const y1 = Math.max(y, riverY(Math.max(0, x - 1))) + 2;
    for (let k = y0; k <= y1; k++) set(x, k, bridge ? '=' : '~');
    for (let k = y0 - 1; k <= y1 + 1; k++) keep(x, k);
  }

  // ---- 명소 ----
  const props: OpenProp[] = [];
  const places: OpenPlace[] = [];
  const spawns: OpenSpawn[] = [];
  const chests: OpenChest[] = [];
  const stones: OpenStone[] = [];
  /** 둥근 빈터 */
  const clear = (cx: number, cy: number, r: number, c = '.') => {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (!inMap(x, y) || Math.hypot(x - cx, y - cy) > r + 0.3) continue;
        if (!':=~'.includes(g[y][x])) g[y][x] = c;
        keep(x, y);
      }
    }
  };
  /** 소품. h 는 막히는 세로 칸 수 (0 = 밟고 지나감) */
  const prop = (atlas: OpenProp['atlas'], tex: string, x: number, y: number, w = 1, h = 1, extra: Partial<OpenProp> = {}) => {
    props.push({ x, y, w, atlas, tex, ...extra });
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y - j, 'Y');
  };
  const fire = (x: number, y: number) => prop('town', 'fire', x, y, 1, 1, { frames: 5, fps: 9, glow: 0xff9040 });
  const place = (id: string, name: string, x: number, y: number, r: number, kind: OpenPlace['kind']) => places.push({ id, name, x, y, r, kind });
  const chest = (id: string, x: number, y: number, camp?: string) => {
    chests.push({ id, x, y, camp });
    keep(x, y);
  };
  const foe = (x: number, y: number, kind: OpenSpawn['kind'], more: Partial<OpenSpawn> = {}) => spawns.push({ x, y, kind, ...more });

  // 버려진 농장
  clear(23, 98, 10);
  place('farm', '버려진 농장', 23, 97, 9, 'big');
  prop('town', 'house-d', 17, 94, 4, 3, { tall: true });
  prop('town', 'haycart', 23, 93, 3);
  prop('town', 'hay', 27, 97, 2, 1, { tall: true });
  prop('town', 'haypile', 16, 98, 2);
  prop('town', 'haypile', 26, 102, 2);
  prop('town', 'barrels', 22, 95);
  prop('town', 'well', 28, 101, 2, 1, { tall: true });
  for (let x = 16; x < 24; x++) if (x !== 19 && x !== 20) prop('town', 'fence', x, 105);
  for (const [x, y] of [[18, 101], [19, 101], [20, 101], [18, 103], [19, 103], [20, 103], [21, 101], [21, 103]] as Pt[]) set(x, y, ',');
  chest('farm', 17, 96);
  foe(20, 99, 'slime');
  foe(24, 99, 'slime', { variant: 'split' });
  foe(22, 102, 'slime');

  // 옛 전쟁터
  clear(37, 29, 10);
  place('battle', '옛 전쟁터', 37, 29, 9, 'big');
  for (const [x, y, t] of [[30, 25, 'pillar1'], [44, 26, 'pillar1'], [33, 35, 'pillar0'], [42, 34, 'pillar1']] as [number, number, string][]) prop('dungeon', t, x, y, 1, 1, { tall: t === 'pillar0' });
  for (const [x, y, t] of [[34, 27, 'bones'], [40, 29, 'skull'], [36, 32, 'bones'], [39, 24, 'stain'], [32, 30, 'stain'], [41, 31, 'bones'], [35, 23, 'skull']] as [number, number, string][]) prop('dungeon', t, x, y, 1, 0);
  prop('dungeon', 'bonepile', 38, 26);
  prop('dungeon', 'skulls', 31, 32);
  prop('town', 'banner', 36, 21);
  prop('town', 'banner-blue', 40, 21);
  prop('mine', 'helm', 37, 30, 1, 0);
  chest('battle', 38, 21);
  foe(35, 29, 'goblin');
  foe(40, 27, 'goblin', { variant: 'lancer' });
  foe(38, 33, 'goblin', { variant: 'lancer' });
  foe(33, 28, 'goblin');

  // 고블린 야영지 셋 (비우면 상자가 열린다)
  const camp = (id: string, name: string, cx: number, cy: number, horn: boolean) => {
    clear(cx, cy, 8);
    place(id, name, cx, cy, 7, 'camp');
    fire(cx, cy);
    prop('town', 'logs', cx - 3, cy + 1, 2);
    prop('town', 'banner', cx - 2, cy - 5);
    prop('town', 'banner', cx + 3, cy - 5);
    prop('town', 'barrels', cx + 4, cy - 3);
    prop('town', 'rack', cx - 5, cy - 3, 2);
    prop('dungeon', 'boil', cx + 3, cy + 2, 1, 1, { frames: 4, fps: 7, glow: 0xff8030 });
    prop('dungeon', 'bones', cx + 1, cy + 4, 1, 0);
    prop('dungeon', 'skull', cx - 4, cy + 4, 1, 0);
    chest(id, cx + 1, cy - 5, id);
    foe(cx, cy - 3, 'goblin', { elite: true, camp: id });
    foe(cx - 3, cy + 3, 'goblin', { camp: id });
    foe(cx + 4, cy, 'goblin', { camp: id });
    foe(cx - 4, cy - 1, 'goblin', { camp: id, variant: 'lancer' });
    if (horn) foe(cx + 2, cy + 4, 'goblin', { camp: id, variant: 'horn' });
  };
  camp('camp-river', '강가의 고블린 야영지', 84, 78, false);
  camp('camp-east', '고블린 야영지', 82, 48, true);
  camp('camp-north', '북쪽 고블린 야영지', 44, 11, true);

  // 왕슬라임 못
  clear(17, 25, 8);
  place('king', '왕슬라임의 못', 17, 25, 7, 'big');
  for (const [x, y] of [[15, 19], [16, 19], [17, 19], [18, 19], [14, 20], [15, 20], [16, 20], [17, 20], [18, 20], [19, 20], [15, 21], [16, 21], [17, 21], [18, 21]] as Pt[]) set(x, y, '~');
  prop('forest', 'mosslog', 11, 24, 2);
  prop('forest', 'shroom0', 22, 22, 1, 0);
  prop('forest', 'shroom3', 12, 28, 1, 0);
  foe(17, 26, 'slime', { variant: 'king' });

  // 작은 명소
  clear(80, 113, 4);
  place('well', '옛 우물', 80, 112, 4, 'small');
  prop('town', 'well', 79, 112, 2, 1, { tall: true });
  prop('town', 'barrel', 82, 111);

  clear(42, 114, 6, ',');
  place('flowers', '들꽃 언덕', 42, 114, 5, 'small');
  chest('flowers', 42, 111);

  clear(100, 109, 7);
  place('pond', '연꽃 연못', 100, 109, 6, 'small');
  for (let y = 106; y <= 111; y++) for (let x = 96; x <= 104; x++) if (Math.hypot((x - 100) / 4.4, (y - 108.5) / 3) < 1) set(x, y, '~');
  prop('forest', 'reed0', 95, 111, 1, 0);
  prop('forest', 'reed1', 105, 107, 1, 0);
  prop('forest', 'reed0', 104, 113, 1, 0);

  clear(43, 77, 5);
  place('lumber', '벌목터', 43, 77, 5, 'small');
  prop('forest', 'biglog', 40, 75, 3, 1, { tall: true });
  prop('forest', 'stump1', 46, 76, 1);
  prop('forest', 'stump1', 41, 80, 1);
  prop('town', 'logs', 45, 79, 2);
  prop('town', 'cart', 38, 79, 2);
  chest('lumber', 43, 74);

  clear(114, 99, 4);
  place('cart', '버려진 짐마차', 114, 99, 4, 'small');
  prop('town', 'cart', 113, 98, 2);
  prop('town', 'barrel', 116, 100);
  prop('dungeon', 'bones', 112, 101, 1, 0);
  chest('cart', 116, 97);

  clear(13, 78, 4);
  place('grave', '이름 없는 무덤', 13, 78, 4, 'small');
  prop('forest', 'dead1', 13, 75, 1, 1, { tall: true });
  prop('dungeon', 'skulls', 11, 78);
  prop('dungeon', 'bones', 15, 79, 1, 0);

  clear(114, 42, 6);
  place('tower', '무너진 망루', 114, 42, 5, 'small');
  prop('dungeon', 'pillar0', 111, 40, 1, 1, { tall: true });
  prop('dungeon', 'pillar1', 117, 40);
  prop('dungeon', 'pillar1', 111, 45);
  prop('dungeon', 'pillar0', 117, 45, 1, 1, { tall: true });
  prop('mine', 'chunks', 113, 39, 2);
  chest('tower', 114, 42);

  clear(78, 19, 6);
  place('circle', '돌무리', 78, 19, 5, 'small');
  for (let i = 0; i < 9; i++) set(78 + Math.round(Math.cos((i * Math.PI * 2) / 9) * 4), 19 + Math.round(Math.sin((i * Math.PI * 2) / 9) * 4), 'R');
  set(78, 23, '.');
  chest('circle', 78, 18);

  clear(11, 38, 4);
  place('oldtree', '벼락 맞은 나무', 11, 38, 4, 'small');
  prop('forest', 'dead0', 10, 37, 2, 1, { tall: true });

  clear(88, 9, 4);
  place('shrine', '기사단 위령비', 88, 9, 4, 'small');
  prop('dungeon', 'pillar0', 88, 8, 1, 1, { tall: true });
  prop('town', 'banner-blue', 86, 8);
  prop('town', 'banner-blue', 90, 8);

  // 길잡이 돌
  const stone = (id: string, name: string, x: number, y: number, arrive: string) => {
    clear(x, y + 1, 2);
    set(x, y, '@');
    set(x, y + 2, arrive);
    stones.push({ id, name, x, y, arrive });
  };
  stone('south', '남쪽 갈림길', 53, 88, '5');
  stone('bridge', '가운데 다리', 68, 53, '6');
  stone('east', '동쪽 언덕', 93, 31, '7');

  // ---- 바위 굴 둘 (초소 지하, 시련의 굴) ----
  const stamp = (x0: number, y0: number, rows: string[]) =>
    rows.forEach((r, j) =>
      [...r].forEach((c, i) => {
        if (c === ' ') return;
        set(x0 + i, y0 + j, c);
        keep(x0 + i, y0 + j);
      }),
    );
  stamp(56, 3, ['TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', 'TTTRRRRRRRRRRTTT', '...RRRROORRRR...', '......::::......', ' ......::d.....', '  .....::.....']);
  place('dungeon', '무너진 초소', 63, 10, 5, 'cave');
  stamp(100, 3, ['TTTTTTTTTT', 'TTTTTTTTTT', 'TTTTTTTTTT', 'TTRRRRRRTT', '..RRQQRR..', '...::::...', '....::c...', '....::....']);
  place('deep', '시련의 굴', 104, 10, 5, 'cave');

  // ---- 가장자리 숲, 숲 무리, 바위 ----
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (isKept(x, y) || g[y][x] !== '.') continue;
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      const n = wood(x / 8, y / 8) * 0.75 + fine(x / 3.2, y / 3.2) * 0.25;
      if (edge < 3 + n * 6) set(x, y, 'T');
      else if (n > 0.63) set(x, y, 'T');
      else {
        const r = rnd();
        if (r < 0.008) set(x, y, 'T');
        else if (r < 0.014) set(x, y, 'R');
        else if (r < 0.021) set(x, y, 'B');
        else if (r < 0.034 || fine(x / 5 + 30, y / 5) > 0.86) set(x, y, ',');
      }
    }
  }

  // ---- 출구 ----
  const exit = (cells: Pt[], c: string) => cells.forEach(([x, y]) => set(x, y, c));
  for (let x = 58; x < 70; x++) for (let y = 122; y < N; y++) if (g[y][x] !== ':') set(x, y, x < 61 || x > 66 || y === N - 1 ? 'T' : '.');
  exit([[63, N - 1], [64, N - 1]], 'v');
  set(63, N - 4, 'a');
  const side = (x: number, y: number, dir: 1 | -1, c: string, arrive: string) => {
    for (let k = 0; k < 6; k++) for (let j = -1; j < 4; j++) set(x - dir * k, y + j, j === -1 || j === 3 ? (k < 3 ? 'T' : '.') : k < 2 ? c : ':');
    set(x - dir * 4, y + 1, arrive);
  };
  side(0, 47, -1, '<', 'e');
  side(N - 1, 15, 1, 'U', 'n');
  side(N - 1, 90, 1, 'J', 'q');

  // ---- 걸어서 못 가는 자투리 땅은 숲으로 메운다 ----
  const solid = new Set(['T', '~', 'R', 'B', 'Y', '@']);
  for (const c of chests) set(c.x, c.y, '.');
  const block = new Set(chests.map((c) => `${c.x},${c.y}`));
  const seen = new Uint8Array(N * N);
  const queue: Pt[] = [[63, N - 4]];
  seen[(N - 4) * N + 63] = 1;
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Pt[]) {
      if (!inMap(nx, ny) || seen[ny * N + nx] || solid.has(g[ny][nx]) || block.has(`${nx},${ny}`)) continue;
      seen[ny * N + nx] = 1;
      queue.push([nx, ny]);
    }
  }
  const reach = (x: number, y: number) => inMap(x, y) && seen[y * N + x] === 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!seen[y * N + x] && '.,'.includes(g[y][x]) && !block.has(`${x},${y}`)) set(x, y, 'T');

  // ---- 들판의 몬스터 무리 ----
  const areaAt = (tx: number, ty: number) => (ty > riverY(Math.min(N - 1, Math.max(0, Math.round(tx)))) ? SOUTH : NORTH);
  const near = (x: number, y: number, list: { x: number; y: number }[], d: number) => list.some((o) => Math.hypot(o.x - x, o.y - y) < d);
  // 첫걸음: 요새 문 바로 앞에 슬라임 몇 마리
  for (const [x, y] of [[59, 118], [68, 117], [62, 113], [67, 111]] as Pt[]) if (reach(x, y)) foe(x, y, 'slime');
  const fixed = spawns.slice();
  const CELL = 10;
  for (let cy = 0; cy < N / CELL; cy++) {
    for (let cx = 0; cx < N / CELL; cx++) {
      const x = Math.floor(cx * CELL + 1 + rnd() * (CELL - 2));
      const y = Math.floor(cy * CELL + 1 + rnd() * (CELL - 2));
      const roll = rnd();
      if (!reach(x, y) || near(x, y, fixed, 9) || near(x, y, stones, 7) || Math.hypot(x - 63, y - 124) < 9 || g[y][x] === '=') continue;
      const north = areaAt(x, y) === NORTH;
      const kind = north ? (roll < 0.72 ? 'goblin' : 'slime') : roll < 0.86 ? 'slime' : 'goblin';
      const n = 2 + (rnd() < 0.45 ? 1 : 0);
      for (let i = 0, tries = 0; i < n && tries < 20; tries++) {
        const sx = x + Math.round((rnd() - 0.5) * 5);
        const sy = y + Math.round((rnd() - 0.5) * 5);
        if (!reach(sx, sy) || g[sy][sx] === '=') continue;
        const v = rnd();
        const variant: VariantId | undefined =
          kind === 'slime' ? (v < 0.16 ? 'poison' : v < 0.28 ? 'split' : undefined) : v < 0.24 ? 'lancer' : north && i === 0 && v > 0.84 ? 'horn' : undefined;
        foe(sx, sy, kind, variant ? { variant } : {});
        i++;
      }
    }
  }

  return { rows: g.map((r) => r.join('')), open: { props, places, spawns: spawns.filter((s) => reach(s.x, s.y)), chests, stones, areaAt } };
}
