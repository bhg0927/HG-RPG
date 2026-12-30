/**
 * 장비 데이터: 기본 아이템, 등급, 랜덤 옵션.
 * 수치 조정은 이 파일에서 한다.
 */
import type { PowerId } from './powers';

export type Slot = 'weapon' | 'armor' | 'accessory' | 'helmet' | 'gloves' | 'boots' | 'ring';
/** 부위 성격을 만드는 옵션 (v1.1). 수치는 모두 %, killHp 만 그대로 더하는 값 */
export const OPT_KEYS = ['critDmg', 'mainDmg', 'stateDmg', 'dodgeCd', 'rollDmg', 'trapRes', 'buffMs', 'buffCd', 'potion', 'ultDmg', 'ultCd', 'gold', 'killHp', 'bossDmg', 'guard'] as const;
export type OptKey = (typeof OPT_KEYS)[number];
export type StatKey = 'atk' | 'def' | 'hp' | 'crit' | 'moveSpeed' | 'attackSpeed' | 'mana' | 'manaRegen' | 'manaHit' | 'manaKill' | OptKey;
export type Rarity = 0 | 1 | 2 | 3;
/** 무기 종류 = 싸우는 방식 (검: 빠른 3연타 / 도끼: 느리고 넓고 강한 2연타) */
export type WeaponType = 'sword' | 'axe' | 'staff';
export const WEAPON_LABEL: Record<WeaponType, string> = { sword: '검', axe: '양손 도끼', staff: '마법 지팡이' };

/** 한정 장비가 있는 넓은 지역 */
export type RegionId = 'field' | 'forest' | 'mine' | 'swamp' | 'volcano';

export interface ItemBase {
  id: string;
  name: string;
  slot: Slot;
  /** 0 = 시작 장비, 1 = 초원, 2 = 초소 지하, 3 = 족장, 4 = 검은 숲, 5 = 늑대 굴, 6 = 광산, 7 = 늪, 8 = 화산, 9 = 눈 덮인 고개 */
  tier: number;
  stats: Partial<Record<StatKey, number>>;
  /** 보스만 떨어뜨림 */
  bossOnly?: boolean;
  /** 각성 보스 · 균열 보스만 (보통 보스 전리품에는 안 섞인다) */
  sealed?: boolean;
  /** 상점 기준가 (판매가는 일부) */
  price: number;
  /** 이 지역에서만 나온다 */
  region?: RegionId;
  /** 등급과 상관없이 늘 붙는 고유 효과 (지역 한정 장비) */
  power?: PowerId;
  /** 그 지역의 강적만 떨어뜨린다 */
  king?: boolean;
  /** 그 지역의 거인만 준다 (대장간에서 심장석으로도 만든다) */
  giant?: boolean;
  /** 무기 종류 (무기만, 없으면 검) */
  weapon?: WeaponType;
}

