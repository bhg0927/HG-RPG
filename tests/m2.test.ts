import { describe, expect, it } from 'vitest';
import { RECIPES, REROLL } from '../src/data/crafting';
import type { Item } from '../src/data/items';
import { SKILLS } from '../src/data/skills';
import { FLOORS, GATES, MARKERS, SOLID } from '../src/data/maps';
import { addMaterials, canAfford, craftTier, pay, rerollAffixes } from '../src/systems/crafting';
import { generateDungeon } from '../src/systems/dungeonGen';
import { makeItem, seededRng } from '../src/systems/loot';
import { computeStats } from '../src/systems/progression';
import { canLearn, learn, pointsLeft, sanitizeRanks, skillEffects } from '../src/systems/skills';
import { exportCode, importCode, newSave } from '../src/state/save';

describe('스킬 트리', () => {
  it('레벨당 1포인트, 쓰면 줄어든다', () => {
    expect(pointsLeft(1, {})).toBe(0);
    expect(pointsLeft(5, {})).toBe(4);
    expect(pointsLeft(5, learn(5, {}, 'sharp'))).toBe(3);
  });

  it('선행 스킬이 모자라면 못 배운다', () => {
    const c = canLearn(10, {}, 'precision');
    expect(c.ok).toBe(false);
    let r = learn(10, {}, 'sharp');
    r = learn(10, r, 'sharp');
    expect(canLearn(10, r, 'precision').ok).toBe(false);
    r = learn(10, r, 'sharp');
    expect(canLearn(10, r, 'precision').ok).toBe(true);
  });

  it('최대 단계를 넘지 않고, 포인트가 없으면 그대로', () => {
    let r = {};
    for (let i = 0; i < 10; i++) r = learn(30, r, 'spin_wide' as const);
    expect(r).toEqual({}); // 선행 조건 때문에 하나도 못 배움
    let v = {};
    for (let i = 0; i < 15; i++) v = learn(30, v, 'vigor');
    expect(v).toEqual({ vigor: 10 });
    expect(learn(1, {}, 'vigor')).toEqual({});
  });

  it('모든 스킬의 선행 조건은 같은 갈래 위 칸이다', () => {
    for (const s of SKILLS) {
      if (!s.requires) continue;
      const req = SKILLS.find((x) => x.id === s.requires!.id)!;
      expect(req.col).toBe(s.col);
      expect(req.row).toBeLessThan(s.row);
      expect(s.requires.rank).toBeLessThanOrEqual(req.max);
    }
  });

  it('스킬 효과가 능력치에 반영된다', () => {
    const base = computeStats(5, []);
    const boosted = computeStats(5, [], { sharp: 2, vigor: 1, guard: 1 });
    expect(boosted.atk).toBe(Math.round(base.atk * 1.08));
    expect(boosted.maxHp).toBe(Math.round(base.maxHp * 1.05));
    expect(boosted.def).toBe(base.def + 2);
    expect(skillEffects({ spin_fast: 2 })).toMatchObject({ ultCdMs: 1000, buffCdMs: 2000 });
  });

  it('저장된 스킬 값 검증', () => {
    expect(sanitizeRanks({ sharp: 99, nope: 3, vigor: -2, guard: 'x' })).toEqual({ sharp: 10 });
  });
});

