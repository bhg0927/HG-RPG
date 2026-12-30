import { isPass, OpenPass, PASS_KEYS, PassCute, preloadPass } from './lpcPass';
import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID, tileAt, type MapDef } from '../data/maps';
import type { Variant } from '../data/variants';
import { settings } from '../input/controls';
import { ICON_PX, ICON_SHEETS } from '../ui/icons';
import type { TownLook } from '../systems/services';
import { seededRng } from '../systems/loot';
import { DUNGEON_KEYS, DungeonDecor, preloadDungeon } from './lpcDungeon';
import { FOREST_KEYS, ForestDecor, isForest, preloadForest } from './lpcForest';
import { isMine, MINE_KEYS, MineDecor, preloadMine } from './lpcMine';
import { drawPoison, isSwamp, SwampDecor, swampMud, swampWater } from './lpcSwamp';
import { DeepDecor, isDeep, makeDeepTextures } from './lpcDeep';
import { isVolcano, makeVolcanoTextures, VolcanoDecor } from './lpcVolcano';
import { DYED, preloadRegionFiles } from './regionArt';
import { isCute, preloadCute, softSheet } from './cute';
import { freeOpenGround, OpenWorld } from './lpcOpen';
import { OpenCute } from './lpcOpenCute';
import { DenCute, OpenForestCute } from './lpcOpenForestCute';
import { DeepCute, makeCuteBraziers } from './lpcDeepCute';
import { DungeonCute } from './lpcDungeonCute';
import { cuteTownGround, cuteTownPlants } from './lpcTownCute';
import { OpenMine, OpenVolcano } from './lpcOpenCaves';
import { OpenForest, OpenSwamp } from './lpcOpenWoods';
import { LairCute, SwampCute } from './lpcSwampCute';
import { makeCuteFire, PeakCute, VolcanoCute } from './lpcVolcanoCute';
import { drawTownWalls, preloadTown, TOWN_KEYS, TownDecor } from './lpcTown';

/**
 * 새 그림 (LPC, 32×32). 지도에 art: 'lpc' 가 있으면 쓴다.
 * 게임 규칙(충돌·속도·판정)은 16px 칸 그대로이고, 그림만 0.5배로 얹는다.
 * 출처와 라이선스는 public/assets/lpc/CREDITS.md
 */
const SHEET_NAMES = ['grass', 'watergrass', 'dirt', 'treetop', 'trunk', 'rock', 'bridges', 'mountains', 'lava'] as const;
type SheetName = (typeof SHEET_NAMES)[number];
/** 그림 한 칸 (화면에는 절반 크기로) */
const PX = 32;
const K = TILE / PX;
/** 지도 밖으로 이어 그리는 칸 수 (버튼 뒤 여백에도 숲이 보이게) */
const PAD = { top: 3, bottom: 6 };

export function preloadLpc(scene: Phaser.Scene) {
  const url = (n: string) => `assets/lpc/${n}.png`;
  for (const n of SHEET_NAMES) scene.load.image(`lpc-src-${n}`, url(n));
  scene.load.spritesheet('lpc-knight-sword', url('knight-sword'), { frameWidth: 128, frameHeight: 128 });
  scene.load.spritesheet('lpc-knight-bare', url('knight-bare'), { frameWidth: 128, frameHeight: 128 });
  scene.load.spritesheet('lpc-goblin', url('goblin'), { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet('lpc-slime', url('slime'), { frameWidth: 64, frameHeight: 64 });
  preloadCute(scene);
  preloadTown(scene);
  preloadDungeon(scene);
  preloadForest(scene);
  preloadMine(scene);
  preloadPass(scene);
  // 바닥에 떨어진 것 (화면 아이콘과 같은 그림)
  for (const [key, url] of Object.entries(ICON_SHEETS)) scene.load.spritesheet(key, url, { frameWidth: ICON_PX, frameHeight: ICON_PX });
  // 몬스터 · 보스 · 용병은 파일만 받아 두고, 지역에 들어갈 때 펼친다
  preloadRegionFiles(scene);
}

/** 어느 지역에서나 쓰는 그림을 모두 불러왔는가 (하나라도 실패하면 예전 그림으로) */
export function lpcReady(scene: Phaser.Scene): boolean {
  return [...SHEET_NAMES.map((n) => `lpc-src-${n}`), 'lpc-knight-sword', 'lpc-knight-bare', 'lpc-goblin', 'lpc-slime', ...TOWN_KEYS, ...DUNGEON_KEYS, ...FOREST_KEYS, ...MINE_KEYS, ...PASS_KEYS].every((k) => scene.textures.exists(k));
}

const src = (scene: Phaser.Scene, n: SheetName) => scene.textures.get(`lpc-src-${n}`).getSourceImage() as HTMLImageElement;

function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, w, h)!;
  t.context.imageSmoothingEnabled = false;
  draw(t.context);
  t.refresh();
  return t;
}

