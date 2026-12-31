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
import { alwaysCute, CUTE_REGION, HAS_CUTE, urlOf, willBeCute } from './cute';

const url = (n: string) => `assets/lpc/${n}.png`;
const texKey = (n: string) => `lpc-${n}`;
const fileKey = (n: string) => `file-${n}`;
/** 구운 바닥을 몇 지도까지 남겨 두나 (다시 들어올 때 빠르게) */
const KEEP_GROUNDS = 3;
const GROUND = 'lpc-ground-';
let recent: string[] = [];
/** 다듬은 그림이 남아 있는 지역 */
let softFor = '';

/** 켤 때: 파일만 받아 둔다. 새 그림이 있으면 예전 몬스터 그림은 받지 않는다 (새 그림을 못 받았을 때만 그 자리에서 받는다) */
export function preloadRegionFiles(scene: Phaser.Scene) {
  if (!HAS_CUTE) for (const n of Object.keys(REGION_SHEETS)) scene.load.binary(fileKey(n), url(n));
  else {
    for (const n of Object.keys(CUTE_REGION)) scene.load.binary(fileKey(`cute-${n}`), urlOf(n));
    for (const n of ['stag', 'vice', 'nameless', 'bear', 'oldbear', 'fox', 'bigwolf', 'moonwolf', 'golem', 'giant', 'crystalgiant', 'lavagiant', 'dragon', 'merc-lancer']) scene.load.binary(fileKey(n), url(n)); // 직접 그린 것은 공개 그림뿐이다
  }
}

/** 올리고 내릴 그림 하나 */
interface Sheet {
  key: string;
  file: string;
  url: string;
  size: readonly [number, number];
}
const oldSheet = (n: string): Sheet => ({ key: texKey(n), file: fileKey(n), url: url(n), size: REGION_SHEETS[n] });
const newSheet = (n: string): Sheet => ({ key: `cute-${n}`, file: fileKey(`cute-${n}`), url: urlOf(n), size: [CUTE_REGION[n], CUTE_REGION[n]] });

/** 지도에 들어가기 전(장면의 preload): 안 쓰는 그림을 내리고, 쓸 그림을 올린다 */
export function prepareRegion(scene: Phaser.Scene, map: MapDef, party: MercId[]) {
  const { textures, load, cache } = scene;
  if (map.art !== 'lpc') return;
  // 새 그림이 있는 몬스터는 새 그림만 올린다 (예전 그림은 올리지 않아 메모리를 아낀다)
  const cute = willBeCute(scene, map);
  const need = [...new Set(sheetsFor(map, party))].filter((n) => !(cute && alwaysCute(n))).map((n) => (cute && n in CUTE_REGION ? newSheet(n) : oldSheet(n)));
  const keep = new Set(need.map((s) => s.key));
  for (const s of [...Object.keys(REGION_SHEETS).map(oldSheet), ...Object.keys(CUTE_REGION).map(newSheet)]) if (!keep.has(s.key) && textures.exists(s.key)) textures.remove(s.key);

  // 구운 바닥은 최근 몇 곳만
  if (!map.open) recent = [map.id, ...recent.filter((id) => id !== map.id)].slice(0, KEEP_GROUNDS);
  for (const k of textures.getTextureKeys()) if (k.startsWith(GROUND) && !recent.includes(k.slice(GROUND.length).split('-')[0])) textures.remove(k);
  // 변종 색 그림은 이 지역 것만 (요새에 들렀다 돌아올 때를 위해 요새에서는 그대로 둔다)
  const dyed = new Set([...variantsOf(map)].flatMap((id) => ['lpc', 'cute'].map((art) => `${DYED}${art}-${VARIANTS[id].base}-${dyeOf(id)}`)));
  if (!map.safe) for (const k of textures.getTextureKeys()) if (k.startsWith(DYED) && !dyed.has(k)) textures.remove(k);

  // 새 그림 곁에 두려고 다듬은 예전 그림: 다른 지역으로 가면 지운다 (요새에 들렀다 돌아올 때는 남긴다)
  if (!map.safe && softFor !== map.id) {
    softFor = map.id;
    for (const k of textures.getTextureKeys()) if (k.startsWith('cute-old-')) textures.remove(k);
  }

  const urls: string[] = [];
  for (const { key, file: fk, url: address, size: [frameWidth, frameHeight] } of need) {
    if (textures.exists(key)) continue;
    const file = cache.binary.get(fk) as ArrayBuffer | undefined;
    const from = file ? URL.createObjectURL(new Blob([file], { type: 'image/png' })) : address;
    if (file) urls.push(from);
    // 켤 때 못 받은 파일은 다시 받아 본다. 오래 걸리면 그만두고 예전 그림으로 (LpcSkin.for)
    load.spritesheet(key, from, { frameWidth, frameHeight }, { timeout: 8000 } as Phaser.Types.Loader.XHRSettingsObject);
  }
  if (!need.length) return;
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
  const map = (scene as unknown as { map: MapDef }).map;
  const s = n in CUTE_REGION && willBeCute(scene, map) ? newSheet(n) : oldSheet(n);
  if (textures.exists(s.key)) return done();
  const file = cache.binary.get(s.file) as ArrayBuffer | undefined;
  const from = file ? URL.createObjectURL(new Blob([file], { type: 'image/png' })) : s.url;
  load.spritesheet(s.key, from, { frameWidth: s.size[0], frameHeight: s.size[1] }, { timeout: 8000 } as Phaser.Types.Loader.XHRSettingsObject);
  load.once('complete', () => {
    if (file) URL.revokeObjectURL(from);
    done();
  });
  load.start();
}

export function dropSheet(scene: Phaser.Scene, n: string) {
  for (const k of [texKey(n), `cute-${n}`]) if (scene.textures.exists(k)) scene.textures.remove(k);
}

/** 색을 바꿔 만든 그림의 이름 앞머리 */
export const DYED = 'dyed-';
