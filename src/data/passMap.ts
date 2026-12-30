/**
 * 눈 덮인 고개 (80×80, 확장팩 「긴 겨울」의 맛보기). 남쪽 입구 → 화톳불 셋 → 고개 마루.
 * 구역 사이는 나무 띠와 얼음벽(I)으로 막혀 있고, 화톳불을 살리면 둘레의 얼음이 녹아 다음 구역으로 갈 수 있다.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Builder, noiseOf, type OpenArea, type OpenInfo, type Pt } from './openKit';
import type { VariantId } from './variants';
import type { NormalKind } from './foes';

const REV = 1;
const SIZE = 80;
/** 화톳불을 살리면 이만큼(칸) 눈이 녹는다 */
export const MELT_R = 18;
/** 눈보라가 치는 구역은 몬스터 레벨이 이만큼 높다 (경험치도 그만큼) */
export const STORM_LEVEL = 2;

export type FireId = 'foot' | 'wind' | 'ridge';
export interface OpenFire {
  id: FireId;
  name: string;
  x: number;
  y: number;
}
/** 앞에서부터 차례로만 닿을 수 있다 */
export const FIRES: OpenFire[] = [
  { id: 'foot', name: '어귀 화톳불', x: 40, y: 62 },
  { id: 'wind', name: '바람받이 화톳불', x: 18, y: 38 },
  { id: 'ridge', name: '마루 화톳불', x: 54, y: 16 },
];
const AREAS: (OpenArea & { fire: FireId })[] = [
  { id: 'foot', fire: 'foot', name: '고개 어귀', level: 48 },
  { id: 'wind', fire: 'wind', name: '바람받이', level: 50 },
  { id: 'ridge', fire: 'ridge', name: '고개 마루', level: 52 },
];

/** 구역을 나누는 나무 띠의 높이 */
const band = (x: number, k: 0 | 1) => (k ? 25 : 49) + Math.round(1.6 * Math.sin(x / 7 + k));
const zoneOf = (tx: number, ty: number) => (ty > band(tx, 0) + 1 ? 0 : ty > band(tx, 1) + 1 ? 1 : 2);

const ROADS: Pt[][] = [
  [[40, 79], [40, 66], [33, 57], [33, 43], [22, 42], [20, 34], [26, 32], [26, 19], [40, 14], [50, 19]],
  [[40, 66], [60, 66]],
  [[33, 43], [54, 40]],
  [[26, 19], [15, 15]],
  [[20, 34], [12, 32]],
];

interface Base {
  rows: string[];
  open: OpenInfo;
  /** 얼음 밑의 바닥이 길인 칸 */
  path: Set<string>;
}