export const ITEM_BASES: ItemBase[] = [
  // 무기
  { id: 'rusty_sword', name: '녹슨 검', slot: 'weapon', tier: 0, stats: { atk: 3 }, price: 10 },
  { id: 'iron_sword', name: '철 검', slot: 'weapon', tier: 1, stats: { atk: 6 }, price: 60 },
  { id: 'goblin_cleaver', name: '고블린 식칼', slot: 'weapon', tier: 2, stats: { atk: 8, crit: 3 }, price: 110 },
  { id: 'knight_longsword', name: '기사의 장검', slot: 'weapon', tier: 3, stats: { atk: 11 }, price: 180 },
  { id: 'chief_greatblade', name: '족장의 대도', slot: 'weapon', tier: 3, stats: { atk: 14, crit: 2 }, bossOnly: true, price: 260 },
  { id: 'blackiron_sword', name: '흑철 검', slot: 'weapon', tier: 4, stats: { atk: 15, crit: 2 }, price: 280 },
  { id: 'moonfang_sword', name: '달송곳니 검', slot: 'weapon', tier: 5, stats: { atk: 19, crit: 4 }, price: 400 },
  // 양손 도끼: 같은 단계 검보다 공격력이 높지만 느리다
  { id: 'woodsman_axe', name: '나무꾼 도끼', slot: 'weapon', tier: 4, stats: { atk: 20 }, price: 260, weapon: 'axe' },
  { id: 'blackiron_axe', name: '흑철 도끼', slot: 'weapon', tier: 5, stats: { atk: 25, def: 2 }, price: 420, weapon: 'axe' },
  { id: 'alpha_cleaver', name: '늑대왕의 도끼', slot: 'weapon', tier: 5, stats: { atk: 29, crit: 3 }, bossOnly: true, price: 560, weapon: 'axe' },
  { id: 'runed_sword', name: '룬새김 검', slot: 'weapon', tier: 6, stats: { atk: 24, crit: 5 }, price: 560 },
  { id: 'mine_breaker', name: '갱도 파쇄 도끼', slot: 'weapon', tier: 6, stats: { atk: 31, def: 3 }, price: 580, weapon: 'axe' },
  { id: 'golem_fist', name: '무쇠심장 대도끼', slot: 'weapon', tier: 6, stats: { atk: 37, hp: 30 }, bossOnly: true, price: 800, weapon: 'axe' },
  { id: 'heartstone_blade', name: '심장석 검', slot: 'weapon', tier: 6, stats: { atk: 29, crit: 7 }, bossOnly: true, price: 800 },
  { id: 'mistsilver_sword', name: '안개은 검', slot: 'weapon', tier: 7, stats: { atk: 29, crit: 6 }, price: 720 },
  { id: 'bog_cleaver', name: '늪지 도끼', slot: 'weapon', tier: 7, stats: { atk: 37, def: 3 }, price: 740, weapon: 'axe' },
  // 마법 지팡이: 멀리서 싸우는 대신 공격력이 낮고, 마나가 많다
  { id: 'apprentice_staff', name: '견습 마법사의 지팡이', slot: 'weapon', tier: 5, stats: { atk: 20, crit: 4, mana: 7 }, price: 420, weapon: 'staff' },
  { id: 'reed_staff', name: '룬석 지팡이', slot: 'weapon', tier: 6, stats: { atk: 24, crit: 5, mana: 8 }, price: 560, weapon: 'staff' },
  { id: 'swampwood_staff', name: '늪나무 지팡이', slot: 'weapon', tier: 7, stats: { atk: 28, crit: 7, mana: 9 }, price: 720, weapon: 'staff' },
  { id: 'obsidian_sword', name: '흑요석 검', slot: 'weapon', tier: 8, stats: { atk: 35, crit: 8 }, price: 900 },
  { id: 'magma_axe', name: '용암 도끼', slot: 'weapon', tier: 8, stats: { atk: 44, def: 4 }, price: 920, weapon: 'axe' },
  { id: 'ember_staff', name: '잉걸불 지팡이', slot: 'weapon', tier: 8, stats: { atk: 33, crit: 9, mana: 10 }, price: 900, weapon: 'staff' },
  { id: 'wyrm_fang', name: '용의 송곳니', slot: 'weapon', tier: 8, stats: { atk: 42, crit: 12 }, bossOnly: true, price: 1400 },
  { id: 'wyrm_cleaver', name: '용 사냥 대도끼', slot: 'weapon', tier: 8, stats: { atk: 52, hp: 60 }, bossOnly: true, price: 1400, weapon: 'axe' },
  { id: 'wyrm_staff', name: '용의 숨결 지팡이', slot: 'weapon', tier: 8, stats: { atk: 40, crit: 14, mana: 10 }, bossOnly: true, price: 1400, weapon: 'staff' },
  { id: 'hydra_staff', name: '세 머리 지팡이', slot: 'weapon', tier: 7, stats: { atk: 34, crit: 9, mana: 9 }, bossOnly: true, price: 1000, weapon: 'staff' },
  // 봉인 수호자 세트 (각성 3단계 이상 · 균열 보스)
  { id: 'seal_blade', name: '봉인 수호자의 검', slot: 'weapon', tier: 8, stats: { atk: 42, crit: 10, hp: 40 }, bossOnly: true, sealed: true, price: 1600 },
  { id: 'seal_axe', name: '봉인 수호자의 도끼', slot: 'weapon', tier: 8, stats: { atk: 52, def: 6 }, bossOnly: true, sealed: true, price: 1600, weapon: 'axe' },
  { id: 'seal_staff', name: '봉인 수호자의 지팡이', slot: 'weapon', tier: 8, stats: { atk: 40, crit: 12, hp: 40, mana: 10 }, bossOnly: true, sealed: true, price: 1600, weapon: 'staff' },
  { id: 'seal_plate', name: '봉인 수호자의 갑주', slot: 'armor', tier: 8, stats: { def: 34, hp: 200 }, bossOnly: true, sealed: true, price: 1600 },
  { id: 'seal_core', name: '봉인석의 심장', slot: 'accessory', tier: 8, stats: { atk: 11, crit: 9, hp: 120 }, bossOnly: true, sealed: true, price: 1600 },
  // 갑옷
  { id: 'padded_armor', name: '누비 갑옷', slot: 'armor', tier: 0, stats: { def: 2, hp: 5 }, price: 15 },
  { id: 'leather_armor', name: '가죽 갑옷', slot: 'armor', tier: 1, stats: { def: 3, hp: 10 }, price: 60 },
  { id: 'chain_mail', name: '사슬 갑옷', slot: 'armor', tier: 2, stats: { def: 6, hp: 20 }, price: 120 },
  { id: 'guard_plate', name: '경비대 판금 갑옷', slot: 'armor', tier: 3, stats: { def: 9, hp: 35 }, price: 200 },
  { id: 'wolfhide_armor', name: '늑대가죽 갑옷', slot: 'armor', tier: 4, stats: { def: 11, hp: 50, moveSpeed: 3 }, price: 290 },
  { id: 'blackiron_plate', name: '흑철 판금 갑옷', slot: 'armor', tier: 5, stats: { def: 15, hp: 70 }, price: 420 },
  { id: 'deepiron_plate', name: '심층철 판금 갑옷', slot: 'armor', tier: 6, stats: { def: 19, hp: 95 }, price: 580 },
  { id: 'scaled_mail', name: '비늘 사슬 갑옷', slot: 'armor', tier: 7, stats: { def: 23, hp: 125 }, price: 740 },
  { id: 'drakescale_plate', name: '드레이크 비늘 갑옷', slot: 'armor', tier: 8, stats: { def: 28, hp: 160 }, price: 920 },
  { id: 'wyrm_plate', name: '흑요 용린 갑옷', slot: 'armor', tier: 8, stats: { def: 32, hp: 220 }, bossOnly: true, price: 1400 },
  { id: 'hydra_scale', name: '히드라 비늘 갑옷', slot: 'armor', tier: 7, stats: { def: 25, hp: 160 }, bossOnly: true, price: 1000 },
  { id: 'alpha_mantle', name: '잿빛 갈기 망토', slot: 'armor', tier: 5, stats: { def: 13, hp: 95, moveSpeed: 5 }, bossOnly: true, price: 540 },
  // 장신구
  { id: 'copper_ring', name: '구리 십자 목걸이', slot: 'accessory', tier: 1, stats: { crit: 3 }, price: 80 },
  { id: 'fang_necklace', name: '송곳니 목걸이', slot: 'accessory', tier: 2, stats: { atk: 2, crit: 3 }, price: 130 },
  { id: 'seal_charm', name: '봉인의 부적', slot: 'accessory', tier: 3, stats: { hp: 25, def: 2 }, price: 190 },
  { id: 'moon_pendant', name: '달빛 펜던트', slot: 'accessory', tier: 4, stats: { crit: 5, hp: 20 }, price: 280 },
  { id: 'hunter_signet', name: '사냥꾼의 인장', slot: 'accessory', tier: 5, stats: { atk: 5, crit: 5 }, price: 400 },
  { id: 'ember_ring', name: '광부의 등불 부적', slot: 'accessory', tier: 6, stats: { atk: 7, crit: 6 }, price: 560 },
  { id: 'cinder_amulet', name: '잿불 부적', slot: 'accessory', tier: 8, stats: { atk: 8, crit: 8, hp: 60 }, price: 900 },
  { id: 'wyrm_heart', name: '용의 심장', slot: 'accessory', tier: 8, stats: { atk: 12, crit: 10, hp: 100 }, bossOnly: true, price: 1400 },
  { id: 'mist_charm', name: '안개 부적', slot: 'accessory', tier: 7, stats: { atk: 6, crit: 7, hp: 40 }, price: 720 },
  // 보스 세트 조각 (각 보스만 떨어뜨림)
  { id: 'chief_hide', name: '족장의 털가죽', slot: 'armor', tier: 3, stats: { def: 10, hp: 45 }, bossOnly: true, price: 260 },
  { id: 'chief_totem', name: '족장의 토템', slot: 'accessory', tier: 3, stats: { atk: 3, hp: 25 }, bossOnly: true, price: 260 },
  { id: 'alpha_fang', name: '늑대왕의 송곳니', slot: 'accessory', tier: 5, stats: { atk: 5, crit: 6 }, bossOnly: true, price: 540 },
  { id: 'golem_plate', name: '무쇠심장 판금', slot: 'armor', tier: 6, stats: { def: 23, hp: 115 }, bossOnly: true, price: 800 },
  { id: 'hydra_eye', name: '히드라의 눈', slot: 'accessory', tier: 7, stats: { atk: 7, crit: 8, hp: 30 }, bossOnly: true, price: 1000 },
  { id: 'golem_heart', name: '무쇠 심장', slot: 'accessory', tier: 6, stats: { hp: 90, def: 6, atk: 4 }, bossOnly: true, price: 780 },
  // 새 부위 넷 (v0.4): 세트 없는 자유 칸. 기본 능력치는 작게, 단계에 비례
  // 투구: 버티기
  { id: 'leather_cap', name: '가죽 모자', slot: 'helmet', tier: 1, stats: { def: 1, hp: 8 }, price: 45 },
  { id: 'guard_helm', name: '경비대 투구', slot: 'helmet', tier: 2, stats: { def: 2, hp: 15 }, price: 85 },
  { id: 'wolf_hat', name: '늑대털 모자', slot: 'helmet', tier: 4, stats: { def: 3, hp: 30 }, price: 200 },
  { id: 'blackiron_helm', name: '흑철 투구', slot: 'helmet', tier: 5, stats: { def: 4, hp: 38 }, price: 290 },
  { id: 'deepiron_helm', name: '심층철 투구', slot: 'helmet', tier: 6, stats: { def: 5, hp: 45 }, price: 400 },
  { id: 'scaled_helm', name: '비늘 투구', slot: 'helmet', tier: 7, stats: { def: 5, hp: 53 }, price: 510 },
  { id: 'drake_helm', name: '드레이크 투구', slot: 'helmet', tier: 8, stats: { def: 6, hp: 60 }, price: 640 },
  // 장갑: 평타
  { id: 'hide_gloves', name: '가죽 장갑', slot: 'gloves', tier: 1, stats: { atk: 1 }, price: 45 },
  { id: 'chain_gloves', name: '사슬 장갑', slot: 'gloves', tier: 2, stats: { atk: 2 }, price: 85 },
  { id: 'wolfclaw_gloves', name: '늑대 발톱 장갑', slot: 'gloves', tier: 4, stats: { atk: 5 }, price: 200 },
  { id: 'blackiron_gauntlets', name: '흑철 건틀릿', slot: 'gloves', tier: 5, stats: { atk: 6 }, price: 290 },
  { id: 'deepiron_gauntlets', name: '심층철 건틀릿', slot: 'gloves', tier: 6, stats: { atk: 7 }, price: 400 },
  { id: 'scaled_gloves', name: '비늘 장갑', slot: 'gloves', tier: 7, stats: { atk: 8 }, price: 510 },
  { id: 'drake_gauntlets', name: '드레이크 건틀릿', slot: 'gloves', tier: 8, stats: { atk: 9 }, price: 640 },
  // 신발: 움직임
  { id: 'leather_boots', name: '가죽 장화', slot: 'boots', tier: 1, stats: { def: 1, hp: 5 }, price: 45 },
  { id: 'scout_boots', name: '정찰병의 장화', slot: 'boots', tier: 2, stats: { def: 1, hp: 10 }, price: 85 },
  { id: 'forest_boots', name: '숲지기 장화', slot: 'boots', tier: 4, stats: { def: 2, hp: 20, moveSpeed: 1 }, price: 200 },
  { id: 'blackiron_boots', name: '흑철 장화', slot: 'boots', tier: 5, stats: { def: 3, hp: 25, moveSpeed: 1 }, price: 290 },
  { id: 'deepiron_boots', name: '심층철 장화', slot: 'boots', tier: 6, stats: { def: 3, hp: 30, moveSpeed: 2 }, price: 400 },
  { id: 'scaled_boots', name: '비늘 장화', slot: 'boots', tier: 7, stats: { def: 4, hp: 35, moveSpeed: 2 }, price: 510 },
  { id: 'drake_boots', name: '드레이크 장화', slot: 'boots', tier: 8, stats: { def: 4, hp: 40, moveSpeed: 2 }, price: 640 },
  // 반지: 공격 조금 · 체력 조금 · 마나 회복
  { id: 'copper_band', name: '구리 반지', slot: 'ring', tier: 1, stats: { atk: 1, hp: 3, manaRegen: 1 }, price: 45 },
  { id: 'silver_ring', name: '은반지', slot: 'ring', tier: 2, stats: { atk: 2, hp: 5, manaRegen: 1 }, price: 85 },
  { id: 'moon_ring', name: '달빛 반지', slot: 'ring', tier: 4, stats: { atk: 4, hp: 10, manaRegen: 1 }, price: 200 },
  { id: 'hunter_ring', name: '사냥꾼의 반지', slot: 'ring', tier: 5, stats: { atk: 5, hp: 13, manaRegen: 1 }, price: 290 },
  { id: 'rune_ring', name: '룬새김 반지', slot: 'ring', tier: 6, stats: { atk: 6, hp: 15, manaRegen: 2 }, price: 400 },
  { id: 'mist_ring', name: '안개 반지', slot: 'ring', tier: 7, stats: { atk: 7, hp: 18, manaRegen: 2 }, price: 510 },
  { id: 'drakefire_ring', name: '드레이크의 불씨 반지', slot: 'ring', tier: 8, stats: { atk: 8, hp: 20, manaRegen: 2 }, price: 640 },
  // 긴 겨울 (9단계)
  { id: 'rime_sword', name: '서릿날 검', slot: 'weapon', tier: 9, stats: { atk: 42, crit: 9 }, price: 1150 },
  { id: 'glacier_axe', name: '빙벽 도끼', slot: 'weapon', tier: 9, stats: { atk: 53, def: 5 }, price: 1180, weapon: 'axe' },
  { id: 'snowlight_staff', name: '눈빛 지팡이', slot: 'weapon', tier: 9, stats: { atk: 40, crit: 10, mana: 11 }, price: 1150, weapon: 'staff' },
  { id: 'winterguard_plate', name: '겨울 파수꾼의 갑옷', slot: 'armor', tier: 9, stats: { def: 34, hp: 195 }, price: 1180 },
  { id: 'icicle_pendant', name: '고드름 목걸이', slot: 'accessory', tier: 9, stats: { atk: 10, crit: 9, hp: 75 }, price: 1150 },
  { id: 'winter_helm', name: '겨울 파수꾼의 투구', slot: 'helmet', tier: 9, stats: { def: 7, hp: 72 }, price: 820 },
  { id: 'rime_gauntlets', name: '서리 건틀릿', slot: 'gloves', tier: 9, stats: { atk: 11 }, price: 820 },
  { id: 'snowfield_boots', name: '눈밭 장화', slot: 'boots', tier: 9, stats: { def: 5, hp: 48, moveSpeed: 2 }, price: 820 },
  { id: 'frost_ring', name: '성에 반지', slot: 'ring', tier: 9, stats: { atk: 10, hp: 24, manaRegen: 2 }, price: 820 },
  // 서리뿔 세트 (큰사슴)
  { id: 'antler_blade', name: '서리뿔 검', slot: 'weapon', tier: 9, stats: { atk: 50, crit: 13 }, bossOnly: true, price: 1800 },
  { id: 'antler_axe', name: '서리뿔 대도끼', slot: 'weapon', tier: 9, stats: { atk: 62, hp: 75 }, bossOnly: true, price: 1800, weapon: 'axe' },
  { id: 'antler_staff', name: '서리뿔 지팡이', slot: 'weapon', tier: 9, stats: { atk: 48, crit: 15, mana: 12 }, bossOnly: true, price: 1800, weapon: 'staff' },
  { id: 'stag_mantle', name: '큰사슴의 갈기 갑주', slot: 'armor', tier: 9, stats: { def: 38, hp: 260 }, bossOnly: true, price: 1800 },
  { id: 'stag_heart', name: '녹지 않는 심장', slot: 'accessory', tier: 9, stats: { atk: 14, crit: 11, hp: 120 }, bossOnly: true, price: 1800 },
  // 마지막 교대 세트 (얼어붙은 부단장)
  { id: 'vice_blade', name: '교대 없는 검', slot: 'weapon', tier: 9, stats: { atk: 54, crit: 13 }, bossOnly: true, price: 2000 },
  { id: 'vice_axe', name: '얼음 깨는 도끼', slot: 'weapon', tier: 9, stats: { atk: 67, hp: 80 }, bossOnly: true, price: 2000, weapon: 'axe' },
  { id: 'vice_staff', name: '망루의 등불 지팡이', slot: 'weapon', tier: 9, stats: { atk: 52, crit: 15, mana: 13 }, bossOnly: true, price: 2000, weapon: 'staff' },
  { id: 'watch_coat', name: '부단장의 외투', slot: 'armor', tier: 9, stats: { def: 41, hp: 280 }, bossOnly: true, price: 2000 },
  { id: 'watch_bell', name: '가라앉은 종', slot: 'accessory', tier: 9, stats: { atk: 15, crit: 12, hp: 130 }, bossOnly: true, price: 2000 },
  // 밤을 끝낸 불 세트 (이름 없는 겨울)
  { id: 'dawn_blade', name: '새벽을 부른 검', slot: 'weapon', tier: 9, stats: { atk: 58, crit: 14 }, bossOnly: true, price: 2300 },
  { id: 'dawn_axe', name: '눈을 녹인 도끼', slot: 'weapon', tier: 9, stats: { atk: 72, hp: 90 }, bossOnly: true, price: 2300, weapon: 'axe' },
  { id: 'dawn_staff', name: '빌린 불의 지팡이', slot: 'weapon', tier: 9, stats: { atk: 56, crit: 16, mana: 14 }, bossOnly: true, price: 2300, weapon: 'staff' },
  { id: 'throne_robe', name: '왕좌에 남은 망토', slot: 'armor', tier: 9, stats: { def: 44, hp: 300 }, bossOnly: true, price: 2300 },
  { id: 'ember_heart', name: '불씨를 품은 얼음', slot: 'accessory', tier: 9, stats: { atk: 16, crit: 13, hp: 140 }, bossOnly: true, price: 2300 },
  // 지역 한정 (넓은 지역마다 다섯, 규칙은 systems/regional.ts). 능력치는 같은 단계 장비와 비슷하고, 정해진 고유 효과가 늘 붙는다
  // 변경 초원
  { id: 'horn_saber', name: '나팔수의 기병도', slot: 'weapon', tier: 2, stats: { atk: 9, crit: 2 }, region: 'field', power: 'frenzy', price: 160 },
  { id: 'slime_crown', name: '왕슬라임의 투구', slot: 'helmet', tier: 2, stats: { def: 2, hp: 18 }, region: 'field', power: 'potionburst', king: true, price: 120 },
  { id: 'raider_gloves', name: '약탈자의 갈고리 장갑', slot: 'gloves', tier: 2, stats: { atk: 2, hp: 4 }, region: 'field', power: 'magnet', price: 110 },
  { id: 'breeze_boots', name: '들바람 장화', slot: 'boots', tier: 2, stats: { def: 1, hp: 8, moveSpeed: 1 }, region: 'field', power: 'doubleroll', price: 110 },
  { id: 'clover_charm', name: '네잎 부적', slot: 'accessory', tier: 2, stats: { crit: 3, hp: 15 }, region: 'field', power: 'midas', price: 160 },
  { id: 'mossrock_mail', name: '이끼바위 갑옷', slot: 'armor', tier: 4, stats: { def: 13, hp: 58 }, region: 'field', power: 'stoneskin', giant: true, price: 380 },
  { id: 'giantstep_boots', name: '거인의 발걸음', slot: 'boots', tier: 4, stats: { def: 3, hp: 24 }, region: 'field', power: 'stomp', giant: true, price: 280 },
  // 거인 장비: 숲 · 광산 · 늪 · 화산 (그 지역의 다른 한정 장비와 부위가 겹치지 않게)
  { id: 'moonhide_hood', name: '달가죽 두건', slot: 'helmet', tier: 5, stats: { def: 4, hp: 40 }, region: 'forest', power: 'moonhowl', giant: true, price: 400 },
  { id: 'moonpaw_boots', name: '달빛 발바닥', slot: 'boots', tier: 5, stats: { def: 2, hp: 22, moveSpeed: 2 }, region: 'forest', power: 'moonstep', giant: true, price: 400 },
  { id: 'geode_ring', name: '수정심 반지', slot: 'ring', tier: 6, stats: { atk: 6, hp: 16, manaRegen: 2 }, region: 'mine', power: 'flawless', giant: true, price: 540 },
  { id: 'bedrock_boots', name: '암반 장화', slot: 'boots', tier: 6, stats: { def: 5, hp: 36 }, region: 'mine', power: 'steadfast', giant: true, price: 540 },
  { id: 'mirescale_helm', name: '어미 비늘 투구', slot: 'helmet', tier: 7, stats: { def: 5, hp: 56 }, region: 'swamp', power: 'regrowth', giant: true, price: 690 },
  { id: 'mirefang_gloves', name: '늪독니 장갑', slot: 'gloves', tier: 7, stats: { atk: 8 }, region: 'swamp', power: 'venomtouch', giant: true, price: 690 },
  { id: 'magma_fists', name: '용암 주먹', slot: 'gloves', tier: 8, stats: { atk: 9, hp: 5 }, region: 'volcano', power: 'unbroken', giant: true, price: 860 },
  { id: 'coreflame_charm', name: '타오르는 심장 부적', slot: 'accessory', tier: 8, stats: { atk: 8, crit: 8, hp: 70 }, region: 'volcano', power: 'cinderheart', giant: true, price: 1200 },
  // 검은 숲
  { id: 'howl_axe', name: '울부짖는 도끼', slot: 'weapon', tier: 4, stats: { atk: 20, crit: 2 }, region: 'forest', power: 'execute', price: 320, weapon: 'axe' },
  { id: 'bramble_mail', name: '가시덤불 갑옷', slot: 'armor', tier: 4, stats: { def: 12, hp: 50 }, region: 'forest', power: 'thorns', price: 340 },
  { id: 'owl_pendant', name: '밤올빼미 펜던트', slot: 'accessory', tier: 4, stats: { atk: 2, crit: 5 }, region: 'forest', power: 'ambush', price: 330 },
  { id: 'trapper_gloves', name: '덫 사냥꾼의 장갑', slot: 'gloves', tier: 4, stats: { atk: 5, hp: 5 }, region: 'forest', power: 'weakspot', price: 240 },
  { id: 'silverfang_ring', name: '은빛 송곳니 반지', slot: 'ring', tier: 4, stats: { atk: 5, hp: 8, manaRegen: 1 }, region: 'forest', power: 'quickaux', king: true, price: 240 },
  // 버려진 광산
  { id: 'foreman_pick', name: '작업반장의 곡괭이 도끼', slot: 'weapon', tier: 6, stats: { atk: 32, hp: 15 }, region: 'mine', power: 'quake', price: 680, weapon: 'axe' },
  { id: 'crystal_plate', name: '수정 판금 갑옷', slot: 'armor', tier: 6, stats: { def: 20, hp: 90 }, region: 'mine', power: 'aegis', price: 680 },
  { id: 'lamp_helm', name: '등불 투구', slot: 'helmet', tier: 6, stats: { def: 4, hp: 55 }, region: 'mine', power: 'recover', price: 480 },
  { id: 'powder_charm', name: '화약 주머니 부적', slot: 'accessory', tier: 6, stats: { atk: 8, crit: 5 }, region: 'mine', power: 'corpseblast', price: 660 },
  { id: 'bone_gauntlets', name: '왕해골의 손', slot: 'gloves', tier: 6, stats: { atk: 8 }, region: 'mine', power: 'giantslayer', king: true, price: 480 },
  // 안개 늪
  { id: 'wisp_staff', name: '도깨비불 지팡이', slot: 'weapon', tier: 7, stats: { atk: 29, crit: 6, mana: 9 }, region: 'swamp', power: 'chain', price: 860, weapon: 'staff' },
  { id: 'toadking_hide', name: '왕두꺼비 가죽 갑옷', slot: 'armor', tier: 7, stats: { def: 22, hp: 140 }, region: 'swamp', power: 'laststand', king: true, price: 880 },
  { id: 'leech_charm', name: '거머리 부적', slot: 'accessory', tier: 7, stats: { atk: 6, crit: 6, hp: 50 }, region: 'swamp', power: 'leech', price: 860 },
  { id: 'reed_boots', name: '갈대 장화', slot: 'boots', tier: 7, stats: { def: 3, hp: 35, moveSpeed: 3 }, region: 'swamp', power: 'frostwake', price: 610 },
  { id: 'drowned_ring', name: '가라앉은 종의 반지', slot: 'ring', tier: 7, stats: { atk: 7, hp: 20, manaRegen: 2 }, region: 'swamp', power: 'resonant', price: 610 },
  // 잿불 화산
  { id: 'cinder_blade', name: '잿불 갈래검', slot: 'weapon', tier: 8, stats: { atk: 36, crit: 7 }, region: 'volcano', power: 'ignite', price: 1080 },
  { id: 'ashwalker_mail', name: '재걸음 갑옷', slot: 'armor', tier: 8, stats: { def: 28, hp: 150, moveSpeed: 2 }, region: 'volcano', power: 'flametrail', price: 1100 },
  { id: 'obsidian_helm', name: '흑요석 뿔투구', slot: 'helmet', tier: 8, stats: { def: 7, hp: 55 }, region: 'volcano', power: 'ironwill', price: 760 },
  { id: 'spark_boots', name: '불티 장화', slot: 'boots', tier: 8, stats: { def: 4, hp: 35, moveSpeed: 3 }, region: 'volcano', power: 'perfect', price: 760 },
  { id: 'lavadrake_ring', name: '용암 드레이크의 반지', slot: 'ring', tier: 8, stats: { atk: 9, hp: 18, manaRegen: 2 }, region: 'volcano', power: 'afterglow', king: true, price: 760 },
];

