import { describe, expect, it } from 'vitest';
import { ASPD_CAP, PLAYER } from '../src/config';
import { ULT_FX, ULTS, ultHitDamage, ultUnlocked } from '../src/data/ult';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { skillEffects } from '../src/systems/skills';
import { mainRuneFx } from '../src/systems/mainRunes';
import { equipRune, masteryTechFx, newTechState, runeFx } from '../src/systems/techs';
import { ultNumbers } from '../src/systems/ult';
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

describe('궁극기', () => {
  it('타격 몫을 더하면 1이고, 레벨 15부터 쓴다', () => {
    for (const u of Object.values(ULTS)) expect(u.beats.reduce((a, b) => a + b, 0), u.id).toBeCloseTo(1);
    expect(ultUnlocked(ULT_FX.level - 1)).toBe(false);
    expect(ultUnlocked(ULT_FX.level)).toBe(true);
  });
  it('보스는 한 번에 정해진 몫까지만, 보통 몬스터는 그대로', () => {
    for (const u of Object.values(ULTS)) {
      const sum = u.beats.reduce((a, b) => a + ultHitDamage(1e9, true, 100000, u.cap * b), 0);
      expect(sum, u.id).toBeLessThanOrEqual(100000 * u.cap);
      expect(sum, u.id).toBeGreaterThan(100000 * u.cap * 0.99);
      expect(u.cap).toBeLessThanOrEqual(ULT_FX.capMax);
    }
    expect(ultHitDamage(1e6, false, 10000, 0.01)).toBe(1e6);
    expect(ultHitDamage(50, true, 10000, 0.01)).toBe(50);
  });
  it('룬 · 특성 · 숙련을 다 모아도 대기는 20초, 보스 상한은 12%', () => {
    const t = { ...newTechState(), runes: ['flow3', 'might3'] };
    const n = ultNumbers('moonflash', { fx: skillEffects({ spin_power: 5, spin_fast: 4 }), rune: runeFx(t, 60), mastery: masteryTechFx('sword', 50), techPct: 0.25, extraCd: 0.3 });
    expect(n.cooldownMs).toBe(ULT_FX.minMs);
    expect(n.cap).toBe(ULT_FX.capMax);
    expect(n.dmg).toBeGreaterThan(1.8);
    const plain = ultNumbers('blades', { fx: skillEffects({}), rune: runeFx(newTechState(), 60), mastery: masteryTechFx('sword', 0), techPct: 0 });
    expect(plain).toEqual({ dmg: 1, cap: 0.08, cooldownMs: 30000, range: 1 });
  });
  it('확장의 룬: 화면 전체형은 피해, 나머지는 범위', () => {
    const o = { fx: skillEffects({}), rune: runeFx({ ...newTechState(), runes: ['wide3', null] }, 60), mastery: masteryTechFx('sword', 0), techPct: 0 };
    expect(ultNumbers('blades', o).dmg).toBeCloseTo(1.175);
    expect(ultNumbers('moonflash', o)).toMatchObject({ dmg: 1, range: 1.35 });
  });
  it('서리 · 감전 · 맹독 · 수호는 궁극기에서 값이 다르다', () => {
    const fx = (k: string) => runeFx({ ...newTechState(), runes: [k, null] }, 60);
    expect(fx('frost3').freezeMs).toBe(2000);
    expect(fx('shock3').shock).toBe(0.12);
    expect(fx('venom2').venomPerSec).toBe(0.45);
    expect(fx('ward1').ward).toBe(0.15);
    expect(mainRuneFx(['shock3']).tintValue).toBe(0.11);
    const st = { ...newTechState(), bag: { frost1: 1, haste1: 1 } };
    expect(equipRune(st, 0, 'frost1', 30)).toBe(true);
    expect(equipRune(st, 1, 'haste1', 60)).toBe(false);
  });
  it('대기시간은 저장되고, 이상한 값은 바로잡는다', () => {
    expect(normalizeSave({ ...newSave(), ultCd: 12000 })!.ultCd).toBe(12000);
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
