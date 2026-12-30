/**
 * 지도 그림: 지역 지도의 땅(나무 · 물 · 길 · 용암)과 표시, 양피지 세계 지도.
 * 모양은 게임 속 풍경을 따르되, 길과 물이 먼저 보이게 나무와 풀은 수수하게 둔다.
 */
import type { MapDef, MapId } from '../data/maps';
import { type Ctx, dither, hash, letters, noise, Pen, pine, rgb, roundTree, sheet, sprite } from './dots';

/** 지역 지도에서 한 칸의 도트 수 */
export const DOTS = 4;
/** 아직 안 가 본 곳 */
export const DARK = '#2a2219';

interface Ground {
  /** 바닥 · 짙은 점 */
  base: string;
  speck: string;
  path: string;
  pathEdge: string;
  water: string;
  waterEdge: string;
  /** 나무 밑 · 벽 속 */
  under: string;
  tree: 'round' | 'pine' | 'none';
  wall?: string;
}
const WOOD: Ground = { base: '#5fa84a', speck: '#4c923f', path: '#e3b27a', pathEdge: '#b9824f', water: '#3f86d6', waterEdge: '#2a5f9e', under: '#2f6e3a', tree: 'round' };
const GROUNDS: Partial<Record<MapId, Ground>> = {
  forest: { ...WOOD, base: '#3f8458', speck: '#33724c', path: '#c9a27a', pathEdge: '#94704e', water: '#2f6fb4', waterEdge: '#234f86', under: '#1c4a3a', tree: 'pine' },
  pass: { ...WOOD, base: '#e4ecf6', speck: '#c6d3e6', path: '#b4bccf', pathEdge: '#97a2ba', under: '#5f7f92', tree: 'pine' },
  lake: { ...WOOD, base: '#cfe0f0', speck: '#b4cbe2', path: '#b4bccf', pathEdge: '#97a2ba', water: '#5f97c9', waterEdge: '#9cc6e6', under: '#5f7f92', tree: 'pine' },
  swamp: { ...WOOD, base: '#6b9450', speck: '#587f43', path: '#c79a66', pathEdge: '#90693f', water: '#2d5a5c', waterEdge: '#1f4145', under: '#2f5434' },
  mine: { ...WOOD, base: '#a27a62', speck: '#8b6552', path: '#b98d70', pathEdge: '#8b6552', under: '#1b1316', tree: 'none', wall: '#6d4a40' },
  volcano: { ...WOOD, base: '#8d6f7c', speck: '#775b69', path: '#b0929c', pathEdge: '#775b69', water: '#ff7a28', waterEdge: '#ffc65a', under: '#1f151d', tree: 'none', wall: '#5a414f' },
};

