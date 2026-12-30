/**
 * 지역 레벨과 레벨 차 보정 (순수 함수).
 * - 지역마다 몬스터 레벨이 있다. 몬스터 강함은 그 레벨에서 계산한다.
 * - 내가 지역보다 낮으면 버겁고(주는 피해 ↓ · 받는 피해 ↑), 높으면 숨통이 트인다.
 * - 지역보다 너무 높으면 경험치가 줄어 쉬운 곳만 돌 이유가 없다.
 */
export type ZoneId = 'field' | 'dungeon' | 'forest' | 'den' | 'mine' | 'quarry' | 'swamp' | 'lair' | 'volcano' | 'peak';

/** 지역 몬스터 레벨 (= 권장 레벨) */
export const ZONE_LEVEL: Record<ZoneId, number> = {
  field: 3,
  dungeon: 7, // 고블린 족장
  forest: 12,
  den: 16, // 거대 늑대
  mine: 20,
  quarry: 25, // 골렘
  swamp: 29,
  lair: 34, // 히드라
  volcano: 39,
  peak: 44, // 드래곤
};

/** 시련의 굴: 1층 6레벨, 한 층에 2레벨씩 */
export function deepLevel(depth: number): number {
  return Math.min(199, 4 + 2 * Math.max(1, Math.floor(depth)));
}

/** 긴 겨울의 세기: 혹한이면 지역과 큰사슴의 레벨이 오른다 (저장의 winter.hard. 화톳불과 같은 때에 옮긴다) */
let hard = false;
export const winterHard = () => hard;
export const setWinterHard = (on: boolean) => (hard = on);
/** 서리뿔 큰사슴의 레벨 */
export const STAG_LEVEL = { normal: 62, hard: 68 };
/** 얼어붙은 부단장의 레벨 */
export const VICE_LEVEL = { normal: 76, hard: 78 };
/** 이름 없는 겨울의 레벨. 혹한은 만렙보다 높다 */
export const THRONE_LEVEL = { normal: 80, hard: 83 };

export function zoneLevelOf(mapId: string, depth = 0): number {
  if (depth > 0) return deepLevel(depth);
  if (mapId === 'antler') return hard ? STAG_LEVEL.hard : STAG_LEVEL.normal;
  if (mapId === 'watch') return hard ? VICE_LEVEL.hard : VICE_LEVEL.normal;
  if (mapId === 'throne') return hard ? THRONE_LEVEL.hard : THRONE_LEVEL.normal;
  return ZONE_LEVEL[mapId as ZoneId] ?? 1;
}

/** 레벨 차 보정 상수 */
export const GAP = {
  /** 내가 낮을 때: 1레벨마다 주는 피해 −6%, 받는 피해 +6% (5레벨까지) */
  underPer: 0.06,
  underMax: 5,
  /** 내가 높을 때: 1레벨마다 주는 피해 +2%, 받는 피해 −2% (10레벨까지) */
  overPer: 0.02,
  overMax: 10,
};

/**
 * 보스 지역: 레벨이 모자라면 더 버겁다 (1레벨마다 8%, 8레벨까지).
 * 새 지역에 들어서자마자 보스에게 달려가면 못 잡고, 그 지역에서 자라면 잡게. 권장 레벨 이상이면 다른 곳과 같다.
 * 첫 보스(족장)는 배우는 곳이라 뺀다. 측정: scripts/boss-bot.mjs
 */
export const BOSS_GAP = { underPer: 0.08, underMax: 8 };
const BOSS_ROOMS: readonly string[] = ['den', 'quarry', 'lair', 'peak', 'antler', 'watch', 'throne'];
export const isBossRoom = (mapId: string) => BOSS_ROOMS.includes(mapId);

export function levelGap(playerLv: number, zoneLv: number, bossRoom = false): { dealt: number; taken: number; exp: number } {
  const d = Math.floor(playerLv) - Math.floor(zoneLv);
  if (d < 0) {
    const n = Math.min(GAP.underMax, -d);
    const u = bossRoom ? BOSS_GAP : GAP;
    const k = u.underPer * Math.min(u.underMax, -d);
    // 낮은 레벨로 버티면 경험치 조금 더 (레벨당 +5%, 최대 +25%)
    return { dealt: 1 - k, taken: 1 + k, exp: 1 + 0.05 * n };
  }
  const n = Math.min(GAP.overMax, d);
  const exp = d >= 10 ? 0.1 : d >= 6 ? 0.5 : 1;
  return { dealt: 1 + GAP.overPer * n, taken: 1 - GAP.overPer * n, exp };
}

