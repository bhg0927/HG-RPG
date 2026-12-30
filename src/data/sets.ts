/**
 * 보스 세트. 같은 보스의 조각을 여러 부위에 끼면 큰 효과가 켜진다.
 * 조각은 그 보스만 떨어뜨린다 → 보스를 다시 잡을 이유.
 */
import type { Slot } from './items';

export type SetId = 'chief' | 'wolf' | 'golem' | 'hydra' | 'wyrm' | 'sealed' | 'antler' | 'vice' | 'dawn';

export interface SetBonus {
  atkPct?: number;
  hpPct?: number;
  defAdd?: number;
  critAdd?: number;
  movePct?: number;
  /** 주는 피해 배율 (+0.2 = 20%) */
  dmgPct?: number;
  /** 받는 피해 감소 (0.15 = 15%) */
  dmgTaken?: number;
  goldPct?: number;
  /** 특수 효과 */
  hunt?: boolean;
  poison?: boolean;
  blast?: boolean;
  /** 궁극기 · 상태 폭발 피해 (0.2 = +20%) */
  techPct?: number;
  /** 기술을 쓰면 봉인의 파동 + 보호막 */
  sealWave?: boolean;
  /** 공격을 굴러서 흘려 내면 잠깐 세진다 */
  riposte?: boolean;
  /** 치명타가 난 자리에 불꽃이 인다 */
  kindle?: boolean;
}

export interface SetDef {
  id: SetId;
  name: string;
  boss: string;
  /** 부위별로 이 세트에 드는 기본 아이템 */
  pieces: Partial<Record<Slot, string[]>>;
  two: { desc: string; fx: SetBonus };
  three: { desc: string; fx: SetBonus };
}

