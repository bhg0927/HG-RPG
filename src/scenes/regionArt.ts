/**
 * 지역마다 필요한 그림만 올리고, 떠나면 내린다.
 *
 * 그림 파일(압축된 채로 약 2MB)은 게임을 켤 때 모두 받아 둔다. 펼친 그림이 훨씬 크므로(약 65MB)
 * 펼치는 일만 지역에 들어갈 때 한다. 그래서 도중에 인터넷이 끊겨도 다음 지역으로 갈 수 있다.
 */
import { dyeOf } from '../data/variants';
import type Phaser from 'phaser';
import { REGION_SHEETS, sheetsFor, variantsOf } from '../data/foes';
import type { MapDef } from '../data/maps';
import type { MercId } from '../data/mercs';
import { VARIANTS } from '../data/variants';

const url = (n: string) => `assets/lpc/${n}.png`;
const texKey = (n: string) => `lpc-${n}`;
const fileKey = (n: string) => `file-${n}`;
/** 구운 바닥을 몇 지도까지 남겨 두나 (다시 들어올 때 빠르게) */
const KEEP_GROUNDS = 3;
const GROUND = 'lpc-ground-';
let recent: string[] = [];

/** 켤 때: 파일만 받아 둔다 */
export function preloadRegionFiles(scene: Phaser.Scene) {
  for (const n of Object.keys(REGION_SHEETS)) scene.load.binary(fileKey(n), url(n));
}

/** 지도에 들어가기 전(장면의 preload): 안 쓰는 그림을 내리고, 쓸 그림을 올린다 */
export function prepareRegion(scene: Phaser.Scene, map: MapDef, party: MercId[]) {
  const { textures, load, cache } = scene;
  if (map.art !== 'lpc') return;
  const need = new Set(sheetsFor(map, party));
  for (const n of Object.keys(REGION_SHEETS)) if (!need.has(n) && textures.exists(texKey(n))) textures.remove(texKey(n));

  // 구운 바닥은 최근 몇 곳만
  if (!map.open) recent = [map.id, ...recent.filter((id) => id !== map.id)].slice(0, KEEP_GROUNDS);
  for (const k of textures.getTextureKeys()) if (k.startsWith(GROUND) && !recent.includes(k.slice(GROUND.length).split('-')[0])) textures.remove(k);
  // 변종 색 그림은 이 지역 것만 (요새에 들렀다 돌아올 때를 위해 요새에서는 그대로 둔다)
  const dyed = new Set([...variantsOf(map)].flatMap((id) => ['lpc', 'cute'].map((art) => `${DYED}${art}-${VARIANTS[id].base}-${dyeOf(id)}`)));
  if (!map.safe) for (const k of textures.getTextureKeys()) if (k.startsWith(DYED) && !dyed.has(k)) textures.remove(k);

  // 새 그림 곁에 두려고 다듬은 예전 그림
  if (!map.safe && !['field', 'dungeon', 'forest'].includes(map.id)) for (const k of textures.getTextureKeys()) if (k.startsWith('cute-old-')) textures.remove(k);

  const urls: string[] = [];
  for (const n of need) {
    if (textures.exists(texKey(n))) continue;
    const [frameWidth, frameHeight] = REGION_SHEETS[n];
    const file = cache.binary.get(fileKey(n)) as ArrayBuffer | undefined;
    const from = file ? URL.createObjectURL(new Blob([file], { type: 'image/png' })) : url(n);
    if (file) urls.push(from);
    // 켤 때 못 받은 파일은 다시 받아 본다. 오래 걸리면 그만두고 예전 그림으로 (LpcSkin.for)
    load.spritesheet(texKey(n), from, { frameWidth, frameHeight }, { timeout: 8000 } as Phaser.Types.Loader.XHRSettingsObject);
  }
  if (!need.size) return;
  // 오래 걸릴 때만 알린다
  const note = document.createElement('div');
  note.className = 'loading-note';
  note.textContent = '불러오는 중…';
  const timer = setTimeout(() => document.body.append(note), 500);
  load.once('complete', () => {
    clearTimeout(timer);
    note.remove();
    for (const u of urls) URL.revokeObjectURL(u);
  });
}

/** 지도를 떠나지 않은 채 그림 하나를 더 올린다 (거인). 못 받아도 done 은 불린다 */
export function loadSheet(scene: Phaser.Scene, n: string, done: () => void) {
  const { textures, load, cache } = scene;
  if (textures.exists(texKey(n))) return done();
  const [frameWidth, frameHeight] = REGION_SHEETS[n];
  const file = cache.binary.get(fileKey(n)) as ArrayBuffer | undefined;
  const from = file ? URL.createObjectURL(new Blob([file], { type: 'image/png' })) : url(n);
  load.spritesheet(texKey(n), from, { frameWidth, frameHeight }, { timeout: 8000 } as Phaser.Types.Loader.XHRSettingsObject);
  load.once('complete', () => {
    if (file) URL.revokeObjectURL(from);
    done();
  });
  load.start();
}

export function dropSheet(scene: Phaser.Scene, n: string) {
  if (scene.textures.exists(texKey(n))) scene.textures.remove(texKey(n));
}

/** 색을 바꿔 만든 그림의 이름 앞머리 */
export const DYED = 'dyed-';
