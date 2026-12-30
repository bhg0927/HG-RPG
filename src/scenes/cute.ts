/**
 * Cute Fantasy 그림 꾸러미 (초원 · 요새 · 초소 지하 · 검은 숲 · 늑대 굴 · 광산 · 무쇠 채굴장 · 안개 늪 · 히드라의 둥지 · 잿불 화산 · 용의 둥지 · 시련의 굴).
 *
 * 재배포가 금지된 그림이라 이 저장소에는 없다. 비공개 저장소의 pack/ 을 src/art/cute/ 에 두고 빌드한다 (docs/ART.md).
 * 파일이 없으면 cuteReady 가 거짓이 되어 예전 그림(LPC)으로 돌아간다.
 */
import type Phaser from 'phaser';
import type { MapDef } from '../data/maps';
import { settings } from '../input/controls';

const PNG = import.meta.glob<string>('../art/cute/*.png', { eager: true, query: '?url', import: 'default' });
const ATLAS = import.meta.glob<object>('../art/cute/props.json', { eager: true, import: 'default' });
export const urlOf = (n: string) => PNG[`../art/cute/${n}.png`];

/** 사람 · 몬스터 그림의 한 칸 크기 */
const SHEETS: Record<string, number> = { hero: 64, 'hero-bare': 64, goblin: 64, slinger: 64, bat: 88, treasuregob: 64, goblinelite: 64, chicken: 64, pig: 64, slime: 96, goldslime: 96, npc: 64, dog: 80 };
/** 지역에 들어갈 때만 올리는 큰 그림 (regionArt.ts) */
export const CUTE_REGION: Record<string, number> = { chief: 192, wolf: 88, bigwolf: 184, skeleton: 80, kobold: 80, golem: 144, toad: 96, witch: 96, hydra: 192, mirehydra: 192, spirit: 80, drake: 120, dragon: 280, lavagiant: 272, giant: 272, crystalgiant: 272, moonwolf: 264, 'merc-archer': 96, 'merc-warden': 96, 'merc-healer': 96, 'merc-mage': 96 };
const CUTE_MAPS = ['field', 'town', 'dungeon', 'forest', 'den', 'mine', 'quarry', 'swamp', 'lair', 'volcano', 'peak', 'pass', 'deep'];
const NAMES = [...Object.keys(SHEETS), 'tiles', 'props'];

/** 이 빌드에 그림이 들어 있나 */
export const HAS_CUTE = [...NAMES, 'portraits', 'busts', ...Object.keys(CUTE_REGION)].every((n) => urlOf(n)) && Object.keys(ATLAS).length > 0;

export function preloadCute(scene: Phaser.Scene) {
  if (!HAS_CUTE) return;
  for (const [n, size] of Object.entries(SHEETS)) scene.load.spritesheet(`cute-${n}`, urlOf(n), { frameWidth: size, frameHeight: size });
  scene.load.image('cute-tiles', urlOf('tiles'));
  scene.load.atlas('cute-props', urlOf('props'), Object.values(ATLAS)[0]);
}

let on = false;

const ready = (scene: Phaser.Scene) => HAS_CUTE && settings.newArt && NAMES.every((n) => scene.textures.exists(`cute-${n}`));

/** 이제 들어갈 지도를 새 그림으로 그리게 되나 (그림을 올리기 전에 묻는다) */
export function willBeCute(scene: Phaser.Scene, map: Pick<MapDef, 'id'>): boolean {
  return CUTE_MAPS.includes(map.id) && ready(scene);
}
/** 늘 올라와 있는 새 몬스터 그림인가 */
export const alwaysCute = (n: string) => n in SHEETS;

/** 지도에 들어갈 때 한 번 정한다. 도중에 설정을 바꿔도 새 그림과 예전 그림이 섞이지 않게 */
export function chooseArt(scene: Phaser.Scene) {
  on = ready(scene);
}

/** 이 지도를 새 그림으로 그리나 */
export function isCute(map: Pick<MapDef, 'id'> | undefined): boolean {
  return on && !!map && CUTE_MAPS.includes(map.id);
}

