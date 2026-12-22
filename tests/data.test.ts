import { describe, expect, it } from 'vitest';
import { BASE_BY_ID, ITEM_BASES, type Item } from '../src/data/items';
import { FLOORS, GATES, MAPS, MARKERS, SOLID, findChar, roomIndex } from '../src/data/maps';
import { DUNGEON_PROPS, TOWN_PROPS } from '../src/data/town';
import { enhanceChance, enhanceCost, itemStats, sellPrice } from '../src/systems/items';
import { makeItem, rollDrop, rollRarity, seededRng } from '../src/systems/loot';
import { addExp, computeStats, expToNext, MAX_LEVEL } from '../src/systems/progression';
import { exportCode, importCode, newSave, normalizeSave, parseSave } from '../src/state/save';

describe('지도', () => {
  it.each([['town', TOWN_PROPS], ['dungeon', DUNGEON_PROPS]] as const)('%s: 소품은 Y 칸과 정확히 짝이 맞는다', (id, props) => {
    const cells = props.flatMap((p) => Array.from({ length: p.w ?? 1 }, (_, i) => `${p.x + i},${p.y}`)).sort();
    const marks = MAPS[id].rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === 'Y' ? [`${x},${y}`] : []))).sort();
    expect(cells).toEqual(marks);
  });

  for (const map of Object.values(MAPS)) {
    it(`${map.name}: 모든 줄 길이가 같고 아는 글자만 쓴다`, () => {
      const w = map.rows[0].length;
      map.rows.forEach((r, i) => expect(r.length, `${i}번째 줄`).toBe(w));
      const known = new Set([...SOLID, ...FLOORS, ...MARKERS, ...GATES, ...Object.keys(map.exits)]);
      for (const r of map.rows) for (const ch of r) expect(known.has(ch), `모르는 글자 '${ch}'`).toBe(true);
    });

    it(`${map.name}: 출구가 가리키는 도착 지점이 있다`, () => {
      for (const [ch, exit] of Object.entries(map.exits)) {
        expect(findChar(map, ch), `출구 ${ch}`).not.toBeNull();
        if (exit.to === 'deep') continue; // 시련의 굴은 만들 때 도착 지점 'a'를 넣는다 (m2 테스트)
        expect(findChar(MAPS[exit.to], exit.arrive), `${exit.to}의 ${exit.arrive}`).not.toBeNull();
      }
    });
  }

  it('던전 방 번호: 철창 줄을 지날 때마다 1씩 는다', () => {
    const d = MAPS.dungeon;
    const gate1 = d.rows.findIndex((r) => r.includes('1'));
    expect(roomIndex(d, gate1 - 1)).toBe(0);
    expect(roomIndex(d, gate1 + 1)).toBe(1);
    const boss = findChar(d, 'C')!;
    expect(roomIndex(d, boss.ty)).toBe(3);
  });

  it('던전 각 방(보스 방 제외)에 몬스터가 있다', () => {
    const d = MAPS.dungeon;
    const counts = [0, 0, 0, 0];
    d.rows.forEach((r, y) => {
      for (const ch of r) if (ch === 's' || ch === 'g') counts[roomIndex(d, y)]++;
    });
    expect(counts.slice(0, 3).every((c) => c > 0)).toBe(true);
  });
});

describe('레벨', () => {
  it('필요 경험치는 점점 늘어난다', () => {
    expect(expToNext(1)).toBeGreaterThan(50);
    for (let lv = 1; lv < MAX_LEVEL; lv++) expect(expToNext(lv + 1)).toBeGreaterThan(expToNext(lv));
  });

  it('경험치가 넘치면 여러 단계 오른다', () => {
    const r = addExp(1, 0, expToNext(1) + expToNext(2) + 5);
    expect(r).toEqual({ level: 3, exp: 5, gained: 2 });
  });

  it('최대 레벨에서 멈춘다', () => {
    expect(addExp(MAX_LEVEL, 0, 1e9).level).toBe(MAX_LEVEL);
  });

  it('장비 능력치가 더해지고 치명타는 상한이 있다', () => {
    const sword: Item = { uid: 'a', base: 'iron_sword', rarity: 0, tier: 1, affixes: [{ stat: 'crit', value: 90 }], plus: 0 };
    const s = computeStats(1, [sword]);
    expect(s.atk).toBe(10 + 6);
    expect(s.crit).toBe(0.6);
  });
});

