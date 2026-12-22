/**
 * 장비 아이콘 (HTML 화면용).
 * - 무기: Kenney Tiny Dungeon 시트의 칸을 CSS 배경으로 잘라 쓰고, 필터로 금속 색을 바꾼다.
 * - 갑옷 · 장신구: 시트에 없어서 16×16 픽셀 그림을 코드로 그려 data URL 로 만든다.
 */
import { BASE_BY_ID, type Item } from '../data/items';

const SHEET = 'assets/kenney/tiny-dungeon.png';
const COLS = 12;

/** 무기 아이콘: [시트 칸 번호, CSS 필터] */
const WEAPON_ICON: Record<string, [number, string?]> = {
  rusty_sword: [107],
  iron_sword: [104],
  goblin_cleaver: [105],
  knight_longsword: [106],
  chief_greatblade: [106, 'sepia(1) saturate(2.5) hue-rotate(-20deg) brightness(0.95)'],
  blackiron_sword: [104, 'brightness(0.55) contrast(1.3)'],
  moonfang_sword: [105, 'sepia(1) saturate(2) hue-rotate(170deg) brightness(1.1)'],
  woodsman_axe: [119],
  blackiron_axe: [119, 'brightness(0.55) contrast(1.3)'],
  alpha_cleaver: [118, 'sepia(1) saturate(1.5) hue-rotate(-10deg)'],
  runed_sword: [106, 'sepia(1) saturate(2.5) hue-rotate(140deg)'],
  mine_breaker: [117],
  golem_fist: [117, 'sepia(1) saturate(3) hue-rotate(-30deg) brightness(1.05)'],
  heartstone_blade: [106, 'sepia(1) saturate(3) hue-rotate(-40deg)'],
  mistsilver_sword: [104, 'brightness(1.3) contrast(0.9)'],
  bog_cleaver: [118, 'sepia(1) saturate(2.5) hue-rotate(50deg)'],
  apprentice_staff: [129],
  reed_staff: [130],
  swampwood_staff: [129, 'hue-rotate(-160deg)'],
  hydra_staff: [130, 'hue-rotate(-90deg) saturate(1.5)'],
  obsidian_sword: [106, 'brightness(0.5) sepia(0.6) hue-rotate(230deg) saturate(2) contrast(1.3)'],
  magma_axe: [118, 'sepia(1) saturate(4) hue-rotate(-35deg)'],
  ember_staff: [130, 'hue-rotate(170deg) saturate(2)'],
  wyrm_fang: [105, 'sepia(1) saturate(4) hue-rotate(-45deg) contrast(1.2)'],
  wyrm_cleaver: [118, 'brightness(0.5) sepia(1) saturate(5) hue-rotate(-40deg) contrast(1.4)'],
  wyrm_staff: [129, 'hue-rotate(80deg) saturate(2.5)'],
  seal_blade: [106, 'sepia(1) saturate(3) hue-rotate(210deg) brightness(1.1)'],
  seal_axe: [118, 'sepia(1) saturate(3) hue-rotate(210deg) brightness(1.1)'],
  seal_staff: [130, 'hue-rotate(80deg) saturate(1.6) brightness(1.15)'],
};
const WEAPON_FALLBACK: Record<string, number> = { sword: 104, axe: 119, staff: 129 };

const ARMOR = [
  '................',
  '....OO....OO....',
  '...OaaO..OaaO...',
  '..OaLaaOOaaLaO..',
  '.OaLaaaaaaaaaaO.',
  '.OaaaaaDDaaaaaO.',
  '.OOaaaaDDaaaaOO.',
  '..OaaaaDDaaaaO..',
  '..OaaaaDDaaaaO..',
  '..OaaaaaaaaaaO..',
  '..ObbbbkbbbbbO..',
  '..OaaaaaaaaaaO..',
  '..OaaaaaaaaaaO..',
  '...OaaaDDaaaO...',
  '....OOOOOOOO....',
  '................',
];
const RING = [
  '................',
  '......OOOO......',
  '.....OgGggO.....',
  '.....OgggdO.....',
  '....OOmOOmOO....',
  '...OmO....OmO...',
  '..OmO......OmO..',
  '..OmO......OmO..',
  '..OmO......OmO..',
  '..OmO......OmO..',
  '...OmO....OmO...',
  '....OOmmmmOO....',
  '......OOOO......',
  '................',
  '................',
  '................',
];
const AMULET = [
  '..O..........O..',
  '..Om........mO..',
  '...Om......mO...',
  '....Om....mO....',
  '.....Om..mO.....',
  '......OmmO......',
  '.....OOmmOO.....',
  '....OgGgggdO....',
  '...OgGgggggdO...',
  '...OggggggddO...',
  '....OgggggdO....',
  '.....OgggdO.....',
  '......OgdO......',
  '.......OO.......',
  '................',
  '................',
];

