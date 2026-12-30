/**
 * 조작감·전투 수치. 손맛 조정은 대부분 이 파일만 고치면 된다.
 * 시간 단위는 ms, 거리 단위는 월드 픽셀(타일 1칸 = 16px).
 */
import type { MaterialId } from './data/crafting';
import type { GiantKind } from './data/giants';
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

/**
 * 공격 속도 상한. 보너스는 곱하지 않고 모두 더한다 (예전엔 곱해서 이론상 4배까지 빨라졌다).
 * base: 장비 · 특성만으로 / total: 광란 · 함성 같은 잠깐 효과까지
 */
export const ASPD_CAP = { base: 1.35, total: 1.6 };

/** 공격력·방어력·체력은 레벨과 장비로 정해진다 (systems/progression.ts) */
export const PLAYER = {
  speed: 82,
  radius: 5,
  attackMoveFactor: 0.35, // 공격 중 이동 속도 비율
  autoAimRange: 70, // 자동 조준 범위
  combo: [
    { reach: 22, halfAngle: deg(70), mult: 1.1, interval: 320, lunge: 4, heavy: false },
    { reach: 22, halfAngle: deg(70), mult: 1.2, interval: 320, lunge: 4, heavy: false },
    { reach: 28, halfAngle: deg(100), mult: 2.0, interval: 540, lunge: 8, heavy: true },
  ] as ComboStep[],
  comboResetMs: 780,
  /** 검 숙련 5: 4번째 찌르기 */
  thrust: { reach: 32, halfAngle: deg(32), mult: 2.5, interval: 600, lunge: 12, heavy: true } as ComboStep,
  /** 검 숙련 15: 회전 베기 검기 */
  dodge: { duration: 260, speed: 230, cooldown: 650 },
  hurtInvulnMs: 700,
  hurtKnockback: 140,
};

/** 양손 도끼: 느리지만 넓고 세게, 적을 크게 밀어낸다 */
export const AXE = {
  combo: [
    { reach: 30, halfAngle: deg(100), mult: 1.5, interval: 530, lunge: 5, heavy: false },
    { reach: 34, halfAngle: deg(125), mult: 2.65, interval: 750, lunge: 10, heavy: true },
  ] as ComboStep[],
  comboResetMs: 980,
  /** 도끼 숙련 5: 360도 내려찍기 */
  spin: { reach: 34, halfAngle: Math.PI, mult: 2.75, interval: 790, lunge: 4, heavy: true } as ComboStep,
  /** 도끼 숙련 15: 여진 */
  /** 도끼 숙련 30: 기절한 적 피해 */
  stunnedMult: 1.7,
  knockback: 1.5,
};