const full = new Map<string, HTMLCanvasElement>();
/** 지역 전체를 한 번 그려 둔다. 가 본 곳만 오려 쓴다 (regionMap.ts) */
export function groundOf(m: MapDef): HTMLCanvasElement {
  // 고개와 호수는 화톳불을 살릴 때마다 다시 그린다
  const stamp = `${m.id}${m.open?.heat?.length ?? ''}`;
  const old = full.get(stamp);
  if (old) return old;
  const k = GROUNDS[m.id] ?? WOOD;
  const W = m.rows[0].length;
  const H = m.rows.length;
  const w = W * DOTS;
  const h = H * DOTS;
  const [c, g] = sheet(w, h);
  const at = (x: number, y: number) => m.rows[Math.min(H - 1, Math.max(0, y))][Math.min(W - 1, Math.max(0, x))];
  // 땅의 갈래: 0 바닥 1 길 2 물 · 용암 3 나무 · 벽 4 다리 5 독 6 선로
  const kindOf = (ch: string) => (m.exits[ch] || ch === ':' ? 1 : ch === '~' || ch === '&' ? 2 : ch === 'T' || ch === 'X' ? 3 : ch === '=' ? (k.wall ? 1 : 4) : ch === '%' ? 5 : 'rhx'.includes(ch) ? 6 : 0);
  const kinds = new Uint8Array(w * h);
  const cells = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cells[y * W + x] = kindOf(at(x, y));
  const lim = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  // 칸의 모서리가 반듯하지 않게 조금씩 흔든다 (흔들림은 두 점마다 한 번만 셈한다)
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const jx = (noise(x / 5, y / 5, 1) - 0.5) * 4.4;
      const jy = (noise(x / 5, y / 5, 2) - 0.5) * 4.4;
      const straight = cells[(y >> 2) * W + (x >> 2)];
      for (let i = 0; i < 4; i++) {
        const px = x + (i & 1);
        const py = y + (i >> 1);
        kinds[py * w + px] = straight === 4 || straight === 6 ? straight : cells[lim(Math.floor((py + jy) / DOTS), H) * W + lim(Math.floor((px + jx) / DOTS), W)];
      }
    }
  }
  const warm = (x: number, y: number) => !!m.open?.heat?.some((o) => Math.hypot(x - o.x - 0.5, y - o.y - 0.5) + (noise(x * 0.9, y * 0.9, 5) - 0.5) * 3 < o.r);
  const kd = (x: number, y: number) => kinds[lim(y, h) * w + lim(x, w)];
  const img = g.createImageData(w, h);
  const C = Object.fromEntries(Object.entries({ ...k, plank: '#b0763f', plankDark: '#7a4c28', bog: '#b4dc3c', bogEdge: '#7fa82c', rail: '#6b4a38', wall: k.wall ?? k.under, foam: k.wall ? '#ffe08a' : '#6fb0ee' }).filter(([, v]) => typeof v === 'string' && v.startsWith('#')).map(([n, v]) => [n, rgb(v as string)]));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = kd(x, y);
      const edge = kd(x - 1, y) !== t || kd(x + 1, y) !== t || kd(x, y - 1) !== t || kd(x, y + 1) !== t;
      let col = hash(x >> 1, y) < 0.045 ? C.speck : C.base;
      if (m.open?.heat?.length && (t === 0 || t === 1) && warm(x / DOTS, y / DOTS)) col = t === 1 ? [227, 178, 122] : hash(x >> 1, y) < 0.045 ? [76, 146, 63] : [95, 168, 74];
      else if (t === 0 && (kd(x, y - 1) === 3 || kd(x, y - 2) === 3)) col = C.speck;
      if (t === 1 && !(m.open?.heat?.length && warm(x / DOTS, y / DOTS))) col = edge ? C.pathEdge : C.path;
      if (t === 2) col = edge ? C.waterEdge : hash(x >> 2, y, 3) < 0.03 ? C.foam : C.water;
      if (t === 3) col = k.wall && [1, 2, 3, 4].some((d) => kd(x, y + d) !== 3) ? (kd(x, y + 1) !== 3 || (y & 1 && (x >> 1) % 3 === 0) ? C.under : C.wall) : C.under;
      if (t === 4) col = (x + y) % 3 === 0 ? C.plankDark : C.plank;
      if (t === 5) col = edge ? C.bogEdge : C.bog;
      if (t === 6) col = (x & 3) === 1 || (y & 3) === 1 ? C.rail : C.base;
      const i = (y * w + x) * 4;
      img.data[i] = col[0];
      img.data[i + 1] = col[1];
      img.data[i + 2] = col[2];
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // 세워 놓은 것: 위에서 아래로 겹친다
  const trees = k.tree === 'none' ? [] : m.id === 'pass' || m.id === 'lake' ? [pine(9, '#5d8296', '#e8f1fa', '#34505f'), pine(7, '#6a8fa2', '#f4f9ff', '#34505f')] : k.tree === 'pine' ? [pine(9, '#1d5a48', '#2f7f5c', '#0f3230'), pine(7, '#1f6248', '#35875f', '#0f3230'), roundTree(3, '#23684a', '#3a8f58', '#58ac66', '#123c34')] : m.id === 'swamp' ? [roundTree(3, '#2f6238', '#467f42', '#669c4e', '#1a3d2c'), roundTree(3, '#3a6636', '#52803e', '#72984a', '#1a3d2c')] : [roundTree(3, '#2f8040', '#4cab4a', '#7fd05c', '#1d5236'), roundTree(4, '#2f8040', '#4aa548', '#78ca58', '#1d5236')];
  const rock = sprite(7, 6, '#3c3f4c', (p) => p.disc(3, 3, 2, 1.6, '#7d8496').r(2, 2, 2, 1, '#aab2c0'));
  const icicle = sprite(6, 7, '#4a7fae', (p) => p.r(1, 2, 4, 4, '#a8dcf4').r(2, 1, 2, 4, '#e4f8ff'));
  const stump = sprite(6, 6, '#3a2418', (p) => p.r(2, 1, 2, 4, '#7d5638').r(1, 2, 1, 1, '#7d5638'));
  const bush = sprite(8, 7, '#1d5236', (p) => p.disc(3.5, 3, 2.4, 2, '#4a9a48'));
  const lamp = sprite(5, 6, '#3a2418', (p) => p.r(1, 1, 3, 3, '#ffd25a').r(2, 2, 1, 1, '#fff6c8'));
  const pillar = sprite(6, 8, '#2a1f2c', (p) => p.r(1, 1, 4, 6, '#8b8296').r(1, 1, 4, 1, '#b8aec0'));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = m.rows[y][x];
      const cx = x * DOTS + 2;
      const by = y * DOTS + DOTS;
      const put = (s: HTMLCanvasElement, dx = 0, dy = 0) => g.drawImage(s, Math.round(cx - s.width / 2 + dx), by - s.height + dy + 1);
      if (ch === 'T' && trees.length) {
        const rim = at(x - 1, y) !== 'T' || at(x + 1, y) !== 'T' || at(x, y + 1) !== 'T';
        if ((x + (y & 1)) % 2 === 0 || (rim && hash(x, y, 4) < 0.35)) put(trees[Math.floor(hash(x, y, 5) * trees.length)], Math.round((hash(x, y, 6) - 0.5) * 3), Math.round((hash(x, y, 7) - 0.5) * 2));
      } else if (ch === 'R') put(rock);
      else if (ch === 'I') put(icicle);
      else if (ch === 'Y') put(stump);
      else if (ch === 'B') put(bush);
      else if (ch === 'P') put(m.id === 'mine' ? lamp : pillar);
      else if (ch === '*') new Pen(g).disc(cx, by - 2, 2, 1, '#3a2228').r(cx - 1, by - 2, 2, 1, '#ffb040');
      else if (ch === ',' && !k.wall && hash(x, y, 8) < 0.5) new Pen(g).r(cx - 1, by - 3, 1, 2, k.speck).r(cx + 1, by - 2, 1, 1, m.id === 'field' ? '#ffd86a' : k.speck);
    }
  }
  full.set(stamp, c);
  return c;
}

