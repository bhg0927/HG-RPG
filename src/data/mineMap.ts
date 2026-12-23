/**
 * 넓은 버려진 광산 (128×128). 큰 방 열일곱을 선로가 깔린 갱도로 잇는다. 왼쪽 위 입구 → 오른쪽 아래 계단.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Builder, N, noiseOf, type OpenArea, type OpenInfo, type Pt } from './openKit';

const REV = 2;
const UPPER: OpenArea = { id: 'upper', name: '광산 위층 갱도', level: 20 };
const LOWER: OpenArea = { id: 'lower', name: '광산 아래층 갱도', level: 23 };

/** 방: 가운데 x · y, 폭, 높이 */
const ROOMS: Record<string, [number, number, number, number]> = {
  gate: [15, 12, 20, 12],
  carts: [48, 14, 22, 14],
  lamp: [72, 22, 12, 9],
  gems: [98, 15, 26, 21], // 수정 거인의 터 (data/giants.ts)
  works: [110, 40, 20, 17],
  hall: [62, 44, 30, 21],
  mess: [20, 38, 21, 15],
  crypt: [15, 66, 20, 18],
  fallen: [44, 70, 22, 17],
  store: [80, 72, 22, 16],
  iron: [111, 68, 20, 18],
  king: [18, 98, 22, 19],
  powder: [50, 100, 24, 17],
  chapel: [84, 100, 22, 17],
  stairs: [111, 102, 21, 20],
  gold: [32, 119, 17, 9],
  hidden: [68, 118, 16, 9],
};
/** 갱도: 앞 방에서 가로로 나가 뒷방에 세로로 들어간다. 끝의 1 은 선로 */
const LINKS: [string, string, number][] = [
  ['gate', 'carts', 1], ['carts', 'lamp', 0], ['lamp', 'gems', 1], ['gems', 'works', 0], ['gate', 'mess', 0], ['carts', 'hall', 1],
  ['mess', 'hall', 1], ['mess', 'crypt', 0], ['hall', 'works', 1], ['crypt', 'fallen', 1], ['hall', 'fallen', 0], ['hall', 'store', 0],
  ['store', 'iron', 1], ['works', 'iron', 1], ['crypt', 'king', 0], ['fallen', 'powder', 1], ['store', 'chapel', 0], ['iron', 'stairs', 1],
  ['king', 'powder', 0], ['powder', 'chapel', 1], ['chapel', 'stairs', 0], ['king', 'gold', 0], ['powder', 'hidden', 0],
];