/** 마법 지팡이: 멀리서 마법탄. 3타째는 터지는 큰 탄. 근접 무기보다 한 방이 약하다 */
export const STAFF = {
  combo: [
    { reach: 112, halfAngle: 0, mult: 0.9, interval: 375, lunge: 0, heavy: false },
    { reach: 112, halfAngle: 0, mult: 0.9, interval: 375, lunge: 0, heavy: false },
    { reach: 112, halfAngle: 0, mult: 1.7, interval: 615, lunge: 0, heavy: true },
  ] as ComboStep[],
  comboResetMs: 850,
  autoAimRange: 120,
  bolt: { speed: 260, hitRadius: 6, blastRadius: 20 },
  /** 서리 장판: 적 발밑에 깔려 여러 번 피해 + 얼림(잠깐 멈춤) */
  /** 지팡이 숙련 15: 서리 폭발 */
  /** 지팡이 숙련 30: 삼중탄 각도 */
  tripleSpread: 0.32,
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

/** 고블린 돌격병 · 나팔수 (넓은 초원의 변종) */
export const LANCER = { range: 95, aimMs: 620, speed: 230, dashMs: 340, restMs: 800, cooldownMs: 2600 };
/** 부름: 플레이어를 알아챈 변종이 둘레의 동료를 부른다 · 폭발: 쓰러진 자리가 잠시 뒤 터진다 */
export const BLAST = { fuseMs: 750, radius: 24, atk: 1.2 };
export const HORN = { range: 150, windupMs: 900 };

/** 넓은 지도 */
export const OPEN = {
  /** 쓰러진 몬스터가 다시 나올 때까지 (화면 밖에서만) */
  respawnMs: 180000,
  campRespawnMs: 300000,
  kingRespawnMs: 600000,
  /** 한꺼번에 움직이는 수 */
  maxAwake: 40,
  /** 이보다 멀어지면 쫓기를 그만둔다 */
  leash: 250,
  /** 싸우지 않을 때 이동 속도 */
  roamSpeed: 1.25,
  /** 귀한 손님(황금 슬라임 · 보물 고블린)과 습격을 다시 굴리는 간격 */
  eventMs: 150000,
};

/** 몬스터가 플레이어를 알아채는 거리 */
export const ENEMY_AI = {
  aggroRange: 80,
  dungeonAggroRange: 110,
  wanderSpeed: 0.35, // 기본 속도 대비
};


export type DropKind = 'slime' | 'goblin' | 'bat' | 'wolf' | 'slinger' | 'skeleton' | 'kobold' | 'toad' | 'witch' | 'spirit' | 'drake' | 'goldslime' | 'treasure' | 'elite' | 'chief' | 'bigwolf' | 'golem' | 'hydra' | 'dragon' | 'stag' | 'vice' | 'nameless' | 'fox' | 'bear' | GiantKind | 'chest';

/** 거인의 전리품 (심장석과 거인 장비는 systems/giants.ts) */
const giantDrop = (mats: [MaterialId, number, number][]): DropTable => ({
  exp: 110,
  gold: [70, 100],
  itemChance: 1,
  potionChance: 0,
  potions: 2,
  minRarity: 1,
  materials: mats.map(([id, min, max]) => ({ id, chance: 1, min, max })),
});

export const DROPS: Record<DropKind, DropTable> = {
  slime: { exp: 6, gold: [2, 5], itemChance: 0.06, potionChance: 0.05, materials: [{ id: 'jelly', chance: 0.45, min: 1, max: 1 }] },
  goblin: { exp: 11, gold: [4, 9], itemChance: 0.11, potionChance: 0.06, materials: [{ id: 'fang', chance: 0.4, min: 1, max: 1 }] },
  bat: { exp: 9, gold: [3, 7], itemChance: 0.08, potionChance: 0.05, materials: [{ id: 'wing', chance: 0.45, min: 1, max: 1 }] },
  giant: giantDrop([['ore', 4, 6], ['jelly', 2, 4]]),
  moonwolf: giantDrop([['pelt', 5, 7], ['fang', 3, 5]]),
  crystalgiant: giantDrop([['ore', 7, 9], ['bone', 3, 5]]),
  mirehydra: giantDrop([['venom', 6, 8], ['ore', 3, 5]]),
  lavagiant: giantDrop([['scale', 6, 8], ['ore', 5, 7]]),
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
    exp: 75,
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
  wolf: { exp: 12, gold: [4, 9], itemChance: 0.09, potionChance: 0.05, materials: [{ id: 'pelt', chance: 0.4, min: 1, max: 1 }] },
  slinger: { exp: 13, gold: [5, 10], itemChance: 0.11, potionChance: 0.06, materials: [{ id: 'fang', chance: 0.4, min: 1, max: 1 }, { id: 'ore', chance: 0.12, min: 1, max: 1 }] },
  treasure: {
    exp: 30,
    gold: [120, 180],
    itemChance: 1,
    potionChance: 1,
    minRarity: 1,
    materials: [{ id: 'ore', chance: 1, min: 2, max: 4 }],
  },
  goldslime: {
    exp: 40,
    gold: [90, 140],
    itemChance: 1,
    potionChance: 1,
    minRarity: 2,
    materials: [
      { id: 'jelly', chance: 1, min: 3, max: 5 },
      { id: 'ore', chance: 1, min: 2, max: 3 },
    ],
  },
  bigwolf: {
    exp: 180,
    gold: [220, 300],
    itemChance: 1,
    potionChance: 0,
    potions: 3,
    minRarity: 2,
    allowBoss: true,
    materials: [
      { id: 'pelt', chance: 1, min: 4, max: 6 },
      { id: 'ore', chance: 1, min: 3, max: 4 },
    ],
  },
  skeleton: { exp: 16, gold: [6, 12], itemChance: 0.12, potionChance: 0.06, materials: [{ id: 'bone', chance: 0.5, min: 1, max: 2 }] },
  kobold: { exp: 15, gold: [8, 15], itemChance: 0.1, potionChance: 0.08, materials: [{ id: 'ore', chance: 0.35, min: 1, max: 1 }] },
  golem: {
    exp: 380,
    gold: [400, 520],
    itemChance: 1,
    potionChance: 0,
    potions: 3,
    minRarity: 2,
    allowBoss: true,
    materials: [
      { id: 'ore', chance: 1, min: 5, max: 7 },
      { id: 'bone', chance: 1, min: 4, max: 6 },
    ],
  },
  toad: { exp: 20, gold: [8, 15], itemChance: 0.12, potionChance: 0.07, materials: [{ id: 'venom', chance: 0.45, min: 1, max: 1 }] },
  witch: { exp: 28, gold: [12, 22], itemChance: 0.18, potionChance: 0.08, materials: [{ id: 'venom', chance: 0.6, min: 1, max: 2 }] },
  hydra: {
    exp: 550,
    gold: [600, 760],
    itemChance: 1,
    potionChance: 0,
    potions: 3,
    minRarity: 2,
    allowBoss: true,
    materials: [
      { id: 'venom', chance: 1, min: 5, max: 7 },
      { id: 'ore', chance: 1, min: 4, max: 6 },
    ],
  },
  stag: {
    exp: 1100,
    gold: [1300, 1600],
    itemChance: 1,
    potionChance: 0,
    potions: 5,
    minRarity: 3,
    allowBoss: true,
    materials: [
      { id: 'rime', chance: 1, min: 8, max: 10 },
      { id: 'pelt', chance: 1, min: 6, max: 8 },
      { id: 'ore', chance: 1, min: 6, max: 8 },
    ],
  },
  vice: {
    exp: 1500,
    gold: [1700, 2100],
    itemChance: 1,
    potionChance: 0,
    potions: 5,
    minRarity: 3,
    allowBoss: true,
    materials: [
      { id: 'rime', chance: 1, min: 12, max: 15 },
      { id: 'ore', chance: 1, min: 8, max: 10 },
      { id: 'bone', chance: 1, min: 6, max: 8 },
    ],
  },
  nameless: {
    exp: 2200,
    gold: [2300, 2800],
    itemChance: 1,
    potionChance: 0,
    potions: 5,
    minRarity: 3,
    allowBoss: true,
    materials: [
      { id: 'rime', chance: 1, min: 16, max: 20 },
      { id: 'scale', chance: 1, min: 8, max: 10 },
      { id: 'ore', chance: 1, min: 10, max: 12 },
    ],
  },
  fox: { exp: 28, gold: [12, 20], itemChance: 0.12, potionChance: 0.07, materials: [{ id: 'pelt', chance: 0.35, min: 1, max: 1 }] },
  bear: { exp: 40, gold: [16, 28], itemChance: 0.16, potionChance: 0.09, materials: [{ id: 'pelt', chance: 0.6, min: 1, max: 2 }, { id: 'fang', chance: 0.3, min: 1, max: 2 }] },
  spirit: { exp: 26, gold: [12, 20], itemChance: 0.13, potionChance: 0.08, materials: [{ id: 'scale', chance: 0.2, min: 1, max: 1 }] },
  drake: { exp: 34, gold: [15, 26], itemChance: 0.16, potionChance: 0.08, materials: [{ id: 'scale', chance: 0.55, min: 1, max: 2 }] },
  dragon: {
    exp: 800,
    gold: [1500, 1800],
    itemChance: 1,
    potionChance: 0,
    potions: 5,
    minRarity: 3,
    allowBoss: true,
    materials: [
      { id: 'scale', chance: 1, min: 8, max: 10 },
      { id: 'ore', chance: 1, min: 6, max: 8 },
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

/** 늑대: 무리 지어 둘러싸고, 한 마리씩 번갈아 달려들어 문다 */
export const WOLF = {
  stats: { name: '늑대', hp: 34, atk: 13, def: 2, speed: 74, radius: 5, knockbackTaken: 1 } as EnemyStats,
  circleRadius: 38, // 플레이어 둘레를 이 거리로 돈다
  lungeRange: 60,
  aimMs: 520,
  lungeMs: 230,
  lungeSpeed: 210,
  lungeWidth: 10,
  recoverMs: 500,
  cooldownMs: 1800,
  packGapMs: 650, // 무리 중 다른 늑대가 달려든 뒤 이만큼은 기다린다
};

/** 고블린 투석병: 거리를 두고 돌을 던진다 (떨어질 자리에 원형 예고) */
export const SLINGER = {
  stats: { name: '고블린 투석병', hp: 36, atk: 15, def: 2, speed: 50, radius: 5, knockbackTaken: 1 } as EnemyStats,
  keepMin: 52,
  keepMax: 96,
  throwRange: 120,
  aimMs: 380,
  flightMs: 760,
  hitRadius: 12,
  cooldownMs: 1900,
};

/** 황금 슬라임: 드물게 나타나 도망친다. 잡으면 큰 보상 */
export const GOLD_SLIME = {
  stats: { name: '황금 슬라임', hp: 60, atk: 0, def: 4, speed: 66, radius: 6, knockbackTaken: 0.7 } as EnemyStats,
  lifeMs: 16000,
  /** 지도에 들어올 때 나타날 확률 */
  chance: { field: 0.1, forest: 0.12, mine: 0.14, swamp: 0.15, volcano: 0.16, deep: 0.14, dungeon: 0.06 } as Record<string, number>,
};

/** 보물 고블린: 자루를 메고 도망치는 고블린 (사냥터에 가끔) */
export const TREASURE_GOB = {
  stats: { name: '보물 고블린', hp: 120, atk: 0, def: 6, speed: 72, radius: 5, knockbackTaken: 0.5 } as EnemyStats,
  lifeMs: 14000,
  /** 지도에 들어올 때 나타날 확률 */
  chance: { field: 0.06, forest: 0.08, mine: 0.09, swamp: 0.1, volcano: 0.1, deep: 0.08 } as Record<string, number>,
  /** 맞을 때 떨어지는 금화 (지도 단계 배율이 곱해짐) */
  coinPerHit: 3,
};

/** 몬스터 무리 습격 */
export const HORDE = {
  /** 지도에 들어올 때 습격이 예정될 확률 */
  chance: 0.45,
  /** 들어온 뒤 습격까지 (ms) */
  delayMs: [35000, 80000] as [number, number],
  /** 한 번에 나오는 수 (지도 단계마다 조금씩 늘어남) */
  wave: 5,
  waves: 2,
  maps: ['field', 'forest', 'mine', 'swamp', 'volcano', 'deep'] as string[],
};

/** 강화 몬스터 (챔피언): 보통 몬스터가 낮은 확률로 특성을 달고 나온다 */
export const CHAMPION = {
  traits: [
    { id: 'tough', name: '단단한', hp: 2.6, atk: 1.1, speed: 1, tint: 0xb0c4ff },
    { id: 'fierce', name: '흉포한', hp: 1.6, atk: 1.6, speed: 1.05, tint: 0xff9a8a },
    { id: 'swift', name: '날쌘', hp: 1.6, atk: 1.2, speed: 1.45, tint: 0xa8ffcf },
  ],
  /** 지도 단계별 기본 확률 (시련의 굴은 층마다 +1%) */
  chanceByTier: [0, 0.03, 0.05, 0.05, 0.07, 0.08, 0.1, 0.12, 0.14],
  rewardMult: 4,
};

/** 고블린 정예: 고블린 수치에 곱한다 */
export const ELITE = { name: '고블린 정예', hp: 3, atk: 1.4, def: 2 };

/** 시련의 굴 전리품 단계 */
export function deepDropTier(depth: number) {
  if (depth >= 30) return 8;
  if (depth >= 20) return 7;
  return Math.min(6, 2 + Math.floor((Math.max(1, depth) - 1) / 2));
}

/**
 * 시련의 굴 몬스터의 몸집: 지역마다 다른 기본 수치 대신 층 배율(DEEP_CURVE)에 맞춘 값을 쓴다.
 * 여러 종이 섞여도 층의 평균이 체력 34 · 공격 12 근처가 되게 (예전 고블린 · 박쥐 평균과 같다).
 * reward 는 경험치 · 골드 (1 = 경험치 10)
 */
export const DEEP_BODY: Partial<Record<DropKind, { hp: number; atk: number; reward: number }>> = {
  slime: { hp: 30, atk: 12, reward: 0.7 },
  goblin: { hp: 48, atk: 14, reward: 1.1 },
  bat: { hp: 20, atk: 10, reward: 0.9 },
  wolf: { hp: 32, atk: 12, reward: 1 },
  slinger: { hp: 32, atk: 12, reward: 1.1 },
  skeleton: { hp: 36, atk: 12, reward: 1.2 },
  kobold: { hp: 38, atk: 14, reward: 1.1 },
  toad: { hp: 40, atk: 12, reward: 1.1 },
  witch: { hp: 36, atk: 13, reward: 1.3 },
  spirit: { hp: 32, atk: 12, reward: 1.1 },
  drake: { hp: 46, atk: 14, reward: 1.4 },
  fox: { hp: 26, atk: 11, reward: 0.95 },
  bear: { hp: 74, atk: 16, reward: 1.9 },
};
export const CHIEF = {
  stats: { name: '고블린 족장', hp: 690, atk: 18, def: 8, speed: 48, radius: 8, knockbackTaken: 0 } as EnemyStats,
  cleave: { range: 36, reach: 40, halfAngle: deg(75), windup: 700, windup2: 520 },
  slam: { radius: 30, windup: 850, jump: 420, mult: 1.3 },
  charge: { length: 140, width: 18, windup: 800, speed: 270, mult: 1.2, stun: 950 },
  recover: 700,
  phase2: 0.5, // 체력 50% 이하에서 2단계
  summonAt: [0.65, 0.3],
};

/** 해골 병사: 칼 베기. 처음 쓰러지면 뼈 무더기가 됐다가 다시 일어난다 (막타·대지 강타 같은 묵직한 공격으로 부수면 끝) */
export const SKELETON = {
  stats: { name: '해골 병사', hp: 44, atk: 16, def: 6, speed: 46, radius: 5, knockbackTaken: 0.8 } as EnemyStats,
  attackRange: 24,
  windupMs: 620,
  reach: 28,
  halfAngle: deg(60),
  recoverMs: 700,
  cooldownMs: 900,
  downMs: 2800, // 뼈 무더기로 있는 시간
  reviveHp: 0.5,
};

/** 코볼트 광부: 다가와 폭약을 놓고 도망친다 */
export const KOBOLD = {
  stats: { name: '코볼트 광부', hp: 38, atk: 24, def: 2, speed: 62, radius: 5, knockbackTaken: 1.2 } as EnemyStats,
  plantRange: 44,
  plantMs: 300,
  fuseMs: 1150,
  bombRadius: 24,
  fleeMs: 1500,
  cooldownMs: 2600,
};

/** 가시 함정 (광산): 쉬다가 → 삐죽 (예고) → 솟음 */
export const TRAP = { cycleMs: 2600, warnMs: 650, upMs: 450, atk: 18 };

/** 광산의 골렘 「무쇠심장」 */
/** 독두꺼비: 뛰어올라 덮치고, 떨어진 자리에 독 웅덩이를 남긴다 */
export const TOAD = {
  stats: { name: '독두꺼비', hp: 46, atk: 20, def: 4, speed: 40, radius: 6, knockbackTaken: 1 } as EnemyStats,
  attackRange: 72,
  windupMs: 620,
  leapMs: 380,
  hitRadius: 16,
  recoverMs: 600,
  cooldownMs: 1800,
  pool: { radius: 13, ms: 3000 },
};

/** 늪 마녀: 거리를 두고 플레이어 자리에 독 웅덩이를 부른다. 가까이 가면 순간이동 */
export const WITCH = {
  stats: { name: '늪 마녀', hp: 58, atk: 22, def: 3, speed: 44, radius: 5, knockbackTaken: 1.1 } as EnemyStats,
  keepDist: 72,
  castRange: 125,
  castMs: 900,
  castRadius: 22,
  poolMs: 3500,
  blinkWhenCloser: 30,
  blinkCdMs: 3200,
  cooldownMs: 2300,
};

/** 독 웅덩이: 안에 있으면 일정 간격으로 피해 (방어력 적용) */
export const POISON = { tickMs: 500, tileAtk: 15, poolAtkMult: 0.4 };

/** 안개: 플레이어 둘레만 보인다 */
export const FOG = { clearRadius: 62, darkRadius: 118, alpha: 0.9 };

/** 화염 정령: 떠다니며 불덩이 두 발을 직선으로 쏜다 (짧은 선 예고) */
export const SPIRIT = {
  stats: { name: '화염 정령', hp: 50, atk: 26, def: 4, speed: 40, radius: 5, knockbackTaken: 1.2 } as EnemyStats,
  keepDist: 80,
  range: 130,
  aimMs: 650,
  shots: 2,
  shotGap: 260,
  speed: 170,
  hitRadius: 6,
  cooldownMs: 2200,
};

/** 드레이크: 불을 뿜고(부채꼴), 멀면 직선으로 돌진 */
export const DRAKE = {
  stats: { name: '드레이크', hp: 80, atk: 30, def: 8, speed: 58, radius: 6, knockbackTaken: 0.8 } as EnemyStats,
  breath: { range: 38, reach: 46, halfAngle: deg(40), windup: 700 },
  dash: { range: 110, windup: 600, speed: 250, length: 120, width: 14 },
  recoverMs: 650,
  cooldownMs: 1500,
};

/** 분화구: 바닥이 붉게 달아오른 뒤 불기둥 */
export const VENT = { cycleMs: 3200, warnMs: 800, upMs: 550, atk: 22 };

/** 흑요 드래곤 (최종 보스). 보스 체력 · 공격은 1배 기준: 실제 수치 = 이 값 × 지역 배율 (systems/levels.ts) */
export const DRAGON = {
  stats: { name: '흑요 드래곤', hp: 1750, atk: 71, def: 30, speed: 34, radius: 14, knockbackTaken: 0 } as EnemyStats,
  claw: { range: 46, reach: 54, halfAngle: deg(70), windup: 750 },
  /** 화염 숨결: 긴 부채꼴. 끝나면 목의 열기 배출구가 드러난다 (무방비) */
  breath: { reach: 110, halfAngle: deg(28), windup: 1100, sweep: deg(50), ms: 900, tickMs: 150 },
  vent: { ms: 2200, damageMult: 1.5 },
  meteor: { count: 5, countP2: 7, radius: 18, delay: 1200, spread: 80 },
  /** 날아올라 직선으로 덮치기 */
  dive: { windup: 900, speed: 300, length: 220, width: 26, mult: 1.3 },
  recover: 700,
  phase2: 0.6,
  phase3: 0.25,
  summonAt: [0.75, 0.45],
};

/** 늪의 히드라 (안개 늪 보스) */
export const HYDRA = {
  stats: { name: '늪의 히드라 「세 머리」', hp: 1020, atk: 45, def: 22, speed: 30, radius: 12, knockbackTaken: 0 } as EnemyStats,
  bite: { range: 44, reach: 50, halfAngle: deg(55), windup: 700, gap: 330 },
  spit: { windup: 750, count: 3, countP2: 5, spread: deg(22), speed: 135, radius: 7, poolMs: 2600 },
  dive: { sinkMs: 600, hiddenMs: 900, emergeMs: 950, radius: 30, mult: 1.3, stuckMs: 1600 },
  /** 솟아오른 직후 머리가 땅에 박혀 잠깐 무방비: 받는 피해 증가 */
  stuckDamageMult: 1.4,
  recover: 700,
  phase2: 0.5,
  summonAt: [0.66, 0.33],
};

export const GOLEM = {
  stats: { name: '광산의 골렘 「무쇠심장」', hp: 1056, atk: 45.5, def: 24, speed: 34, radius: 11, knockbackTaken: 0 } as EnemyStats,
  slam: { range: 40, reach: 46, halfAngle: deg(70), windup: 950 },
  rockfall: { count: 4, radius: 15, delay: 1150, spread: 64 },
  shockwave: { radius: 62, windup: 1300, safe: 0 },
  /** 충격파 뒤 가슴의 심장석이 드러난다: 방어력 0, 받는 피해 증가 */
  expose: { ms: 2400, damageMult: 1.6 },
  recover: 800,
  phase2: 0.5,
  summonAt: [0.66, 0.33],
};

/** 거대 늑대 (검은 숲 보스) */
/** 서리뿔 큰사슴 (긴 겨울 1막). 기본 수치는 레벨 곡선(systems/levels.ts deepCurve)에 곱해진다 */
export const STAG = {
  stats: { name: '서리뿔 큰사슴', hp: 880, atk: 19, def: 36, speed: 62, radius: 11, knockbackTaken: 0 } as EnemyStats,
  gore: { range: 42, reach: 50, halfAngle: deg(62), windup: 640 },
  charge: { min: 150, max: 300, width: 24, windup: 900, speed: 350, mult: 1.35, stunMs: 2200, exposeMult: 1.5 },
  stomp: { radius: 46, windup: 900, mult: 1.2 },
  spike: { count: 3, countP2: 5, radius: 17, gapMs: 420, delayMs: 700, mult: 0.8 },
  /** 얼음 기둥: 큰사슴이 서 있던 자리 둘레의 타원 위에 솟는다 */
  pillars: { count: 4, countP2: 6, ring: [112, 78] as [number, number], down: 36, hit: 24, regrowMs: 9000 },
  recover: 650,
  phase2: 0.5,
  howlAt: [0.7, 0.35],
};

/** 눈여우: 멀리 돌다가 번개처럼 스치고 달아난다 */
export const FOX = {
  stats: { name: '눈여우', hp: 60, atk: 26, def: 2, speed: 96, radius: 5, knockbackTaken: 1.2 } as EnemyStats,
  circle: 62,
  range: 84,
  aimMs: 430,
  dashMs: 300,
  dashSpeed: 330,
  width: 10,
  fleeMs: 900,
  cooldownMs: 1500,
  packGapMs: 450,
};

/** 서리 곰: 느리지만 잘 밀리지 않는다. 앞을 내리찍거나 곧장 들이받는다 */
export const BEAR = {
  stats: { name: '서리 곰', hp: 160, atk: 34, def: 4, speed: 40, radius: 10, knockbackTaken: 0.15 } as EnemyStats,
  bodyRadius: 8,
  slam: { range: 34, ahead: 17, radius: 25, windup: 780 },
  charge: { from: 70, to: 170, length: 150, width: 18, windup: 800, speed: 250, mult: 1.2 },
  recover: 900,
  cooldownMs: 900,
};

/** 얼어붙은 부단장 (긴 겨울 2막). 기본 수치는 레벨 곡선(systems/levels.ts deepCurve)에 곱해진다 */
export const VICE = {
  stats: { name: '얼어붙은 부단장', hp: 720, atk: 16, def: 40, speed: 66, radius: 9, knockbackTaken: 0 } as EnemyStats,
  /** 세 번 베기: 마지막은 더 넓고 아프다 */
  combo: { range: 38, reach: 44, halfAngle: deg(58), windup: 560, next: 420, step: 95, lastReach: 56, lastAngle: deg(80), lastMult: 1.3 },
  thrust: { min: 110, max: 190, width: 18, windup: 720, speed: 420, mult: 1.25 },
  /** 받아치기: 이 동안 때리면 크게 되갚는다. 참고 기다리면 자세가 풀리며 빈틈 */
  guard: { ms: 1300, tellMs: 420, cut: 0.25, radius: 62, delayMs: 330, mult: 1.35, exposeMs: 2300, exposeMult: 1.5, everyMs: 8500 },
  /** 얼음 물결: 앞으로 뻗는 얼음 가시 줄 */
  wave: { lines: 3, linesP2: 5, steps: 6, gap: 23, spread: deg(28), radius: 13, windup: 820, stepMs: 95, delayMs: 560, mult: 0.9 },
  roll: { range: 34, everyMs: 5200, ms: 300, speed: 260 },
  recover: 620,
  phase2: 0.5,
  callAt: [0.7, 0.35],
};

/** 이름 없는 겨울 (긴 겨울 종막). weak 는 그 이름 조각을 찾았을 때 */
export const NAMELESS = {
  stats: { name: '이름 없는 겨울', hp: 700, atk: 25, def: 42, speed: 46, radius: 11, knockbackTaken: 0 } as EnemyStats,
  /** 할퀴기: 곁에 있을 때. 이름과 상관없는 기본 공격 */
  claw: { range: 44, reach: 58, halfAngle: deg(62), windup: 620, next: 460, mult: 1 },
  /** 서리 고리: 틈이 있는 고리가 퍼진다 */
  ring: { windup: 850, speed: 96, max: 230, band: 7, gaps: 2, half: deg(24), everyMs: 850, mult: 1.1, weak: { gaps: 3, half: deg(34) } },
  /** 얼음 창 비: 발밑으로 잇달아 */
  spear: { windup: 600, count: 9, countP2: 13, everyMs: 210, radius: 17, delayMs: 760, mult: 0.95 },
  /** 겨울 숨결: 부채꼴로 길게 내쉰다 */
  breath: { windup: 820, ms: 900, tickMs: 300, reach: 165, half: deg(32), mult: 0.7, weak: { ms: 320, half: deg(20) } },
  /** 눈보라: 바람이 밀어붙이고 바람길에 얼음이 솟는다 */
  gust: { windup: 700, ms: 2600, push: 56, weakPush: 24, everyMs: 520, radius: 18, delayMs: 760, mult: 0.9 },
  /** 긴 밤: 불 곁에서 버틴다. 불은 차례로 옮겨 붙는다 */
  night: { at: [0.66, 0.33], hops: 4, hopMs: 4300, tellMs: 1700, safe: 44, graceMs: 2600, coldMs: 850, cold: 0.55, openMs: 3600 },
  /** 이그나르드의 불: 밝게 타는 화로에 서면 불이 겨울을 덮친다 */
  dragon: { openMs: 5200, everyMs: 11000, callMs: 8000, near: 26, exposeMs: 2700 },
  exposeMult: 1.5,
  recover: 540,
};

export const BIGWOLF = {
  stats: { name: '거대 늑대 「잿빛 송곳니」', hp: 760, atk: 24, def: 12, speed: 66, radius: 9, knockbackTaken: 0 } as EnemyStats,
  bite: { range: 34, reach: 38, halfAngle: deg(60), windup: 520, gap: 260 },
  pounce: { radius: 28, windup: 760, jump: 380, mult: 1.35 },
  dash: { length: 170, width: 20, windup: 650, speed: 330, mult: 1.25 },
  recover: 600,
  phase2: 0.5,
  howlAt: [0.7, 0.35],
};

/**
 * 보스 광폭화: 체력이 hpBelow 이하로 떨어지면 켜진다.
 * - 행동 속도 × pace (각성과 합쳐 paceMax 까지), 공격력 × atk
 * - 광폭 파동: waveEveryMs 마다 보스 주위에 빨간 고리 예고 → windupMs 뒤 터짐 (구르기로 피하기)
 */
export const RAGE = {
  hpBelow: 0.2,
  pace: 1.3,
  paceMax: 1.5,
  atk: 1.15,
  waveEveryMs: 6500,
  firstWaveMs: 1800,
  windupMs: 1100,
  /** 보스 몸 반지름에 더하는 파동 반지름 */
  waveRange: 40,
  waveMult: 1.1,
};

export const POTION = { healRatio: 0.4, cooldownMs: 800, price: 25 };
/** 검 숙련 30: 치명타 배율 (기본 1.5) */
export const SWORD_CAP_CRIT = 2.1;
export const DEATH_GOLD_LOSS = 0.1;

export const FEEL = {
  hitStopMs: 40,
  heavyHitStopMs: 75,
  critHitStopMs: 60,
  /** 타격 멈춤은 이 비율 이상 화면을 붙잡지 않는다 (빠르게 때려도 적이 얼어붙지 않게) */
  hitStopShare: 0.3,
  enemyKnockback: 120,
  shakeHeavy: { ms: 90, intensity: 0.006 },
  shakeCrit: { ms: 70, intensity: 0.0035 },
  shakeHurt: { ms: 140, intensity: 0.01 },
  vibrateHitMs: 12,
  vibrateHurtMs: 45,
};

export const UI = {
  joystickRadius: 48,
  joystickDeadZone: 0.15,
};
