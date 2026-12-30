import { describe, expect, it } from 'vitest';
import { DRAGON, HYDRA } from '../src/config';
import { bossStats, zoneScale } from '../src/systems/levels';
import { BASE_BY_ID, ITEM_BASES } from '../src/data/items';
import { MAPS, SOLID } from '../src/data/maps';
import { MATERIALS } from '../src/data/crafting';
import { craftTier } from '../src/systems/crafting';
import { CODEX_MONSTERS, codexBonus, newCodex, recordItem, recordKill, sanitizeCodex } from '../src/systems/codex';
import { computeStats } from '../src/systems/progression';
import { makeItem, MAX_BASE_TIER, seededRng } from '../src/systems/loot';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';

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

describe('잿불 화산 · 용의 둥지', () => {
  it('화산 입구에서 모든 빈 칸에 갈 수 있고 몬스터·분화구가 있다', () => {
    const rows = MAPS.volcano.rows;
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    const seen = reachable(rows, 'a');
    rows.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (!SOLID.has(ch)) expect(seen.has(`${x},${y}`), `${ch} ${x},${y}`).toBe(true);
      }),
    );
    expect(MAPS.volcano.open!.spawns.filter((s) => s.kind === 'spirit').length).toBeGreaterThanOrEqual(8);
    expect(MAPS.volcano.open!.spawns.filter((s) => s.kind === 'drake').length).toBeGreaterThanOrEqual(5);
    expect(count(rows, '*')).toBeGreaterThanOrEqual(10);
    expect(count(rows, '>')).toBeGreaterThanOrEqual(1);
    expect(SOLID.has('&')).toBe(true);
    expect(SOLID.has('^')).toBe(false);
  });

  it('둥지에 드래곤이 하나 있고 입구에서 닿는다', () => {
    const rows = MAPS.peak.rows;
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    expect(count(rows, 'D')).toBe(1);
    const seen = reachable(rows, 'a');
    const y = rows.findIndex((r) => r.includes('D'));
    expect(seen.has(`${rows[y].indexOf('D')},${y}`)).toBe(true);
  });

  it('초원에서 화산 길은 히드라를 잡아야 열리고, 돌아올 자리가 있다', () => {
    expect(MAPS.field.exits.U).toMatchObject({ to: 'volcano', requires: 'hydraDefeated' });
    expect(MAPS.field.rows.some((r) => r.includes('n'))).toBe(true);
    expect(MAPS.field.rows.every((r) => r.length === MAPS.field.rows[0].length)).toBe(true);
    expect(MAPS.volcano.exits.u.to).toBe('field');
    expect(MAPS.volcano.rows.some((r) => r.includes('c'))).toBe(true);
  });

  it('8단계가 7단계보다 세고 드래곤은 히드라보다 튼튼하다', () => {
    expect(zoneScale('volcano').atk).toBeGreaterThan(zoneScale('swamp').atk);
    expect(bossStats(DRAGON.stats, 'peak').hp).toBeGreaterThan(bossStats(HYDRA.stats, 'lair').hp);
  });
});

describe('8단계 장비 · 제작', () => {
  it('8단계 무기 세 종류와 보스 전용 장비가 있다', () => {
    expect(MAX_BASE_TIER).toBe(9);
    const t8 = ITEM_BASES.filter((b) => b.tier === 8);
    for (const w of ['sword', 'axe', 'staff'] as const) expect(t8.some((b) => (b.weapon ?? 'sword') === w)).toBe(true);
    expect(t8.filter((b) => b.bossOnly).length).toBeGreaterThanOrEqual(3);
    expect(BASE_BY_ID.obsidian_sword.stats.atk!).toBeGreaterThan(BASE_BY_ID.mistsilver_sword.stats.atk!);
    const it = makeItem(8, seededRng(5), { minRarity: 2 });
    expect(it.rarity).toBeGreaterThanOrEqual(2);
  });

  it('용비늘 재료가 있고 드래곤을 잡으면 제작 단계가 오른다', () => {
    expect(MATERIALS.scale).toBeDefined();
    const before = craftTier(true, 12, true, true, true, false);
    const after = craftTier(true, 12, true, true, true, true);
    expect(after).toBe(Math.min(8, before + 1));
    expect(craftTier(true, 40, true, true, true, true)).toBe(8);
    expect(craftTier(true, 0, true, true, true, true, true)).toBe(9); // 큰사슴을 잡은 뒤
  });
});

describe('도감', () => {
  it('처음 잡은 종류만 새 등록으로 친다', () => {
    const c = newCodex();
    expect(recordKill(c, 'slime')).toBe(true);
    expect(recordKill(c, 'slime')).toBe(false);
    expect(c.kills.slime).toBe(2);
    expect(recordKill(c, 'nope')).toBe(false);
    expect(recordItem(c, 'obsidian_sword')).toBe(true);
    expect(recordItem(c, 'obsidian_sword')).toBe(false);
    expect(recordItem(c, 'fake_id')).toBe(false);
  });

  it('몬스터 종류당 공격력 +0.5%, 장비 8종당 체력 +1%', () => {
    const c = newCodex();
    for (const k of ['slime', 'goblin', 'bat', 'dragon']) recordKill(c, k);
    ITEM_BASES.slice(0, 17).forEach((b) => recordItem(c, b.id));
    const b = codexBonus(c);
    expect(b.monsters).toBe(4);
    expect(b.atkPct).toBeCloseTo(0.02);
    expect(b.hpPct).toBeCloseTo(0.02);
    expect(b.monstersTotal).toBe(CODEX_MONSTERS.length);
    expect(b.itemsTotal).toBe(ITEM_BASES.length);
  });

  it('보너스가 능력치에 반영된다', () => {
    const plain = computeStats(20, []);
    const boosted = computeStats(20, [], {}, 0, { atkPct: 0.05, hpPct: 0.1 });
    expect(boosted.atk).toBeGreaterThan(plain.atk);
    expect(boosted.maxHp).toBeGreaterThan(plain.maxHp);
  });

  it('깨진 도감 데이터를 걸러낸다', () => {
    const c = sanitizeCodex({ kills: { slime: 3, bad: 5, goblin: -2, bat: 'x' }, items: ['obsidian_sword', 'zzz', 'obsidian_sword', 7] });
    expect(c.kills.slime).toBe(3);
    expect(c.kills.bad).toBeUndefined();
    expect(c.kills.goblin ?? 0).toBe(0);
    expect(c.items).toEqual(['obsidian_sword']);
    expect(sanitizeCodex(null)).toEqual(newCodex());
  });

  it('예전 저장은 가진 장비로 도감을 채우고, 새 깃발·도감이 저장 코드로 오간다', () => {
    const s = newSave();
    const legacy = JSON.parse(JSON.stringify(s));
    delete legacy.codex;
    legacy.inventory = [makeItem(8, seededRng(9), {})];
    const loaded = normalizeSave(legacy)!;
    expect(loaded.codex.items).toContain(legacy.inventory[0].base);

    s.flags.volcanoVisited = true;
    s.flags.dragonDefeated = true;
    recordKill(s.codex, 'dragon');
    const back = importCode(exportCode(s))!;
    expect(back.flags.dragonDefeated).toBe(true);
    expect(back.flags.volcanoVisited).toBe(true);
    expect(back.codex.kills.dragon).toBe(1);
  });
});