function build(): Base {
  const b = new Builder(20261230, '.', '.', ':=~', SIZE);
  const { rnd, set, at, keep, isKept, clear, prop, place, chest, foe, stone, g } = b;
  const wood = noiseOf(61);
  const fine = noiseOf(62);
  const path = new Set<string>();
  b.roads(ROADS, () => ':');

  // ---- 구역을 막는 나무 띠와 얼음벽 ----
  const ice = (x: number, y: number) => {
    if (at(x, y) === ':') path.add(`${x},${y}`);
    set(x, y, 'I');
    keep(x, y);
  };
  for (const [k, gap] of [[0, 33], [1, 26]] as [0 | 1, number][]) {
    for (let x = 0; x < SIZE; x++) {
      for (let y = band(x, k) - 1; y <= band(x, k) + 1; y++) {
        if (x >= gap - 2 && x <= gap + 3) ice(x, y);
        else set(x, y, 'T');
        keep(x, y);
      }
    }
  }

  // ---- 화톳불과 길잡이 돌 ----
  for (const f of FIRES) {
    clear(f.x, f.y, 6);
    place(f.id, f.name, f.x, f.y, 5, 'big');
    set(f.x, f.y, 'Y');
    for (const [dx, dy] of [[-5, -3], [5, -3]]) prop('town', 'banner-blue', f.x + dx, f.y + dy);
    prop('town', 'logs', f.x + 3, f.y + 3, 2);
  }
  stone('foot', '고개 어귀', 46, 58, '5');
  stone('wind', '바람받이', 12, 41, '6');
  stone('ridge', '고개 마루', 59, 12, '7');

  /** 얼음에 갇힌 상자: 가까운 화톳불을 살려야 열 수 있다 */
  const frozen = (id: string, x: number, y: number) => {
    clear(x, y, 2);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) ice(x + i, y + j);
    chest(id, x, y);
  };
  frozen('ice-foot', 29, 66);
  frozen('ice-wind', 9, 32);
  frozen('ice-ridge', 65, 20);

  // ---- 1구역 ----
  clear(63, 65, 7);
  place('barracks', '눈에 묻힌 막사', 63, 65, 6, 'big');
  prop('winter', 'cart', 59, 62, 2);
  prop('town', 'barrels', 66, 62);
  prop('town', 'rack', 62, 60, 2);
  prop('dungeon', 'bones', 65, 67, 1, 0);
  chest('barracks', 67, 66);
  foe(61, 64, 'skeleton', { variant: 'icebone' });
  foe(65, 64, 'skeleton', { variant: 'icebone' });
  foe(63, 68, 'skeleton');

  clear(15, 62, 5);
  place('patrol', '얼어붙은 파수병', 15, 62, 5, 'small');
  prop('winter', 'statue', 13, 60, 1, 1, { tall: true });
  prop('dungeon', 'skulls', 17, 60);
  prop('town', 'banner', 11, 62);
  chest('patrol', 15, 59);
  foe(14, 63, 'skeleton', { variant: 'icebone' });
  foe(18, 63, 'slime', { variant: 'snowslime' });

  // ---- 2구역 ----
  clear(58, 38, 7);
  place('camp-wolf', '서리 늑대 소굴', 58, 38, 7, 'camp');
  prop('dungeon', 'bonepile', 54, 35);
  prop('dungeon', 'skulls', 62, 36);
  prop('dungeon', 'bones', 60, 41, 1, 0);
  for (const [x, y] of [[53, 39], [63, 40]] as Pt[]) set(x, y, 'R');
  chest('camp-wolf', 58, 33, 'camp-wolf');
  foe(58, 36, 'wolf', { elite: true, camp: 'camp-wolf' });
  foe(55, 38, 'wolf', { camp: 'camp-wolf', variant: 'frostwolf' });
  foe(61, 38, 'wolf', { camp: 'camp-wolf', variant: 'frostwolf' });
  foe(58, 41, 'wolf', { camp: 'camp-wolf', variant: 'frosthowl' });

  clear(72, 33, 4);
  place('lookout', '끊긴 봉수대', 72, 33, 4, 'small');
  prop('dungeon', 'pillar1', 71, 31, 1, 1, { tall: true });
  prop('town', 'barrel', 74, 33);
  chest('lookout', 73, 30);

  // ---- 3구역 ----
  clear(14, 12, 7);
  place('king', '흰 갈기의 자리', 14, 12, 7, 'big');
  prop('dungeon', 'bonepile', 10, 10);
  prop('dungeon', 'bonepile', 18, 9);
  prop('dungeon', 'bones', 13, 15, 1, 0);
  foe(14, 12, 'wolf', { variant: 'whitemane' });

  clear(38, 8, 5);
  place('gate', '눈에 막힌 북쪽 길', 38, 8, 5, 'small');
  prop('town', 'banner-blue', 34, 7);
  prop('town', 'banner-blue', 42, 7);
  chest('gate', 38, 5);

  // ---- 숲 · 바위 · 얼음 기둥 ----
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (isKept(x, y) || g[y][x] !== '.') continue;
      const edge = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y);
      const n = wood(x / 7, y / 7) * 0.72 + fine(x / 3, y / 3) * 0.28;
      if (edge < 3 + n * 5 || n > 0.61) set(x, y, 'T');
      else {
        const r = rnd();
        if (r < 0.01) set(x, y, 'T');
        else if (r < 0.03) set(x, y, 'R');
        else if (r < 0.036) set(x, y, 'B');
        else if (r < 0.052) set(x, y, 'I');
      }
    }
  }
  // 남쪽 출구
  for (let y = SIZE - 5; y < SIZE; y++) for (let x = 36; x < 46; x++) if (at(x, y) !== ':') set(x, y, x < 39 || x > 42 ? 'T' : '.');
  for (const x of [40, 41]) set(x, SIZE - 1, 'v');
  set(40, SIZE - 4, 'a');

  // 얼음은 언젠가 녹으므로 지날 수 있는 것으로 친다
  b.seal(40, SIZE - 4, '.,', 'T');

  b.herds([40, 76], (c) => c === '.' || c === ':', (x, y, roll) => {
    const z = zoneOf(x, y);
    const kind: NormalKind = roll < [0.5, 0.25, 0.3][z] ? 'slime' : roll < [0.8, 0.75, 0.6][z] ? 'wolf' : 'skeleton';
    return {
      n: 2 + (rnd() < 0.4 ? 1 : 0),
      pick: (i, v) => {
        const variant: VariantId | undefined = kind === 'slime' ? (v < 0.6 ? 'snowslime' : undefined) : kind === 'wolf' ? (z > 0 && i === 0 && v > 0.8 ? 'frosthowl' : v < 0.7 ? 'frostwolf' : undefined) : v < 0.5 ? 'icebone' : undefined;
        return { kind, variant };
      },
    };
  }, 8);

  // 화톳불 둘레는 비워 둔다 (지필 때 몰려온다)
  const { rows, open } = b.done(REV, areaAt, 9);
  open.spawns = open.spawns.filter((s) => !FIRES.some((f) => Math.hypot(s.x - f.x, s.y - f.y) < 10));
  open.fires = FIRES;
  open.buried = open.stones;
  return { rows, open, path };
}

