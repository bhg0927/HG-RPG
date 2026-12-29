import Phaser from 'phaser';
import { TILE } from '../config';
import { tileAt, type MapDef, type NpcId } from '../data/maps';
import { TOWN_PROPS, type TownProp } from '../data/town';
import type { BuildingId, Stage } from '../data/rebuild';
import { settings } from '../input/controls';
import { seededRng } from '../systems/loot';
import type { TownLook } from '../systems/rebuild';
import { softTexture } from './cute';

/**
 * 변경 요새의 새 그림: 성벽 · 집 · 소품 · 주민.
 * 그림 조각은 public/assets/lpc/town.png (이름은 town.json), 주민은 npc.png.
 * 막힌 칸은 지도 글자(H 집, F 울타리, W 우물, Y 소품)가 정하고, 여기서는 모습만 정한다.
 */
const PX = 32;
const K = TILE / PX;
const ATLAS = 'lpc-town';
const NPCS = 'lpc-npc';

export function preloadTown(scene: Phaser.Scene) {
  scene.load.atlas(ATLAS, 'assets/lpc/town.png', 'assets/lpc/town.json');
  scene.load.spritesheet(NPCS, 'assets/lpc/npc.png', { frameWidth: 64, frameHeight: 64 });
  // 구해 온 사람들 (entities/Folk.ts)
  scene.load.spritesheet('lpc-hunter', 'assets/lpc/hunter.png', { frameWidth: 96, frameHeight: 96 });
  scene.load.spritesheet('lpc-folk', 'assets/lpc/folk.png', { frameWidth: 96, frameHeight: 96 });
  scene.load.spritesheet('lpc-dog', 'assets/lpc/dog.png', { frameWidth: 64, frameHeight: 80 });
}

export const TOWN_KEYS = [ATLAS, NPCS];

/** 의뢰 게시판: 지붕 달린 나무 판에 붙은 의뢰 종이 (직접 그린 그림) */
function boardTex(scene: Phaser.Scene): string {
  const key = 'lpc-board';
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 60, 62)!;
  const g = t.context;
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  for (const x of [6, 48]) {
    r('#2e1c10', x, 8, 6, 54);
    r('#7a5230', x + 1, 9, 4, 52);
    r('#a07442', x + 1, 9, 1, 52);
    r('#4e331c', x + 4, 9, 1, 52);
  }
  r('#2e1c10', 4, 14, 52, 34);
  for (let i = 0; i < 4; i++) {
    r(i % 2 ? '#8a5e36' : '#94683c', 5, 15 + i * 8, 50, 8);
    r('#b08450', 5, 15 + i * 8, 50, 1);
    r('#5a3a20', 5, 22 + i * 8, 50, 1);
    r('#6e4828', 12 + i * 9, 18 + i * 8, 9, 1);
  }
  for (let i = 0; i < 6; i++) {
    // 지붕 (아래로 갈수록 넓게)
    r('#2e1c10', 9 - i * 1.5, 3 + i * 2, 42 + i * 3, 3);
    r(i % 2 ? '#8a3a2c' : '#a4483a', 10 - i * 1.5, 3 + i * 2, 40 + i * 3, 2);
  }
  r('#2e1c10', 1, 15, 58, 1);
  const paper = (x: number, y: number, w: number, h: number, seal: string) => {
    r('#3a2412', x + 1, y + 1, w, h);
    r('#efe2c0', x, y, w, h);
    r('#cdb98c', x, y + h - 1, w, 1);
    for (let k = 3; k < h - 3; k += 2) r('#8a7654', x + 2, y + k, w - 4 - ((k * 3) % 4), 1);
    r(seal, x + Math.floor(w / 2) - 1, y - 1, 2, 2);
  };
  paper(8, 20, 12, 15, '#d04a3a');
  paper(24, 18, 14, 18, '#e8c04a');
  paper(41, 21, 11, 13, '#4a8ad0');
  paper(12, 38, 11, 8, '#d04a3a');
  paper(35, 39, 13, 7, '#e8c04a');
  t.refresh();
  return key;
}

const NPC_ROW: Partial<Record<NpcId, number>> = { merchant: 0, smith: 1, elder: 2, captain: 3 };

// ---------------------------------------------------------------------------
// 재건: 망가진 모습 · 꾸민 모습은 있는 조각을 고쳐서 만든다
// ---------------------------------------------------------------------------