/** 분화구 · 불덩이처럼 코드로 그려 둔 불 그림의 이름 (lpcVolcano.ts · lpcVolcanoCute.ts) */
export function fireTex(scene: Phaser.Scene, name: string): string {
  return `${isCute((scene as unknown as { map?: MapDef }).map) ? 'cute' : 'lpc'}-${name}`;
}

const dark = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

/**
 * 예전 그림을 새 그림 곁에 두어도 튀지 않게: 도트를 두 배로 굵게, 색은 밝고 진하게, 둘레에 짙은 선.
 * 크기는 그대로다. line 이면 둘레선이 들어갈 자리만큼 사방 2픽셀씩 커진다.
 */
export function soften(img: CanvasImageSource, sx: number, sy: number, w: number, h: number, line = true, vivid = 1.15, light = 1.14): HTMLCanvasElement {
  const pad = line ? 1 : 0;
  const W = Math.ceil(w / 2) + pad * 2;
  const H = Math.ceil(h / 2) + pad * 2;
  const small = document.createElement('canvas');
  small.width = W;
  small.height = H;
  const g = small.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.drawImage(img, sx, sy, w, h, pad, pad, w / 2, h / 2);
  const px = g.getImageData(0, 0, W, H);
  const d = px.data;
  const step = (v: number) => Math.max(0, Math.min(255, Math.round(v / 20) * 20));
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 110) {
      d[i + 3] = 0;
      continue;
    }
    const l = dark(d[i], d[i + 1], d[i + 2]);
    for (let k = 0; k < 3; k++) d[i + k] = step((l + (d[i + k] - l) * vivid) * light);
    d[i + 3] = 255;
  }
  if (line) {
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] === 255;
    const edge: number[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) edge.push((y * W + x) * 4);
    for (const i of edge) {
      d[i] = 14;
      d[i + 1] = 7;
      d[i + 2] = 27;
      d[i + 3] = 254;
    }
  }
  g.putImageData(px, 0, 0);
  const out = document.createElement('canvas');
  out.width = W * 2;
  out.height = H * 2;
  const o = out.getContext('2d')!;
  o.imageSmoothingEnabled = false;
  o.drawImage(small, 0, 0, W * 2, H * 2);
  return out;
}

/** 다듬은 그림을 한 번만 만들어 두고 그 이름을 돌려준다 */
export function softTexture(scene: Phaser.Scene, tex: string, frame?: string, line = true): string {
  const key = `cute-old-${tex}-${frame ?? ''}${line ? '' : '-flat'}`;
  if (!scene.textures.exists(key)) {
    const f = scene.textures.get(tex).get(frame);
    scene.textures.addCanvas(key, soften(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, line));
  }
  return key;
}

/** 새 그림 지도이면 다듬은 그림의 이름을, 아니면 받은 이름 그대로. 바닥에 이어 까는 것은 line 없이 */
export function tidyKey(scene: Phaser.Scene, tex: string, line = false): string {
  return isCute((scene as unknown as { map?: MapDef }).map) && scene.textures.exists(tex) ? softTexture(scene, tex, undefined, line) : tex;
}

/** 이미 놓은 예전 그림을 다듬은 것으로 바꾼다 (새 그림 지도에서만) */
export function tidy<T extends Phaser.GameObjects.Image>(img: T, line = true): T {
  if (!img.texture.key.startsWith('lpc-') || !isCute((img.scene as unknown as { map?: MapDef }).map)) return img;
  const f = img.frame.name;
  return img.setTexture(softTexture(img.scene, img.texture.key, f === '__BASE' ? undefined : f, line)) as T;
}

/** 예전 몬스터 그림 한 벌을 통째로 다듬는다. 칸 크기와 자리는 그대로 */
export function softSheet(scene: Phaser.Scene, tex: string): string {
  const key = `cute-old-${tex}-sheet`;
  if (scene.textures.exists(key) || !scene.textures.exists(tex)) return scene.textures.exists(key) ? key : tex;
  const from = scene.textures.get(tex);
  const img = from.getSourceImage() as HTMLImageElement;
  const soft = soften(img, 0, 0, img.width, img.height);
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.drawImage(soft, -2, -2); // 둘레선 자리로 커진 만큼 되돌린다
  const f = from.get(0);
  scene.textures.addSpriteSheet(key, c as unknown as HTMLImageElement, { frameWidth: f.width, frameHeight: f.height });
  return key;
}