describe('아이템', () => {
  it('등급 배율과 강화가 기본 능력치에 곱해진다', () => {
    const it1: Item = { uid: 'a', base: 'knight_longsword', rarity: 2, tier: 3, affixes: [{ stat: 'atk', value: 2 }], plus: 2 };
    // 11 × 1.3 × 1.2 = 17.16 → 17, + 옵션 2
    expect(itemStats(it1).atk).toBe(19);
  });

  it('같은 씨앗이면 같은 아이템이 나온다', () => {
    const a = makeItem(2, seededRng(42));
    const b = makeItem(2, seededRng(42));
    expect({ ...a, uid: '' }).toEqual({ ...b, uid: '' });
  });

  it('단계에 맞는 아이템만, 옵션 수는 등급대로, 옵션은 겹치지 않는다', () => {
    const rng = seededRng(1);
    for (let i = 0; i < 500; i++) {
      const item = makeItem(2, rng);
      const base = BASE_BY_ID[item.base];
      expect(base.tier).toBeGreaterThanOrEqual(1);
      expect(base.tier).toBeLessThanOrEqual(2);
      expect(base.bossOnly).toBeFalsy();
      expect(item.affixes.length).toBe([0, 1, 2, 3][item.rarity]);
      expect(new Set(item.affixes.map((a) => a.stat)).size).toBe(item.affixes.length);
    }
  });

  it('최소 등급을 지킨다', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 200; i++) expect(rollRarity(rng, 2)).toBeGreaterThanOrEqual(2);
  });

  it('등급 비율이 대략 설계와 맞다 (일반 약 70%)', () => {
    const rng = seededRng(3);
    let common = 0;
    for (let i = 0; i < 10000; i++) if (rollRarity(rng) === 0) common++;
    expect(common / 10000).toBeGreaterThan(0.66);
    expect(common / 10000).toBeLessThan(0.74);
  });

  it('보스 전리품: 확정 아이템 + 물약', () => {
    const d = rollDrop({ exp: 100, gold: [10, 10], itemChance: 1, potionChance: 0, potions: 2, minRarity: 2, allowBoss: true }, 3, seededRng(5));
    expect(d.items).toHaveLength(1);
    expect(d.items[0].rarity).toBeGreaterThanOrEqual(2);
    expect(d.potions).toBe(2);
    expect(d.gold).toBe(10);
  });

  it('판매가·강화 비용은 양수, 강화 확률은 점점 낮아진다', () => {
    for (const b of ITEM_BASES) {
      const item: Item = { uid: 'x', base: b.id, rarity: 0, tier: b.tier, affixes: [], plus: 0 };
      expect(sellPrice(item)).toBeGreaterThan(0);
      expect(enhanceCost(item)).toBeGreaterThan(0);
    }
    for (let p = 0; p < 9; p++) expect(enhanceChance(p + 1)).toBeLessThanOrEqual(enhanceChance(p));
    expect(enhanceChance(10)).toBe(0);
  });
});

describe('저장', () => {
  it('저장 코드로 내보냈다가 그대로 불러온다 (한글 포함)', () => {
    const s = newSave();
    s.gold = 1234;
    s.inventory.push(makeItem(2, seededRng(9)));
    const back = importCode(exportCode(s));
    expect(back).toEqual(s);
  });

  it('망가진 코드는 null', () => {
    expect(importCode('아무거나')).toBeNull();
    expect(importCode('EMBER1:!!!')).toBeNull();
    expect(parseSave('{not json')).toBeNull();
    expect(parseSave(JSON.stringify({ v: 999 }))).toBeNull();
  });

  it('이상한 값은 걸러내고 기본값으로 채운다', () => {
    const s = normalizeSave({
      v: 1,
      level: 9999,
      gold: -5,
      inventory: [{ uid: '<img onerror=1>', base: 'iron_sword' }, { uid: 'ok1', base: 'nope' }, { uid: 'ok2', base: 'iron_sword', rarity: 9 }],
      equip: { weapon: { uid: 'w1', base: 'chain_mail' } },
    })!;
    expect(s.level).toBe(MAX_LEVEL);
    expect(s.gold).toBe(0);
    expect(s.inventory.map((i) => i.uid)).toEqual(['ok2']);
    expect(s.inventory[0].rarity).toBe(3);
    expect(s.equip.weapon).toBeUndefined(); // 갑옷을 무기 칸에 넣을 수 없음
    expect(s.flags.chiefDefeated).toBe(false);
  });
});
