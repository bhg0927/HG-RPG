import { describe, expect, it } from 'vitest';
import { BASE_BY_ID, EXTRA_SLOTS, ITEM_BASES, SLOTS, type Item } from '../src/data/items';
import { RECIPES } from '../src/data/crafting';
import { exportCode, importCode, INVENTORY_HARD_MAX, INVENTORY_MAX, newSave, normalizeSave, oldRulesOf, RULES_VERSION, sanitizeItem } from '../src/state/save';
import { canTransfer, evenedPlus, enhanceCost, transferCost, transferPlus } from '../src/systems/items';
import { makeItem, seededRng, WEAPON_SHARE } from '../src/systems/loot';
import { computeStats, CRIT_CAP, CRIT_DMG } from '../src/systems/progression';
import { computeDamage } from '../src/systems/combat';

const item = (base: string, over: Partial<Item> = {}): Item => ({ uid: base.replace(/_/g, '-'), base, rarity: 2, tier: BASE_BY_ID[base].tier, affixes: [], plus: 0, ...over });
/** 규칙 3 판 저장 (장비 세 칸이던 때) */
const oldSave = (over: Record<string, unknown> = {}) => JSON.parse(JSON.stringify({ ...newSave(), rules: 3, ...over })) as Record<string, unknown>;

describe('장비 일곱 칸', () => {
  it('새 부위마다 1 · 2 · 4~9단계 장비가 하나씩 있고, 제작할 수 있다', () => {
    for (const slot of EXTRA_SLOTS) {
      expect(ITEM_BASES.filter((b) => b.slot === slot && !b.region).map((b) => b.tier)).toEqual([1, 2, 4, 5, 6, 7, 8, 9]);
      expect(RECIPES.some((r) => r.slot === slot)).toBe(true);
    }
    expect(SLOTS).toHaveLength(7);
  });
  it('어느 단계에서 어느 부위를 뽑아도 그 부위 장비가 나온다', () => {
    const rng = seededRng(3);
    for (let tier = 1; tier <= 9; tier++) for (const slot of SLOTS) for (const allowBoss of [false, true]) expect(BASE_BY_ID[makeItem(tier, rng, { slot, allowBoss }).base].slot).toBe(slot);
  });
  it('4단계부터 무기 비중이 지켜지고 나머지는 고르다', () => {
    const rng = seededRng(5);
    const n = 6000;
    const c: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const s = BASE_BY_ID[makeItem(8, rng).base].slot;
      c[s] = (c[s] ?? 0) + 1 / n;
    }
    expect(c.weapon).toBeCloseTo(WEAPON_SHARE, 1);
    for (const s of SLOTS) if (s !== 'weapon') expect(c[s]).toBeGreaterThan(0.08);
  });
  it('전설 새 부위도 저장을 오간다', () => {
    const it8 = makeItem(8, seededRng(1), { slot: 'ring', rarity: 3 });
    expect(sanitizeItem(JSON.parse(JSON.stringify(it8)))).toEqual(it8);
  });
});

describe('치명타 상한을 넘은 몫', () => {
  it('넘친 확률의 절반이 치명타 피해가 된다', () => {
    const under = computeStats(1, [item('iron_sword', { affixes: [{ stat: 'crit', value: 20 }] })]);
    expect(under.critDmg).toBe(CRIT_DMG);
    const over = computeStats(1, [item('iron_sword', { affixes: [{ stat: 'crit', value: 70 }] })]);
    expect(over.crit).toBe(CRIT_CAP);
    expect(over.critDmg).toBeCloseTo(1.6); // 10 + 70 = 80% → 20%p 초과 → +10%p
    expect(computeDamage(100, 1, 0, true, 0.5, over.critDmg)).toBe(160);
  });
});

