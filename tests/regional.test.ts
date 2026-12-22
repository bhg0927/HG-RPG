import { describe, expect, it } from 'vitest';
import { BASE_BY_ID, type Item, ITEM_BASES } from '../src/data/items';
import { MAPS } from '../src/data/maps';
import { POWER_BY_ID } from '../src/data/powers';
import { newSave, sanitizeItem } from '../src/state/save';
import { buildFx } from '../src/systems/build';
import { bulkSellable, itemStats } from '../src/systems/items';
import { makeItem, seededRng } from '../src/systems/loot';
import { REGIONAL, REGIONAL_CHANCE, REGIONS, rollRegional } from '../src/systems/regional';

describe('지역 한정 장비', () => {
  it('넓은 지역마다 다섯 개, 부위가 겹치지 않고, 효과는 모두 다르다', () => {
    expect(REGIONS.map((r) => MAPS[r].open && REGIONAL[r].length)).toEqual([5, 5, 5, 5, 5]);
    for (const r of REGIONS) {
      expect(new Set(REGIONAL[r].map((b) => b.slot)).size, r).toBe(5);
      expect(REGIONAL[r].filter((b) => b.king).length, r).toBe(1);
    }
    const all = REGIONS.flatMap((r) => REGIONAL[r]);
    expect(new Set(all.map((b) => b.power)).size).toBe(25);
    for (const b of all) expect(POWER_BY_ID[b.power!].slot, b.id).toBe(b.slot);
  });

  it('능력치가 같은 단계 보통 장비의 ±25% 안이다', () => {
    const worth = (id: string) => { const s = BASE_BY_ID[id].stats; return (s.atk ?? 0) * 4 + (s.def ?? 0) * 3 + (s.hp ?? 0) * 0.5 + (s.crit ?? 0) * 3 + (s.moveSpeed ?? 0) * 3; };
    for (const b of ITEM_BASES.filter((x) => x.region)) {
      const same = ITEM_BASES.find((x) => !x.region && !x.bossOnly && x.slot === b.slot && x.tier === b.tier && x.weapon === b.weapon)!;
      expect(worth(b.id) / worth(same.id), `${b.id} / ${same.id}`).toBeGreaterThan(0.75);
      expect(worth(b.id) / worth(same.id), `${b.id} / ${same.id}`).toBeLessThan(1.3);
    }
  });

  it('다른 곳(보통 드롭 · 보스 · 제작)에서는 나오지 않는다', () => {
    const rng = seededRng(11);
    for (let t = 1; t <= 10; t++) for (let i = 0; i < 300; i++) expect(BASE_BY_ID[makeItem(t, rng, { allowBoss: i % 2 === 0 }).base].region).toBeUndefined();
    for (const m of ['town', 'den', 'dungeon', 'deep']) expect(rollRegional(m, 'king', [], rng)).toBeNull();
  });

  it('강적을 처음 잡으면 대표 장비가 반드시 나오고, 대표 장비는 강적만 준다', () => {
    const rng = seededRng(7);
    for (const r of REGIONS) {
      const sig = REGIONAL[r].find((b) => b.king)!.id;
      expect(rollRegional(r, 'king', [], rng)!.base).toBe(sig);
      for (let i = 0; i < 400; i++) expect(rollRegional(r, 'camp', [], rng)?.base).not.toBe(sig);
    }
  });

  it('아직 없는 것부터 나오고, 다 모으면 덜 나온다', () => {
    const rng = seededRng(5);
    const ids = REGIONAL.forest.map((b) => b.id);
    const n = 4000;
    let one = 0;
    let done = 0;
    for (let i = 0; i < n; i++) {
      const a = rollRegional('forest', 'camp', ids.filter((x) => x !== 'owl_pendant'), rng);
      if (a) { one++; expect(a.base).toBe('owl_pendant'); }
      if (rollRegional('forest', 'camp', ids, rng)) done++;
    }
    expect(one / n).toBeCloseTo(REGIONAL_CHANCE.camp, 1);
    expect(done).toBeLessThan(one * 0.65);
  });

  it('희귀 이상이고, 전설이 아니어도 효과가 켜지며, 저장해도 그대로다', () => {
    const rng = seededRng(3);
    for (const r of REGIONS) for (const b of REGIONAL[r]) {
      const it = makeItem(b.tier, rng, { baseId: b.id, rarity: 2 });
      expect(it.power).toBe(b.power);
      expect(buildFx([it], newSave().ember).powers.has(b.power!)).toBe(true);
      expect(sanitizeItem(JSON.parse(JSON.stringify(it)))).toEqual(it);
      expect(sanitizeItem({ ...it, power: 'undying' })!.power).toBe(b.power);
      expect(Object.keys(itemStats(it)).length).toBeGreaterThan(0);
      expect(bulkSellable(it, 0)).toBe(false);
    }
    // 보통 희귀 장비에 효과를 몰래 붙여도 켜지지 않는다
    const fake: Item = { uid: 'x', base: 'iron_sword', rarity: 2, tier: 1, affixes: [], plus: 0, power: 'quake' };
    expect(buildFx([fake], newSave().ember).powers.size).toBe(0);
  });
});