/** 처음 한 번: 조각을 합쳐 나무·덤불·이정표 등을 만든다 */
export function makeLpcTextures(scene: Phaser.Scene) {
  if (!lpcReady(scene)) return;
  const top = src(scene, 'treetop');
  const trunk = src(scene, 'trunk');
  // 활엽수 2종, 침엽수 2종 (줄기 위에 잎을 얹음)
  const tree = (key: string, sx: number, sy: number, tx: number, trunkY: number, h = 112) =>
    canvasTex(scene, key, 96, 136, (g) => {
      g.drawImage(trunk, tx, 0, 96, 80, 0, trunkY, 96, 80);
      g.drawImage(top, sx, sy, 96, h, 0, 0, 96, h);
    });
  tree('lpc-tree0', 0, 0, 0, 54, 82);
  tree('lpc-tree1', 96, 0, 96, 54, 98);
  tree('lpc-tree2', 0, 98, 0, 56);
  tree('lpc-tree3', 96, 112, 96, 56);
  for (const berries of [true, false]) canvasTex(scene, berries ? 'lpc-bush' : 'lpc-shrub', 48, 46, (g) => {
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath();
    g.ellipse(24, 38, 21, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(top, 0, 0, 96, 82, 2, 2, 44, 38);
    if (berries) for (const [x, y] of [[13, 24], [22, 30], [31, 22], [35, 30], [18, 16]]) {
      g.fillStyle = '#7d1522';
      g.fillRect(x, y, 3, 3);
      g.fillStyle = '#ff5d5d';
      g.fillRect(x, y, 2, 2);
    }
  });
  canvasTex(scene, 'lpc-rock', 32, 32, (g) => g.drawImage(src(scene, 'rock'), 0, 0, 32, 32, 0, 0, 32, 32));
  canvasTex(scene, 'lpc-boulder', 32, 32, (g) => g.drawImage(src(scene, 'mountains'), 320, 224, 32, 32, 0, 0, 32, 32));
  canvasTex(scene, 'lpc-water', 32, 32, (g) => g.drawImage(src(scene, 'watergrass'), 0, 160, 32, 32, 0, 0, 32, 32));
  canvasTex(scene, 'lpc-wave', 32, 32, (g) => g.drawImage(src(scene, 'watergrass'), 64, 160, 32, 32, 0, 0, 32, 32));
  canvasTex(scene, 'lpc-wave-swamp', 32, 32, (g) => g.drawImage(swampWater(src(scene, 'watergrass')), 64, 160, 32, 32, 0, 0, 32, 32));
  canvasTex(scene, 'lpc-lava', 32, 32, (g) => g.drawImage(src(scene, 'lava'), 0, 160, 32, 32, 0, 0, 32, 32));
  canvasTex(scene, 'lpc-sign', 32, 36, (g) => {
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(9, 32, 15, 3);
    const box = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    box(13, 12, 6, 22, '#2b180d');
    box(14, 13, 4, 20, '#8a5a2e');
    box(14, 13, 1, 20, '#b9824a');
    box(2, 4, 28, 15, '#2b180d');
    box(3, 5, 26, 13, '#a06a36');
    box(3, 5, 26, 2, '#c99355');
    box(3, 11, 26, 1, '#7b4d26');
    box(3, 17, 26, 1, '#6a3f1e');
    box(7, 8, 14, 1, '#4d2d14');
    box(7, 14, 18, 1, '#4d2d14');
    box(5, 6, 1, 1, '#e8d2a8');
    box(26, 6, 1, 1, '#e8d2a8');
  });
  // 가시 함정: 구멍 뚫린 쇠판, 솟아오른 가시
  for (const up of [false, true]) canvasTex(scene, up ? 'lpc-spike-up' : 'lpc-spike-down', 32, 32, (g) => {
    const box = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    box(2, 2, 28, 28, '#17121a');
    box(3, 3, 26, 26, '#4a434c');
    box(3, 3, 26, 1, '#7d7480');
    box(3, 28, 26, 1, '#2c262f');
    for (const [x, y] of [[4, 4], [26, 4], [4, 26], [26, 26]]) box(x, y, 2, 2, '#a89aa0');
    for (const y of [10, 22]) for (const x of [9, 16, 23]) {
      box(x - 2, y - 2, 5, 5, '#0c080e');
      if (!up) {
        box(x, y - 1, 1, 2, '#9a96a4');
        continue;
      }
      for (let i = 0; i < 12; i++) {
        const w = 1 + Math.floor(i / 4);
        box(x - w, y - 10 + i, w * 2 + 1, 1, '#17121a');
        box(x - w + 1, y - 10 + i, Math.max(1, w * 2 - 1), 1, '#8d93a2');
        box(x - w + 1, y - 10 + i, 1, 1, '#eef2fa');
      }
      box(x, y - 11, 1, 2, '#ffffff');
    }
  });
  // 코볼트의 폭약: 둥근 쇠공과 타는 심지
  canvasTex(scene, 'lpc-bomb', 24, 28, (g) => {
    const ball = (r: number, x: number, y: number, c: string) => {
      g.fillStyle = c;
      for (let j = -r; j <= r; j++) {
        const w = Math.round(Math.sqrt(r * r - j * j));
        g.fillRect(x - w, y + j, w * 2, 1);
      }
    };
    ball(9, 11, 18, '#120e16');
    ball(8, 11, 18, '#38323e');
    ball(5, 9, 15, '#544c5c');
    ball(2, 7, 13, '#b8b0c0');
    g.fillStyle = '#120e16';
    g.fillRect(9, 6, 6, 4);
    g.fillStyle = '#8a6a40';
    for (const [x, y] of [[13, 6], [14, 5], [15, 4], [16, 3]]) g.fillRect(x, y, 2, 2);
    g.fillStyle = '#ff7a20';
    g.fillRect(16, 0, 5, 5);
    g.fillStyle = '#ffe890';
    g.fillRect(17, 1, 3, 3);
  });
  canvasTex(scene, 'lpc-shadow', 32, 14, (g) => {
    g.fillStyle = 'rgba(8,20,10,0.38)';
    g.beginPath();
    g.ellipse(16, 7, 15, 6, 0, 0, Math.PI * 2);
    g.fill();
  });
  canvasTex(scene, 'lpc-cloud', 256, 160, (g) => {
    for (const [x, y, r] of [[80, 85, 70], [150, 75, 72], [185, 95, 58], [120, 100, 56]]) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(6,20,36,0.55)');
      grad.addColorStop(1, 'rgba(6,20,36,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 160);
    }
  });
  // 숲: 나뭇잎 사이로 비스듬히 내리는 달빛, 낮게 깔린 안개
  canvasTex(scene, 'lpc-moonbeam', 120, 150, (g) => {
    g.transform(1, 0, -0.45, 1, 68, 0);
    for (const [x, w, a] of [[6, 12, 0.55], [22, 7, 0.35], [34, 14, 0.45]]) {
      const side = g.createLinearGradient(x - 3, 0, x + w + 3, 0);
      side.addColorStop(0, 'rgba(170,214,255,0)');
      side.addColorStop(0.5, `rgba(170,214,255,${a})`);
      side.addColorStop(1, 'rgba(170,214,255,0)');
      g.fillStyle = side;
      g.fillRect(x - 3, 0, w + 6, 150);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createLinearGradient(0, 0, 0, 150);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.35, 'rgba(0,0,0,0.9)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 120, 150);
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  canvasTex(scene, 'lpc-mist', 256, 120, (g) => {
    for (const [x, y, r] of [[70, 62, 56], [130, 56, 54], [190, 64, 54], [110, 72, 46]]) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(160,190,210,0.42)');
      grad.addColorStop(1, 'rgba(160,190,210,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 120);
    }
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  // 바닥에 남는 독 웅덩이 (지름에 맞춰 크기를 바꿔 쓴다)
  canvasTex(scene, 'lpc-pool', 64, 64, (g) => drawPoison(g, 32, 32, 28, 22, seededRng(7)));
  // 화면 전체에 얹는 빛: 왼쪽 위는 따뜻하게, 가장자리는 어둡게
  canvasTex(scene, 'hud-mood', 180, 320, (g) => {
    const sun = g.createRadialGradient(20, 10, 0, 20, 10, 260);
    sun.addColorStop(0, 'rgba(255,226,140,0.2)');
    sun.addColorStop(1, 'rgba(255,226,140,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, 180, 320);
    g.save();
    g.scale(1, 320 / 180);
    const edge = g.createRadialGradient(90, 86, 62, 90, 90, 132);
    edge.addColorStop(0, 'rgba(8,16,30,0)');
    edge.addColorStop(1, 'rgba(8,16,30,0.4)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 180, 180);
    g.restore();
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  // 숲: 가장자리만 푸르게 어둡다
  canvasTex(scene, 'hud-mood-forest', 180, 320, (g) => {
    g.scale(1, 320 / 180);
    const edge = g.createRadialGradient(90, 88, 56, 90, 90, 132);
    edge.addColorStop(0, 'rgba(4,14,30,0)');
    edge.addColorStop(1, 'rgba(4,14,30,0.55)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 180, 180);
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  // 늪: 안개가 따로 덮으므로 가장자리만 살짝 탁하게
  canvasTex(scene, 'hud-mood-swamp', 180, 320, (g) => {
    g.scale(1, 320 / 180);
    const edge = g.createRadialGradient(90, 88, 60, 90, 90, 132);
    edge.addColorStop(0, 'rgba(12,22,8,0)');
    edge.addColorStop(1, 'rgba(12,22,8,0.45)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 180, 180);
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  // 지하: 햇볕 없이 가장자리만 더 어둡게
  canvasTex(scene, 'hud-mood-dark', 180, 320, (g) => {
    g.scale(1, 320 / 180);
    const edge = g.createRadialGradient(90, 88, 48, 90, 90, 128);
    edge.addColorStop(0, 'rgba(6,4,18,0)');
    edge.addColorStop(1, 'rgba(6,4,18,0.66)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 180, 180);
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  // 화산: 가장자리가 벌겋게 어둡다
  canvasTex(scene, 'hud-mood-volcano', 180, 320, (g) => {
    g.scale(1, 320 / 180);
    const edge = g.createRadialGradient(90, 88, 56, 90, 90, 132);
    edge.addColorStop(0, 'rgba(40,8,4,0)');
    edge.addColorStop(1, 'rgba(40,8,4,0.55)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 180, 180);
  }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  makeDeepTextures((key, w, h, draw) => canvasTex(scene, key, w, h, draw));
  makeVolcanoTextures((key, w, h, draw) => canvasTex(scene, key, w, h, draw));
  makeCuteBraziers((key, w, h, draw) => canvasTex(scene, key, w, h, draw));
  makeCuteFire((key, w, h, draw) => canvasTex(scene, key, w, h, draw));
  goldSlimeSheet(scene);
  treasureGoblinSheet(scene);
}

/** 보물 고블린: 고블린 시트의 옷을 금빛으로 하고 등에 금화 자루를 멘다 */
function treasureGoblinSheet(scene: Phaser.Scene) {
  const img = scene.textures.get('lpc-goblin').getSourceImage() as HTMLImageElement;
  const F = 64;
  const sack = (g: CanvasRenderingContext2D, x: number, y: number) => {
    const blob = (r: number, c: string, dx = 0, dy = 0) => {
      g.fillStyle = c;
      for (let yy = -r; yy <= r; yy++) {
        const w = Math.round(Math.sqrt(r * r - yy * yy + r));
        g.fillRect(x + dx - w, y + dy + yy, w * 2, 1);
      }
    };
    blob(10, '#3a2410');
    blob(9, '#9a6a2c');
    blob(7, '#b98438', -1, -1);
    blob(3, '#d8a850', -3, -4);
    g.fillStyle = '#3a2410';
    g.fillRect(x - 4, y - 14, 8, 5);
    g.fillStyle = '#ffd54a';
    g.fillRect(x - 3, y - 13, 6, 3);
    g.fillStyle = '#fff2a8';
    g.fillRect(x - 2, y - 13, 2, 1);
    g.fillStyle = '#ffd54a'; // 자루에 그린 금화
    g.fillRect(x - 2, y - 1, 5, 5);
    g.fillStyle = '#7a4a10';
    g.fillRect(x, y, 1, 3);
  };
  const t = canvasTex(scene, 'lpc-goblin-treasure', img.width, img.height, (g) => {
    g.imageSmoothingEnabled = false;
    for (let r = 0; r < Math.floor(img.height / F); r++) {
      for (let c = 0; c < 7; c++) {
        const x = c * F;
        const y = r * F;
        g.save();
        g.beginPath();
        g.rect(x, y, F, F);
        g.clip();
        const body = () => g.drawImage(img, x, y, F, F, x, y, F, F);
        const dir = r % 4; // 위 · 왼쪽 · 아래 · 오른쪽
        const bob = c % 2;
        if (r >= 8) body(); // 쓰러질 땐 자루가 터져 없다
        else if (dir === 0) {
          body();
          sack(g, x + 32, y + 41 + bob);
        } else {
          sack(g, x + (dir === 1 ? 43 : dir === 3 ? 21 : 43), y + (dir === 2 ? 34 : 39) + bob);
          body();
        }
        g.restore();
      }
    }
  });
  for (let r = 0; r < Math.floor(img.height / F); r++) for (let c = 0; c < 7; c++) t.add(r * 7 + c, 0, c * F, r * F, F, F);
}

/** 초록 슬라임 시트를 금빛으로 */
function goldSlimeSheet(scene: Phaser.Scene) {
  const img = scene.textures.get('lpc-slime').getSourceImage() as HTMLImageElement;
  const t = canvasTex(scene, 'lpc-slime-gold', img.width, img.height, (g) => {
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height);
    for (let i = 0; i < d.data.length; i += 4) {
      if (!d.data[i + 3]) continue;
      const l = Math.min(1, (Math.max(d.data[i], d.data[i + 1], d.data[i + 2]) / 255) * 1.35);
      d.data[i] = Math.round(255 * Math.min(1, l * 1.15));
      d.data[i + 1] = Math.round(225 * l * l + 20 * l);
      d.data[i + 2] = Math.round(120 * l * l * l);
    }
    g.putImageData(d, 0, 0);
  });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) t.add(r * 8 + c, 0, c * 64, r * 64, 64, 64);
}

// ---------------------------------------------------------------------------
// 움직이는 겉모습
// ---------------------------------------------------------------------------

/** 방향 줄 순서: 위 · 왼쪽 · 아래 · 오른쪽 */
type Dir = 0 | 1 | 2 | 3;

interface Clip {
  /** 첫 줄 (방향이 있으면 + 방향) */
  row: number;
  from: number;
  n: number;
  fps: number;
  /** 울부짖는 동작을 넘기는 빠르기 (없으면 빨리 들고 오래 버틴다) */
  pace?: number;
}

interface SkinDef {
  tex: string;
  cols: number;
  /** 한 칸에서 발끝·몸 가운데 높이 (px) */
  foot: number;
  mid: number;
  /** 머리 위까지 높이 (게임 단위) */
  head: number;
  shadow: number;
  walk: Clip;
  idle: Clip;
  attack: Clip;
  die?: Clip;
  /** 쓰러지는 그림이 방향마다 있다 */
  dieByDir?: boolean;
  /** 잠들 때는 쓰러지는 동작의 이만큼만 (히드라는 다 가라앉지 않고 고개만 떨군다) */
  rest?: number;
  run?: Clip;
  howl?: Clip;
  /** 옆모습이 칸 가운데에서 벗어난 만큼 (px). 왼쪽 그림은 오른쪽으로, 오른쪽 그림은 왼쪽으로 치우쳐 있다 */
  side?: number;
  /** 원래 크기의 몇 배로 그리나 */
  zoom?: number;
  /** 새 그림 풍으로 만든 것이라 다듬지 않는다 */
  crisp?: boolean;
}

// 공격 줄: 일어섬, 치켜듦 둘, 내리찍음 둘
const BEAR_SKIN = { tex: 'lpc-bear', cols: 10, crisp: true, zoom: 0.8, foot: 136, mid: 96, head: 39, shadow: 2.2, walk: { row: 0, from: 0, n: 5, fps: 7 }, run: { row: 4, from: 5, n: 5, fps: 13 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 0, from: 5, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 5, fps: 9 }, dieByDir: true } as const;
const SKINS = {
  knight: { tex: 'lpc-knight-sword', cols: 9, foot: 94, mid: 72, head: 25, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 13 }, idle: { row: 8, from: 0, n: 2, fps: 2 }, attack: { row: 4, from: 1, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 6, fps: 10 } },
  goblin: { tex: 'lpc-goblin', cols: 7, foot: 60, mid: 38, head: 23, shadow: 0.95, walk: { row: 0, from: 0, n: 7, fps: 11 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 5, fps: 0 }, die: { row: 8, from: 0, n: 5, fps: 12 } },
  chief: { tex: 'lpc-chief', cols: 9, foot: 141, mid: 108, head: 46, shadow: 1.9, walk: { row: 0, from: 1, n: 8, fps: 10 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 6, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 8 } },
  slinger: { tex: 'lpc-slinger', cols: 13, foot: 62, mid: 42, head: 25, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 11 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 1, n: 12, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 12 } },
  wolf: { tex: 'lpc-wolf', cols: 5, foot: 64, mid: 52, head: 18, shadow: 1.35, walk: { row: 0, from: 0, n: 5, fps: 9 }, run: { row: 4, from: 0, n: 5, fps: 14 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 5, fps: 12 }, dieByDir: true, howl: { row: 16, from: 0, n: 5, fps: 0 } },
  bigwolf: { tex: 'lpc-bigwolf', cols: 5, foot: 96, mid: 78, head: 27, shadow: 2.1, walk: { row: 0, from: 0, n: 5, fps: 9 }, run: { row: 4, from: 0, n: 5, fps: 16 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 5, fps: 7 }, dieByDir: true, howl: { row: 16, from: 0, n: 5, fps: 0 } },
  'merc-archer': { tex: 'lpc-merc-archer', cols: 13, foot: 78, mid: 57, head: 25, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 3, n: 10, fps: 0 } },
  'merc-warden': { tex: 'lpc-merc-warden', cols: 9, foot: 78, mid: 57, head: 25, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 6, fps: 0 } },
  'merc-healer': { tex: 'lpc-merc-healer', cols: 9, foot: 78, mid: 57, head: 25, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 8, fps: 0 } },
  'merc-mage': { tex: 'lpc-merc-mage', cols: 9, foot: 78, mid: 57, head: 29, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 8, fps: 0 } },
  'merc-lancer': { tex: 'lpc-merc-lancer', cols: 6, crisp: true, foot: 84, mid: 66, head: 23, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 12 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 } },
  skeleton: { tex: 'lpc-skeleton', cols: 9, foot: 94, mid: 72, head: 26, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 11 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 6, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 12 } },
  kobold: { tex: 'lpc-kobold', cols: 9, foot: 94, mid: 76, head: 23, shadow: 0.9, walk: { row: 0, from: 1, n: 8, fps: 14 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 6, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 13 } },
  golem: { tex: 'lpc-golem', cols: 7, foot: 135, mid: 96, head: 46, shadow: 2.2, walk: { row: 0, from: 1, n: 6, fps: 7 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 6 } },
  toad: { tex: 'lpc-toad', cols: 6, foot: 117, mid: 98, head: 21, shadow: 1.1, walk: { row: 0, from: 0, n: 6, fps: 9 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 0, from: 1, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 6, fps: 12 } },
  witch: { tex: 'lpc-witch', cols: 9, foot: 94, mid: 72, head: 31, shadow: 1, walk: { row: 0, from: 1, n: 8, fps: 11 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 8, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 11 } },
  // 공격 줄: 0 젖히기, 1~3 머리별 물기, 4 독 모으기, 5 뱉기, 6~7 머리가 땅에 박힘
  hydra: { tex: 'lpc-hydra', cols: 14, foot: 164, mid: 120, head: 66, shadow: 3, walk: { row: 0, from: 0, n: 6, fps: 8 }, idle: { row: 0, from: 0, n: 6, fps: 5 }, attack: { row: 0, from: 6, n: 8, fps: 0 }, die: { row: 4, from: 0, n: 6, fps: 6 } },
  bat: { tex: 'lpc-bat', cols: 7, foot: 75, mid: 44, head: 24, shadow: 0.95, walk: { row: 0, from: 1, n: 4, fps: 14 }, idle: { row: 0, from: 1, n: 4, fps: 12 }, attack: { row: 0, from: 5, n: 2, fps: 0 }, die: { row: 2, from: 0, n: 1, fps: 3 } },
  spirit: { tex: 'lpc-spirit', cols: 8, foot: 72, mid: 46, head: 30, shadow: 0.8, walk: { row: 0, from: 0, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 8, fps: 10 }, attack: { row: 4, from: 0, n: 6, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 12 } },
  // 늘 날갯짓하며 떠 있다 (foot 을 그림의 발보다 아래에 두어 그림자와 떨어지게)
  drake: { tex: 'lpc-drake', cols: 8, foot: 76, mid: 48, head: 27, shadow: 1.3, walk: { row: 0, from: 0, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 8, fps: 9 }, attack: { row: 4, from: 1, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 11 } },
  // 골렘 그림을 두 배로 다듬은 것 (위쪽 빈 줄은 잘라 냈다)
  giant: { tex: 'lpc-giant', cols: 7, side: 28, foot: 210, mid: 132, head: 90, shadow: 4.2, walk: { row: 0, from: 1, n: 6, fps: 5 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 4 } },
  crystalgiant: { tex: 'lpc-crystalgiant', cols: 7, side: 28, foot: 210, mid: 132, head: 90, shadow: 4.2, walk: { row: 0, from: 1, n: 6, fps: 5 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 4 } },
  lavagiant: { tex: 'lpc-lavagiant', cols: 7, side: 28, foot: 210, mid: 132, head: 90, shadow: 4.2, walk: { row: 0, from: 1, n: 6, fps: 5 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 4 } },
  moonwolf: { tex: 'lpc-moonwolf', cols: 10, foot: 192, mid: 156, head: 54, shadow: 4.2, walk: { row: 0, from: 0, n: 5, fps: 7 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 0, from: 5, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 5, fps: 5 }, dieByDir: true, howl: { row: 4, from: 5, n: 5, fps: 0 } },
  mirehydra: { tex: 'lpc-mirehydra', cols: 14, foot: 164, mid: 120, head: 66, shadow: 4, walk: { row: 0, from: 0, n: 6, fps: 6 }, idle: { row: 0, from: 0, n: 6, fps: 4 }, attack: { row: 0, from: 6, n: 8, fps: 0 }, die: { row: 4, from: 0, n: 6, fps: 5 }, rest: 4 },
  bear: BEAR_SKIN,
  oldbear: { ...BEAR_SKIN, tex: 'lpc-oldbear' }, // 늙은 외눈 곰 (변종 oldbear 의 sheet)
  // 공격 줄: 웅크림 둘, 뛰어듦 둘, 내려섬 (Fox 가 한 장면씩 고른다). 서 있을 때는 꼬리를 흔든다
  fox: { tex: 'lpc-fox', cols: 10, crisp: true, foot: 88, mid: 68, head: 30, shadow: 1.2, walk: { row: 0, from: 0, n: 5, fps: 13 }, idle: { row: 4, from: 5, n: 5, fps: 6 }, attack: { row: 0, from: 5, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 5, fps: 13 }, dieByDir: true },
  // 울부짖는 줄: 구르기. 받아치는 자세 · 찌르기는 공격 줄의 한 장면에 멈춘다 (Vice.ts)
  vice: { tex: 'lpc-vice', cols: 10, crisp: true, zoom: 0.75, foot: 220, mid: 160, head: 60, shadow: 1.6, walk: { row: 0, from: 0, n: 5, fps: 8 }, idle: { row: 0, from: 4, n: 2, fps: 2 }, attack: { row: 0, from: 5, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 5, fps: 5 }, dieByDir: true, howl: { row: 4, from: 5, n: 5, fps: 0, pace: 1 } },
  // 발 없이 떠 있다
  nameless: { tex: 'lpc-nameless', cols: 8, crisp: true, zoom: 0.9, foot: 186, mid: 120, head: 14, shadow: 2.6, walk: { row: 0, from: 0, n: 8, fps: 8 }, idle: { row: 0, from: 0, n: 8, fps: 6 }, attack: { row: 4, from: 0, n: 8, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 3 }, dieByDir: true },
  // 울부짖는 줄: 앞발을 들어 구르기 (섬, 들기, 높이, 내려찍기, 섬)
  stag: { tex: 'lpc-stag', cols: 10, crisp: true, foot: 252, mid: 184, head: 112, shadow: 3, walk: { row: 0, from: 0, n: 5, fps: 7 }, run: { row: 0, from: 7, n: 2, fps: 9 }, idle: { row: 0, from: 4, n: 1, fps: 1 }, attack: { row: 0, from: 5, n: 4, fps: 0 }, die: { row: 4, from: 0, n: 5, fps: 5 }, dieByDir: true, howl: { row: 4, from: 5, n: 5, fps: 0, pace: 1 } },
  dragon: { tex: 'lpc-dragon', cols: 8, foot: 144, mid: 100, head: 54, shadow: 3, walk: { row: 0, from: 0, n: 8, fps: 10 }, idle: { row: 0, from: 0, n: 8, fps: 8 }, attack: { row: 4, from: 0, n: 8, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 5 } },
  treasuregob: { tex: 'lpc-goblin-treasure', cols: 7, foot: 60, mid: 38, head: 23, shadow: 1.1, walk: { row: 0, from: 0, n: 7, fps: 15 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 5, fps: 0 }, die: { row: 8, from: 0, n: 5, fps: 12 } },
  slime: { tex: 'lpc-slime', cols: 8, foot: 45, mid: 34, head: 13, shadow: 0.95, walk: { row: 0, from: 0, n: 3, fps: 8 }, idle: { row: 0, from: 0, n: 3, fps: 4 }, attack: { row: 0, from: 3, n: 3, fps: 0 } },
  goldslime: { tex: 'lpc-slime-gold', cols: 8, foot: 45, mid: 34, head: 13, shadow: 0.95, walk: { row: 0, from: 0, n: 3, fps: 9 }, idle: { row: 0, from: 0, n: 3, fps: 5 }, attack: { row: 0, from: 3, n: 3, fps: 0 } },
  // 새 그림 (Cute Fantasy). 이름은 'cute-' + 예전 이름
  'cute-knight': { tex: 'cute-hero', cols: 6, foot: 46, mid: 30, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 12 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 8 } },
  'cute-goblin': { tex: 'cute-goblin', cols: 6, foot: 46, mid: 30, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 11 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 11 } },
  'cute-goblinelite': { tex: 'cute-goblinelite', cols: 6, foot: 46, mid: 30, head: 23, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 11 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 11 } },
  'cute-slinger': { tex: 'cute-slinger', cols: 6, foot: 46, mid: 30, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 11 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 11 } },
  'cute-chief': { tex: 'cute-chief', cols: 6, foot: 140, mid: 108, head: 42, shadow: 1.7, walk: { row: 0, from: 0, n: 6, fps: 9 }, idle: { row: 4, from: 0, n: 6, fps: 5 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 6 } },
  'cute-wolf': { tex: 'cute-wolf', cols: 5, foot: 76, mid: 62, head: 23, shadow: 1.35, walk: { row: 0, from: 0, n: 5, fps: 9 }, run: { row: 4, from: 0, n: 5, fps: 14 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 5, fps: 12 }, dieByDir: true, howl: { row: 16, from: 0, n: 5, fps: 0 } },
  'cute-bigwolf': { tex: 'cute-bigwolf', cols: 5, foot: 172, mid: 142, head: 46, shadow: 2.4, walk: { row: 0, from: 0, n: 5, fps: 9 }, run: { row: 4, from: 0, n: 5, fps: 16 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 5, fps: 7 }, dieByDir: true, howl: { row: 16, from: 0, n: 5, fps: 0 } },
  'cute-golem': { tex: 'cute-golem', cols: 7, foot: 132, mid: 96, head: 46, shadow: 2.4, walk: { row: 0, from: 1, n: 6, fps: 7 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 6 } },
  'cute-toad': { tex: 'cute-toad', cols: 6, foot: 84, mid: 66, head: 20, shadow: 1.2, walk: { row: 0, from: 0, n: 6, fps: 9 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 0, from: 1, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 6, fps: 12 } },
  'cute-witch': { tex: 'cute-witch', cols: 6, foot: 74, mid: 56, head: 30, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 10 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 10 } },
  'cute-hydra': { tex: 'cute-hydra', cols: 14, foot: 176, mid: 132, head: 70, shadow: 3, walk: { row: 0, from: 0, n: 6, fps: 8 }, idle: { row: 0, from: 0, n: 6, fps: 5 }, attack: { row: 0, from: 6, n: 8, fps: 0 }, die: { row: 4, from: 0, n: 6, fps: 6 } },
  'cute-mirehydra': { tex: 'cute-mirehydra', cols: 14, foot: 176, mid: 132, head: 70, shadow: 4, walk: { row: 0, from: 0, n: 6, fps: 6 }, idle: { row: 0, from: 0, n: 6, fps: 4 }, attack: { row: 0, from: 6, n: 8, fps: 0 }, die: { row: 4, from: 0, n: 6, fps: 5 }, rest: 4 },
  'cute-spirit': { tex: 'cute-spirit', cols: 8, foot: 68, mid: 40, head: 34, shadow: 0.8, walk: { row: 0, from: 0, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 8, fps: 10 }, attack: { row: 4, from: 0, n: 6, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 12 } },
  'cute-drake': { tex: 'cute-drake', cols: 8, foot: 108, mid: 78, head: 40, shadow: 1.3, walk: { row: 0, from: 0, n: 8, fps: 12 }, idle: { row: 0, from: 0, n: 8, fps: 9 }, attack: { row: 4, from: 1, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 11 } },
  'cute-dragon': { tex: 'cute-dragon', cols: 8, foot: 268, mid: 205, head: 88, shadow: 3, walk: { row: 0, from: 0, n: 8, fps: 10 }, idle: { row: 0, from: 0, n: 8, fps: 8 }, attack: { row: 4, from: 0, n: 8, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 5 } },
  'cute-lavagiant': { tex: 'cute-lavagiant', cols: 7, foot: 260, mid: 184, head: 90, shadow: 4.2, walk: { row: 0, from: 1, n: 6, fps: 5 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 4 } },
  'cute-giant': { tex: 'cute-giant', cols: 7, foot: 260, mid: 184, head: 90, shadow: 4.2, walk: { row: 0, from: 1, n: 6, fps: 5 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 4 } },
  'cute-crystalgiant': { tex: 'cute-crystalgiant', cols: 7, foot: 260, mid: 184, head: 90, shadow: 4.2, walk: { row: 0, from: 1, n: 6, fps: 5 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 4, from: 0, n: 7, fps: 0 }, die: { row: 8, from: 0, n: 6, fps: 4 } },
  'cute-moonwolf': { tex: 'cute-moonwolf', cols: 10, foot: 252, mid: 205, head: 63, shadow: 3.8, walk: { row: 0, from: 0, n: 5, fps: 7 }, idle: { row: 0, from: 0, n: 1, fps: 1 }, attack: { row: 0, from: 5, n: 5, fps: 0 }, die: { row: 4, from: 0, n: 5, fps: 5 }, dieByDir: true, howl: { row: 4, from: 5, n: 5, fps: 0 } },
  'cute-merc-archer': { tex: 'cute-merc-archer', cols: 6, foot: 74, mid: 56, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 12 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 } },
  'cute-merc-warden': { tex: 'cute-merc-warden', cols: 6, foot: 74, mid: 56, head: 22, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 12 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 } },
  'cute-merc-healer': { tex: 'cute-merc-healer', cols: 6, foot: 74, mid: 56, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 12 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 } },
  'cute-merc-mage': { tex: 'cute-merc-mage', cols: 6, foot: 74, mid: 56, head: 30, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 12 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 } },
  'cute-bat': { tex: 'cute-bat', cols: 6, foot: 76, mid: 46, head: 26, shadow: 0.95, walk: { row: 0, from: 0, n: 4, fps: 13 }, idle: { row: 0, from: 0, n: 4, fps: 11 }, attack: { row: 0, from: 4, n: 2, fps: 0 }, die: { row: 4, from: 0, n: 1, fps: 3 } },
  'cute-skeleton': { tex: 'cute-skeleton', cols: 6, foot: 58, mid: 42, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 11 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 11 } },
  'cute-kobold': { tex: 'cute-kobold', cols: 6, foot: 58, mid: 42, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 14 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 11 } },
  'cute-treasuregob': { tex: 'cute-treasuregob', cols: 6, foot: 46, mid: 30, head: 21, shadow: 0.9, walk: { row: 0, from: 0, n: 6, fps: 15 }, idle: { row: 4, from: 0, n: 6, fps: 6 }, attack: { row: 8, from: 0, n: 5, fps: 0 }, die: { row: 12, from: 0, n: 4, fps: 11 } },
  'cute-slime': { tex: 'cute-slime', cols: 8, foot: 84, mid: 68, head: 16, shadow: 0.95, walk: { row: 0, from: 0, n: 4, fps: 8 }, idle: { row: 0, from: 0, n: 4, fps: 5 }, attack: { row: 4, from: 0, n: 8, fps: 0 }, die: { row: 8, from: 0, n: 8, fps: 14 } },
  'cute-goldslime': { tex: 'cute-goldslime', cols: 8, foot: 84, mid: 68, head: 16, shadow: 0.95, walk: { row: 0, from: 0, n: 4, fps: 9 }, idle: { row: 0, from: 0, n: 4, fps: 6 }, attack: { row: 4, from: 0, n: 8, fps: 0 }, die: { row: 8, from: 0, n: 8, fps: 14 } },
  'cute-chicken': { tex: 'cute-chicken', cols: 2, foot: 44, mid: 32, head: 13, shadow: 0.65, walk: { row: 0, from: 0, n: 2, fps: 9 }, idle: { row: 4, from: 0, n: 2, fps: 3 }, attack: { row: 0, from: 0, n: 2, fps: 0 } },
  'cute-pig': { tex: 'cute-pig', cols: 2, foot: 44, mid: 32, head: 14, shadow: 1.05, walk: { row: 0, from: 0, n: 2, fps: 8 }, idle: { row: 4, from: 0, n: 2, fps: 2.5 }, attack: { row: 0, from: 0, n: 2, fps: 0 } },
} as const satisfies Record<string, SkinDef>;

