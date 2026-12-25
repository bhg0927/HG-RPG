import { describe, expect, it } from 'vitest';
import { TECHS, TECHS_OF, RUNE_TYPES } from '../src/data/techs';
import {
  activeTech, canMergeRune, equipRune, masteryTechFx, mergeRune, newTechState, nextReward, parseRune, pickTech,
  rewardsBetween, rollRune, runeFx, runeKey, runeName, runeSlots, sanitizeTechs, unequipRune,
} from '../src/systems/techs';
import { MASTERY_UNLOCKS } from '../src/systems/growth';
import { newSave, normalizeSave } from '../src/state/save';
import { seededRng } from '../src/systems/loot';

describe('기술 변형', () => {
  it('무기마다 3종: 기본(1) · 25 · 45 레벨', () => {
    for (const w of ['sword', 'axe', 'staff'] as const) {
      expect(TECHS_OF[w].map((id) => TECHS[id].level)).toEqual([1, 25, 45]);
      for (const id of TECHS_OF[w]) expect(TECHS[id].weapon).toBe(w);
    }
  });
  it('잠긴 기술은 못 고르고, 고른 기술이 잠기면 기본 기술', () => {
    const st = newTechState();
    expect(activeTech(st, 'sword', 10)).toBe('spin');
    expect(pickTech(st, 'lunge', 24)).toBe(false);
    expect(pickTech(st, 'lunge', 25)).toBe(true);
    expect(activeTech(st, 'sword', 30)).toBe('lunge');
    expect(activeTech(st, 'sword', 20)).toBe('spin');
    expect(activeTech(st, 'axe', 30)).toBe('slam'); // 무기마다 따로
  });
});

describe('기술 룬', () => {
  it('이름 · 파싱', () => {
    expect(parseRune('might2')).toEqual({ type: 'might', grade: 2 });
    expect(parseRune('nope1')).toBeNull();
    expect(parseRune('might4')).toBeNull();
    expect(runeName('flow3')).toContain('순환');
  });
  it('칸은 30 · 50레벨에 열린다', () => {
    expect(runeSlots(29)).toBe(0);
    expect(runeSlots(30)).toBe(1);
    expect(runeSlots(50)).toBe(2);
  });
  it('끼우고 빼면 가방과 칸 사이를 오가고, 같은 종류는 한 칸에만', () => {
    const st = newTechState();
    st.bag = { might1: 1, might2: 1, ember1: 1 };
    expect(equipRune(st, 0, 'might1', 29)).toBe(false); // 칸 없음
    expect(equipRune(st, 0, 'might1', 50)).toBe(true);
    expect(st.bag.might1).toBeUndefined();
    expect(equipRune(st, 1, 'might2', 50)).toBe(false); // 같은 종류
    expect(equipRune(st, 0, 'might2', 50)).toBe(true); // 같은 칸 바꾸기는 됨
    expect(st.bag.might1).toBe(1);
    expect(equipRune(st, 1, 'ember1', 50)).toBe(true);
    unequipRune(st, 1);
    expect(st.bag.ember1).toBe(1);
    expect(st.runes[1]).toBeNull();
  });
  it('3개 합치면 한 등급 위, 골드가 든다', () => {
    const bag = { wide1: 4 };
    expect(canMergeRune(bag, 'wide1', 10)).toBe(false);
    expect(mergeRune(bag, 'wide1', 9999)).toBeGreaterThan(0);
    expect(bag).toEqual({ wide1: 1, wide2: 1 });
    expect(canMergeRune({ wide3: 3 }, 'wide3', 1e9)).toBe(false);
  });
  it('효과는 열린 칸의 룬만', () => {
    const st = newTechState();
    st.runes = ['might3', 'flow1'];
    expect(runeFx(st, 30).dmgPct).toBeCloseTo(0.35);
    expect(runeFx(st, 30).cdPct).toBe(0);
    expect(runeFx(st, 50).cdPct).toBeCloseTo(0.1);
  });
  it('룬은 어디서나 보스는 반드시, 25레벨 아래에서는 주력에 쓸 수 있는 것만', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 200; i++) expect(['flow', 'siphon']).not.toContain(parseRune(rollRune(5, 'boss', rng))!.type);
    for (let i = 0; i < 20; i++) expect(parseRune(rollRune(30, 'boss', rng))).not.toBeNull();
    let n = 0;
    for (let i = 0; i < 2000; i++) if (rollRune(40, 'champion', rng)) n++;
    expect(n).toBeGreaterThan(140);
    expect(n).toBeLessThan(270);
    expect(RUNE_TYPES.length).toBe(15);
    // 모양 룬은 특수 칸에 못 끼운다
    const st = newTechState();
    st.bag = { multi1: 1 };
    expect(equipRune(st, 0, 'multi1', 60)).toBe(false);
  });
  it('저장 검증: 이상한 값은 버린다', () => {
    const t = sanitizeTechs({ pick: { sword: 'slam', axe: 'whirl' }, runes: ['might1', 'might2', 'x'], bag: { flow2: 3, bad: 5, ember1: -1 } });
    expect(t.pick).toEqual({ axe: 'whirl' });
    expect(t.runes).toEqual(['might1', null]);
    expect(t.bag).toEqual({ flow2: 3 });
    const s = newSave();
    s.techs.pick.staff = 'chain';
    s.techs.bag[runeKey('siphon', 1)] = 2;
    const d = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect(d.techs.pick.staff).toBe('chain');
    expect(d.techs.bag.siphon1).toBe(2);
  });
});

describe('구간 보상 · 숙련 40/50', () => {
  it('레벨이 오를 때 지나친 구간 보상을 알려 준다', () => {
    expect(rewardsBetween(29, 30)).toHaveLength(1);
    expect(rewardsBetween(19, 31)).toHaveLength(2);
    expect(rewardsBetween(25, 29)).toHaveLength(0);
    expect(nextReward(25)?.level).toBe(30);
    expect(nextReward(60)).toBeNull();
  });
  it('숙련 40 · 50 해금이 있고 효과가 생긴다', () => {
    for (const w of ['sword', 'axe', 'staff'] as const) {
      expect(MASTERY_UNLOCKS[w].map((u) => u.lv)).toEqual([5, 15, 30, 40, 50]);
    }
    expect(masteryTechFx('sword', 39).empowerHits).toBe(0);
    expect(masteryTechFx('sword', 40).empowerHits).toBe(3);
    expect(masteryTechFx('sword', 50).cdPct).toBeCloseTo(0.2);
    expect(masteryTechFx('axe', 50).dmgPct).toBeCloseTo(0.3);
    expect(masteryTechFx('staff', 40).killCdMs).toBe(1000);
  });
});
