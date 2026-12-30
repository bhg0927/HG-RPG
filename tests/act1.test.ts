import { describe, expect, it } from 'vitest';
import { activeBuffs, BUFF2_LEVEL } from '../src/data/buffs';
import { MATERIAL_HOME } from '../src/data/services';
import { BASE_BY_ID, ITEM_BASES, type Item, SLOTS } from '../src/data/items';
import { MAPS } from '../src/data/maps';
import { SET_BY_ID } from '../src/data/sets';
import { ULT_FX } from '../src/data/ult';
import { exportCode, importCode, newSave, sanitizeItem } from '../src/state/save';
import { canAfford, craftTier, pay } from '../src/systems/crafting';
import { canRise, itemName, itemStats, riseCost } from '../src/systems/items';
import { setWinterHard, STAG_LEVEL, zoneScale } from '../src/systems/levels';
import { mercSkillPower } from '../src/systems/mercs';
import { expToNext, MAX_LEVEL } from '../src/systems/progression';
import { questProgress, sanitizeQuests } from '../src/systems/quests';
import { knownMaterials } from '../src/systems/services';
import { GUST, gustAt, LOGS, VIGIL, vigilStep } from '../src/systems/winter';

const gear = (base: string, o: Partial<Item> = {}): Item => ({ uid: 'u1', base, rarity: 2, tier: 8, affixes: [{ stat: 'atk', value: 5 }], plus: 6, ...o });

describe('9단계 장비와 승급', () => {
  it('일곱 칸 모두 9단계가 있고, 8단계보다 세다', () => {
    for (const slot of SLOTS) {
      const of = (t: number) => ITEM_BASES.filter((b) => b.slot === slot && b.tier === t && !b.bossOnly && !b.region);
      expect(of(9).length, slot).toBeGreaterThan(0);
      for (const n of of(9)) {
        const old = of(8).find((b) => b.weapon === n.weapon)!;
        for (const k of ['atk', 'def', 'hp'] as const) expect(n.stats[k] ?? 0, `${n.id} ${k}`).toBeGreaterThanOrEqual(old.stats[k] ?? 0);
      }
    }
    for (const ids of Object.values(SET_BY_ID.antler.pieces)) for (const id of ids!) expect(BASE_BY_ID[id]).toMatchObject({ tier: 9, bossOnly: true });
    expect(craftTier(false, 0, false, false, false, false, true)).toBe(9);
  });
  it('승급: 기본 능력치만 오르고 옵션 · 강화는 그대로. 한 번만, 8단계(또는 각성한) 장비만', () => {
    const it8 = gear('obsidian_sword');
    expect(canRise(it8)).toBe(true);
    const up = { ...it8, up: true };
    expect(canRise(up)).toBe(false);
    expect(itemStats(up).atk! - 5).toBeCloseTo((itemStats(it8).atk! - 5) * 1.2, -1);
    expect(itemName(up)).toContain('서리 벼린');
    expect(canRise(gear('mistsilver_sword'))).toBe(false);
    expect(canRise(gear('hydra_staff'))).toBe(false);
    expect(canRise(gear('hydra_staff', { awk: true }))).toBe(true);
    expect(canRise(gear('rime_sword'))).toBe(false);
    // 9단계 새 장비와 비슷한 세기
    expect(itemStats({ ...up, affixes: [] }).atk! / itemStats(gear('rime_sword', { affixes: [] })).atk!).toBeCloseTo(1, 1);
  });
  it('비용을 치르고, 저장해도 남는다. 승급할 수 없는 장비의 표시는 버린다', () => {
    const w = { gold: 5000, materials: { rime: 10, ore: 6 } };
    expect(pay(w, riseCost(gear('obsidian_sword')))).toBe(true);
    expect(w).toEqual({ gold: 0, materials: { rime: 0, ore: 0 } });
    expect(canAfford(w, riseCost(gear('drakefire_ring')))).toBe(false);
    expect(sanitizeItem(gear('obsidian_sword', { up: true }))!.up).toBe(true);
    expect(sanitizeItem(gear('hydra_staff', { up: true, awk: true }))!.up).toBe(true);
    expect(sanitizeItem(gear('rime_sword', { up: true }))!.up).toBeUndefined();
  });
  it('서리 결정은 고개에 가 본 뒤에야 바꿀 수 있다', () => {
    expect(MATERIAL_HOME.rime).toBe('pass');
    expect(knownMaterials({ visited: ['volcano'], deepest: 9 })).not.toContain('rime');
    expect(knownMaterials({ visited: ['pass'], deepest: 0 })).toContain('rime');
  });
});

