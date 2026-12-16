import { describe, expect, it } from 'vitest';
import { DRAGON } from '../src/config';
import { AWAKEN_MAX, awakenedDragon, awakenScale, newAwaken, onDragonKill, sanitizeAwaken } from '../src/systems/awaken';
import { newSave, normalizeSave } from '../src/state/save';

describe('각성한 드래곤', () => {
  it('0단계(첫 만남)는 원래 수치 그대로', () => {
    expect(awakenedDragon(DRAGON.stats, 0)).toEqual(DRAGON.stats);
  });

  it('단계가 오를수록 체력·공격·방어·속도가 커진다', () => {
    let prev = awakenedDragon(DRAGON.stats, 1);
    expect(prev.hp).toBe(DRAGON.stats.hp * 3);
    for (let lv = 2; lv <= AWAKEN_MAX; lv++) {
      const cur = awakenedDragon(DRAGON.stats, lv);
      expect(cur.hp).toBeGreaterThan(prev.hp);
      expect(cur.atk).toBeGreaterThan(prev.atk);
      expect(cur.def).toBeGreaterThan(prev.def);
      prev = cur;
    }
    expect(awakenScale(AWAKEN_MAX).pace).toBeLessThanOrEqual(1.4);
  });

  it('처음 잡으면 1단계, 가장 높은 단계를 잡을 때만 다음 단계가 열린다', () => {
    const st = newAwaken();
    expect(onDragonKill(st, 0)).toBe(1);
    expect(st).toEqual({ unlocked: 1, pick: 1 });
    expect(onDragonKill(st, 1)).toBe(2);
    st.pick = 1;
    expect(onDragonKill(st, 1)).toBeNull(); // 낮은 단계로 잡으면 그대로
    expect(st.unlocked).toBe(2);
    st.unlocked = AWAKEN_MAX;
    expect(onDragonKill(st, AWAKEN_MAX)).toBeNull();
  });

  it('예전 저장(엔딩 본 뒤)은 1단계부터, 이상한 값은 정리', () => {
    expect(sanitizeAwaken(undefined, true)).toEqual({ unlocked: 1, pick: 1 });
    expect(sanitizeAwaken(undefined, false)).toEqual({ unlocked: 0, pick: 0 });
    expect(sanitizeAwaken({ unlocked: 999, pick: -5 }, true)).toEqual({ unlocked: AWAKEN_MAX, pick: 1 });
    expect(sanitizeAwaken({ unlocked: 5, pick: 3 }, true)).toEqual({ unlocked: 5, pick: 3 });
    const raw = { ...newSave(), flags: { ...newSave().flags, dragonDefeated: true } } as Record<string, unknown>;
    delete raw.awaken;
    expect(normalizeSave(raw)?.awaken).toEqual({ unlocked: 1, pick: 1 });
  });
});
