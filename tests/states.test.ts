import { describe, expect, it } from 'vitest';
import { SKILLS } from '../src/data/skills';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { buffUptime, burstTotal, linkShare } from '../src/systems/balance';
import { computeStats } from '../src/systems/progression';
import { autoLearn, canLearn, pointsLeft, pointsSpent, pointsTotal, skillEffects } from '../src/systems/skills';
import { burstMult, deepen, MAX_DEPTH, heavyBurst, STATE_IDS } from '../src/systems/states';

const none = skillEffects({});
const st = { ...computeStats(20, []), attackSpeed: 1 };

describe('상태 연계', () => {
  it('상태가 묻은 적을 때리면 세 단계까지 깊어지고, 상태가 없으면 0', () => {
    expect(deepen(0, false)).toBe(0);
    expect(deepen(0, true)).toBe(2);
    expect(deepen(2, true)).toBe(3);
    expect(deepen(3, true)).toBe(MAX_DEPTH);
    expect(deepen(3, false)).toBe(0);
  });

  it('깊을수록 세게 터지고, 얼어붙은 적의 한기는 더 세다', () => {
    for (const s of STATE_IDS) {
      expect(burstMult(s, 1, none)).toBeLessThan(burstMult(s, 2, none));
      expect(burstMult(s, 2, none)).toBeLessThan(burstMult(s, 3, none));
    }
    expect(burstMult('chill', 3, none, true)).toBeGreaterThan(burstMult('chill', 3, none));
  });

  it('묵직한 한 방: 평소 40%, 기폭제 75%, 버프 중 100%', () => {
    expect(heavyBurst(false, null)).toBe(0.4);
    expect(heavyBurst(false, 0.75)).toBe(0.75);
    expect(heavyBurst(true, 0.75)).toBe(1);
    // 특성을 다 찍어도 버프가 늘 켜져 있지는 않다
    expect(buffUptime(skillEffects({ spin_fast: 4, spin_wide: 3 }))).toBeLessThan(0.6);
  });

  it('궁극기 · 폭발의 몫이 20~50%이고, 주력을 넘지는 않는다', () => {
    for (const s of STATE_IDS) {
      // 한 적과 무리의 평균
      const share = (linkShare('wave', 30, st, none, [s], 1).share + linkShare('wave', 30, st, none, [s], 4).share) / 2;
      expect(share, s).toBeGreaterThan(0.2);
      expect(share, s).toBeLessThan(0.5);
    }
  });

  it('무리에서 상태끼리 폭발 피해가 두 배 넘게 벌어지지 않는다', () => {
    const v = STATE_IDS.map((s) => burstTotal([s], none, 4));
    expect(Math.max(...v) / Math.min(...v)).toBeLessThan(2.3);
  });

  it('버프 · 궁극 특성과 주력 특성의 전체 피해가 비슷하다', () => {
    const link = skillEffects({ spin_power: 5, spin_fast: 4, burst: 5 });
    const main = skillEffects({ focus: 5, sharp: 9, ks_devotion: 1 });
    for (const n of [1, 4] as const) {
      const a = linkShare('wave', 30, st, link, ['burn'], n).total;
      const b = linkShare('wave', 30, st, main, ['burn'], n).total * (1 + main.atkPct);
      expect(Math.max(a, b) / Math.min(a, b)).toBeLessThan(1.4);
    }
  });
});

describe('특성 개편', () => {
  it('추천대로 찍기: 규칙을 지키며 포인트를 남기지 않고, 핵심 특성은 건드리지 않는다', () => {
    for (const lv of [2, 10, 25, 40, 60]) {
      const r = autoLearn(lv, {});
      expect(pointsLeft(lv, r)).toBe(0);
      expect(pointsSpent(r)).toBe(pointsTotal(lv));
      expect(SKILLS.some((d) => d.keystone && r[d.id])).toBe(false);
    }
    const mine = autoLearn(30, { sharp: 10 });
    expect(mine.sharp).toBe(10);
    // 추천대로 가도 20레벨대에 핵심 특성을 고를 수 있다
    const r = autoLearn(30, {});
    expect(canLearn(31, r, 'ks_chainreact').ok && canLearn(31, r, 'ks_devotion').ok).toBe(true);
  });

  it('예전 저장: 찍어 둔 특성은 그대로, 무료 초기화 한 번', () => {
    const old = { ...newSave(), level: 20, rules: 6, skills: { sharp: 5, spin_power: 3 } };
    const d = normalizeSave(JSON.parse(JSON.stringify(old)))!;
    expect(d.rules).toBe(RULES_VERSION);
    expect(d.skills).toEqual({ sharp: 5, spin_power: 3 });
    expect(d.freeReset).toBe(true);
    expect(d.migrated).toContain('상태 연계');
    // 쓰고 나면 다시 생기지 않는다
    expect(normalizeSave(JSON.parse(JSON.stringify({ ...d, freeReset: false })))!.freeReset).toBe(false);
    expect(normalizeSave(JSON.parse(JSON.stringify(newSave())))!.freeReset).toBe(false);
  });
});
