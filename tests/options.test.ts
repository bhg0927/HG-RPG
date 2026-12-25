import { describe, expect, it } from 'vitest';
import { affixRange, type Item, ITEM_BASES, OPT_CAP, OPT_KEYS, SLOT_AFFIXES, slotPool, SLOTS } from '../src/data/items';
import { sanitizeItem } from '../src/state/save';
import { rerollAffixes } from '../src/systems/crafting';
import { powerOf, sidesOf } from '../src/systems/growth';
import { affixInfo, formatStat } from '../src/systems/items';
import { makeItem, seededRng } from '../src/systems/loot';
import { computeStats } from '../src/systems/progression';

const base = (slot: string) => ITEM_BASES.find((b) => b.slot === slot && b.tier === 1)!.id;

describe('부위 옵션', () => {
  it('부위마다 제 목록에서만 나오고, 새 옵션은 모두 어딘가에서 나온다', () => {
    const rng = seededRng(5);
    const seen = new Set<string>();
    for (let i = 0; i < 2100; i++) {
      const slot = SLOTS[i % 7];
      const it = makeItem(8, rng, { slot, rarity: (i % 4) as 0 | 1 | 2 | 3 });
      expect(it.affixes).toHaveLength([0, 1, 3, 4][it.rarity]);
      expect(it.affixes.filter((a) => a.own)).toHaveLength(it.rarity >= 2 ? 1 : 0);
      for (const a of it.affixes) {
        expect(slotPool(slot)).toContain(a.stat);
        if (a.own) expect(SLOT_AFFIXES[slot].own).toContain(a.stat);
        const [lo, hi] = affixRange(a.stat, 8);
        expect(a.value >= lo && a.value <= hi).toBe(true);
        seen.add(a.stat);
      }
    }
    for (const k of OPT_KEYS) expect(seen).toContain(k);
  });

  it('한 줄을 잠그면 그 줄은 그대로, 나머지는 겹치지 않게 새로', () => {
    const rng = seededRng(9);
    for (let i = 0; i < 400; i++) {
      const it = makeItem(6, rng, { slot: SLOTS[i % 7], rarity: 3 });
      const lock = i % 4;
      const next = rerollAffixes(it, rng, lock);
      expect(next).toHaveLength(4);
      expect(next[lock]).toEqual(it.affixes[lock]);
      expect(new Set(next.map((a) => a.stat)).size).toBe(4);
    }
  });

  it('옛 장비의 옵션은 그대로 읽히고 재련하면 전용 줄이 생긴다. 저장을 오가도 같다', () => {
    const old = { uid: 'old', base: base('boots'), rarity: 3, tier: 5, plus: 0, power: 'stomp', affixes: [{ stat: 'manaHit', value: 2 }, { stat: 'crit', value: 4 }, { stat: 'atk', value: 3 }] };
    const it = sanitizeItem(old)!;
    expect(it.affixes).toEqual(old.affixes);
    const next: Item = { ...it, affixes: rerollAffixes(it, seededRng(3), 1) };
    expect(next.affixes[1]).toEqual({ stat: 'crit', value: 4 });
    expect(next.affixes[3].own).toBe(true);
    expect(sanitizeItem(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });

  it('조작한 전용 줄은 받지 않는다: 부위에 없는 종류 · 두 줄 · 낮은 등급', () => {
    const own = (stat: string) => ({ stat, value: 5, own: true });
    const make = (rarity: number, affixes: unknown[]) => sanitizeItem({ uid: 'x', base: base('gloves'), rarity, tier: 5, plus: 0, affixes })!.affixes.filter((a) => a.own).length;
    expect(make(2, [own('gold')])).toBe(0);
    expect(make(2, [own('critDmg'), own('mainDmg')])).toBe(1);
    expect(make(1, [own('critDmg')])).toBe(0);
  });

  it('합계는 상한을 넘지 않고, 전투력과 세 갈래 비교에 드러난다', () => {
    const put = (slot: string, stat: (typeof OPT_KEYS)[number], value: number): Item => ({ uid: slot, base: base(slot), rarity: 2, tier: 8, plus: 0, affixes: [{ stat, value }] });
    for (const k of OPT_KEYS) {
      expect(computeStats(30, [put('ring', k, 999)]).opt[k]).toBe(OPT_CAP[k]);
      expect(powerOf(computeStats(30, [put('ring', k, 5)]))).toBeGreaterThan(powerOf(computeStats(30, [put('ring', k, 0)])));
    }
    const a = sidesOf(computeStats(30, [put('ring', 'ultDmg', 0)]));
    const b = sidesOf(computeStats(30, [put('ring', 'ultDmg', 10)]));
    expect(b.offense).toBeGreaterThan(a.offense);
    expect([b.defense, b.ease]).toEqual([a.defense, a.ease]);
  });

  it('줄어드는 옵션은 − 로, 범위와 함께 보여 준다', () => {
    expect(formatStat('dodgeCd', 8)).toBe('구르기 대기 −8%');
    expect(formatStat('killHp', 7)).toBe('처치 시 체력 +7');
    expect(affixInfo({ stat: 'ultCd', value: 8 }, 8)).toEqual({ text: '궁극기 대기 −8%', range: '6~8', top: 1 });
  });
});