/** 새 그림에서 이 겉모습의 이름 (없으면 예전 이름 그대로) */
function lookName(scene: Phaser.Scene, name: string): string {
  const map = (scene as unknown as { map?: MapDef }).map;
  return isCute(map) && `cute-${name}` in SKINS ? `cute-${name}` : name;
}

/** 이 지도에서 그 몬스터가 쓰는 그림 (변종 색을 미리 만들 때) */
export function sheetOf(scene: Phaser.Scene, kind: string): string {
  const name = lookName(scene, kind);
  const def: SkinDef | null = name in SKINS ? SKINS[name as keyof typeof SKINS] : null;
  const tex = def?.tex ?? `lpc-${kind}`;
  return isCute((scene as unknown as { map?: MapDef }).map) && !name.startsWith('cute-') && !def?.crisp ? softSheet(scene, tex) : tex;
}

export function dirOf(angle: number): Dir {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (Math.abs(c) >= Math.abs(s) * 0.95) return c < 0 ? 1 : 3;
  return s < 0 ? 0 : 2;
}

/** 변종 색 그림을 만든다. 색마다 한 번만. 싸우는 중에 멈칫하지 않게 지도에 들어올 때 미리 부른다 */
export function dyeSheet(scene: Phaser.Scene, tex: string, name: string, v: Pick<Variant, 'color' | 'whole'>): string {
  const key = `${DYED}${tex}-${name}`;
  const { textures } = scene;
  if (textures.exists(key) || !textures.exists(tex)) return textures.exists(key) ? key : tex;
  const [hue, sat, light] = v.color;
  const from = textures.get(tex);
  const img = from.getSourceImage() as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height);
  const d = px.data;
  if (v.whole) {
    // 온몸: 밝기는 그대로 두고 색만 (밝기 256단계를 미리 셈해 둔다). 원래 색을 조금 남겨 밋밋하지 않게
    const lut = Array.from({ length: 256 }, (_, i) => Phaser.Display.Color.HSLToColor(hue / 360, sat, Math.min(0.96, (i / 255) * light)));
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const o = lut[(Math.max(d[i], d[i + 1], d[i + 2]) + Math.min(d[i], d[i + 1], d[i + 2])) >> 1];
      d[i] = d[i] * 0.22 + o.red * 0.78;
      d[i + 1] = d[i + 1] * 0.22 + o.green * 0.78;
      d[i + 2] = d[i + 2] * 0.22 + o.blue * 0.78;
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const [r, gr, b] = [d[i], d[i + 1], d[i + 2]];
      if (gr <= r + 6 || gr <= b) continue; // 초록만
      const max = gr / 255;
      const min = Math.min(r, b) / 255;
      const l = (max + min) / 2;
      const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
      const o = Phaser.Display.Color.HSLToColor(hue / 360, Math.min(1, s * sat), Math.min(0.96, l * light));
      d[i] = o.red;
      d[i + 1] = o.green;
      d[i + 2] = o.blue;
    }
  }
  g.putImageData(px, 0, 0);
  const f = from.get(0);
  textures.addSpriteSheet(key, c as unknown as HTMLImageElement, { frameWidth: f.width, frameHeight: f.height });
  return key;
}

