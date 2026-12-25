import { describe, expect, it } from 'vitest';
import { canLearn, fitRanks, keystoneOf, learn, sanitizeRanks, skillEffects } from '../src/systems/skills';
import { SKILLS } from '../src/data/skills';
import { addEmberExp, emberBonus, emberBreaks, emberExpFor, emberLeft, invest, newEmber, sanitizeEmber } from '../src/systems/ember';
import { canMerge, gemName, merge, parseGem, rollGem, sanitizeGemBag, socketCount } from '../src/systems/gems';
import { itemStats } from '../src/systems/items';
import { makeItem, PITY_MAX, rollDrop, seededRng } from '../src/systems/loot';
import { buildFx, setBonus, setCounts, statBonus } from '../src/systems/build';
import { SETS, SET_OF_BASE } from '../src/data/sets';
import { BASE_BY_ID, EXTRA_SLOTS, SLOTS, type Item } from '../src/data/items';
import { bestPowers, refStats } from '../src/systems/balance';
import { POWER_BY_ID, POWERS } from '../src/data/powers';
import { masteryKillsFor, masteryPerks, nextUnlock, unlockAt } from '../src/systems/growth';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';
import { computeStats } from '../src/systems/progression';

const item = (base: string, rarity: 0 | 1 | 2 | 3 = 0, extra: Partial<Item> = {}): Item => ({ uid: base.replace(/_/g, '-') + rarity, base, rarity, tier: 1, affixes: [], plus: 0, ...extra });

/** 핵심 특성 직전까지 찍은 상태 */
function readyRanks() {
  return { sharp: 3, precision: 2, finisher: 2, spin_power: 1, spin_fast: 2, spin_wide: 1, vigor: 3, guard: 2, lifesteal: 1 };
}

describe('스킬 트리 개편', () => {
  it('전부 찍으려면 레벨 40 포인트(39)보다 훨씬 많이 필요하다 → 골라야 한다', () => {
    const total = SKILLS.filter((s) => !s.keystone).reduce((a, s) => a + s.max, 0) + 3;
    expect(total).toBeGreaterThan(39 + 15);
  });

  it('핵심 특성은 레벨 20부터, 갈래마다 하나만', () => {
    const r = readyRanks();
    expect(canLearn(19, r, 'ks_executioner').ok).toBe(false);
    expect(canLearn(25, r, 'ks_executioner').ok).toBe(true);
    const r2 = learn(25, r, 'ks_executioner');
    expect(keystoneOf(r2, 0)).toBe('ks_executioner');
    expect(canLearn(25, r2, 'ks_tempest')).toEqual({ ok: false, reason: '이미 다른 특성 선택' });
    // 다른 갈래는 따로
    expect(canLearn(25, r2, 'ks_flow').ok).toBe(true);
  });

  it('특성 효과', () => {
    expect(skillEffects({ ks_tempest: 1 }).aspdPct).toBe(0.2);
    expect(skillEffects({ ks_bulwark: 1 }).dmgTaken).toBe(0.12);
    expect(skillEffects({ ks_dancer: 1 }).dodgeStrike).toBe(true);
    expect(skillEffects({ ks_vortex: 1 }).pull).toBe(true);
    const base = computeStats(30, []);
    expect(computeStats(30, [], { ks_tempest: 1 }).attackSpeed).toBeCloseTo(base.attackSpeed + 0.2);
  });

  it('저장된 특성이 한 갈래에 둘이면 하나만 남긴다, 포인트 초과면 전부 돌려준다', () => {
    expect(sanitizeRanks({ ks_executioner: 1, ks_tempest: 1 })).toEqual({ ks_executioner: 1 });
    expect(fitRanks(3, { sharp: 5 })).toEqual({});
    expect(fitRanks(10, { sharp: 5 })).toEqual({ sharp: 5 });
  });
});

