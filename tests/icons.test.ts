// @ts-expect-error 노드 타입은 설치하지 않았다 (테스트에서만 씀)
import { readFileSync } from 'node:fs';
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

  it('재료와 보석이 그림판(10×4 칸) 순서와 맞는다', () => {
    expect(LOOT_ORDER).toHaveLength(31);
    for (const id of MATERIAL_IDS) expect(LOOT_ORDER).toContain(id);
    expect(MATERIAL_IDS).toEqual(['jelly', 'fang', 'wing', 'pelt', 'bone', 'venom', 'scale', 'ore', 'rime']);
    expect(LOOT_ORDER.indexOf('rime')).toBe(30); // 나중에 생긴 재료는 맨 끝 (앞 칸이 밀리지 않게)
    GEM_TYPES.forEach((t, i) => {
      expect(LOOT_ORDER.indexOf(`${t}${GEM_MAX_GRADE}`)).toBe(10 + i * 5 + 4);
    });
    expect(lootHtml('sapphire1')).toContain('--c:5;--r:1');
  });

  it('그림판이 목록을 다 담고, 화면이 쓰는 줄 수와 같다', () => {
    const png = readFileSync('public/assets/items.png');
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(w).toBe(340);
    expect((w / 34) * (h / 34)).toBeGreaterThanOrEqual(ICON_ORDER.length);
    expect(readFileSync('src/ui/ui.css', 'utf8')).toContain(`background-size: calc(10 * var(--s)) calc(${h / 34} * var(--s))`);
  });

  it('모르는 장비는 빈 칸으로 (오류 없이)', () => {
    expect(iconHtml('no_such_item')).toBe('<span class="ico "></span>');
  });
});
