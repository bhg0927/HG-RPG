import { describe, expect, it } from 'vitest';
import { DROPS } from '../src/config';
import { MATERIAL_IDS, MATERIALS, RECIPES } from '../src/data/crafting';
import { GIANT_DEFS } from '../src/data/giants';
import { MAPS, SOLID, tileAt } from '../src/data/maps';
import { SALVAGE_MAT, SOLD_KEEP } from '../src/data/services';
import { firstText, SCENES, STORY } from '../src/data/story';
import { DOORS } from '../src/data/town';
import { exportCode, importCode, newSave, normalizeSave, RULES_VERSION, type SaveData } from '../src/state/save';
import { enhanceWorth, sellPrice, transferCost } from '../src/systems/items';
import { arenaOf, practiceList, practiceMap } from '../src/systems/practice';
import { rewardScale } from '../src/systems/levels';
import { makeItem, seededRng } from '../src/systems/loot';
import { trainCost } from '../src/systems/mercs';
import {
  buyBack, buyFine, DamageMeter, failRefund, fineOf, knownMaterials, newTown, rebuildRefund, rememberSold, restPrice, salvage, sanitizeTown, swapMaterials, trainBones,
} from '../src/systems/services';

const rich = (flags: Partial<SaveData['flags']> = {}): SaveData => {
  const s = newSave();
  s.gold = 1e6;
  for (const m of MATERIAL_IDS) s.materials[m] = 500;
  Object.assign(s.flags, flags);
  return s;
};

