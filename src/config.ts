/**
 * 조작감·전투 수치. 손맛 조정은 대부분 이 파일만 고치면 된다.
 * 시간 단위는 ms, 거리 단위는 월드 픽셀(타일 1칸 = 16px).
 */
const deg = (d: number) => (d * Math.PI) / 180;

export const TILE = 16;
/** 화면 가로에 보이는 타일 수. 작을수록 크게 보인다 */
export const VIEW_TILES_WIDE = 12;
export const WORLD = { w: 30 * TILE, h: 40 * TILE };

export interface ComboStep {
  reach: number; // 공격이 닿는 거리
  halfAngle: number; // 부채꼴 반각
  mult: number; // 피해 배율
  interval: number; // 다음 공격까지
  lunge: number; // 공격하며 앞으로 내딛는 거리
  heavy: boolean; // 막타(화면 흔들림, 긴 타격 멈춤)
}

export const PLAYER = {
  maxHp: 100,
  atk: 10,
  def: 5,
  critChance: 0.12,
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

export const SPAWN = {
  intervalMs: 900,
  startAlive: 4, // 처음 동시에 있는 적 수
  maxAlive: 14,
  growEveryKills: 5, // 이만큼 잡을 때마다 동시 적 수 +1
  minDistFromPlayer: 110,
  goblinRatio: 0.4,
  portalMs: 600, // 등장 예고
};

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
