import { describe, expect, it } from 'vitest';
import { ITEM_BASES } from '../src/data/items';
import { ICON_ORDER, iconHtml } from '../src/ui/icons';

describe('장비 아이콘', () => {
  it('모든 장비에 제 그림이 하나씩 있다', () => {
    expect([...ICON_ORDER].sort()).toEqual(ITEM_BASES.map((b) => b.id).sort());
  });

  it('목록 순서대로 그림판의 칸을 가리킨다', () => {
    expect(iconHtml(ICON_ORDER[0])).toContain('--c:0;--r:0');
    expect(iconHtml(ICON_ORDER[23])).toContain('--c:3;--r:2');
  });

  it('모르는 장비는 빈 칸으로 (오류 없이)', () => {
    expect(iconHtml('no_such_item')).toBe('<span class="ico "></span>');
  });
});
