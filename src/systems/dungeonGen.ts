/**
 * 시련의 굴: 들어갈 때마다 모양이 바뀌는 던전 (순수 함수).
 *
 * 3×4 칸 격자마다 방을 하나씩 파고, 무작위 신장 트리(+고리 1~2개)로 복도를 잇는다.
 * 시작 방에서 가장 먼 방이 출구 방(내려가는 계단 '>', 요새로 가는 문 'Z').
 * 결과는 maps.ts 와 같은 글자 지도.
 */
import { randInt, type Rng } from './loot';

export const GEN = { gx: 3, gy: 4, cellW: 11, cellH: 10 };

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface GenResult {
  rows: string[];
  rooms: Room[];
  start: number;
  exit: number;
}

/** 깊이별 몬스터 구성 가중치 */
export function enemyWeights(depth: number): { ch: string; w: number }[] {
  const mix = (o: Record<string, number>) => Object.entries(o).map(([ch, w]) => ({ ch, w }));
  // s 슬라임 g 고블린 b 박쥐 f 늑대 k 투석병 z 해골 o 코볼트 t 두꺼비 m 마녀 i 정령 y 드레이크
  if (depth <= 5) return mix({ s: Math.max(1, 4 - depth * 0.4), g: 3 + depth * 0.3, b: depth >= 2 ? 1.5 + depth * 0.4 : 0.6 });
  if (depth <= 10) return mix({ s: 1, g: 2, b: 2, f: 3, k: 2 });
  if (depth <= 20) return mix({ z: 3, o: 2, f: 1.5, b: 2, k: 1 });
  if (depth <= 30) return mix({ t: 3, m: 2, z: 2, b: 2, k: 1 });
  if (depth <= 40) return mix({ i: 3, y: 2, o: 1.5, b: 2, m: 1 });
  return mix({ y: 2, i: 2, m: 2, z: 2, f: 1.5, t: 1, b: 2 });
}

