import Phaser from 'phaser';
import { TILE } from '../config';
import { tileAt, type MapDef, type NpcId } from '../data/maps';
import { TOWN_PROPS, type TownProp } from '../data/town';
import { settings } from '../input/controls';
import type { TownLook } from '../systems/services';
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
  scene.load.spritesheet('winter-folk', 'assets/lpc/winter-folk.png', { frameWidth: 64, frameHeight: 64 });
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
// 꾸민 모습은 있는 조각을 고쳐서 만든다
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
/** 밝기는 두고 색만 바꾼다 */
function dye(p: Pixel, color: number, gain = 2) {
  const l = (grey(p) / 255) * gain;
  for (let k = 0; k < 3; k++) p[k] = Math.min(255, ((color >> (16 - k * 8)) & 255) * l);
}
/** 집 그림에서 지붕이 끝나는 줄 */
const EAVES = 92;
const paintRoof = (scene: Phaser.Scene, frame: string, color: number) =>
  remade(scene, frame, `roof${color.toString(16)}`, (_x, y, p) => {
    if (y < EAVES && p[0] - p[2] > 24) dye(p, color, 2.1); // 굴뚝(잿빛)은 그대로
  });

/** 큰 집(회관 · 여관) · 작은 집의 지붕 색 */
const ROOFS = { big: [0x4a6fa8, 0xa8503c], small: [0x6c6674, 0x84505a] };
/** 드래곤을 잡은 뒤 성문의 금빛 깃발 */
const goldBanner = (scene: Phaser.Scene) => remade(scene, 'banner', 'gold', (_x, _y, p) => p[0] - p[2] > 40 && dye(p, 0xffc83c, 5));
/** 브람의 노점: 새 천막 */
const stallTex = (scene: Phaser.Scene) => remade(scene, 'stall', 'fine', (_x, y, q) => y < 70 && q[0] - q[2] > 70 && dye(q, 0xb03a34, 2.3));

/** 파수탑: 성벽 조각을 쌓아 만든다 */
function towerTex(scene: Phaser.Scene): string {
  const key = 'lpc-town-tower';
  if (scene.textures.exists(key)) return key;
  const W = 64;
  const H = 150;
  const t = scene.textures.createCanvas(key, W, H)!;
  const g = t.context;
  const f = scene.textures.get(ATLAS).get('wall');
  const src = f.source.image as HTMLImageElement;
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const top = 16;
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
  const b = scene.textures.get(ATLAS).get('banner-blue');
  for (const x of [2, 40]) g.drawImage(b.source.image as HTMLImageElement, b.cutX, b.cutY, b.cutWidth, b.cutHeight, x, 40, 22, 40);
  t.refresh();
  return key;
}