describe('전설 고유 효과', () => {
  it('일곱 칸을 가장 세게 맞춰도 초당 피해는 효과 없을 때의 1.6배 이하, 새 네 칸은 1.2배 이하', () => {
    const st = refStats({ level: 60, gearTier: 8, rarity: 3, plus: 10, masteryLv: 50, codexAtkPct: 0.07, gem: 5, bossGear: true });
    for (const targets of [1, 4]) {
      expect(bestPowers(st, SLOTS, { targets }).gain).toBeLessThan(1.6);
      expect(bestPowers(st, EXTRA_SLOTS, { targets }).gain).toBeLessThan(1.2);
    }
  });

  it('전설에는 부위에 맞는 고유 효과가 반드시 붙는다', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 60; i++) {
      const it = makeItem(6, rng, { rarity: 3, slot: SLOTS[i % SLOTS.length] });
      expect(it.power).toBeDefined();
      expect(POWER_BY_ID[it.power!].slot).toBe(BASE_BY_ID[it.base].slot);
    }
    expect(makeItem(6, rng, { rarity: 2 }).power).toBeUndefined();
  });

  it('부위마다 고유 효과가 있다 (기존 부위 5개 이상, 새 부위 3개 이상)', () => {
    for (const slot of EXTRA_SLOTS) expect(POWERS.filter((p) => p.slot === slot).length).toBeGreaterThanOrEqual(3);
    for (const slot of ['weapon', 'armor', 'accessory'] as const) expect(POWERS.filter((p) => p.slot === slot).length).toBeGreaterThanOrEqual(5);
  });

  it('예전 저장의 전설에도 고유 효과가 붙고, 매번 같은 효과다', () => {
    const raw = { ...newSave(), inventory: [item('iron_sword', 3)] };
    const a = normalizeSave(JSON.parse(JSON.stringify(raw)))!;
    const b = normalizeSave(JSON.parse(JSON.stringify(raw)))!;
    expect(a.inventory[0].power).toBeDefined();
    expect(a.inventory[0].power).toBe(b.inventory[0].power);
    // 효과가 생기기 전에 얻은 새 부위 전설도
    const ring = normalizeSave(JSON.parse(JSON.stringify({ ...newSave(), inventory: [item('drakefire_ring', 3)] })))!.inventory[0];
    expect(POWER_BY_ID[ring.power!].slot).toBe('ring');
  });

  it('효과 모으기: 같은 효과는 한 번, 받는 피해 감소는 곱해진다', () => {
    const fx = buildFx([item('iron_sword', 3, { power: 'chain' }), item('leather_armor', 3, { power: 'aegis' })], newEmber(), 0.12);
    expect([...fx.powers].sort()).toEqual(['aegis', 'chain']);
    expect(fx.takenMult).toBeCloseTo(0.88);
  });
});

describe('전설 확정 (천장)', () => {
  it(`전설 없이 ${PITY_MAX}개가 쌓이면 다음 장비는 전설`, () => {
    const table = { exp: 1, gold: [1, 1] as [number, number], itemChance: 1, potionChance: 0 };
    const rng = seededRng(3);
    for (let i = 0; i < 20; i++) expect(rollDrop(table, 3, rng, { pity: PITY_MAX }).items[0].rarity).toBe(3);
  });

  it('행운이 높을수록 전설이 더 자주', () => {
    const table = { exp: 1, gold: [1, 1] as [number, number], itemChance: 1, potionChance: 0 };
    const count = (luck: number) => {
      const rng = seededRng(11);
      let n = 0;
      for (let i = 0; i < 12000; i++) if (rollDrop(table, 3, rng, { luck }).items[0].rarity === 3) n++;
      return n;
    };
    expect(count(3)).toBeGreaterThan(count(1) * 2);
  });
});

describe('보석', () => {
  it('홈 수: 희귀 1, 전설 2, 그 아래 0', () => {
    expect(socketCount(item('iron_sword', 1))).toBe(0);
    expect(socketCount(item('iron_sword', 2))).toBe(1);
    expect(socketCount(item('iron_sword', 3))).toBe(2);
  });

  it('박은 보석이 능력치에 더해진다', () => {
    const plain = itemStats(item('iron_sword', 3));
    const gemmed = itemStats(item('iron_sword', 3, { gems: ['ruby5', 'sapphire2'] }));
    expect(gemmed.atk! - plain.atk!).toBe(12);
    expect((gemmed.crit ?? 0) - (plain.crit ?? 0)).toBe(2);
  });

  it('3개 → 한 등급 위 1개, 5등급은 더 못 합친다', () => {
    const bag: Record<string, number> = { ruby1: 7 };
    expect(canMerge(bag, 'ruby1', 1000)).toBe(true);
    expect(canMerge(bag, 'ruby1', 0)).toBe(false);
    expect(merge(bag, 'ruby1')).toBe('ruby2');
    expect(bag).toEqual({ ruby1: 4, ruby2: 1 });
    expect(merge({ ruby5: 3 }, 'ruby5')).toBeNull();
    expect(gemName('ruby5')).toBe('왕실의 루비');
    expect(parseGem('bogus3')).toBeNull();
  });

  it('보스는 반드시, 보통 몬스터는 가끔 떨어뜨린다', () => {
    const rng = seededRng(5);
    let boss = 0;
    let normal = 0;
    for (let i = 0; i < 2000; i++) {
      if (rollGem(5, 'boss', rng)) boss++;
      if (rollGem(5, 'normal', rng)) normal++;
    }
    expect(boss).toBe(2000);
    expect(normal).toBeGreaterThan(10);
    expect(normal).toBeLessThan(120);
  });

  it('저장: 이상한 값은 버리고, 홈보다 많은 보석은 잘라낸다', () => {
    expect(sanitizeGemBag({ ruby2: 3, x9: 2, topaz6: 1, emerald1: -1 })).toEqual({ ruby2: 3 });
    const raw = { ...newSave(), inventory: [item('iron_sword', 2, { gems: ['ruby1', 'ruby2', 'ruby3'] })] };
    expect(normalizeSave(JSON.parse(JSON.stringify(raw)))!.inventory[0].gems).toEqual(['ruby1']);
  });
});