/* ---- 지도 표시 ---- */
const INK = { '#': '#20140e' };
const ICONS = {
  stone: letters(['..#####..', '.#wwwgg#.', '.#wbbgg#.', '.#gbbgd#.', '..#ggd#..', '..#wgd#..', '.#wwggd#.', '.#gggdd#.', '.#######.'], { ...INK, w: '#dff2f6', g: '#a9bcc6', d: '#74889a', b: '#4fd0ff' }),
  door: letters(['..#####..', '.#ooooo#.', '#oobbboo#', '#obbbbbo#', '#obbbbbo#', '#obbbybo#', '#obbbbbo#', '#obbbbbo#', '#########'], { ...INK, o: '#c9b08a', b: '#8a5230', y: '#ffd25a' }),
  camp: letters(['...###...', '..#rl#...', '..#rll#..', '.#rrdll#.', '.#rddll#.', '#rrdddll#', '#########'], { ...INK, r: '#c2402e', l: '#f07850', d: '#4a1c18' }),
  fire: letters(['....#....', '...#o#...', '..#oo##..', '.#ooyo#..', '.#oyyoo#.', '#ooywyoo#', '#ooywyoo#', '.#ooyoo#.', '..#####..'], { ...INK, o: '#ff8a2c', y: '#ffd25a', w: '#fff6c8' }),
  cold: letters(['....#....', '...#o#...', '..#oo##..', '.#ooyo#..', '.#oyyoo#.', '#ooywyoo#', '#ooywyoo#', '.#ooyoo#.', '..#####..'], { ...INK, o: '#5f93c8', y: '#a8d4f4', w: '#f0faff' }),
  place: letters(['..#..', '.#p#.', '#ppp#', '.#p#.', '..#..'], { ...INK, p: '#fff0c4' }),
  chest: letters(['.#####.', '#ooooo#', '#yyyyy#', '#ooyoo#', '#ooooo#', '#######'], { ...INK, o: '#c47a34', y: '#ffd85a' }),
  folk: letters(['..#####..', '.#ppppp#.', '#ppppppp#', '#pwpppwp#', '#ppppppp#', '.#ppppp#.', '..#pp##..', '..#p#....', '..##.....'], { ...INK, p: '#ffa8e0', w: '#5a2048' }),
  giant: letters(['.#.....#.', '#g#####g#', '#ggggggg#', '#gyyggyy#', '#ggggggg#', '#gdwdwdg#', '.#ddddd#.', '..#####..'], { ...INK, g: '#a6f04a', d: '#5f9a2c', y: '#20140e', w: '#ffffff' }),
  asleep: letters(['.#.....#.', '#g#####g#', '#ggggggg#', '#gyyggyy#', '#ggggggg#', '.#ddddd#.', '..#####..'], { ...INK, g: '#93a07e', d: '#66705a', y: '#20140e' }),
  exit: letters(['...###...', '..#www#..', '.#wwwww#.', '#wwwwwww#', '###www###', '..#www#..', '..#####..'], { ...INK, w: '#ffffff' }),
  locked: letters(['..###..', '.#...#.', '.#...#.', '#######', '#kkkkk#', '#kk#kk#', '#kkkkk#', '#######'], { ...INK, k: '#b8a88c' }),
  goal: letters(['....#....', '...#p#...', '...#p#...', '####p####', '#ppppppp#', '.#ppppp#.', '.#pp#pp#.', '#pp#.#pp#', '###...###'], { ...INK, p: '#ff5fd0' }),
} satisfies Record<string, HTMLCanvasElement>;
export type IconId = keyof typeof ICONS;
export const mapIcon = (id: IconId): HTMLCanvasElement => ICONS[id];
const urls = new Map<IconId, string>();
/** 글 속에 넣는 표시 그림 */
export function iconImg(id: IconId, scale = 2): string {
  if (!urls.has(id)) urls.set(id, ICONS[id].toDataURL());
  return `<img class="mico" src="${urls.get(id)}" width="${ICONS[id].width * scale}" height="${ICONS[id].height * scale}" alt="">`;
}

