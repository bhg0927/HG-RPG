import { describe, expect, it } from 'vitest';
import { BASE_BY_ID } from '../src/data/items';
import { MAPS } from '../src/data/maps';
import { SHOP_GROUPS, shopGroups, shopNews } from '../src/data/shop';
import { sideNotes } from '../src/systems/journal';

describe('상점', () => {
  it('묶음의 장비 단계 = 그 지역 단계, 보스 전용은 팔지 않는다', () => {
    const seen = new Set<string>();
    for (const g of SHOP_GROUPS) {
      for (const id of g.items) {
        expect(BASE_BY_ID[id].tier, id).toBe(MAPS[g.zone].tier);
        expect(BASE_BY_ID[id].bossOnly, id).toBeFalsy();
        expect(seen.has(id), id).toBe(false);
        seen.add(id);
      }
    }
  });

  it('보스 순서대로 더 높은 단계가 열리고, 새 장비가 맨 위', () => {
    const flags: Record<string, boolean> = {};
    let top = 0;
    for (const f of [null, 'chiefDefeated', 'wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated'] as const) {
      if (f) {
        flags[f] = true;
        expect(shopNews(f), f).toBe(shopGroups(flags)[0]);
      }
      const t = BASE_BY_ID[shopGroups(flags)[0].items[0]].tier;
      expect(t).toBeGreaterThan(top);
      top = t;
    }
    expect(shopGroups(flags)).toHaveLength(SHOP_GROUPS.length);
  });

  it('수첩: 엔딩 뒤 고유 기술 소문', () => {
    const o = { mercOwned: true, level: 60 };
    expect(sideNotes({ dragonDefeated: true }, o).some((n) => n.includes('고유 기술'))).toBe(true);
    expect(sideNotes({}, o).some((n) => n.includes('고유 기술'))).toBe(false);
  });
});
