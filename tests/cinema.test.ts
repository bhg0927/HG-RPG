import { describe, expect, it } from 'vitest';
import { exportCode, importCode, newSave } from '../src/state/save';
import { focusAt, INTRO, introPlan } from '../src/systems/cinema';

describe('보스 등장', () => {
  it('처음은 2.5초, 다음부터 1초', () => {
    expect(introPlan(false).total).toBe(2500);
    expect(introPlan(true).total).toBe(1000);
  });
  it('카메라는 플레이어에서 떠나 보스에 머물고, 끝에는 플레이어에게 돌아와 있다', () => {
    for (const p of [INTRO.long, INTRO.short]) {
      expect(focusAt(p, 0)).toBe(0);
      expect(focusAt(p, p.go)).toBe(1);
      expect(focusAt(p, p.total - p.back)).toBe(1);
      expect(focusAt(p, p.total - 1)).toBeLessThan(0.01);
      for (let t = 0; t < p.total; t += 5) expect(Math.abs(focusAt(p, t + 5) - focusAt(p, t))).toBeLessThan(0.1);
      expect(p.total - p.go - p.back).toBeGreaterThan(400); // 보스를 볼 틈
    }
  });
  it('만난 보스가 저장되고, 모르는 이름은 버린다', () => {
    const s = newSave();
    s.met = ['chief', 'nobody', 'dragon'];
    expect(importCode(exportCode(s))!.met).toEqual(['chief', 'dragon']);
    const old = newSave() as Partial<ReturnType<typeof newSave>>;
    delete old.met;
    expect(importCode(exportCode(old as ReturnType<typeof newSave>))!.met).toEqual([]);
  });
});
