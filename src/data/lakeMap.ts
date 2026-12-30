/**
 * 얼어붙은 호수 (128×128, 확장팩 「긴 겨울」 2막). 남쪽 기슭 → 호수 위 두 구역 → 북쪽의 가라앉은 초소 → 얼어붙은 부단장.
 * 구역 사이는 얼음 둑(I)과 바위(R)로 막혀 있고, 화톳불을 살리면 길목의 얼음이 녹는다 (data/frozen.ts).
 * 호수 위에는 살얼음이 있다: 오래 서 있으면 깨진다. 눈이 다져진 길 위는 안전하다.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Frozen, type FrozenArea, type FrozenBase, type OpenFire } from './frozen';
import { Builder, noiseOf, type OpenInfo, type Pt } from './openKit';
import type { VariantId } from './variants';
import type { NormalKind } from './foes';

const REV = 1;
const SIZE = 128;

export type LakeFireId = 'shore' | 'angler' | 'isle' | 'post';
/** 앞에서부터 차례로만 닿을 수 있다 */
export const LAKE_FIRES: OpenFire<LakeFireId>[] = [
  { id: 'shore', name: '기슭 화톳불', x: 64, y: 110, trials: ['brute'] },
  { id: 'angler', name: '낚시터 화톳불', x: 46, y: 82, trials: ['crack'] },
  { id: 'isle', name: '섬 화톳불', x: 82, y: 52, trials: ['logs', 'gust'] },
  { id: 'post', name: '초소 화톳불', x: 60, y: 19, trials: ['brute', 'crack'] },
];
const AREAS: FrozenArea[] = [
  { id: 'shore', fire: 'shore', name: '호수 기슭', level: 64, hard: 70 },
  { id: 'angler', fire: 'angler', name: '얼음 낚시터', level: 66, hard: 71 },
  { id: 'isle', fire: 'isle', name: '갈라진 얼음판', level: 69, hard: 73 },
  { id: 'post', fire: 'post', name: '가라앉은 초소', level: 72, hard: 74 },
];

/** 구역을 나누는 얼음 둑의 높이 (남쪽부터) 와 길목 */
const BANDS = [98, 68, 37];
const GAPS = [62, 50, 81];
const band = (x: number, k: number) => BANDS[k] + Math.round(1.5 * Math.sin(x / 8 + k * 2));
const zoneOf = (tx: number, ty: number) => {
  const z = BANDS.findIndex((_, k) => ty > band(tx, k) + 1);
  return z < 0 ? BANDS.length : z;
};

const ROADS: Pt[][] = [
  [[64, 127], [64, 114], [62, 104], [62, 94], [50, 88], [50, 78], [50, 60], [64, 58], [80, 58], [81, 46], [81, 30], [66, 26], [60, 26], [60, 12], [60, 0]],
  [[64, 114], [84, 112], [104, 108]],
  [[64, 114], [48, 114], [30, 110]],
  [[62, 92], [84, 88], [104, 84]],
  [[50, 88], [34, 88], [18, 84]],
  [[50, 60], [36, 56], [20, 50]],
  [[80, 58], [98, 58], [110, 52]],
  [[66, 26], [42, 22], [24, 18]],
  [[81, 30], [98, 24], [108, 18]],
];

const shoreline = noiseOf(81);
/** 뭍: 호수 바깥과 섬 */
const land = (x: number, y: number) => {
  const r = Math.hypot((x - 64) / 60, (y - 62) / 41) + (shoreline(x / 9, y / 9) - 0.5) * 0.22;
  return r > 1 || Math.hypot(x - 82, y - 52) < 8.5 + shoreline(x / 3, y / 3) * 2;
};
const thin = new Set<string>();
/** 바닥: 0 = 눈 쌓인 뭍, 1 = 얼음, 2 = 살얼음 */
export const lakeIce = (x: number, y: number): 0 | 1 | 2 => (thin.has(`${x},${y}`) ? 2 : land(x, y) ? 0 : 1);

