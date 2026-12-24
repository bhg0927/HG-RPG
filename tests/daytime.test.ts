import { HUNTERS, TRICK } from '../src/data/hunters';
import { TITLES } from '../src/systems/titles';
import { describe, expect, it } from 'vitest';
import { castOf, variantsOf } from '../src/data/foes';
import { MAPS } from '../src/data/maps';
import { TOWN_PROPS } from '../src/data/town';
import { NIGHT_FOES, VARIANTS } from '../src/data/variants';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';
import { DAY_MS, dayIndex, isOutdoor, nightHere, phaseAt, PHASES, restTo, shadeAt } from '../src/systems/daytime';
import { REGIONAL_CHANCE, rollRegional } from '../src/systems/regional';
import { REGIONAL } from '../src/systems/regional';

const MIN = 60000;
const lum = (c: number) => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);

describe('밤낮', () => {
  it('24분에 한 바퀴: 낮 12 · 노을 3 · 밤 7 · 새벽 2', () => {
    expect(DAY_MS).toBe(24 * MIN);
    expect([0, 11.9, 12, 14.9, 15, 21.9, 22, 23.9, 24].map((m) => phaseAt(m * MIN).phase)).toEqual(['day', 'day', 'dusk', 'dusk', 'night', 'night', 'dawn', 'dawn', 'day']);
    expect(PHASES).toHaveLength(4);
  });
  it('색이 끊기지 않고 이어지고, 낮에는 아무것도 덮지 않는다', () => {
    for (const map of ['town', 'field', 'forest', 'swamp', 'volcano'] as const) {
      let prev = shadeAt(0, map).color;
      expect(prev).toBe(0xffffff);
      for (let t = 0; t <= DAY_MS; t += 1000) {
        const c = shadeAt(t, map).color;
        for (const s of [16, 8, 0]) expect(Math.abs(((c >> s) & 255) - ((prev >> s) & 255)), `${map} ${t}`).toBeLessThan(8);
        prev = c;
      }
    }
  });
  it('땅속은 늘 그대로, 밝기 설정대로 밤이 밝아진다', () => {
    const night = 18 * MIN;
    for (const m of ['mine', 'dungeon', 'den', 'deep', 'peak'] as const) {
      expect(isOutdoor(m)).toBe(false);
      expect(shadeAt(night, m)).toEqual({ color: 0xffffff, dark: 0 });
      expect(nightHere(m, night)).toBe(false);
    }
    const [a, b, c] = [0, 1, 2].map((k) => lum(shadeAt(night, 'field', k).color));
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    expect(a).toBeGreaterThan(300); // 가장 어두워도 캄캄하지는 않다
  });
  it('쉬면 밝을 때는 그날 밤, 밤에는 다음 날 아침으로 간다 (뒤로 가지 않는다)', () => {
    for (let t = 5 * DAY_MS; t < 6 * DAY_MS; t += MIN / 2) {
      const r = restTo(t);
      expect(r.clock).toBeGreaterThan(t);
      expect(phaseAt(r.clock)).toMatchObject({ phase: r.to, at: 0 });
      expect(dayIndex(r.clock)).toBe(r.to === 'night' ? 5 : 6);
    }
  });
  it('밤 몬스터는 그 지역에 원래 있는 몬스터이고, 색 그림을 사냥꾼과 함께 쓴다', () => {
    for (const [m, [foe, hunter]] of Object.entries(NIGHT_FOES) as [keyof typeof MAPS, NonNullable<(typeof NIGHT_FOES)[string]>][]) {
      expect(isOutdoor(m)).toBe(true);
      const cast = castOf(MAPS[m]);
      for (const id of [foe, hunter]) {
        expect(cast.has(VARIANTS[id].base), id).toBe(true);
        expect(variantsOf(MAPS[m]).has(id)).toBe(true);
        expect(VARIANTS[id].night).toBe(true);
      }
      expect(VARIANTS[hunter].dye).toBe(foe);
      expect(VARIANTS[hunter].color).toEqual(VARIANTS[foe].color);
    }
  });
  it('사냥꾼마다 특기가 하나씩 다르고, 끝나면 숨 돌릴 틈이 있다', () => {
    const hunters = Object.values(NIGHT_FOES).map((f) => f![1]);
    expect(Object.keys(HUNTERS).sort()).toEqual([...hunters].sort());
    expect(new Set(hunters.map((h) => HUNTERS[h]!.trick)).size).toBe(hunters.length);
    expect(TRICK.everyMs[1]).toBeGreaterThan(TRICK.tiredMs);
    // 예고는 늘 0.7초를 넘고, 불 고리는 걸어 나갈 만큼 끊겨 있다
    for (const t of [TRICK.vanish, TRICK.phantoms, TRICK.curtain, TRICK.nightfire]) expect(t.windup).toBeGreaterThanOrEqual(700);
    const n = TRICK.nightfire;
    expect(((n.gap + 1) / n.count) * 2 * Math.PI * n.ring - 2 * n.dot).toBeGreaterThan(40);
    expect(TITLES.find((t) => t.id === 'hunters')!.ok({ hunted: { field: 0, forest: 1, swamp: 2, volcano: 3 } } as never)).toBe(true);
    expect(TITLES.find((t) => t.id === 'hunters')!.ok({ hunted: { field: 0 } } as never)).toBe(false);
  });
  it('단 칭호가 저장을 다시 불러와도 남는다', () => {
    const raw = { ...newSave(), hunted: { field: 0, forest: 1, swamp: 2, volcano: 3 }, title: 'hunters' };
    expect(normalizeSave(raw)!.title).toBe('hunters');
    expect(normalizeSave({ ...raw, hunted: { field: 0 } })!.title).toBe('');
  });
  it('쉴 모닥불이 요새와 네 지역에 있다', () => {
    expect(TOWN_PROPS.some((p) => p.tex === 'fire')).toBe(true);
    for (const m of ['field', 'forest', 'swamp', 'volcano'] as const) {
      const o = MAPS[m].open!;
      expect(o.places.some((c) => c.kind === 'camp' && o.props.some((p) => p.tex === 'fire' && Math.hypot(c.x - p.x, c.y - p.y) <= c.r)), m).toBe(true);
    }
  });
  it('밤에는 지역 장비 확률이 1.5배', () => {
    const all = REGIONAL.field.map((b) => b.id).slice(0, 2);
    const at = REGIONAL_CHANCE.elite * 1.2;
    expect(rollRegional('field', 'elite', all, () => at)).toBeNull();
    let first = true;
    expect(rollRegional('field', 'elite', all, () => (first ? ((first = false), at) : 0.5), 1, 1.5)).not.toBeNull();
  });
  it('시각 · 사냥 기록이 저장되고, 예전 저장은 아침에서 시작한다', () => {
    const s = newSave();
    s.clock = 123456789;
    s.hunted = { forest: 3 };
    s.stats.playMs = 9e6;
    s.restAt = 5e6;
    expect(importCode(exportCode(s))).toMatchObject({ clock: 123456789, hunted: { forest: 3 }, restAt: 5e6 });
    const old = newSave() as Partial<ReturnType<typeof newSave>>;
    delete old.clock;
    delete old.hunted;
    delete old.restAt;
    expect(importCode(exportCode(old as ReturnType<typeof newSave>))).toMatchObject({ clock: 0, hunted: {}, restAt: 0 });
  });
});
