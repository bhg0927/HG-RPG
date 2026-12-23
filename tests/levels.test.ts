import { describe, expect, it } from 'vitest';
import { BIGWOLF, CHIEF, DRAGON, DRAKE, GOLEM, HYDRA, SKELETON, KOBOLD, TOAD, WITCH, WOLF, SLINGER, SPIRIT } from '../src/config';
import { fight, refStats, modernGain } from '../src/systems/balance';
import { MAINS, type MainId } from '../src/data/mains';
import { bossStats, deepLevel, isBossRoom, openScale, rewardScale, levelGap, zoneLevelOf, zoneScale, ZONE_LEVEL } from '../src/systems/levels';
import { pointsTotal } from '../src/systems/skills';
import { addExp, expToNext, MAX_LEVEL } from '../src/systems/progression';
import { emberExpFor, legacyEmberExp } from '../src/systems/ember';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';

describe('레벨 차 보정', () => {
  it('같은 레벨이면 보정 없음', () => {
    expect(levelGap(20, 20)).toEqual({ dealt: 1, taken: 1, exp: 1 });
  });
  it('내가 낮으면 버겁고(최대 5레벨분), 경험치는 조금 더', () => {
    const g = levelGap(17, 20);
    expect(g.dealt).toBeCloseTo(0.82);
    expect(g.taken).toBeCloseTo(1.18);
    expect(g.exp).toBeGreaterThan(1);
    expect(levelGap(1, 40).dealt).toBeCloseTo(0.7);
  });
  it('내가 높으면 숨통이 트이지만 너무 높으면 경험치가 준다', () => {
    expect(levelGap(23, 20).dealt).toBeCloseTo(1.06);
    expect(levelGap(23, 20).exp).toBe(1);
    expect(levelGap(27, 20).exp).toBe(0.5);
    expect(levelGap(40, 20).exp).toBe(0.1);
    expect(levelGap(40, 20).dealt).toBeCloseTo(1.2);
  });
  it('지역 레벨: 이야기 순서대로 오르고, 시련의 굴은 층마다 2레벨', () => {
    expect(zoneLevelOf('town')).toBe(1);
    expect(zoneLevelOf('peak')).toBe(ZONE_LEVEL.peak);
    expect(deepLevel(1)).toBe(6);
    expect(zoneScale('deep', 20).level).toBe(44);
    expect(zoneScale('deep', 21).hp).toBeGreaterThan(zoneScale('deep', 20).hp);
    expect(zoneScale('deep', 40).hp).toBeGreaterThan(zoneScale('deep', 28).hp);
  });
});

describe('만렙 60 · 성장 속도', () => {
  it('스킬 포인트: 40까지 레벨마다 1, 그 뒤 2레벨마다 1', () => {
    expect(MAX_LEVEL).toBe(60);
    expect(pointsTotal(40)).toBe(39);
    expect(pointsTotal(41)).toBe(39);
    expect(pointsTotal(42)).toBe(40);
    expect(pointsTotal(60)).toBe(49);
  });
  it('드래곤 권장 레벨까지 예전(약 7.8만)보다 훨씬 많은 경험치가 든다', () => {
    let t = 0;
    for (let l = 1; l < ZONE_LEVEL.peak; l++) t += expToNext(l);
    expect(t).toBeGreaterThan(300000);
  });
  it('보스 첫 처치 경험치는 1레벨을 넘지 않는다', () => {
    const cases = [[75, 'dungeon'], [180, 'den'], [380, 'quarry'], [550, 'lair'], [800, 'peak']] as const;
    for (const [exp, zone] of cases) {
      const sc = zoneScale(zone);
      expect(exp * sc.exp).toBeLessThan(expToNext(sc.level));
    }
  });
  it('잔불 각인 포인트는 예전보다 비싸다', () => {
    expect(emberExpFor(0)).toBeGreaterThan(5000);
  });
});

describe('보스 지역의 레벨 차', () => {
  it('모자라면 다른 곳보다 버겁고 8레벨에서 멈춘다', () => {
    expect(levelGap(22, 25, true).dealt).toBeCloseTo(0.76);
    expect(levelGap(22, 25, true).taken).toBeCloseTo(1.24);
    expect(levelGap(10, 25, true)).toEqual(levelGap(17, 25, true));
    expect(levelGap(17, 25, true).dealt).toBeCloseTo(0.36);
    expect(levelGap(22, 25, true).exp).toBe(levelGap(22, 25).exp);
  });
  it('권장 레벨 이상이면 같다. 족장과 보통 지역은 빠진다', () => {
    for (const lv of [25, 28, 40]) expect(levelGap(lv, 25, true)).toEqual(levelGap(lv, 25));
    expect(['den', 'quarry', 'lair', 'peak'].every(isBossRoom)).toBe(true);
    expect(['dungeon', 'field', 'swamp', 'deep'].some(isBossRoom)).toBe(false);
  });
  it('늪 · 화산은 경험치만 1.4배 (골드는 그대로)', () => {
    for (const [m, lv] of [['swamp', 29], ['volcano', 39]] as const) {
      expect(openScale(lv, m).exp / rewardScale(lv).exp).toBeCloseTo(1.4);
      expect(openScale(lv, m).gold).toBeCloseTo(rewardScale(lv).gold);
    }
    expect(openScale(12, 'forest').exp).toBeCloseTo(rewardScale(12).exp);
  });
});