describe('요새 모습', () => {
  it('파수탑이 길을 막지 않고, 건물 앞까지 걸어갈 수 있다', () => {
    const m = MAPS.town;
    const start = m.rows.flatMap((r, y) => (r.includes('a') ? [[r.indexOf('a'), y]] : []))[0];
    const seen = new Set([start.join()]);
    const todo = [start];
    while (todo.length) {
      const [x, y] = todo.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [a, b] = [x + dx, y + dy];
        const c = tileAt(m, a, b);
        if (!c || SOLID.has(c) || seen.has(`${a},${b}`)) continue;
        seen.add(`${a},${b}`);
        todo.push([a, b]);
      }
    }
    for (const d of Object.values(DOORS)) expect(seen.has(`${Math.floor(d.x / 16)},${Math.floor(d.y / 16)}`), JSON.stringify(d)).toBe(true);
    expect(m.rows[0].match(/\^/g)!.length).toBeGreaterThan(0);
    m.rows.forEach((r, y) => [...r].forEach((c, x) => { if ('^MKENa@!'.includes(c)) expect(seen.has(`${x},${y}`) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`)), `${c} ${x},${y}`).toBe(true); }));
  });
});

describe('대장간', () => {
  it('분해로 돌려받는 재료는 어떤 제작보다 적다 (평균)', () => {
    const rng = seededRng(5);
    for (const r of RECIPES.filter((x) => x.kind === 'item')) {
      for (const tier of [2, 5, 8]) {
        let ore = 0;
        let all = 0;
        const N = 2500;
        for (let i = 0; i < N; i++) {
          const m = salvage(makeItem(tier, rng, { slot: r.slot, weapon: r.weapon, minRarity: 1 }));
          ore += m.ore ?? 0;
          all += Object.values(m).reduce((a, b) => a + b, 0);
        }
        const cost = Object.values(r.cost).reduce((a, b) => a + b, 0);
        expect(ore / N, r.id).toBeLessThan(r.cost.ore! * 0.8);
        expect(all / N, r.id).toBeLessThan(cost * 0.8);
      }
    }
  });
  it('모든 장비 단계에서 그 지역 재료가 나온다', () => {
    const rng = seededRng(1);
    expect(SALVAGE_MAT.every((m) => m in MATERIALS)).toBe(true);
    for (let t = 0; t <= 10; t++) expect(Object.values(salvage(makeItem(t, rng))).every((n) => n > 0)).toBe(true);
  });
  it('바꾸기: 3개에 1개, 철광석은 5개에 1개. 돌려 바꿔도 늘지 않는다', () => {
    const s = { gold: 0, materials: { fang: 10, ore: 0 } };
    expect(swapMaterials(s, 'fang', 'pelt', 2)).toBe(true);
    expect(s.materials).toEqual({ fang: 4, ore: 0, pelt: 2 });
    expect(swapMaterials(s, 'fang', 'ore')).toBe(false);
    expect(swapMaterials(s, 'fang', 'fang')).toBe(false);
    expect(swapMaterials(s, 'pelt', 'fang', 0)).toBe(false);
  });
  it('가 본 지역의 재료만', () => {
    expect(knownMaterials({ visited: [], deepest: 0 })).toEqual(['jelly', 'fang', 'ore']);
    expect(knownMaterials({ visited: ['forest'], deepest: 0 })).not.toContain('wing');
    expect(knownMaterials({ visited: ['mine'], deepest: 0 })).toContain('wing'); // 박쥐는 광산에도 있다
    expect(knownMaterials({ visited: [], deepest: 1 })).toContain('wing');
    expect(knownMaterials({ visited: ['forest', 'mine'], deepest: 3 })).toEqual(['jelly', 'fang', 'wing', 'pelt', 'bone', 'ore']);
  });
});

describe('잡화점', () => {
  it('되사기: 판 값 그대로, 최근 것만', () => {
    const rng = seededRng(2);
    const s = { gold: 0, town: newTown() };
    const items = Array.from({ length: SOLD_KEEP + 3 }, () => makeItem(4, rng));
    for (const it of items) rememberSold(s.town, it);
    expect(s.town.sold).toHaveLength(SOLD_KEEP);
    const last = items.at(-1)!;
    expect(buyBack(s, last.uid)).toBeNull();
    s.gold = sellPrice(last);
    expect(buyBack(s, last.uid)).toBe(last);
    expect(s.gold).toBe(0);
    expect(buyBack(s, last.uid)).toBeNull();
    expect(buyBack({ ...s, gold: 1e6 }, items[0].uid)).toBeNull();
  });
});

describe('여관', () => {
  it('하룻밤을 돌리는 값(두 번)이 거인 하나의 평균 골드보다 비싸다', () => {
    for (const g of GIANT_DEFS) {
      const [a, b] = DROPS[g.kind].gold;
      expect(restPrice(g.level) * 2, g.name).toBeGreaterThanOrEqual(((a + b) / 2) * rewardScale(g.level).gold * 0.9);
    }
  });
});

describe('훈련장', () => {
  it('용병 훈련 뼛조각은 절반 (올림)', () => {
    const cost = Array.from({ length: 10 }, (_, lv) => trainCost(lv).materials.bone!);
    const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
    expect(sum(cost.map(trainBones))).toBeLessThan(sum(cost) * 0.65);
    expect(trainBones(1)).toBe(1);
  });
  it('허수아비: 첫 타부터 10초를 센다', () => {
    const m = new DamageMeter(10000);
    m.add(5000, 100);
    m.add(9000, 300);
    expect(m.tick(14999)).toBe(false);
    expect(m.tick(15000)).toBe(true);
    expect(m.last).toEqual({ total: 400, hits: 2, perSec: 40 });
    expect(m.running).toBe(false);
    m.add(20000, 7);
    expect(m.total).toBe(7);
  });
});

describe('저장', () => {
  it('새 게임에는 안내문이 없다', () => {
    const s = normalizeSave(JSON.parse(JSON.stringify(newSave())))!;
    expect(s.town).toEqual(newTown());
    expect(s.migrated).toBe('');
  });
  const old = (flags: Record<string, boolean>) => {
    const s = JSON.parse(JSON.stringify({ ...newSave(), rules: 9, level: 30, gold: 777, flags: { ...newSave().flags, ...flags }, materials: { bone: 5 } }));
    delete s.town;
    s.inventory = [{ uid: 'i1', base: 'iron_sword', rarity: 2, tier: 3, affixes: [], plus: 4 }];
    return s;
  };
  it('재건이 있던 때의 저장: 쓴 골드와 재료를 한 번만 모두 돌려준다', () => {
    const raw = { ...old({ chiefDefeated: true, golemDefeated: true, dragonDefeated: true }), rules: 18 };
    raw.story = { seen: ['c1', 'c7'], clues: [], forgave: '' };
    raw.town = { built: { smith: 3, shop: 1, inn: 0, yard: 9, hall: 'x' }, meal: 'pie', mealMore: true, fine: 4, sold: [], told: 3 };
    const s = normalizeSave(raw)!;
    expect(s.rules).toBe(RULES_VERSION);
    expect(s.gold).toBe(777 + 7000 + 100);
    expect(s.materials).toEqual({ bone: 5 + 16, fang: 18, scale: 12 });
    expect(s.town).toEqual({ fine: 4, sold: [] });
    expect(s.inventory).toEqual(raw.inventory);
    expect(s.story.seen).toEqual(['c1']);
    expect(s.migrated).toContain('7,100 G');
    const again = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect([again.gold, again.materials]).toEqual([s.gold, s.materials]);
    const full = { smith: 3, shop: 3, inn: 3, yard: 3, tower: 3, hall: 3 };
    expect(rebuildRefund({ built: full })).toEqual({ gold: 42000, materials: { fang: 42, pelt: 28, bone: 64, venom: 90, scale: 80 } });
  });
  it('재건을 하지 않은 저장: 바뀐 것만 알리고 값은 그대로', () => {
    const s = normalizeSave(old({ chiefDefeated: true }))!;
    expect([s.level, s.gold, s.materials]).toEqual([30, 777, { bone: 5 }]);
    expect(s.migrated).toContain('재건 폐지');
    expect(s.migrated).not.toContain('환급: ');
    for (const x of [undefined, null, 'x', { built: 3 }]) expect(rebuildRefund(x).gold).toBe(0);
  });
  it('가장 오래된 저장의 안내문도 잘리지 않는다', () => {
    const raw = old({ chiefDefeated: true });
    raw.rules = 1;
    const s = normalizeSave(raw)!;
    expect(normalizeSave(JSON.parse(JSON.stringify(s)))!.migrated).toBe(s.migrated);
    expect(s.migrated.trimEnd().endsWith('.')).toBe(true);
  });
  it('없앤 기능(식사 · 다시 도전 단계)이 적힌 저장도 그대로 열리고, 바뀐 것을 한 번 알린다', () => {
    const raw = { ...old({ chiefDefeated: true }), rules: 19, bossRank: { chief: 7 }, town: { meal: 'pie', mealMore: true, fine: -1, sold: [] } };
    const s = normalizeSave(raw)!;
    expect([s.rules, s.level, s.gold, s.materials]).toEqual([RULES_VERSION, 30, 777, { bone: 5 }]);
    expect(s.town).toEqual(newTown());
    expect('bossRank' in s).toBe(false);
    expect(s.migrated).toContain('다시 도전 단계(★) 폐지');
    expect(normalizeSave({ ...s, migrated: '' })!.migrated).toBe('');
  });
  it('저장 코드로 옮겨도 그대로, 이상한 값은 고친다', () => {
    const s = rich({ chiefDefeated: true, golemDefeated: true });
    rememberSold(s.town, makeItem(5, seededRng(9)));
    expect(importCode(exportCode(s))!.town).toEqual(s.town);
    const item = () => null;
    expect(sanitizeTown({ built: { smith: 9 }, meal: 'pie', sold: [1, {}], told: 5 }, item)).toEqual(newTown());
    expect(sanitizeTown({ fine: 1.5, mealMore: true }, item)).toEqual(newTown());
    expect(sanitizeTown('x', item)).toEqual(newTown());
  });
  it('늘어나는 저장 크기는 5KB 안쪽', () => {
    const t = newTown();
    const rng = seededRng(4);
    for (let i = 0; i < SOLD_KEEP; i++) rememberSold(t, makeItem(8, rng, { minRarity: 3 }));
    expect(JSON.stringify(t).length).toBeLessThan(5000);
  });
});

describe('엔딩 뒤', () => {
  const end = () => rich({ chiefDefeated: true, golemDefeated: true, dragonDefeated: true });
  it('강화 실패 환급: 옮기기 값도 같은 셈으로 내려가고, 직접 올리는 것보다 비싸지지 않는다', () => {
    expect(failRefund({ dragonDefeated: false })).toBe(0);
    expect(failRefund({ dragonDefeated: true })).toBe(0.5);
    const it8 = makeItem(8, seededRng(3), { rarity: 3 });
    const from = { ...it8, uid: 'b', plus: 9 };
    expect(enhanceWorth(it8, 0, 9, 0.5)).toBeLessThan(enhanceWorth(it8, 0, 9));
    expect(enhanceWorth(it8, 0, 3, 0.5)).toBe(enhanceWorth(it8, 0, 3)); // 100% 구간은 같다
    expect(transferCost({ ...makeItem(1, seededRng(4)), plus: 9 }, it8, 0.5)).toBeLessThanOrEqual(enhanceWorth(it8, 0, 9, 0.5));
    expect(transferCost(from, it8, 0.5)).toBeLessThan(transferCost(from, it8));
  });
  it('귀한 물건: 날마다 정해져 있고 하루에 하나, 전설은 없다. 되팔아 남지 않는다', () => {
    const kinds = new Set<string>();
    for (let d = 0; d < 300; d++) {
      const g = fineOf(d);
      kinds.add(g.kind);
      const strip = (x: typeof g) => ({ ...x, item: x.item && { ...x.item, uid: '' } });
      expect(strip(fineOf(d))).toEqual(strip(g));
      if (g.item) {
        expect(g.item.rarity).toBe(2);
        expect(sellPrice(g.item)).toBeLessThan(g.price);
      }
    }
    expect(kinds.size).toBe(4);
    const s = end();
    expect(buyFine(rich(), 5)).toBeNull(); // 엔딩 전
    const g = fineOf(5);
    expect(buyFine({ ...s, gold: g.price - 1 }, 5)).toBeNull();
    expect(buyFine(s, 5)?.kind).toBe(g.kind);
    expect(s.gold).toBe(1e6 - g.price);
    expect(buyFine(s, 5)).toBeNull();
    expect(buyFine(s, 6)).not.toBeNull();
  });
});

describe('우두머리와 연습', () => {
  it('잡아 본 우두머리만, 열린 단계까지', () => {
    const s = newSave();
    expect(practiceList(s)).toEqual([]);
    s.flags.chiefDefeated = true;
    expect(practiceList(s)).toEqual([{ id: 'chief', max: 0 }]);
    for (const k of ['wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated'] as const) s.flags[k] = true;
    s.awaken.hydra = { unlocked: 21, pick: 3 };
    expect(practiceList(s).map((x) => x.id)).toEqual(['chief', 'bigwolf', 'golem', 'hydra', 'dragon']);
    expect(practiceList(s)[3].max).toBe(20);
  });
  it('나가는 길은 모두 요새로, 원래 지도는 그대로, 서는 자리는 빈칸', () => {
    for (const id of ['chief', 'bigwolf', 'golem', 'hydra', 'dragon'] as const) {
      const { map, at } = arenaOf(id);
      const m = practiceMap(id);
      expect(Object.values(m.exits).every((e) => e.to === 'town')).toBe(true);
      expect(Object.values(MAPS[map].exits).every((e) => e.to !== 'town')).toBe(true);
      expect(m.rows).toBe(MAPS[map].rows);
      if (at) expect(SOLID.has(tileAt(m, Math.floor(at.x), Math.floor(at.y))!)).toBe(false);
    }
  });
});

describe('지난 이야기', () => {
  it('본 장면만 열리고, 처음 볼 때의 안내는 다시 볼 때 빠진다', () => {
    const s = newSave();
    expect(SCENES.filter((x) => x.seen(s.flags))).toHaveLength(0);
    s.flags.introSeen = s.flags.chiefDefeated = true;
    expect(SCENES.filter((x) => x.seen(s.flags)).map((x) => x.id)).toEqual(['intro', 'chief']);
    expect(firstText(STORY.chief)).toContain('요새 귀환');
    expect(STORY.chief.pages[0].text).not.toContain('요새 귀환');
    expect(new Set(SCENES.map((x) => x.id)).size).toBe(SCENES.length);
  });
});
