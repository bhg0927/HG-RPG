import { describe, expect, it } from 'vitest';
import { MAINS, type MainId } from '../src/data/mains';
import { RUNE_GROUP_IDS, groupOf, RUNE_GROUPS, RUNE_TYPES, RUNES, type RuneType } from '../src/data/techs';
import { LEGENDS, RESO_IDS, RESOS } from '../src/data/runeBonds';
import { evosOf } from '../src/data/evos';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { buildGain, comboPower, runeRatio, refStats, type RefPlayer } from '../src/systems/balance';
import {
  equipMainRune, farBonus, GIFT_RUNES, giftReady, mainRange, mainRuneFx, mainRunes, mainSlots, misfit, NO_RUNES, type RuneOwner, resosOf, sanitizeMainRunes, unequipMainRune, upgradeMainRunes, withRune,
} from '../src/systems/mainRunes';
import { MANA } from '../src/systems/mana';
import { computeStats } from '../src/systems/progression';
import { mergeRune, newTechState, parseRune } from '../src/systems/techs';

const ids = Object.keys(MAINS) as MainId[];
const fits = (id: MainId) => RUNE_TYPES.filter((t) => !misfit(t, id));

describe('주력 룬 끼우기', () => {
  it('칸은 레벨 5 · 15 · 30', () => {
    expect([4, 5, 15, 30, 60].map(mainSlots)).toEqual([0, 1, 2, 3, 3]);
  });

  it('가방에서 빠지지 않아 여러 기술에 함께 끼운다', () => {
    const st = newTechState();
    st.bag = { haste1: 1 };
    expect(equipMainRune(st, 'spin', 'haste1', 4)).toBe(false);
    expect(equipMainRune(st, 'spin', 'haste1', 5)).toBe(true);
    expect(equipMainRune(st, 'wave', 'haste1', 5)).toBe(true);
    expect(st.bag.haste1).toBe(1);
    expect(mainRunes(st, 'spin', 5)).toEqual(['haste1']);
    unequipMainRune(st, 'spin', 0, 5);
    expect(mainRunes(st, 'spin', 5)).toEqual([null]);
    expect(mainRunes(st, 'wave', 5)).toEqual(['haste1']);
    expect(equipMainRune(st, 'spin', 'might1', 60)).toBe(false); // 없는 룬
  });

  it('같은 묶음은 그 자리를 바꾸고, 가득 차면 못 끼운다', () => {
    expect(withRune(['ember1', null, null], 'spin', 'frost1')).toEqual(['frost1', null, null]);
    expect(withRune(['might1', 'after1', null], 'spin', 'haste2')).toEqual(['haste2', 'after1', null]);
    expect(withRune(['might1', 'after1', 'wide1'], 'spin', 'frost1')).toBeNull();
  });

  it('모양에 안 맞는 룬은 이유와 함께 막는다', () => {
    expect(misfit('multi', 'slam')).toContain('날아가는');
    expect(misfit('multi', 'wave')).toBeNull();
    expect(misfit('focus', 'wave')).not.toBeNull();
    for (const id of ids) {
      expect(misfit('flow', id)).not.toBeNull();
      expect(misfit('siphon', id)).not.toBeNull();
      expect(fits(id).length, id).toBeGreaterThanOrEqual(8);
    }
  });

  it('특수 칸에 끼운 룬도 주력에 쓸 수 있고, 합쳐서 사라지면 새 등급으로 바뀐다', () => {
    const st = newTechState();
    st.runes = ['might1', null];
    expect(equipMainRune(st, 'spin', 'might1', 30)).toBe(true);
    st.bag = { after1: 3 };
    equipMainRune(st, 'spin', 'after1', 30);
    mergeRune(st.bag, 'after1', 9999);
    upgradeMainRunes(st, 'after1', 'after2');
    expect(mainRunes(st, 'spin', 30)).toEqual(['might1', 'after2', null]);
  });

  it('모든 룬은 묶음 하나에 들거나 궁극기 전용이다', () => {
    for (const t of RUNE_TYPES) expect(RUNE_GROUP_IDS.filter((g) => RUNE_GROUPS[g].types.includes(t)).length, t).toBe(t === 'flow' || t === 'siphon' ? 0 : 1);
  });

  it('저격은 멀수록, 마력은 마나를 더 쓰고, 경쾌 · 기세는 대기를 줄인다', () => {
    expect([10, 30, 75, 200].map((d) => farBonus(0.24, d))).toEqual([0, 0, 0.24, 0.24]);
    expect(farBonus(0.24, 52.5)).toBeCloseTo(0.12);
    expect(misfit('sniper', 'spin')).not.toBeNull();
    const fx = mainRuneFx(['mana1', 'light3', 'bleed2']);
    expect([fx.dmg, fx.cost, fx.rollMs, fx.tint, fx.tintValue]).toEqual([1.15, 1.4, 500, 'bleed', 0.34]);
    expect(mainRuneFx(['surge1']).ultMs).toBe(150);
    const seen = mainRuneFx(['charge2', 'field1', 'ward3']);
    expect([seen.charge, seen.field, seen.ward, mainRuneFx(['orbit3']).orbs]).toEqual([0.55, 0.06, 0.35, 0.12]);
    expect(misfit('field', 'spin')).not.toBeNull();
  });

  it('첫 룬은 레벨 5에 한 번', () => {
    expect(giftReady({ gift: false }, 4)).toBe(false);
    expect(giftReady({ gift: false }, 5)).toBe(true);
    expect(giftReady({ gift: true }, 60)).toBe(false);
    expect(misfit(GIFT_RUNES.sword[0], 'spin')).toBeNull();
    for (const t of GIFT_RUNES.staff) expect(misfit(t, 'fireball')).toBeNull();
  });
});