export function buildMine(): { rows: string[]; open: OpenInfo } {
  const b = new Builder(20261226, 'X', 'w', 'rhx');
  const { g, rnd, set, keep, isKept, prop, place, chest, foe, stone, at } = b;
  const rough = noiseOf(51);

  // ---- 방: 네모에서 모서리를 깎고 벽을 울퉁불퉁하게 ----
  for (const [cx, cy, w, h] of Object.values(ROOMS)) {
    for (let y = Math.floor(cy - h / 2) - 1; y <= cy + h / 2 + 1; y++) {
      for (let x = Math.floor(cx - w / 2) - 1; x <= cx + w / 2 + 1; x++) {
        const dx = Math.abs(x - cx) / (w / 2);
        const dy = Math.abs(y - cy) / (h / 2);
        const d = Math.pow(dx, 4) + Math.pow(dy, 4);
        if (d < 0.8 + rough(x / 3, y / 3) * 0.5 && x > 2 && y > 4 && x < N - 3 && y < N - 3) set(x, y, 'w');
      }
    }
  }
  // ---- 갱도 (폭 3칸) ----
  for (const [from, to, rail] of LINKS) {
    const [x0, y0] = ROOMS[from];
    const [x1, y1] = ROOMS[to];
    const sx = Math.sign(x1 - x0) || 1;
    const sy = Math.sign(y1 - y0) || 1;
    const dig = (x: number, y: number, c: string) => {
      const inRoom = Object.values(ROOMS).some(([cx, cy, w, h]) => Math.abs(x - cx) < w / 2 - 1 && Math.abs(y - cy) < h / 2 - 1);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j) === 'X') set(x + i, y + j, 'w');
      if (rail && !inRoom) {
        const trap = (x * 7 + y * 13) % 17 === 0;
        if (at(x, y) !== 'r' && at(x, y) !== 'h') set(x, y, trap ? 'x' : c);
        keep(x, y);
      }
    };
    for (let x = x0; x !== x1; x += sx) dig(x, y0, 'h');
    for (let y = y0; y !== y1 + sy; y += sy) dig(x1, y, 'r');
  }

  /** 방의 기준점에서 dx, dy 만큼 떨어진 자리에 소품 */
  const at0 = (room: string, dx: number, dy: number): Pt => [ROOMS[room][0] + dx, ROOMS[room][1] + dy];
  const put = (room: string, tex: string, dx: number, dy: number, w = 1, tall = false, atlas: 'mine' | 'town' | 'dungeon' = 'mine', h = 1) => {
    const [x, y] = at0(room, dx, dy);
    prop(atlas, tex, x, y, w, h, { tall });
  };
  const named = (room: string, name: string, kind: 'big' | 'small' | 'camp' | 'cave') => {
    const [x, y, w] = ROOMS[room];
    place(room, name, x, y, Math.floor(w / 2) - 1, kind);
  };
  const box = (room: string, dx: number, dy: number, camp?: string) => chest(room, ...at0(room, dx, dy), camp);
  const mob = (room: string, dx: number, dy: number, kind: 'skeleton' | 'kobold' | 'bat', more = {}) => foe(...at0(room, dx, dy), kind, more);
  /** 등불 기둥 */
  const posts = (room: string, list: Pt[]) => list.forEach(([dx, dy]) => set(...at0(room, dx, dy), 'P'));

  named('gate', '갱도 입구', 'small');
  put('gate', 'cartsg', 5, -3, 2);
  put('gate', 'box0', -7, 3);
  put('gate', 'coal', 4, 4, 2);

  named('carts', '광차 종점', 'big');
  posts('carts', [[-6, -3], [6, -3], [-6, 4], [6, 4]]);
  put('carts', 'carts', -3, -4, 2);
  put('carts', 'cartsg', 2, -4, 2);
  put('carts', 'carts', 3, 4, 2);
  put('carts', 'iron', -8, 1, 2);
  box('carts', 0, -4);
  mob('carts', -3, 0, 'kobold');
  mob('carts', 4, 1, 'kobold', { variant: 'sapper' });
  mob('carts', 0, 4, 'kobold');

  named('lamp', '등불 쉼터', 'small');
  posts('lamp', [[-3, -2], [3, -2]]);
  put('lamp', 'box1', 0, -2);

  named('gems', '수정 동굴', 'big');
  for (const [dx, dy, k] of [[-9, -5, 2], [-6, -7, 0], [-3, -7, 2], [4, -7, 1], [7, -6, 2], [10, -3, 0], [-10, 4, 2], [9, 6, 2], [-7, 7, 1]]) put('gems', `crystal${k}`, dx, dy, 1, k === 2);
  b.clear(98, 16, 7);
  box('gems', 0, -8);
  mob('gems', -3, 1, 'skeleton');
  mob('gems', 4, 0, 'skeleton', { variant: 'knight' });
  mob('gems', 0, 4, 'bat');

  named('hall', '중앙 대공동', 'big');
  posts('hall', [[-10, -6], [10, -6], [-10, 6], [10, 6], [-4, -5], [5, 5]]);
  put('hall', 'crystal2', -12, -2, 1, true);
  put('hall', 'copper', 8, -2, 2);
  put('hall', 'cartsg', -8, 5, 2);
  box('hall', 0, -7);
  mob('hall', -4, 0, 'skeleton', { variant: 'knight' });
  mob('hall', 3, 2, 'skeleton');
  mob('hall', 6, -3, 'skeleton');
  mob('hall', -6, 3, 'bat');

  named('mess', '버려진 식당', 'small');
  posts('mess', [[-7, -4], [7, 4]]);
  put('mess', 'bench', -4, 0, 3, false, 'dungeon');
  put('mess', 'bench', 1, 0, 3, false, 'dungeon');
  put('mess', 'barrels', 6, -4, 1, false, 'town');
  put('mess', 'boil', -6, -4, 1, false, 'dungeon', 0);
  box('mess', 3, -4);
  mob('mess', -1, 3, 'kobold');
  mob('mess', 4, 3, 'kobold');

  named('crypt', '광부들의 납골당', 'big');
  for (const [dx, dy, t] of [[-6, -5, 'bonepile'], [-3, -5, 'skulls'], [3, -5, 'bonepile'], [6, -4, 'skulls'], [-7, 4, 'bonepile'], [6, 5, 'bonepile']] as [number, number, string][]) put('crypt', t, dx, dy, 1, false, 'dungeon');
  posts('crypt', [[-4, 0], [5, 0]]);
  box('crypt', 0, -5);
  mob('crypt', -2, 2, 'skeleton');
  mob('crypt', 3, 3, 'skeleton', { variant: 'knight' });
  mob('crypt', 0, -2, 'skeleton');

  named('store', '지하 창고', 'small');
  posts('store', [[-7, -4], [7, -4]]);
  for (const [dx, dy, t] of [[-5, -5, 'box0'], [-4, -5, 'box1'], [4, -5, 'box0'], [5, 4, 'box1'], [-7, 3, 'box2']] as [number, number, string][]) put('store', t, dx, dy);
  put('store', 'barrels', -2, -5, 1, false, 'town');
  box('store', 1, -5);
  mob('store', -3, 1, 'kobold', { variant: 'sapper' });
  mob('store', 4, 0, 'kobold');

  named('iron', '무쇠 광맥', 'small');
  posts('iron', [[-6, -5], [6, 5]]);
  put('iron', 'iron', -3, -6, 2);
  put('iron', 'iron', 3, -5, 2);
  put('iron', 'slab', 7, -1, 1, true);
  put('iron', 'carts', -7, 4, 2);
  box('iron', 1, -6);
  mob('iron', 2, 1, 'skeleton');

  named('chapel', '무너진 기도실', 'small');
  for (const [dx, dy, t] of [[-6, -4, 'pillar0'], [6, -4, 'pillar1'], [-6, 5, 'pillar1'], [6, 5, 'pillar0']] as [number, number, string][]) put('chapel', t, dx, dy, 1, t === 'pillar0', 'dungeon');
  put('chapel', 'bench', -4, 2, 3, false, 'dungeon');
  put('chapel', 'bench', 2, 2, 3, false, 'dungeon');
  box('chapel', 0, -5);
  mob('chapel', 0, -1, 'skeleton', { variant: 'knight' });
  mob('chapel', -3, 5, 'bat');

  named('gold', '숨은 금맥', 'small');
  put('gold', 'gold', -3, -2, 2);
  put('gold', 'gold', 3, -2, 2);
  box('gold', 0, -2);

  named('hidden', '비밀 창고', 'small');
  put('hidden', 'box2', -4, -2);
  put('hidden', 'crystal2', 4, -2, 1, true);
  box('hidden', 0, -2);

  // ---- 작업장 셋 ----
  const shop = (room: string, name: string, foreman: boolean) => {
    named(room, name, 'camp');
    const [cx, cy] = ROOMS[room];
    b.fire(cx, cy);
    posts(room, [[-7, -5], [7, -5], [-7, 5], [7, 5]]);
    put(room, 'carts', -5, -5, 2);
    put(room, 'box0', 5, -4);
    put(room, 'banner', -2, -5, 1, false, 'town');
    put(room, 'coal', 4, 5, 2);
    box(room, 1, -5, room);
    mob(room, 0, -2, 'kobold', { elite: true, camp: room });
    mob(room, -4, 2, 'kobold', { camp: room });
    mob(room, 4, 1, 'kobold', { camp: room, variant: 'sapper' });
    mob(room, -3, -1, 'kobold', foreman ? { camp: room, variant: 'foreman' } : { camp: room });
    mob(room, 1, 4, 'skeleton', { camp: room });
  };
  shop('works', '코볼트 작업장', false);
  shop('fallen', '무너진 갱도의 소굴', true);
  shop('powder', '폭약 창고', true);

  // ---- 들판 강적 ----
  named('king', '왕해골의 홀', 'big');
  posts('king', [[-7, -5], [7, -5], [-7, 5], [7, 5]]);
  put('king', 'bonepile', -3, -6, 1, false, 'dungeon');
  put('king', 'skulls', 0, -6, 1, false, 'dungeon');
  put('king', 'bonepile', 3, -6, 1, false, 'dungeon');
  mob('king', 0, 1, 'skeleton', { variant: 'boneking' });

  // ---- 채석장으로 내려가는 계단 ----
  named('stairs', '채석장 가는 수직굴', 'cave');
  posts('stairs', [[-7, -6], [7, -6], [-7, 6], [7, 6]]);
  const [sx, sy] = ROOMS.stairs;
  for (let y = sy - 3; y <= sy + 3; y++) for (let x = sx - 3; x <= sx + 4; x++) keep(x, y);
  set(sx, sy, '>');
  set(sx + 1, sy, '>');
  set(sx, sy + 3, 'c');
  mob('stairs', -5, 2, 'skeleton', { variant: 'knight' });
  mob('stairs', 6, 0, 'kobold', { variant: 'foreman' });

  stone('upper', '대공동 등불', 62, 39, '5');
  stone('mid', '아래층 갈림길', 82, 76, '6');
  stone('lower', '수직굴 앞', 106, 95, '7');

  // 군데군데 작은 바위와 함정
  for (let y = 4; y < N - 3; y++) {
    for (let x = 4; x < N - 3; x++) {
      if (isKept(x, y) || g[y][x] !== 'w') continue;
      // 통로를 막지 않게 둘레가 모두 트인 곳에만
      const open = [-2, -1, 0, 1, 2].every((j) => [-2, -1, 0, 1, 2].every((i) => 'wrh'.includes(at(x + i, y + j) || 'X')));
      if (!open) continue;
      const r = rnd();
      if (r < 0.013) prop('mine', `rock${Math.floor(rnd() * 6)}`, x, y);
      else if (r < 0.016) prop('mine', `crystal${Math.floor(rnd() * 2)}`, x, y);
      else if (r < 0.019) prop('mine', `box${Math.floor(rnd() * 2)}`, x, y);
      else if (r < 0.024) set(x, y, 'x');
    }
  }

  // ---- 입구 ----
  for (let y = 5; y < 9; y++) for (let x = 12; x < 18; x++) if (at(x, y) === 'X') set(x, y, 'w');
  set(14, 4, 'u');
  set(15, 4, 'u');
  set(14, 6, 'a');
  b.seal(14, 6, 'wrhx', 'X');

  const areaAt = (_tx: number, ty: number) => (ty < 58 ? UPPER : LOWER);
  b.herds([14, 6], (c) => c === 'w', (x, y, roll) => {
    const low = areaAt(x, y) === LOWER;
    if (roll < 0.5) return { n: 2, pick: (i, v) => ({ kind: 'skeleton', variant: i === 0 && v < (low ? 0.4 : 0.22) ? 'knight' : undefined }) };
    if (roll < 0.88) return { n: 2 + (rnd() < 0.4 ? 1 : 0), pick: (i, v) => ({ kind: 'kobold', variant: i === 0 && v < 0.15 ? 'foreman' : v > 0.75 ? 'sapper' : undefined }) };
    return { n: 2, pick: () => ({ kind: 'bat' }) };
  }, 7);
  return b.done(REV, areaAt, 9);
}
