/**
 * 넓은 잿불 화산 (128×128). 용암 강과 못 사이로 난 길, 용암 위는 돌다리. 남쪽 입구 → 북쪽 끝 용의 둥지.
 * 자리를 고치면 REV 를 1 올린다.
 */
import { Builder, N, noiseOf, type OpenArea, type OpenInfo, type Pt } from './openKit';

const REV = 2;
const SOUTH: OpenArea = { id: 'south', name: '화산 기슭', level: 39 };
const NORTH: OpenArea = { id: 'north', name: '화산 중턱', level: 42 };

const ROADS: Pt[][] = [
  // 입구 → 가운데 → 용의 둥지
  [[63, 125], [63, 108], [52, 94], [63, 78], [63, 56], [72, 40], [63, 22], [63, 3]],
  // 서쪽 고리
  [[52, 94], [30, 98], [16, 84], [22, 62], [40, 50], [63, 56]],
  // 동쪽 고리
  [[63, 78], [84, 82], [106, 88], [112, 66], [100, 46], [72, 40]],
  [[63, 108], [88, 112], [106, 88]],
  // 북서 · 북동
  [[22, 62], [18, 38], [34, 22], [63, 22]],
  [[100, 46], [112, 28], [92, 14], [63, 22]],
];

/** 용암 강 둘 (가운데 높이) */
const river = (x: number, k: number) => (k ? 88 + 4 * Math.sin(x / 11) + 2 * Math.sin(x / 5 + 1) : 46 + 5 * Math.sin(x / 15 + 2) + 2 * Math.sin(x / 6));

