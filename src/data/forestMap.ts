/**
 * 넓은 검은 숲 (128×128). 동쪽 입구 → 가운데 갈림길 → 북쪽 늑대 굴 · 서쪽 갱도.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Builder, N, noiseOf, type OpenArea, type OpenInfo, type Pt } from './openKit';

const REV = 2;
const SOUTH: OpenArea = { id: 'south', name: '검은 숲 바깥쪽', level: 12 };
const NORTH: OpenArea = { id: 'north', name: '검은 숲 깊은 곳', level: 14 };

/** 다리 (왼쪽 칸). 폭 2칸 */
const BRIDGES = [22, 64, 98];
function streamY(x: number): number {
  for (const b of BRIDGES) if (Math.abs(x - b - 0.5) <= 5) x = b;
  return Math.round(50 + 3 * Math.sin(x / 13 + 2) + 2 * Math.sin(x / 6));
}

const ROADS: Pt[][] = [
  // 동쪽 입구 → 가운데 갈림길 → 늑대 굴
  [[127, 91], [108, 92], [92, 80], [64, 76], [64, 58], [64, 42], [58, 32], [63, 20], [63, 10]],
  // 서쪽 갱도
  [[64, 76], [44, 74], [22, 66], [0, 61]],
  // 남서쪽 고리
  [[64, 76], [60, 96], [40, 106], [24, 98], [22, 66]],
  [[60, 96], [84, 104], [108, 92]],
  // 동쪽 고리
  [[92, 80], [98, 62], [98, 38], [88, 24], [63, 20]],
  // 서쪽 고리
  [[22, 66], [22, 58], [22, 40], [32, 24], [58, 32]],
];

