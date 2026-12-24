import { describe, expect, it } from 'vitest';
import { DROPS } from '../src/config';
import { MATERIAL_IDS, MATERIALS, RECIPES } from '../src/data/crafting';
import { GIANT_DEFS } from '../src/data/giants';
import { MAPS, SOLID, tileAt } from '../src/data/maps';
import { BUILDING_IDS, BUILDINGS, MATERIAL_PRICE, MEALS, REBUILD_COST, SALVAGE_MAT, SOLD_KEEP, STAGE_GOLD } from '../src/data/rebuild';
import { firstText, SCENES, STORY } from '../src/data/story';
import { DOORS } from '../src/data/town';
import { exportCode, importCode, newSave, normalizeSave, RULES_VERSION, type SaveData } from '../src/state/save';
import { enhanceWorth, sellPrice, transferCost } from '../src/systems/items';
import { arenaOf, practiceList, practiceMap } from '../src/systems/practice';
import { forecast, weatherAt } from '../src/systems/weather';
import { rewardScale } from '../src/systems/levels';
import { makeItem, seededRng } from '../src/systems/loot';
import { trainCost } from '../src/systems/mercs';
import {
  anyReady, buildState, buyBack, buyFine, buyMaterial, eatMeal, failRefund, fineOf, mealUntil, restMeal, construct, DamageMeter, knownMaterials, materialPrice, mealDrop, mealPrice, newTown, openStage,
  rememberSold, restPrice, salvage, sanitizeTown, swapMaterials, townLook, trainBones,
} from '../src/systems/rebuild';

const rich = (flags: Partial<SaveData['flags']> = {}): SaveData => {
  const s = newSave();
  s.gold = 1e6;
  for (const m of MATERIAL_IDS) s.materials[m] = 500;
  Object.assign(s.flags, flags);
  return s;
};
const drop = (over = {}) => ({ exp: 0, gold: 0, items: [], potions: 0, materials: {}, ...over });

describe('짓기', () => {
  it('족장을 잡아야 1단계, 골렘을 잡아야 2단계, 드래곤을 잡아야 3단계', () => {
    const s = rich();
    expect(buildState(s, 'smith')).toBe('locked');
    expect(construct(s, 'smith')).toBeNull();
    s.flags.chiefDefeated = true;
    expect(construct(s, 'smith')).toBe(1);
    expect(buildState(s, 'smith')).toBe('locked');
    s.flags.golemDefeated = true;
    expect(construct(s, 'smith')).toBe(2);
    expect(buildState(s, 'smith')).toBe('locked');
    s.flags.dragonDefeated = true;
    expect(construct(s, 'smith')).toBe(3);
    expect(buildState(s, 'smith')).toBe('done');
    expect(construct(s, 'smith')).toBeNull();
  });
  it('값만큼만 빠지고, 모자라면 아무것도 바뀌지 않는다', () => {
    const s = rich({ chiefDefeated: true });
    construct(s, 'inn');
    expect(s.gold).toBe(1e6 - 100);
    expect(s.materials).toMatchObject({ fang: 494, pelt: 494, bone: 500 });
    s.materials.pelt = 0;
    const before = structuredClone(s);
    expect(construct(s, 'hall')).toBeNull();
    expect(s).toEqual(before);
    expect(anyReady(s)).toBe(true);
    s.gold = 99;
    expect(anyReady(s)).toBe(false);
  });
  it('값은 설계안대로: 여섯 채 600 · 5,400 · 36,000 골드, 재료는 그 구간의 것', () => {
    expect([STAGE_GOLD[1] * 6, STAGE_GOLD[2] * 6, STAGE_GOLD[3] * 6]).toEqual([600, 5400, 36000]);
    for (const id of BUILDING_IDS) {
      expect(Object.keys(REBUILD_COST[id][0]).every((m) => ['fang', 'pelt'].includes(m))).toBe(true);
      expect(Object.keys(REBUILD_COST[id][1]).every((m) => ['bone', 'venom'].includes(m))).toBe(true);
      expect(Object.keys(REBUILD_COST[id][2])).toEqual(['scale']);
    }
  });
  it('보스를 잡고 돌아오면 앞 지역 재료만으로 지을 수 있는 건물이 둘 이상', () => {
    expect(BUILDING_IDS.filter((id) => !REBUILD_COST[id][0].pelt).length).toBeGreaterThanOrEqual(2);
    expect(BUILDING_IDS.filter((id) => !REBUILD_COST[id][1].venom).length).toBeGreaterThanOrEqual(2);
  });
  it('좋아지는 점에 능력치가 없다', () => {
    for (const b of BUILDINGS) expect(b.gains.join()).not.toMatch(/공격력|체력 \+|방어력|치명타/);
    for (const m of MEALS) expect(['potion', 'material', 'gold']).toContain(m.kind);
  });
});