export function generateDungeon(depth: number, rng: Rng): GenResult {
  const { gx, gy, cellW, cellH } = GEN;
  const W = gx * cellW + 2;
  const H = gy * cellH + 2;
  const g: string[][] = Array.from({ length: H }, () => Array(W).fill('X'));
  const carve = (x: number, y: number) => {
    if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && g[y][x] === 'X') g[y][x] = 'w';
  };

  // 1) 방
  const rooms: Room[] = [];
  for (let cy = 0; cy < gy; cy++) {
    for (let cx = 0; cx < gx; cx++) {
      const w = randInt(rng, 5, cellW - 3);
      const h = randInt(rng, 4, cellH - 3);
      const x = 1 + cx * cellW + randInt(rng, 1, cellW - w - 1);
      const y = 1 + cy * cellH + randInt(rng, 1, cellH - h - 1);
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) carve(xx, yy);
      rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
    }
  }

  // 2) 복도: 무작위 깊이 우선 탐색으로 신장 트리
  const idx = (cx: number, cy: number) => cy * gx + cx;
  const adj: number[][] = rooms.map(() => []);
  const link = (a: number, b: number) => {
    if (adj[a].includes(b)) return;
    adj[a].push(b);
    adj[b].push(a);
    corridor(rooms[a], rooms[b]);
  };
  const corridor = (a: Room, b: Room) => {
    const horizontalFirst = rng() < 0.5;
    const [x1, y1, x2, y2] = [a.cx, a.cy, b.cx, b.cy];
    const hLine = (y: number, xa: number, xb: number) => {
      for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) {
        carve(x, y);
        carve(x, y + 1);
      }
    };
    const vLine = (x: number, ya: number, yb: number) => {
      for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) {
        carve(x, y);
        carve(x + 1, y);
      }
    };
    if (horizontalFirst) {
      hLine(y1, x1, x2);
      vLine(x2, y1, y2);
    } else {
      vLine(x1, y1, y2);
      hLine(y2, x1, x2);
    }
  };
  const neighbors = (i: number) => {
    const cx = i % gx;
    const cy = Math.floor(i / gx);
    const out: number[] = [];
    if (cx > 0) out.push(idx(cx - 1, cy));
    if (cx < gx - 1) out.push(idx(cx + 1, cy));
    if (cy > 0) out.push(idx(cx, cy - 1));
    if (cy < gy - 1) out.push(idx(cx, cy + 1));
    return out;
  };
  const visited = new Set<number>();
  const stack = [randInt(rng, 0, rooms.length - 1)];
  visited.add(stack[0]);
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const next = neighbors(cur).filter((n) => !visited.has(n));
    if (!next.length) {
      stack.pop();
      continue;
    }
    const n = next[Math.floor(rng() * next.length)];
    visited.add(n);
    link(cur, n);
    stack.push(n);
  }
  // 고리 1~2개 (막다른 길만 있으면 지루하다)
  const loops = randInt(rng, 1, 2);
  for (let k = 0, tries = 0; k < loops && tries < 20; tries++) {
    const a = randInt(rng, 0, rooms.length - 1);
    const ns = neighbors(a).filter((n) => !adj[a].includes(n));
    if (!ns.length) continue;
    link(a, ns[Math.floor(rng() * ns.length)]);
    k++;
  }

  // 3) 시작·출구 방 (그래프에서 가장 먼 방)
  const start = randInt(rng, 0, rooms.length - 1);
  const dist = rooms.map(() => -1);
  dist[start] = 0;
  const q = [start];
  while (q.length) {
    const c = q.shift()!;
    for (const n of adj[c]) if (dist[n] < 0) (dist[n] = dist[c] + 1), q.push(n);
  }
  let exit = start;
  for (let i = 0; i < rooms.length; i++) if (dist[i] > dist[exit]) exit = i;

  const used = new Set<string>();
  const put = (x: number, y: number, ch: string) => {
    g[y][x] = ch;
    used.add(`${x},${y}`);
  };
  const free = (x: number, y: number) => g[y][x] === 'w' && !used.has(`${x},${y}`);

  const s = rooms[start];
  put(s.cx, s.cy, 'a');
  put(s.x, s.y, '^');
  const e = rooms[exit];
  put(e.cx, e.cy, '>');
  put(e.x + e.w - 1, e.y, 'Z');
  if (depth % 3 === 0) put(Math.min(e.cx + 1, e.x + e.w - 1), Math.min(e.cy + 1, e.y + e.h - 1), 'G');

  // 4) 기둥 (큰 방만, 모서리 안쪽)
  rooms.forEach((r, i) => {
    if (i === start || r.w < 7 || r.h < 6) return;
    for (const [x, y] of [
      [r.x + 1, r.y + 1],
      [r.x + r.w - 2, r.y + r.h - 2],
    ]) {
      if (free(x, y)) put(x, y, 'P');
    }
  });

  // 5) 보물 상자
  const others = rooms.map((_, i) => i).filter((i) => i !== start);
  const chests = 1 + (rng() < 0.5 ? 1 : 0);
  for (let k = 0; k < chests; k++) {
    const r = rooms[others[Math.floor(rng() * others.length)]];
    const corners = [
      [r.x, r.y + r.h - 1],
      [r.x + r.w - 1, r.y + r.h - 1],
      [r.x, r.y],
    ];
    const c = corners.find(([x, y]) => free(x, y));
    if (c) put(c[0], c[1], '$');
  }

  // 6) 몬스터 (시작 방 제외)
  const weights = enemyWeights(depth);
  const total = weights.reduce((t, w) => t + w.w, 0);
  for (const i of others) {
    const r = rooms[i];
    const n = Math.min(6, 1 + randInt(rng, 0, 2) + Math.floor(depth / 4));
    for (let k = 0, tries = 0; k < n && tries < 40; tries++) {
      const x = randInt(rng, r.x + 1, r.x + r.w - 2);
      const y = randInt(rng, r.y + 1, r.y + r.h - 2);
      if (!free(x, y)) continue;
      let pick = rng() * total;
      const ch = weights.find((w) => (pick -= w.w) < 0)?.ch ?? 's';
      put(x, y, ch);
      k++;
    }
  }

  return { rows: g.map((r) => r.join('')), rooms, start, exit };
}

/** 균열 층의 보스 글자 (maps.ts 표시와 같음) */
export const RIFT_BOSSES = ['C', 'A', 'L', 'V', 'D'];
/** 긴 겨울이 끝난 뒤 함께 나오는 보스 (이름 없는 겨울은 왕좌의 화로가 있어야 해서 뺀다) */
export const RIFT_WINTER = ['l', ';'];

/**
 * 봉인의 균열: 큰 방 하나에 무작위 보스 하나.
 * 위쪽 창살('1') 뒤에 계단과 상자가 있고, 보스를 쓰러뜨려야 열린다. 아래쪽 문('Z')으로는 언제든 나갈 수 있다.
 */
export function generateRift(rng: Rng, winterEnded = false): { rows: string[]; boss: string } {
  const W = 26;
  const H = 28;
  const g: string[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x < 2 || x >= W - 2 || y < 6 || y >= H - 2 ? 'X' : 'w')));
  // 보물 방
  for (let y = 1; y < 5; y++) for (let x = 9; x < 17; x++) g[y][x] = 'w';
  for (let x = 11; x < 15; x++) g[5][x] = '1';
  g[2][13] = '>';
  g[2][10] = '$';
  g[2][15] = '$';
  // 기둥: 몸을 숨길 곳 (자리는 조금씩 달라진다)
  for (const [bx, by] of [[5, 10], [19, 10], [5, 19], [19, 19]]) g[by + randInt(rng, 0, 2)][bx + randInt(rng, 0, 1)] = 'P';
  const pool = winterEnded ? [...RIFT_BOSSES, ...RIFT_WINTER] : RIFT_BOSSES;
  const boss = pool[Math.floor(rng() * pool.length)];
  g[12][13] = boss;
  g[H - 5][13] = 'a';
  g[H - 3][3] = 'Z';
  return { rows: g.map((r) => r.join('')), boss };
}