export function buildVolcano(): { rows: string[]; open: OpenInfo } {
  const b = new Builder(20261225, 'w', 'w', '=');
  const { rnd, set, keep, isKept, clear, prop, fire, place, chest, foe, stone } = b;
  const crag = noiseOf(41);
  const fine = noiseOf(42);
  const melt = noiseOf(43);
  const lava = (x: number, y: number) => {
    const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
    if (edge < 5 || y > 115) return false;
    for (const k of [0, 1]) if (Math.abs(y - river(x, k)) < 2.2 + crag(x / 5, k * 9) * 1.4 && crag(x / 12, 40 + k) > 0.3) return true;
    return melt(x / 7, y / 7) * 0.75 + fine(x / 3, y / 3) * 0.25 > 0.665;
  };

  b.roads(ROADS, (x, y) => (lava(x, y) ? '=' : 'w'));

  // ---- 큰 명소 ----
  clear(42, 108, 8);
  place('outpost', '기사단 전초기지 잔해', 42, 108, 7, 'big');
  prop('town', 'banner-blue', 38, 103);
  prop('town', 'banner-blue', 46, 103);
  prop('town', 'cart', 37, 109, 2);
  prop('town', 'barrels', 46, 107);
  prop('town', 'rack', 41, 104, 2);
  prop('mine', 'helm', 43, 110, 1, 0);
  prop('dungeon', 'bones', 40, 112, 1, 0);
  chest('outpost', 44, 104);
  foe(41, 108, 'spirit');
  foe(45, 110, 'spirit', { variant: 'bluefire' });

  clear(84, 62, 9);
  place('obelisk', '흑요석 숲', 84, 62, 8, 'big');
  for (const [x, y] of [[78, 58], [82, 56], [87, 57], [90, 61], [79, 64], [84, 66], [89, 67], [81, 61]] as Pt[]) set(x, y, 'P');
  chest('obelisk', 85, 60);
  foe(84, 63, 'drake');
  foe(87, 63, 'spirit', { variant: 'bluefire' });
  foe(80, 67, 'drake', { variant: 'ash' });

  // ---- 둥지 셋 ----
  const nest = (id: string, name: string, cx: number, cy: number, fierce: boolean) => {
    clear(cx, cy, 8);
    place(id, name, cx, cy, 7, 'camp');
    fire(cx, cy);
    prop('dungeon', 'bonepile', cx - 3, cy + 2);
    prop('dungeon', 'skulls', cx + 4, cy - 3);
    prop('dungeon', 'bones', cx + 2, cy + 4, 1, 0);
    set(cx - 5, cy - 3, 'P');
    set(cx + 5, cy + 1, 'P');
    chest(id, cx + 1, cy - 5, id);
    foe(cx, cy - 3, 'drake', { elite: true, camp: id });
    foe(cx - 3, cy + 4, 'drake', { camp: id, variant: fierce ? 'ash' : undefined });
    foe(cx + 3, cy + 1, 'spirit', { camp: id, variant: 'flare' });
    foe(cx - 4, cy - 1, 'spirit', { camp: id });
  };
  nest('camp-south', '드레이크 둥지', 100, 106, false);
  nest('camp-west', '잿더미 둥지', 34, 62, true);
  nest('camp-north', '벼랑 위 둥지', 100, 26, true);

  // ---- 들판 강적 ----
  clear(17, 18, 8);
  place('king', '용암 드레이크의 자리', 17, 18, 7, 'big');
  for (let y = 9; y <= 13; y++) for (let x = 12; x <= 22; x++) if (Math.hypot((x - 17) / 4.6, (y - 11) / 2.4) < 1) set(x, y, '&');
  prop('dungeon', 'bonepile', 12, 19);
  prop('mine', 'gold', 21, 16, 2);
  foe(17, 19, 'drake', { variant: 'lavadrake' });

  // ---- 작은 명소 ----
  clear(38, 78, 6);
  place('forge', '버려진 대장간', 38, 78, 5, 'small');
  prop('town', 'forge', 36, 77, 2, 1, { frames: 3, fps: 6, glow: 0xff7030, tall: true });
  prop('town', 'anvil', 39, 78);
  prop('town', 'barrel', 41, 77);
  chest('forge', 40, 75);

  clear(44, 34, 7);
  place('bones', '용의 뼈 무덤', 44, 34, 6, 'small');
  for (const [x, y, t] of [[40, 32, 'bonepile'], [47, 33, 'bonepile'], [43, 37, 'skulls']] as [number, number, string][]) prop('dungeon', t, x, y);
  for (const [x, y] of [[42, 34], [45, 36], [48, 36], [41, 37], [45, 31]] as Pt[]) prop('mine', 'bones', x, y, 1, 0);
  chest('bones', 44, 32);

  clear(84, 96, 5);
  place('spring', '끓는 웅덩이', 84, 96, 5, 'small');
  for (const [x, y] of [[82, 94], [83, 94], [84, 94], [82, 95], [83, 95], [84, 95], [85, 95], [85, 94]] as Pt[]) set(x, y, '&');
  chest('spring', 84, 98);

  // 용암 거인의 터 (data/giants.ts): 불기둥과 예고가 겹치지 않게 비운다
  clear(76, 35, 9);
  clear(84, 28, 5);
  place('altar', '봉인의 제단', 84, 28, 5, 'small');
  prop('dungeon', 'pillar0', 81, 26, 1, 1, { tall: true });
  prop('dungeon', 'pillar0', 87, 26, 1, 1, { tall: true });
  prop('town', 'banner-blue', 84, 25);
  chest('altar', 84, 29);

  clear(48, 64, 6);
  place('vents', '불기둥 벌판', 48, 64, 5, 'small');
  for (const [x, y] of [[45, 61], [49, 60], [52, 63], [44, 65], [48, 67], [51, 67]] as Pt[]) set(x, y, '*');
  chest('vents', 48, 64);

  clear(116, 52, 5);
  place('eggs', '깨진 알 무더기', 116, 52, 5, 'small');
  for (const [x, y, k] of [[113, 50, 1], [116, 50, 3], [118, 52, 4], [114, 53, 5]]) prop('mine', `rock${k}`, x, y);
  prop('dungeon', 'bones', 116, 53, 1, 0);

  clear(76, 118, 5);
  place('cart', '불탄 짐마차', 76, 118, 5, 'small');
  prop('town', 'cart', 75, 117, 2);
  prop('town', 'barrel', 78, 118);
  prop('dungeon', 'skull', 77, 120, 1, 0);

  clear(16, 108, 5);
  place('tower', '그을린 망루', 16, 108, 5, 'small');
  prop('dungeon', 'pillar0', 14, 105, 1, 1, { tall: true });
  prop('dungeon', 'pillar1', 18, 105);
  prop('dungeon', 'pillar1', 14, 111);
  chest('tower', 16, 107);

  clear(118, 100, 4);
  place('helm', '기사의 마지막 자리', 118, 100, 4, 'small');
  prop('mine', 'helm', 118, 100, 1, 0);
  prop('town', 'banner-blue', 119, 98);
  chest('helm', 116, 98);

  clear(42, 12, 5);
  place('crack', '갈라진 벼랑', 42, 12, 5, 'small');
  prop('mine', 'slab', 40, 11, 1, 1, { tall: true });
  prop('mine', 'rubble', 43, 13, 1, 0);

  stone('south', '기슭 갈림길', 57, 101, '5');
  stone('mid', '용암 다리 앞', 69, 64, '6');
  stone('north', '둥지 아래', 57, 17, '7');

  // ---- 바위 벽 · 용암 · 분화구 ----
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      if (edge < 2) {
        set(x, y, 'X');
        continue;
      }
      if (isKept(x, y)) continue;
      const n = crag(x / 8, y / 8) * 0.7 + fine(x / 3, y / 3) * 0.3;
      if (lava(x, y)) set(x, y, '&');
      else if (edge < 3 + n * 6 || n > 0.61) set(x, y, 'X');
      else {
        const r = rnd();
        if (r < 0.007) set(x, y, '*');
        else if (r < 0.016) set(x, y, 'R');
        else if (r < 0.02) set(x, y, 'P');
      }
    }
  }

  // ---- 출구 ----
  for (let y = 116; y < N - 1; y++) for (let x = 59; x < 69; x++) set(x, y, x < 61 || x > 66 || y === N - 2 ? 'X' : 'w');
  for (const x of [63, 64]) {
    set(x, N - 2, 'u');
    set(x, 1, '>');
  }
  for (let y = 2; y < 8; y++) for (let x = 60; x < 68; x++) set(x, y, 'w');
  set(63, N - 4, 'a');
  set(63, 4, 'c');
  keep(63, 4);
  place('peak', '용의 둥지 입구', 63, 5, 6, 'cave');
  b.seal(63, N - 4, 'w*', 'X');

  const areaAt = (_tx: number, ty: number) => (ty >= 60 ? SOUTH : NORTH);
  b.herds([63, 123], (c) => c === 'w', (x, y, roll) => {
    const deep = areaAt(x, y) === NORTH;
    if (roll < (deep ? 0.42 : 0.6)) return { n: 2 + (rnd() < 0.45 ? 1 : 0), pick: (i, v) => ({ kind: 'spirit', variant: i === 0 && v < 0.2 ? 'flare' : v > 0.76 ? 'bluefire' : undefined }) };
    return { n: 2, pick: (i, v) => (i === 0 ? { kind: 'drake', variant: v < (deep ? 0.4 : 0.25) ? 'ash' : undefined } : { kind: 'spirit' }) };
  });
  return b.done(REV, areaAt, 9);
}