describe('요새 모습', () => {
  it('처음은 폐허, 지을수록 밝아지고 모두 2단계면 푸른 깃발', () => {
    const t = newTown();
    expect(townLook(t, false)).toMatchObject({ ground: 0, lamps: 0, cottages: 0, flags: false });
    BUILDING_IDS.slice(0, 3).forEach((id) => (t.built[id] = 1));
    expect(townLook(t, true)).toMatchObject({ ground: 1, lamps: 3 });
    BUILDING_IDS.forEach((id) => (t.built[id] = 1));
    expect(townLook(t, true)).toMatchObject({ ground: 2, lamps: 6, cottages: 0, flags: false });
    BUILDING_IDS.forEach((id) => (t.built[id] = 2));
    expect(townLook(t, true)).toMatchObject({ ground: 2, cottages: 2, flags: true, crown: false });
    BUILDING_IDS.forEach((id) => (t.built[id] = 3));
    expect(townLook(t, true)).toMatchObject({ ground: 2, lamps: 6, cottages: 2, flags: true, crown: true });
  });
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
  it('재료를 사서 만든 장비를 되팔아도 남지 않는다 (철광석이 공짜라고 쳐도)', () => {
    const rng = seededRng(3);
    for (let tier = 2; tier <= 8; tier++) {
      for (const r of RECIPES.filter((x) => x.kind === 'item')) {
        let sum = 0;
        const N = 4000;
        for (let i = 0; i < N; i++) sum += sellPrice(makeItem(tier, rng, { slot: r.slot, weapon: r.weapon, minRarity: 1 }));
        const bought = Object.entries(r.cost).reduce((n, [m, k]) => n + (m === 'ore' ? 0 : k), 0) * materialPrice(tier);
        expect(sum / N, `${tier}단계 ${r.id}`).toBeLessThan((r.gold + bought) * 1.03);
      }
    }
    expect([...MATERIAL_PRICE].sort((a, b) => a - b)).toEqual(MATERIAL_PRICE);
  });
  it('철광석은 팔지 않고, 골드가 모자라면 못 산다', () => {
    const s = rich();
    expect(buyMaterial(s, 'ore', 1, 5)).toBe(false);
    expect(buyMaterial(s, 'bone', 5, 5)).toBe(true);
    expect(s.gold).toBe(1e6 - materialPrice(5) * 5);
    expect(buyMaterial({ gold: 1, materials: {} }, 'bone', 1, 5)).toBe(false);
  });
});