/**
 * 판정용 스프라이트(host)는 숨기고, 그 위치·색·크기를 따라가는 그림.
 * 그래서 이동·공격 코드는 그대로 두고 겉모습만 바꿀 수 있다.
 */
export class LpcSkin extends Phaser.GameObjects.Sprite {
  private def: SkinDef;
  private dir: Dir = 2;
  private atkFrom = 0;
  private atkMs = 0;
  private spinning = false;
  /** 공격 동작에서 실제로 때리는 순간 (null 이면 동작을 고르게 나눈다) */
  private hitAt: number | null = null;
  /** 휘두르는 방향 (시계 방향인가) · 도는 바퀴 수 */
  private cw = true;
  private turns = 2;
  /** 뛰어오르기 · 밀리기: 그림만 움직이고 판정 자리는 그대로 */
  private hopFrom = -1e9;
  private hopMs = 1;
  private hopH = 0;
  private nudgeFrom = -1e9;
  private nudgeMs = 1;
  private nudgeBy = { x: 0, y: 0 };
  /** 지금 그림이 판정 자리에서 벗어난 만큼 (손에 든 무기도 함께 옮긴다) */
  readonly shift = { x: 0, y: 0 };
  private howling = false;
  /** 걷기 대신 달리기 (달리는 그림이 있을 때) */
  running = false;
  private phase = Math.random() * 1000;
  private down = false;
  /** 공격 동작의 한 장면에 멈춰 있기 (null 이면 평소대로) */
  pose: number | null = null;
  /** 쓰러지는 동작의 한 장면에 멈춰 있기 (거인이 무릎을 꿇음) */
  slump: number | null = null;
  /** 땅속으로 가라앉은 정도 (0 = 다 보임, 1 = 완전히 잠김) */
  sunk = 0;
  /** 무너져 누워 있기 (해골 병사) */
  private lying: { from: number; ms: number; rise: boolean } | null = null;

