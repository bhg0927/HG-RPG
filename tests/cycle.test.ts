import { describe, expect, it } from 'vitest';
import { canAdvanceCycle, cycleBossesFromFlags, cycleScale, rageFor, recordCycleBoss, sanitizeCycleBosses, type CycleBoss } from '../src/systems/cycle';
import { exportCode, importCode, newSave, parseSave } from '../src/state/save';

describe('회차', () => {
  it('1회차는 기본, 오를수록 세지고 보상도 늘어난다', () => {
    expect(cycleScale(1)).toEqual({ hp: 1, atk: 1, def: 0, reward: 1 });
    const c3 = cycleScale(3);
    expect(c3.hp).toBeCloseTo(1.9);
    expect(c3.atk).toBeCloseTo(1.6);
    expect(c3.def).toBe(16);
    expect(c3.reward).toBeCloseTo(1.8);
  });

  it('광폭화는 회차가 오를수록 빨라지되 한계가 있다', () => {
    expect(rageFor(1, 'chief')).toEqual({ hpBelow: 0.2, afterMs: 60000 });
    expect(rageFor(3, 'chief').afterMs).toBeCloseTo(48000);
    expect(rageFor(50, 'chief')).toEqual({ hpBelow: 0.4, afterMs: 30000 });
  });

  it('보스 다섯을 모두 잡아야 다음 회차가 열린다', () => {
    const list: CycleBoss[] = [];
    expect(recordCycleBoss(list, 'chief')).toBe(false);
    expect(recordCycleBoss(list, 'chief')).toBe(false); // 중복은 무시
    expect(recordCycleBoss(list, 'slime')).toBe(false);
    recordCycleBoss(list, 'bigwolf');
    recordCycleBoss(list, 'golem');
    recordCycleBoss(list, 'hydra');
    expect(canAdvanceCycle(1, list)).toBe(false);
    expect(recordCycleBoss(list, 'dragon')).toBe(true);
    expect(canAdvanceCycle(1, list)).toBe(true);
    expect(canAdvanceCycle(99, list)).toBe(false);
  });

  it('저장 검증: 이상한 값은 걸러 낸다', () => {
    expect(sanitizeCycleBosses(['chief', 'chief', 'x', 3, 'dragon'])).toEqual(['chief', 'dragon']);
    expect(sanitizeCycleBosses('nope')).toEqual([]);
  });

  it('회차가 없던 옛 저장은 1회차, 잡은 보스는 그대로 인정', () => {
    const s = newSave() as unknown as Record<string, unknown>;
    delete s.cycle;
    delete s.cycleBosses;
    (s.flags as Record<string, boolean>).chiefDefeated = true;
    (s.flags as Record<string, boolean>).wolfDefeated = true;
    const d = parseSave(JSON.stringify(s))!;
    expect(d.cycle).toBe(1);
    expect(d.cycleBosses).toEqual(['chief', 'bigwolf']);
    expect(cycleBossesFromFlags({ chiefDefeated: true, wolfDefeated: true, golemDefeated: true, hydraDefeated: true, dragonDefeated: true })).toHaveLength(5);
  });

  it('회차는 저장 코드로 오가도 유지된다', () => {
    const s = newSave();
    s.cycle = 4;
    s.cycleBosses = ['golem'];
    const back = importCode(exportCode(s))!;
    expect(back.cycle).toBe(4);
    expect(back.cycleBosses).toEqual(['golem']);
  });
});
