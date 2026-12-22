import { describe, expect, it } from 'vitest';
import { DROPS } from '../src/config';
import { zoneScale } from '../src/systems/levels';
import { BASE_BY_ID, ITEM_BASES } from '../src/data/items';
import { MAPS, SOLID } from '../src/data/maps';
import { RECIPES } from '../src/data/crafting';
import { comboExpBonus, masteryBonus, masteryKillsFor, masteryLevel, powerOf } from '../src/systems/growth';
import { weaponTypeOf } from '../src/systems/items';
import { makeItem, rollDrop, seededRng } from '../src/systems/loot';
import { computeStats } from '../src/systems/progression';
import { craftTier } from '../src/systems/crafting';
import { exportCode, importCode, newSave } from '../src/state/save';

/** 도착 지점에서 걸어서 갈 수 있는 칸 */
function reachable(rows: string[], from: string) {
  const H = rows.length;
  const W = rows[0].length;
  let start: [number, number] | null = null;
  rows.forEach((r, y) => {
    const x = r.indexOf(from);
    if (x >= 0 && !start) start = [x, y];
  });
  const seen = new Set<string>();
  const stack = [start!];
  seen.add(start!.join(','));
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

describe('검은 숲 · 늑대 굴', () => {
  it('숲 입구에서 모든 빈 칸(몬스터·상자·굴 입구 포함)에 갈 수 있다', () => {
    const rows = MAPS.forest.rows;
    const seen = reachable(rows, 'a');
    rows.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (!SOLID.has(ch)) expect(seen.has(`${x},${y}`), `${ch} ${x},${y}`).toBe(true);
      }),
    );
    expect(MAPS.forest.open!.spawns.filter((s) => s.kind === 'wolf').length).toBeGreaterThanOrEqual(8);
    expect(MAPS.forest.open!.spawns.filter((s) => s.kind === 'slinger').length).toBeGreaterThanOrEqual(4);
  });

  it('늑대 굴에 보스가 하나 있고 입구에서 닿는다', () => {
    const rows = MAPS.den.rows;
    expect(rows.join('').split('A').length - 1).toBe(1);
    const seen = reachable(rows, 'a');
    const y = rows.findIndex((r) => r.includes('A'));
    expect(seen.has(`${rows[y].indexOf('A')},${y}`)).toBe(true);
  });

  it('초원에서 숲·시련의 굴로 가는 길은 족장을 잡아야 열린다', () => {
    expect(MAPS.field.exits['<'].requires).toBe('chiefDefeated');
    expect(MAPS.field.exits.Q.requires).toBe('chiefDefeated');
    expect(MAPS.field.rows.some((r) => r.includes('e'))).toBe(true);
  });

  it('지역이 깊어질수록 몬스터가 세진다', () => {
    const order = ['field', 'dungeon', 'forest', 'den', 'mine', 'quarry', 'swamp', 'lair', 'volcano', 'peak'];
    for (let i = 1; i < order.length; i++) {
      expect(zoneScale(order[i]).level).toBeGreaterThan(zoneScale(order[i - 1]).level);
      expect(zoneScale(order[i]).atk).toBeGreaterThan(zoneScale(order[i - 1]).atk);
    }
  });
});

describe('양손 도끼', () => {
  it('도끼는 같은 단계 검보다 공격력이 높다', () => {
    for (const axe of ITEM_BASES.filter((b) => b.weapon === 'axe' && !b.bossOnly)) {
      const swords = ITEM_BASES.filter((b) => b.slot === 'weapon' && !b.weapon && b.tier === axe.tier && !b.bossOnly);
      for (const sw of swords) expect(axe.stats.atk!).toBeGreaterThan(sw.stats.atk!);
    }
  });

  it('무기 종류를 정해서 만들 수 있고, 낮은 단계에서도 가장 가까운 도끼가 나온다', () => {
    const rng = seededRng(5);
    for (const tier of [1, 3, 4, 6]) {
      const it = makeItem(tier, rng, { slot: 'weapon', weapon: 'axe' });
      expect(weaponTypeOf(it)).toBe('axe');
    }
    for (let i = 0; i < 30; i++) expect(weaponTypeOf(makeItem(5, rng, { slot: 'weapon', weapon: 'sword' }))).toBe('sword');
    expect(RECIPES.find((r) => r.id === 'axe')?.weapon).toBe('axe');
  });

  it('검은 숲 단계(4)부터 도끼가 섞여 나온다', () => {
    const rng = seededRng(9);
    let axes = 0;
    for (let i = 0; i < 300; i++) if (weaponTypeOf(makeItem(4, rng, { slot: 'weapon' })) === 'axe') axes++;
    expect(axes).toBeGreaterThan(30);
    for (let i = 0; i < 100; i++) expect(BASE_BY_ID[makeItem(2, rng).base].weapon).toBeUndefined();
  });

  it('거대 늑대는 희귀 이상 보스 장비를 확정으로 준다', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 20; i++) {
      const d = rollDrop(DROPS.bigwolf, 5, rng);
      expect(d.items.length).toBe(1);
      expect(d.items[0].rarity).toBeGreaterThanOrEqual(2);
      expect(d.materials.pelt).toBeGreaterThanOrEqual(4);
    }
  });

  it('거대 늑대를 잡으면 제작 단계가 오른다', () => {
    expect(craftTier(true, 0, true)).toBe(craftTier(true, 0, false) + 1);
  });
});

describe('성장 체감', () => {
  it('전투력은 레벨·장비가 오르면 오른다', () => {
    const lv1 = powerOf(computeStats(1, []));
    const lv10 = powerOf(computeStats(10, []));
    const gear = powerOf(computeStats(10, [makeItem(5, seededRng(1), { slot: 'weapon' })]));
    expect(lv10).toBeGreaterThan(lv1);
    expect(gear).toBeGreaterThan(lv10);
    expect(lv1).toBeGreaterThan(100);
  });

  it('숙련도: 처치 수가 늘수록 레벨이 오르고 필요 수도 늘어난다', () => {
    expect(masteryLevel(0)).toBe(0);
    expect(masteryLevel(masteryKillsFor(1))).toBe(1);
    expect(masteryLevel(masteryKillsFor(5) - 1)).toBe(4);
    expect(masteryKillsFor(10) - masteryKillsFor(9)).toBeGreaterThan(masteryKillsFor(2) - masteryKillsFor(1));
    expect(masteryBonus(10).atkPct).toBeCloseTo(0.06);
    expect(masteryBonus(10).critAdd).toBeCloseTo(0.02);
  });

  it('숙련 보너스가 공격력·치명타에 반영된다', () => {
    const a = computeStats(10, [], {}, 0);
    const b = computeStats(10, [], {}, 20);
    expect(b.atk).toBeGreaterThan(a.atk);
    expect(b.crit).toBeGreaterThan(a.crit);
  });

  it('연속 처치 보너스는 늘다가 상한에서 멈춘다', () => {
    expect(comboExpBonus(1)).toBe(0);
    expect(comboExpBonus(11)).toBeCloseTo(0.2);
    expect(comboExpBonus(500)).toBe(0.6);
  });

  it('숙련도·기록은 저장 코드로 그대로 오간다', () => {
    const s = newSave();
    s.mastery = { sword: 123, axe: 45 };
    s.flags.wolfDefeated = true;
    s.stats.bestCombo = 37;
    const back = importCode(exportCode(s))!;
    expect(back.mastery).toEqual({ sword: 123, axe: 45 });
    expect(back.flags.wolfDefeated).toBe(true);
    expect(back.stats.bestCombo).toBe(37);
  });
});