type Pixel = [r: number, g: number, b: number, a: number];
/** 조각 하나를 점마다 고친 새 그림 (한 번 만들면 다시 쓴다) */
function remade(scene: Phaser.Scene, frame: string, name: string, fn: (x: number, y: number, p: Pixel) => void): string {
  const key = `lpc-town-${frame}-${name}`;
  if (scene.textures.exists(key)) return key;
  const f = scene.textures.get(ATLAS).get(frame);
  const t = scene.textures.createCanvas(key, f.cutWidth, f.cutHeight)!;
  const g = t.context;
  g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
  const d = g.getImageData(0, 0, f.cutWidth, f.cutHeight);
  for (let i = 0; i < d.data.length; i += 4) {
    if (!d.data[i + 3]) continue;
    const p: Pixel = [d.data[i], d.data[i + 1], d.data[i + 2], d.data[i + 3]];
    fn((i / 4) % f.cutWidth, Math.floor(i / 4 / f.cutWidth), p);
    for (let k = 0; k < 4; k++) d.data[i + k] = p[k];
  }
  g.putImageData(d, 0, 0);
  t.refresh();
  return key;
}
const grey = (p: Pixel) => p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
/** 빛바랜 색으로 */
function fade(p: Pixel, keep = 0.4, light = 0.8) {
  const l = grey(p);
  for (let k = 0; k < 3; k++) p[k] = (l + (p[k] - l) * keep) * light * [1.03, 1, 0.93][k];
}
/** 밝기는 두고 색만 바꾼다 */
function dye(p: Pixel, color: number, gain = 2) {
  const l = (grey(p) / 255) * gain;
  for (let k = 0; k < 3; k++) p[k] = Math.min(255, ((color >> (16 - k * 8)) & 255) * l);
}
/** 들쭉날쭉하게 잘린 가장자리: 줄마다 from~to 사이의 높이 */
function jag(w: number, seed: number, from: number, to: number, step = 4): number[] {
  const rnd = seededRng(seed);
  const cut: number[] = [];
  let v = (from + to) / 2;
  for (let x = 0; x < w; x += step) {
    v = rnd() < 0.3 ? from + rnd() * (to - from) : Math.min(to, Math.max(from, v + (rnd() - 0.5) * 18));
    for (let i = 0; i < step; i++) cut.push(Math.round(v));
  }
  return cut;
}
/** 집 그림에서 지붕이 끝나는 줄 */
const EAVES = 92;
const ruinHouse = (scene: Phaser.Scene, frame: string, seed: number) => {
  const cut = jag(164, seed, 30, 86);
  return remade(scene, frame, 'ruin', (x, y, p) => {
    if (y < cut[x]) p[3] = 0;
    else if (y < cut[x] + 3) fade(p, 0.2, 0.45); // 부러진 끝
    else fade(p, 0.35, y < EAVES ? 0.62 : 0.74);
  });
};
const paintRoof = (scene: Phaser.Scene, frame: string, color: number) =>
  remade(scene, frame, `roof${color.toString(16)}`, (_x, y, p) => {
    if (y < EAVES && p[0] - p[2] > 24) dye(p, color, 2.1); // 굴뚝(잿빛)은 그대로
  });

/** 큰 집 둘(회관 · 여관)의 무너진 모양과 2단계 지붕 색 */
const HOUSE_SEED = [15, 22];
const ROOFS = [0x4a6fa8, 0xa8503c];
/** 3단계 건물의 금빛 깃발 */
const goldBanner = (scene: Phaser.Scene) => remade(scene, 'banner', 'gold', (_x, _y, p) => p[0] - p[2] > 40 && dye(p, 0xffc83c, 5));
/** 장대에 단 금빛 깃발 (건물 곁에 세운다) */
function flagTex(scene: Phaser.Scene): string {
  const key = 'lpc-town-goldflag';
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 34, 70)!;
  const g = t.context;
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  rect('rgba(0,0,0,0.25)', 0, 67, 11, 3);
  rect('#231a2a', 3, 3, 5, 66);
  rect('#8a5a30', 4, 4, 3, 64);
  rect('#b98048', 4, 4, 1, 64);
  rect('#231a2a', 2, 0, 7, 5);
  rect('#ffe07a', 3, 1, 5, 3);
  // 천: 줄마다 물결치고 끝은 제비 꼬리
  for (let x = 0; x < 25; x++) {
    const dy = Math.round(Math.sin(x / 4) * 1.6);
    const notch = x > 17 ? x - 17 : 0;
    const col = Math.cos(x / 4) > 0.3 ? '#ffd64e' : Math.cos(x / 4) > -0.5 ? '#f2b830' : '#cf8f1e';
    for (const [y, h] of notch ? [[7, 10 - notch], [17 + notch, 10 - notch]] : [[7, 20]]) {
      rect('#4a2c10', 8 + x, y + dy - 1, 1, h + 2);
      rect(x === 24 ? '#4a2c10' : col, 8 + x, y + dy, 1, h);
    }
    if (!notch && x > 1) for (const y of [9, 24]) rect('#fff0b0', 8 + x, y + dy, 1, 1);
  }
  rect('#a8322c', 14, 13, 7, 7); // 가운데 붉은 문장
  rect('#d85a48', 15, 14, 5, 2);
  t.refresh();
  return key;
}
/** 브람의 노점: 찢어진 천막(0) · 새 천막(2) */
function stallTex(scene: Phaser.Scene, stage: Stage): string {
  if (stage >= 2) return remade(scene, 'stall', 'fine', (_x, y, q) => y < 70 && q[0] - q[2] > 70 && dye(q, 0xb03a34, 2.3));
  const cut = jag(68, 31, 26, 64, 5);
  return remade(scene, 'stall', 'ruin', (x, y, q) => (y > cut[x] && y < 74 && x > 5 && x < 62 ? (q[3] = 0) : fade(q, 0.45, 0.74)));
}