export const BASE_BY_ID: Record<string, ItemBase> = Object.fromEntries(ITEM_BASES.map((b) => [b.id, b]));

export interface RarityDef {
  name: string;
  color: string;
  /** 기본 능력치 배율 */
  mult: number;
  /** 랜덤 옵션 개수 */
  affixes: number;
  /** 뽑힐 가중치 */
  weight: number;
}

/** 각성한 장비의 기본 능력치 배율 (원래 단계 → 최종 단계 보스 장비 수준) */
export const AWK_MULT: Record<number, number> = { 3: 3, 5: 1.8, 6: 1.4, 7: 1.2 };

/** 승급한 장비의 기본 능력치 배율 (8단계 → 9단계) */
export const RISE_MULT = 1.2;

export const RARITIES: RarityDef[] = [
  { name: '일반', color: '#d9d4c7', mult: 1, affixes: 0, weight: 70 },
  { name: '고급', color: '#6fdc6f', mult: 1.15, affixes: 1, weight: 22 },
  { name: '희귀', color: '#5aa9ff', mult: 1.3, affixes: 2, weight: 7 },
  { name: '전설', color: '#ffb43a', mult: 1.4, affixes: 3, weight: 1 },
];

export const STAT_LABEL: Record<StatKey, string> = {
  atk: '공격력',
  def: '방어력',
  hp: '최대 체력',
  crit: '치명타',
  moveSpeed: '이동 속도',
  attackSpeed: '공격 속도',
  mana: '최대 마나',
  manaRegen: '초당 마나 회복',
  manaHit: '적중 시 마나',
  manaKill: '처치 시 마나',
  critDmg: '치명타 피해',
  mainDmg: '주공격 피해',
  stateDmg: '상태 피해',
  dodgeCd: '구르기 대기',
  rollDmg: '구른 뒤 2초간 피해',
  trapRes: '함정 · 장판 피해',
  buffMs: '버프 지속',
  buffCd: '버프 대기',
  potion: '물약 회복',
  ultDmg: '궁극기 피해',
  ultCd: '궁극기 대기',
  gold: '골드',
  killHp: '처치 시 체력',
  bossDmg: '보스 피해',
  guard: '받는 피해',
};