/**
 * 지역별 몬스터 배율 (기본 수치에 곱함). npm run balance 로 맞춘 값:
 * 기준 플레이어가 권장 레벨로 막 들어갔을 때 보통 몬스터 5~7대 · 7~9대 맞으면 위험.
 * 초원 · 초소는 배우는 곳이라 3~4대로 순하게.
 * v0.4: 장비가 일곱 칸이 되어 세진 만큼 초소부터 체력 +8~20%, 공격 +20~35% 올렸다 (난이도는 그대로).
 * (지역마다 몬스터 기본 수치가 달라서 곡선 하나가 아니라 표로 둔다)
 */
export const ZONE_SCALE: Record<ZoneId, { hp: number; atk: number }> = {
  field: { hp: 2.3, atk: 1.0 },
  dungeon: { hp: 6.48, atk: 2.4 },
  forest: { hp: 15.3, atk: 5 },
  den: { hp: 22.6, atk: 6.65 },
  mine: { hp: 26.4, atk: 7.02 },
  quarry: { hp: 33.6, atk: 7.8 },
  swamp: { hp: 33, atk: 9.5 },
  lair: { hp: 43.3, atk: 11.2 },
  volcano: { hp: 36.3, atk: 12.1 },
  peak: { hp: 33, atk: 12.8 },
};

/**
 * v0.8 체력 보정: 주력 기술 · 룬 · 상태 연계로 화력이 오른 만큼 (ZONE_SCALE · DEEP_CURVE 에 더 곱한다).
 * 재 보니 한 적에게는 1.2~1.4배, 무리에게는 1.7~2배 (balance 의 modernGain, scripts/boss-bot · pack-bot).
 * 보스는 오른 만큼, 보통 몬스터는 절반쯤만: 무리를 쓸어버리는 맛은 남기고, 평타만 써도 할 만하게.
 * 스킬을 세 칸으로 줄인 뒤(v1.0) 봇으로 다시 재니 보스전 시간이 전과 ±10% 안이라 그대로 두었다.
 * 난이도를 다시 만질 때는 여기만 바꾸면 된다. 공격력은 그대로.
 */
const HP_PUSH: [level: number, mob: number, boss: number][] = [
  [3, 1.1, 1],
  [7, 1.2, 1.1],
  [12, 1.3, 1.2],
  [25, 1.33, 1.22],
  [34, 1.38, 1.28],
  // 36 무렵 진화가 열려 한 적에게 1.17배쯤 더 세진다. 첫 드래곤(44)은 진화 없이도 만나므로 조금만, 엔딩 뒤 보스는 awakenScale 에서
  [40, 1.42, 1.32],
  [44, 1.45, 1.34],
  [60, 1.58, 1.55],
];

export function hpPush(level: number, boss = false): number {
  const at = (r: (typeof HP_PUSH)[number]) => (boss ? r[2] : r[1]);
  const n = HP_PUSH.findIndex((r) => r[0] >= level);
  if (n === 0) return at(HP_PUSH[0]);
  if (n < 0) return at(HP_PUSH[HP_PUSH.length - 1]);
  const [a, b] = [HP_PUSH[n - 1], HP_PUSH[n]];
  return at(a) + ((at(b) - at(a)) * (level - a[0])) / (b[0] - a[0]);
}

/** 시련의 굴 레벨별 배율: 사이는 직선으로 잇고, 60레벨 뒤로는 레벨마다 ×1.025 (만렙이 60이라 가파르면 40층부터 한 대에 쓰러진다) */
const DEEP_CURVE: [number, number, number][] = [
  // [레벨, 체력, 공격]: 같은 레벨 이야기 지역의 "몬스터 실제 체력 · 공격"과 비슷하게 (슬라임·고블린·박쥐는 기본 수치가 낮아 배율이 크다)
  [6, 5.15, 1.98],
  [12, 14.9, 5.73],
  [16, 21.8, 7.02],
  [20, 31.2, 11.6],
  [25, 39.6, 13],
  [29, 49.6, 16.6],
  [34, 57.3, 18.6],
  [39, 67.9, 28.4],
  [44, 75.5, 32],
  [50, 98.8, 40],
  [56, 126, 49.4],
  [60, 147, 55.9],
];