function build(areaAt: OpenInfo['areaAt']): FrozenBase {
  const b = new Builder(20270214, '.', '.', ':=~', SIZE);
  const { rnd, set, at, keep, isKept, clear, prop, place, chest, foe, stone, g } = b;
  const wood = noiseOf(82);
  const fine = noiseOf(83);
  const melt = noiseOf(84);
  const path = new Set<string>();
  b.roads(ROADS, () => ':');

  const ice = (x: number, y: number) => {
    if (at(x, y) === ':') path.add(`${x},${y}`);
    set(x, y, 'I');
    keep(x, y);
  };
  const nearFire = (x: number, y: number) => LAKE_FIRES.some((f) => Math.hypot(x - f.x, y - f.y) < 20);
  // ---- 얼음 둑: 화톳불이 녹일 수 있는 자리는 길목만 얼음이고 나머지는 바위 ----
  for (const [k, gap] of GAPS.entries()) {
    for (let x = 0; x < SIZE; x++) {
      for (let y = band(x, k) - 1; y <= band(x, k) + 1; y++) {
        if (x >= gap - 2 && x <= gap + 3) ice(x, y);
        else if (nearFire(x, y)) set(x, y, 'R');
        else ice(x, y);
        keep(x, y);
      }
    }
  }
  // 북쪽 끝: 망루로 가는 길
  for (let x = 48; x < 74; x++) for (let y = 0; y <= 5; y++) {
    if (x >= 58 && x <= 63) {
      if (y >= 3) ice(x, y);
      else set(x, y, x === 60 || x === 61 ? ':' : 'T');
    } else set(x, y, 'T');
    keep(x, y);
  }

  // ---- 화톳불과 길잡이 돌 ----
  for (const f of LAKE_FIRES) {
    clear(f.x, f.y, 6);
    place(f.id, f.name, f.x, f.y, 5, 'big');
    set(f.x, f.y, 'Y');
    for (const [dx, dy] of [[-5, -3], [5, -3]]) prop('town', 'banner-blue', f.x + dx, f.y + dy);
    prop('town', 'logs', f.x + 3, f.y + 3, 2);
  }
  stone('shore', '호수 기슭', 72, 108, '5');
  stone('angler', '얼음 낚시터', 38, 80, '6');
  stone('isle', '갈라진 얼음판', 90, 50, '7');
  stone('post', '가라앉은 초소', 52, 21, '8');

  /** 얼음에 갇힌 상자: 가까운 화톳불을 살려야 열 수 있다 */
  const frozen = (id: string, x: number, y: number) => {
    clear(x, y, 2);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) ice(x + i, y + j);
    chest(id, x, y);
  };
  frozen('ice-shore', 52, 106);
  frozen('ice-angler', 58, 78);
  frozen('ice-isle', 74, 46);
  frozen('ice-post', 70, 14);

  // ---- 1구역: 기슭 ----
  clear(88, 112, 6);
  place('wreck', '뒤집힌 썰매', 88, 112, 6, 'big');
  prop('town', 'cart', 85, 109, 2);
  prop('town', 'barrels', 91, 110);
  prop('town', 'logs', 90, 115, 2);
  chest('wreck', 92, 113);
  clear(108, 107, 5);
  place('nets', '언 그물 말리는 터', 108, 107, 5, 'small');
  prop('town', 'rack', 106, 104, 2);
  prop('town', 'barrel', 111, 106);
  chest('nets', 109, 104);
  foe(107, 109, 'fox');
  foe(110, 109, 'fox');
  clear(28, 110, 6);
  place('camp-fox', '여우 굴', 28, 110, 6, 'camp');
  prop('dungeon', 'bones', 26, 113, 1, 0);
  prop('dungeon', 'bonepile', 32, 107);
  for (const [x, y] of [[24, 107], [23, 111]] as Pt[]) set(x, y, 'R');
  chest('camp-fox', 27, 106, 'camp-fox');
  foe(28, 109, 'fox', { elite: true, camp: 'camp-fox' });
  foe(25, 110, 'fox', { camp: 'camp-fox' });
  foe(31, 110, 'fox', { camp: 'camp-fox' });
  foe(28, 113, 'fox', { camp: 'camp-fox' });

  // ---- 2구역: 낚시터 ----
  clear(104, 84, 7);
  place('holes', '숨구멍 낚시터', 104, 84, 7, 'big');
  for (const [x, y] of [[100, 81], [108, 82], [101, 88], [108, 87]] as Pt[]) for (let i = 0; i < 2; i++) set(x + i, y, '~');
  prop('town', 'barrel', 105, 80);
  prop('town', 'barrels', 98, 85);
  chest('holes', 104, 89);
  clear(18, 84, 6);
  place('camp-bear', '곰 발톱 자국', 18, 84, 6, 'camp');
  prop('dungeon', 'bonepile', 14, 82);
  prop('dungeon', 'skulls', 21, 80);
  prop('dungeon', 'bones', 19, 87, 1, 0);
  chest('camp-bear', 17, 80, 'camp-bear');
  foe(18, 83, 'bear', { elite: true, camp: 'camp-bear' });
  foe(15, 85, 'bear', { camp: 'camp-bear' });
  foe(21, 86, 'fox', { camp: 'camp-bear' });
  foe(15, 88, 'fox', { camp: 'camp-bear' });
  clear(76, 78, 4);
  place('sleigh', '얼음 속 나룻배', 76, 78, 4, 'small');
  prop('town', 'logs', 74, 76, 2);
  chest('sleigh', 78, 76);
  foe(76, 80, 'spirit', { variant: 'frostwisp' });

  // ---- 3구역: 갈라진 얼음판 ----
  clear(20, 50, 6);
  place('mast', '갇힌 배의 돛대', 20, 50, 6, 'big');
  prop('dungeon', 'pillar0', 18, 47, 1, 1, { tall: true });
  prop('town', 'cart', 22, 47, 2);
  prop('town', 'barrel', 16, 52);
  chest('mast', 24, 52);
  foe(18, 54, 'skeleton', { variant: 'drowned' });
  foe(23, 55, 'skeleton', { variant: 'drowned' });
  clear(110, 52, 7);
  place('king', '늙은 곰의 자리', 110, 52, 7, 'big');
  prop('dungeon', 'bonepile', 106, 48);
  prop('dungeon', 'bonepile', 114, 49);
  prop('dungeon', 'bones', 109, 56, 1, 0);
  foe(110, 52, 'bear', { variant: 'oldbear' });
  clear(36, 44, 4);
  place('lantern', '꺼진 뱃길 등불', 36, 44, 4, 'small');
  prop('dungeon', 'pillar1', 35, 42, 1, 1, { tall: true });
  chest('lantern', 38, 42);
  foe(37, 46, 'spirit', { variant: 'frostwisp' });
  foe(34, 46, 'spirit', { variant: 'frostwisp' });

  // ---- 4구역: 가라앉은 초소 ----
  clear(24, 18, 7);
  place('camp-post', '얼음 속의 막사', 24, 18, 7, 'camp');
  prop('town', 'rack', 19, 15, 2);
  prop('town', 'banner-blue', 29, 15);
  prop('town', 'banner-blue', 21, 22);
  prop('dungeon', 'skulls', 28, 22);
  chest('camp-post', 24, 13, 'camp-post');
  foe(24, 17, 'skeleton', { elite: true, camp: 'camp-post' });
  foe(21, 18, 'skeleton', { camp: 'camp-post', variant: 'drowned' });
  foe(27, 18, 'skeleton', { camp: 'camp-post', variant: 'drowned' });
  foe(22, 21, 'skeleton', { camp: 'camp-post', variant: 'icebone' });
  foe(26, 21, 'spirit', { camp: 'camp-post', variant: 'frostwisp' });
  clear(108, 18, 6);
  place('belfry', '기울어진 종탑', 108, 18, 6, 'big');
  prop('dungeon', 'pillar0', 105, 15, 1, 1, { tall: true });
  prop('dungeon', 'pillar1', 111, 15, 1, 1, { tall: true });
  prop('town', 'banner-blue', 108, 13);
  chest('belfry', 112, 18);
  clear(40, 30, 4);
  place('grave', '이름 새긴 얼음', 40, 30, 4, 'small');
  prop('dungeon', 'pillar1', 38, 28, 1, 1, { tall: true });
  prop('dungeon', 'pillar0', 42, 28, 1, 1, { tall: true });
  chest('grave', 40, 27);
  foe(40, 32, 'skeleton', { variant: 'drowned' });

  // ---- 숲(뭍) · 바위 · 얼음 기둥 · 숨구멍 · 살얼음 ----
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (isKept(x, y) || g[y][x] !== '.') continue;
      const edge = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y);
      const n = wood(x / 7, y / 7) * 0.72 + fine(x / 3, y / 3) * 0.28;
      const r = rnd();
      if (land(x, y)) {
        if (edge < 3 + n * 5 || n > 0.6) set(x, y, 'T');
        else if (r < 0.012) set(x, y, 'T');
        else if (r < 0.035) set(x, y, 'R');
        continue;
      }
      if (edge < 2) set(x, y, 'I');
      else if (n > 0.7) set(x, y, '~');
      else if (n > 0.665 || r < 0.012) set(x, y, 'I');
      else if (melt(x / 6, y / 6) > 0.6 && !LAKE_FIRES.some((f) => Math.hypot(x - f.x, y - f.y) < 9)) thin.add(`${x},${y}`);
    }
  }
  for (let y = SIZE - 5; y < SIZE; y++) for (let x = 60; x < 70; x++) if (at(x, y) !== ':') set(x, y, x < 63 || x > 66 ? 'T' : '.');
  for (const x of [64, 65]) set(x, SIZE - 1, 'v');
  set(64, SIZE - 4, 'a');
  for (const x of [60, 61]) set(x, 0, '^');
  set(60, 7, 'c');

  b.seal(64, SIZE - 4, '.,', 'I');

  b.herds([64, 124], (c) => c === '.' || c === ':', (x, y, roll) => {
    const z = zoneOf(x, y);
    const [fox, bear, wisp] = [[0.55, 0.75, 0.85], [0.4, 0.65, 0.85], [0.3, 0.55, 0.8], [0.15, 0.35, 0.55]][z];
    const kind: NormalKind = roll < fox ? 'fox' : roll < bear ? 'bear' : roll < wisp ? 'spirit' : 'skeleton';
    return {
      n: kind === 'bear' ? 1 + (rnd() < 0.35 ? 1 : 0) : 2 + (rnd() < 0.45 ? 1 : 0) + (z > 1 && kind === 'fox' ? 1 : 0),
      pick: (_, v) => {
        const variant: VariantId | undefined = kind === 'spirit' ? 'frostwisp' : kind === 'skeleton' ? (v < 0.6 ? 'drowned' : 'icebone') : undefined;
        return { kind, variant };
      },
    };
  }, 8);

  // 화톳불 둘레는 비워 둔다 (지필 때 몰려온다)
  const { rows, open } = b.done(REV, areaAt, 9);
  open.spawns = open.spawns.filter((s) => !LAKE_FIRES.some((f) => Math.hypot(s.x - f.x, s.y - f.y) < 10));
  open.fires = LAKE_FIRES;
  open.buried = open.stones;
  return { rows, open, path };
}

export const LAKE = new Frozen(LAKE_FIRES, AREAS, zoneOf, build);