describe('여관', () => {
  it('하룻밤을 돌리는 값(두 번)이 거인 하나의 평균 골드보다 비싸다', () => {
    for (const g of GIANT_DEFS) {
      const [a, b] = DROPS[g.kind].gold;
      expect(restPrice(g.level) * 2, g.name).toBeGreaterThanOrEqual(((a + b) / 2) * rewardScale(g.level).gold * 0.9);
    }
    expect(mealPrice(30)).toBeLessThan(restPrice(30));
  });
  it('식사는 고른 것만, 정한 만큼 늘린다', () => {
    const rng = seededRng(7);
    const N = 20000;
    const sum = { gold: 0, potions: 0, fang: 0 };
    for (let i = 0; i < N; i++) {
      sum.gold += mealDrop(drop({ gold: 20 }), 'honey', rng).gold;
      sum.potions += mealDrop(drop({ potions: 1 }), 'stew', rng).potions;
      sum.fang += (mealDrop(drop({ materials: { fang: 1 } }), 'pie', rng).materials as { fang: number }).fang;
    }
    expect(sum.gold / N / 20).toBeCloseTo(1.1, 1);
    expect(sum.potions / N).toBeCloseTo(1.1, 1);
    expect(Math.abs(sum.fang / N - 1.15)).toBeLessThan(0.02);
    const d = drop({ gold: 9, potions: 1, materials: { bone: 2 } });
    expect(mealDrop(d, '', rng)).toEqual(d);
    expect(mealDrop(d, 'honey', rng)).toMatchObject({ potions: 1, materials: { bone: 2 } });
    expect(mealDrop(drop(), 'honey', rng).gold).toBe(0);
  });
});