describe('공명 · 전설', () => {
  it('짝을 다 끼우면 공명이 켜지고, 둘이면 고른 것 하나만', () => {
    expect(resosOf(['ember1', 'field2', null])).toEqual(['wildfire']);
    expect(resosOf(['ember1', null, null])).toEqual([]);
    const both = ['ember1', 'field1', 'charge1'];
    expect(mainRuneFx(both).reso).toBe('wildfire');
    expect(mainRuneFx(both, null, { reso: 'wick' }).reso).toBe('wick');
    expect(mainRuneFx(['ember1', 'field1', null], null, { reso: 'wick' }).reso).toBe('wildfire');
  });

  it('공명의 짝은 서로 다른 묶음이고, 끼울 수 있는 기술이 있다', () => {
    for (const r of RESO_IDS) {
      const [a, b] = RESOS[r].pair;
      expect(groupOf(a), r).not.toBe(groupOf(b));
      expect(ids.some((id) => !misfit(a, id) && !misfit(b, id)), r).toBe(true);
    }
  });

  it('전설은 희귀와 수치가 같고, 효과는 하나만 듣는다', () => {
    for (const t of RUNE_TYPES.filter((x) => LEGENDS[x] && x !== 'multi')) {
      const { legend, heavyRange, ...rest } = mainRuneFx([`${t}4`]);
      expect(legend).toBe(t);
      expect(heavyRange).toBe(t === 'wide' ? 1.15 : 1);
      expect(rest, t).toEqual((({ legend: _l, heavyRange: _h, ...x }) => x)(mainRuneFx([`${t}3`])));
    }
    expect(mainRuneFx(['might4', 'wide4']).legend).toBe('might');
    expect(mainRuneFx(['might4', 'wide4'], null, { legend: 'wide' })).toMatchObject({ legend: 'wide', heavyRange: 1.15 });
    expect(mainRuneFx(['multi4']).count).toBe(5);
    // 방금 끼운 전설이 고른 것이 된다
    const st = { bag: { might4: 1, wide4: 1 }, runes: [null, null], mainRunes: {}, fxPick: {} } as RuneOwner;
    equipMainRune(st, 'spin', 'might4', 60);
    equipMainRune(st, 'spin', 'wide4', 60);
    expect(st.fxPick!.spin!.legend).toBe('wide');
  });
});