export function buildForest(): { rows: string[]; open: OpenInfo } {
  const b = new Builder(20261223, '.', '.');
  const { g, rnd, set, keep, isKept, clear, prop, fire, place, chest, foe, stone, stamp, side } = b;
  const wood = noiseOf(21);
  const fine = noiseOf(22);

  b.roads(ROADS, () => ':');

  // ---- 개울과 다리 ----
  for (let x = 0; x < N; x++) {
    const y = streamY(x);
    const bridge = BRIDGES.some((k) => x === k || x === k + 1);
    const y0 = Math.min(y, streamY(Math.min(N - 1, x + 1)));
    const y1 = Math.max(y, streamY(Math.max(0, x - 1))) + 1;
    for (let k = y0; k <= y1; k++) set(x, k, bridge ? '=' : '~');
    for (let k = y0 - 1; k <= y1 + 1; k++) keep(x, k);
  }

  // ---- 큰 명소 ----
  clear(88, 95, 7);
  place('cabin', '사냥꾼의 오두막', 88, 95, 7, 'big');
  prop('town', 'house-c', 84, 93, 4, 3, { tall: true });
  prop('town', 'logs', 90, 91, 2);
  prop('town', 'target', 93, 95);
  prop('town', 'rack', 83, 97, 2);
  prop('forest', 'stump1', 91, 98);
  chest('cabin', 89, 93);
  foe(87, 98, 'slinger');
  foe(92, 97, 'goblin');

  // 달빛 늑대의 터 (data/giants.ts): 가운데는 비워 두고 막히는 것은 가장자리에
  clear(38, 38, 9);
  clear(37, 33, 9);
  place('bones', '늑대 뼈밭', 38, 38, 8, 'big');
  for (const [x, y, t] of [[33, 35, 'bones'], [41, 34, 'skull'], [36, 41, 'bones'], [43, 39, 'bones'], [41, 42, 'skull'], [35, 38, 'stain']] as [number, number, string][]) prop('dungeon', t, x, y, 1, 0);
  prop('dungeon', 'bonepile', 46, 38);
  prop('dungeon', 'bonepile', 34, 44);
  prop('forest', 'dead1', 47, 33, 1, 1, { tall: true });
  prop('forest', 'dead4', 30, 43, 1, 1, { tall: true });
  chest('bones', 38, 43);
  foe(36, 37, 'wolf', { variant: 'howler' });
  foe(41, 40, 'wolf');
  foe(38, 41, 'wolf', { variant: 'blood' });
  foe(34, 39, 'wolf');

  // ---- 야영지 셋 ----
  const camp = (id: string, name: string, cx: number, cy: number, howler: boolean) => {
    clear(cx, cy, 8);
    place(id, name, cx, cy, 7, 'camp');
    fire(cx, cy);
    prop('town', 'logs', cx - 3, cy + 1, 2);
    prop('town', 'banner', cx - 2, cy - 5);
    prop('town', 'banner', cx + 3, cy - 5);
    prop('town', 'target', cx + 5, cy - 3);
    prop('town', 'barrels', cx - 5, cy - 3);
    prop('forest', 'biglog', cx + 2, cy + 4, 3, 1, { tall: true });
    prop('dungeon', 'bones', cx - 3, cy + 4, 1, 0);
    chest(id, cx + 1, cy - 5, id);
    foe(cx, cy - 3, 'goblin', { elite: true, camp: id });
    foe(cx - 4, cy - 1, 'slinger', { camp: id });
    foe(cx + 4, cy, 'slinger', { camp: id, variant: 'bomber' });
    foe(cx - 2, cy + 3, 'goblin', { camp: id });
    if (howler) foe(cx + 1, cy + 5, 'wolf', { camp: id, variant: 'howler' });
  };
  camp('camp-east', '투석병 야영지', 112, 62, false);
  camp('camp-north', '벼랑 아래 야영지', 78, 36, true);
  camp('camp-west', '늑대 길들이는 야영지', 10, 84, true);

  // ---- 들판 강적 ----
  clear(14, 20, 8);
  place('king', '은빛 우두머리의 바위', 14, 20, 7, 'big');
  for (const [x, y] of [[10, 15], [11, 15], [12, 14], [13, 14], [15, 14], [16, 14], [18, 15], [19, 16], [8, 18], [8, 23]] as Pt[]) set(x, y, 'R');
  prop('dungeon', 'skulls', 14, 16);
  prop('dungeon', 'bones', 12, 23, 1, 0);
  prop('dungeon', 'bones', 18, 21, 1, 0);
  foe(14, 21, 'wolf', { variant: 'silver' });

  // ---- 작은 명소 ----
  clear(44, 92, 7);
  place('pond', '달빛 연못', 44, 92, 6, 'small');
  for (let y = 88; y <= 96; y++) for (let x = 38; x <= 50; x++) if (Math.hypot((x - 44) / 4.6, (y - 92) / 3) < 1) set(x, y, '~');
  prop('forest', 'reed0', 39, 95, 1, 0);
  prop('forest', 'reed1', 49, 90, 1, 0);

  clear(80, 63, 4);
  place('ring', '버섯 고리', 80, 63, 4, 'small');
  for (let i = 0; i < 10; i++) prop('forest', ['shroom0', 'shroom2', 'shroom3', 'shroom4', 'shroom5'][i % 5], 80 + Math.round(Math.cos((i * Math.PI) / 5) * 3), 63 + Math.round(Math.sin((i * Math.PI) / 5) * 3), 1, 0);
  chest('ring', 80, 62);

  clear(110, 24, 6);
  place('tower', '무너진 파수탑', 110, 24, 5, 'small');
  prop('dungeon', 'pillar0', 107, 21, 1, 1, { tall: true });
  prop('dungeon', 'pillar1', 113, 21);
  prop('dungeon', 'pillar1', 107, 27);
  prop('dungeon', 'pillar0', 113, 27, 1, 1, { tall: true });
  prop('mine', 'rubble', 109, 27, 1, 0);
  chest('tower', 110, 23);

  clear(42, 62, 5);
  place('biglog', '쓰러진 거목', 42, 62, 5, 'small');
  prop('forest', 'biglog', 40, 61, 3, 1, { tall: true });
  prop('forest', 'mosslog', 43, 64, 2);
  prop('forest', 'stump1', 38, 63);
  chest('biglog', 42, 59);

  clear(114, 110, 5);
  place('grave', '사냥꾼들의 무덤', 114, 110, 5, 'small');
  for (const x of [111, 114, 117]) prop('town', 'wall', x, 108, 1, 1, { tall: true });
  prop('dungeon', 'skulls', 113, 112);
  prop('forest', 'dead3', 118, 112, 1, 1, { tall: true });

  clear(90, 9, 5);
  place('altar', '이끼 낀 제단', 90, 9, 4, 'small');
  prop('dungeon', 'pillar0', 87, 8, 1, 1, { tall: true });
  prop('dungeon', 'pillar0', 93, 8, 1, 1, { tall: true });
  prop('forest', 'mosslog', 89, 7, 2);
  chest('altar', 90, 10);

  clear(66, 114, 6);
  place('kiln', '숯가마터', 66, 114, 5, 'small');
  fire(66, 113);
  prop('town', 'logs', 62, 113, 2);
  prop('town', 'logs', 69, 112, 2);
  prop('town', 'cart', 63, 117, 2);
  prop('mine', 'coal', 68, 117, 2);

  clear(108, 80, 4);
  place('cart', '부서진 짐마차', 108, 80, 4, 'small');
  prop('town', 'cart', 107, 79, 2);
  prop('town', 'barrel', 110, 81);
  chest('cart', 110, 78);

  clear(36, 10, 5);
  place('web', '거미줄 빈터', 36, 10, 5, 'small');
  prop('forest', 'web', 33, 9, 2);
  prop('forest', 'web', 38, 10, 2);
  prop('dungeon', 'bones', 36, 12, 1, 0);
  chest('web', 36, 8);

  clear(24, 114, 6, ',');
  place('fireflies', '반딧불 빈터', 24, 114, 5, 'small');
  chest('fireflies', 24, 111);

  stone('cross', '숲속 갈림길', 70, 71, '5');
  stone('west', '갱도 가는 길', 28, 70, '6');
  stone('north', '늑대 굴 앞', 69, 24, '7');

  // ---- 늑대 굴 ----
  stamp(56, 3, ['TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', 'TTTRRRRRRRRRRTTT', '...RRRROORRRR...', '......::::......', ' ......::c.....', '  .....::.....']);
  place('den', '늑대 굴', 63, 10, 5, 'cave');

  // ---- 숲 ----
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (isKept(x, y) || g[y][x] !== '.') continue;
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      const n = wood(x / 8, y / 8) * 0.72 + fine(x / 3.2, y / 3.2) * 0.28;
      if (edge < 3 + n * 6 || n > 0.565) set(x, y, 'T');
      else {
        const r = rnd();
        if (r < 0.022) set(x, y, 'T');
        else if (r < 0.028) set(x, y, 'R');
        else if (r < 0.044) set(x, y, 'B');
        else if (r < 0.052) set(x, y, ',');
      }
    }
  }

  side(N - 1, 90, 1, '<', 'a');
  side(0, 60, -1, 'U', 'd');
  place('mine', '무너졌던 갱도', 5, 61, 5, 'cave');
  b.seal(123, 91, '.,', 'T');

  const areaAt = (_tx: number, ty: number) => (ty > streamY(Math.min(N - 1, Math.max(0, Math.round(_tx)))) ? SOUTH : NORTH);
  b.herds([123, 91], (c) => c !== '=', (x, y, roll) => {
    const deep = areaAt(x, y) === NORTH;
    if (roll < (deep ? 0.68 : 0.5)) return { n: 2 + (rnd() < 0.5 ? 1 : 0), pick: (i, v) => ({ kind: 'wolf', variant: i === 0 && v < 0.16 ? 'howler' : v > (deep ? 0.72 : 0.86) ? 'blood' : undefined }) };
    if (roll < 0.9) return { n: 2 + (rnd() < 0.4 ? 1 : 0), pick: (i, v) => (i === 0 ? { kind: 'slinger', variant: v < 0.35 ? 'bomber' : undefined } : { kind: 'goblin', variant: v < 0.3 ? 'lancer' : undefined }) };
    return { n: 2, pick: (_i, v) => ({ kind: 'slime', variant: v < 0.5 ? 'poison' : undefined }) };
  });
  return b.done(REV, areaAt, 9);
}