function deepCurve(level: number): { hp: number; atk: number } {
  const c = DEEP_CURVE;
  if (level <= c[0][0]) return { hp: c[0][1], atk: c[0][2] };
  const last = c[c.length - 1];
  if (level >= last[0]) {
    const k = Math.pow(1.025, level - last[0]);
    return { hp: last[1] * k, atk: last[2] * k };
  }
  let i = 0;
  while (c[i + 1][0] < level) i++;
  const [l0, h0, a0] = c[i];
  const [l1, h1, a1] = c[i + 1];
  const t = (level - l0) / (l1 - l0);
  return { hp: h0 + (h1 - h0) * t, atk: a0 + (a1 - a0) * t };
}

/** 그 레벨 지역의 보통 몬스터 한 마리의 경험치 (rewardScale 을 곱하기 전). 필요한 경험치도, 긴 겨울 몬스터가 주는 경험치도 이것으로 셈한다 */
export const mobExp = (level: number) => 7 + 0.6 * level;

/** 경험치 · 골드 배율 (레벨만 보고 정한다) */
export function rewardScale(level: number): { exp: number; gold: number } {
  const L = Math.min(60, Math.max(1, level)) - 1;
  // 60 뒤로는 몬스터도 완만하게 강해지므로 보상도 완만하게 (깊은 층이 지나친 지름길이 되지 않게)
  const over = Math.max(0, level - 60);
  return { exp: Math.pow(1.075, L) * Math.pow(1.04, over), gold: Math.pow(1.055, L) * Math.pow(1.03, over) };
}

export interface ZoneScale {
  level: number;
  hp: number;
  atk: number;
  exp: number;
  gold: number;
}

/** 넓은 지역과, 그 끝에 이어진 보스 지역 */
const NEXT_ZONE: Partial<Record<ZoneId, ZoneId>> = { field: 'dungeon', forest: 'den', mine: 'quarry', swamp: 'lair', volcano: 'peak' };

/** 넓은 지역의 몬스터 경험치 배율: 늪 · 화산은 몬스터가 적어 한 바퀴 돌아도 보스 권장 레벨에 못 미쳤다 */
/** 이야기 지역의 배율표를 쓰지 않고 레벨만으로 정하는 새 지역 (시련의 굴과 같은 곡선, MapDef.body) */
const BY_LEVEL: readonly string[] = ['pass', 'antler', 'lake', 'watch', 'throne'];

const EXP_BOOST: Partial<Record<string, number>> = { swamp: 1.4, volcano: 1.4 };

/** 넓은 지도 안의 구역 레벨: 그 지역(초원 3)과 다음 보스 지역(초소 7) 사이를 고르게 잇는다 */
export function openScale(level: number, mapId: string = 'field'): ZoneScale {
  if (BY_LEVEL.includes(mapId)) {
    const c = deepCurve(level);
    return { level, hp: c.hp * hpPush(level), atk: c.atk, ...rewardScale(level) };
  }
  const from = mapId as ZoneId;
  const to = NEXT_ZONE[from] ?? from;
  const a = ZONE_SCALE[from];
  const b = ZONE_SCALE[to];
  const t = from === to ? 0 : (level - ZONE_LEVEL[from]) / (ZONE_LEVEL[to] - ZONE_LEVEL[from]);
  // 보스 지역의 배율이 더 낮은 곳(화산)도 안쪽이 바깥쪽보다 약해지지는 않게
  const mix = (x: number, y: number) => x * Math.pow(Math.max(x, y) / x, t);
  const rw = rewardScale(level);
  return { level, hp: mix(a.hp, b.hp) * hpPush(level), atk: mix(a.atk, b.atk), gold: rw.gold, exp: rw.exp * (EXP_BOOST[mapId] ?? 1) };
}

/** 지금 지도의 몬스터 배율 */
export function zoneScale(mapId: string, depth = 0, at?: number): ZoneScale {
  const level = at ?? zoneLevelOf(mapId, depth);
  const base = depth > 0 || BY_LEVEL.includes(mapId) ? deepCurve(level) : (ZONE_SCALE[mapId as ZoneId] ?? { hp: 1, atk: 1 });
  return { level, hp: base.hp * (level > 1 ? hpPush(level) : 1), atk: base.atk, ...rewardScale(level) };
}

/** 보스 수치: 기본 수치 × 보스 지역 배율 (보스 기본 수치는 config 에 1배 기준으로) */
export function bossStats<T extends { hp: number; atk: number }>(base: T, mapId: string, at?: number): T {
  const sc = zoneScale(mapId, 0, at);
  const hp = (sc.hp / hpPush(sc.level)) * hpPush(sc.level, true);
  return { ...base, hp: Math.round(base.hp * hp), atk: Math.round(base.atk * sc.atk) };
}