  constructor(private readonly host: Phaser.GameObjects.Sprite, name: keyof typeof SKINS) {
    super(host.scene, host.x, host.y, SKINS[name].tex);
    this.def = SKINS[name];
    host.scene.add.existing(this);
    host.setVisible(false);
  }

  static for(host: Phaser.GameObjects.Sprite, texture: string): LpcSkin | null {
    const map = (host.scene as unknown as { map?: MapDef }).map;
    if (map?.art !== 'lpc' || !(texture in SKINS) || !lpcReady(host.scene)) return null;
    const name = lookName(host.scene, texture) as keyof typeof SKINS;
    if (!host.scene.textures.exists(SKINS[name].tex)) return null; // 이 그림만 못 받았으면 예전 그림으로
    const skin = new LpcSkin(host, name);
    if (isCute(map) && !name.startsWith('cute-') && !skin.def.crisp) skin.soft();
    return skin;
  }

  /** 새 그림 지역에 나온 예전 그림: 다듬은 것으로 */
  private soft() {
    this.def = { ...this.def, tex: softSheet(this.scene, this.def.tex) };
    this.setTexture(this.def.tex, 0);
  }

  get headRoom() {
    return this.def.head * this.host.scaleY;
  }
  get shadowScale() {
    return this.def.shadow;
  }

  /**
   * 공격 동작을 ms 동안 한 번.
   * hitAt 을 주면 그 순간에 칼이 지나가도록 맞추고, 남은 시간은 휘두른 자세로 버틴다. cw 는 휘두르는 방향
   */
  attack(ms: number, angle: number, o: { hitAt?: number; cw?: boolean } = {}) {
    this.hitAt = o.hitAt ?? null;
    const dir = dirOf(angle);
    // 그림은 왼쪽 · 위를 볼 때 시계 방향, 오른쪽 · 아래를 볼 때 반대 방향으로 벤다
    this.cw = o.cw === undefined || o.cw === (dir === 0 || dir === 1);
    this.dir = dirOf(angle);
    this.atkFrom = this.scene.time.now;
    this.atkMs = ms;
    this.spinning = false;
    this.howling = false;
  }

  /** 고개를 들어 울부짖는다 (옆모습이 잘 보이므로 왼쪽이나 오른쪽을 본다) */
  howl(ms: number, angle: number, from = this.scene.time.now) {
    this.attack(ms, Math.cos(angle) < 0 ? Math.PI : 0);
    this.atkFrom = from;
    this.howling = true;
  }

  /** 달려간 자리에 남는 그림자 */
  ghost(tint: number) {
    const g = this.scene.add.image(this.x, this.y, this.texture.key, this.frame.name).setOrigin(this.originX, this.originY).setScale(this.scaleX, this.scaleY).setAlpha(0.35).setTint(tint).setDepth(this.depth - 1);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
  }

  /** 그 자리에서 돌아본다 */
  face(angle: number) {
    this.dir = dirOf(angle);
  }

  /** 제자리에서 뛰어올랐다가 내려선다 (h = 높이) */
  hop(h: number, ms: number) {
    this.hopFrom = this.scene.time.now;
    this.hopMs = ms;
    this.hopH = h;
  }

  /** 순간 밀렸다가 돌아온다 (쏠 때의 반동, 지르기 전의 웅크림) */
  nudge(x: number, y: number, ms: number) {
    this.nudgeFrom = this.scene.time.now;
    this.nudgeMs = ms;
    this.nudgeBy = { x, y };
  }

  /** 돌며 베기 */
  spin(ms: number, o: { cw?: boolean; turns?: number } = {}) {
    this.cw = o.cw ?? true;
    this.turns = o.turns ?? 2;
    this.atkFrom = this.scene.time.now;
    this.atkMs = ms;
    this.howling = false;
    this.spinning = true;
  }

  /** 무너져 내려 그대로 누워 있는다. rise 면 거꾸로 일어난다 */
  lie(ms: number, rise = false) {
    this.atkMs = 0;
    this.lying = { from: this.scene.time.now, ms, rise };
  }

  cancel() {
    this.atkMs = 0;
  }

  useTexture(tex: string) {
    if (this.texture.key !== tex) this.setTexture(tex, this.frame.name);
  }

  /** 다른 몬스터의 모습으로 (새 그림에만 있는 닭 · 돼지) */
  dress(look: string) {
    const name = `cute-${look}`;
    if (!(name in SKINS)) return;
    this.def = SKINS[name as keyof typeof SKINS];
    this.setTexture(this.def.tex, 0);
  }

  /** 따로 그린 변종의 그림으로. 그림을 못 받았으면 거짓 */
  wear(sheet: string): boolean {
    const def: SkinDef | null = sheet in SKINS ? SKINS[sheet as keyof typeof SKINS] : null;
    if (!def || !this.scene.textures.exists(def.tex)) return false;
    this.def = def;
    this.setTexture(def.tex, 0);
    return true;
  }

  /** 주인공: 칼을 든 그림 · 빈손 그림 */
  wield(sword: boolean) {
    const base = this.def.tex.startsWith('cute-') ? ['cute-hero', 'cute-hero-bare'] : ['lpc-knight-sword', 'lpc-knight-bare'];
    this.useTexture(base[sword ? 0 : 1]);
  }

  /** 다른 색으로 바꾼 그림을 입는다 (변종) */
  recolor(name: string, v: Pick<Variant, 'color' | 'whole'>) {
    this.useTexture(dyeSheet(this.scene, this.def.tex, name, v));
  }

  private show(c: Clip, i: number, dir = this.dir as number) {
    this.setFrame((c.row + dir) * this.def.cols + c.from + i);
  }

  /** 매 프레임. angle = 바라볼 방향 (null 이면 그대로) */
  sync(time: number, moving: boolean, angle: number | null, tilt = false) {
    if (this.down) return;
    const h = this.host;
    const d = this.def;
    const t = time - this.atkFrom;
    if (this.lying && d.die && time - this.lying.from >= this.lying.ms && this.lying.rise) this.lying = null;
    if (this.lying && d.die) {
      const n = d.rest ?? d.die.n;
      const i = Math.min(n - 1, Math.floor(((time - this.lying.from) / this.lying.ms) * n));
      this.show(d.die, this.lying.rise ? n - 1 - i : i, d.dieByDir ? this.dir : 0);
    } else if (this.slump !== null && d.die) {
      this.show(d.die, this.slump, d.dieByDir ? this.dir : 0);
    } else if (this.pose !== null) {
      this.show(d.attack, this.pose);
    } else if (this.atkMs > 0 && t < this.atkMs) {
      const p = t / this.atkMs;
      if (this.spinning) {
        const order: Dir[] = [2, 1, 0, 3];
        const q = Math.floor(p * 4 * this.turns) % 4;
        this.dir = order[this.cw ? q : 3 - q];
        this.show(d.attack, 2 + (Math.floor(p * 8 * this.turns) % 2));
      } else if (this.hitAt !== null) {
        // 웅크림(앞의 두 장) → 때리는 순간 베기(다음 두 장) → 마지막 장으로 버티기
        const cut = 2;
        const k = t - this.hitAt;
        const i = k < 0 ? Math.min(cut - 1, Math.floor((t / this.hitAt) * cut)) : Math.min(d.attack.n - 1, cut + Math.floor(k / 45));
        this.show(d.attack, k >= 0 && !this.cw ? d.attack.n - 1 + cut - i : i);
      } else {
        const c = this.howling && d.howl ? d.howl : d.attack;
        // 울부짖을 때는 고개를 빨리 들고 오래 버틴다
        this.show(c, Math.min(c.n - 1, Math.floor(p * c.n * (this.howling ? (c.pace ?? 2.2) : 1))));
      }
    } else {
      if (angle !== null) this.dir = dirOf(angle);
      const c = moving ? (this.running && d.run ? d.run : d.walk) : d.idle;
      this.show(c, Math.floor(((time + this.phase) * c.fps) / 1000) % c.n);
    }
    this.place(tilt ? h.angle : 0);
    this.setAlpha(h.alpha).setDepth(h.depth);
    if (h.isTinted) {
      if (h.tintFill) this.setTintFill(h.tintTopLeft);
      else this.setTint(h.tintTopLeft);
    } else this.clearTint();
  }

