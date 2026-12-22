import { describe, expect, it } from 'vitest';
import { ASPD_CAP, PLAYER } from '../src/config';
import { ULT, ULT_FX, ultHitDamage, ultUnlocked } from '../src/data/ult';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { totalAttackSpeed } from '../src/systems/progression';

describe('공격 속도', () => {
  it('잠깐 효과는 더해지고 1.6배를 넘지 못한다', () => {
    expect(totalAttackSpeed(1, [0.35])).toBeCloseTo(1.35);
    expect(totalAttackSpeed(1.1, [0.25])).toBeCloseTo(1.35);
    expect(totalAttackSpeed(ASPD_CAP.base, [0.35, 0.3, 0.25, 0.25])).toBe(ASPD_CAP.total);
  });
  it('검 3연타는 가장 빨라도 초당 4.1회 이하', () => {
    const ms = PLAYER.combo.reduce((s, c) => s + c.interval, 0) / ASPD_CAP.total;
    expect(3000 / ms).toBeLessThan(4.1);
  });
});

describe('필살기', () => {
  it('무기 셋 모두 있고 레벨 15부터 쓴다', () => {
    expect(Object.keys(ULT).sort()).toEqual(['axe', 'staff', 'sword']);
    expect(ultUnlocked(ULT_FX.level - 1)).toBe(false);
    expect(ultUnlocked(ULT_FX.level)).toBe(true);
  });
  it('보스는 한 번에 최대 체력 12%까지만, 보통 몬스터는 그대로', () => {
    const hits = Array.from({ length: ULT_FX.hits }, () => ultHitDamage(1e6, true, 10000));
    expect(hits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1200);
    expect(ultHitDamage(1e6, false, 10000)).toBe(1e6);
    expect(ultHitDamage(50, true, 10000)).toBe(50);
  });
  it('대기시간은 저장되고, 이상한 값은 바로잡는다', () => {
    expect(normalizeSave({ ...newSave(), ultCd: 30000 })!.ultCd).toBe(30000);
    expect(normalizeSave({ ...newSave(), ultCd: 9e9 })!.ultCd).toBeLessThanOrEqual(ULT_FX.cooldownMs);
    expect(normalizeSave({ ...newSave(), ultCd: 'x' })!.ultCd).toBe(0);
  });
  it('예전 저장은 그대로 열리고 바뀐 점을 한 번 알린다', () => {
    const old = { ...newSave(), rules: 2, level: 30 } as unknown as Record<string, unknown>;
    delete old.ultCd;
    const d = normalizeSave(old)!;
    expect(d.level).toBe(30);
    expect(d.rules).toBe(RULES_VERSION);
    expect(d.migrated).toContain('필살기');
  });
});
