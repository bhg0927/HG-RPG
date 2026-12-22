import { describe, expect, it } from 'vitest';
import { MERC_COMBOS, MERC_PARTY2_LEVEL, MERCS, MERC_TRAIN_MAX } from '../src/data/mercs';
import { ITEM_BASES, type Item } from '../src/data/items';

const makeItem = (base: string, rarity: 0 | 1 | 2 | 3): Item => ({ uid: `t-${rarity}-x`, base, rarity, tier: 1, affixes: [], plus: 0 });
import {
  activeCombos, fitParty, gearBonus, healAmount, mercDamage, mercShare, mercSkillCooldown, mercSkillReady, newMercState, partyMax, sanitizeMercs, toggleParty,
} from '../src/systems/mercs';
import { exportCode, importCode, newSave } from '../src/state/save';

describe('P3 용병 확장', () => {
  it('새 용병 둘: 히드라 · 드래곤 뒤에 합류', () => {
    expect(MERCS.healer.unlock).toBe('hydraDefeated');
    expect(MERCS.mage.unlock).toBe('dragonDefeated');
  });

  it('레벨 30부터 두 명 동행, 넘치면 먼저 넣은 용병과 바뀐다', () => {
    expect(partyMax(MERC_PARTY2_LEVEL - 1)).toBe(1);
    expect(partyMax(MERC_PARTY2_LEVEL)).toBe(2);
    const m = newMercState();
    m.owned = ['archer', 'warden', 'healer'];
    toggleParty(m, 'archer', 10);
    toggleParty(m, 'warden', 10);
    expect(m.party).toEqual(['warden']);
    toggleParty(m, 'archer', 30);
    toggleParty(m, 'healer', 30);
    expect(m.party).toEqual(['archer', 'healer']);
    toggleParty(m, 'archer', 30);
    expect(m.party).toEqual(['healer']);
    m.party = ['archer', 'healer'];
    fitParty(m, 20);
    expect(m.party).toEqual(['archer']);
  });

  it('두 명이면 한 명 피해는 절반, 그래도 둘의 합은 한 명보다 크지 않다', () => {
    expect(mercDamage(100, 'archer', 0, { partySize: 2 })).toBe(Math.round(mercDamage(100, 'archer', 0) * 0.5));
  });

  it('용병 피해 비중은 35% 이하 (추정 기준)', () => {
    for (const party of [['archer'], ['warden'], ['mage'], ['archer', 'warden'], ['warden', 'mage']] as const) {
      expect(mercShare([...party], MERC_TRAIN_MAX)).toBeLessThanOrEqual(0.35);
    }
  });

  it('고유 기술은 훈련 5단계, 레벨 55부터 대기 −30%', () => {
    expect(mercSkillReady(4)).toBe(false);
    expect(mercSkillReady(5)).toBe(true);
    expect(mercSkillCooldown('archer', 55)).toBe(Math.round(MERCS.archer.skill.cooldown * 0.7));
    expect(mercSkillCooldown('archer', 54)).toBe(MERCS.archer.skill.cooldown);
  });

  it('치유량: 최대 체력 20% + 훈련당 1%', () => {
    expect(healAmount(1000, 0)).toBe(200);
    expect(healAmount(1000, 20)).toBe(400);
  });

  it('장신구: 공격력 ×3이 용병 피해에 더해진다', () => {
    const base = ITEM_BASES.find((b) => b.slot === 'accessory' && b.stats.atk)!;
    const it = makeItem(base.id, 0);
    const gb = gearBonus(it);
    expect(gb.atk).toBeGreaterThan(0);
    expect(mercDamage(100, 'archer', 0, { gear: it })).toBe(Math.round(100 * MERCS.archer.power + gb.atk));
    expect(gearBonus(undefined)).toEqual({ atk: 0, crit: 0, hp: 0 });
  });

  it('조합 효과: 동행 + 무기 조건', () => {
    expect(MERC_COMBOS.length).toBe(6);
    expect(activeCombos(['warden'], 'axe')).toContain('hammer');
    expect(activeCombos(['warden'], 'sword')).not.toContain('hammer');
    expect(activeCombos(['archer', 'warden'], 'sword')).toEqual(expect.arrayContaining(['cover', 'vanguard']));
    expect(activeCombos(['warden', 'healer'], 'staff')).toContain('formation');
  });

  it('예전 저장(active 한 명)은 동행 목록으로 옮겨진다', () => {
    const m = sanitizeMercs({ owned: ['archer', 'warden'], active: 'warden', train: { warden: 3 } });
    expect(m.party).toEqual(['warden']);
    expect(m.gear).toEqual({});
  });

  it('맡긴 장신구가 저장 코드로 옮겨지고, 레벨이 낮으면 동행이 한 명으로 줄어든다', () => {
    const s = newSave();
    const base = ITEM_BASES.find((b) => b.slot === 'accessory')!;
    s.mercs = { owned: ['archer', 'warden'], party: ['archer', 'warden'], train: {}, gear: { archer: makeItem(base.id, 1) } };
    const back = importCode(exportCode(s))!;
    expect(back.mercs.gear.archer?.base).toBe(base.id);
    expect(back.mercs.party).toEqual(['archer']);
    s.level = 30;
    expect(importCode(exportCode(s))!.mercs.party).toEqual(['archer', 'warden']);
  });
});
