import { describe, expect, it } from 'vitest';
import { angleDiff, applyDeadZone, computeDamage, inSector, nearest, targetAlive } from '../src/systems/combat';

describe('computeDamage', () => {
  it('방어력 0, 편차 중간이면 공격력×배율 그대로', () => {
    expect(computeDamage(10, 1, 0, false, 0.5)).toBe(10);
  });
  it('방어력 100이면 절반', () => {
    expect(computeDamage(20, 1, 100, false, 0.5)).toBe(10);
  });
  it('치명타는 1.5배', () => {
    expect(computeDamage(10, 1, 0, true, 0.5)).toBe(15);
  });
  it('아무리 방어가 높아도 최소 1', () => {
    expect(computeDamage(1, 0.1, 99999, false, 0)).toBe(1);
  });
  it('편차는 ±10%', () => {
    expect(computeDamage(100, 1, 0, false, 0)).toBe(90);
    expect(computeDamage(100, 1, 0, false, 1)).toBe(110);
  });
});

describe('inSector (부채꼴 공격 판정)', () => {
  const o = { x: 0, y: 0 };
  it('정면 사거리 안은 맞는다', () => {
    expect(inSector(o, 0, { x: 20, y: 0 }, 22, Math.PI / 3)).toBe(true);
  });
  it('뒤쪽은 안 맞는다', () => {
    expect(inSector(o, 0, { x: -10, y: 0 }, 22, Math.PI / 3)).toBe(false);
  });
  it('사거리 밖이어도 몸 크기만큼은 맞는다', () => {
    expect(inSector(o, 0, { x: 25, y: 0 }, 22, Math.PI / 3, 0)).toBe(false);
    expect(inSector(o, 0, { x: 25, y: 0 }, 22, Math.PI / 3, 5)).toBe(true);
  });
  it('각도 경계를 넘는 각(π 근처)도 제대로 계산', () => {
    expect(inSector(o, Math.PI, { x: -20, y: 1 }, 22, Math.PI / 6)).toBe(true);
    expect(Math.abs(angleDiff(Math.PI - 0.1, -Math.PI + 0.1))).toBeCloseTo(0.2);
  });
});

describe('nearest (자동 조준)', () => {
  it('범위 안의 가장 가까운 적을 고른다', () => {
    const list = [{ x: 50, y: 0, id: 'a' }, { x: 10, y: 10, id: 'b' }, { x: 100, y: 0, id: 'c' }];
    expect(nearest({ x: 0, y: 0 }, list, 70)?.id).toBe('b');
  });
  it('범위 안에 없으면 null', () => {
    expect(nearest({ x: 0, y: 0 }, [{ x: 100, y: 0 }], 70)).toBeNull();
  });
});

describe('applyDeadZone (조이스틱)', () => {
  it('데드존 안은 0', () => {
    expect(applyDeadZone(0.1, 0, 0.15)).toEqual({ x: 0, y: 0 });
  });
  it('끝까지 밀면 길이 1', () => {
    const v = applyDeadZone(0, 1, 0.15);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });
});

describe('targetAlive (적 수 증가)', () => {
  it('잡을수록 늘고 최대치에서 멈춘다', () => {
    expect(targetAlive(0, 4, 5, 14)).toBe(4);
    expect(targetAlive(10, 4, 5, 14)).toBe(6);
    expect(targetAlive(1000, 4, 5, 14)).toBe(14);
  });
});
