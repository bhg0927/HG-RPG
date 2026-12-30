import { describe, expect, it } from 'vitest';
import { DEEP_BODY } from '../src/config';
import { FOE_CHARS } from '../src/data/foes';
import { BASE_BY_ID } from '../src/data/items';
import { LAKE, LAKE_FIRES, lakeIce } from '../src/data/lakeMap';
import { MAPS, SOLID } from '../src/data/maps';
import { MERCS } from '../src/data/mercs';
import { PEOPLE } from '../src/data/people';
import { SET_BY_ID, SET_OF_BOSS } from '../src/data/sets';
import { VARIANTS } from '../src/data/variants';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';
import { levelGap, mobExp, openScale, VICE_LEVEL } from '../src/systems/levels';
import { activeCombos } from '../src/systems/mercs';
import { expToNext } from '../src/systems/progression';
import { questProgress, sanitizeQuests } from '../src/systems/quests';
import { pendingChapter } from '../src/systems/story';
import { BRUTE, sanitizeWinter, THIN, thinStep, VIGIL, vigilStep } from '../src/systems/winter';

const open = { dragonDefeated: true, stagDefeated: true };

describe('호수의 화톳불', () => {
  it('큰사슴을 잡아야 열리고, 앞의 불부터 차례로만 살아난다', () => {
    expect(sanitizeWinter({ lake: ['shore', 'isle'] }, open).lake).toEqual(['shore']);
    expect(sanitizeWinter({ lake: ['shore', 'angler', 'isle', 'post', 'x'] }, open).lake).toEqual(LAKE_FIRES.map((f) => f.id));
    expect(sanitizeWinter({ lake: ['shore'] }, { dragonDefeated: true }).lake).toEqual([]);
    expect(sanitizeWinter({}, open).lake).toEqual([]);
  });
  it('저장 코드로 옮겨도 그대로다', () => {
    const s = newSave();
    Object.assign(s.flags, open, { viceDefeated: true });
    s.winter.lake = ['shore', 'angler'];
    const t = importCode(exportCode(s))!;
    expect([t.winter.lake, t.flags.viceDefeated]).toEqual([['shore', 'angler'], true]);
  });
  it('곰이 짓밟는 동안 불길이 줄고, 곁에 있어도 자라지 않는다', () => {
    expect(vigilStep(0.5, BRUTE.burnMs / 10, 10, false, { brute: true }).heat).toBeCloseTo(0.4);
    expect(vigilStep(0, 1000, 10, false, { brute: true }).heat).toBe(0);
    expect(vigilStep(0.5, 1000, VIGIL.lose + 1, false, { brute: true }).lost).toBe(true);
  });
  it('살얼음은 오래 서 있으면 깨지고, 구르거나 벗어나면 가라앉는다', () => {
    expect(thinStep(0, THIN.breakMs - 1, true, false).broke).toBe(false);
    expect(thinStep(THIN.breakMs - 10, 10, true, false)).toEqual({ on: 0, broke: true });
    expect(thinStep(500, 100, true, true).on).toBeLessThan(500);
    expect(thinStep(100, THIN.healMs, false, false)).toEqual({ on: 0, broke: false });
  });
  it('화톳불과 사람 둘레에는 살얼음이 없다', () => {
    LAKE.light(MAPS.lake, LAKE_FIRES.map((f) => f.id));
    for (const f of [...LAKE_FIRES, ...PEOPLE.filter((p) => p.map === 'lake')]) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) expect(lakeIce(f.x + x, f.y + y), f.id).not.toBe(2);
    LAKE.light(MAPS.lake, []);
  });
});

describe('레벨', () => {
  it('고개 · 호수에서 한 레벨에 잡는 수가 본편의 가장 긴 구간(61마리)을 넘지 않는다', () => {
    for (const [map, from, to] of [['pass', 48, 62], ['lake', 64, 76]] as const) {
      const o = MAPS[map].open!;
      let total = 0;
      for (let lv = from; lv < to; lv++) {
        const near = o.spawns.map((s) => ({ s, zone: o.areaAt(s.x, s.y).level })).filter((q) => Math.abs(q.zone - lv) <= 4);
        const each = near.reduce((a, { s, zone }) => a + mobExp(zone) * DEEP_BODY[s.kind]!.reward * (s.variant ? VARIANTS[s.variant].reward : 1) * openScale(zone, map).exp * levelGap(lv, zone).exp, 0) / near.length;
        const kills = expToNext(lv) / each;
        expect(kills, `${map} ${lv}`).toBeLessThan(61);
        total += kills;
      }
      expect(total, map).toBeLessThan(600);
    }
  });
});

describe('얼어붙은 부단장', () => {
  it('세트 · 장비 · 레벨', () => {
    expect(SET_OF_BOSS.vice).toBe('vice');
    for (const ids of Object.values(SET_BY_ID.vice.pieces)) for (const id of ids!) expect(BASE_BY_ID[id]).toMatchObject({ tier: 9, bossOnly: true });
    expect(VICE_LEVEL.hard).toBeGreaterThan(VICE_LEVEL.normal);
    expect(MAPS.watch.rows.join('')).toContain(';');
    expect(FOE_CHARS[';']).toBeUndefined();
    expect(SOLID.has(';')).toBe(false);
  });
  it('잡고 나면 새 장이 한 번 나온다', () => {
    const s = newSave();
    for (const k of Object.keys(s.flags) as (keyof typeof s.flags)[]) s.flags[k] = true;
    s.story.seen = ['c1', 'c2', 'c3', 'c4', 'c5', 'w1', 'w2'];
    expect(pendingChapter(s)?.id).toBe('w3');
    s.story.seen.push('w3');
    expect(pendingChapter(s)?.id).not.toBe('w3');
  });
  it('1막을 끝낸 저장에는 호수 안내가 붙고, 아닌 저장에는 붙지 않는다', () => {
    const old = (stag: boolean) => normalizeSave({ ...newSave(), rules: 21, level: 64, flags: { ...newSave().flags, dragonDefeated: true, stagDefeated: stag } })!;
    expect(old(true).migrated).toContain('얼어붙은 호수');
    expect(old(false).migrated ?? '').not.toContain('얼어붙은 호수');
  });
});

describe('창병과 의뢰', () => {
  it('창병은 큰사슴 뒤에 합류하고 조합이 있다', () => {
    expect(MERCS.lancer.unlock).toBe('stagDefeated');
    expect((['sword', 'axe', 'staff'] as const).some((w) => activeCombos(['lancer'], w).includes('opening'))).toBe(true);
  });
  it('호수의 의뢰는 호수에서 잡은 것만 센다', () => {
    const q = { id: 'q1', kind: 'kill', target: 'bear', region: 'lake', map: 'lake', need: 5, have: 0 };
    const st = { list: [q] } as unknown as Parameters<typeof questProgress>[0];
    questProgress(st, { type: 'kill', kind: 'bear', map: 'pass' } as never);
    expect(st.list[0].have).toBe(0);
    questProgress(st, { type: 'kill', kind: 'bear', map: 'lake' } as never);
    expect(st.list[0].have).toBe(1);
    expect(sanitizeQuests(undefined).list).toBeDefined();
  });
});