/** 무너진 돌 더미 */
function rubbleTex(scene: Phaser.Scene): string {
  const key = 'lpc-town-rubble';
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 44, 26)!;
  const g = t.context;
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(3, 20, 38, 5);
  for (const [x, y, w, h] of [[4, 13, 12, 9], [27, 14, 13, 8], [15, 15, 13, 9], [9, 6, 12, 9], [21, 7, 11, 9], [16, 1, 9, 7]]) stone(g, x, y, w, h);
  t.refresh();
  return key;
}
function stone(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = '#231a2a';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#6f6570';
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = '#8c8390';
  g.fillRect(x + 1, y + 1, w - 3, 2);
  g.fillStyle = '#544a56';
  g.fillRect(x + 2, y + h - 3, w - 3, 2);
}

/** 파수탑: 성벽 조각을 쌓아 만든다 */
function towerTex(scene: Phaser.Scene, stage: Stage): string {
  const key = `lpc-town-tower${stage}`;
  if (scene.textures.exists(key)) return key;
  const W = 64;
  const H = stage ? 150 : 64;
  const t = scene.textures.createCanvas(key, W, H)!;
  const g = t.context;
  const f = scene.textures.get(ATLAS).get('wall');
  const src = f.source.image as HTMLImageElement;
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const top = stage ? 16 : 0;
  rect('rgba(0,0,0,0.28)', 2, H - 6, 62, 6);
  rect('#231a2a', 3, top, 58, H - top - 2);
  for (let y = H - 3; y > top; y -= 64) {
    const h = Math.min(64, y - top);
    for (const x of [4, 32]) g.drawImage(src, f.cutX, f.cutY + 28 + (64 - h), 28, h, x, y - h, 28, h);
  }
  // 둥근 느낌: 왼쪽은 밝게, 오른쪽은 어둡게
  const grad = g.createLinearGradient(4, 0, 60, 0);
  grad.addColorStop(0, 'rgba(20,14,26,0.35)');
  grad.addColorStop(0.25, 'rgba(255,240,220,0.14)');
  grad.addColorStop(0.6, 'rgba(20,14,26,0.05)');
  grad.addColorStop(1, 'rgba(20,14,26,0.6)');
  g.fillStyle = grad;
  g.fillRect(4, top, 56, H - top - 3);
  if (!stage) {
    const cut = jag(W, 41, 4, 40);
    for (let x = 0; x < W; x++) {
      g.clearRect(x, 0, 1, cut[x]);
      if (x > 2 && x < 61) rect('#231a2a', x, cut[x], 1, 2);
    }
    stone(g, 2, H - 14, 13, 10);
    stone(g, 44, H - 12, 15, 10);
    stone(g, 34, H - 9, 11, 8);
  } else {
    // 내민 꼭대기와 총안
    rect('#231a2a', 0, 14, 64, 19);
    rect('#857b88', 1, 15, 62, 6);
    rect('#655a68', 1, 21, 62, 11);
    for (const x of [0, 17, 34, 51]) {
      rect('#231a2a', x, 2, 13, 14);
      rect('#8c8390', x + 1, 3, 11, 5);
      rect('#6b606e', x + 1, 8, 11, 7);
    }
    for (const y of [48, 82]) {
      rect('#17131c', 29, y, 6, 17);
      rect('#4a404a', 28, y - 1, 8, 1);
    }
    // 문
    rect('#231a2a', 22, H - 34, 20, 31);
    rect('#5a3a20', 24, H - 32, 16, 29);
    for (const x of [28, 33]) rect('#3a2412', x, H - 32, 1, 29);
    rect('#c8a050', 36, H - 18, 2, 3);
    if (stage >= 2) {
      const b = stage >= 3 ? scene.textures.get(goldBanner(scene)).get() : scene.textures.get(ATLAS).get('banner-blue');
      for (const x of [2, 40]) g.drawImage(b.source.image as HTMLImageElement, b.cutX, b.cutY, b.cutWidth, b.cutHeight, x, 40, 22, 40);
    }
  }
  t.refresh();
  return key;
}