describe('만렙 80', () => {
  it('44에서 80까지 필요한 마릿수가 본편(3 → 44)보다 적다', () => {
    const need = (from: number, to: number) => {
      let n = 0;
      for (let l = from; l < to; l++) n += expToNext(l) / ((7 + 0.6 * l) * (expToNext(1) / (9.2 * 7.6)) * (zoneExp(l) / zoneExp(1)));
      return n;
    };
    const zoneExp = (l: number) => Math.pow(1.075, Math.min(60, l) - 1) * Math.pow(1.04, Math.max(0, l - 60));
    expect(MAX_LEVEL).toBe(80);
    expect(need(44, 80)).toBeLessThan(need(3, 44) * 0.85);
  });
  it('65: 버프 둘. 같은 것 둘은 안 되고 레벨이 모자라면 하나', () => {
    expect(activeBuffs('cry', 'guard', BUFF2_LEVEL)).toEqual(['cry', 'guard']);
    expect(activeBuffs('cry', 'guard', BUFF2_LEVEL - 1)).toEqual(['cry']);
    expect(activeBuffs('cry', 'cry', 80)).toEqual(['cry']);
    const s = newSave();
    s.buff2 = 'gale';
    expect(importCode(exportCode(s))!.buff2).toBe('gale');
  });
  it('70: 궁극기 대기가 짧아지고, 75: 용병 기술이 세진다', () => {
    expect(ULT_FX.fastMs).toBeLessThan(ULT_FX.cooldownMs);
    expect([mercSkillPower(74), mercSkillPower(75)]).toEqual([1, 1.5]);
  });
});

describe('화톳불의 새 조건', () => {
  it('장작: 넣은 만큼만 불길이 오르고, 더미를 다 나르지 않아도 끝까지 간다', () => {
    expect(vigilStep(LOGS.start, VIGIL.ms, 10, false, { cap: LOGS.start }).heat).toBe(LOGS.start);
    expect(LOGS.start + LOGS.each * (LOGS.piles - 1)).toBeGreaterThanOrEqual(1);
    expect(LOGS.far).toBeLessThan(VIGIL.lose);
  });
  it('돌풍: 떨어져 있으면 줄고, 붙어 있으면 그대로 오른다. 늘 예고가 먼저', () => {
    expect(vigilStep(0.5, 1000, GUST.shield + 1, false, { gust: true }).heat).toBeLessThan(0.5);
    expect(vigilStep(0.5, 1000, GUST.shield - 1, false, { gust: true }).heat).toBeGreaterThan(0.5);
    let before = 'calm';
    for (let ms = 0; ms < 60000; ms += 50) {
      const now = gustAt(ms);
      if (now === 'blow' && before !== 'blow') expect(before).toBe('warn');
      before = now;
    }
    expect([gustAt(0), gustAt(GUST.firstMs)]).toEqual(['calm', 'blow']);
  });
});

describe('큰사슴의 벌판 · 의뢰', () => {
  it('고개 끝에서 이어지고, 혹한이면 더 세다', () => {
    expect(MAPS.pass.exits['^'].to).toBe('antler');
    expect(MAPS.antler.exits.v).toMatchObject({ to: 'pass', arrive: 'c' });
    const normal = zoneScale('antler');
    setWinterHard(true);
    const hard = zoneScale('antler');
    setWinterHard(false);
    expect([normal.level, hard.level]).toEqual([STAG_LEVEL.normal, STAG_LEVEL.hard]);
    expect(hard.hp).toBeGreaterThan(normal.hp);
  });
  it('고개의 의뢰는 고개에서 잡은 것만 센다', () => {
    const st = sanitizeQuests({ list: [{ id: 'q1', kind: 'kill', target: 'wolf', need: 20, have: 0, tier: 9, map: 'pass' }] });
    questProgress(st, { type: 'kill', kind: 'wolf', champion: false, map: 'forest' });
    expect(st.list[0].have).toBe(0);
    questProgress(st, { type: 'kill', kind: 'wolf', champion: false, map: 'pass' });
    expect(st.list[0].have).toBe(1);
  });
});