/** 갑옷 색: [바탕, 밝은 곳, 무늬, 허리띠] */
const ARMOR_COLORS: Record<string, [string, string, string, string]> = {
  padded_armor: ['#b8a07a', '#d8c49a', '#8a7454', '#6a4a2a'],
  leather_armor: ['#9a6a3a', '#c08a50', '#6a4220', '#3a2a1a'],
  chain_mail: ['#9aa4b0', '#d0d8e0', '#6a7480', '#5a3a1a'],
  guard_plate: ['#a8b4c8', '#e8f0ff', '#5a6a8a', '#8a2a2a'],
  wolfhide_armor: ['#8a8070', '#b8ac98', '#5a5040', '#3a2a1a'],
  alpha_mantle: ['#c8c0b0', '#f0e8d8', '#7a7060', '#6a1a1a'],
  blackiron_plate: ['#4a4a54', '#7a7a88', '#2a2a30', '#8a6a2a'],
  deepiron_plate: ['#3a5a64', '#6a9aa8', '#1e3a40', '#c8a040'],
  scaled_mail: ['#4e7a44', '#8ab870', '#2e4a24', '#5a3a1a'],
  hydra_scale: ['#3a8a6a', '#7ad0a0', '#1e5a40', '#c8c080'],
  drakescale_plate: ['#a8402a', '#e07050', '#6a2010', '#2a1a14'],
  wyrm_plate: ['#2e2836', '#5a5068', '#ff7a2a', '#c8a040'],
  seal_plate: ['#5a4a8a', '#a08ae0', '#e0d0ff', '#c8a040'],
};
/** 장신구: [모양, 금속, 보석] */
const TRINKET: Record<string, ['ring' | 'amulet', string, string]> = {
  copper_ring: ['ring', '#c87a3a', '#e0e0e0'],
  fang_necklace: ['amulet', '#8a6a4a', '#f0ead8'],
  seal_charm: ['amulet', '#c8a040', '#5ab0ff'],
  moon_pendant: ['amulet', '#d0d8e0', '#b8d8ff'],
  hunter_signet: ['ring', '#c8a040', '#4ac060'],
  ember_ring: ['ring', '#c8a040', '#ff6a2a'],
  golem_heart: ['amulet', '#7a7a88', '#ff9a40'],
  mist_charm: ['amulet', '#a8c890', '#9ad04a'],
  cinder_amulet: ['amulet', '#4a3a3a', '#ff7a2a'],
  wyrm_heart: ['amulet', '#2e2836', '#ff3a2a'],
  seal_core: ['amulet', '#c8a040', '#b48aff'],
};

const cache = new Map<string, string>();

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function paint(key: string, rows: string[], pal: Record<string, string>): string {
  const hit = cache.get(key);
  if (hit) return hit;
  let url = '';
  try {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    rows.forEach((row, y) => {
      for (let x = 0; x < 16; x++) {
        const col = pal[row[x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    });
    url = c.toDataURL();
  } catch {
    url = '';
  }
  cache.set(key, url);
  return url;
}

function spriteStyle(frame: number, filter?: string) {
  const c = frame % COLS;
  const r = Math.floor(frame / COLS);
  return `background-image:url(${SHEET});--c:${c};--r:${r};${filter ? `filter:${filter};` : ''}`;
}

/** 아이템 기본형 id → 아이콘 <span>. 크기는 CSS 의 --s 로 정한다 */
export function iconHtml(baseId: string, extraCls = ''): string {
  const b = BASE_BY_ID[baseId];
  if (!b) return `<span class="ico ${extraCls}"></span>`;
  if (b.slot === 'weapon') {
    const [frame, filter] = WEAPON_ICON[baseId] ?? [WEAPON_FALLBACK[b.weapon ?? 'sword']];
    return `<span class="ico sheet ${extraCls}" style="${spriteStyle(frame, filter)}"></span>`;
  }
  let url: string;
  if (b.slot === 'armor') {
    const [a, l, d, belt] = ARMOR_COLORS[baseId] ?? ARMOR_COLORS.leather_armor;
    url = paint(baseId, ARMOR, { O: '#140f0a', a, L: l, D: d, b: belt, k: '#e8c860' });
  } else {
    const [shape, metal, gem] = TRINKET[baseId] ?? ['ring', '#c8a040', '#5ab0ff'];
    url = paint(baseId, shape === 'ring' ? RING : AMULET, { O: '#140f0a', m: metal, g: gem, G: shade(gem, 1.5), d: shade(gem, 0.6) });
  }
  return `<span class="ico ${extraCls}" style="background-image:url(${url})"></span>`;
}

export function itemIcon(item: Item, extraCls = ''): string {
  return iconHtml(item.base, extraCls);
}
