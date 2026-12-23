import Phaser from 'phaser';
import { FOG } from '../config';
import { seededRng } from '../systems/loot';

/**
 * 모든 그림을 코드로 만든다 (외부 이미지 파일 없음).
 * 문자 지도: '.' = 투명, 나머지 글자는 팔레트 색.
 */
type Palette = Record<string, number>;

export function pixelTexture(scene: Phaser.Scene, key: string, rows: string[], palette: Palette): void {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${key} ${i}번째 줄 길이가 ${r.length} (기대 ${w})`);
  });
  const g = scene.add.graphics();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = palette[ch];
      if (color === undefined) throw new Error(`${key}: 팔레트에 없는 문자 '${ch}'`);
      g.fillStyle(color, 1);
      g.fillRect(x, y, 1, 1);
    }
  });
  g.generateTexture(key, w, rows.length);
  g.destroy();
}

export function drawTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) {
  const g = scene.add.graphics();
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** 바탕색 + 점 무늬 */
function noiseTile(scene: Phaser.Scene, key: string, seed: number, base: number, dots: number[], count: number, extra?: (g: Phaser.GameObjects.Graphics, rnd: () => number) => void) {
  drawTexture(scene, key, 16, 16, (g) => {
    const rnd = seededRng(seed);
    g.fillStyle(base, 1).fillRect(0, 0, 16, 16);
    for (let i = 0; i < count; i++) {
      g.fillStyle(dots[Math.floor(rnd() * dots.length)], 1);
      g.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1 + Math.floor(rnd() * 2));
    }
    extra?.(g, rnd);
  });
}

export function makeTextures(scene: Phaser.Scene) {
  characters(scene);
  tiles(scene);
  props(scene);
  effects(scene);
  kenney(scene);
  materials(scene);
  forestFolk(scene);
  mineFolk(scene);
  swampFolk(scene);
  volcanoFolk(scene);
  hudIcons(scene);
  wayMarks(scene);
  m5b(scene);
}

/** 의뢰 게시판 · 보물 고블린 · 보조 기술 아이콘 · 조명 · 바닥 장식 */
function m5b(scene: Phaser.Scene) {
  const O = 0x1a1414;
  // 보물 고블린: 고블린 + 등에 멘 금화 자루
  pixelTexture(scene, 'treasuregob', [
    '................',
    '.....OOOOOO.YY..',
    'OO..OggggggOyyY.',
    'OgOOggggggggOyyY',
    '.OggRRggggRRgOyY',
    '..OggggNNggggOY.',
    '...OgTTTTTTgOyyY',
    '....OOOOOOOOyyyY',
    '...OvvvvvvvOyWyY',
    '..gOvvvvvvvOyyyY',
    '..gOvvLLLLvvOYY.',
    '...OvvvvvvvvO...',
    '....OccOOccO....',
    '....OccO.OccO...',
    '...OOOO..OOOO...',
    '................',
  ], { O: 0x3f2631, g: 0xa0c040, R: 0xffd040, N: 0x6a8a2f, T: 0xf5f5dc, v: 0x8a5a30, L: 0x3e2723, c: 0x4e342e, Y: 0x8a5a10, y: 0xf2c14e, W: 0xfff4c0 });
  // 의뢰 게시판: 나무 판에 종이 쪽지
  pixelTexture(scene, 'npc-board', [
    '................',
    '.OOOOOOOOOOOOOO.',
    '.ObbbbbbbbbbbbO.',
    '.ObwwbbbpppbbbO.',
    '.ObwlbwwbplpbbO.',
    '.ObwwbwlbpppbbO.',
    '.ObbbbwwbbbwwbO.',
    '.ObpppbbbwwblwO.',
    '.ObplpbbbwlbwwO.',
    '.ObpppbbbwwbbbO.',
    '.OOOOOOOOOOOOOO.',
    '...Od......dO...',
    '...Od......dO...',
    '...Od......dO...',
    '..OOdO....OdOO..',
    '................',
  ], { O: 0x2a1a10, b: 0x8a5a34, d: 0x6a4224, w: 0xf2ead2, l: 0x8a7a6a, p: 0xffe08a });
  // 보조 기술 아이콘 (16x16, 흰 선)
  const W = 0xffffff;
  pixelTexture(scene, 'ico-dash', [
    '................',
    '................',
    '.........OO.....',
    '..OOOO...OwO....',
    '.OwwwwO..OwwO...',
    '..OOOO.OOOwwwO..',
    '.OOOOOOwwwwwwwO.',
    'OwwwwwwwwwwwwwwO',
    '.OOOOOOwwwwwwwO.',
    '..OOOO.OOOwwwO..',
    '.OwwwwO..OwwO...',
    '..OOOO...OwO....',
    '.........OO.....',
    '................',
    '................',
    '................',
  ], { O, w: W });
  pixelTexture(scene, 'ico-guard', [
    '................',
    '...OOOOOOOOOO...',
    '..OwwwwwwwwwwO..',
    '..OwyyyyyyyywO..',
    '..OwyyyyyyyywO..',
    '..OwyyywwyyywO..',
    '..OwyyywwyyywO..',
    '..OwywwwwwwywO..',
    '..OwyyywwyyywO..',
    '...OwyywwyywO...',
    '...OwyyyyyywO...',
    '....OwyyyywO....',
    '.....OwyywO.....',
    '......OwwO......',
    '.......OO.......',
    '................',
  ], { O, w: W, y: 0xd8b040 });
  pixelTexture(scene, 'ico-bomb', [
    '..........y.....',
    '.........yry....',
    '..........y.....',
    '.........O......',
    '........OO......',
    '......OOkkOO....',
    '.....OwkkkkkO...',
    '....OwkkkkkkkO..',
    '....OkkkkkkkkO..',
    '...OkkkkkkkkkkO.',
    '...OkkkkkkkkkkO.',
    '...OkkkkkkkkkkO.',
    '....OkkkkkkkkO..',
    '.....OkkkkkkO...',
    '......OOOOOO....',
    '................',
  ], { O, w: W, k: 0x5a4a6a, y: 0xffe060, r: 0xff5020 });
  pixelTexture(scene, 'ico-cry', [
    '................',
    '..O.........O...',
    '.OwO.......OwO..',
    '..OwO.OOO.OwO...',
    '...O.OwwwO.O....',
    '....OwwwwwO.....',
    '.OO.OwOwOwO.OO..',
    'OwwOOwwwwwOOwwO.',
    '.OO.OwOOOwO.OO..',
    '....OwwrwwO.....',
    '...O.OwwwO.O....',
    '..OwO.OOO.OwO...',
    '.OwO.......OwO..',
    '..O.........O...',
    '................',
    '................',
  ], { O, w: W, r: 0xff5a4a });
  // 화염병 (날아가는 것)
  pixelTexture(scene, 'bomb-proj', ['..y...', '.yry..', '..O...', '.OkkO.', 'OkkkkO', 'OkkkkO', '.OOOO.'], { O, k: 0x5a4a6a, y: 0xffe060, r: 0xff5020 });
  // 벽 횃불
  pixelTexture(scene, 'torch', [
    '...yy...',
    '..yrry..',
    '..yrRry.',
    '..yrRr..',
    '...yr...',
    '..OkkO..',
    '...Ok...',
    '...Ok...',
    '..OOkO..',
    '...Ok...',
  ], { O: 0x2a1a10, k: 0x7a5030, y: 0xffe060, r: 0xff9a30, R: 0xfff4c0 });
  pixelTexture(scene, 'torch-w', [
    '....y...',
    '...yry..',
    '..yrRry.',
    '..yrRry.',
    '...yry..',
    '..OkkO..',
    '...Ok...',
    '...Ok...',
    '..OOkO..',
    '...Ok...',
  ], { O: 0x2a1a10, k: 0x7a5030, y: 0xffe060, r: 0xff9a30, R: 0xfff4c0 });
  // 조명: 가운데가 밝은 원 (어둠을 지우는 데 쓴다)
  const size = 64;
  const lt = scene.textures.createCanvas('light', size, size)!;
  const ctx = lt.context;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  lt.refresh();
  // 벽 아래 그늘 (위에서 내려오는 어두운 띠)
  drawTexture(scene, 'ao-top', 16, 6, (g) => {
    for (let y = 0; y < 6; y++) g.fillStyle(0x000000, 0.32 * (1 - y / 6)).fillRect(0, y, 16, 1);
  });
  drawTexture(scene, 'ao-left', 4, 16, (g) => {
    for (let x = 0; x < 4; x++) g.fillStyle(0x000000, 0.2 * (1 - x / 4)).fillRect(x, 0, 1, 16);
  });
  drawTexture(scene, 'ao-right', 4, 16, (g) => {
    for (let x = 0; x < 4; x++) g.fillStyle(0x000000, 0.2 * (x / 4)).fillRect(x, 0, 1, 16);
  });
  // 바닥 장식 (16x16, 투명 바탕)
  pixelTexture(scene, 'dec-tuft', [
    '................', '................', '................', '................',
    '................', '................', '........l.......', '...l...lgl......',
    '..lgl...gg..l...', '..gg.l..g..lgl..', '...g.gl.....gg..', '.....g.......g..',
    '................', '................', '................', '................',
  ], { l: 0x8fd06a, g: 0x4f8a3a });
  pixelTexture(scene, 'dec-pebbles', [
    '................', '................', '................', '....OO..........',
    '...OssO.........', '....OO.....O....', '..........OsO...', '...........O....',
    '................', '.....O..........', '....OsO.....OO..', '.....O.....OssO.',
    '............OO..', '................', '................', '................',
  ], { O: 0x4a4440, s: 0x9a948a });
  pixelTexture(scene, 'dec-leaves', [
    '................', '................', '..r.............', '.rr........o....',
    '..........oo....', '................', '......o.........', '.....oo.....r...',
    '...........rr...', '................', '..o.............', '.oo........o....',
    '..........oo....', '................', '................', '................',
  ], { r: 0xb0502a, o: 0xd8902a });
  pixelTexture(scene, 'dec-crack', [
    '................', '................', '......O.........', '.......O........',
    '.......O........', '......O.O.......', '.....O...O......', '....O.....OO....',
    '...O.......O....', '...........O....', '................', '................',
    '................', '................', '................', '................',
  ], { O: 0x000000 });
  pixelTexture(scene, 'dec-bones', [
    '................', '................', '................', '................',
    '.....w..w.......', '......ww........', '......ww........', '.....w..w.......',
    '..........ww....', '.........wddw...', '..........ww....', '................',
    '................', '................', '................', '................',
  ], { w: 0xd8d2bc, d: 0x9a9480 });
  pixelTexture(scene, 'dec-moss', [
    '................', '................', '...gg...........', '..gggg..........',
    '...gGg..........', '................', '................', '..........gg....',
    '.........gGgg...', '..........gg....', '................', '................',
    '................', '................', '................', '................',
  ], { g: 0x3a6a3a, G: 0x5a9a4a });
}

/** 글자 지도를 n배로 키운다 */
function scaleRows(rows: string[], n: number): string[] {
  const out: string[] = [];
  for (const r of rows) {
    const wide = [...r].map((c) => c.repeat(n)).join('');
    for (let i = 0; i < n; i++) out.push(wide);
  }
  return out;
}

const WOLF_ROWS = [
  '................',
  '..........O..O..',
  '.........OgOOgO.',
  '.........OggggO.',
  '.O......OgggEgOO',
  'OgO....OgggggggN',
  'OggOOOOgggggggOO',
  '.OggggggggggOO..',
  '..OgggggggggO...',
  '..OglllllllgO...',
  '..OggOOOOggO....',
  '..OgO....OgO....',
  '..OgO....OgO....',
  '.OOO....OOO.....',
  '................',
  '................',
];

const GOBLIN_ROWS = [
  '................',
  '.....OOOOOO.....',
  'OO..OggggggO..OO',
  'OgOOggggggggOOgO',
  '.OggRRggggRRggO.',
  '..OggggNNggggO..',
  '...OgTTTTTTgO...',
  '....OOOOOOOO....',
  '...OvvvvvvvvO...',
  '..gOvvvvvvvvOg..',
  '..gOvvLLLLvvOgs.',
  '...OvvvvvvvvO.s.',
  '....OccOOccO....',
  '....OccO.OccO...',
  '...OOOO..OOOO...',
  '................',
];

const SLIME_ROWS = [
  '....OOOOOOOO....',
  '..OOggggggllOO..',
  '.OggggggggglllO.',
  'OgggggggggggllgO',
  'OggWWgggggWWgggO',
  'OggWDgggggWDgggO',
  'OggggggggggggggO',
  'OggggggMMggggggO',
  'OddgggggggggggdO',
  '.OdddggggggdddO.',
  '..OOddddddddOO..',
  '....OOOOOOOO....',
];

/** 검은 숲 식구들 + 도끼 + 전리품 빛기둥 */
function forestFolk(scene: Phaser.Scene) {
  pixelTexture(scene, 'wolf', WOLF_ROWS, { O: 0x2a2230, g: 0x80838f, l: 0xc4c6ce, E: 0xffd23a, N: 0x1a1418 });
  pixelTexture(scene, 'bigwolf', scaleRows(WOLF_ROWS, 2), { O: 0x1c1620, g: 0x5d6070, l: 0xa9abb6, E: 0xff4a3a, N: 0x0e0a0c });
  pixelTexture(scene, 'slinger', GOBLIN_ROWS, {
    O: 0x3f2631, g: 0x9ccc65, R: 0xffd23a, N: 0x6b9b37, T: 0xf5f5dc,
    v: 0x9a7a4a, L: 0x5d4037, c: 0x4e342e, s: 0x9e9e9e,
  });
  pixelTexture(scene, 'goldslime', SLIME_ROWS, { O: 0x7a4a00, g: 0xffc928, l: 0xfff3a0, d: 0xd99a00, W: 0xffffff, D: 0x3a2400, M: 0x7a4a00 });
  pixelTexture(scene, 'axe', [
    '..........bbb.',
    '.........bBBBb',
    'hhhhhhhhhbBBBb',
    'hhhhhhhhhbBBBb',
    '.........bBBBb',
    '..........bbb.',
  ], { h: 0x6d4c41, b: 0x4a505c, B: 0xd5dde6 });
  pixelTexture(scene, 'rock-proj', ['.OO.', 'OssO', 'OsdO', '.OO.'], { O: 0x3a3430, s: 0x9a948a, d: 0x6e6862 });
  pixelTexture(scene, 'mat-pelt', ['........', '.O....O.', '.OppppO.', 'OpplpppO', 'OpppplpO', '.OppppO.', '.O.OO.O.', '........'], { O: 0x2a1e2a, p: 0xb9a48a, l: 0xe0d4c0 });
  // 전리품 빛기둥 (위로 갈수록 옅어짐)
  drawTexture(scene, 'beam', 8, 64, (g) => {
    for (let y = 0; y < 64; y++) {
      const a = Math.pow(y / 63, 1.6);
      g.fillStyle(0xffffff, a * 0.9).fillRect(2, y, 4, 1);
      g.fillStyle(0xffffff, a * 0.35).fillRect(0, y, 8, 1);
    }
  });
}

/** 재료 아이콘 (8×8) */
function materials(scene: Phaser.Scene) {
  const O = 0x2a1e2a;
  pixelTexture(scene, 'mat-jelly', ['........', '...OO...', '..OggO..', '.OgwggO.', '.OggggO.', '.OggggO.', '..OOOO..', '........'], { O, g: 0x6fe0a0, w: 0xe6fff0 });
  pixelTexture(scene, 'mat-fang', ['........', '..OOOO..', '..OwwO..', '..OwwO..', '...OwO..', '...OwO..', '....O...', '........'], { O, w: 0xf0e6c8 });
  pixelTexture(scene, 'mat-wing', ['........', 'O......O', 'OpO..OpO', 'OppOOppO', '.OppppO.', '..OppO..', '...OO...', '........'], { O, p: 0xc58ab0 });
  pixelTexture(scene, 'mat-ore', ['........', '..OOOO..', '.OsswsO.', 'OssssswO', 'OswsssO.', '.OssssO.', '..OOOO..', '........'], { O, s: 0x8a97ab, w: 0xdde6f2 });
  // 보석 (색은 tint 로 입힌다)
  pixelTexture(scene, 'gem', ['........', '..OOOO..', '.OwwggO.', 'OwggggdO', '.OggddO.', '..OgdO..', '...OO...', '........'], { O: 0x3a3a4a, w: 0xffffff, g: 0xd8d8e0, d: 0x9a9aa8 });
}

/** Kenney 픽셀아트 시트 (CC0, public/assets/kenney) */
export const SHEETS = {
  dungeon: { key: 'kd', url: 'assets/kenney/tiny-dungeon.png' },
  town: { key: 'kt', url: 'assets/kenney/tiny-town.png' },
} as const;

/** 시트의 한 칸을 독립 텍스처로 복사한다 (기존 코드가 쓰던 이름을 그대로 쓰기 위해) */
function fromSheet(scene: Phaser.Scene, key: string, sheet: string, frame: number) {
  if (!scene.textures.exists(sheet)) return; // 시트를 못 불러왔으면 코드 그림을 그대로 쓴다
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const f = scene.textures.getFrame(sheet, frame);
  const canvas = scene.textures.createCanvas(key, 16, 16)!;
  canvas.context.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, 16, 16, 0, 0, 16, 16);
  canvas.refresh();
}

function kenney(scene: Phaser.Scene) {
  const T = (key: string, frame: number) => fromSheet(scene, key, SHEETS.town.key, frame);
  const D = (key: string, frame: number) => fromSheet(scene, key, SHEETS.dungeon.key, frame);
  // 마을·들판
  T('grass0', 0);
  T('grass1', 0);
  T('grass2', 1);
  T('flowers', 2);
  T('dirt', 25);
  T('dirt2', 40);
  T('tree', 16);
  T('tree2', 28);
  T('bush', 5);
  T('fence', 81);
  T('wall', 126);
  T('well', 104);
  T('roof-l', 52);
  T('roof-m', 53);
  T('roof-r', 54);
  T('roof2-l', 64);
  T('roof2-m', 65);
  T('roof2-r', 66);
  T('hwall-l', 72);
  T('hwall-m', 73);
  T('hwall-r', 75);
  T('house-window', 84);
  T('house-door', 85);
  // 던전
  D('dwall-top', 0);
  D('dwall-face', 40);
  D('stone0', 48);
  D('stone1', 49);
  D('pillar', 41);
  D('gate', 77);
  D('stairs', 38);
  D('stairs-down', 39);
  D('cave', 10);
  D('chest', 89);
  D('chest-open', 91);
  D('potion', 115);
  // 인물·몬스터
  D('player', 97);
  D('slime', 108);
  D('bat', 120);
  D('npc-elder', 84);
  D('npc-smith', 86);
  D('npc-merchant', 88);
}

// ---------------------------------------------------------------------------
function characters(scene: Phaser.Scene) {
  // 견습 기사
  pixelTexture(scene, 'player', [
    '......RR........',
    '.....HHHHHH.....',
    '....HhhhhhhH....',
    '....HhVVVVhH....',
    '....HhhhhhhH....',
    '.....HHHHHH.....',
    '....BBBBBBBB....',
    '...SBbbbbbbBS...',
    '...SBbYYbbbBS...',
    '...SBbbbbbbBS...',
    '....BBBBBBBB....',
    '....BLLLLLLB....',
    '.....PP..PP.....',
    '.....PP..PP.....',
    '.....KK..KK.....',
    '................',
  ], {
    R: 0xd64545, H: 0x4a5160, h: 0xc8ced8, V: 0x1d2028, B: 0x1f3a6b, b: 0x3b6fd1,
    Y: 0xf2c14e, S: 0xaab3bf, L: 0x6b4a2b, P: 0x4a4f5a, K: 0x3a2a1c,
  });

  pixelTexture(scene, 'slime', [
    '....OOOOOOOO....',
    '..OOggggggllOO..',
    '.OggggggggglllO.',
    'OgggggggggggllgO',
    'OggWWgggggWWgggO',
    'OggWDgggggWDgggO',
    'OggggggggggggggO',
    'OggggggMMggggggO',
    'OddgggggggggggdO',
    '.OdddggggggdddO.',
    '..OOddddddddOO..',
    '....OOOOOOOO....',
  ], { O: 0x1e5631, g: 0x4caf50, l: 0xa5e8a8, d: 0x2e7d32, W: 0xffffff, D: 0x102010, M: 0x1b3d1f });

  pixelTexture(scene, 'goblin', [
    '................',
    '.....OOOOOO.....',
    'OO..OggggggO..OO',
    'OgOOggggggggOOgO',
    '.OggRRggggRRggO.',
    '..OggggNNggggO..',
    '...OgTTTTTTgO...',
    '....OOOOOOOO....',
    '...OvvvvvvvvO...',
    '..gOvvvvvvvvOg..',
    '..gOvvLLLLvvOgs.',
    '...OvvvvvvvvO.s.',
    '....OccOOccO....',
    '....OccO.OccO...',
    '...OOOO..OOOO...',
    '................',
  ], {
    O: 0x3f2631, g: 0x7cb342, R: 0xff3b30, N: 0x558b2f, T: 0xf5f5dc,
    v: 0x6d4c41, L: 0x3e2723, c: 0x4e342e, s: 0xcfd8dc,
  });

  // 고블린 족장 (24x24): 뿔 투구, 견갑, 큰 칼
  pixelTexture(scene, 'chief', [
    '........................',
    '...ww............ww.....',
    '...wW....IIIIII..Ww.....',
    '....wW..IiiiiiiI.Ww.....',
    '.....wWIiiiiiiiiIW......',
    '......IIIIIIIIIIII......',
    'OO...OggggggggggggO...OO',
    'OgOOOggRRggggggRRggOOOgO',
    '.OgggggRRggggggRRgggggO.',
    '..OggggggggNNgggggggggO.',
    '...OggTTgTTgTTgTTgggO...',
    '....OOOOOOOOOOOOOOOO....',
    '..MMMOvvvvvvvvvvvvOMMM..',
    '.MmmmOvvvvvvvvvvvvOmmmM.',
    '.MmmOOvvvYYYYYYvvvOOmmMs',
    '..gg.OvvvYvvvvYvvvO.ggss',
    '..gg.OvvvYYYYYYvvvO.gss.',
    '.....OvvvvvvvvvvvvOsss..',
    '.....OLLLLLLLLLLLLOss...',
    '.....OvvvvvOOvvvvvO.....',
    '.....OcccccO.OcccccO....',
    '.....OcccccO.OcccccO....',
    '....OOOOOOO..OOOOOOOO...',
    '........................',
  ], {
    w: 0xe8e2cc, W: 0xb8b09a, I: 0x3d3f45, i: 0x6b6f78, O: 0x3f2631, g: 0x6a9f38, R: 0xffd23a,
    N: 0x4a7a26, T: 0xf5f5dc, M: 0x2b2d33, m: 0x585c66, v: 0x7a3b2e, Y: 0xc9a14a, L: 0x2e1d14,
    c: 0x3e2a20, s: 0xd0d8dc,
  });

  // 상인
  pixelTexture(scene, 'npc-merchant', [
    '................',
    '.....GGGGGG.....',
    '....GGggggGG....',
    '....GgsssssG....',
    '....GsDssDsG....',
    '.....ssssss.....',
    '.....sbbbbs.....',
    '....GGGGGGGG....',
    '...sGggggggGs...',
    '...sGgYYYYgGs...',
    '...LGggggggG....',
    '..LLLGggggG.....',
    '..LLL.GGGG......',
    '.....bb..bb.....',
    '.....bb..bb.....',
    '................',
  ], { G: 0x2f6b3a, g: 0x4f9a5a, s: 0xf0c8a0, D: 0x2a1a10, b: 0x5a3a22, Y: 0xe0b84a, L: 0x9a6a3a });

  // 대장장이
  pixelTexture(scene, 'npc-smith', [
    '................',
    '......ssss......',
    '.....ssssss.....',
    '.....sDssDs.....',
    '.....ssssss.....',
    '.....rrrrrr.....',
    '......rrrr......',
    '...ssAAAAAAss...',
    '..sssAAAAAAsss..',
    '..ss.AAAAAA.sHH.',
    '..ss.AAAAAA..HH.',
    '.....AAAAAA..W..',
    '.....nnnnnn..W..',
    '.....nn..nn.....',
    '.....bb..bb.....',
    '................',
  ], { s: 0xd9a77a, D: 0x2a1a10, r: 0x8a3b1e, A: 0x5a4636, n: 0x3a3a44, b: 0x2a1c12, H: 0x9aa0aa, W: 0x6b4a2b });

  // 촌장
  pixelTexture(scene, 'npc-elder', [
    '................',
    '.....PPPPPP.....',
    '....PPPPPPPP....',
    '.....ssssss.....',
    '.....sDssDs.....',
    '.....wwwwww.....',
    '.....wwwwww.....',
    '....PPwwwwPP..L.',
    '...PPPPwwPPPP.L.',
    '...sPPPPPPPPs.L.',
    '....PPPPPPPP..L.',
    '....PPPYYPPP..L.',
    '....PPPPPPPP..L.',
    '....PPPPPPPP..L.',
    '.....bb..bb...L.',
    '................',
  ], { P: 0x5b3d7a, s: 0xe8c09a, D: 0x2a1a10, w: 0xe6e6e6, Y: 0xd8b84a, b: 0x3a2a1c, L: 0x8a6a3a });

  pixelTexture(scene, 'sword', [
    '..G...........',
    'hhGssssssssssw',
    '..G...........',
  ], { h: 0x5d4037, G: 0xf2c14e, s: 0xdfe6ee, w: 0xffffff });
}

// ---------------------------------------------------------------------------
function tiles(scene: Phaser.Scene) {
  const grassDots = [0x5a8a44, 0x426b32, 0x568540];
  for (let i = 0; i < 3; i++) noiseTile(scene, `grass${i}`, 11 + i, 0x4d7a3a, grassDots, 14);
  noiseTile(scene, 'flowers', 21, 0x4d7a3a, grassDots, 10, (g, rnd) => {
    const colors = [0xf2e46a, 0xf5f5f5, 0xe57ab0, 0x9ad0ff];
    for (let i = 0; i < 5; i++) {
      g.fillStyle(colors[Math.floor(rnd() * colors.length)], 1);
      g.fillRect(1 + Math.floor(rnd() * 14), 1 + Math.floor(rnd() * 14), 1, 1);
    }
  });
  noiseTile(scene, 'dirt', 31, 0x8a6b45, [0x7a5c3a, 0x9c7c52, 0x6e5234], 26);
  noiseTile(scene, 'dirt2', 32, 0x8a6b45, [0x7a5c3a, 0x9c7c52, 0x6e5234], 26, (g) => {
    g.fillStyle(0x9a948a, 1).fillRect(4, 6, 2, 2);
    g.fillRect(11, 11, 1, 1);
  });

  for (let i = 0; i < 2; i++) {
    drawTexture(scene, `water${i}`, 16, 16, (g) => {
      g.fillStyle(0x4f9fe0, 1).fillRect(0, 0, 16, 16);
      g.fillStyle(0x76bdf0, 1);
      const o = i * 6;
      g.fillRect((2 + o) % 16, 3, 4, 1);
      g.fillRect((9 + o) % 16, 9, 5, 1);
      g.fillRect((4 + o) % 16, 13, 3, 1);
      g.fillStyle(0xd2efff, 1).fillRect((3 + o) % 16, 3, 1, 1);
    });
  }

  drawTexture(scene, 'bridge', 16, 16, (g) => {
    g.fillStyle(0x4f9fe0, 1).fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) {
      g.fillStyle(0xd08a4f, 1).fillRect(1, y, 14, 3);
      g.fillStyle(0x8f4e3a, 1).fillRect(1, y + 3, 14, 1);
    }
    g.fillStyle(0x3f2631, 1).fillRect(0, 0, 1, 16).fillRect(15, 0, 1, 16);
  });

  // 던전 바닥: 큰 돌판 (벽돌 벽과 헷갈리지 않게 밝고 넓게)
  for (let i = 0; i < 2; i++) {
    drawTexture(scene, `stone${i}`, 16, 16, (g) => {
      const rnd = seededRng(41 + i);
      g.fillStyle(0x6a6255, 1).fillRect(0, 0, 16, 16);
      g.fillStyle(0x736a5c, 1).fillRect(1, 1, 14, 1).fillRect(1, 1, 1, 14);
      g.fillStyle(0x4e483f, 1).fillRect(0, 15, 16, 1).fillRect(15, 0, 1, 16);
      for (let k = 0; k < 10; k++) {
        g.fillStyle(rnd() < 0.5 ? 0x605848 : 0x776e60, 1);
        g.fillRect(1 + Math.floor(rnd() * 14), 1 + Math.floor(rnd() * 14), 1, 1);
      }
      if (i === 1) {
        g.fillStyle(0x4e483f, 1).fillRect(4, 5, 3, 1).fillRect(7, 6, 2, 1).fillRect(9, 7, 1, 2);
      }
    });
  }

  // 요새 성벽
  drawTexture(scene, 'wall', 16, 16, (g) => {
    g.fillStyle(0x6b6f78, 1).fillRect(0, 0, 16, 16);
    g.fillStyle(0x50545c, 1);
    g.fillRect(0, 7, 16, 1).fillRect(0, 15, 16, 1).fillRect(7, 0, 1, 7).fillRect(3, 8, 1, 7).fillRect(12, 8, 1, 7);
    g.fillStyle(0x858a94, 1).fillRect(1, 1, 5, 1).fillRect(9, 1, 5, 1).fillRect(5, 9, 6, 1);
  });

  // 던전 벽: 윗면(어두움) / 앞면(벽돌)
  drawTexture(scene, 'dwall-top', 16, 16, (g) => {
    g.fillStyle(0x15120f, 1).fillRect(0, 0, 16, 16);
    g.fillStyle(0x1e1a16, 1).fillRect(2, 3, 5, 1).fillRect(9, 10, 5, 1);
  });
  drawTexture(scene, 'dwall-face', 16, 16, (g) => {
    g.fillStyle(0x4a4038, 1).fillRect(0, 0, 16, 16);
    g.fillStyle(0x2e2823, 1);
    g.fillRect(0, 5, 16, 1).fillRect(0, 10, 16, 1).fillRect(0, 15, 16, 1);
    g.fillRect(5, 0, 1, 5).fillRect(11, 0, 1, 5).fillRect(2, 6, 1, 4).fillRect(9, 6, 1, 4).fillRect(6, 11, 1, 4).fillRect(13, 11, 1, 4);
    g.fillStyle(0x6e645a, 1).fillRect(0, 0, 16, 1);
  });

  // 집: 지붕 / 앞벽(창문·문)
  drawTexture(scene, 'roof', 16, 16, (g) => {
    g.fillStyle(0x9c3b2e, 1).fillRect(0, 0, 16, 16);
    g.fillStyle(0x6e2a20, 1);
    for (let y = 3; y < 16; y += 4) g.fillRect(0, y, 16, 1);
    for (let y = 0; y < 16; y += 4) g.fillRect(((y / 4) % 2) * 4 + 2, y, 1, 3).fillRect(((y / 4) % 2) * 4 + 10, y, 1, 3);
    g.fillStyle(0xb5503f, 1).fillRect(0, 0, 16, 1);
  });
  const front = (key: string, inner: (g: Phaser.GameObjects.Graphics) => void) =>
    drawTexture(scene, key, 16, 16, (g) => {
      g.fillStyle(0xd8c8a0, 1).fillRect(0, 0, 16, 16);
      g.fillStyle(0x6b4a2b, 1).fillRect(0, 0, 16, 2).fillRect(0, 0, 1, 16).fillRect(15, 0, 1, 16).fillRect(0, 15, 16, 1);
      g.fillStyle(0x3a2a1a, 0.35).fillRect(0, 2, 16, 1);
      inner(g);
    });
  front('house-plain', () => {});
  front('house-window', (g) => {
    g.fillStyle(0x6b4a2b, 1).fillRect(4, 5, 8, 6);
    g.fillStyle(0x2b3a4a, 1).fillRect(5, 6, 6, 4);
    g.fillStyle(0xf2d27a, 1).fillRect(5, 6, 2, 2);
    g.fillStyle(0x6b4a2b, 1).fillRect(7, 6, 1, 4).fillRect(5, 8, 6, 1);
  });
  front('house-door', (g) => {
    g.fillStyle(0x4a2e18, 1).fillRect(4, 5, 8, 11);
    g.fillStyle(0x6e4626, 1).fillRect(5, 6, 6, 10);
    g.fillStyle(0x4a2e18, 1).fillRect(8, 6, 1, 10);
    g.fillStyle(0xe0c060, 1).fillRect(10, 11, 1, 1);
  });

  drawTexture(scene, 'cave', 16, 16, (g) => {
    g.fillStyle(0x6b6155, 1).fillRect(0, 0, 16, 16);
    g.fillStyle(0x0c0a08, 1).fillRect(0, 4, 16, 12);
    g.fillStyle(0x1c1814, 1).fillRect(0, 4, 16, 2);
    g.fillStyle(0x857a6c, 1).fillRect(0, 0, 16, 2);
  });

  drawTexture(scene, 'stairs', 16, 16, (g) => {
    g.fillStyle(0x24201c, 1).fillRect(0, 0, 16, 16);
    for (let i = 0; i < 4; i++) {
      g.fillStyle(0x6e675e - i * 0x0a0a0a, 1).fillRect(1, 12 - i * 4, 14, 3);
      g.fillStyle(0x2e2924, 1).fillRect(1, 15 - i * 4, 14, 1);
    }
  });
}

// ---------------------------------------------------------------------------
function props(scene: Phaser.Scene) {
  pixelTexture(scene, 'tree', [
    '.....oooooo.....',
    '...ooGGGGGGoo...',
    '..oGGGGgGGGGGo..',
    '.oGGgGGGGGGgGGo.',
    '.oGGGGGGGgGGGGo.',
    'oGGGGgGGGGGGGGGo',
    'oGgGGGGGGGGgGGGo',
    'oGGGGGGgGGGGGGdo',
    'oGGGGGGGGGGGGddo',
    '.oGGgGGGGGGGddo.',
    '.oddGGGGGgGdddo.',
    '..oddddGGddddo..',
    '...ooddddddoo...',
    '.....oottoo.....',
    '.......tT.......',
    '.......tT.......',
    '.......tT.......',
    '......ttTT......',
    '.....s.tT.s.....',
    '......ssss......',
    '................',
    '................',
    '................',
    '................',
  ], { o: 0x173d1a, G: 0x2f6b2a, g: 0x4f8f3a, d: 0x24552a, t: 0x5a3a1f, T: 0x7a5230, s: 0x000000 });

  drawTexture(scene, 'rock', 16, 16, (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(8, 13, 15, 5);
    g.fillStyle(0x3f2631, 1).fillEllipse(8, 9, 15, 11);
    g.fillStyle(0xa8b5c8, 1).fillEllipse(8, 8, 13, 9);
    g.fillStyle(0xd6e0ec, 1).fillEllipse(6, 6, 6, 3);
  });

  drawTexture(scene, 'bush', 16, 16, (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(8, 13, 15, 5);
    g.fillStyle(0x234d20, 1).fillCircle(5, 10, 5).fillCircle(11, 10, 5).fillCircle(8, 7, 5);
    g.fillStyle(0x2f6b2a, 1).fillCircle(6, 9, 3).fillCircle(10, 7, 3);
    g.fillStyle(0xd84a4a, 1).fillRect(4, 8, 1, 1).fillRect(11, 11, 1, 1);
  });

  drawTexture(scene, 'fence', 16, 16, (g) => {
    g.fillStyle(0x6b4a2b, 1).fillRect(0, 6, 16, 2).fillRect(0, 11, 16, 2);
    g.fillStyle(0x8a6238, 1).fillRect(2, 3, 3, 12).fillRect(11, 3, 3, 12);
    g.fillStyle(0x4a321c, 1).fillRect(2, 14, 3, 1).fillRect(11, 14, 3, 1);
  });

  drawTexture(scene, 'well', 32, 32, (g) => {
    g.fillStyle(0x000000, 0.25).fillEllipse(16, 27, 30, 8);
    g.fillStyle(0x6b6f78, 1).fillEllipse(16, 20, 26, 14);
    g.fillStyle(0x50545c, 1).fillEllipse(16, 22, 26, 10);
    g.fillStyle(0x1d3550, 1).fillEllipse(16, 19, 18, 8);
    g.fillStyle(0x6b4a2b, 1).fillRect(4, 4, 2, 16).fillRect(26, 4, 2, 16).fillRect(3, 3, 26, 3);
    g.fillStyle(0x9c3b2e, 1).fillTriangle(1, 4, 16, -4, 31, 4);
    g.fillStyle(0xcfcfcf, 1).fillRect(15, 6, 1, 8);
    g.fillStyle(0x8a6238, 1).fillRect(13, 13, 5, 3);
  });

  drawTexture(scene, 'pillar', 16, 16, (g) => {
    g.fillStyle(0x000000, 0.3).fillEllipse(8, 14, 14, 4);
    g.fillStyle(0x6e675e, 1).fillRect(3, 2, 10, 12);
    g.fillStyle(0x857d72, 1).fillRect(3, 2, 3, 12);
    g.fillStyle(0x8f877b, 1).fillRect(2, 0, 12, 3);
    g.fillStyle(0x4e4840, 1).fillRect(2, 13, 12, 2);
  });

  drawTexture(scene, 'gate', 16, 16, (g) => {
    g.fillStyle(0x1a1816, 0.6).fillRect(0, 0, 16, 16);
    g.fillStyle(0x7a7f88, 1);
    for (let x = 1; x < 16; x += 4) g.fillRect(x, 0, 2, 16);
    g.fillRect(0, 3, 16, 2).fillRect(0, 11, 16, 2);
    g.fillStyle(0xaab0ba, 1);
    for (let x = 1; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
  });

  drawTexture(scene, 'shadow', 12, 5, (g) => {
    g.fillStyle(0x000000, 0.3).fillEllipse(6, 2.5, 12, 5);
  });

  // 줍는 것들
  pixelTexture(scene, 'coin', [
    '.YYYY.',
    'YyyyyY',
    'YyWyyY',
    'YyyyyY',
    'YyyyyY',
    '.YYYY.',
  ], { Y: 0xa87a1a, y: 0xf2c14e, W: 0xfff4c0 });
  pixelTexture(scene, 'bag', [
    '...dd...',
    '..dwwd..',
    '...dd...',
    '.dwwwwd.',
    'dwwwwwwd',
    'dwwwwwwd',
    'dwwwwwwd',
    '.dddddd.',
  ], { d: 0x555555, w: 0xffffff });
  pixelTexture(scene, 'potion', [
    '..cc..',
    '..gg..',
    '.gRRg.',
    'gRRWRg',
    'gRRRRg',
    '.gggg.',
  ], { c: 0x8a6238, g: 0xbfe6ff, R: 0xd93a3a, W: 0xffc0c0 });
}

// ---------------------------------------------------------------------------
function effects(scene: Phaser.Scene) {
  drawTexture(scene, 'slash', 40, 40, (g) => {
    g.lineStyle(4, 0xffffff, 0.95);
    g.beginPath();
    g.arc(20, 20, 15, -1.15, 1.15);
    g.strokePath();
    g.lineStyle(2, 0xfff3c4, 0.8);
    g.beginPath();
    g.arc(20, 20, 11, -0.9, 0.9);
    g.strokePath();
  });

  drawTexture(scene, 'enemy-slash', 40, 40, (g) => {
    g.lineStyle(3, 0xff5a4a, 0.95);
    g.beginPath();
    g.arc(20, 20, 15, -1.0, 1.0);
    g.strokePath();
  });

  drawTexture(scene, 'px', 2, 2, (g) => {
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 2, 2);
  });

  drawTexture(scene, 'glow', 32, 32, (g) => {
    for (let r = 16; r > 0; r -= 2) {
      g.fillStyle(0xffffff, 0.06 + (16 - r) * 0.012).fillCircle(16, 16, r);
    }
  });
}

// ---------------------------------------------------------------------------

const SKELETON_ROWS = [
  '................',
  '.....OOOOOO.....',
  '....OwwwwwwO....',
  '....OwDwwDwO....',
  '....OwwwwwwO....',
  '.....OwTTwO.....',
  '......OOOO......',
  '...OOOwwwwOOO...',
  '..OwO.OwwO.OwO..',
  '..Ow.OwOOwO.wOs.',
  '..O..OwwwwO..Os.',
  '......OwwO...Os.',
  '.....Ow..wO..O..',
  '.....Ow..wO.....',
  '....OOO..OOO....',
  '................',
];

const KOBOLD_ROWS = [
  '......yYy.......',
  '.....OOOOO......',
  '....OhhhhhO.....',
  '...OrrrrrrrO....',
  '..OrrRrrrRrrO...',
  'OOrrrrrrrrrrrO..',
  '.OrrrrNrrrrrO...',
  '..OrTTTTTTrO....',
  '...OOOOOOOO.....',
  '..OvvvvvvvO.....',
  '.rOvvbbbvvOr.p..',
  '..OvvvvvvvO.ppp.',
  '...OrrOrrO...p..',
  '...OrO.OrO......',
  '..OOO..OOO......',
  '................',
];

/** 버려진 광산 식구들 + 함정·선로 + 용병 */
function mineFolk(scene: Phaser.Scene) {
  pixelTexture(scene, 'skeleton', SKELETON_ROWS, { O: 0x2a2428, w: 0xe8e2cc, D: 0xff5030, T: 0x6e6658, s: 0x9aa0a8 });
  pixelTexture(scene, 'bones', [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.......OOOO.....',
    '..O...OwwwwO....',
    '.OwOOOOwDwDO.O..',
    'OwwwwwwOwwwOOwO.',
    '.OwOOwwwwwOwwwwO',
    '..O.OOOOOOOOOOO.',
    '................',
  ], { O: 0x2a2428, w: 0xd8d0b8, D: 0x5a3020 });
  pixelTexture(scene, 'kobold', KOBOLD_ROWS, {
    O: 0x2a1a14, y: 0xfff080, Y: 0xffffff, h: 0x8a7020, r: 0xc06838, R: 0xffe040, N: 0x5a2a18,
    T: 0xf5f5dc, v: 0x6a5a48, b: 0x3a2a20, p: 0x8a6a40,
  });
  // 골렘: 32×32 돌덩이 + 가슴의 심장석
  drawTexture(scene, 'golem', 32, 32, (g) => {
    g.fillStyle(0x241c1a, 1);
    g.fillRoundedRect(4, 6, 24, 20, 4); // 몸 외곽
    g.fillRoundedRect(0, 9, 8, 15, 3); // 왼팔
    g.fillRoundedRect(24, 9, 8, 15, 3); // 오른팔
    g.fillRoundedRect(8, 24, 7, 8, 2);
    g.fillRoundedRect(17, 24, 7, 8, 2);
    g.fillRoundedRect(10, 0, 12, 9, 3); // 머리
    g.fillStyle(0x9a8c7e, 1);
    g.fillRoundedRect(5, 7, 22, 18, 3);
    g.fillRoundedRect(1, 10, 6, 13, 2);
    g.fillRoundedRect(25, 10, 6, 13, 2);
    g.fillRoundedRect(9, 25, 5, 6, 1);
    g.fillRoundedRect(18, 25, 5, 6, 1);
    g.fillRoundedRect(11, 1, 10, 7, 2);
    g.fillStyle(0xc4b6a4, 1);
    g.fillRect(7, 8, 8, 3);
    g.fillRect(2, 11, 3, 4);
    g.fillRect(26, 11, 3, 4);
    g.fillStyle(0x5a4e46, 1); // 금
    g.fillRect(18, 9, 1, 5);
    g.fillRect(19, 13, 3, 1);
    g.fillRect(8, 18, 4, 1);
    g.fillRect(3, 19, 2, 1);
    g.fillStyle(0xff7a30, 1); // 눈
    g.fillRect(13, 3, 2, 2);
    g.fillRect(17, 3, 2, 2);
    g.fillStyle(0x5a2010, 1); // 닫힌 심장석
    g.fillRect(14, 16, 4, 4);
    g.fillStyle(0xc04020, 1);
    g.fillRect(15, 17, 2, 2);
  });
  pixelTexture(scene, 'bomb', ['....y.', '...yO.', '.OOOO.', 'OddddO', 'OdwddO', 'OddddO', '.OOOO.'], { O: 0x1a1414, d: 0x4a3c3c, w: 0x9a8a8a, y: 0xffd040 });
  pixelTexture(scene, 'boulder', ['..OOOO..', '.OsswsO.', 'OsssssdO', 'OswssddO', 'OsssdddO', '.OsdddO.', '..OOOO..'], { O: 0x2a2220, s: 0x8a7e72, w: 0xb8ae9e, d: 0x5c5048 });
  pixelTexture(scene, 'arrow', ['.........w.', 'hhhhhhhhhwW', '.........w.'], { h: 0x8a6a40, w: 0xd0d0d8, W: 0xffffff });
  pixelTexture(scene, 'mat-bone', ['........', '.OO.....', 'OwwO....', '.OwwO...', '..OwwO..', '...OwwO.', '....OwwO', '.....OO.'], { O: 0x3a3430, w: 0xe8e2cc });
  // 가시 함정 (16×16 바닥 장식)
  drawTexture(scene, 'spike-down', 16, 16, (g) => {
    g.fillStyle(0x1c1614, 0.55).fillRoundedRect(2, 2, 12, 12, 2);
    g.fillStyle(0x0c0808, 1);
    for (const [x, y] of [[4, 4], [9, 4], [4, 9], [9, 9], [6.5, 6.5]]) g.fillRect(x, y, 3, 3);
  });
  drawTexture(scene, 'spike-up', 16, 16, (g) => {
    g.fillStyle(0x1c1614, 0.55).fillRoundedRect(2, 2, 12, 12, 2);
    for (const [x, y] of [[5, 5], [10, 5], [5, 10], [10, 10], [7.5, 7.5]]) {
      g.fillStyle(0x3a3a44, 1).fillTriangle(x - 2.5, y + 2, x + 2.5, y + 2, x, y - 5);
      g.fillStyle(0xd8dce6, 1).fillTriangle(x - 1, y + 1, x + 1, y + 1, x, y - 4);
    }
  });
  // 광차 선로
  drawTexture(scene, 'rail-h', 16, 16, (g) => {
    g.fillStyle(0x5a3e28, 1);
    for (const x of [1, 6, 11]) g.fillRect(x, 4, 3, 9);
    g.fillStyle(0x8a8e98, 1).fillRect(0, 5, 16, 2).fillRect(0, 10, 16, 2);
  });
  drawTexture(scene, 'rail-v', 16, 16, (g) => {
    g.fillStyle(0x5a3e28, 1);
    for (const y of [1, 6, 11]) g.fillRect(4, y, 9, 3);
    g.fillStyle(0x8a8e98, 1).fillRect(5, 0, 2, 16).fillRect(10, 0, 2, 16);
  });
  // 용병 (코드 그림 → Kenney 시트가 있으면 덮어씀)
  pixelTexture(scene, 'merc-archer', GOBLIN_ROWS, { O: 0x2a1e1a, g: 0xf0c8a0, R: 0x3a2a20, N: 0xd09878, T: 0xf0c8a0, v: 0x3e7a3a, L: 0x5d4037, c: 0x4e342e, s: 0x8a6a40 });
  pixelTexture(scene, 'merc-warden', GOBLIN_ROWS, { O: 0x1a1a22, g: 0xa8b0bc, R: 0x2a2a30, N: 0x8a92a0, T: 0x8a92a0, v: 0x5a6aa0, L: 0x3a3a48, c: 0x2e2e3a, s: 0xc0c8d4 });
  pixelTexture(scene, 'merc-healer', GOBLIN_ROWS, { O: 0x1a1a22, g: 0xf0d8c0, R: 0x2a2a30, N: 0xd0b8a0, T: 0xe8e8f0, v: 0xe8e8f0, L: 0xb0b0c0, c: 0x8a8a9a, s: 0xfff0a0 });
  pixelTexture(scene, 'merc-mage', GOBLIN_ROWS, { O: 0x1a1422, g: 0xe0b898, R: 0x2a2030, N: 0xb89070, T: 0x6a3aa0, v: 0x6a3aa0, L: 0x3a2050, c: 0x2a1840, s: 0xff8a3a });
  pixelTexture(scene, 'npc-captain', GOBLIN_ROWS, { O: 0x1a1414, g: 0xd8a888, R: 0x3a2020, N: 0xa86848, T: 0xd8a888, v: 0x8a2a2a, L: 0x3a2a20, c: 0x2e2420, s: 0xb0b8c4 });
  const D = (key: string, frame: number) => fromSheet(scene, key, SHEETS.dungeon.key, frame);
  D('merc-archer', 99);
  D('merc-warden', 87);
  D('merc-healer', 100);
  D('merc-mage', 111);
  D('npc-captain', 96);
}

// ---------------------------------------------------------------------------

/** 안개 늪 식구들 + 지팡이·마법 효과 + 안개 */
function swampFolk(scene: Phaser.Scene) {
  pixelTexture(scene, 'toad', [
    '................',
    '................',
    '................',
    '...OO......OO...',
    '..OyyO....OyyO..',
    '..OyDOOOOOOyDO..',
    '.OggggggggggggO.',
    'OggglgggggglgggO',
    'OgggggggggggggggO'.slice(0, 16),
    'OgMMMMMMMMMMMMgO',
    '.OgTTTTTTTTTTgO.',
    '..OggggggggggO..',
    '.OgggOOOOOOgggO.',
    'OggOO......OOggO',
    'OOO..........OOO',
    '................',
  ], { O: 0x1a2814, g: 0x6a9a3a, l: 0xb8e060, y: 0xffe060, D: 0x1a1414, M: 0x3a5a1a, T: 0xd8c890 });
  pixelTexture(scene, 'witch', [
    '.......OO.......',
    '......OppO......',
    '.....OpppO......',
    '....OpppppO.....',
    '..OOOOOOOOOOO...',
    '....OssssO......',
    '....OsEsEO......',
    '....OsssssO.....',
    '...OpOOOOpO..b..',
    '..OpppppppO.OgO.',
    '..OpppppppO..b..',
    '.OpppppppppO.b..',
    '.OppppppppppOb..',
    'OpppppppppppOb..',
    'OOOOOOOOOOOOO...',
    '................',
  ], { O: 0x140f18, p: 0x4a3a5a, s: 0xa8c890, E: 0xff6060, b: 0x6a4a2a, g: 0x9ad04a });
  // 히드라: 몸통 + 세 머리 (40×32)
  drawTexture(scene, 'hydra', 40, 32, (g) => {
    const O = 0x0e1a0c;
    const body = 0x4e7a34;
    const light = 0x8ab84a;
    const belly = 0xc8c080;
    // 목 3개
    for (const [x0, x1] of [[12, 6], [20, 20], [28, 34]]) {
      g.lineStyle(7, O, 1).lineBetween(x0, 22, x1, 7);
      g.lineStyle(5, body, 1).lineBetween(x0, 22, x1, 7);
    }
    // 머리
    for (const hx of [6, 20, 34]) {
      g.fillStyle(O, 1).fillRoundedRect(hx - 5, 1, 10, 9, 3);
      g.fillStyle(body, 1).fillRoundedRect(hx - 4, 2, 8, 7, 2);
      g.fillStyle(light, 1).fillRect(hx - 3, 3, 4, 1);
      g.fillStyle(0xffe040, 1).fillRect(hx - 2, 4, 1, 2).fillRect(hx + 1, 4, 1, 2);
      g.fillStyle(0xf0f0d0, 1).fillRect(hx - 3, 8, 1, 2).fillRect(hx + 2, 8, 1, 2);
    }
    // 몸통
    g.fillStyle(O, 1).fillEllipse(20, 25, 30, 14);
    g.fillStyle(body, 1).fillEllipse(20, 25, 28, 12);
    g.fillStyle(belly, 1).fillEllipse(20, 27, 16, 6);
    g.fillStyle(light, 1).fillRect(9, 21, 6, 1).fillRect(25, 21, 6, 1);
    g.fillStyle(O, 1).fillRect(8, 30, 5, 2).fillRect(27, 30, 5, 2);
  });
  pixelTexture(scene, 'staff', [
    '...........OO.',
    'bbbbbbbbbbOccO',
    'bbbbbbbbbbOccO',
    '...........OO.',
  ], { b: 0x7a5a3a, O: 0x2a3a6a, c: 0x9fd3ff });
  pixelTexture(scene, 'bolt', ['.cc..', 'cwwcc', 'cwwwc', 'cwwcc', '.cc..'], { c: 0x6aa8ff, w: 0xe6f6ff });
  pixelTexture(scene, 'bolt-big', ['..ccc...', '.cwwwcc.', 'cwwwwwcc', 'cwwwwwwc', 'cwwwwwcc', '.cwwwcc.', '..ccc...'], { c: 0x6aa8ff, w: 0xe6f6ff });
  pixelTexture(scene, 'spit', ['.gg.', 'glgg', 'gggg', '.gg.'], { g: 0x8ac040, l: 0xd8ff90 });
  pixelTexture(scene, 'mat-venom', ['........', '...OO...', '..OggO..', '.OglggO.', '.OgggdO.', '.OggddO.', '..OOOO..', '........'], { O: 0x1a2814, g: 0x9ad04a, l: 0xe0ffa0, d: 0x5a8a2a });
  // 서리 장판 (64×64, 크기는 쓸 때 맞춘다)
  drawTexture(scene, 'frost', 64, 64, (g) => {
    g.fillStyle(0x9fd3ff, 0.28).fillEllipse(32, 32, 64, 46);
    g.lineStyle(2, 0xe6f6ff, 0.9).strokeEllipse(32, 32, 62, 44);
    g.fillStyle(0xe6f6ff, 0.7);
    for (const [x, y] of [[20, 26], [40, 22], [30, 38], [46, 36], [16, 36], [34, 28]]) {
      g.fillRect(x - 3, y, 7, 1).fillRect(x, y - 3, 1, 7);
    }
  });
  // 독 웅덩이 (바닥 타일 16×16 / 웅덩이 32×32)
  drawTexture(scene, 'poison', 16, 16, (g) => {
    g.fillStyle(0x4a7a2a, 1).fillEllipse(8, 9, 15, 11);
    g.fillStyle(0x7ab040, 1).fillEllipse(8, 9, 11, 7);
    g.fillStyle(0xc8f070, 1).fillCircle(6, 8, 1).fillCircle(10, 10, 1);
  });
  drawTexture(scene, 'pool', 32, 32, (g) => {
    g.fillStyle(0x5a9a2a, 0.55).fillEllipse(16, 16, 32, 24);
    g.fillStyle(0x9ad04a, 0.6).fillEllipse(16, 16, 22, 15);
    g.fillStyle(0xe0ffa0, 0.8).fillCircle(11, 14, 1.5).fillCircle(20, 18, 1.5).fillCircle(16, 12, 1);
  });
  // 안개: 가운데만 뚫린 어둠. 부드럽게 보이도록 선형 필터
  const size = 128;
  const tex = scene.textures.createCanvas('fog', size, size)!;
  const ctx = tex.context;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  const scale = 8; // 쓸 때 8배로 키운다 → 화면 1024px 영역
  const r0 = FOG.clearRadius / (c * scale);
  const r1 = FOG.darkRadius / (c * scale);
  grad.addColorStop(0, 'rgba(14,26,22,0)');
  grad.addColorStop(r0, 'rgba(14,26,22,0)');
  grad.addColorStop(r1, 'rgba(14,26,22,1)');
  grad.addColorStop(1, 'rgba(14,26,22,1)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

// ---------------------------------------------------------------------------

/** 잿불 화산: 화염 정령 · 드레이크 · 흑요 드래곤 · 용암 · 분화구 */
function volcanoFolk(scene: Phaser.Scene) {
  pixelTexture(scene, 'spirit', [
    '.......y........',
    '......yo....y...',
    '.....yoo...yo...',
    '....yooo..yoo...',
    '...yooorryoor...',
    '...yoorrrroorr..',
    '..yoorrwwrrorr..',
    '..yorrwwwwrrrr..',
    '..yorwwDwwDwrr..',
    '..yorwwwwwwwrr..',
    '..yorrwwwwwrrr..',
    '...yorrwwwrrr...',
    '....yorrrrrr....',
    '.....yoorrr.....',
    '......yorr......',
    '.......rr.......',
  ], { y: 0xffe080, o: 0xff9a30, r: 0xd8401c, w: 0xfff4c0, D: 0x6a1408 });
  pixelTexture(scene, 'drake', [
    '..................OO....',
    '.................OhhO...',
    '..OO............OhhhhO..',
    '.OwwO..........OhhEhhhO.',
    'OwwwwO.........OhhhhhhTT',
    'OwwwwwO.......OhhhhhhO..',
    '.OwwwwwO.....OhhhhOOO...',
    '..OwwwwOOOOOOhhhhO......',
    '...OwwOhhhhhhhhhhO......',
    '....OhhhhhhhhhhhhO......',
    '...OhhhhbbbbbbhhhO......',
    '..OhhhhbbbbbbbbhhO......',
    '.OhhOhhbbbbbbbbhO.......',
    'OhhO.OhhbbbbbbhhO.......',
    'OhO..OhhhhhhhhhO........',
    'OO...OhhO..OhhO.........',
    '.....OhhO..OhhO.........',
    '.....OOOO..OOOO.........',
  ], { O: 0x1a0806, h: 0xb8402a, b: 0xe0a060, w: 0x7a2a1a, E: 0xffe040, T: 0xff8030 });
  // 흑요 드래곤 (48×40): 펼친 날개 + 몸통 + 머리, 가슴의 열기 배출구
  drawTexture(scene, 'dragon', 48, 40, (g) => {
    const O = 0x08060a;
    const body = 0x2e2836;
    const light = 0x5a5068;
    const wing = 0x3a1e26;
    const glow = 0xff7a2a;
    // 날개
    for (const sx of [-1, 1]) {
      const pts = [
        { x: 24 + sx * 6, y: 18 },
        { x: 24 + sx * 23, y: 3 },
        { x: 24 + sx * 21, y: 14 },
        { x: 24 + sx * 23, y: 24 },
        { x: 24 + sx * 12, y: 26 },
      ];
      g.fillStyle(O, 1).fillPoints(pts, true);
      g.fillStyle(wing, 1).fillPoints(pts.map((p) => ({ x: p.x - sx, y: p.y + 1 })), true);
      g.lineStyle(1, light, 1).lineBetween(24 + sx * 6, 18, 24 + sx * 23, 3);
      g.lineBetween(24 + sx * 8, 20, 24 + sx * 21, 14);
    }
    // 꼬리
    g.lineStyle(5, O, 1).lineBetween(24, 32, 34, 39);
    g.lineStyle(3, body, 1).lineBetween(24, 32, 34, 39);
    // 몸통
    g.fillStyle(O, 1).fillEllipse(24, 25, 18, 20);
    g.fillStyle(body, 1).fillEllipse(24, 25, 16, 18);
    g.fillStyle(light, 1).fillRect(19, 19, 3, 1).fillRect(27, 19, 3, 1);
    // 가슴 배출구 (빛나는 균열)
    g.fillStyle(glow, 1).fillRect(23, 22, 2, 7).fillRect(21, 25, 6, 1);
    g.fillStyle(0xffe0a0, 1).fillRect(23, 24, 2, 3);
    // 목 + 머리
    g.fillStyle(O, 1).fillRect(21, 9, 6, 9);
    g.fillStyle(body, 1).fillRect(22, 10, 4, 8);
    g.fillStyle(O, 1).fillRoundedRect(17, 1, 14, 11, 3);
    g.fillStyle(body, 1).fillRoundedRect(18, 2, 12, 9, 2);
    g.fillStyle(light, 1).fillRect(20, 3, 8, 1);
    // 뿔
    g.fillStyle(0xcfc6b0, 1).fillTriangle(18, 3, 15, 0, 20, 2).fillTriangle(30, 3, 33, 0, 28, 2);
    // 눈
    g.fillStyle(0xffb020, 1).fillRect(20, 5, 2, 2).fillRect(26, 5, 2, 2);
    // 콧구멍 불씨
    g.fillStyle(glow, 1).fillRect(22, 9, 1, 1).fillRect(25, 9, 1, 1);
    // 다리
    g.fillStyle(O, 1).fillRect(16, 31, 5, 5).fillRect(27, 31, 5, 5);
    g.fillStyle(body, 1).fillRect(17, 31, 3, 4).fillRect(28, 31, 3, 4);
  });
  pixelTexture(scene, 'fireball', ['..rroo..', '.rooyyo.', 'rooyywyo', 'rooyywyo', '.rooyyo.', '..rroo..'], { r: 0xa02a10, o: 0xff7a20, y: 0xffd060, w: 0xfffbe0 });
  pixelTexture(scene, 'meteor', [
    'rr..........',
    '.rro........',
    '..rroo......',
    '...rooo.....',
    '....ooyOO...',
    '.....oOkkO..',
    '.....OkkkkO.',
    '.....OkyykO.',
    '.....OkkkkO.',
    '......OOOO..',
  ], { r: 0xa02a10, o: 0xff7a20, y: 0xffd060, O: 0x1a0806, k: 0x4a3030 });
  // 용암 (두 장을 번갈아 깔아 흐르는 느낌)
  for (const i of [0, 1]) {
    noiseTile(scene, `lava${i}`, 900 + i, 0xff5a1a, [0xffa030, 0xffe070, 0xc83010], 26, (g, rnd) => {
      g.fillStyle(0x8a2008, 1);
      for (let k = 0; k < 3; k++) g.fillRect(Math.floor(rnd() * 12), Math.floor(rnd() * 14), 4 + Math.floor(rnd() * 3), 1);
      g.fillStyle(0xffe080, 1).fillRect(3 + i * 6, 5 + i * 4, 2, 1);
    });
  }
  // 분화구: 평소 (16×16) / 분출 (16×32, 바닥에서 위로 솟는 불기둥)
  drawTexture(scene, 'vent-down', 16, 16, (g) => {
    g.fillStyle(0x1a0c0a, 1).fillEllipse(8, 9, 14, 10);
    g.fillStyle(0x4a1a10, 1).fillEllipse(8, 9, 10, 6);
    g.fillStyle(0xff6a20, 1).fillRect(6, 9, 4, 1).fillRect(8, 8, 1, 3);
  });
  drawTexture(scene, 'vent-up', 16, 32, (g) => {
    g.fillStyle(0x1a0c0a, 1).fillEllipse(8, 25, 14, 10);
    g.fillStyle(0xd0401a, 0.9).fillTriangle(1, 27, 15, 27, 8, 0);
    g.fillStyle(0xff8a30, 1).fillTriangle(3, 27, 13, 27, 8, 5);
    g.fillStyle(0xffd060, 1).fillTriangle(5, 27, 11, 27, 8, 12);
    g.fillStyle(0xfff4c0, 1).fillEllipse(8, 24, 5, 6);
  });
  pixelTexture(scene, 'mat-scale', ['........', '..OOOO..', '.OrrrrO.', 'OrlrrrrO', 'OrrrdrrO', '.OrddrO.', '..OddO..', '...OO...'], { O: 0x2a0a06, r: 0xe0603a, l: 0xffb080, d: 0x9a3018 });
}

// ---------------------------------------------------------------------------

/** HUD 버튼 아이콘 (16×16 픽셀 그림, 버튼 크기에 맞춰 키운다) */
function hudIcons(scene: Phaser.Scene) {
  const W = 0xffffff;
  pixelTexture(scene, 'ico-sword', [
    '.............OO.',
    '............OwwO',
    '...........OwwlO',
    '..........OwwlO.',
    '.........OwwlO..',
    '........OwwlO...',
    '.......OwwlO....',
    '..OO..OwwlO.....',
    '..OgOOwwlO......',
    '...OggwlO.......',
    '....OggO........',
    '...OhOggO.......',
    '..OhO.OOgO......',
    '.OhO....OO......',
    'OyO.............',
    'OO..............',
  ], { O: 0x1a1414, w: W, l: 0xb8c4d0, g: 0xf2c14e, h: 0x7a5034, y: 0xf2c14e });
  pixelTexture(scene, 'ico-axe', [
    '.......OOOO.....',
    '......OwwwwO....',
    '.....OwwwwwwO...',
    '....OwwlOOwwO...',
    '....OwlOhOOwO...',
    '.....OOhhO.OO...',
    '......OhhO......',
    '.....OhhO.......',
    '....OhhO........',
    '...OhhO.........',
    '..OhhO..........',
    '.OhhO...........',
    'OhhO............',
    'OyO.............',
    'OO..............',
    '................',
  ], { O: 0x1a1414, w: W, l: 0xb8c4d0, h: 0x8a5a34, y: 0xf2c14e });
  pixelTexture(scene, 'ico-staff', [
    '...........OOO..',
    '..........OcwcO.',
    '..........OwwwO.',
    '..........OcwcO.',
    '.........OOOOO..',
    '........ObbO....',
    '.......ObbO.....',
    '......ObbO......',
    '.....ObbO.......',
    '....ObbO........',
    '...ObbO.........',
    '..ObbO..........',
    '.ObbO...........',
    'ObbO............',
    'OOO.............',
    '................',
  ], { O: 0x1a1414, w: W, c: 0x8fd0ff, b: 0x9a7048 });
  pixelTexture(scene, 'ico-dodge', [
    '................',
    '......OOOOO.....',
    '....OOwwwwwOO...',
    '...OwwOOOOOwwO..',
    '..OwO.....OOwO..',
    '..OwO......OwwO.',
    '.OwO......OwwwwO',
    '.OwO.......OwwO.',
    '.OwO........OO..',
    '..OwO...........',
    '..OwO.......OO..',
    '...OwwO...OOwO..',
    '....OOwwwwwwO...',
    '......OOOOOO....',
    '................',
    '................',
  ], { O: 0x1a1414, w: W });
  pixelTexture(scene, 'ico-potion', [
    '......OOOO......',
    '......OkkO......',
    '.......OO.......',
    '......OwwO......',
    '......OwwO......',
    '.....OwrrwO.....',
    '....OrrrrrrO....',
    '...OrrwrrrrrO...',
    '...OrwrrrrrrO...',
    '...OrrrrrrrrO...',
    '...OrrrrrrdrO...',
    '....OrrrrddO....',
    '.....OOOOOO.....',
    '................',
    '................',
    '................',
  ], { O: 0x1a1414, k: 0x9a7048, w: 0xe8f0ff, r: 0xe8503a, d: 0xa02818 });
  pixelTexture(scene, 'ico-recall', [
    '................',
    '......OOOO......',
    '....OOccccOO....',
    '...OccwwwwccO...',
    '..OcwwOOOOwwcO..',
    '..OcwO....OwcO..',
    '.OcwO..cc..OwcO.',
    '.OcwO.cwwc.OwcO.',
    '.OcwO.cwwc.OwcO.',
    '.OcwO..cc..OwcO.',
    '..OcwO....OwcO..',
    '..OcwwOOOOwwcO..',
    '...OccwwwwccO...',
    '....OOccccOO....',
    '......OOOO......',
    '................',
  ], { O: 0x10203a, c: 0x3a8ae0, w: 0xbfe2ff });
  // 길잡이 돌 (요새): 푸른 룬이 새겨진 선돌
  pixelTexture(scene, 'npc-waypoint', [
    '......OOOO......',
    '.....OggggO.....',
    '....OgllgggO....',
    '....OglgggdO....',
    '....OggccgdO....',
    '....OgcwwcdO....',
    '....OggccgdO....',
    '....OgggggdO....',
    '....OggcggdO....',
    '....OgcwcgdO....',
    '....OggcggdO....',
    '....OgggggdO....',
    '...OggggggddO...',
    '..OOOOOOOOOOOO..',
    '..OssssssssssO..',
    '...OOOOOOOOOO...',
  ], { O: 0x1a1a22, g: 0x8a8a98, l: 0xc8c8d4, d: 0x5a5a68, c: 0x5ab0ff, w: 0xe6f6ff, s: 0x6a6a74 });
  pixelTexture(scene, 'ico-menu', [
    '................',
    '.....OOOOOO.....',
    '....OO....OO....',
    '...OO......OO...',
    '..OOOOOOOOOOOO..',
    '.ObbbbbbbbbbbbO.',
    '.ObbbbbyybbbbbO.',
    '.ObbbbbyybbbbbO.',
    '.OddddddddddddO.',
    '.ObbbbbbbbbbbbO.',
    '.ObbbbbbbbbbbbO.',
    '.ObbbbbbbbbbbbO.',
    '.OddddddddddddO.',
    '..OOOOOOOOOOOO..',
    '................',
    '................',
  ], { O: 0x1a1414, b: 0xb07a48, d: 0x7a5030, y: 0xf2c14e });
  pixelTexture(scene, 'ico-talk', [
    '................',
    '..OOOOOOOOOOOO..',
    '.OwwwwwwwwwwwwO.',
    '.OwwwwwwwwwwwwO.',
    '.OwwOOwwOOwwOOO.'.slice(0, 16),
    '.OwwOOwwOOwwOwO.',
    '.OwwwwwwwwwwwwO.',
    '.OwwwwwwwwwwwwO.',
    '..OOOOwwOOOOOO..',
    '.....OwwO.......',
    '.....OwO........',
    '.....OO.........',
    '................',
    '................',
    '................',
    '................',
  ], { O: 0x1a1414, w: W });
  pixelTexture(scene, 'ico-spin', [
    '................',
    '.....OOOOOO.....',
    '...OOwwwwwwOO...',
    '..OwwOOOOOOwwO..',
    '.OwO..OOO...OwO.',
    '.OwO.OwwwO..OwO.',
    'OwO.OwOOOwO..OwO',
    'OwO.OwOgOwO..OwO',
    'OwO.OwOOOwO..OwO',
    'OwO..OwwwO...OwO',
    '.OwO..OOO...OwO.',
    '.OwOO......OOwO.',
    '..OOwwO..OwwOO..',
    '....OOOwwOOO....',
    '.......OO.......',
    '................',
  ], { O: 0x1a1414, w: 0xfff3c4, g: 0xf2c14e });
  pixelTexture(scene, 'ico-wave', [
    '................',
    '......OOOO......',
    '....OOwwwwOO....',
    '......OOwwwwO...',
    '..OOO...OOwwwO..',
    '.OgggOO...OwwO..',
    '..OOgggO..OwwwO.',
    '....OOggO..OwwO.',
    '....OOggO..OwwO.',
    '..OOgggO..OwwwO.',
    '.OgggOO...OwwO..',
    '..OOO...OOwwwO..',
    '......OOwwwwO...',
    '....OOwwwwOO....',
    '......OOOO......',
    '................',
  ], { O: 0x1a1414, w: 0xfff3c4, g: 0x9fd8ff });
  pixelTexture(scene, 'ico-slam', [
    '.......OO.......',
    '......OwwO......',
    '......OwwO......',
    '......OwwO......',
    '....OOOwwOOO....',
    '.....OwwwwO.....',
    '......OwwO......',
    '.......OO.......',
    '................',
    '.O....O..O....O.',
    '..O...O..O...O..',
    '...OyyyyyyyyO...',
    '.OyyyyyyyyyyyyO.',
    'OyyOyyyOOyyyOyyO',
    'OOO.OOO..OOO.OOO',
    '................',
  ], { O: 0x1a1414, w: 0xffc27a, y: 0x8a6a40 });
  pixelTexture(scene, 'ico-frost', [
    '.......OO.......',
    '.......wO.......',
    '...O..OwwO..O...',
    '..OwO.OwwO.OwO..',
    '...OwOOwwOOwO...',
    '....OwwwwwwO....',
    '.OOOOwwccwwOOOO.',
    'OwwwwwccccwwwwwO',
    'OwwwwwccccwwwwwO',
    '.OOOOwwccwwOOOO.',
    '....OwwwwwwO....',
    '...OwOOwwOOwO...',
    '..OwO.OwwO.OwO..',
    '...O..OwwO..O...',
    '.......wO.......',
    '.......OO.......',
  ], { O: 0x1a3050, w: 0xe6f6ff, c: 0x8fd0ff });
  // ---- 기술 변형 아이콘 ----
  pixelTexture(scene, 'ico-lunge', [
    '................',
    '................',
    '..........OO....',
    '.........OwwO...',
    '..O.O...OwwO....',
    '.......OwwO.....',
    'O.O...OwwO......',
    '.....OwwO.......',
    '.O..OwwO........',
    '...OggO.........',
    '..OgOgO.........',
    '.OO..O..........',
    '.r..............',
    'rr..............',
    '................',
    '................',
  ], { O: 0x1a1414, w: 0xfff3c4, g: 0xf2c14e, r: 0xe04848 });
  pixelTexture(scene, 'ico-parry', [
    '................',
    '....OOOOOOOO....',
    '...OccccccccO...',
    '...OcwwwwwwcO...',
    '...OcwOOOOwcO...',
    '...OcwOccOwcO...',
    '...OcwOccOwcO...',
    '...OcwOOOOwcO...',
    '....OcwwwwcO....',
    '....OccwwccO....',
    '.....OccccO.....',
    '......OccO......',
    '.......OO.......',
    '.O..........O...',
    '..O........O....',
    '................',
  ], { O: 0x1a3050, w: 0xe6f6ff, c: 0x6aa8ff });
  pixelTexture(scene, 'ico-whirl', [
    '................',
    '....OOOOO.......',
    '..OOwwwwwOO.....',
    '.Ow.......wO....',
    'Ow...OOOO...O...',
    'Ow..Ow..wO..wO..',
    'Ow.Ow.OO.wO.wO..',
    'Ow.Ow.OyO.wOwO..',
    '.Ow.Ow.OO.Ow.wO.',
    '.Ow..OwwwwO..wO.',
    '..Ow...OO...Ow..',
    '...OOw.....wO...',
    '.....OOwwwOO....',
    '.......OOO......',
    '................',
    '................',
  ], { O: 0x1a1414, w: 0xffc27a, y: 0x8a6a40 });
  pixelTexture(scene, 'ico-throw', [
    '................',
    '.........OOO....',
    '........OwwwO...',
    '.......OwwwwwO..',
    '......OOwwwwwO..',
    '.....OyO.OwwO...',
    '....OyO...OO....',
    '...OyO..........',
    '..OyO.....O.O...',
    '.OyO.....O...O..',
    '.OO.....O.....O.',
    '........O.....O.',
    '.........O...O..',
    '..........O.O>..',
    '................',
    '................',
  ], { O: 0x1a1414, w: 0xd8d8e0, y: 0x8a6a40, '>': 0xffc27a });
  pixelTexture(scene, 'ico-fireball', [
    '................',
    '......O..O......',
    '.....OyO.OyO....',
    '....OyrO.OryO...',
    '...OyrrOOrryO...',
    '..OyrrrrrrrryO..',
    '..OyrrwwwwrryO..',
    '.OyrrwwwwwwrryO.',
    '.OyrrwwwwwwrryO.',
    '.OyrrwwwwwwrryO.',
    '..OyrrwwwwrryO..',
    '..OyrrrrrrrryO..',
    '...OyyrrrryyO...',
    '....OOyyyyOO....',
    '......OOOO......',
    '................',
  ], { O: 0x3a1a0a, y: 0xff6a2a, r: 0xffa040, w: 0xffe8a0 });
  pixelTexture(scene, 'ico-chain', [
    '.........OO.....',
    '........OwwO....',
    '.......OwwO.....',
    '......OwwO......',
    '.....OwwOOOO....',
    '....OwwwwwwO....',
    '...OOOOOwwO.....',
    '.......OwwO.....',
    '......OwwO......',
    '.....OwwOOOO....',
    '....OwwwwwwO....',
    '...OOOOOwwO.....',
    '.......OwwO.....',
    '......OwO.......',
    '.....OO.........',
    '................',
  ], { O: 0x1a3050, w: 0xbfe6ff });
  // 보스 무기 고유 기술: 같은 문장(발톱 자국 + 불꽃)을 보스 색으로
  const SIG = [
    '................',
    '..O....O....O...',
    '.OwO..OwO..OwO..',
    '.OwyO.OwyO.OwyO.',
    '.OwyO.OwyO.OwyO.',
    '..OwyO.OwyO.OwyO',
    '..OwyO.OwyO.OwyO',
    '..OwyO.OwyO.OwyO',
    '..OwyO.OwyO.OwyO',
    '.OwyO.OwyO.OwyO.',
    '.OwyO.OwyO.OwyO.',
    '.OyO..OyO..OyO..',
    '.OyO..OyO..OyO..',
    '..O....O....O...',
    '................',
    '................',
  ];
  for (const [k, y, w, O] of [
    ['chief', 0xd08a3a, 0xffd890, 0x3a2010],
    ['wolf', 0x8a98b8, 0xf0f4ff, 0x20242e],
    ['golem', 0xff7a30, 0xffd0a0, 0x33251c],
    ['hydra', 0x5ab030, 0xd0ff90, 0x16300e],
    ['wyrm', 0xff4a1a, 0xffe060, 0x3a0a0a],
  ] as [string, number, number, number][]) pixelTexture(scene, `ico-sig${k}`, SIG, { O, w, y });
}

/** 길 표시: 이정표, 막힌 출구의 장애물 (가시덤불 · 잔해) */
function wayMarks(scene: Phaser.Scene) {
  pixelTexture(scene, 'signpost', [
    '................',
    '.oooooooooooooo.',
    'oWWWWWWWWWWWWWWo',
    'oWwwwwwwwwwwwwWo',
    'oWWWWWWWWWWWWWWo',
    'oWwwwwwwwwwwwwWo',
    'oWWWWWWWWWWWWWWo',
    '.oooooootoooooo.',
    '.......tT.......',
    '.......tT.......',
    '.......tT.......',
    '.......tT.......',
    '.......tT.......',
    '......ttTT......',
    '.....s.ssss.....',
    '................',
  ], { o: 0x3a2412, W: 0x9a6a3a, w: 0x7a5028, t: 0x5a3a1f, T: 0x7a5230, s: 0x000000 });

  drawTexture(scene, 'thorns', 16, 16, (g) => {
    g.fillStyle(0x000000, 0.3).fillEllipse(8, 14, 16, 4);
    g.fillStyle(0x2a1a22, 1).fillCircle(4, 10, 5).fillCircle(12, 10, 5).fillCircle(8, 6, 6);
    g.fillStyle(0x4a2e3a, 1).fillCircle(5, 9, 3).fillCircle(11, 8, 3).fillCircle(8, 5, 3);
    g.lineStyle(1, 0x8a6a5a, 1);
    for (const [x, y, dx, dy] of [[2, 7, -2, -2], [14, 7, 2, -2], [8, 1, 0, -1], [4, 13, -2, 1], [12, 13, 2, 1], [6, 3, -1, -2], [10, 3, 1, -2]]) {
      g.lineBetween(x, y, x + dx, y + dy);
    }
    g.fillStyle(0xb04050, 1).fillRect(6, 8, 1, 1).fillRect(10, 11, 1, 1);
  });

  drawTexture(scene, 'rubble', 16, 16, (g) => {
    g.fillStyle(0x000000, 0.3).fillEllipse(8, 14, 16, 4);
    const stones: [number, number, number, number][] = [[4, 11, 8, 6], [11, 11, 8, 7], [8, 7, 9, 7], [3, 6, 5, 4], [13, 6, 5, 4]];
    for (const [x, y, w, h] of stones) {
      g.fillStyle(0x3a3036, 1).fillEllipse(x, y + 1, w, h);
      g.fillStyle(0x8a8290, 1).fillEllipse(x, y, w - 1, h - 1);
      g.fillStyle(0xb8b2c0, 1).fillRect(x - 2, y - 2, 2, 1);
    }
  });
}
