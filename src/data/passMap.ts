/**
 * 눈 덮인 고개 (128×128, 확장팩 「긴 겨울」 1막). 남쪽 입구 → 화톳불 다섯 → 북쪽 끝의 서리뿔 큰사슴.
 * 구역 사이는 나무 띠와 얼음벽(I)으로 막혀 있고, 화톳불을 살리면 둘레의 얼음이 녹아 다음 구역으로 갈 수 있다.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Builder, noiseOf, type OpenArea, type OpenInfo, type Pt } from './openKit';
import type { VariantId } from './variants';
import type { NormalKind } from './foes';
import { winterHard } from '../systems/levels';

const REV = 2;
const SIZE = 128;
/** 화톳불을 살리면 이만큼(칸) 눈이 녹는다 */
export const MELT_R = 18;
/** 눈보라가 치는 구역은 몬스터 레벨이 이만큼 높다 (경험치도 그만큼) */
export const STORM_LEVEL = 2;

export type FireId = 'foot' | 'wind' | 'ridge' | 'cliff' | 'brink';
/** 지킬 때 더 붙는 조건. logs: 장작을 날라 와야 불길이 오른다 · gust: 돌풍 때 몸으로 막아야 한다 */
export type FireTrial = 'logs' | 'gust';
export interface OpenFire {
  id: FireId;
  name: string;
  x: number;
  y: number;
  trial?: FireTrial;
}
/** 앞에서부터 차례로만 닿을 수 있다 */
export const FIRES: OpenFire[] = [
  { id: 'foot', name: '어귀 화톳불', x: 64, y: 110 },
  { id: 'wind', name: '바람받이 화톳불', x: 42, y: 86 },
  { id: 'ridge', name: '마루 화톳불', x: 78, y: 61 },
  { id: 'cliff', name: '벼랑 화톳불', x: 88, y: 36, trial: 'logs' },
  { id: 'brink', name: '끝 화톳불', x: 50, y: 15, trial: 'gust' },
];
const AREAS: (OpenArea & { fire: FireId; hard: number })[] = [
  { id: 'foot', fire: 'foot', name: '고개 어귀', level: 48, hard: 60 },
  { id: 'wind', fire: 'wind', name: '바람받이', level: 50, hard: 61 },
  { id: 'ridge', fire: 'ridge', name: '고개 마루', level: 53, hard: 62 },
  { id: 'cliff', fire: 'cliff', name: '얼음 벼랑', level: 56, hard: 63 },
  { id: 'brink', fire: 'brink', name: '고개 끝', level: 59, hard: 64 },
];

/** 구역을 나누는 나무 띠의 높이 (남쪽부터) */
const BANDS = [97, 73, 50, 25];
const band = (x: number, k: number) => BANDS[k] + Math.round(1.6 * Math.sin(x / 7 + k));
const zoneOf = (tx: number, ty: number) => {
  const z = BANDS.findIndex((_, k) => ty > band(tx, k) + 1);
  return z < 0 ? BANDS.length : z;
};
/** 나무 띠의 얼음벽 자리 */
const GAPS = [57, 50, 76, 76];

