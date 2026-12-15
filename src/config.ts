/**
 * 조작감·전투 수치. 손맛 조정은 대부분 이 파일만 고치면 된다.
 * 시간 단위는 ms, 거리 단위는 월드 픽셀(타일 1칸 = 16px).
 */
import type { DropTable } from './systems/loot';

const deg = (d: number) => (d * Math.PI) / 180;

export const TILE = 16;
/** 화면 가로에 보이는 타일 수. 작을수록 크게 보인다 */
export const VIEW_TILES_WIDE = 12;

export interface ComboStep {
  reach: number; // 공격이 닿는 거리
  halfAngle: number; // 부채꼴 반각
  mult: number; // 피해 배율
  interval: number; // 다음 공격까지
  lunge: number; // 공격하며 앞으로 내딛는 거리
  heavy: boolean; // 막타(화면 흔들림, 긴 타격 멈춤)
}

/** 공격력·방어력·체력은 레벨과 장비로 정해진다 (systems/progression.ts) */
export const PLAYER = {
  speed: 82,
  radius: 5,
  attackMoveFactor: 0.35, // 공격 중 이동 속도 비율
  autoAimRange: 70, // 자동 조준 범위
  combo: [
    { reach: 22, halfAngle: deg(70), mult: 1.0, interval: 250, lunge: 4, heavy: false },
    { reach: 22, halfAngle: deg(70), mult: 1.1, interval: 250, lunge: 4, heavy: false },
    { reach: 28, halfAngle: deg(100), mult: 1.8, interval: 430, lunge: 8, heavy: true },
  ] as ComboStep[],
  comboResetMs: 550,
  dodge: { duration: 260, speed: 230, cooldown: 650 },
  skill: { name: '회전 베기', radius: 34, mult: 2.2, cooldown: 4000 },
  hurtInvulnMs: 700,
  hurtKnockback: 140,
};

export interface EnemyStats {
  name: string;
  hp: number;
  atk: number;
  def: number;
  speed: number;
  radius: number;
  knockbackTaken: number; // 맞았을 때 밀려나는 정도 (1 = 기본)
}

export const SLIME = {
  stats: { name: '슬라임', hp: 30, atk: 12, def: 0, speed: 40, radius: 6, knockbackTaken: 1.2 } as EnemyStats,
  hopMs: 350,
  restMs: 450,
  attackRange: 46, // 이 거리 안이면 점프 공격 준비
  telegraphMs: 750, // 바닥 예고 시간
  leapMs: 260,
  hitRadius: 13,
  recoverMs: 550,
  cooldownMs: 1600,
};

export const GOBLIN = {
  stats: { name: '고블린', hp: 48, atk: 14, def: 4, speed: 56, radius: 5, knockbackTaken: 0.8 } as EnemyStats,
  attackRange: 24,
  windupMs: 560, // 칼을 치켜드는 예고 시간
  reach: 28,
  halfAngle: deg(55),
  lunge: 7,
  recoverMs: 650,
  cooldownMs: 800,
};

/** 몬스터가 플레이어를 알아채는 거리 */
export const ENEMY_AI = {
  aggroRange: 80,
  dungeonAggroRange: 110,
  wanderSpeed: 0.35, // 기본 속도 대비
};

/** 지도 단계별 몬스터 강함 (지도의 tier 번호로 고른다) */
export const TIER_SCALE = [
  { hp: 1, atk: 1, exp: 1 },
  { hp: 1, atk: 1, exp: 1 },
  { hp: 1.45, atk: 1.25, exp: 1.4 },
  { hp: 2, atk: 1.5, exp: 1.8 },
];

export type DropKind = 'slime' | 'goblin' | 'bat' | 'elite' | 'chief' | 'chest';

export const DROPS: Record<DropKind, DropTable> = {
  slime: { exp: 6, gold: [2, 5], itemChance: 0.06, potionChance: 0.05, materials: [{ id: 'jelly', chance: 0.45, min: 1, max: 1 }] },
  goblin: { exp: 11, gold: [4, 9], itemChance: 0.11, potionChance: 0.06, materials: [{ id: 'fang', chance: 0.4, min: 1, max: 1 }] },
  bat: { exp: 9, gold: [3, 7], itemChance: 0.08, potionChance: 0.05, materials: [{ id: 'wing', chance: 0.45, min: 1, max: 1 }] },
  elite: {
    exp: 45,
    gold: [20, 35],
    itemChance: 1,
    potionChance: 0.5,
    minRarity: 1,
    materials: [
      { id: 'ore', chance: 1, min: 1, max: 2 },
      { id: 'fang', chance: 0.6, min: 1, max: 2 },
    ],
  },
  chief: {
    exp: 160,
    gold: [90, 130],
    itemChance: 1,
    potionChance: 0,
    potions: 2,
    minRarity: 2,
    allowBoss: true,
    materials: [
      { id: 'ore', chance: 1, min: 2, max: 3 },
      { id: 'fang', chance: 1, min: 2, max: 3 },
    ],
  },
  chest: { exp: 0, gold: [15, 30], itemChance: 0.5, potionChance: 0.3, minRarity: 1, materials: [{ id: 'ore', chance: 1, min: 1, max: 2 }] },
};

export const BAT = {
  stats: { name: '박쥐', hp: 20, atk: 10, def: 0, speed: 62, radius: 5, knockbackTaken: 1.5 } as EnemyStats,
  attackRange: 46,
  aimMs: 480, // 돌진 방향 예고
  dashMs: 220,
  dashSpeed: 230,
  dashWidth: 10,
  recoverMs: 650,
  cooldownMs: 1300,
};

/** 고블린 정예: 고블린 수치에 곱한다 */
export const ELITE = { name: '고블린 정예', hp: 3, atk: 1.4, def: 2 };

/** 시련의 굴 층별 강함 */
export function deepScale(depth: number) {
  const d = Math.max(1, depth) - 1;
  return { hp: 1.45 * (1 + 0.18 * d), atk: 1.25 * (1 + 0.09 * d), exp: 1.4 * (1 + 0.15 * d) };
}
/** 시련의 굴 전리품 단계 */
export function deepDropTier(depth: number) {
  return Math.min(6, 2 + Math.floor((Math.max(1, depth) - 1) / 2));
}

export const CHIEF = {
  stats: { name: '고블린 족장', hp: 560, atk: 21, def: 8, speed: 48, radius: 8, knockbackTaken: 0 } as EnemyStats,
  cleave: { range: 36, reach: 40, halfAngle: deg(75), windup: 700, windup2: 520 },
  slam: { radius: 30, windup: 850, jump: 420, mult: 1.3 },
  charge: { length: 140, width: 18, windup: 800, speed: 270, mult: 1.2, stun: 950 },
  recover: 700,
  phase2: 0.5, // 체력 50% 이하에서 2단계
  summonAt: [0.65, 0.3],
};

export const POTION = { healRatio: 0.4, cooldownMs: 800, price: 25 };
export const DEATH_GOLD_LOSS = 0.1;

export const FEEL = {
  hitStopMs: 40,
  heavyHitStopMs: 75,
  enemyKnockback: 120,
  shakeHeavy: { ms: 90, intensity: 0.006 },
  shakeHurt: { ms: 140, intensity: 0.01 },
  vibrateHitMs: 12,
  vibrateHurtMs: 45,
};

export const UI = {
  joystickRadius: 48,
  joystickDeadZone: 0.15,
};
