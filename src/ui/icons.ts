/**
 * 장비 아이콘 (HTML 화면용).
 * public/assets/items.png: 34×34 칸, 한 줄에 10개. 아래 목록의 순서가 곧 그림판의 순서다.
 * 원본은 7Soul1 의 「496 pixel art icons」 (CC0) 이고, 재질에 맞게 색만 바꿨다.
 */
import { MATERIAL_IDS, type MaterialId } from '../data/crafting';
import { GEM_MAX_GRADE, GEM_TYPES } from '../data/gems';
import { BASE_BY_ID, type Item } from '../data/items';

const SHEET = 'assets/items.png';
/** 재료 8종 · 동전 · 물약 / 보석 4종 × 5등급 / 나중에 생긴 재료 (같은 34×34 칸) */
const LOOT = 'assets/loot.png';
export const ICON_PX = 34;
export const ICON_SHEETS = { items: SHEET, loot: LOOT };
const COLS = 10;

/** 그림판에 놓인 순서 */
export const ICON_ORDER = [
  'rusty_sword', 'iron_sword', 'goblin_cleaver', 'knight_longsword', 'chief_greatblade', 'blackiron_sword', 'moonfang_sword', 'runed_sword', 'heartstone_blade', 'mistsilver_sword',
  'obsidian_sword', 'wyrm_fang', 'seal_blade', 'woodsman_axe', 'blackiron_axe', 'alpha_cleaver', 'mine_breaker', 'golem_fist', 'bog_cleaver', 'magma_axe',
  'wyrm_cleaver', 'seal_axe', 'apprentice_staff', 'reed_staff', 'swampwood_staff', 'hydra_staff', 'ember_staff', 'wyrm_staff', 'seal_staff', 'padded_armor',
  'leather_armor', 'chain_mail', 'guard_plate', 'wolfhide_armor', 'alpha_mantle', 'blackiron_plate', 'deepiron_plate', 'scaled_mail', 'hydra_scale', 'drakescale_plate',
  'wyrm_plate', 'seal_plate', 'chief_hide', 'golem_plate', 'copper_ring', 'fang_necklace', 'seal_charm', 'moon_pendant', 'hunter_signet', 'ember_ring',
  'golem_heart', 'mist_charm', 'cinder_amulet', 'wyrm_heart', 'seal_core', 'chief_totem', 'alpha_fang', 'hydra_eye', 'leather_cap', 'guard_helm',
  'wolf_hat', 'blackiron_helm', 'deepiron_helm', 'scaled_helm', 'drake_helm', 'hide_gloves', 'chain_gloves', 'wolfclaw_gloves', 'blackiron_gauntlets', 'deepiron_gauntlets',
  'scaled_gloves', 'drake_gauntlets', 'leather_boots', 'scout_boots', 'forest_boots', 'blackiron_boots', 'deepiron_boots', 'scaled_boots', 'drake_boots', 'copper_band',
  'silver_ring', 'moon_ring', 'hunter_ring', 'rune_ring', 'mist_ring', 'drakefire_ring', 'horn_saber', 'slime_crown', 'raider_gloves', 'breeze_boots',
  'clover_charm', 'howl_axe', 'bramble_mail', 'owl_pendant', 'trapper_gloves', 'silverfang_ring', 'foreman_pick', 'crystal_plate', 'lamp_helm', 'powder_charm',
  'bone_gauntlets', 'wisp_staff', 'toadking_hide', 'leech_charm', 'reed_boots', 'drowned_ring', 'cinder_blade', 'ashwalker_mail', 'obsidian_helm', 'spark_boots',
  'lavadrake_ring', 'mossrock_mail', 'giantstep_boots',
  'moonhide_hood', 'moonpaw_boots', 'geode_ring', 'bedrock_boots', 'mirescale_helm', 'mirefang_gloves', 'magma_fists', 'coreflame_charm',
  // 긴 겨울
  'rime_sword', 'glacier_axe', 'snowlight_staff', 'winterguard_plate', 'icicle_pendant', 'winter_helm', 'rime_gauntlets', 'snowfield_boots', 'frost_ring',
  'antler_blade', 'antler_axe', 'antler_staff', 'stag_mantle', 'stag_heart',
  'vice_blade', 'vice_axe', 'vice_staff', 'watch_coat', 'watch_bell',
  'dawn_blade', 'dawn_axe', 'dawn_staff', 'throne_robe', 'ember_heart',
];

/** 목록에 없는 새 장비가 생기면 종류별 기본 그림을 쓴다 */
const FALLBACK: Record<string, string> = { sword: 'iron_sword', axe: 'woodsman_axe', staff: 'apprentice_staff', armor: 'leather_armor', accessory: 'copper_ring', helmet: 'leather_cap', gloves: 'hide_gloves', boots: 'leather_boots', ring: 'copper_band' };

const INDEX = new Map(ICON_ORDER.map((id, i) => [id, i]));

// 가방을 처음 열 때 그림이 늦게 뜨지 않게 미리 받아 둔다
if (typeof Image !== 'undefined') for (const url of [SHEET, LOOT]) new Image().src = url;

/** 그림판(loot.png)에 놓인 순서 */
export const LOOT_ORDER: string[] = [...MATERIAL_IDS.filter((m) => m !== 'rime'), 'coin', 'potion', ...GEM_TYPES.flatMap((t) => Array.from({ length: GEM_MAX_GRADE }, (_, i) => `${t}${i + 1}`)), 'rime'];

function cell(url: string, i: number, cls: string): string {
  return `<span class="ico sheet ${cls}" style="background-image:url(${url});--c:${i % COLS};--r:${Math.floor(i / COLS)}"></span>`;
}

/** 재료 · 보석(예: 'ruby3') 아이콘 */
export function lootHtml(id: MaterialId | string, extraCls = ''): string {
  return cell(LOOT, Math.max(0, LOOT_ORDER.indexOf(id)), `loot ${extraCls}`);
}

/** items.png 에서의 칸 번호 (목록에 없으면 종류별 기본 그림) */
export function itemFrame(baseId: string): number {
  const b = BASE_BY_ID[baseId];
  return INDEX.get(baseId) ?? INDEX.get(b ? FALLBACK[b.slot === 'weapon' ? (b.weapon ?? 'sword') : b.slot] : 'copper_ring')!;
}

/** 아이템 기본형 id → 아이콘 <span>. 크기는 CSS 의 --s 로 정한다 */
export function iconHtml(baseId: string, extraCls = ''): string {
  if (!BASE_BY_ID[baseId]) return `<span class="ico ${extraCls}"></span>`;
  return cell(SHEET, itemFrame(baseId), extraCls);
}

export function itemIcon(item: Item, extraCls = ''): string {
  return iconHtml(item.base, extraCls);
}