export const SETS: SetDef[] = [
  {
    id: 'chief',
    name: '고블린 왕의 유산',
    boss: 'chief',
    pieces: { weapon: ['chief_greatblade'], armor: ['chief_hide'], accessory: ['chief_totem'] },
    two: { desc: '최대 체력 +12%', fx: { hpPct: 0.12 } },
    three: { desc: '공격력 +12%, 골드 +30%', fx: { atkPct: 0.12, goldPct: 0.3 } },
  },
  {
    id: 'wolf',
    name: '잿빛 송곳니',
    boss: 'bigwolf',
    pieces: { weapon: ['alpha_cleaver'], armor: ['alpha_mantle'], accessory: ['alpha_fang'] },
    two: { desc: '치명타 +6%, 이동 속도 +8%', fx: { critAdd: 0.06, movePct: 0.08 } },
    three: { desc: '사냥 본능: 적을 쓰러뜨리면 3초간 공격 속도 +30%·이동 속도 +15%', fx: { hunt: true, dmgPct: 0.1 } },
  },
  {
    id: 'golem',
    name: '무쇠심장',
    boss: 'golem',
    pieces: { weapon: ['golem_fist', 'heartstone_blade'], armor: ['golem_plate'], accessory: ['golem_heart'] },
    two: { desc: '방어력 +15', fx: { defAdd: 15 } },
    three: { desc: '받는 피해 -18%, 최대 체력 +20%', fx: { dmgTaken: 0.18, hpPct: 0.2 } },
  },
  {
    id: 'hydra',
    name: '세 머리 독',
    boss: 'hydra',
    pieces: { weapon: ['hydra_staff'], armor: ['hydra_scale'], accessory: ['hydra_eye'] },
    two: { desc: '치명타 +8%', fx: { critAdd: 0.08 } },
    three: { desc: '맹독: 맞힌 적 중독 (초당 공격력 30%), 주는 피해 +15%', fx: { poison: true, dmgPct: 0.15 } },
  },
  {
    id: 'wyrm',
    name: '흑요 용',
    boss: 'dragon',
    pieces: { weapon: ['wyrm_fang', 'wyrm_cleaver', 'wyrm_staff'], armor: ['wyrm_plate'], accessory: ['wyrm_heart'] },
    two: { desc: '공격력 +18%', fx: { atkPct: 0.18 } },
    three: { desc: '용의 분노: 주는 피해 +25%, 쓰러뜨린 적이 화염 폭발', fx: { dmgPct: 0.25, blast: true } },
  },
  {
    // 보스 하나가 아니라 각성 3단계 이상 · 균열의 모든 보스가 떨어뜨린다
    id: 'sealed',
    name: '봉인 수호자',
    boss: '',
    pieces: { weapon: ['seal_blade', 'seal_axe', 'seal_staff'], armor: ['seal_plate'], accessory: ['seal_core'] },
    two: { desc: '궁극기 · 상태 폭발 피해 +25%', fx: { techPct: 0.25 } },
    three: { desc: '봉인의 파동: 버프를 쓰면 주변에 파동(공격력 150%), 4초 동안 피해 한 번 차단 (보호막은 10초마다)', fx: { sealWave: true } },
  },
  {
    id: 'antler',
    name: '서리뿔',
    boss: 'stag',
    pieces: { weapon: ['antler_blade', 'antler_axe', 'antler_staff'], armor: ['stag_mantle'], accessory: ['stag_heart'] },
    two: { desc: '공격력 +15%, 최대 체력 +15%', fx: { atkPct: 0.15, hpPct: 0.15 } },
    three: { desc: '겨울의 왕: 주는 피해 +30%, 받는 피해 -12%, 이동 속도 +8%', fx: { dmgPct: 0.3, dmgTaken: 0.12, movePct: 0.08 } },
  },
  {
    id: 'vice',
    name: '마지막 교대',
    boss: 'vice',
    pieces: { weapon: ['vice_blade', 'vice_axe', 'vice_staff'], armor: ['watch_coat'], accessory: ['watch_bell'] },
    two: { desc: '치명타 +10%, 방어력 +18', fx: { critAdd: 0.1, defAdd: 18 } },
    three: { desc: '받아치기: 주는 피해 +22%. 공격을 굴러서 흘려 내면 4초간 주는 피해 +30% 더 (6초마다)', fx: { dmgPct: 0.22, riposte: true } },
  },
  {
    id: 'dawn',
    name: '밤을 끝낸 불',
    boss: 'nameless',
    pieces: { weapon: ['dawn_blade', 'dawn_axe', 'dawn_staff'], armor: ['throne_robe'], accessory: ['ember_heart'] },
    two: { desc: '공격력 +18%, 치명타 +8%', fx: { atkPct: 0.18, critAdd: 0.08 } },
    three: { desc: '빌린 불: 주는 피해 +24%. 치명타가 난 자리에 불길이 솟아 주변까지 태움 (공격력 160%, 1.2초마다)', fx: { dmgPct: 0.24, kindle: true } },
  },
];

export const SET_BY_ID: Record<SetId, SetDef> = Object.fromEntries(SETS.map((s) => [s.id, s])) as Record<SetId, SetDef>;

/** 기본 아이템 → 세트 */
export const SET_OF_BASE: Record<string, SetId> = {};
for (const s of SETS) for (const ids of Object.values(s.pieces)) for (const id of ids ?? []) SET_OF_BASE[id] = s.id;

/** 보스 종류 → 세트 */
export const SET_OF_BOSS: Record<string, SetId> = Object.fromEntries(SETS.filter((s) => s.boss).map((s) => [s.boss, s.id]));

/** 봉인의 파동 수치 */
export const SEAL_FX = { radius: 48, mult: 1.5, shieldMs: 4000, shieldCdMs: 10000 };

/** 「마지막 교대」의 받아치기 */
export const RIPOSTE = { ms: 4000, mult: 1.3, cdMs: 6000 };

/** 「밤을 끝낸 불」의 불꽃 */
export const KINDLE = { radius: 34, mult: 1.6, cdMs: 1200 };

/** 보스를 잡을 때 세트 조각이 떨어질 확률 (처음 잡을 땐 반드시) */
export const SET_DROP_CHANCE = 0.45;
