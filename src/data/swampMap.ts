/**
 * 넓은 안개 늪 (128×128). 물 위에 흩어진 섬을 널빤지 다리로 잇는다. 서쪽 아래 입구 → 북쪽 끝 히드라의 둥지.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Builder, N, noiseOf, type OpenArea, type OpenInfo, type Pt } from './openKit';

const REV = 2;
const SOUTH: OpenArea = { id: 'south', name: '늪 어귀', level: 29 };
const NORTH: OpenArea = { id: 'north', name: '늪 깊은 곳', level: 32 };

const ROADS: Pt[][] = [
  // 입구 → 가운데 섬 → 히드라의 둥지
  [[0, 105], [18, 104], [34, 96], [52, 98], [64, 84], [64, 62], [58, 44], [64, 24], [63, 10]],
  // 동쪽 고리
  [[64, 84], [84, 88], [102, 94], [112, 80], [106, 62], [88, 52], [64, 62]],
  // 서쪽 고리
  [[34, 96], [28, 76], [18, 58], [32, 40], [58, 44]],
  // 남쪽 물가
  [[52, 98], [60, 112], [82, 115], [102, 110], [102, 94]],
  // 북동 · 북서
  [[106, 62], [112, 38], [94, 22], [64, 24]],
  [[32, 40], [20, 20]],
  [[46, 98], [42, 109]],
  [[94, 22], [94, 13]],
];

export function buildSwamp(): { rows: string[]; open: OpenInfo } {
  const b = new Builder(20261224, '~', '.', ':=');
  const { g, rnd, set, isKept, clear, prop, fire, place, chest, foe, stone, stamp } = b;
  const isle = noiseOf(31);
  const fine = noiseOf(32);
  const murk = noiseOf(33);
  const land = (x: number, y: number) => {
    const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
    return edge > 4 && isle(x / 9, y / 9) * 0.7 + fine(x / 3.5, y / 3.5) * 0.3 > 0.485;
  };

  b.roads(ROADS, (x, y) => (land(x, y) ? ':' : '='));

  // ---- 큰 명소 ----
  clear(36, 80, 7);
  place('hut', '마녀의 오두막', 36, 80, 6, 'big');
  prop('town', 'house-d', 34, 79, 4, 3, { tall: true });
  prop('dungeon', 'boil', 39, 82, 1, 1, { frames: 4, fps: 7, glow: 0x9aff60 });
  prop('dungeon', 'skulls', 33, 82);
  prop('forest', 'shroom0', 40, 79, 1, 0);
  chest('hut', 39, 78);
  foe(36, 82, 'witch');
  foe(33, 84, 'toad');

  clear(84, 70, 8);
  place('chapel', '가라앉은 예배당', 84, 70, 7, 'big');
  for (const [x, y, t] of [[79, 66, 'pillar0'], [84, 65, 'pillar1'], [89, 66, 'pillar0'], [79, 73, 'pillar1'], [89, 73, 'pillar0']] as [number, number, string][]) prop('dungeon', t, x, y, 1, 1, { tall: t === 'pillar0' });
  prop('dungeon', 'bench', 81, 71, 3);
  prop('dungeon', 'bench', 85, 71, 3);
  prop('dungeon', 'skull', 83, 74, 1, 0);
  chest('chapel', 84, 67);
  foe(82, 69, 'witch', { variant: 'caller' });
  foe(87, 69, 'toad');
  foe(84, 73, 'toad', { variant: 'bloat' });

  // ---- 소굴 셋 ----
  const nest = (id: string, name: string, cx: number, cy: number, witch: boolean) => {
    clear(cx, cy, 8);
    place(id, name, cx, cy, 7, 'camp');
    if (witch) {
      fire(cx, cy);
      prop('dungeon', 'boil', cx + 3, cy + 2, 1, 1, { frames: 4, fps: 7, glow: 0x9aff60 });
      prop('town', 'banner', cx - 3, cy - 4);
      prop('dungeon', 'skulls', cx + 4, cy - 4);
    } else {
      prop('forest', 'mosslog', cx - 1, cy, 2);
      prop('dungeon', 'bonepile', cx + 4, cy - 3);
      prop('dungeon', 'bones', cx - 3, cy + 3, 1, 0);
      for (const [dx, dy] of [[-5, 0], [5, 2], [0, 5], [-4, -4]]) set(cx + dx, cy + dy, '%');
    }
    prop('forest', 'dead1', cx - 5, cy - 3, 1, 1, { tall: true });
    chest(id, cx + 1, cy - 5, id);
    const lead = witch ? 'witch' : 'toad';
    foe(cx, cy - 3, lead, { elite: true, camp: id });
    foe(cx - 3, cy + 3, 'toad', { camp: id });
    foe(cx + 4, cy, 'toad', { camp: id, variant: witch ? undefined : 'bloat' });
    foe(cx - 4, cy - 1, witch ? 'witch' : 'toad', { camp: id, variant: witch ? 'caller' : 'leaper' });
  };
  nest('camp-south', '두꺼비 소굴', 104, 104, false);
  nest('camp-west', '마녀들의 모임터', 14, 66, true);
  nest('camp-north', '깊은 늪의 소굴', 112, 32, false);

  // ---- 들판 강적 ----
  clear(18, 18, 9);
  place('king', '왕두꺼비의 못', 18, 18, 7, 'big');
  for (let y = 9; y <= 14; y++) for (let x = 12; x <= 24; x++) if (Math.hypot((x - 18) / 5, (y - 11.5) / 2.6) < 1) set(x, y, '~');
  prop('dungeon', 'bonepile', 12, 18);
  prop('forest', 'mosslog', 23, 20, 2);
  foe(18, 19, 'toad', { variant: 'toadking' });

  // ---- 작은 명소 ----
  clear(82, 116, 5);
  place('fisher', '낚시꾼의 움막', 82, 116, 5, 'small');
  prop('town', 'stall', 80, 115, 2, 1, { tall: true });
  prop('town', 'barrel', 84, 115);
  prop('forest', 'reed0', 86, 117, 1, 0);
  chest('fisher', 82, 118);

  clear(60, 114, 4);
  place('raft', '부서진 뗏목', 60, 114, 4, 'small');
  prop('town', 'logs', 59, 115, 2);
  prop('forest', 'log', 61, 117, 3, 1);

  clear(42, 110, 5);
  place('shroom', '버섯섬', 42, 110, 5, 'small');
  for (const [x, y, k] of [[39, 108, 0], [44, 107, 2], [40, 112, 3], [45, 111, 4], [42, 113, 5], [38, 110, 2]]) prop('forest', `shroom${k}`, x, y, 1, 0);
  chest('shroom', 42, 108);

  clear(84, 38, 5);
  place('altar', '이끼 낀 제단', 84, 38, 5, 'small');
  prop('dungeon', 'pillar0', 81, 36, 1, 1, { tall: true });
  prop('dungeon', 'pillar0', 87, 36, 1, 1, { tall: true });
  prop('dungeon', 'skulls', 84, 36);
  chest('altar', 84, 39);

  clear(88, 100, 5);
  place('bones', '이름 모를 뼈 무덤', 88, 100, 5, 'small');
  prop('dungeon', 'bonepile', 87, 98);
  prop('dungeon', 'bonepile', 90, 100);
  prop('dungeon', 'bones', 86, 102, 1, 0);
  prop('forest', 'dead5', 91, 98, 1, 1, { tall: true });

  clear(12, 92, 5);
  place('tree', '울부짖는 나무', 12, 92, 5, 'small');
  prop('forest', 'dead0', 11, 90, 2, 1, { tall: true });
  prop('dungeon', 'skull', 13, 93, 1, 0);
  chest('tree', 14, 91);

  // 늪의 어미가 사는 곳 (data/giants.ts): 돌면서 싸울 수 있게 섬을 넓힌다
  clear(115, 65, 9);
  place('reeds', '갈대섬', 116, 66, 7, 'small');
  for (const [x, y, k] of [[108, 61, 0], [121, 60, 1], [122, 68, 0], [109, 70, 1], [119, 72, 1]]) prop('forest', `reed${k}`, x, y, 1, 0);
  chest('reeds', 116, 73);

  clear(46, 86, 4);
  place('cart', '가라앉은 짐마차', 46, 86, 4, 'small');
  prop('town', 'cart', 45, 85, 2);
  prop('town', 'barrel', 48, 87);

  clear(44, 60, 5);
  place('wisps', '도깨비불 벌판', 44, 60, 5, 'small');
  prop('forest', 'dead4', 42, 58, 1, 1, { tall: true });
  prop('forest', 'dead3', 47, 60, 1, 1, { tall: true });
  chest('wisps', 44, 57);

  clear(94, 12, 5);
  place('gate', '무너진 수문', 94, 12, 5, 'small');
  prop('dungeon', 'pillar1', 91, 10);
  prop('dungeon', 'pillar1', 97, 10);
  prop('town', 'barrels', 94, 9);

  stone('south', '늪 어귀 갈림길', 56, 92, '5');
  stone('mid', '가운데 섬', 70, 57, '6');
  stone('north', '둥지 가는 다리', 70, 21, '7');

  // ---- 히드라의 둥지 ----
  stamp(56, 3, ['TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', 'TTTRRRRRRRRRRTTT', '...RRRROORRRR...', '......::::......', ' ......::c.....', '  .....::.....']);
  place('lair', '히드라의 둥지', 63, 10, 5, 'cave');

  // ---- 섬 ----
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (isKept(x, y) || g[y][x] !== '~' || !land(x, y)) continue;
      const n = fine(x / 4 + 20, y / 4);
      const r = rnd();
      if (murk(x / 3.2, y / 3.2) > 0.86) set(x, y, '%');
      else if (n > 0.76 || r < 0.035) set(x, y, 'T');
      else if (r < 0.045) set(x, y, 'R');
      else if (r < 0.065) set(x, y, 'B');
      else set(x, y, '.');
    }
  }
  // 길가에도 드문드문 독 웅덩이 (길은 비워 둔다)
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(rnd() * N);
    const y = Math.floor(rnd() * N);
    if (!isKept(x, y) && g[y][x] === '.') set(x, y, '%');
  }

  // ---- 출구 ----
  for (let k = 0; k < 7; k++) for (let j = -1; j < 4; j++) set(k, 104 + j, j === -1 || j === 3 ? 'T' : k < 2 ? 'j' : ':');
  set(4, 105, 'a');
  b.seal(4, 105, '.,%', '~');

  const areaAt = (_tx: number, ty: number) => (ty >= 60 ? SOUTH : NORTH);
  b.herds([4, 105], (c) => c !== '=' && c !== '%', (x, y, roll) => {
    const deep = areaAt(x, y) === NORTH;
    if (roll < 0.66) return { n: 2 + (rnd() < 0.35 ? 1 : 0), pick: (_i, v) => ({ kind: 'toad', variant: v < 0.2 ? 'bloat' : v < 0.38 ? 'leaper' : undefined }) };
    return { n: 2 + (deep && rnd() < 0.4 ? 1 : 0), pick: (i, v) => (i === 0 ? { kind: 'witch', variant: v < 0.3 ? 'caller' : undefined } : { kind: 'toad' }) };
  });
  return b.done(REV, areaAt, 9);
}
