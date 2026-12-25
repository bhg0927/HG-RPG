import { describe, expect, it } from 'vitest';
import { AFFIXES, ITEM_BASES } from '../src/data/items';
import { isSigMain, MAINS, MAINS_OF, mainUnlockedAt, type MainId } from '../src/data/mains';
import { BASIC_PER_SEC, mainGain, mainRatio } from '../src/systems/balance';
import { powerOf } from '../src/systems/growth';
import { itemStats } from '../src/systems/items';
import { makeItem, seededRng } from '../src/systems/loot';
import { activeMain, baseMana, MANA, mainReady, manaFlow, resumeMana, sanitizeMains } from '../src/systems/mana';
import { computeStats } from '../src/systems/progression';
import { skillEffects } from '../src/systems/skills';
import { sanitizeTechs } from '../src/systems/techs';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';

const ids = Object.keys(MAINS) as MainId[];

describe('주력 기술 목록', () => {
  it('무기마다 3종이고 숙련 1 · 3 · 6에 하나씩 열린다', () => {
    for (const w of ['sword', 'axe', 'staff'] as const) {
      expect(MAINS_OF[w].map((id) => MAINS[id].mastery)).toEqual([1, 3, 6]);
      for (const id of MAINS_OF[w]) expect(MAINS[id].weapon).toBe(w);
      expect(mainUnlockedAt(w, 1)?.id).toBe(MAINS_OF[w][0]);
      expect(mainUnlockedAt(w, 2)).toBeNull();
    }
  });

  it('박자의 마지막만 묵직한 한 방이다', () => {
    for (const id of ids) expect(MAINS[id].beats.map((b) => b.heavy)).toEqual(MAINS[id].beats.map((_, i, a) => i === a.length - 1));
  });

  it('마나를 쓰는 만큼 평타보다 세지만 한 적 1.4배, 무리 넷 4.5배를 넘지 않는다', () => {
    for (const id of ids) {
      expect(mainRatio(id), id).toBeGreaterThan(1.03);
      expect(mainRatio(id), id).toBeLessThan(isSigMain(id) ? 1.7 : 1.4);
      expect(mainRatio(id) * MAINS[id].cleave, id).toBeLessThan(isSigMain(id) ? 4.8 : 4.5);
    }
  });
});