/** % 로 표시하는 능력치 */
export const PERCENT_STATS: ReadonlySet<StatKey> = new Set<StatKey>(['crit', 'moveSpeed', 'attackSpeed', ...OPT_KEYS.filter((k) => k !== 'killHp')]);
/** 줄어들수록 좋은 능력치 (값은 양수로 두고 − 로 보여 준다) */
export const MINUS_STATS: ReadonlySet<StatKey> = new Set<StatKey>(['dodgeCd', 'trapRes', 'buffCd', 'ultCd', 'guard']);

/** 랜덤 옵션 범위. 실제 값 = (min~max) + perTier × 아이템 단계를 반올림. 칸이 일곱이라 하나하나는 작다 */
export const AFFIXES: Record<StatKey, { min: number; max: number; perTier: number; /** 뽑힐 가중치 (기본 1) */ weight?: number }> = {
  atk: { min: 0, max: 1.5, perTier: 0.5 },
  def: { min: 0, max: 1.5, perTier: 0.5 },
  hp: { min: 1, max: 6.5, perTier: 2.5 },
  crit: { min: 0.5, max: 2, perTier: 0.5 },
  moveSpeed: { min: 1, max: 3, perTier: 0.5 },
  attackSpeed: { min: 1, max: 3, perTier: 0.5 },
  mana: { min: 2, max: 7, perTier: 1.2 },
  manaRegen: { min: 0.5, max: 1.6, perTier: 0.12 },
  manaHit: { min: 0.5, max: 1.5, perTier: 0.12 },
  manaKill: { min: 1, max: 3, perTier: 0.4 },
  critDmg: { min: 2.4, max: 6.4, perTier: 0.7 },
  mainDmg: { min: 1.8, max: 4, perTier: 0.5 },
  stateDmg: { min: 3, max: 7.8, perTier: 0.9 },
  dodgeCd: { min: 2.3, max: 6.4, perTier: 0.7 },
  rollDmg: { min: 3, max: 7.6, perTier: 0.8 },
  trapRes: { min: 4.5, max: 13, perTier: 1.5 },
  buffMs: { min: 3, max: 7.8, perTier: 0.9 },
  buffCd: { min: 2.4, max: 5.2, perTier: 0.6 },
  potion: { min: 4.5, max: 13, perTier: 1.5 },
  ultDmg: { min: 3, max: 7.8, perTier: 0.9 },
  ultCd: { min: 1.5, max: 4, perTier: 0.5 },
  gold: { min: 4, max: 10.4, perTier: 1.2 },
  killHp: { min: 1, max: 5.6, perTier: 0.8 },
  bossDmg: { min: 2.4, max: 5.2, perTier: 0.6 },
  guard: { min: 0.7, max: 2.6, perTier: 0.3 },
};