describe('제작', () => {
  it('재료와 골드가 있어야 만들고, 치르면 줄어든다', () => {
    const w = { gold: 100, materials: { fang: 4, ore: 1 } };
    const weapon = RECIPES.find((r) => r.id === 'weapon')!;
    expect(canAfford(w, weapon)).toBe(false);
    expect(pay(w, weapon)).toBe(false);
    expect(w).toEqual({ gold: 100, materials: { fang: 4, ore: 1 } });
    addMaterials(w, { ore: 1 });
    expect(pay(w, weapon)).toBe(true);
    expect(w).toEqual({ gold: 40, materials: { fang: 0, ore: 0 } });
  });

  it('칸을 지정하면 그 칸 아이템만 나온다', () => {
    const rng = seededRng(4);
    for (let i = 0; i < 100; i++) {
      const it = makeItem(3, rng, { slot: 'accessory', minRarity: 1 });
      expect(['copper_ring', 'fang_necklace', 'seal_charm']).toContain(it.base);
      expect(it.rarity).toBeGreaterThanOrEqual(1);
    }
  });

  it('깊은 단계에서도 아이템이 나오고 옵션이 더 세진다', () => {
    const rng = seededRng(8);
    const deep = makeItem(6, rng, { rarity: 3 });
    expect(deep.tier).toBe(6);
    expect(deep.affixes).toHaveLength(4);
  });

  it('재련은 옵션 수를 유지하고, 전용 옵션이 없던 희귀에는 한 줄을 더한다', () => {
    const it: Item = { uid: 'x', base: 'iron_sword', rarity: 2, tier: 3, affixes: [{ stat: 'atk', value: 4 }, { stat: 'hp', value: 9 }], plus: 0 };
    const r = rerollAffixes(it, seededRng(1));
    expect(r).toHaveLength(3);
    expect(rerollAffixes({ ...it, affixes: r }, seededRng(2))).toHaveLength(3);
    expect(new Set(r.map((a) => a.stat)).size).toBe(3);
    expect(REROLL.cost.ore).toBeGreaterThan(0);
  });

  it('제작 단계: 족장 처치·깊이에 따라 오른다', () => {
    expect(craftTier(false, 0)).toBe(2);
    expect(craftTier(true, 0)).toBe(3);
    expect(craftTier(true, 8)).toBe(5);
  });

  it('스킬·재료·최고 층이 저장 코드에 남는다', () => {
    const s = newSave();
    s.level = 5;
    s.skills = { sharp: 2 };
    s.materials = { ore: 5, jelly: 1 };
    s.deepest = 7;
    expect(importCode(exportCode(s))).toEqual(s);
  });
});

describe('시련의 굴 (랜덤 던전)', () => {
  const walkable = (ch: string) => !SOLID.has(ch) && !GATES.includes(ch);
  const find = (rows: string[], ch: string) => {
    const out: [number, number][] = [];
    rows.forEach((r, y) => [...r].forEach((c, x) => c === ch && out.push([x, y])));
    return out;
  };
  const reach = (rows: string[], from: [number, number]) => {
    const seen = new Set([from.join(',')]);
    const q = [from];
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = `${nx},${ny}`;
        if (seen.has(k) || !walkable(rows[ny]?.[nx] ?? 'X')) continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    return seen;
  };

  for (let seed = 1; seed <= 40; seed++) {
    it(`씨앗 ${seed}: 모양이 올바르고 시작에서 출구·상자·몬스터까지 갈 수 있다`, () => {
      const depth = 1 + (seed % 9);
      const { rows } = generateDungeon(depth, seededRng(seed));
      const w = rows[0].length;
      rows.forEach((r) => expect(r.length).toBe(w));
      expect(rows[0]).toMatch(/^X+$/);
      expect(rows[rows.length - 1]).toMatch(/^X+$/);
      const known = new Set([...SOLID, ...FLOORS, ...MARKERS, '^', '>', 'Z']);
      for (const r of rows) for (const ch of r) expect(known.has(ch), ch).toBe(true);

      const [start] = find(rows, 'a');
      expect(find(rows, 'a')).toHaveLength(1);
      const seen = reach(rows, start);
      for (const ch of ['>', 'Z', '^', '$', 's', 'g', 'b', 'G']) {
        for (const p of find(rows, ch)) expect(seen.has(p.join(',')), `${ch} @ ${p}`).toBe(true);
      }
      expect(find(rows, '>')).toHaveLength(1);
      expect(find(rows, 'G').length).toBe(depth % 3 === 0 ? 1 : 0);
      const enemies = find(rows, 's').length + find(rows, 'g').length + find(rows, 'b').length;
      expect(enemies).toBeGreaterThanOrEqual(11);
    });
  }

  it('같은 씨앗이면 같은 던전', () => {
    expect(generateDungeon(3, seededRng(77)).rows).toEqual(generateDungeon(3, seededRng(77)).rows);
    expect(generateDungeon(3, seededRng(77)).rows).not.toEqual(generateDungeon(3, seededRng(78)).rows);
  });
});