/** 재건 화면에 보일 건물 그림 */
export function buildingPic(scene: Phaser.Scene, id: BuildingId, stage: Stage): string {
  if (!scene.textures.exists(ATLAS)) return '';
  const roof = (frame: string, seed: number, color: number) => [ruinHouse(scene, frame, seed), stage >= 2 ? paintRoof(scene, frame, color) : null][stage === 0 ? 0 : 1];
  const [tex, frame]: [string | null, string] =
    id === 'hall' ? [stage === 1 ? null : roof('house-a', HOUSE_SEED[0], ROOFS[0]), 'house-a']
    : id === 'inn' ? [stage === 1 ? null : roof('house-b', HOUSE_SEED[1], ROOFS[1]), 'house-b']
    : id === 'tower' ? [towerTex(scene, stage), '']
    : id === 'shop' ? [stage === 1 ? null : stallTex(scene, stage), 'stall']
    : [null, id === 'smith' ? 'forge0' : 'target'];
  const f = tex ? scene.textures.get(tex).get() : scene.textures.get(ATLAS).get(frame);
  const c = document.createElement('canvas');
  c.width = f.cutWidth;
  c.height = f.cutHeight;
  const g = c.getContext('2d')!;
  if (!stage && !tex) g.filter = 'grayscale(0.7) brightness(0.65)';
  g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
  if (stage >= 3 && id !== 'tower') {
    const b = scene.textures.get(flagTex(scene)).getSourceImage() as HTMLCanvasElement;
    const h = c.height * 0.62;
    const w = (b.width * h) / b.height;
    g.imageSmoothingEnabled = false;
    g.drawImage(b, c.width - w, c.height - h, w, h);
  }
  return c.toDataURL();
}

