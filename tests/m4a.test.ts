import { describe, expect, it } from 'vitest';
import { DROPS, GOLEM, HYDRA, STAFF } from '../src/config';
import { bossStats, zoneScale } from '../src/systems/levels';
import { BASE_BY_ID, ITEM_BASES } from '../src/data/items';
import { MAPS, SOLID } from '../src/data/maps';
import { RECIPES } from '../src/data/crafting';
import { craftTier } from '../src/systems/crafting';
import { weaponTypeOf } from '../src/systems/items';
import { makeItem, rollDrop, seededRng } from '../src/systems/loot';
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

describe('안개 늪 · 히드라의 둥지', () => {
  it('늪 입구에서 모든 빈 칸에 갈 수 있다', () => {
    const rows = MAPS.swamp.rows;
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    const seen = reachable(rows, 'a');
    rows.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (!SOLID.has(ch)) expect(seen.has(`${x},${y}`), `${ch} ${x},${y}`).toBe(true);
      }),
    );
    expect(MAPS.swamp.open!.spawns.filter((s) => s.kind === 'toad').length).toBeGreaterThanOrEqual(10);
    expect(MAPS.swamp.open!.spawns.filter((s) => s.kind === 'witch').length).toBeGreaterThanOrEqual(5);
    expect(count(rows, '%')).toBeGreaterThanOrEqual(10);
    expect(MAPS.swamp.fog).toBe(true);
  });

  it('둥지에 히드라가 하나 있고 입구에서 닿는다', () => {
    const rows = MAPS.lair.rows;
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    expect(count(rows, 'V')).toBe(1);
    const seen = reachable(rows, 'a');
    const y = rows.findIndex((r) => r.includes('V'));
    expect(seen.has(`${rows[y].indexOf('V')},${y}`)).toBe(true);
  });

  it('초원에서 늪으로 가는 길은 골렘을 잡아야 열리고, 돌아올 자리가 있다', () => {
    expect(MAPS.field.exits.J).toMatchObject({ to: 'swamp', requires: 'golemDefeated' });
    expect(MAPS.field.rows.some((r) => r.includes('q'))).toBe(true);
    expect(MAPS.field.rows.every((r) => r.length === MAPS.field.rows[0].length)).toBe(true);
    expect(MAPS.swamp.rows.some((r) => r.includes('c'))).toBe(true);
  });

  it('7단계 몬스터가 6단계보다 세고 히드라는 골렘보다 튼튼하다', () => {
    expect(zoneScale('swamp').atk).toBeGreaterThan(zoneScale('mine').atk);
    expect(bossStats(HYDRA.stats, 'lair').hp).toBeGreaterThan(bossStats(GOLEM.stats, 'quarry').hp);
  });
});

describe('마법 지팡이', () => {
  it('지팡이 장비가 단계별로 있고 지팡이로 인식된다', () => {
    const staves = ITEM_BASES.filter((b) => b.weapon === 'staff');
    expect(staves.length).toBeGreaterThanOrEqual(3);
    const it = makeItem(7, seededRng(3), { weapon: 'staff', minRarity: 1 });
    expect(weaponTypeOf(it)).toBe('staff');
    expect(it.rarity).toBeGreaterThanOrEqual(1);
  });

  it('같은 단계면 지팡이 공격력이 검보다 낮다 (멀리서 싸우는 대가)', () => {
    expect(BASE_BY_ID.swampwood_staff.stats.atk!).toBeLessThan(BASE_BY_ID.mistsilver_sword.stats.atk!);
    expect(STAFF.combo[0].mult).toBeLessThan(1);
    expect(STAFF.combo[0].reach).toBeGreaterThan(80);
  });

  it('대장간에서 지팡이를 만들 수 있고 히드라를 잡으면 단계가 오른다', () => {
    const r = RECIPES.find((x) => x.weapon === 'staff');
    expect(r?.cost.venom).toBeGreaterThan(0);
    expect(craftTier(true, 0, true, true, true)).toBe(craftTier(true, 0, true, true) + 1);
  });

  it('히드라는 독샘과 좋은 장비를 준다', () => {
    const d = rollDrop(DROPS.hydra, 7, seededRng(4));
    expect(d.items.every((i) => i.rarity >= 2)).toBe(true);
    expect(d.materials.venom ?? 0).toBeGreaterThanOrEqual(5);
  });

  it('저장 코드로 늪 기록·지팡이 숙련도가 옮겨진다', () => {
    const s = newSave();
    s.flags.hydraDefeated = true;
    s.flags.staffFound = true;
    s.mastery.staff = 123;
    s.materials.venom = 9;
    const back = importCode(exportCode(s))!;
    expect(back.flags.hydraDefeated).toBe(true);
    expect(back.flags.staffFound).toBe(true);
    expect(back.mastery.staff).toBe(123);
    expect(back.materials.venom).toBe(9);
  });
});