describe('저장', () => {
  it('이상한 배치는 버리고, 옮긴 저장은 룬을 그대로 가진다', () => {
    expect(sanitizeMainRunes({ spin: ['multi1', 'frost2', 'ember1'], nope: ['might1'], wave: 3 })).toEqual({ spin: ['frost2', null, null] });
    // 15판 앞의 배치: 겹친 묶음은 앞 칸만
    expect(sanitizeMainRunes({ wave: ['might2', 'haste2', 'multi1'] })).toEqual({ wave: ['might2', 'multi1', null] });
    const s = JSON.parse(JSON.stringify(newSave())) as Record<string, unknown>;
    s.rules = 5;
    s.migrated = '';
    (s.techs as Record<string, unknown>).bag = { might2: 4 };
    delete (s.techs as Record<string, unknown>).mainRunes;
    const d = normalizeSave(s)!;
    expect(d.rules).toBe(RULES_VERSION);
    expect(d.migrated).toContain('주력 기술에도 룬');
    expect(d.techs.bag).toEqual({ might2: 4 });
    d.techs.mainRunes.spin = ['might2', null, null];
    d.techs.gift = true;
    const again = normalizeSave(JSON.parse(JSON.stringify(d)))!;
    expect(again.techs.mainRunes).toEqual({ spin: ['might2', null, null] });
    expect(again.techs.gift).toBe(true);
  });
});

const evoIds = (id: MainId) => (evosOf(id).length ? evosOf(id).map((e) => e.id) : [null]);