describe('훈련장', () => {
  it('용병 훈련 뼛조각은 2단계에서 절반 (올림)', () => {
    const t = newTown();
    const total = () => Array.from({ length: 10 }, (_, lv) => trainBones(trainCost(lv).materials.bone!, t)).reduce((a, b) => a + b, 0);
    const full = total();
    t.built.yard = 1;
    expect(total()).toBe(full);
    t.built.yard = 2;
    expect(total()).toBeLessThan(full * 0.65);
    expect(trainBones(1, t)).toBe(1);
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
  it('새 게임은 폐허에서 시작하고 안내문이 없다', () => {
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
  it('하던 저장: 장비 · 레벨 · 재료는 그대로, 잡은 보스만큼 단계가 열린다', () => {
    for (const [flags, open] of [[{}, 0], [{ chiefDefeated: true }, 1], [{ chiefDefeated: true, wolfDefeated: true, golemDefeated: true }, 2], [{ chiefDefeated: true, wolfDefeated: true, golemDefeated: true, hydraDefeated: true, dragonDefeated: true }, 3]] as const) {
      const raw = old(flags);
      const s = normalizeSave(raw)!;
      expect(s.rules).toBe(RULES_VERSION);
      expect([s.level, s.gold, s.materials]).toEqual([30, 777, { bone: 5 }]);
      expect(s.inventory).toEqual(raw.inventory);
      expect(s.equip).toEqual(raw.equip);
      expect(s.town.built).toEqual(newTown().built);
      expect(openStage(s.flags)).toBe(open);
      expect(s.town.told).toBe(open);
      expect(s.migrated).toContain('요새');
      expect(s.migrated).toContain(['족장을 잡으면 1단계', '1단계를 바로', '2단계까지 바로', '3단계까지 바로'][open]);
      expect(normalizeSave(JSON.parse(JSON.stringify({ ...s, migrated: '' })))!.migrated).toBe('');
    }
  });
  it('가장 오래된 저장의 안내문도 잘리지 않는다', () => {
    const raw = old({ chiefDefeated: true });
    raw.rules = 1;
    const s = normalizeSave(raw)!;
    expect(normalizeSave(JSON.parse(JSON.stringify(s)))!.migrated).toBe(s.migrated);
    expect(s.migrated.endsWith('니다.')).toBe(true);
  });
  it('저장 코드로 옮겨도 그대로, 이상한 값은 고친다', () => {
    const s = rich({ chiefDefeated: true, golemDefeated: true });
    s.town.built.inn = 2;
    s.town.meal = 'pie';
    rememberSold(s.town, makeItem(5, seededRng(9)));
    expect(importCode(exportCode(s))!.town).toEqual(s.town);
    const item = () => null;
    expect(sanitizeTown({ built: { smith: 9, shop: 2, inn: '1' }, meal: 'toString', sold: [1, {}], told: 5 }, { chiefDefeated: true, golemDefeated: false, dragonDefeated: false }, item)).toEqual({ ...newTown(), built: { ...newTown().built, shop: 1 } });
    expect(sanitizeTown('x', s.flags, item)).toEqual(newTown());
  });
  it('늘어나는 저장 크기는 5KB 안쪽', () => {
    const t = newTown();
    const rng = seededRng(4);
    for (let i = 0; i < SOLD_KEEP; i++) rememberSold(t, makeItem(8, rng, { minRarity: 3 }));
    expect(JSON.stringify(t).length).toBeLessThan(5000);
  });
});

describe('3단계', () => {
  const end = () => rich({ chiefDefeated: true, golemDefeated: true, dragonDefeated: true });
  it('T1 때의 저장: 지은 것은 그대로, 3단계 안내가 한 번 남는다', () => {
    const raw = JSON.parse(JSON.stringify(end()));
    raw.town = { built: { smith: 2, shop: 2, inn: 2, yard: 2, tower: 2, hall: 2 }, meal: 'pie', sold: [], told: 2 };
    const s = normalizeSave(raw)!;
    expect(s.town).toEqual({ ...raw.town, mealMore: false, fine: -1 });
    expect(openStage(s.flags)).toBeGreaterThan(s.town.told);
    s.town.mealMore = true;
    s.town.fine = 12;
    s.town.built.inn = 3;
    expect(importCode(exportCode(s))!.town).toEqual(s.town);
    expect(sanitizeTown({ fine: 1.5, mealMore: true }, s.flags, () => null)).toEqual(newTown());
  });
  it('강화 실패 환급: 옮기기 값도 같은 셈으로 내려가고, 직접 올리는 것보다 비싸지지 않는다', () => {
    const t = newTown();
    t.built.smith = 2;
    expect(failRefund(t)).toBe(0);
    t.built.smith = 3;
    expect(failRefund(t)).toBe(0.5);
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
    expect(buyFine(s, 5)).toBeNull(); // 아직 못 지음
    s.town.built.shop = 3;
    const g = fineOf(5);
    expect(buyFine({ ...s, gold: g.price - 1 }, 5)).toBeNull();
    expect(buyFine(s, 5)?.kind).toBe(g.kind);
    expect(s.gold).toBe(1e6 - g.price);
    expect(buyFine(s, 5)).toBeNull();
    expect(buyFine(s, 6)).not.toBeNull();
  });
  it('식사: 3단계면 한 번 쉬어도 남고 두 번째에 끝난다', () => {
    const t = newTown();
    t.built.inn = 2;
    eatMeal(t, 'pie');
    restMeal(t, '');
    expect(t.meal).toBe('');
    t.built.inn = 3;
    restMeal(t, 'honey');
    expect(mealUntil(t)).toContain('두 번');
    restMeal(t, '');
    expect([t.meal, t.mealMore]).toEqual(['honey', false]);
    restMeal(t, '');
    expect(t.meal).toBe('');
  });
  it('다음 날씨는 정말 그때의 날씨와 같다', () => {
    for (const map of ['field', 'forest', 'swamp', 'volcano'] as const) {
      for (let c = 0; c < 60 * 60000; c += 4 * 60000) {
        const f = forecast(c, map);
        expect(weatherAt(c, map).kind).toBe(f.now);
        expect(weatherAt(c + f.left, map).kind).toBe(f.next);
      }
    }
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
    expect(firstText(STORY.chief)).toContain('요새로 돌아갑니다');
    expect(STORY.chief.pages[0].text).not.toContain('요새로 돌아갑니다');
    expect(new Set(SCENES.map((x) => x.id)).size).toBe(SCENES.length);
  });
});