const MAIN_IDS = (Object.keys(MAINS) as MainId[]).filter((id) => MAINS[id].mastery > 0);

describe('밸런스 목표 (npm run balance 와 같은 계산)', () => {
  const rows = [
    { z: 'forest', mobs: [WOLF, SLINGER], prev: 3 },
    { z: 'mine', mobs: [SKELETON, KOBOLD], prev: 5 },
    { z: 'swamp', mobs: [TOAD, WITCH], prev: 6 },
    { z: 'volcano', mobs: [SPIRIT, DRAKE], prev: 7 },
  ] as const;
  for (const r of rows) {
    it(`${r.z}: 권장 레벨로 막 들어가면 보통 몬스터 평타 6~9대 · 주력 기술로 4~8대, 버티는 건 6~11대`, () => {
      const lv = ZONE_LEVEL[r.z];
      const sc = zoneScale(r.z);
      const mob = {
        hp: (r.mobs.reduce((s, m) => s + m.stats.hp, 0) / r.mobs.length) * sc.hp,
        atk: (r.mobs.reduce((s, m) => s + m.stats.atk, 0) / r.mobs.length) * sc.atk,
        def: r.mobs.reduce((s, m) => s + m.stats.def, 0) / r.mobs.length,
      };
      const st = refStats({ level: lv, gearTier: r.prev, rarity: 1, plus: 2, masteryLv: Math.floor(lv / 3), codexAtkPct: Math.min(14, lv / 3) * 0.005 });
      const res = fight(st, lv, lv, mob);
      expect(res.hitsToKill).toBeGreaterThan(6);
      expect(res.hitsToKill).toBeLessThan(9.2);
      const gains = MAIN_IDS.map((id) => modernGain(id, lv, st, 1)).sort((a, b) => a - b);
      const main = res.hitsToKill / gains[gains.length >> 1];
      expect(main).toBeGreaterThan(4);
      expect(main).toBeLessThan(8);
      expect(res.hitsToDie).toBeGreaterThan(6);
      expect(res.hitsToDie).toBeLessThan(11);
    });
  }
  const bosses = [
    { z: 'dungeon', b: CHIEF, prev: 1 },
    { z: 'den', b: BIGWOLF, prev: 4 },
    { z: 'quarry', b: GOLEM, prev: 5 },
    { z: 'lair', b: HYDRA, prev: 6 },
    { z: 'peak', b: DRAGON, prev: 7 },
  ] as const;
  for (const r of bosses) {
    it(`${r.z} 보스: 권장 레벨이면 평타 50~150초 · 주력 기술로 50~125초, 레벨을 올리면 확실히 빨라진다`, () => {
      const lv = ZONE_LEVEL[r.z];
      const boss = bossStats(r.b.stats, r.z);
      const mob = { hp: 100, atk: 10, def: 0 };
      const a = fight(refStats({ level: lv, gearTier: r.prev, rarity: 1, plus: 2, masteryLv: Math.floor(lv / 3), codexAtkPct: 0.05 }), lv, lv, mob, boss);
      const b = fight(refStats({ level: lv + 3, gearTier: r.prev + 1, rarity: 2, plus: 4, masteryLv: Math.floor(lv / 3), codexAtkPct: 0.05 }), lv + 3, lv, mob, boss);
      expect(a.bossSec!).toBeGreaterThan(50);
      expect(a.bossSec!).toBeLessThan(150);
      const st = refStats({ level: lv, gearTier: r.prev, rarity: 1, plus: 2, masteryLv: Math.floor(lv / 3), codexAtkPct: 0.05 });
      const gains = MAIN_IDS.map((id) => modernGain(id, lv, st, 1)).sort((x, y) => x - y);
      const main = a.bossSec! / gains[gains.length >> 1];
      expect(main).toBeGreaterThan(50);
      expect(main).toBeLessThan(125);
      expect(b.bossSec!).toBeLessThan(a.bossSec! * 0.75);
    });
  }
});

describe('예전 저장 옮기기 (만렙 40 → 60)', () => {
  it('잔불 각인 포인트를 경험치로 돌려받고 레벨이 오른다', () => {
    const old = newSave() as unknown as Record<string, unknown>;
    old.level = 40;
    old.ember = { exp: 100, earned: 10, spent: { might: 10 } };
    delete old.rules;
    delete old.migrated;
    const d = normalizeSave(old)!;
    expect(d.rules).toBe(RULES_VERSION);
    expect(d.ember.earned).toBe(0);
    const refund = legacyEmberExp({ exp: 100, earned: 10, spent: {} });
    expect(d.level).toBe(addExp(40, 0, refund).level);
    expect(d.level).toBeGreaterThan(40);
    expect(d.migrated).toContain('10점');
  });
  it('새 규칙 저장은 다시 옮기지 않는다', () => {
    const s = newSave();
    s.level = 45;
    s.ember.earned = 3;
    const d = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect(d.level).toBe(45);
    expect(d.ember.earned).toBe(3);
    expect(d.migrated).toBe('');
  });
});