describe('밸런스', () => {
  const rich = { ...computeStats(60, []), attackSpeed: 1.3, manaRegen: MANA.regen + 8, manaHit: 5 };
  const combos = (id: MainId, g: number) => {
    const f = fits(id);
    const out: string[][] = [];
    for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) for (let c = b + 1; c < f.length; c++) {
      const set = [f[a], f[b], f[c]].reduce<(string | null)[]>((s, t) => withRune(s, id, `${t}${g}`) ?? s, [null, null, null]);
      if (!set.includes(null)) out.push(set as string[]);
    }
    return out;
  };

  it('룬이 없으면 1배', () => {
    for (const id of ids) for (const n of [1, 4] as const) expect(runeRatio(id, NO_RUNES, n)).toBeCloseTo(1);
  });

  it('기술마다 가장 센 조합도 가운데 조합의 1.6배를 넘지 않고, 룬 없을 때의 2배를 넘지 않는다', () => {
    for (const id of ids) for (const n of [1, 4] as const) {
      const all = combos(id, 3).map((k) => buildGain(id, mainRuneFx(k), rich, n).gain).sort((a, b) => a - b);
      const top = all[all.length - 1];
      expect(top / all[all.length >> 1], `${id} ×${n}`).toBeLessThan(1.6);
      expect(top / buildGain(id, NO_RUNES, rich, n).gain, `${id} ×${n}`).toBeLessThan(2);
    }
  });

  it('무기마다 한 적 · 무리에서 기술 사이 차이가 1.8배를 넘지 않는다 (진화까지 한 최고 조합끼리)', () => {
    for (const w of ['sword', 'axe', 'staff'] as const) for (const n of [1, 4] as const) {
      const best = ids.filter((id) => MAINS[id].weapon === w).map((id) => Math.max(...combos(id, 3).flatMap((k) => evoIds(id).map((e) => buildGain(id, mainRuneFx(k, e), rich, n).gain))));
      expect(Math.max(...best) / Math.min(...best), `${w} ×${n}`).toBeLessThan(1.8);
    }
  });

  it('공명은 +8%, 전설까지 합쳐 +15%, 룬 없을 때의 2.2배를 넘지 않는다', () => {
    const lean = { ...computeStats(60, []), attackSpeed: 1.2, manaRegen: MANA.regen, manaHit: 1 };
    for (const st of [rich, lean]) for (const n of [1, 4] as const) for (const id of ids) {
      const none = buildGain(id, NO_RUNES, st, n).gain;
      for (const k of combos(id, 3)) {
        const fx = mainRuneFx(k);
        const plain = buildGain(id, { ...fx, reso: null }, st, n).gain;
        const name = `${id} ${k} ×${n}`;
        if (fx.reso) expect(buildGain(id, fx, st, n).gain / plain, name).toBeLessThan(1.08);
        k.forEach((r, i) => {
          if (!LEGENDS[parseRune(r)!.type]) return;
          const g = buildGain(id, mainRuneFx(k.map((x, j) => (j === i ? x.replace('3', '4') : x))), st, n).gain;
          if (g / plain >= 1.15 || g / none >= 2.2) expect.fail(`${name} ${r} 전설 ${(g / plain).toFixed(3)} ${(g / none).toFixed(2)}`);
        });
      }
    }
  });

  it('정답 룬이 없다: 한 룬이 1위 조합에 드는 기술은 열넷 중 아홉까지', () => {
    for (const n of [1, 4] as const) {
      const count: Partial<Record<string, number>> = {};
      for (const id of ids) {
        const best = combos(id, 3).map((k) => ({ k, p: comboPower(id, mainRuneFx(k), 60, rich, n) })).reduce((a, b) => (b.p > a.p ? b : a));
        for (const k of best.k) count[k] = (count[k] ?? 0) + 1;
      }
      for (const [k, c] of Object.entries(count)) expect(c, `${k} ×${n} ${JSON.stringify(count)}`).toBeLessThanOrEqual(9);
    }
  });

  it('마나가 넉넉하지 않은 보통 장비에서도 절약이 정답은 아니다', () => {
    for (const [level, gearTier, rarity, grade] of [[30, 6, 2, 2], [60, 8, 3, 3]]) {
      const st = refStats({ level, gearTier, rarity, plus: 2, masteryLv: Math.floor(level / 3), codexAtkPct: 0, gem: 0 } as RefPlayer);
      for (const n of [1, 4] as const) {
        const top = ids.map((id) => combos(id, 3).map((k) => k.map((r) => r.replace('3', String(grade)))).map((k) => ({ k, p: comboPower(id, mainRuneFx(k), level, st, n) })).reduce((a, b) => (b.p > a.p ? b : a)).k);
        expect(top.filter((k) => k.some((r) => r.startsWith('thrift'))).length, `Lv${level} ×${n}`).toBeLessThanOrEqual(7);
      }
    }
  });

  it('모든 룬이 어딘가에서는 이득이다', () => {
    const lean = { ...computeStats(20, []), attackSpeed: 1 };
    const utility: RuneType[] = ['frost', 'flow', 'siphon', 'light', 'surge', 'ward'];
    for (const t of RUNE_TYPES.filter((x) => !utility.includes(x))) {
      const best = Math.max(...ids.filter((id) => !misfit(t, id)).flatMap((id) => ([1, 4] as const).map((n) => buildGain(id, mainRuneFx([`${t}1`]), lean, n).gain / buildGain(id, NO_RUNES, lean, n).gain)));
      expect(best, RUNES[t].name).toBeGreaterThan(1.01);
    }
  });

  it('범위 룬은 근접 기술의 자동 공격 거리도 바꾼다', () => {
    expect(mainRange('spin', mainRuneFx(['focus1']))).toBeLessThan(MAINS.spin.range);
    expect(mainRange('fireball', mainRuneFx(['focus1']))).toBe(MAINS.fireball.range);
  });
});
