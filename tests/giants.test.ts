import { describe, expect, it } from 'vitest';
import { GIANT, GIANT_DEFS, GIANTS, HEART_COST } from '../src/data/giants';
import { BASE_BY_ID } from '../src/data/items';
import { MAPS, SOLID } from '../src/data/maps';
import { POWERS } from '../src/data/powers';
import { newSave, normalizeSave } from '../src/state/save';
import { dayIndex, DAY_MS, phaseAt } from '../src/systems/daytime';
import { GIANT_REGIONS, giantGear, giantReward, giantState, tradeHearts, WAKE_AFTER_MS } from '../src/systems/giants';
import { TITLES } from '../src/systems/titles';
import { makeItem, seededRng } from '../src/systems/loot';

/** 하루를 5초씩 훑는다 */
const day = Array.from({ length: DAY_MS / 5000 }, (_, i) => i * 5000 + 1);

describe('거인', () => {
  it('아침 2분 뒤에 깨어 낮 · 노을에 걷고, 밤과 새벽에는 잔다', () => {
    let start = -1;
    for (const c of day) {
      const { phase } = phaseAt(c);
      if (phase === 'day' && start < 0) start = c;
      const st = giantState(c, undefined);
      if (phase === 'night' || phase === 'dawn') expect(st, `${c}`).toBe('asleep');
      if (phase === 'dusk') expect(st).toBe('awake');
      if (phase === 'day' && Math.abs(c - start - WAKE_AFTER_MS) > 6000) expect(st, `${c}`).toBe(c - start > WAKE_AFTER_MS ? 'awake' : 'asleep');
    }
    expect(day.filter((c) => giantState(c, undefined) === 'awake').length / day.length).toBeGreaterThan(0.4);
  });

  it('하루에 한 번만: 잡은 날에는 없고 다음 날 다시 일어난다', () => {
    const c = day.find((x) => giantState(x, undefined) === 'awake')!;
    expect(giantState(c, dayIndex(c))).toBe('gone');
    expect(giantState(c + DAY_MS, dayIndex(c))).toBe('awake');
  });

  it('첫 처치에는 거인 장비가 반드시, 그다음부터는 넷에 하나. 심장석은 늘 하나', () => {
    const rng = seededRng(3);
    const ids = giantGear('field').map((b) => b.id);
    expect(ids).toHaveLength(2);
    for (let i = 0; i < 50; i++) {
      const r = giantReward('field', [ids[0]], true, rng);
      expect(r.hearts).toBe(1);
      expect(r.item!.base).toBe(ids[1]);
      expect(r.item!.rarity).toBeGreaterThanOrEqual(2);
    }
    const n = 4000;
    const hit = Array.from({ length: n }, () => giantReward('field', ids, false, rng).item).filter(Boolean).length;
    expect(hit / n).toBeCloseTo(0.25, 1);
  });

  it('심장석 교환: 모자라면 안 되고, 되면 값을 치른다. 다른 장비는 못 만든다', () => {
    const s = { hearts: HEART_COST - 1, giants: { field: 3 } };
    const id = giantGear('field')[0].id;
    expect(tradeHearts(s, id, seededRng(1))).toBeNull();
    s.hearts = HEART_COST;
    expect(tradeHearts(s, 'iron_sword', seededRng(1))).toBeNull();
    expect(tradeHearts(s, id, seededRng(1))!.base).toBe(id);
    expect(s.hearts).toBe(0);
    // 잡아 보지 않은 거인의 장비는 심장석이 있어도 못 만든다
    s.hearts = HEART_COST;
    expect(tradeHearts(s, giantGear('volcano')[0].id, seededRng(1))).toBeNull();
    expect(s.hearts).toBe(HEART_COST);
  });

  it('거인 장비의 효과는 보통 전설에 붙지 않는다', () => {
    const only = POWERS.filter((p) => p.only).map((p) => p.id);
    const rng = seededRng(5);
    for (let i = 0; i < 2000; i++) {
      const it = makeItem(6, rng, { rarity: 3 });
      if (!BASE_BY_ID[it.base].region) expect(only).not.toContain(it.power);
    }
  });

  it('다섯 지역에 하나씩, 지역마다 장비 둘 · 도감 · 칭호가 있다', () => {
    expect(GIANT_REGIONS).toHaveLength(5);
    expect(new Set(GIANT_DEFS.map((d) => d.kind)).size).toBe(5);
    for (const r of GIANT_REGIONS) {
      const gear = giantGear(r);
      expect(gear, r).toHaveLength(2);
      for (const g of gear) {
        expect(g.tier).toBeGreaterThanOrEqual(GIANTS[r]!.tier - 1);
        expect(POWERS.find((p) => p.id === g.power)?.only, g.id).toBe(true);
      }
    }
    const lv = GIANT_DEFS.map((d) => d.level);
    expect(lv).toEqual([...lv].sort((a, b) => a - b));
    const s = newSave();
    for (const d of GIANT_DEFS) expect(TITLES.some((t) => t.id !== 'giants' && t.ok({ ...s, codex: { ...s.codex, kills: { [d.kind]: 1 } } } as never)), d.kind).toBe(true);
  });

  it('싸움터 가운데는 비어 있다: 걸어 다니는 안쪽에 막힌 칸이 없다', () => {
    for (const r of GIANT_REGIONS) {
      const d = GIANTS[r]!;
      const m = MAPS[r];
      const bad: string[] = [];
      m.rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (Math.hypot(x - d.x, y - d.y) <= d.roam && (SOLID.has(ch) || m.exits[ch])) bad.push(`${ch}${x},${y}`);
      }));
      expect(bad, r).toEqual([]);
      expect(d.leash).toBeGreaterThan(d.roam + GIANT.sweep.reach / 16);
    }
  });

  it('저장: 잡은 날과 심장석이 남고, 예전 저장도 열린다', () => {
    const s = newSave();
    s.giants.field = 4;
    s.hearts = 2;
    s.met = ['giant', 'nobody'];
    const back = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect([back.giants.field, back.hearts, back.met]).toEqual([4, 2, ['giant']]);
    const { giants: _g, hearts: _h, ...old } = JSON.parse(JSON.stringify(s));
    expect([normalizeSave(old)!.giants, normalizeSave(old)!.hearts]).toEqual([{}, 0]);
  });
});