describe('마나', () => {
  it('바닥나면 평타로 바뀌고, 세 번 쓸 만큼 찬 뒤에 돌아온다', () => {
    expect(mainReady(false, 10, 10, 100)).toBe(true);
    expect(mainReady(false, 9, 10, 100)).toBe(false);
    expect(mainReady(true, 20, 10, 100)).toBe(false);
    expect(mainReady(true, resumeMana(10, 100), 10, 100)).toBe(true);
    for (const id of ids) expect(resumeMana(MAINS[id].cost, baseMana(1))).toBeGreaterThanOrEqual(MAINS[id].cost * 3);
  });

  it('최대 마나가 비싼 기술 몇 번 몫보다 적어도 언젠가는 돌아온다', () => {
    expect(resumeMana(50, 60)).toBe(60);
  });

  it('장비가 없으면 평타와 번갈아, 마나 옵션을 갖추면 끊기지 않는다', () => {
    const bare = { ...computeStats(20, []), attackSpeed: 1 };
    const geared = { ...computeStats(60, []), attackSpeed: 1.3, manaRegen: MANA.regen + 8, manaHit: 5 };
    for (const id of ids) {
      const w = MAINS[id].weapon;
      const u = manaFlow(id, bare, 1, BASIC_PER_SEC[w]).uptime;
      expect(u, id).toBeGreaterThan(0.35);
      expect(u, id).toBeLessThan(0.7);
      expect(manaFlow(id, geared, 1.3, BASIC_PER_SEC[w]).uptime, id).toBeGreaterThan(0.95);
      expect(mainGain(id, geared).gain).toBeGreaterThan(mainGain(id, bare).gain);
    }
  });

  it('장비의 마나가 능력치와 전투력에 더해진다', () => {
    const ring = { uid: 'r', base: 'rune_ring', rarity: 2 as const, tier: 6, plus: 0, affixes: [{ stat: 'manaHit' as const, value: 1 }, { stat: 'mana' as const, value: 5 }] };
    const st = computeStats(10, [ring]);
    expect(st.manaRegen).toBe(MANA.regen + itemStats(ring).manaRegen!);
    expect(st.manaHit).toBe(1);
    expect(st.maxMana).toBe(baseMana(10) + 5);
    expect(powerOf(st)).toBeGreaterThan(powerOf(computeStats(10, [{ ...ring, affixes: [] }])));
  });

  it('모든 반지는 마나 회복, 모든 지팡이는 최대 마나가 있다', () => {
    for (const b of ITEM_BASES) {
      if (b.slot === 'ring') expect(b.stats.manaRegen, b.id).toBeGreaterThan(0);
      if (b.weapon === 'staff') expect(b.stats.mana, b.id).toBeGreaterThan(0);
    }
  });

  it('마나 옵션은 나오되 기존 옵션을 밀어내지 않는다', () => {
    const rng = seededRng(3);
    const n: Record<string, number> = {};
    let total = 0;
    for (let i = 0; i < 4000; i++) {
      const it = makeItem(6, rng, { rarity: 3 });
      expect(new Set(it.affixes.map((a) => a.stat)).size).toBe(it.affixes.length);
      for (const a of it.affixes) { n[a.stat] = (n[a.stat] ?? 0) + 1; total++; }
    }
    const mana = (['mana', 'manaRegen', 'manaHit', 'manaKill'] as const).reduce((s, k) => s + n[k], 0) / total;
    // 부위마다 목록이 달라 반지 · 투구에 몰리고, 무기 · 장갑 · 갑옷 · 장신구에도 하나씩 있다
    expect(mana).toBeGreaterThan(0.12);
    expect(mana).toBeLessThan(0.35);
    expect(Object.keys(n)).toHaveLength(Object.keys(AFFIXES).length);
  });
});

describe('등록 · 저장', () => {
  it('열리지 않았거나 다른 무기의 기술은 평타로 친다', () => {
    expect(activeMain({}, 'sword', 50)).toBeNull();
    expect(activeMain({ sword: 'wave' }, 'sword', 5)).toBeNull();
    expect(activeMain({ sword: 'wave' }, 'sword', 6)).toBe('wave');
    expect(activeMain({ sword: 'slam' }, 'sword', 50)).toBeNull();
  });

  it('이상한 값은 버린다', () => {
    expect(sanitizeMains({ sword: 'slam', axe: 'whirl', staff: 3, x: 'spin' })).toEqual({ axe: 'whirl' });
    expect(sanitizeMains(null)).toEqual({});
    expect(sanitizeTechs({ main: { staff: 'chain' }, pick: {} }).main).toEqual({ staff: 'chain' });
  });

  it('예전 저장은 평타로 이어지고 안내를 한 번 받는다', () => {
    const old = JSON.parse(JSON.stringify(newSave())) as Record<string, unknown>;
    old.rules = 4;
    old.migrated = '';
    Object.assign(old.techs as object, { pick: { sword: 'lunge' }, sig: true, sigUlt: undefined });
    delete (old.techs as Record<string, unknown>).main;
    const d = normalizeSave(old)!;
    expect(d.rules).toBe(RULES_VERSION);
    expect(d.techs.main).toEqual({});
    expect(d.techs.sigUlt).toBe(true); // 보스 고유 기술을 쓰던 저장은 그 궁극기로
    expect('pick' in d.techs).toBe(false);
    expect(d.migrated).toContain('주력 기술');
    d.migrated = '';
    expect(normalizeSave(JSON.parse(JSON.stringify(d)))!.migrated).toBe('');
  });

  it('궁극 연마는 단계마다 12%', () => {
    expect(skillEffects({ spin_power: 5 }).ultPct).toBeCloseTo(0.6);
  });
});