  private place(angle: number) {
    const h = this.host;
    const d = this.def;
    const fh = this.frame.realHeight;
    const Z = K * (d.zoom ?? 1);
    // 몸 가운데를 축으로 (구르기 회전이 자연스럽게). 뛰어오르면 host 의 원점이 내려가므로 그만큼 위로
    const lift = (h.originY - (h.originY < 0.79 ? 0.75 : 0.8)) * h.height;
    this.setOrigin(0.5, d.mid / fh);
    const row = d.side ? Math.floor(Number(this.frame.name) / d.cols) : 0;
    const side = d.side && row < 8 && row % 2 ? (row % 4 === 1 ? -d.side : d.side) * Z * h.scaleX : 0;
    const now = this.scene.time.now;
    const hp = (now - this.hopFrom) / this.hopMs;
    const np = (now - this.nudgeFrom) / this.nudgeMs;
    const nk = np < 0 || np >= 1 ? 0 : np < 0.25 ? np * 4 : (1 - np) / 0.75;
    this.shift.x = this.nudgeBy.x * nk;
    this.shift.y = this.nudgeBy.y * nk - (hp > 0 && hp < 1 ? this.hopH * 4 * hp * (1 - hp) : 0);
    // 내려선 순간 살짝 눌린다
    const land = this.hopH > 6 && now - this.hopFrom >= this.hopMs && now - this.hopFrom < this.hopMs + 80 ? 0.12 : 0;
    this.setPosition(h.x + side + this.shift.x, h.y + 2 + this.shift.y - Math.max(0, lift) - (d.foot - d.mid - d.foot * this.sunk) * Z * h.scaleY * (1 - land));
    if (this.sunk > 0) this.setCrop(0, 0, this.frame.realWidth, d.foot * (1 - this.sunk));
    else if (this.isCropped) this.setCrop();
    this.setScale(Z * h.scaleX * (1 + land), Z * h.scaleY * (1 - land)).setAngle(angle);
  }

  /** 쓰러짐. 끝나면 fade 가 참일 때 사라진다 */
  collapse(fade: boolean) {
    if (this.down) return;
    this.down = true;
    this.sunk = 0;
    this.setVisible(true);
    const c = this.def.die;
    this.place(0);
    const end = () => {
      if (fade && this.active) this.scene.tweens.add({ targets: this, alpha: 0, duration: 260, onComplete: () => this.destroy() });
    };
    if (!c) {
      this.scene.tweens.add({ targets: this, scaleY: 0.12, scaleX: 0.75, alpha: 0, y: this.y + 3, duration: 240, onComplete: () => this.destroy() });
      return;
    }
    this.clearTint().setAlpha(1);
    const first = this.lying && !this.lying.rise ? c.n - 1 : 0; // 이미 무너져 있으면 그 자리에서 사라진다
    for (let i = first; i < c.n; i++) this.scene.time.delayedCall(((i - first) * 1000) / c.fps, () => this.active && this.show(c, i, this.def.dieByDir ? this.dir : 0));
    this.scene.time.delayedCall((c.n * 1000) / c.fps + 250, end);
  }
}

// ---------------------------------------------------------------------------
// 지도
// ---------------------------------------------------------------------------

type Mask = (x: number, y: number) => boolean;

/** 이웃을 보고 가장자리·모서리를 고른다 (한 칸을 네 조각으로 나눠 맞춤) */
function autoTile(g: CanvasRenderingContext2D, img: CanvasImageSource, inside: Mask, x: number, y: number, dx: number, dy: number) {
  const H = PX / 2;
  for (const qy of [0, 1]) {
    for (const qx of [0, 1]) {
      const h = inside(x + (qx ? 1 : -1), y);
      const v = inside(x, y + (qy ? 1 : -1));
      const d = inside(x + (qx ? 1 : -1), y + (qy ? 1 : -1));
      let c = 1;
      let r = 3;
      if (h && v) {
        if (!d) [c, r] = [qx ? 1 : 2, qy ? 0 : 1];
      } else {
        if (!h) c = qx ? 2 : 0;
        if (!v) r = qy ? 4 : 2;
      }
      g.drawImage(img, c * PX + qx * H, r * PX + qy * H, H, H, dx + qx * H, dy + qy * H, H, H);
    }
  }
}

/** 지도 한 장 + 살아 움직이는 배경 (나무 비침 · 물결 · 구름 그림자). 꽃가루는 fx.ts */
export class LpcWorld {
  /** 플레이어를 가리면 비치는 것들 (half = 가리는 폭 절반, tall = 높이) */
  private readonly trees: { img: Phaser.GameObjects.Image; cx: number; half: number; tall: number }[] = [];
  /** 요새의 집 · 소품 · 주민 (요새에서만) */
  readonly town: TownDecor | null = null;
  /** 돌벽 던전 (바닥이 돌인 지도) */
  readonly dungeon: DungeonDecor | null = null;
  /** 버려진 광산 · 무쇠 채굴장 */
  readonly mine: MineDecor | null = null;
  /** 시련의 굴 */
  private readonly deep: DeepDecor | null = null;
  /** 잿불 화산 · 용의 둥지 */
  private readonly volcano: VolcanoDecor | null = null;
  /** 검은 숲 · 늑대 굴 · 안개 늪 · 히드라의 둥지 */
  readonly forest: ForestDecor | null = null;
  private readonly swamp: SwampDecor | null = null;
  /** 넓은 지도 (구역 나눠 불러오기) */
  readonly open: OpenWorld | null = null;
  private readonly clouds: Phaser.GameObjects.Image[] = [];
  private readonly W: number;
  private readonly H: number;

  /** 불이 붙은 소품 (효과 줄이기에서 밤 불빛을 놓을 자리). 평소에는 빛 그림으로 찾으므로 비어 있다 */
  fires(): { x: number; y: number; color: number }[] {
    if (!settings.lowFx) return [];
    const list = this.town ? this.town.moving : this.open ? [...this.open.chunks.values()].flatMap((c) => c.moving) : [];
    return list.flatMap((m) => (m.p.glow ? [{ x: m.img.x, y: m.img.y - 8, color: m.p.glow }] : []));
  }

  /** look: 요새의 모습 (요새만) */
  constructor(private readonly scene: Phaser.Scene, private readonly map: MapDef, look: TownLook | null = null) {
    this.H = map.rows.length;
    this.W = map.rows[0].length;
    if (map.open) {
      const Look = isPass(map) ? (isCute(map) ? PassCute : OpenPass) : isMine(map) ? OpenMine : isVolcano(map) ? (isCute(map) ? VolcanoCute : OpenVolcano) : isForest(map) ? (isCute(map) ? OpenForestCute : OpenForest) : isSwamp(map) ? (isCute(map) ? SwampCute : OpenSwamp) : isCute(map) ? OpenCute : OpenWorld;
      this.open = new Look(scene, map, { src: (n) => src(scene, n), autoTile }, map.floor === 'w' ? [] : this.cliffs()).setup();
      return;
    }
    freeOpenGround(scene);
    const Nest = map.id === 'antler' || map.id === 'watch' || map.id === 'throne' ? (isCute(map) ? PassCute : OpenPass) : isCute(map) && ({ den: DenCute, lair: LairCute, peak: PeakCute } as Partial<Record<string, typeof DenCute | typeof LairCute | typeof PeakCute>>)[map.id];
    if (Nest) {
      // 늑대 굴 · 히드라의 둥지 · 용의 둥지 · 큰사슴의 벌판: 넓은 지도와 같은 방식으로 그리되 좁으니 한 번에 다 만든다
      this.open = new Nest(scene, map, { src: (n) => src(scene, n), autoTile }, []).setup();
      this.open.sync((this.W * TILE) / 2, (this.H * TILE) / 2, true);
      return;
    }
    if (isMine(map)) {
      this.mine = new MineDecor(scene, map, PAD, (key, w, h, draw) => canvasTex(scene, key, w, h, draw), (img, half, tall) => this.trees.push({ img, cx: img.x, half, tall }));
      return;
    }
    if (isDeep(map)) {
      this.deep = new (isCute(map) ? DeepCute : DeepDecor)(scene, map, PAD, (key, w, h, draw) => canvasTex(scene, key, w, h, draw), src(scene, 'mountains'), (img, half, tall) => this.trees.push({ img, cx: img.x, half, tall }));
      return;
    }
    if (isVolcano(map)) {
      this.volcano = new VolcanoDecor(scene, map, PAD, (key, w, h, draw) => canvasTex(scene, key, w, h, draw), autoTile, src(scene, 'lava'), (img, half, tall) => this.trees.push({ img, cx: img.x, half, tall }));
      return;
    }
    if (map.floor === 'w') {
      this.dungeon = new (isCute(map) ? DungeonCute : DungeonDecor)(scene, map, PAD, (key, w, h, draw) => canvasTex(scene, key, w, h, draw), (img, half, tall) => this.trees.push({ img, cx: img.x, half, tall }));
      return;
    }
    if (map.id === 'town' && isCute(map)) {
      cuteTownGround(scene, map, PAD, (x, y) => this.at(x, y), autoTile);
      cuteTownPlants(scene, map, PAD, (x, y) => this.at(x, y), (img, half, tall) => this.trees.push({ img, cx: img.x, half, tall }));
      this.town = new TownDecor(scene, map, look!, (img, half, tall) => this.trees.push({ img, cx: img.getCenter().x, half, tall }), true);
      this.ambience();
      return;
    }
    if (isForest(map)) this.forest = new ForestDecor(scene, map, (x, y) => this.at(x, y));
    else if (isSwamp(map)) this.forest = this.swamp = new SwampDecor(scene, map, (x, y) => this.at(x, y));
    this.ground();
    this.props();
    if (map.id === 'town') this.town = new TownDecor(scene, map, look!, (img, half, tall) => this.trees.push({ img, cx: img.getCenter().x, half, tall }));
    this.ambience();
  }

