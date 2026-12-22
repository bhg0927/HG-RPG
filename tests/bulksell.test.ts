import { describe, expect, it } from 'vitest';
import type { Item } from '../src/data/items';
import { SETS, SET_OF_BASE } from '../src/data/sets';
import { bulkSellable } from '../src/systems/items';

const item = (over: Partial<Item> = {}): Item => ({ uid: 'x', base: 'rusty_sword', rarity: 1, tier: 1, affixes: [], plus: 0, ...over });

describe('등급별로 한 번에 팔기', () => {
  it('지금보다 약하거나 같은 일반 · 고급 · 희귀 장비만 판다', () => {
    for (const rarity of [0, 1, 2] as const) expect(bulkSellable(item({ rarity }), 0)).toBe(true);
    expect(bulkSellable(item(), -50)).toBe(true);
  });
  it('아껴 둘 만한 장비는 남긴다', () => {
    const setBase = Object.keys(SET_OF_BASE)[0];
    expect(SETS.length).toBeGreaterThan(0);
    expect(bulkSellable(item({ rarity: 3 }), -50)).toBe(false);
    expect(bulkSellable(item({ plus: 1 }), -50)).toBe(false);
    expect(bulkSellable(item({ gems: ['ruby1'] }), -50)).toBe(false);
    expect(bulkSellable(item({ base: setBase }), -50)).toBe(false);
    expect(bulkSellable(item(), 1)).toBe(false);
  });
});