/* ---- 양피지 세계 지도 ---- */
export const WORLD_W = 172;
export const WORLD_H = 212;
const OUT = '#4a2f1c';

const LANDMARK: Record<MapId, () => HTMLCanvasElement> = {
  town: () => sprite(38, 30, OUT, (p) => {
    p.r(5, 15, 28, 13, '#b9b2a8').r(5, 15, 28, 2, '#d8d2c6').r(5, 26, 28, 2, '#8f887e');
    for (let i = 0; i < 7; i++) p.r(5 + i * 4, 13, 2, 2, '#d8d2c6');
    for (const x of [2, 29]) {
      p.r(x, 11, 7, 17, '#c9c2b6').r(x + 5, 11, 2, 17, '#968f86').r(x + 2, 17, 2, 3, '#4a4250');
      for (let i = 0; i < 6; i++) p.r(x + 3 - Math.round(i * 0.7), 5 + i, Math.round(i * 1.4) + 1, 1, i % 2 ? '#3f74c4' : '#4c86d8');
    }
    p.r(14, 7, 10, 10, '#d2cbbf').r(22, 7, 2, 10, '#a09a90').r(18, 1, 1, 6, '#6a4028').r(19, 1, 5, 3, '#e04a3a').r(15, 5, 2, 2, '#d8d2c6').r(21, 5, 2, 2, '#d8d2c6');
    p.disc(19, 23, 3, 3, '#5a3520').r(16, 23, 7, 5, '#5a3520').r(17, 10, 2, 3, '#4a4250').r(20, 10, 2, 3, '#4a4250');
  }),
  field: () => scene(48, 34, (put) => {
    const a = roundTree(5, '#3d8a44', '#5cb552', '#92da68', '#24583a');
    const b = roundTree(4, '#3d8a44', '#58b04e', '#8cd464', '#24583a');
    put(b, 8, 2); put(a, 28, 0); put(b, 20, 6); put(a, 0, 10); put(b, 36, 12);
    // 풍차 없는 작은 농가
    put(sprite(16, 15, OUT, (p) => { for (let i = 0; i < 6; i++) p.r(6 - i + 1, 1 + i, 3 + i * 2, 1, i % 2 ? '#c4543a' : '#dc6a48'); p.r(3, 7, 10, 6, '#e6cfa0').r(7, 9, 3, 4, '#7a4a2c'); }), 16, 15);
  }),
  forest: () => scene(50, 38, (put) => {
    const a = pine(16, '#1f5c48', '#35886a', '#12332e');
    const b = pine(13, '#23664c', '#3c9470', '#12332e');
    put(b, 9, 2); put(b, 22, 0); put(b, 33, 3); put(a, 1, 9); put(a, 14, 8); put(a, 27, 9); put(b, 38, 15); put(b, 8, 20); put(b, 22, 20);
  }),
  mine: () => sprite(48, 36, OUT, (p) => {
    p.hill(14, 6, 26, 12, '#b0957e', '#84695a', 1).hill(35, 9, 23, 11, '#a98d78', '#7c6254', 2).hill(24, 1, 32, 17, '#c2a78c', '#917462', 3);
    p.r(23, 1, 2, 3, '#f4ead6').r(22, 4, 4, 2, '#f4ead6');
    p.r(18, 21, 12, 12, '#8a5a34').r(20, 23, 8, 10, '#241814').r(17, 20, 14, 2, '#a87444').r(23, 24, 2, 2, '#ffd25a').r(22, 31, 4, 1, '#8a8a92');
  }),
  swamp: () => scene(48, 32, (put) => {
    put(sprite(44, 18, '#2f5450', (p) => p.disc(14, 9, 12, 6, '#4b8f86').disc(31, 10, 11, 5, '#4b8f86').r(8, 7, 6, 1, '#86c4b4').r(26, 11, 7, 1, '#86c4b4').disc(20, 12, 2, 1, '#8cc452').disc(35, 8, 2, 1, '#8cc452')), 2, 13);
    const reed = sprite(8, 16, '#33402a', (p) => p.r(2, 5, 1, 10, '#7a9a48').r(5, 3, 1, 12, '#8aaa50').r(2, 2, 1, 4, '#7a4a2c').r(5, 1, 1, 4, '#8a5634'));
    put(sprite(20, 24, '#33261f', (p) => p.r(9, 6, 3, 16, '#7a6656').r(8, 20, 6, 2, '#7a6656').r(4, 8, 5, 1, '#7a6656').r(3, 4, 1, 5, '#7a6656').r(12, 6, 4, 1, '#7a6656').r(16, 2, 1, 5, '#7a6656').r(9, 1, 1, 6, '#7a6656')), 16, 0);
    put(reed, 1, 6); put(reed, 38, 4); put(reed, 32, 14);
  }),
  volcano: () => sprite(50, 38, '#2c1a1e', (p) => {
    p.hill(12, 14, 21, 11, '#8a6468', '#5f4148', 4).hill(39, 16, 19, 10, '#845e62', '#5a3d44', 5).hill(26, 4, 32, 17, '#9a6e6c', '#68474c', 6, 4);
    p.r(22, 4, 9, 2, '#ffc24a').r(24, 6, 3, 6, '#ff8a2c').r(25, 11, 2, 8, '#ff6a20').r(27, 17, 2, 7, '#ff6a20').r(21, 6, 2, 5, '#ff8a2c').r(20, 10, 1, 6, '#ff6a20').disc(28, 28, 4, 2, '#ff8a2c').r(25, 1, 2, 2, '#ffd86a').r(29, 2, 1, 1, '#ff8a2c');
  }),
  dungeon: () => sprite(28, 28, OUT, (p) => {
    p.r(6, 8, 14, 18, '#aaa39c').r(16, 8, 4, 18, '#7f7976').r(6, 5, 3, 4, '#c4beb4').r(11, 6, 3, 3, '#c4beb4').r(20, 16, 5, 10, '#938c88').r(3, 21, 4, 5, '#b8b1a8').disc(12, 20, 3, 3, '#241a20').r(9, 20, 7, 6, '#241a20').r(8, 11, 3, 1, '#7f7976').r(12, 14, 3, 1, '#7f7976').r(11, 21, 1, 1, '#ffd25a').r(14, 21, 1, 1, '#ffd25a');
  }),
  deep: () => sprite(28, 28, '#2c2030', (p) => {
    p.r(4, 22, 20, 4, '#8e8696').r(5, 8, 5, 15, '#a89fb0').r(18, 8, 5, 15, '#8a8194').disc(14, 9, 9, 6, '#a89fb0').disc(14, 14, 5, 6, '#7a4ad0').r(9, 14, 11, 9, '#7a4ad0').disc(14, 16, 3, 4, '#b890ff').disc(14, 17, 1, 2, '#f0e4ff').r(5, 8, 3, 1, '#d0c8d8');
  }),
  den: () => sprite(32, 26, '#2c2a34', (p) => {
    p.disc(16, 16, 13, 9, '#8b8f9c').r(3, 16, 26, 8, '#8b8f9c').disc(12, 12, 6, 4, '#aeb4c0').r(24, 14, 5, 10, '#6a6e7c').disc(16, 19, 6, 5, '#1a1820').r(10, 19, 13, 5, '#1a1820').r(13, 18, 2, 1, '#ffe05a').r(18, 18, 2, 1, '#ffe05a');
  }),
  quarry: () => sprite(34, 26, OUT, (p) => {
    p.disc(17, 17, 15, 6, '#9a8474').disc(17, 18, 11, 4, '#6c564c').disc(17, 19, 7, 2, '#43332f').r(8, 13, 2, 2, '#ffd25a').r(24, 14, 2, 1, '#ffd25a').r(16, 4, 2, 13, '#8a5a34').r(11, 4, 12, 2, '#aab2bc').r(9, 5, 3, 2, '#8a929c').r(22, 5, 3, 2, '#8a929c');
  }),
  lair: () => sprite(34, 28, '#1f3c34', (p) => {
    p.disc(17, 21, 14, 5, '#4b8f86').r(9, 21, 6, 1, '#86c4b4');
    for (const [x, t] of [[9, 9], [17, 4], [25, 8]] as const) p.r(x - 1, t + 2, 3, 19 - t, '#4f9a4a').r(x + 1, t + 2, 1, 19 - t, '#34743c').disc(x, t + 1, 3, 2, '#62b256').r(x - 2, t, 1, 1, '#ffe05a').r(x + 2, t, 1, 1, '#ffe05a');
  }),
  pass: () => sprite(46, 32, '#3f5a74', (p) => {
    p.hill(12, 9, 22, 11, '#dfe9f5', '#a4b7cf', 6).hill(34, 11, 21, 10, '#d6e2f0', '#9aaec8', 7).hill(23, 2, 30, 15, '#f2f7fd', '#b4c5da', 8);
    p.r(20, 24, 7, 3, '#6a4a34').r(21, 20, 5, 4, '#ff9a3a').r(22, 18, 3, 3, '#ffd25a').r(23, 21, 1, 2, '#fff6c8');
  }),
  antler: () => sprite(40, 32, '#33506c', (p) => {
    // 눈 언덕 위의 얼음 뿔
    p.hill(20, 18, 36, 12, '#e6eff9', '#a8bbd2', 6);
    for (const [x, y, h] of [[14, 5, 13], [25, 5, 13], [9, 3, 8], [30, 3, 8], [17, 2, 5], [22, 2, 5]]) p.r(x, y, 2, h, '#8fd0f0').r(x, y, 1, h, '#e2f6ff');
    p.r(9, 10, 6, 2, '#8fd0f0').r(26, 10, 6, 2, '#8fd0f0').r(17, 15, 6, 6, '#7a5a48').r(18, 21, 4, 3, '#5c4236').r(18, 17, 1, 1, '#ffd25a').r(21, 17, 1, 1, '#ffd25a');
  }),
  lake: () => sprite(44, 26, '#2f5a80', (p) => {
    // 언 호수와 갈라진 금, 낚시 구멍 곁의 등불
    p.disc(22, 14, 19, 9, '#eaf2fb').disc(22, 14, 17, 7, '#a9d6ee').disc(18, 12, 10, 3, '#d2eefa');
    for (const [x, y, w] of [[12, 14, 5], [16, 15, 4], [19, 14, 4], [22, 16, 5], [26, 15, 3], [20, 17, 2], [24, 12, 4]]) p.r(x, y, w, 1, '#5f9cc4');
    p.disc(31, 13, 3, 1.6, '#2f5a80').r(35, 6, 1, 8, '#6a4a34').r(34, 5, 3, 3, '#ffc24a');
  }),
  watch: () => sprite(30, 34, '#2c4058', (p) => {
    // 얼음에 묻힌 망루
    p.hill(15, 22, 28, 10, '#e6eff9', '#a8bbd2', 5);
    p.r(9, 8, 12, 19, '#9aaac2').r(9, 8, 4, 19, '#b9c7da').r(7, 5, 16, 4, '#7f90ac').r(7, 3, 3, 3, '#9aaac2').r(13, 3, 4, 3, '#9aaac2').r(20, 3, 3, 3, '#9aaac2').r(13, 13, 4, 6, '#2c4058').r(14, 14, 2, 3, '#8fd8ff').r(9, 23, 12, 3, '#d9f2ff');
  }),
  throne: () => sprite(34, 32, '#1e2c50', (p) => {
    // 얼음 왕좌와 화로 불빛
    p.hill(17, 21, 32, 10, '#dbe6f6', '#93a6c8', 5);
    for (const [x, y, h] of [[8, 9, 15], [12, 5, 19], [16, 1, 23], [20, 5, 19], [24, 9, 15]]) p.r(x, y, 3, h, '#4f8fcc').r(x, y, 1, h, '#c8ecff');
    p.r(12, 18, 11, 7, '#2c447c').r(13, 19, 9, 3, '#eef6ff').r(15, 13, 5, 5, '#0c1028').r(16, 15, 1, 1, '#9fe8ff').r(18, 15, 1, 1, '#9fe8ff');
    p.r(4, 25, 3, 2, '#6a4a34').r(4, 23, 3, 2, '#ff9a3a').r(28, 25, 3, 2, '#6a4a34').r(28, 23, 3, 2, '#ff9a3a');
  }),
  peak: () => sprite(40, 34, '#2a141a', (p) => {
    p.hill(20, 8, 24, 16, '#7c5058', '#4e313c', 8, 5).r(15, 8, 11, 2, '#ffc24a').r(18, 10, 3, 7, '#ff7a28').r(22, 10, 1, 9, '#ff7a28');
    // 분화구 위의 날개
    p.r(18, 3, 5, 6, '#b03a34').r(11, 1, 4, 3, '#b03a34').r(8, 3, 4, 2, '#b03a34').r(14, 3, 5, 3, '#b03a34').r(26, 1, 4, 3, '#8a2a2c').r(29, 3, 4, 2, '#8a2a2c').r(22, 3, 5, 3, '#8a2a2c').r(19, 1, 1, 2, '#e8c890').r(21, 1, 1, 2, '#e8c890').r(19, 4, 1, 1, '#ffe05a').r(21, 4, 1, 1, '#ffe05a');
  }),
};
/** 여러 그림을 늘어놓은 한 장 */
function scene(w: number, h: number, draw: (put: (s: HTMLCanvasElement, x: number, y: number) => void) => void) {
  const [c, g] = sheet(w, h);
  draw((s, x, y) => g.drawImage(s, x, y));
  return c;
}