  /** 지도 밖은 가장자리 칸이 이어진 것으로 본다 */
  private at(x: number, y: number): string {
    // 요새의 성벽 바깥: 북쪽은 길과 풀밭, 남쪽은 숲
    if (this.map.id === 'town' && y < 0) return this.map.exits[tileAt(this.map, x, 0)] ? ':' : '.';
    if (this.map.id === 'town' && y >= this.H) return y >= this.H + 4 ? 'T' : '.';
    return tileAt(this.map, Phaser.Math.Clamp(x, 0, this.W - 1), Phaser.Math.Clamp(y, 0, this.H - 1));
  }

  /** 강은 양옆 숲 밑으로도 이어져 보이게 */
  private isWater = (x: number, y: number): boolean => {
    const c = this.at(x, y);
    if (c === '~' || c === '=') return true;
    if (c !== 'T') return false;
    const step = x < this.W / 2 ? 1 : -1;
    for (let i = 1; i <= 3; i++) {
      const n = this.at(x + step * i, y);
      if (n === '~') return true;
      if (n !== 'T') return false;
    }
    return false;
  };

  /** 동굴이 뚫린 바위 무리의 네모 범위 */
  private cliffs(): { x0: number; x1: number; y0: number; y1: number; caves: number[] }[] {
    const out: { x0: number; x1: number; y0: number; y1: number; caves: number[] }[] = [];
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const isCave = (cx: number) => 'OQ'.includes(this.at(cx, y));
        if (!isCave(x) || isCave(x - 1)) continue;
        const caves = [x];
        while (isCave(caves[caves.length - 1] + 1)) caves.push(caves[caves.length - 1] + 1);
        let x0 = x;
        let x1 = caves[caves.length - 1];
        while (this.at(x0 - 1, y) === 'R') x0--;
        while (this.at(x1 + 1, y) === 'R') x1++;
        let y0 = y;
        while (y0 > 0 && this.at(x, y0 - 1) === 'R') y0--;
        if (this.forest && x0 === x && x1 === caves[caves.length - 1]) {
          // 숲속 굴: 바위가 따로 없으니 양옆으로 두 칸씩 바위 언덕을 둔다
          x0 -= 2;
          x1 += 2;
          y0 = y - 2;
        }
        out.push({ x0, x1, y0, y1: y, caves });
      }
    }
    return out;
  }

  private ground() {
    const { scene, map, W, H } = this;
    const rnd = seededRng(map.id.length * 131 + W * 7 + H);
    const rows = H + PAD.top + PAD.bottom;
    // 흙길: 가장자리를 들쭉날쭉하게 넓혀 자로 그은 느낌을 없앤다 (보이는 모습만)
    const dirt = new Set<string>();
    const isDirt: Mask = (x, y) => dirt.has(`${x},${y}`);
    for (let y = -PAD.top; y < H + PAD.bottom; y++) {
      for (let x = -1; x <= W; x++) {
        const c = this.at(x, y);
        const nearPath = c === 'a' && [this.at(x - 1, y), this.at(x + 1, y), this.at(x, y - 1)].includes(':');
        const atCave = y > 0 && c !== 'O' && c !== 'Q' && 'OQ'.includes(this.at(x, y - 1));
        if (c === ':' || c === '=' || nearPath || atCave || (map.exits[c] && !'OQ'.includes(c)) || this.swamp?.mud(x, y)) dirt.add(`${x},${y}`);
      }
    }
    for (const cell of [...dirt]) {
      const [x, y] = cell.split(',').map(Number);
      if (y < 0 || y >= H || this.at(x, y) !== ':') continue;
      for (const s of [-1, 1]) if ('.,'.includes(this.at(x + s, y)) && rnd() < 0.38) dirt.add(`${x + s},${y}`);
    }

    const key = `lpc-ground-${map.id}`;
    // 모양이 늘 같으므로 한 번 만든 그림을 다시 쓴다 (다시 들어올 때 빨라짐)
    if (!scene.textures.exists(key)) canvasTex(scene, key, W * PX, rows * PX, (g) => {
      const grass = src(scene, 'grass');
      const water = this.swamp ? swampWater(src(scene, 'watergrass')) : src(scene, 'watergrass');
      const path = this.swamp ? swampMud(src(scene, 'dirt')) : src(scene, 'dirt');
      const each = (fn: (x: number, y: number, dx: number, dy: number) => void) => {
        for (let y = -PAD.top; y < H + PAD.bottom; y++) for (let x = 0; x < W; x++) fn(x, y, x * PX, (y + PAD.top) * PX);
      };
      each((_x, _y, dx, dy) => {
        const r = rnd();
        if (r < 0.3) g.drawImage(grass, Math.floor(rnd() * 3) * PX, 5 * PX, PX, PX, dx, dy, PX, PX);
        else g.drawImage(grass, PX, 3 * PX, PX, PX, dx, dy, PX, PX);
      });
      // 햇볕이 드는 곳과 그늘진 곳
      for (let i = 0; i < 46; i++) {
        const cx = rnd() * W * PX;
        const cy = rnd() * rows * PX;
        const r = 60 + rnd() * 130;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        const light = rnd() < 0.7;
        grad.addColorStop(0, light ? 'rgba(206,226,90,0.3)' : 'rgba(10,60,50,0.2)');
        grad.addColorStop(1, light ? 'rgba(196,220,84,0)' : 'rgba(10,60,50,0)');
        g.fillStyle = grad;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      this.dirtRoad(g, path, isDirt, rnd);
      each((x, y, dx, dy) => {
        if (this.isWater(x, y)) autoTile(g, water, this.isWater, x, y, dx, dy);
      });
      // 다리
      const bridge = src(scene, 'bridges');
      each((x, y, dx, dy) => {
        if (this.swamp || this.at(x, y) !== '=') return; // 늪의 널길은 lpcSwamp 가 그린다
        const left = this.at(x - 1, y) !== '=';
        const first = this.at(x, y - 1) !== '=';
        const last = this.at(x, y + 1) !== '=';
        const sx = left ? 128 : 160;
        g.drawImage(bridge, sx, 134, PX, PX, dx, dy, PX, PX);
        if (first) g.drawImage(bridge, sx, 134, PX, 14, dx, dy - 14, PX, 14);
        if (last) {
          g.fillStyle = 'rgba(0,0,0,0.3)';
          g.fillRect(dx, dy + PX + 12, PX, 5);
          g.drawImage(bridge, sx, 176, PX, 16, dx, dy + PX - 2, PX, 16);
        }
      });
      // 숲 바닥 그늘
      each((x, y, dx, dy) => {
        if (this.at(x, y) !== 'T' || this.isWater(x, y)) return;
        const grad = g.createRadialGradient(dx + 16, dy + 16, 4, dx + 16, dy + 16, 40);
        grad.addColorStop(0, 'rgba(6,30,22,0.42)');
        grad.addColorStop(1, 'rgba(6,30,22,0)');
        g.fillStyle = grad;
        g.fillRect(dx - 24, dy - 24, 80, 80);
      });
      if (this.forest) this.forest.ground(g, PAD.top, rnd, isDirt);
      else this.flowers(g, rnd, isDirt);
      this.drawCliffs(g);
      this.forest?.night(g, PAD.top, rows * PX, rnd);
      if (map.id === 'town') drawTownWalls(g, scene, map, PAD.top);
    });
    scene.add.image(0, -PAD.top * TILE, key).setOrigin(0, 0).setScale(K).setDepth(0);
  }

  /** 흙길: 칸 모양을 부드럽게 뭉갠 뒤 잡음을 섞어 구불구불한 가장자리를 만든다 */
  private dirtRoad(g: CanvasRenderingContext2D, path: CanvasImageSource, isDirt: Mask, rnd: () => number) {
    const w = this.W * PX;
    const h = (this.H + PAD.top + PAD.bottom) * PX;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const q = c.getContext('2d', { willReadFrequently: true })!;
    for (let y = 0; y < h; y += PX) {
      for (let x = 0; x < w; x += PX) {
        const v = rnd();
        if (v < 0.35) q.drawImage(path, (1 + Math.floor(rnd() * 2)) * PX, 5 * PX, PX, PX, x, y, PX, PX);
        else q.drawImage(path, PX, 3 * PX, PX, PX, x, y, PX, PX);
      }
    }
    // 부드러운 잡음 (격자점 난수를 이어 붙임)
    const N = 64;
    const grid = Array.from({ length: N * N }, () => rnd());
    const noise = (x: number, y: number) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const at = (a: number, b: number) => grid[(((b % N) + N) % N) * N + (((a % N) + N) % N)];
      return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
    };
    const d = q.getImageData(0, 0, w, h);
    const inside = (cx: number, cy: number) => (isDirt(cx, cy - PAD.top) ? 1 : 0);
    for (let y = 0; y < h; y++) {
      const gy = y / PX - 0.5;
      const iy = Math.floor(gy);
      const fy = gy - iy;
      for (let x = 0; x < w; x++) {
        const gx = x / PX - 0.5;
        const ix = Math.floor(gx);
        const near = inside(ix, iy) + inside(ix + 1, iy) + inside(ix, iy + 1) + inside(ix + 1, iy + 1);
        const o = (y * w + x) * 4;
        if (!near) {
          d.data[o + 3] = 0;
          continue;
        }
        const fx = gx - ix;
        const base = (inside(ix, iy) * (1 - fx) + inside(ix + 1, iy) * fx) * (1 - fy) + (inside(ix, iy + 1) * (1 - fx) + inside(ix + 1, iy + 1) * fx) * fy;
        const v = base - 0.44 + (noise(x / 15, y / 15) - 0.5) * 0.42 + (noise(x / 4, y / 4 + 9) - 0.5) * 0.26;
        if (v < 0) {
          d.data[o + 3] = v > -0.035 ? 110 : 0;
          if (v > -0.035) [d.data[o], d.data[o + 1], d.data[o + 2]] = [44, 60, 26];
        } else if (v < 0.16) {
          // 가장자리로 갈수록 젖은 흙빛
          const k = v < 0.045 ? 0.62 : v < 0.1 ? 0.78 : 0.9;
          d.data[o] = Math.round(d.data[o] * k);
          d.data[o + 1] = Math.round(d.data[o + 1] * (k - 0.04));
          d.data[o + 2] = Math.round(d.data[o + 2] * (k - 0.05));
        }
      }
    }
    q.putImageData(d, 0, 0);
    g.drawImage(c, 0, 0);
  }

  /** 작은 꽃과 풀포기 */
  private flowers(g: CanvasRenderingContext2D, rnd: () => number, isDirt: Mask) {
    const colors = [['#fff6d8', '#f2b632'], ['#ff9fb6', '#fff2b0'], ['#a9c8ff', '#fff7c8'], ['#ffd84f', '#c56a18']];
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const c = this.at(x, y);
        if (SOLID.has(c) || c === ':' || isDirt(x, y)) continue;
        const n = c === ',' ? 7 : rnd() < 0.13 ? 2 + Math.floor(rnd() * 3) : 0;
        const [petal, core] = colors[Math.floor(rnd() * colors.length)];
        for (let i = 0; i < n; i++) {
          const spread = c === ',' ? 44 : 26;
          const px = Math.round(x * PX + 16 + (rnd() - 0.5) * spread);
          const py = Math.round((y + PAD.top) * PX + 16 + (rnd() - 0.5) * spread);
          g.fillStyle = '#1c5a26';
          g.fillRect(px, py + 2, 1, 4);
          g.fillStyle = 'rgba(10,40,20,0.4)';
          g.fillRect(px - 2, py + 5, 5, 1);
          g.fillStyle = petal;
          g.fillRect(px - 1, py - 1, 3, 3);
          g.fillRect(px, py - 2, 1, 5);
          g.fillRect(px - 2, py, 5, 1);
          g.fillStyle = core;
          g.fillRect(px, py, 1, 1);
        }
      }
    }
  }

  private drawCliffs(g: CanvasRenderingContext2D) {
    const m = src(this.scene, 'mountains');
    const put = (c: number, r: number, x: number, y: number, h = PX) => g.drawImage(m, c * PX, r * PX, PX, h, x * PX, (y + PAD.top) * PX, PX, h);
    for (const cl of this.cliffs()) {
      const lip = cl.y1 - 1;
      for (let x = cl.x0; x <= cl.x1; x++) {
        const c = x === cl.x0 ? 5 : x === cl.x1 ? 7 : 6;
        put(c, 0, x, lip - 1);
        put(c, 2, x, lip);
        put(c, 3, x, cl.y1);
        put(c, 4, x, cl.y1 + 1, 12);
      }
      const y = cl.y1 - 1;
      cl.caves.forEach((x, i) => {
        const wide = cl.caves.length > 1;
        const c = wide ? 1 + Math.min(i, 1) : 0;
        if (wide) {
          put(c, 5, x, y);
          put(c, 6, x, y + 1);
          put(c, 7, x, y + 2, 12);
        } else {
          g.drawImage(m, 0, 5 * PX, PX, PX + 12, x * PX, (y + 1 + PAD.top) * PX, PX, PX + 12);
        }
      });
    }
  }

  private props() {
    const { scene, W, H } = this;
    const rnd = seededRng(W * 31 + H * 17);
    const cliffs = this.cliffs();
    const inCliff = (x: number, y: number) => cliffs.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);
    const nearCliff = (x: number, y: number) => cliffs.some((c) => x >= c.x0 - 1 && x <= c.x1 + 1 && y >= c.y0 && y <= c.y1 + 4);
    const isTree = (x: number, y: number) => this.at(x, y) === 'T';
    for (let y = -PAD.top + 1; y < H + PAD.bottom + 1; y++) {
      for (let x = 0; x < W; x++) {
        const c = this.at(x, y);
        const cx = x * TILE + TILE / 2;
        const by = y * TILE + TILE;
        if (this.swamp && 'T~'.includes(c) && [0, 1, 2, 3].every((up) => this.isWater(x, y - up)) && !nearCliff(x, y) && !this.map.exits[this.at(x, y + 1)] && rnd() < 0.07) {
          // 물속에 선 마른 나무 (뒤로 네 칸이 물이라 길을 가리지 않는다)
          this.trees.push({ img: this.swamp.waterTree(cx, by, rnd), cx, half: 20, tall: 60 });
        } else if (this.forest && c === 'T' && nearCliff(x, y)) {
          // 굴 앞의 막힌 칸은 낮은 덤불로 채운다
          if (y > 0 && !(this.swamp && inCliff(x, y))) scene.add.image(cx, by, 'lpc-shrub').setOrigin(0.5, 0.86).setScale(K * 0.9).setDepth(by).setTint(this.forest.leafTints[(x + y) % 4]);
        } else if (c === 'T' && !this.isWater(x, y) && !nearCliff(x, y)) {
          const lone = !isTree(x - 1, y) && !isTree(x + 1, y) && !isTree(x, y - 1) && !isTree(x, y + 1);
          if (!lone && (x + y) % 2 !== 0) continue;
          // 숲 가장자리(위쪽이 트인 곳)는 낮은 덤불로: 큰 나무가 걸어 다니는 곳을 가리지 않게
          const byExit = y >= H - 1 && [-2, -1, 1, 2].some((o) => !!this.map.exits[this.at(x + o, y)]);
          // 숲길 바로 아래의 나무도 낮게: 어두운 숲에서 길이 보이게
          const byRoad = !!this.forest && !lone && [1, 2].some((up) => [-1, 0, 1].some((o) => this.at(x + o, y - up) === ':' || !!this.map.exits[this.at(x + o, y - up)]));
          if (byRoad || (!lone && y >= H - 1 && (y <= H || byExit))) {
            scene.add.image(cx + (rnd() - 0.5) * 5, by, 'lpc-shrub').setOrigin(0.5, 0.86).setScale(K * 1.15).setDepth(by).setTint(this.forest ? this.forest.leafTints[(x + y) % 4] : 0xffffff);
            continue;
          }
          if (this.forest && rnd() < (lone ? 0.4 : this.forest.deadRate)) {
            const dead = this.forest.deadTree(cx, by, rnd);
            this.trees.push({ img: dead, cx, half: 20, tall: 60 });
            continue;
          }
          const pine = rnd() < (this.forest ? this.forest.pineRate : lone ? 0.25 : 0.42);
          const jx = lone ? 0 : (rnd() - 0.5) * 6;
          const jy = lone ? 0 : (rnd() - 0.5) * 3;
          const t = scene.add
            .image(cx + jx, by + jy, `lpc-tree${(pine ? 2 : 0) + (rnd() < 0.5 ? 0 : 1)}`)
            .setOrigin(0.5, 126 / 136)
            .setScale(rnd() < 0.5 ? K : -K, K)
            .setDepth(by + jy)
            .setTint((this.forest ? (pine ? this.forest.tints : this.forest.leafTints) : [0xffffff, 0xeaf2e0, 0xdfe9d6, 0xfff2d2])[Math.floor(rnd() * 4)]);
          this.trees.push({ img: t, cx: t.x, half: 24, tall: 58 });
        } else if (y < 0 || y >= H) {
          continue;
        } else if (c === 'R' && !inCliff(x, y)) {
          scene.add.image(cx, by, nearCliff(x, y) ? 'lpc-boulder' : 'lpc-rock').setOrigin(0.5, 0.94).setScale(K * 1.12).setDepth(by).setTint(this.forest ? this.forest.rockTint : 0xffffff);
        } else if (c === 'B' && this.forest) {
          this.forest.bush(cx, by, rnd);
        } else if (c === 'B') {
          scene.add.image(cx, by, 'lpc-bush').setOrigin(0.5, 0.86).setScale(K).setDepth(by);
        } else if (c === '~' && !inCliff(x, y) && !settings.lowFx && rnd() < 0.45) {
          // 반짝이는 물결
          const inner = this.isWater(x, y - 1) && this.isWater(x, y + 1);
          if (!inner && this.isWater(x, y - 1) === this.isWater(x, y + 1)) continue;
          const up = this.isWater(x, y - 1);
          const wave = scene.add
            .image(cx, by - TILE / 2 + (up ? -3 : 3), this.swamp ? 'lpc-wave-swamp' : 'lpc-wave')
            .setScale(K)
            .setCrop(0, 10, 32, 12)
            .setDepth(0.5)
            .setAlpha(0);
          scene.tweens.add({ targets: wave, alpha: this.swamp ? 0.35 : 0.75, x: cx + 4, duration: 1100 + rnd() * 900, delay: rnd() * 2200, yoyo: true, repeat: -1, repeatDelay: 500 + rnd() * 1500, ease: 'Sine.easeInOut' });
        }
      }
    }
  }

  private ambience() {
    if (this.forest) {
      this.forest.ambience(seededRng(this.W * 7 + this.H));
      return;
    }
    if (settings.lowFx) return; // 「효과 줄이기」면 구름 그림자를 끈다
    const { scene, W, H } = this;
    for (let i = 0; i < 4; i++) {
      const c = scene.add
        .image((i * W * TILE) / 3.2, H * TILE * (0.1 + 0.26 * i), 'lpc-cloud')
        .setScale(1.1 + (i % 2) * 0.4)
        .setAlpha(0.42)
        .setDepth(8500);
      this.clouds.push(c);
    }
  }

  /** 매 프레임: 구름을 흘리고, 플레이어를 가린 나무를 비치게 */
  update(delta: number, px: number, py: number) {
    this.open?.update(delta, px, py);
    this.dungeon?.update(this.scene.time.now);
    this.mine?.update(this.scene.time.now);
    this.volcano?.update(this.scene.time.now);
    this.deep?.update(this.scene.time.now);
    this.forest?.update(this.scene.time.now, delta);
    this.town?.update(this.scene.time.now, px, py);
    const width = this.W * TILE;
    for (const c of this.clouds) {
      c.x += delta * 0.006;
      if (c.x - c.displayWidth / 2 > width) c.x = -c.displayWidth / 2;
    }
    for (const t of this.trees) {
      const { img } = t;
      const hides = img.depth > py && img.depth - py < t.tall && Math.abs(t.cx - px) < t.half;
      const to = hides ? 0.38 : 1;
      if (img.alpha !== to) img.setAlpha(Math.abs(img.alpha - to) < 0.03 ? to : Phaser.Math.Linear(img.alpha, to, Math.min(1, delta * 0.012)));
    }
  }
}