/** 메마른 땅: 풀과 흙의 빛깔을 뺀다. worn 2 = 폐허, 1 = 고치는 중 */
export function witherGround(g: CanvasRenderingContext2D, w: number, h: number, worn: number) {
  g.save();
  g.globalCompositeOperation = 'color';
  g.globalAlpha = worn === 2 ? 0.72 : 0.34;
  g.fillStyle = '#6a6648';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = worn === 2 ? 0.16 : 0.06;
  g.fillStyle = '#1c1812';
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** 무너진 성벽 칸 (북쪽): 폐허 · 고치는 중. 파수탑과 성문 자리는 뺀다 */
const BREACH: Record<number, number[]> = { 2: [2, 3, 5, 6, 15, 16, 19, 20], 1: [5, 16, 20] };

/** 성벽을 바닥 그림에 그린다. top = 지도 위로 더 그린 칸 수, worn = 무너진 정도 (0~2) */
export function drawTownWalls(g: CanvasRenderingContext2D, scene: Phaser.Scene, map: MapDef, top: number, worn = 0) {
  const breach = BREACH[worn] ?? [];
  const chip = seededRng(97);
  const tex = scene.textures.get(ATLAS);
  const put = (name: string, x: number, y: number) => {
    const f = tex.get(name);
    g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, Math.round(x), Math.round(y), f.cutWidth, f.cutHeight);
  };
  const H = map.rows.length;
  const W = map.rows[0].length;
  const y0 = top * PX;
  const gate = [...map.rows[0]].map((c, x) => (map.exits[c] ? x : -1)).filter((x) => x >= 0);
  const merlon = (x: number, y: number) => {
    g.fillStyle = '#231a2a';
    g.fillRect(x, y, 18, 13);
    g.fillStyle = '#8c8390';
    g.fillRect(x + 1, y + 1, 16, 5);
    g.fillStyle = '#655a68';
    g.fillRect(x + 1, y + 6, 16, 6);
  };
  const shade = (x: number, y: number, w: number, h: number, a0: number, a1: number, across = false) => {
    const grad = g.createLinearGradient(x, y, across ? x + w : x, across ? y : y + h);
    grad.addColorStop(0, `rgba(8,14,20,${a0})`);
    grad.addColorStop(1, `rgba(8,14,20,${a1})`);
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
  };

  // 옆 성벽: 위에서 본 통로 + 양쪽 난간
  for (const x of [0, (W - 1) * PX]) {
    g.fillStyle = '#5b5058';
    g.fillRect(x, 0, PX, y0 + H * PX);
    for (let y = 0; y < y0 + H * PX; y += PX) {
      g.fillStyle = '#4c434b';
      g.fillRect(x + 13, y + 7, 6, 1);
      g.fillRect(x + 12, y + 23, 7, 1);
      // 무너진 난간은 군데군데 비운다
      if (chip() >= worn * 0.16) put('side', x, y);
      if (chip() >= worn * 0.16) put('side', x + PX - 12, y);
    }
  }
  // 성벽 그늘
  shade(PX, y0 + PX, 14, (H - 2) * PX, 0.36, 0, true);
  // 북쪽 성벽 (앞면이 보인다)
  const cut = jag(W * PX, 23, 14, 58, 8);
  for (let x = 0; x < W; x++) {
    if (gate.includes(x)) continue;
    if (!breach.includes(x)) {
      put('wall', x * PX, y0 - 2 * PX);
      continue;
    }
    const f = tex.get('wall');
    for (let i = 0; i < PX; i += 8) {
      const off = cut[x * PX + i];
      g.drawImage(f.source.image as HTMLImageElement, f.cutX + i, f.cutY + off, 8, 96 - off, x * PX + i, y0 - 2 * PX + off, 8, 96 - off);
      g.fillStyle = '#231a2a';
      g.fillRect(x * PX + i, y0 - 2 * PX + off, 8, 2);
      g.fillStyle = '#857b88';
      g.fillRect(x * PX + i, y0 - 2 * PX + off + 2, 8, 2);
    }
    // 앞에 굴러떨어진 돌
    for (let i = 0; i < 3; i++) stone(g, Math.round(x * PX + chip() * 22), Math.round(y0 + 22 + chip() * 16), 8 + Math.round(chip() * 6), 7 + Math.round(chip() * 3));
  }
  // 성문: 길 위로 벽이 이어지고 아래가 뚫려 있다
  if (gate.length) {
    const gx = gate[0] * PX;
    const gw = gate.length * PX;
    shade(gx, y0 - 26, gw, 58, 0.92, 0.25);
    for (const x of gate) {
      const f = tex.get('wall');
      g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, PX, 42, x * PX, y0 - 2 * PX, PX, 42);
    }
    // 아치 어깨와 쇠창살 끝
    g.fillStyle = '#4a404a';
    for (let i = 0; i < 9; i++) {
      const w = Math.round(10 - Math.sqrt(100 - (10 - i) * (10 - i)));
      g.fillRect(gx, y0 - 22 + i, w + 1, 1);
      g.fillRect(gx + gw - w - 1, y0 - 22 + i, w + 1, 1);
    }
    for (let x = gx + 6; x < gx + gw - 4; x += 9) {
      g.fillStyle = '#17131c';
      g.fillRect(x, y0 - 22, 4, 15);
      g.fillStyle = '#6d6a7a';
      g.fillRect(x + 1, y0 - 22, 1, 13);
    }
    for (const s of [-1, 1]) {
      // 문 양옆 기둥
      const px = s < 0 ? gx - 14 : gx + gw;
      g.fillStyle = '#231a2a';
      g.fillRect(px, y0 - 70, 14, 104);
      g.fillStyle = '#857b88';
      g.fillRect(px + 1, y0 - 69, 12, 101);
      g.fillStyle = '#6b606e';
      g.fillRect(px + 7, y0 - 69, 6, 101);
      g.fillStyle = '#4a404a';
      for (let y = y0 - 58; y < y0 + 28; y += 13) g.fillRect(px + 1, y, 12, 1);
    }
  }
  for (let x = 6; x < W * PX - 12; x += PX) if (!breach.includes((x - 6) / PX)) merlon(x, y0 - 2 * PX - 8);
  shade(PX, y0 + PX, (W - 2) * PX, 14, 0.4, 0);
  // 남쪽 성벽 (안에서 보면 윗면, 바깥으로 앞면)
  const by = y0 + (H - 1) * PX;
  for (let x = 0; x < W; x++) put('wall', x * PX, by);
  for (let x = 6; x < W * PX - 12; x += PX) if (chip() >= worn * 0.2) merlon(x, by + 6);
  shade(0, by + 96, W * PX, 22, 0.42, 0);
}

export class TownDecor {
  readonly moving: { img: Phaser.GameObjects.Image; p: TownProp; glow: Phaser.GameObjects.Image | null; seed: number }[] = [];
  private readonly people: { img: Phaser.GameObjects.Image; row: number; seed: number }[] = [];
  private stone: Phaser.GameObjects.Image | null = null;

  /** fade: 플레이어를 가리면 비쳐야 하는 그림을 넘겨받는 곳 */
  constructor(private readonly scene: Phaser.Scene, private readonly map: MapDef, private readonly look: TownLook, fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void, private readonly cute = false) {
    if (cute) this.cuteHouses(fade);
    else this.houses(fade);
    this.fences();
    for (const p of TOWN_PROPS) this.prop(p, fade);
    this.gateDressing();
  }