const ROADS: Pt[][] = [
  [[64, 127], [64, 114], [57, 105], [57, 91], [46, 90], [44, 82], [50, 80], [50, 67], [64, 62], [76, 64], [76, 44], [88, 40], [84, 30], [76, 27], [76, 20], [60, 19], [50, 19], [50, 12], [50, 0]],
  [[64, 114], [84, 114], [104, 110]],
  [[57, 91], [78, 88], [100, 90]],
  [[50, 67], [39, 63], [22, 60]],
  [[44, 82], [36, 80], [20, 84]],
  [[76, 44], [58, 40], [36, 38], [20, 40]],
  [[88, 40], [108, 38]],
  [[76, 20], [100, 14]],
  [[50, 19], [30, 14]],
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
  for (const [k, gap] of GAPS.entries()) {
    for (let x = 0; x < SIZE; x++) {
      for (let y = band(x, k) - 1; y <= band(x, k) + 1; y++) {
        if (x >= gap - 2 && x <= gap + 3) ice(x, y);
        else set(x, y, 'T');
        keep(x, y);
      }
    }
  }

  // 북쪽 끝: 큰사슴에게 가는 길
  for (let x = 40; x < 61; x++) for (let y = 0; y <= 5; y++) {
    if (x >= 48 && x <= 53) {
      if (y >= 3) ice(x, y);
      else set(x, y, x === 50 || x === 51 ? ':' : 'T');
    } else set(x, y, 'T');
    keep(x, y);
  }

  // ---- 화톳불과 길잡이 돌 ----
  for (const f of FIRES) {
    clear(f.x, f.y, 6);
    place(f.id, f.name, f.x, f.y, 5, 'big');
    set(f.x, f.y, 'Y');
    for (const [dx, dy] of [[-5, -3], [5, -3]]) prop('town', 'banner-blue', f.x + dx, f.y + dy);
    prop('town', 'logs', f.x + 3, f.y + 3, 2);
  }
  stone('foot', '고개 어귀', 70, 106, '5');
  stone('wind', '바람받이', 36, 89, '6');
  stone('ridge', '고개 마루', 84, 58, '7');
  stone('cliff', '얼음 벼랑', 94, 32, '8');
  stone('brink', '고개 끝', 43, 17, '9');

  /** 얼음에 갇힌 상자: 가까운 화톳불을 살려야 열 수 있다 */
  const frozen = (id: string, x: number, y: number) => {
    clear(x, y, 2);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) ice(x + i, y + j);
    chest(id, x, y);
  };
  frozen('ice-foot', 50, 106);
  frozen('ice-wind', 33, 80);
  frozen('ice-ridge', 89, 67);
  frozen('ice-cliff', 100, 42);
  frozen('ice-brink', 60, 9);

  // ---- 1구역 ----
  clear(87, 113, 7);
  place('barracks', '눈에 묻힌 막사', 87, 113, 6, 'big');
  prop('town', 'cart', 83, 110, 2);
  prop('town', 'barrels', 90, 110);
  prop('town', 'rack', 86, 108, 2);
  prop('dungeon', 'bones', 89, 115, 1, 0);
  chest('barracks', 91, 114);
  foe(85, 112, 'skeleton', { variant: 'icebone' });
  foe(89, 112, 'skeleton', { variant: 'icebone' });
  foe(87, 116, 'skeleton');

  clear(39, 110, 5);
  place('patrol', '얼어붙은 파수병', 39, 110, 5, 'small');
  prop('dungeon', 'pillar0', 37, 108, 1, 1, { tall: true });
  prop('dungeon', 'skulls', 41, 108);
  prop('town', 'banner', 35, 110);
  chest('patrol', 39, 107);
  foe(38, 111, 'skeleton', { variant: 'icebone' });
  foe(42, 111, 'slime', { variant: 'snowslime' });

  // ---- 2구역 ----
  clear(82, 86, 7);
  place('camp-wolf', '서리 늑대 소굴', 82, 86, 7, 'camp');
  prop('dungeon', 'bonepile', 78, 83);
  prop('dungeon', 'skulls', 86, 84);
  prop('dungeon', 'bones', 84, 89, 1, 0);
  for (const [x, y] of [[77, 87], [87, 88]] as Pt[]) set(x, y, 'R');
  chest('camp-wolf', 82, 81, 'camp-wolf');
  foe(82, 84, 'wolf', { elite: true, camp: 'camp-wolf' });
  foe(79, 86, 'wolf', { camp: 'camp-wolf', variant: 'frostwolf' });
  foe(85, 86, 'wolf', { camp: 'camp-wolf', variant: 'frostwolf' });
  foe(82, 89, 'wolf', { camp: 'camp-wolf', variant: 'frosthowl' });

  clear(96, 81, 4);
  place('lookout', '끊긴 봉수대', 96, 81, 4, 'small');
  prop('dungeon', 'pillar1', 95, 79, 1, 1, { tall: true });
  prop('town', 'barrel', 98, 81);
  chest('lookout', 97, 78);

  // ---- 3구역 ----
  clear(38, 60, 7);
  place('king', '흰 갈기의 자리', 38, 60, 7, 'big');
  prop('dungeon', 'bonepile', 34, 58);
  prop('dungeon', 'bonepile', 42, 57);
  prop('dungeon', 'bones', 37, 63, 1, 0);
  foe(38, 60, 'wolf', { variant: 'whitemane' });

  clear(62, 56, 5);
  place('gate', '바람 막힌 옛 초소', 62, 56, 5, 'small');
  prop('town', 'banner-blue', 58, 55);
  prop('town', 'banner-blue', 66, 55);
  chest('gate', 62, 53);

  // ---- 넓어진 곳 ----
  clear(104, 110, 5);
  place('sled', '버려진 썰매', 104, 110, 5, 'small');
  prop('town', 'cart', 103, 108, 2);
  prop('town', 'barrel', 107, 109);
  chest('sled', 106, 112);
  clear(100, 90, 5);
  place('hollow', '얼음 웅덩이', 100, 90, 5, 'small');
  for (const [x, y] of [[97, 88], [103, 89], [98, 93], [102, 93]] as Pt[]) set(x, y, 'I');
  chest('hollow', 100, 87);
  foe(100, 91, 'slime', { variant: 'snowslime' });
  foe(98, 90, 'slime', { variant: 'snowslime' });
  clear(20, 84, 5);
  place('shrine', '눈 덮인 돌무덤', 20, 84, 5, 'small');
  prop('dungeon', 'pillar0', 18, 82, 1, 1, { tall: true });
  prop('dungeon', 'pillar1', 22, 82, 1, 1, { tall: true });
  chest('shrine', 20, 81);
  foe(18, 85, 'skeleton', { variant: 'icebone' });
  foe(22, 85, 'skeleton', { variant: 'icebone' });

  // ---- 4구역: 얼음 벼랑 ----
  clear(36, 38, 7);
  place('camp-bone', '얼어붙은 진지', 36, 38, 7, 'camp');
  prop('town', 'rack', 31, 35, 2);
  prop('town', 'banner', 41, 35);
  prop('dungeon', 'skulls', 32, 41);
  prop('dungeon', 'bonepile', 40, 42);
  chest('camp-bone', 36, 33, 'camp-bone');
  foe(36, 36, 'skeleton', { elite: true, camp: 'camp-bone' });
  foe(33, 38, 'skeleton', { camp: 'camp-bone', variant: 'icebone' });
  foe(39, 38, 'skeleton', { camp: 'camp-bone', variant: 'icebone' });
  foe(34, 41, 'wolf', { camp: 'camp-bone', variant: 'frostwolf' });
  foe(38, 41, 'wolf', { camp: 'camp-bone', variant: 'frosthowl' });
  clear(108, 38, 5);
  place('fall', '얼어붙은 폭포', 108, 38, 5, 'small');
  for (const x of [105, 106, 107, 109, 110, 111]) set(x, 34, 'I');
  chest('fall', 110, 37);
  foe(107, 40, 'wolf', { variant: 'frosthowl' });
  foe(110, 40, 'wolf', { variant: 'frostwolf' });

  // ---- 5구역: 고개 끝 ----
  clear(100, 14, 6);
  place('camp-pack', '굶주린 무리', 100, 14, 6, 'camp');
  prop('dungeon', 'bonepile', 96, 11);
  prop('dungeon', 'bonepile', 104, 12);
  prop('dungeon', 'bones', 100, 17, 1, 0);
  chest('camp-pack', 100, 10, 'camp-pack');
  foe(100, 13, 'wolf', { elite: true, camp: 'camp-pack' });
  foe(97, 14, 'wolf', { camp: 'camp-pack', variant: 'frosthowl' });
  foe(103, 14, 'wolf', { camp: 'camp-pack', variant: 'frosthowl' });
  foe(98, 17, 'wolf', { camp: 'camp-pack', variant: 'frostwolf' });
  foe(102, 17, 'wolf', { camp: 'camp-pack', variant: 'frostwolf' });
  clear(26, 14, 5);
  place('herd', '뿔 자국 난 나무', 26, 14, 5, 'small');
  prop('dungeon', 'bones', 25, 16, 1, 0);
  chest('herd', 24, 12);
  foe(27, 15, 'skeleton', { variant: 'icebone' });
  foe(24, 15, 'slime', { variant: 'snowslime' });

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
  // 남쪽 출구 · 북쪽 출구
  for (let y = SIZE - 5; y < SIZE; y++) for (let x = 60; x < 70; x++) if (at(x, y) !== ':') set(x, y, x < 63 || x > 66 ? 'T' : '.');
  for (const x of [64, 65]) set(x, SIZE - 1, 'v');
  set(64, SIZE - 4, 'a');
  for (const x of [50, 51]) set(x, 0, '^');
  set(50, 7, 'c');

  // 얼음은 언젠가 녹으므로 지날 수 있는 것으로 친다
  b.seal(64, SIZE - 4, '.,', 'T');

  b.herds([64, 124], (c) => c === '.' || c === ':', (x, y, roll) => {
    const z = zoneOf(x, y);
    const kind: NormalKind = roll < [0.5, 0.25, 0.3, 0.2, 0.15][z] ? 'slime' : roll < [0.8, 0.75, 0.6, 0.5, 0.65][z] ? 'wolf' : 'skeleton';
    return {
      n: 2 + (rnd() < 0.4 ? 1 : 0) + (z > 2 ? 1 : 0),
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
  const { id, fire, name, level, hard } = AREAS[zoneOf(tx, ty)];
  const lv = winterHard() ? hard : level;
  return lit.includes(fire) ? { id, name, level: lv } : { id: `${id}-storm`, name: `${name.replace('고개 ', '')} · 눈보라`, level: lv + STORM_LEVEL };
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