/** 성벽을 바닥 그림에 그린다. top = 지도 위로 더 그린 칸 수 */
export function drawTownWalls(g: CanvasRenderingContext2D, scene: Phaser.Scene, map: MapDef, top: number) {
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
      put('side', x, y);
      put('side', x + PX - 12, y);
    }
  }
  // 성벽 그늘
  shade(PX, y0 + PX, 14, (H - 2) * PX, 0.36, 0, true);
  // 북쪽 성벽 (앞면이 보인다)
  for (let x = 0; x < W; x++) if (!gate.includes(x)) put('wall', x * PX, y0 - 2 * PX);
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
  for (let x = 6; x < W * PX - 12; x += PX) merlon(x, y0 - 2 * PX - 8);
  shade(PX, y0 + PX, (W - 2) * PX, 14, 0.4, 0);
  // 남쪽 성벽 (안에서 보면 윗면, 바깥으로 앞면)
  const by = y0 + (H - 1) * PX;
  for (let x = 0; x < W; x++) put('wall', x * PX, by);
  for (let x = 6; x < W * PX - 12; x += PX) merlon(x, by + 6);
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
        const big = y < 6;
        const cx = (x + w / 2) * TILE;
        const img = this.scene.add.image(cx, bottom + 1, 'cute-props', big ? ['house-hall', 'house-inn'][side] : `house-small${side}`).setOrigin(0.5, 1).setScale(K).setDepth(bottom - 1);
        fade(img, 38, 104);
        const pot = (dx: number, n: number) => this.scene.add.image(cx + dx, bottom + 3, 'cute-props', `pot${n}`).setOrigin(0.5, 1).setScale(K).setDepth(bottom + 0.5);
        pot(-27, side * 2);
        pot(0, side * 2 + 1);
        if (big) this.shine(cx + 16, bottom - 17, bottom, 0xffc870, 0.8);
        this.smoke(cx + 17, bottom - 92, bottom);
      }
    }
  }

  private add(tex: string, cx: number, bottom: number) {
    return this.scene.add.image(cx, bottom, ATLAS, tex).setOrigin(0.5, 1).setScale(K).setDepth(bottom);
  }

  private houses(fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void) {
    const m = this.map;
    for (let y = 0; y < m.rows.length; y++) {
      for (let x = 0; x < m.rows[0].length; x++) {
        if (tileAt(m, x, y) !== 'H' || tileAt(m, x - 1, y) === 'H' || tileAt(m, x, y + 1) === 'H') continue;
        let w = 1;
        while (tileAt(m, x + w, y) === 'H') w++;
        const side = x < m.rows[0].length / 2 ? 0 : 1;
        // 큰 집은 회관(왼쪽) · 여관(오른쪽). 작은 집 그림은 세 칸이라 안쪽으로 붙인다
        const big = y < 6;
        const look = [['house-c', 'house-d'], ['house-a', 'house-b']][+big][side];
        const bottom = (y + 1) * TILE;
        // 그림 왼쪽 12px 은 처마
        const img = this.scene.add.image((x + (big || side ? 0 : 1)) * TILE - 12 * K, bottom, ATLAS, look).setOrigin(0, 1).setScale(K).setDepth(bottom - 1);
        fade(img, (w * TILE) / 2 + 6, 76);
        img.setTexture(paintRoof(this.scene, look, ROOFS[big ? 'big' : 'small'][side]));
        if (big) this.shine(x * TILE + 9 * K * 4, bottom - 18, bottom, 0xffc870, 0.8);
      }
    }
  }

  private fences() {
    const m = this.map;
    for (let y = 0; y < m.rows.length; y++) {
      for (let x = 0; x < m.rows[0].length; x++) {
        const c = tileAt(m, x, y);
        const bottom = (y + 1) * TILE;
        if (c === 'F') this.dress(this.add(tileAt(m, x + 1, y) === '.' ? 'fence-r' : tileAt(m, x - 1, y) === '.' ? 'fence-l' : 'fence', x * TILE + TILE / 2, bottom));
        if (c === 'W' && tileAt(m, x - 1, y) !== 'W') this.dress(this.add('well', (x + 1) * TILE, bottom + 2).setDepth(bottom));
      }
    }
  }

  /** 창문 · 등잔 불빛 */
  private shine(x: number, y: number, depth: number, color: number, scale: number) {
    if (settings.lowFx) return;
    this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.28).setScale(scale).setDepth(depth);
  }

  /** 노점 · 과녁 옆 깃발 · 파수탑 · 화덕을 꾸민다. 움직이고 빛나는 채로 둘 것이면 참 */
  private restyle(img: Phaser.GameObjects.Image, p: TownProp): boolean {
    if (p.tex === 'stall') {
      img.setTexture(stallTex(this.scene));
      this.shine(img.x, img.y - 24, img.depth + 1, 0xffc870, 0.6);
    } else if (p.tex === 'rack') {
      this.dress(this.add('banner-blue', img.x + 16, img.y + 1).setScale(K * 0.85).setDepth(img.depth - 0.5));
    } else if (p.tex === 'tower') {
      img.setTexture(towerTex(this.scene));
      this.shine(img.x, img.y - 76, img.depth + 1, 0xffa040, 1.1);
      const fire = this.scene.add.image(img.x, img.y - 66, ATLAS, 'torch0').setOrigin(0.5, 1).setScale(K).setDepth(img.depth + 0.5);
      this.moving.push({ img: fire, p: { x: p.x, y: p.y, tex: 'torch', frames: 3, fps: 8, glow: 0xffa040 }, glow: null, seed: 3 });
    } else if (p.tex === 'forge') {
      // 족장을 잡기 전에는 식은 화덕
      if (!this.look.forge) img.setTint(0xb4aca4);
      else this.smoke(img.x + 1, img.y - 62, img.depth + 1);
      return this.look.forge;
    }
    return true;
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
    const alive = this.restyle(img, p);
    this.dress(img);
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
    const banners = [[last + 3.4, 'banner'], [first - 4.4, 'banner'], [last + 5.6, 'banner-blue'], [first - 6.8, 'banner-blue']] as const;
    for (const [x, tex] of banners) {
      const img = this.add(tex, x * TILE, TILE * 0.62).setDepth(0.6);
      if (this.look.crown && tex === 'banner') img.setTexture(goldBanner(this.scene)); // 드래곤을 잡으면 붉은 깃발이 금빛으로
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