  /** 새 그림: 있는 것은 새 그림으로, 없는 것은 예전 그림을 다듬어서 */
  private dress(img: Phaser.GameObjects.Image) {
    if (!this.cute || !img.texture.key.startsWith('lpc-')) return img;
    const f = img.frame.name;
    if (f.startsWith('lamp')) return img.setTexture('cute-props', 'lamp');
    if (f.startsWith('fence')) return img.setTexture('cute-props', 'fence-w');
    return img.setTexture(softTexture(this.scene, img.texture.key, f === '__BASE' ? undefined : f));
  }

  private cuteHouses(fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void) {
    const m = this.map;
    for (let y = 0; y < m.rows.length; y++) {
      for (let x = 0; x < m.rows[0].length; x++) {
        if (tileAt(m, x, y) !== 'H' || tileAt(m, x - 1, y) === 'H' || tileAt(m, x, y + 1) === 'H') continue;
        let w = 1;
        while (tileAt(m, x + w, y) === 'H') w++;
        const side = x < m.rows[0].length / 2 ? 0 : 1;
        const bottom = (y + 1) * TILE;
        // 새 집은 네 칸 폭. 작은 집(세 칸)은 성벽 쪽으로 붙인다
        const cx = (x + w / 2) * TILE + (w === 4 ? 0 : side ? 7 : -7);
        const img = this.scene.add.image(cx, bottom + 1, 'cute-props', w === 4 ? ['house-hall', 'house-inn'][side] : `house-small${side}`).setOrigin(0.5, 1).setScale(K).setDepth(bottom - 1);
        fade(img, 38, 104);
        const pot = (dx: number, n: number) => this.scene.add.image(cx + dx, bottom + 3, 'cute-props', `pot${n}`).setOrigin(0.5, 1).setScale(K).setDepth(bottom + 0.5);
        pot(-27, side * 2);
        pot(0, side * 2 + 1);
        if (w === 4) this.shine(cx + 16, bottom - 17, bottom, 0xffc870, 0.8);
        this.smoke(cx + 17, bottom - 92, bottom);
      }
    }
  }

  private add(tex: string, cx: number, bottom: number) {
    return this.scene.add.image(cx, bottom, ATLAS, tex).setOrigin(0.5, 1).setScale(K).setDepth(bottom);
  }

  private houses(fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void) {
    const m = this.map;
    const looks: Record<string, string[]> = { 4: ['house-a', 'house-b'], 3: ['house-c', 'house-d'] };
    for (let y = 0; y < m.rows.length; y++) {
      for (let x = 0; x < m.rows[0].length; x++) {
        if (tileAt(m, x, y) !== 'H' || tileAt(m, x - 1, y) === 'H' || tileAt(m, x, y + 1) === 'H') continue;
        let w = 1;
        while (tileAt(m, x + w, y) === 'H') w++;
        const side = x < m.rows[0].length / 2 ? 0 : 1;
        const look = looks[w][side];
        const bottom = (y + 1) * TILE;
        // 그림 왼쪽 12px 은 처마
        const img = this.scene.add.image(x * TILE - 12 * K, bottom, ATLAS, look).setOrigin(0, 1).setScale(K).setDepth(bottom - 1);
        fade(img, (w * TILE) / 2 + 6, 76);
        // 큰 집은 회관(왼쪽) · 여관(오른쪽), 작은 집은 2단계 건물이 늘면 하나씩 다시 선다
        const big = w === 4;
        const stage = big ? this.look.built[side ? 'inn' : 'hall'] : this.look.cottages > side ? 2 : 0;
        const roof = big ? ROOFS[side] : [0x6c6674, 0x84505a][side];
        if (stage === 0) img.setTexture(ruinHouse(this.scene, look, 11 + side * 7 + w));
        else if (stage >= 2) img.setTexture(paintRoof(this.scene, look, roof));
        if (stage > 0 && big) this.shine(x * TILE + 9 * K * 4, bottom - 18, bottom, 0xffc870, 0.5 + stage * 0.15);
        if (stage >= 3 && big) this.goldFlags(x * TILE + (w * TILE) / 2, bottom, 21);
      }
    }
  }