describe('강화 옮기기', () => {
  it('같은 부위의 더 강화된 장비에서만 옮기고, 원래 장비는 +0', () => {
    const from = item('obsidian_sword', { plus: 7 });
    const to = item('magma_axe', { plus: 2 });
    expect(canTransfer(from, item('drake_helm'))).toBe(false);
    expect(canTransfer(to, from)).toBe(false);
    expect(transferPlus(from, to)).toBe(true);
    expect([from.plus, to.plus]).toEqual([0, 7]);
  });
  it('비교용으로 강화를 맞춰도 원래 장비는 그대로', () => {
    const worn = item('obsidian_sword', { plus: 7 });
    const fresh = item('magma_axe', { plus: 2 });
    expect(evenedPlus(worn, fresh).map((i) => i.plus)).toEqual([7, 7]);
    expect(evenedPlus(fresh, worn).map((i) => i.plus)).toEqual([7, 7]);
    expect([worn.plus, fresh.plus]).toEqual([7, 2]);
  });
  it('비슷한 장비끼리는 싸고, 싼 장비로 비싼 장비를 올리는 지름길은 막는다', () => {
    const near = transferCost(item('obsidian_sword', { plus: 7 }), item('magma_axe'));
    const cheat = transferCost(item('rusty_sword', { plus: 7, rarity: 0 }), item('magma_axe'));
    expect(near).toBeGreaterThan(0);
    expect(cheat).toBeGreaterThan(near * 5);
  });
  it('새 부위는 강화 비용이 절반', () => {
    expect(enhanceCost(item('drake_helm')) * 2).toBeCloseTo(enhanceCost(item('obsidian_sword')), -1);
  });
});

describe('예전 저장 옮기기 (장비 세 칸 → 일곱 칸)', () => {
  const flags = { ...newSave().flags, chiefDefeated: true, wolfDefeated: true };
  const equip = { weapon: item('moonfang_sword', { uid: 'w', plus: 6, affixes: [{ stat: 'atk', value: 7 }] }), armor: item('blackiron_plate', { uid: 'a', plus: 3 }), accessory: item('hunter_signet', { uid: 'c', plus: 3 }) };
  it('옵션은 절반, 새 칸은 진행도와 강화에 맞는 희귀 장비', () => {
    const d = normalizeSave(oldSave({ flags, equip }))!;
    expect(d.rules).toBe(RULES_VERSION);
    expect(d.equip.weapon!.affixes[0].value).toBe(4);
    expect(d.equip.weapon!.plus).toBe(6);
    for (const slot of EXTRA_SLOTS) {
      const g = d.equip[slot]!;
      expect(BASE_BY_ID[g.base]).toMatchObject({ slot, tier: 5 });
      expect(g).toMatchObject({ rarity: 2, plus: 4 });
      expect(d.codex.items).toContain(g.base);
    }
    expect(d.migrated).toContain('투구');
  });
  it('여러 번 읽어도 결과가 같고, 옮긴 저장은 다시 옮기지 않는다', () => {
    const raw = oldSave({ flags, equip });
    const a = normalizeSave(raw)!;
    expect(normalizeSave(raw)!.equip).toEqual(a.equip);
    const again = normalizeSave(JSON.parse(JSON.stringify(a)))!;
    expect(again.equip).toEqual(a.equip);
    expect(again.migrated).toBe(a.migrated);
  });
  it('예전 저장 코드도 열린다', () => {
    const d = importCode(exportCode(oldSave({ flags, equip }) as never))!;
    expect(Object.keys(d.equip).sort()).toEqual([...SLOTS].sort());
  });
  it('옛 규칙 저장인지 알아본다 (원문을 남겨 두려고)', () => {
    expect(oldRulesOf(JSON.stringify(oldSave()))).toBe(3);
    expect(oldRulesOf(JSON.stringify(newSave()))).toBeNull();
    for (const bad of [null, '', '{', 'null', '{"v":9}']) expect(oldRulesOf(bad)).toBeNull();
  });
  it('새 게임은 새 칸이 비어 있다', () => {
    const d = normalizeSave(JSON.parse(JSON.stringify(newSave())))!;
    for (const slot of EXTRA_SLOTS) expect(d.equip[slot]).toBeUndefined();
    expect(INVENTORY_HARD_MAX).toBeGreaterThan(INVENTORY_MAX);
  });
});
