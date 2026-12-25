import { describe, expect, it } from 'vitest';
import { EVO_MASTERY, evosOf, type EvoId } from '../src/data/evos';
import { isSigMain, MAINS, MAINS_OF, SIG_MAIN, type MainId } from '../src/data/mains';
import { SIG_OF_SET, SIG_STAGE } from '../src/data/techs';
import { ULTS } from '../src/data/ult';
import { currentMain, currentMainFx, run } from '../src/state/game';
import { newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { masteryKillsFor } from '../src/systems/growth';
import { activeEvo, sanitizeEvos } from '../src/systems/mainRunes';
import { sanitizeMains } from '../src/systems/mana';

const ids = Object.keys(MAINS) as MainId[];

describe('진화', () => {
  it('일반 주력 기술마다 두 갈래, 보스 기술에는 없다', () => {
    for (const id of ids) expect(evosOf(id).length, id).toBe(isSigMain(id) ? 0 : 2);
    const all = ids.flatMap((id) => evosOf(id).map((e) => e.id));
    expect(new Set(all).size).toBe(18);
  });

  it('어느 갈래든 이득이고, 둘의 차이는 1.25배를 넘지 않는다', () => {
    for (const id of ids.filter((x) => !isSigMain(x))) {
      const [a, b] = evosOf(id);
      for (const n of [0, 1]) {
        expect(Math.min(a.gain[n], b.gain[n]), id).toBeGreaterThan(1.03);
        expect(Math.max(a.gain[n], b.gain[n]), id).toBeLessThanOrEqual(1.4);
        expect(Math.max(a.gain[n], b.gain[n]) / Math.min(a.gain[n], b.gain[n]), id).toBeLessThan(1.25);
      }
    }
  });

  it('숙련이 모자라거나 다른 기술의 진화면 듣지 않는다', () => {
    expect(activeEvo({ spin: 'spin_storm' }, 'spin', EVO_MASTERY)).toBe('spin_storm');
    expect(activeEvo({ spin: 'spin_storm' }, 'spin', EVO_MASTERY - 1)).toBeNull();
    expect(activeEvo({ spin: 'wave_return' }, 'spin', 50)).toBeNull();
    expect(activeEvo({}, 'spin', 50)).toBeNull();
  });

  it('저장: 망가진 값은 버리고, 예전 저장에는 안내를 띄운다', () => {
    expect(sanitizeEvos({ spin: 'spin_blood', wave: 'spin_blood', nope: 'x', slam: 3 })).toEqual({ spin: 'spin_blood' });
    expect(sanitizeEvos(null)).toEqual({});
    const s = newSave();
    s.techs.evo = { frost: 'frost_spike' as EvoId };
    s.techs.sigMain = true;
    const again = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect([again.techs.evo, again.techs.sigMain]).toEqual([{ frost: 'frost_spike' }, true]);
    const old = JSON.parse(JSON.stringify(newSave()));
    old.rules = 8;
    delete old.techs.evo;
    delete old.techs.sigMain;
    const up = normalizeSave(old)!;
    expect(up.rules).toBe(RULES_VERSION);
    expect([up.techs.evo, up.techs.sigMain]).toEqual([{}, false]);
    expect(up.migrated).toContain('진화');
  });
});

describe('보스 무기의 주력 기술', () => {
  it('고유 기술마다 하나이고, 무기 목록과 저장된 선택에는 섞이지 않는다', () => {
    for (const d of Object.values(SIG_OF_SET)) {
      const m = MAINS[SIG_MAIN[d!.tech]];
      expect(isSigMain(m.id)).toBe(true);
      expect(m.icon).toBe(ULTS[d!.tech].icon);
    }
    expect(Object.values(MAINS_OF).flat().some(isSigMain)).toBe(false);
    expect(sanitizeMains({ sword: 'mchief' })).toEqual({});
  });

  it('그 보스를 각성 3단계에서 쓰러뜨렸고 그 무기를 들었을 때만 나간다', () => {
    const s = newSave();
    run.save = s;
    s.mastery.sword = masteryKillsFor(EVO_MASTERY);
    s.techs.main.sword = 'spin';
    s.techs.evo.spin = 'spin_storm';
    s.techs.sigMain = true;
    const wield = (base: string) => {
      s.equip.weapon = { uid: 't', base, rarity: 3, tier: 8, affixes: [], plus: 0 };
      run.version++;
    };
    wield('chief_greatblade');
    expect(currentMain()).toBe('spin');
    expect(currentMainFx().evo).toBe('spin_storm');
    s.awaken.chief.unlocked = SIG_STAGE + 1;
    expect(currentMain()).toBe('mchief');
    expect(currentMainFx().evo).toBeNull();
    wield('wyrm_fang');
    expect(currentMain()).toBe('spin');
    wield('chief_greatblade');
    s.techs.sigMain = false;
    expect(currentMain()).toBe('spin');
  });
});