/** 지금 살아 있는 화톳불 (저장을 불러올 때 · 새로 지필 때 lightPass 가 바꾼다) */
let lit: readonly string[] = [];

function areaAt(tx: number, ty: number): OpenArea {
  const a = AREAS[zoneOf(tx, ty)];
  return lit.includes(a.fire) ? a : { id: `${a.id}-storm`, name: `${a.name.replace('고개 ', '')} · 눈보라`, level: a.level + STORM_LEVEL };
}
/** 이 자리에 눈보라가 치나 */
export const stormy = (tx: number, ty: number) => !lit.includes(AREAS[zoneOf(tx, ty)].fire);

const BASE = build();
export const melted = (x: number, y: number, ids: readonly string[]) => FIRES.some((f) => ids.includes(f.id) && Math.hypot(x - f.x, y - f.y) <= MELT_R);

/** 화톳불을 살린 만큼 녹은 지도. 돌은 가까운 화톳불을 살려야 눈 밑에서 드러난다 */
export function passRows(ids: readonly string[]): string[] {
  const rows = BASE.rows.map((r) => [...r]);
  rows.forEach((r, y) => r.forEach((c, x) => {
    if (c === 'I' && melted(x, y, ids)) r[x] = BASE.path.has(`${x},${y}`) ? ':' : '.';
  }));
  for (const s of BASE.open.stones) if (!ids.includes(s.id)) {
    rows[s.y][s.x] = '.';
    rows[s.y + 2][s.x] = '.';
  }
  return rows.map((r) => r.join(''));
}

/** 화톳불의 상태를 지도에 옮긴다. 지도(MAPS.pass)를 그대로 고친다 */
export function lightPass(map: { rows: string[]; open?: OpenInfo }, ids: readonly string[]) {
  lit = FIRES.map((f) => f.id).filter((id) => ids.includes(id));
  map.rows = passRows(lit);
  map.open!.stones = BASE.open.stones.filter((s) => lit.includes(s.id));
  map.open!.heat = FIRES.filter((f) => lit.includes(f.id)).map((f) => ({ x: f.x, y: f.y, r: MELT_R }));
}

export function buildPass(): { rows: string[]; open: OpenInfo } {
  const m = { rows: BASE.rows, open: { ...BASE.open } };
  lightPass(m, []);
  return m;
}

/** 아직 얼음에 갇혀 있는 상자인가 */
export const iced = (rows: readonly string[], c: { x: number; y: number }) => rows[c.y + 1]?.[c.x] === 'I' && rows[c.y - 1]?.[c.x] === 'I';