/** 넓은 지역의 땅 색과 크기 */
const LANDS: Partial<Record<MapId, [string, number, number]>> = { field: ['#b4cc74', 44, 36], forest: ['#86ad72', 36, 32], mine: ['#c9ab86', 30, 40], swamp: ['#9db488', 32, 32], volcano: ['#c79a80', 36, 44], pass: ['#dbe5ee', 32, 24], lake: ['#c4dfee', 28, 24] };

/** spots: 자리(%), known: 가 본 곳, links: 이어진 길 */
export function paintWorld(c: HTMLCanvasElement, spots: Record<MapId, [number, number]>, known: (id: MapId) => boolean, links: [MapId, MapId][]) {
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext('2d')!;
  const pos = (id: MapId): [number, number] => [Math.round((spots[id][0] / 100) * WORLD_W), Math.round((spots[id][1] / 100) * WORLD_H)];
  const lands = (Object.keys(LANDS) as MapId[]).map((id) => ({ id, p: pos(id), c: rgb(LANDS[id]![0]), rx: LANDS[id]![1], ry: LANDS[id]![2], on: known(id) }));
  const img = g.createImageData(WORLD_W, WORLD_H);
  const paper = rgb('#e6cf9c');
  const stain = rgb('#d8bc84');
  const brown = rgb('#a9824e');
  const who = new Int8Array(WORLD_W * WORLD_H).fill(-1);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      let best = 1;
      lands.forEach((l, i) => {
        const d = Math.hypot((x - l.p[0]) / l.rx, (y - l.p[1]) / l.ry) + (noise(x / 9, y / 9, 3) - 0.5) * 0.55;
        if (l.on && d < best) {
          best = d;
          who[y * WORLD_W + x] = i;
        }
      });
    }
  }
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = y * WORLD_W + x;
      const rim = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y) + noise(x / 6, y / 6, 7) * 5;
      let col = noise(x / 22, y / 22, 4) > 0.55 && dither(x, y, 0.5) ? stain : paper;
      if (rim < 6) col = rim < 4 || dither(x, y, 0.5) ? brown : stain;
      else if (who[i] >= 0) {
        col = lands[who[i]].c;
        const edge = who[i - 1] !== who[i] || who[i + 1] !== who[i] || who[i - WORLD_W] !== who[i] || who[i + WORLD_W] !== who[i];
        if (edge) col = col.map((v) => Math.round(v * 0.8)) as [number, number, number];
      }
      img.data.set([...col, 255], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
  // 초원을 가로지르는 강
  if (known('field')) {
    const [fx, fy] = pos('field');
    for (let x = fx - 36; x < fx + 38; x++) {
      const y = Math.round(fy + 19 + Math.sin(x / 9) * 2.4);
      if (who[y * WORLD_W + x] === 0) new Pen(g).r(x, y - 1, 1, 5, '#4a7fae').r(x, y, 1, 3, '#6fb4e8');
    }
  }
  // 길: 점선
  for (const [a, b] of links) {
    const [x0, y0] = pos(a);
    const [x1, y1] = pos(b);
    const on = known(a) && known(b);
    const n = Math.hypot(x1 - x0, y1 - y0);
    const bend = (hash(x0, y1) - 0.5) * 10;
    for (let d = 0; d < n; d += 1) {
      if (d % 6 > 3) continue;
      const t = d / n;
      const s = Math.sin(t * Math.PI) * bend;
      const x = Math.round(x0 + (x1 - x0) * t - ((y1 - y0) / n) * s);
      const y = Math.round(y0 + (y1 - y0) * t + ((x1 - x0) / n) * s);
      g.fillStyle = on ? '#8a4a24' : '#c0a06a';
      g.fillRect(x, y, 2, 2);
    }
  }
  // 드문드문 놓는 풀 · 나무
  const near = (x: number, y: number) => (Object.keys(spots) as MapId[]).some((id) => Math.abs(pos(id)[0] - x) < 30 && y > pos(id)[1] - 24 && y < pos(id)[1] + 26);
  const bits: Partial<Record<MapId, HTMLCanvasElement>> = { field: roundTree(3, '#4a9448', '#6cbc58', '#9cdc70', '#2f6440'), forest: pine(9, '#2a6a50', '#449a74', '#1c4238'), mine: sprite(12, 9, OUT, (p) => p.hill(6, 1, 7, 4, '#b0957e', '#84695a', 1)), swamp: roundTree(3, '#4a7444', '#64904e', '#86ac60', '#2c4a34'), pass: pine(9, '#6a8fa2', '#f0f6fc', '#4a6678'), volcano: sprite(12, 9, '#3c2428', (p) => p.hill(6, 1, 7, 4, '#96706e', '#68484e', 2)) };
  for (let y = 8; y < WORLD_H - 14; y += 9) {
    for (let x = 8; x < WORLD_W - 12; x += 10) {
      const w = who[(y + 6) * WORLD_W + x + 4];
      if (w < 0 || hash(x, y, 9) > 0.6 || near(x + 4, y + 4)) continue;
      g.drawImage(bits[lands[w].id]!, x + Math.round(hash(x, y, 10) * 4), y + Math.round(hash(x, y, 11) * 3));
    }
  }
  const cloud = sprite(34, 22, '#b89c68', (p) => p.disc(10, 13, 8, 6, '#f4e8c8').disc(22, 14, 9, 5, '#f4e8c8').disc(16, 8, 8, 6, '#f4e8c8').r(4, 17, 26, 2, '#ddc899'));
  const order = (Object.keys(spots) as MapId[]).sort((a, b) => spots[a][1] - spots[b][1]);
  for (const id of order) {
    const s = known(id) ? LANDMARK[id]() : cloud;
    const [x, y] = pos(id);
    g.drawImage(s, x - (s.width >> 1), y - (s.height >> 1));
  }
}
export type { Ctx };
