import { describe, expect, it } from 'vitest';
import { BIGWOLF, DROPS, GOLEM, SKELETON } from '../src/config';
import { bossStats, zoneScale } from '../src/systems/levels';
import { BASE_BY_ID, ITEM_BASES } from '../src/data/items';
import { MAPS, SOLID } from '../src/data/maps';
import { MERCS, MERC_TRAIN_MAX } from '../src/data/mercs';
import { craftTier } from '../src/systems/crafting';
import { makeItem, rollDrop, seededRng } from '../src/systems/loot';
import { mercDamage, mercInterval, newMercState, sanitizeMercs, trainCost } from '../src/systems/mercs';
import { exportCode, importCode, newSave } from '../src/state/save';

function reachable(rows: string[], from: string) {
  const H = rows.length;
  const W = rows[0].length;
  const y0 = rows.findIndex((r) => r.includes(from));
  const start: [number, number] = [rows[y0].indexOf(from), y0];
  const seen = new Set<string>([start.join(',')]);
  const stack = [start];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || SOLID.has(rows[ny][nx]) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      stack.push([nx, ny]);
    }
  }
  return seen;
}
const count = (rows: string[], ch: string) => rows.join('').split(ch).length - 1;

describe('버려진 광산 · 채석장', () => {
  it('광산 입구에서 모든 빈 칸에 갈 수 있다', () => {
    const rows = MAPS.mine.rows;
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    const seen = reachable(rows, 'a');
    rows.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (!SOLID.has(ch)) expect(seen.has(`${x},${y}`), `${ch} ${x},${y}`).toBe(true);
      }),
    );
    expect(MAPS.mine.open!.spawns.filter((s) => s.kind === 'skeleton').length).toBeGreaterThanOrEqual(10);
    expect(MAPS.mine.open!.spawns.filter((s) => s.kind === 'kobold').length).toBeGreaterThanOrEqual(6);
    expect(count(rows, 'x')).toBeGreaterThanOrEqual(8);
  });

  it('채석장에 골렘이 하나 있고 입구에서 닿는다', () => {
    const rows = MAPS.quarry.rows;
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    expect(count(rows, 'L')).toBe(1);
    const seen = reachable(rows, 'a');
    const y = rows.findIndex((r) => r.includes('L'));
    expect(seen.has(`${rows[y].indexOf('L')},${y}`)).toBe(true);
  });

  it('숲에서 광산으로 가는 길은 거대 늑대를 잡아야 열린다', () => {
    expect(MAPS.forest.exits.U).toMatchObject({ to: 'mine', requires: 'wolfDefeated' });
    expect(MAPS.mine.exits['>'].to).toBe('quarry');
    expect(MAPS.mine.tier).toBe(6);
  });

  it('6단계 몬스터가 5단계보다 세다', () => {
    expect(zoneScale('mine').hp).toBeGreaterThan(zoneScale('den').hp);
    expect(zoneScale('mine').atk).toBeGreaterThan(zoneScale('den').atk);
  });

  it('골렘이 거대 늑대보다 튼튼하고 약점 노출이 의미가 있다', () => {
    expect(bossStats(GOLEM.stats, 'quarry').hp).toBeGreaterThan(bossStats(BIGWOLF.stats, 'den').hp);
    expect(GOLEM.expose.damageMult).toBeGreaterThan(1);
    expect(SKELETON.reviveHp).toBeGreaterThan(0);
    expect(SKELETON.reviveHp).toBeLessThan(1);
  });
});

describe('전리품', () => {
  it('해골은 뼛조각, 골렘은 많은 재료와 좋은 장비를 준다', () => {
    const rnd = seededRng(5);
    let bones = 0;
    for (let i = 0; i < 400; i++) bones += rollDrop(DROPS.skeleton, 6, rnd).materials.bone ?? 0;
    expect(bones).toBeGreaterThan(120);
    const g = rollDrop(DROPS.golem, 6, rnd);
    expect(g.items.length).toBeGreaterThan(0);
    expect(g.items.every((it) => it.rarity >= 2)).toBe(true);
    expect(g.materials.bone ?? 0).toBeGreaterThanOrEqual(4);
  });

  it('6단계 장비가 있고, 보스 전용은 일반 드롭에 안 나온다', () => {
    const t6 = ITEM_BASES.filter((b) => b.tier === 6);
    expect(t6.some((b) => b.slot === 'weapon' && b.weapon === 'axe')).toBe(true);
    expect(t6.some((b) => b.slot === 'armor')).toBe(true);
    const rnd = seededRng(9);
    for (let i = 0; i < 200; i++) expect(BASE_BY_ID[makeItem(6, rnd).base].bossOnly).toBeFalsy();
  });

  it('골렘을 잡으면 제작 단계가 오른다', () => {
    expect(craftTier(true, 0, true, true)).toBe(craftTier(true, 0, true) + 1);
    expect(craftTier(true, 40, true, true)).toBe(8);
  });
});

describe('용병', () => {
  it('피해는 플레이어 공격력과 훈련에 비례한다', () => {
    expect(mercDamage(100, 'archer', 0)).toBe(Math.round(100 * MERCS.archer.power));
    expect(mercDamage(100, 'archer', 10)).toBeGreaterThan(mercDamage(100, 'archer', 0));
    expect(mercDamage(200, 'warden', 5)).toBeGreaterThan(mercDamage(100, 'warden', 5));
    expect(mercDamage(100, 'archer', 999)).toBe(mercDamage(100, 'archer', MERC_TRAIN_MAX));
    expect(mercDamage(0, 'archer', 0)).toBe(1);
  });

  it('훈련할수록 빨라지지만 30%까지만', () => {
    expect(mercInterval('archer', 5)).toBeLessThan(mercInterval('archer', 0));
    expect(mercInterval('archer', MERC_TRAIN_MAX)).toBeGreaterThanOrEqual(Math.round(MERCS.archer.interval * 0.7));
  });

  it('훈련 비용이 점점 오른다', () => {
    expect(trainCost(5).gold).toBeGreaterThan(trainCost(0).gold);
    expect(trainCost(10).materials.bone!).toBeGreaterThan(trainCost(0).materials.bone!);
  });

  it('이상한 저장 값을 정리한다', () => {
    expect(sanitizeMercs(null)).toEqual(newMercState());
    const m = sanitizeMercs({ owned: ['archer', 'archer', 'dragon'], active: 'warden', train: { archer: 99.7, warden: 3 } });
    expect(m.owned).toEqual(['archer']);
    expect(m.party).toEqual([]);
    expect(m.train).toEqual({ archer: MERC_TRAIN_MAX });
  });

  it('저장 코드로 용병·광산 기록이 그대로 옮겨진다', () => {
    const s = newSave();
    s.flags.golemDefeated = true;
    s.flags.mineVisited = true;
    s.mercs = { owned: ['archer', 'warden'], party: ['warden'], train: { archer: 4, warden: 2 }, gear: {} };
    s.materials.bone = 7;
    const back = importCode(exportCode(s))!;
    expect(back.flags.golemDefeated).toBe(true);
    expect(back.mercs).toEqual(s.mercs);
    expect(back.materials.bone).toBe(7);
  });
});
