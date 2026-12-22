/**
 * 장비 아이콘 (HTML 화면용).
 * public/assets/items.png: 34×34 칸, 한 줄에 10개. 아래 목록의 순서가 곧 그림판의 순서다.
 * 원본은 7Soul1 의 「496 pixel art icons」 (CC0) 이고, 재질에 맞게 색만 바꿨다.
 */
import { BASE_BY_ID, type Item } from '../data/items';

const SHEET = 'assets/items.png';
const COLS = 10;

/** 그림판에 놓인 순서 */
export const ICON_ORDER = [
  'rusty_sword', 'iron_sword', 'goblin_cleaver', 'knight_longsword', 'chief_greatblade', 'blackiron_sword', 'moonfang_sword', 'runed_sword', 'heartstone_blade', 'mistsilver_sword',
  'obsidian_sword', 'wyrm_fang', 'seal_blade', 'woodsman_axe', 'blackiron_axe', 'alpha_cleaver', 'mine_breaker', 'golem_fist', 'bog_cleaver', 'magma_axe',
  'wyrm_cleaver', 'seal_axe', 'apprentice_staff', 'reed_staff', 'swampwood_staff', 'hydra_staff', 'ember_staff', 'wyrm_staff', 'seal_staff', 'padded_armor',
  'leather_armor', 'chain_mail', 'guard_plate', 'wolfhide_armor', 'alpha_mantle', 'blackiron_plate', 'deepiron_plate', 'scaled_mail', 'hydra_scale', 'drakescale_plate',
  'wyrm_plate', 'seal_plate', 'chief_hide', 'golem_plate', 'copper_ring', 'fang_necklace', 'seal_charm', 'moon_pendant', 'hunter_signet', 'ember_ring',
  'golem_heart', 'mist_charm', 'cinder_amulet', 'wyrm_heart', 'seal_core', 'chief_totem', 'alpha_fang', 'hydra_eye',
];

/** 목록에 없는 새 장비가 생기면 종류별 기본 그림을 쓴다 */
const FALLBACK: Record<string, string> = { sword: 'iron_sword', axe: 'woodsman_axe', staff: 'apprentice_staff', armor: 'leather_armor', accessory: 'copper_ring' };

const INDEX = new Map(ICON_ORDER.map((id, i) => [id, i]));

// 가방을 처음 열 때 그림이 늦게 뜨지 않게 미리 받아 둔다
if (typeof Image !== 'undefined') new Image().src = SHEET;

/** 아이템 기본형 id → 아이콘 <span>. 크기는 CSS 의 --s 로 정한다 */
export function iconHtml(baseId: string, extraCls = ''): string {
  const b = BASE_BY_ID[baseId];
  if (!b) return `<span class="ico ${extraCls}"></span>`;
  const i = INDEX.get(baseId) ?? INDEX.get(FALLBACK[b.slot === 'weapon' ? (b.weapon ?? 'sword') : b.slot])!;
  return `<span class="ico sheet ${extraCls}" style="background-image:url(${SHEET});--c:${i % COLS};--r:${Math.floor(i / COLS)}"></span>`;
}

export function itemIcon(item: Item, extraCls = ''): string {
  return iconHtml(item.base, extraCls);
}