  private fences() {
    const m = this.map;
    for (let y = 0; y < m.rows.length; y++) {
      for (let x = 0; x < m.rows[0].length; x++) {
        const c = tileAt(m, x, y);
        const bottom = (y + 1) * TILE;
        if (c === 'F') this.dress(this.add(tileAt(m, x + 1, y) === '.' ? 'fence-r' : tileAt(m, x - 1, y) === '.' ? 'fence-l' : 'fence', x * TILE + TILE / 2, bottom)).setTint(this.dull);
        if (c === 'W' && tileAt(m, x - 1, y) !== 'W') {
          const well = this.add('well', (x + 1) * TILE, bottom + 2).setDepth(bottom);
          if (!this.look.ground) {
            // 지붕이 날아간 우물
            const cut = jag(72, 5, 44, 60, 6);
            well.setTexture(remade(this.scene, 'well', 'ruin', (px, py, p) => (py < cut[px] ? (p[3] = 0) : fade(p, 0.4, 0.8))));
          }
          this.dress(well);
        }
      }
    }
  }

  /** 땅이 메마른 동안 소품도 빛바래 보이게 */
  private get dull() {
    return [0xa8a496, 0xd6d2c4, 0xffffff][this.look.ground];
  }

  /** 창문 · 등잔 불빛 */
  private shine(x: number, y: number, depth: number, color: number, scale: number) {
    if (settings.lowFx) return;
    this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.28).setScale(scale).setDepth(depth);
  }

  /** 건물에 딸린 소품의 모습을 단계에 맞춘다. 움직이고 빛나는 채로 둘 것이면 참 */
  private restyle(img: Phaser.GameObjects.Image, p: TownProp): boolean {
    const stage = this.look.built[p.of!];
    if (p.tex === 'stall') {
      if (stage !== 1) img.setTexture(stallTex(this.scene, stage));
      if (stage >= 3) this.goldFlags(img.x - 4, img.y - 1, 17);
      if (stage >= 2) this.shine(img.x, img.y - 24, img.depth + 1, 0xffc870, 0.6);
    } else if (p.tex === 'barrels') {
      if (stage === 0) img.setFrame('barrel').setTint(0x9a968c).setAngle(-8);
    } else if (p.tex === 'anvil') {
      if (stage === 0) img.setTexture(rubbleTex(this.scene));
    } else if (p.tex === 'target') {
      if (stage === 0) img.setTint(0x9a968c).setAngle(-68).setY(img.y - 3);
    } else if (p.tex === 'rack') {
      if (stage === 0) img.setTint(0x86827a).setAngle(7);
      if (stage >= 2) {
        this.add('banner-blue', img.x + 16, img.y + 1).setScale(K * 0.85).setDepth(img.depth - 0.5);
        if (stage >= 3) this.goldFlags(img.x + 1, img.y - 1, 11);
      }
    } else if (p.tex === 'tower') {
      img.setTexture(towerTex(this.scene, stage));
      if (stage >= 2) {
        this.shine(img.x, img.y - 76, img.depth + 1, 0xffa040, 1.1);
        const fire = this.scene.add.image(img.x, img.y - 66, ATLAS, 'torch0').setOrigin(0.5, 1).setScale(K).setDepth(img.depth + 0.5);
        this.moving.push({ img: fire, p: { x: p.x, y: p.y, tex: 'torch', frames: 3, fps: 8, glow: 0xffa040 }, glow: null, seed: 3 });
      }
    } else if (p.tex === 'forge') {
      if (stage === 0) img.setTint(this.look.forge ? 0xb4aca4 : 0x8a868a);
      if (stage >= 3) this.goldFlags(img.x, img.y - 1, 19);
      if (stage >= 2) this.smoke(img.x + 1, img.y - 62, img.depth + 1);
      return stage > 0 || this.look.forge;
    }
    return stage > 0;
  }

  /** 3단계 건물 양옆의 금빛 깃발 */
  private goldFlags(cx: number, bottom: number, half: number) {
    for (const d of [-half, half]) this.scene.add.image(cx + d, bottom, this.cute ? softTexture(this.scene, flagTex(this.scene)) : flagTex(this.scene)).setOrigin(0.16, 1).setScale(K).setDepth(bottom + 0.2);
  }

  /** 굴뚝 연기 */
  private smoke(x: number, y: number, depth: number) {
    if (settings.lowFx) return;
    for (let i = 0; i < 4; i++) {
      const puff = this.scene.add.circle(x, y, 2.5, 0xd8d4d0, 1).setAlpha(0).setDepth(depth);
      this.scene.tweens.add({ targets: puff, y: y - 24, x: x + 7, scale: 2.4, alpha: { from: 0.4, to: 0 }, duration: 3200, delay: i * 800, repeat: -1, ease: 'Sine.easeOut' });
    }
  }

  private prop(p: TownProp, fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void) {
    const w = p.w ?? 1;
    const cx = (p.x + w / 2) * TILE;
    const bottom = (p.y + 1) * TILE;
    const img = this.add(p.tex === 'tower' ? 'barrel' : p.frames ? `${p.tex}0` : p.tex, cx, bottom);
    const alive0 = p.of ? this.restyle(img, p) : p.lit === undefined || this.look.lamps >= p.lit;
    const alive = alive0;
    this.dress(img);
    if (p.lit !== undefined && !alive) img.setTint(0x6e6c6a);
    else if (!p.of && !p.glow) img.setTint(this.dull);
    if (img.displayHeight > 44) fade(img, img.displayWidth / 2, img.displayHeight);
    if (!p.frames || !alive) return;
    let glow: Phaser.GameObjects.Image | null = null;
    if (p.glow && !settings.lowFx) {
      glow = this.scene.add
        .image(cx, bottom - (p.glowY ?? 8), 'glow')
        .setTint(p.glow)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.3)
        .setDepth(bottom + 1);
    }
    this.moving.push({ img, p, glow, seed: p.x * 7 + p.y * 3 });
  }

  /** 성문 양옆 깃발과 횃불 */
  private gateDressing() {
    const row = [...this.map.rows[0]];
    const first = row.findIndex((c) => !!this.map.exits[c]);
    if (first < 0) return;
    let last = first;
    while (this.map.exits[row[last + 1]]) last++;
    // 붉은 깃발은 성벽을 고치면, 푸른 깃발은 여섯 채를 모두 2단계로 올리면
    const { ground, flags, crown } = this.look;
    const banners = [...(ground ? ([[last + 3.4, 'banner'], [first - 4.4, 'banner']] as const) : []), ...(flags ? ([[last + 5.6, 'banner-blue'], [first - 6.8, 'banner-blue']] as const) : [])];
    for (const [x, tex] of banners) {
      const img = this.add(tex, x * TILE, TILE * 0.62).setDepth(0.6);
      if (crown && tex === 'banner') img.setTexture(goldBanner(this.scene)); // 다 지으면 붉은 깃발이 금빛으로
      this.dress(img);
    }
    for (const x of [first - 0.8, last + 1.8]) this.prop({ x: x - 0.5, y: -0.7, tex: 'torch', frames: 3, fps: 8, glow: 0xffa040, glowY: 10 }, () => {});
  }

  /** 주민을 새 그림으로. 숨길 것이 있으면 참 */
  person(id: NpcId, x: number, y: number): boolean {
    this.scene.add.image(x, y + 2, 'lpc-shadow').setScale(K * 0.95).setDepth(1);
    if (id === 'waypoint') {
      this.dress(this.add('waystone', x, y + 5)).setDepth(y);
      // 돌 위에 떠 있는 푸른 빛
      this.stone = this.scene.add.image(x, y - 27, 'glow').setTint(0x58b8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setDepth(y + 1);
      const gem = this.scene.add.rectangle(x, y - 28, 4, 4, 0xbfe8ff).setStrokeStyle(1, 0x2a78d8).setAngle(45).setDepth(y + 1);
      this.scene.tweens.add({ targets: [gem, this.stone], y: '-=2.5', duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return true;
    }
    if (id === 'board') {
      this.dress(this.scene.add.image(x, y + 5, boardTex(this.scene))).setOrigin(0.5, 1).setScale(K).setDepth(y);
      return true;
    }
    const row = NPC_ROW[id];
    if (row === undefined) return false;
    const img = this.scene.add.image(x, y + 3, this.cute ? 'cute-npc' : NPCS, row * 8 + 4).setOrigin(0.5, 62 / 64).setScale(K).setDepth(y);
    this.people.push({ img, row, seed: row * 370 });
    return true;
  }

  update(time: number, px: number, py: number) {
    for (const m of this.moving) {
      const n = Math.floor((time * (m.p.fps ?? 6)) / 1000 + m.seed) % m.p.frames!;
      const f = `${m.p.tex}${n}`;
      if (this.cute) {
        if (m.p.tex !== 'lamp') {
          const key = softTexture(this.scene, ATLAS, f);
          if (m.img.texture.key !== key) m.img.setTexture(key);
        }
      } else if (m.img.frame.name !== f) m.img.setFrame(f);
      m.glow?.setAlpha(0.26 + 0.07 * Math.sin(time * 0.006 + m.seed) + 0.03 * Math.sin(time * 0.019 + m.seed));
    }
    for (const q of this.people) {
      // 가까이 가면 이쪽을 본다 (줄 순서: 위 · 왼쪽 · 아래 · 오른쪽)
      const dx = px - q.img.x;
      const dy = py - q.img.y;
      let dir = 2;
      if (dx * dx + dy * dy < 46 * 46) dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 3) : dy < 0 ? 0 : 2;
      q.img.setFrame(q.row * 8 + dir * 2 + (Math.floor((time + q.seed) / 620) % 2));
    }
  }
}
