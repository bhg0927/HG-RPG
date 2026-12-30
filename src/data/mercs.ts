/**
 * 용병 (요새의 용병대장에게 고용). 따라다니며 자동으로 싸운다.
 * 맞지 않는 대신 플레이어 공격력에 비례해 피해를 준다 → 플레이어가 강해지면 같이 강해진다.
 * v0.3 P3: 치유사 · 마법사, 레벨 30부터 2명 동행, 고유 기술(훈련 5단계), 장신구 1칸, 조합 효과.
 */
import type { WeaponType } from './items';

export type MercId = 'archer' | 'warden' | 'healer' | 'mage' | 'lancer';

export type MercUnlock = 'wolfDefeated' | 'golemDefeated' | 'hydraDefeated' | 'dragonDefeated' | 'stagDefeated';

export interface MercSkill {
  name: string;
  desc: string;
  cooldown: number;
}

export interface MercDef {
  id: MercId;
  name: string;
  desc: string;
  ranged: boolean;
  /** 고용 조건 (보스 처치) */
  unlock: MercUnlock;
  hire: number;
  /** 공격 거리 */
  range: number;
  /** 공격 간격 (ms) */
  interval: number;
  /** 플레이어 공격력 대비 피해 배율 */
  power: number;
  /** 맞은 적 기절 (ms) */
  stunMs?: number;
  /** 평타가 주변까지 터지는 반경 (마법사) */
  splash?: number;
  /** 한 줄로 꿰뚫는 길이 (창병) */
  pierce?: number;
  /** 고유 기술 (훈련 5단계에 열림) */
  skill: MercSkill;
}

export const MERCS: Record<MercId, MercDef> = {
  archer: {
    id: 'archer',
    name: '궁수 리나',
    desc: '뒤에서 멀리 있는 적에게 화살 공격',
    ranged: true,
    unlock: 'wolfDefeated',
    hire: 300,
    range: 110,
    interval: 1100,
    power: 0.5,
    skill: { name: '화살비', desc: '적이 모인 곳에 1초 동안 화살 세례 (5번, 한 번에 용병 피해 80%)', cooldown: 12000 },
  },
  warden: {
    id: 'warden',
    name: '방패병 브론',
    desc: '앞으로 나가 적을 방패로 쳐서 잠깐 저지',
    ranged: false,
    unlock: 'golemDefeated',
    hire: 600,
    range: 18,
    interval: 950,
    power: 0.65,
    stunMs: 450,
    skill: { name: '방패 강타', desc: '방패로 땅을 내리쳐 주변 적 1.2초 기절 (용병 피해 200%)', cooldown: 10000 },
  },
  healer: {
    id: 'healer',
    name: '치유사 세린',
    desc: '빛의 구슬로 공격, 내 체력이 낮아지면 치료',
    ranged: true,
    unlock: 'hydraDefeated',
    hire: 1200,
    range: 100,
    interval: 1300,
    power: 0.3,
    skill: { name: '치유의 빛', desc: '내 체력이 절반 아래로 떨어지면 최대 체력의 20% 치료 (훈련 1단계마다 +1%)', cooldown: 14000 },
  },
  mage: {
    id: 'mage',
    name: '마법사 오르반',
    desc: '불꽃 구슬로 맞은 적 주변까지 태움',
    ranged: true,
    unlock: 'dragonDefeated',
    hire: 2500,
    range: 115,
    interval: 1500,
    power: 0.42,
    splash: 18,
    skill: { name: '얼음 고리', desc: '적이 모인 곳에 얼음 고리를 터뜨려 0.9초 빙결 (용병 피해 250%)', cooldown: 12000 },
  },
  lancer: {
    id: 'lancer',
    name: '창병 하랄',
    desc: '긴 창으로 앞에 늘어선 적을 한꺼번에 찌름',
    ranged: false,
    unlock: 'stagDefeated',
    hire: 6000,
    range: 34,
    interval: 1250,
    power: 0.62,
    pierce: 62,
    skill: { name: '꿰뚫는 돌격', desc: '창을 겨누고 곧장 내달아 길 위의 적을 모두 꿰뚫음 (용병 피해 260%, 0.6초 기절)', cooldown: 11000 },
  },
};
export const MERC_IDS = Object.keys(MERCS) as MercId[];
export const MERC_TRAIN_MAX = 20;
/** 고유 기술이 열리는 훈련 단계 */
export const MERC_SKILL_TRAIN = 5;
/** 2명 동행이 열리는 레벨 */
export const MERC_PARTY2_LEVEL = 30;
/** 2명이면 한 명의 피해 배율 (화면 속 용병 피해가 너무 많아지지 않게) */
export const MERC_PARTY2_MULT = 0.5;
/** 이 레벨부터 용병 고유 기술 대기 −30% */
export const MERC_SKILL_CD_LEVEL = 55;
/** 이 레벨부터 용병 고유 기술의 피해 · 치료 +50% */
export const MERC_SKILL_POWER_LEVEL = 75;
export const MERC_SKILL_POWER = 1.5;

export const MERC_UNLOCK_TEXT: Record<MercUnlock, string> = {
  wolfDefeated: '거대 늑대를 쓰러뜨리면',
  golemDefeated: '광산의 골렘을 쓰러뜨리면',
  hydraDefeated: '늪의 히드라를 쓰러뜨리면',
  dragonDefeated: '흑요 드래곤을 쓰러뜨리면',
  stagDefeated: '큰사슴을 쓰러뜨리면',
};

// ---- 조합 효과 ----
export type ComboId = 'hammer' | 'icearrow' | 'cover' | 'resonance' | 'formation' | 'vanguard' | 'opening';

export interface MercCombo {
  id: ComboId;
  name: string;
  desc: string;
  /** 동행해야 하는 용병 */
  mercs: MercId[];
  /** 들고 있어야 하는 무기 (없으면 상관없음) */
  weapon?: WeaponType;
}

export const MERC_COMBOS: MercCombo[] = [
  { id: 'hammer', name: '망치와 모루', desc: '기절한 적에게 내 피해 +20% (기절은 브론의 방패로)', mercs: ['warden'], weapon: 'axe' },
  { id: 'icearrow', name: '얼음 화살', desc: '얼거나 기절한 적에게 리나의 화살 피해 +60%', mercs: ['archer'], weapon: 'staff' },
  { id: 'cover', name: '엄호 사격', desc: '내가 버프를 쓰면 리나가 바로 화살 발사', mercs: ['archer'], weapon: 'sword' },
  { id: 'resonance', name: '마력 공명', desc: '내 궁극기 대기 −10%', mercs: ['mage'], weapon: 'staff' },
  { id: 'formation', name: '수호 진형', desc: '받는 피해 −10%', mercs: ['warden', 'healer'] },
  { id: 'vanguard', name: '전열과 후열', desc: '두 용병의 피해 +10%', mercs: ['archer', 'warden'] },
  { id: 'opening', name: '틈새 찌르기', desc: '기절했거나 빈틈이 드러난 적에게 하랄의 피해 +60%', mercs: ['lancer'] },
];