/** 일곱 칸을 다 더했을 때의 상한 */
export const OPT_CAP: Record<OptKey, number> = { critDmg: 30, mainDmg: 20, stateDmg: 30, dodgeCd: 20, rollDmg: 20, trapRes: 50, buffMs: 20, buffCd: 15, potion: 40, ultDmg: 20, ultCd: 10, gold: 40, killHp: 30, bossDmg: 20, guard: 8 };
/** 「구른 뒤 피해」가 이어지는 시간 */
export const ROLL_DMG_MS = 2000;

/** 부위마다 나오는 옵션. own = 그 부위의 성격 (희귀부터 「전용 옵션」 한 줄은 여기서만 나온다) */
export const SLOT_AFFIXES: Record<Slot, { own: readonly OptKey[]; common: readonly StatKey[] }> = {
  weapon: { own: ['mainDmg', 'bossDmg', 'critDmg'], common: ['atk', 'crit', 'attackSpeed', 'manaHit'] },
  armor: { own: ['guard', 'killHp', 'trapRes'], common: ['hp', 'def', 'manaRegen'] },
  accessory: { own: ['gold', 'killHp', 'bossDmg'], common: ['atk', 'hp', 'crit', 'manaKill'] },
  helmet: { own: ['buffMs', 'buffCd', 'potion'], common: ['hp', 'def', 'mana', 'manaRegen'] },
  gloves: { own: ['critDmg', 'mainDmg', 'stateDmg'], common: ['atk', 'crit', 'attackSpeed', 'manaHit'] },
  boots: { own: ['dodgeCd', 'rollDmg', 'trapRes'], common: ['moveSpeed', 'def', 'hp', 'attackSpeed'] },
  ring: { own: ['ultDmg', 'ultCd', 'stateDmg'], common: ['atk', 'crit', 'mana', 'manaRegen', 'manaHit', 'manaKill'] },
};
/** 전용 옵션 줄이 붙는 가장 낮은 등급 */
export const OWN_RARITY = 2;
export const slotPool = (slot: Slot): StatKey[] => [...SLOT_AFFIXES[slot].own, ...SLOT_AFFIXES[slot].common];

