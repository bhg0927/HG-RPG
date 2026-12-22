import { describe, expect, it } from 'vitest';
import { ITEM_BASES } from '../src/data/items';
import { MATERIAL_IDS } from '../src/data/crafting';
import { GEM_MAX_GRADE, GEM_TYPES } from '../src/data/gems';
import { ICON_ORDER, iconHtml, LOOT_ORDER, lootHtml } from '../src/ui/icons';

describe('장비 아이콘', () => {
  it('모든 장비에 제 그림이 하나씩 있다', () => {
    expect([...ICON_ORDER].sort()).toEqual(ITEM_BASES.map((b) => b.id).sort());
  });

  it('목록 순서대로 그림판의 칸을 가리킨다', () => {
    expect(iconHtml(ICON_ORDER[0])).toContain('--c:0;--r:0');
    expect(iconHtml(ICON_ORDER[23])).toContain('--c:3;--r:2');
  });

  it('재료와 보석이 그림판(10×3 칸) 순서와 맞는다', () => {
    expect(LOOT_ORDER).toHaveLength(30);
    for (const id of MATERIAL_IDS) expect(LOOT_ORDER).toContain(id);
    expect(MATERIAL_IDS).toEqual(['jelly', 'fang', 'wing', 'pelt', 'bone', 'venom', 'scale', 'ore']);
    GEM_TYPES.forEach((t, i) => {
      expect(LOOT_ORDER.indexOf(`${t}${GEM_MAX_GRADE}`)).toBe(10 + i * 5 + 4);
    });
    expect(lootHtml('sapphire1')).toContain('--c:5;--r:1');
  });

  it('모르는 장비는 빈 칸으로 (오류 없이)', () => {
    expect(iconHtml('no_such_item')).toBe('<span class="ico "></span>');
  });
});
