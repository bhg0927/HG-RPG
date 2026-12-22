/**
 * 전투 규칙 (화면과 분리된 순수 함수). tests/combat.test.ts 에서 검사한다.
 */
export interface Vec {
  x: number;
  y: number;
}

/**
 * 피해 = 공격력 × 배율 × (100 / (100 + 방어력)) × 치명타(기본 1.5) × 편차(0.9~1.1)
 * @param roll 0~1 사이 난수 (편차용)
 */
export function computeDamage(atk: number, mult: number, def: number, crit: boolean, roll: number, critMult = 1.5): number {
  const variance = 0.9 + Math.min(1, Math.max(0, roll)) * 0.2;
  const raw = atk * mult * (100 / (100 + Math.max(0, def))) * (crit ? critMult : 1) * variance;
  return Math.max(1, Math.round(raw));
}

/** 두 각도의 차이를 -π ~ π 로 */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * 부채꼴 판정: origin에서 facing 방향으로 reach 거리, ±halfAngle 안에 target이 있는가.
 * targetRadius만큼 몸이 크다고 보고 판정을 너그럽게 한다.
 */
export function inSector(
  origin: Vec,
  facing: number,
  target: Vec,
  reach: number,
  halfAngle: number,
  targetRadius = 0,
): boolean {
  const d = dist(origin, target);
  if (d > reach + targetRadius) return false;
  if (d <= targetRadius) return true; // 겹쳐 있으면 무조건 맞음
  const ang = Math.atan2(target.y - origin.y, target.x - origin.x);
  // 몸 크기만큼 각도도 조금 너그럽게
  const slack = Math.asin(Math.min(1, targetRadius / d));
  return Math.abs(angleDiff(ang, facing)) <= halfAngle + slack;
}

/** maxDist 안에서 가장 가까운 대상 */
export function nearest<T extends Vec>(origin: Vec, list: Iterable<T>, maxDist: number): T | null {
  let best: T | null = null;
  let bestD = maxDist;
  for (const item of list) {
    const d = dist(origin, item);
    if (d <= bestD) {
      best = item;
      bestD = d;
    }
  }
  return best;
}

/** 조이스틱 입력: 데드존을 빼고 0~1로 다시 늘린 벡터 */
export function applyDeadZone(x: number, y: number, deadZone: number): Vec {
  const len = Math.hypot(x, y);
  if (len <= deadZone) return { x: 0, y: 0 };
  const clamped = Math.min(1, len);
  const scaled = (clamped - deadZone) / (1 - deadZone);
  return { x: (x / len) * scaled, y: (y / len) * scaled };
}

/** 잡은 수에 따른 동시 적 수 */
export function targetAlive(kills: number, start: number, growEvery: number, max: number): number {
  return Math.min(max, start + Math.floor(kills / growEvery));
}