export const affixWeight = (stat: StatKey) => AFFIXES[stat].weight ?? 1;

/** 옵션 수치 뽑기 (roll 0~1) */
export function rollAffix(stat: StatKey, tier: number, roll: number): Affix {
  const d = AFFIXES[stat];
  return { stat, value: Math.max(1, Math.round(d.min + (d.max - d.min) * roll + d.perTier * tier)) };
}

/** 그 단계에서 나올 수 있는 가장 낮은 · 높은 값 */
export function affixRange(stat: StatKey, tier: number): [number, number] {
  return [rollAffix(stat, tier, 0).value, rollAffix(stat, tier, 1).value];
}

/** 그 단계에서 옵션 하나의 평균값 */
export function affixAverage(stat: StatKey, tier: number): number {
  const d = AFFIXES[stat];
  return (d.min + d.max) / 2 + d.perTier * tier;
}

export const SLOT_LABEL: Record<Slot, string> = { weapon: '무기', armor: '갑옷', accessory: '장신구', helmet: '투구', gloves: '장갑', boots: '신발', ring: '반지' };
export const SLOTS: Slot[] = ['weapon', 'armor', 'accessory', 'helmet', 'gloves', 'boots', 'ring'];
/** v0.4 에 생긴 칸: 세트가 없고 강화 비용이 절반 */
export const EXTRA_SLOTS: readonly Slot[] = ['helmet', 'gloves', 'boots', 'ring'];

export interface Affix {
  stat: StatKey;
  value: number;
  /** 부위 전용 옵션 줄 */
  own?: true;
}

export interface Item {
  uid: string;
  base: string;
  rarity: Rarity;
  /** 옵션 수치를 정한 단계 */
  tier: number;
  affixes: Affix[];
  /** 강화 수치 +0 ~ +10 */
  plus: number;
  /** 전설 고유 효과 */
  power?: PowerId;
  /** 각성한 보스가 떨어뜨린 세트 조각: 기본 능력치가 최종 단계만큼 올라간다 */
  awk?: boolean;
  /** 승급: 8단계(또는 각성한) 장비의 기본 능력치를 9단계만큼 올렸다 */
  up?: boolean;
  /** 박은 보석 (예: 'ruby3'). 홈 수는 등급으로 정해진다 */
  gems?: string[];
}

export const MAX_PLUS = 10;