describe('보스 세트', () => {
  it('세트마다 세 부위가 있고, 조각은 모두 보스 전용 아이템', () => {
    for (const s of SETS) {
      expect(Object.keys(s.pieces).sort()).toEqual(['accessory', 'armor', 'weapon']);
      for (const [slot, ids] of Object.entries(s.pieces)) {
        for (const id of ids!) {
          expect(BASE_BY_ID[id], id).toBeDefined();
          expect(BASE_BY_ID[id].slot).toBe(slot);
          expect(BASE_BY_ID[id].bossOnly).toBe(true);
        }
      }
    }
  });

  it('2세트·3세트 효과가 켜진다', () => {
    const two = [item('golem_fist'), item('golem_plate')];
    expect(setCounts(two)).toEqual({ golem: 2 });
    expect(setBonus(two).defAdd).toBe(15);
    expect(setBonus(two).dmgTaken).toBeUndefined();
    const three = [...two, item('golem_heart')];
    expect(setBonus(three).dmgTaken).toBe(0.18);
    expect(statBonus({ atkPct: 0, hpPct: 0 }, three, newEmber()).hpPct).toBeCloseTo(0.2);
    expect(buildFx(three, newEmber()).takenMult).toBeCloseTo(0.82);
    expect(SET_OF_BASE.heartstone_blade).toBe('golem');
  });
});

describe('잔불 각인', () => {
  it('경험치가 쌓이면 포인트, 필요 경험치는 조금씩 오른다', () => {
    const e = newEmber();
    expect(addEmberExp(e, emberExpFor(0) - 1)).toBe(0);
    expect(addEmberExp(e, 1)).toBe(1);
    expect(emberExpFor(1)).toBeGreaterThan(emberExpFor(0));
    expect(emberLeft(e)).toBe(1);
  });

  it('10점마다 돌파 (주는 피해 +3%)', () => {
    const e = newEmber();
    e.earned = 25;
    let broke = 0;
    for (let i = 0; i < 25; i++) if (invest(e, i % 2 ? 'might' : 'vital').broke) broke++;
    expect(broke).toBe(2);
    expect(emberBreaks(e)).toBe(2);
    expect(emberBonus(e).dmgPct).toBeCloseTo(0.06);
    expect(invest(e, 'might').ok).toBe(false); // 포인트 없음
  });

  it('저장 검증: 얻은 것보다 많이 쓴 값은 잘린다', () => {
    const e = sanitizeEmber({ exp: 10, earned: 3, spent: { might: 5, vital: 2 } });
    expect(e.spent).toEqual({ might: 3 });
  });

  it('만렙 저장의 각인이 저장 코드에 남는다', () => {
    const s = newSave();
    s.level = 40;
    s.ember = { exp: 100, earned: 4, spent: { keen: 2 } };
    s.gems = { topaz3: 2 };
    s.pity = 17;
    expect(importCode(exportCode(s))).toEqual(s);
  });
});

describe('숙련 해금', () => {
  it('5 · 15 · 30 · 40 · 50 에 새 동작', () => {
    expect(masteryPerks(4)).toEqual({ combo: false, skill: false, cap: false });
    expect(masteryPerks(15)).toEqual({ combo: true, skill: true, cap: false });
    expect(unlockAt('sword', 5)?.name).toBe('4연격');
    expect(unlockAt('sword', 6)).toBeNull();
    expect(nextUnlock('axe', 15)?.lv).toBe(30);
    expect(nextUnlock('staff', 30)?.lv).toBe(40);
    expect(nextUnlock('staff', 50)).toBeNull();
    expect(masteryKillsFor(5)).toBe(180);
  });
});
