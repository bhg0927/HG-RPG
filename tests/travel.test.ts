import { describe, expect, it } from 'vitest';
import { findChar, MAPS, NPC_CHARS } from '../src/data/maps';
import { canRecall, deepWaypoints, entryArrive, sanitizePortal, sanitizeVisited, visitedFromFlags, WAYPOINT_IDS } from '../src/systems/travel';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';

describe('길잡이 돌 · 귀환', () => {
  it('요새에 길잡이 돌이 하나 있다', () => {
    expect(NPC_CHARS['@']).toBe('waypoint');
    expect(MAPS.town.rows.join('').split('@').length - 1).toBe(1);
    expect(MAPS.town.rows.every((r) => r.length === MAPS.town.rows[0].length)).toBe(true);
  });

  it('모든 지역에 들어올 자리가 있다', () => {
    for (const id of WAYPOINT_IDS) {
      const a = entryArrive(id);
      expect(MAPS[id].rows.some((r) => r.includes(a)), `${id} ${a}`).toBe(true);
    }
  });

  it('예전 저장은 진행 깃발로 가본 지역을 채운다', () => {
    const f = { ...newSave().flags, introSeen: true, chiefDefeated: true, wolfDefeated: true, mineVisited: true };
    const v = visitedFromFlags(f);
    expect(v).toEqual(expect.arrayContaining(['field', 'dungeon', 'forest', 'den', 'mine']));
    expect(v).not.toContain('quarry');
    const legacy = JSON.parse(JSON.stringify({ ...newSave(), flags: f }));
    delete legacy.visited;
    delete legacy.portal;
    const s = normalizeSave(legacy)!;
    expect(s.visited).toContain('den');
    expect(s.portal).toBeNull();
  });

  it('깨진 값은 걸러낸다', () => {
    expect(sanitizeVisited(['field', 'nowhere', 'field', 3])).toEqual(['field']);
    expect(sanitizePortal({ map: 'town', x: 1, y: 1 })).toBeNull();
    expect(sanitizePortal({ map: 'bogus', x: 1, y: 1 })).toBeNull();
    expect(sanitizePortal({ map: 'forest', x: 'a', y: 1 })).toBeNull();
    expect(sanitizePortal({ map: 'den', x: 10, y: 20 })).toEqual({ map: 'den', x: 10, y: 20 });
    // 넓어지기 전에 저장한 자리는 입구로, 지금 지도의 자리는 그대로
    for (const id of ['field', 'forest', 'mine', 'swamp', 'volcano'] as const) {
      const a = findChar(MAPS[id], 'a')!;
      const rev = MAPS[id].open!.rev;
      expect(sanitizePortal({ map: id, x: 10, y: 20 })).toEqual({ map: id, x: a.tx * 16 + 8, y: a.ty * 16 + 8, rev });
      expect(sanitizePortal({ map: id, x: 10, y: 20, rev })).toEqual({ map: id, x: 10, y: 20, rev });
    }
    expect(sanitizePortal({ map: 'deep', depth: 7.5, x: 10, y: 20 })).toEqual({ map: 'deep', depth: 7, x: 10, y: 20 });
  });

  it('시련의 굴은 1층과 5층마다', () => {
    expect(deepWaypoints(0)).toEqual([]);
    expect(deepWaypoints(4)).toEqual([1]);
    expect(deepWaypoints(12)).toEqual([1, 5, 10]);
  });

  it('요새 안에서는 귀환하지 않는다', () => {
    expect(canRecall('town', true)).toBe(false);
    expect(canRecall('forest')).toBe(true);
    expect(canRecall('deep')).toBe(true);
  });

  it('가본 지역·귀환 문이 저장 코드로 오간다', () => {
    const s = newSave();
    s.visited = ['field', 'forest'];
    s.portal = { map: 'deep', depth: 6, x: 100, y: 200 };
    const back = importCode(exportCode(s))!;
    expect(back.visited).toEqual(['field', 'forest']);
    expect(back.portal).toEqual({ map: 'deep', depth: 6, x: 100, y: 200 });
  });
});

describe('효과음 설정 저장', () => {
  it('음량·무음 모드 설정이 저장 코드로 오가고, 이상한 값은 고친다', () => {
    const s = newSave();
    expect(s.settings.sfx).toBe(2);
    s.settings.sfx = 0;
    s.settings.ignoreSilent = true;
    const back = importCode(exportCode(s))!;
    expect(back.settings.sfx).toBe(0);
    expect(back.settings.ignoreSilent).toBe(true);
    const bad = normalizeSave({ ...JSON.parse(JSON.stringify(newSave())), settings: { sfx: 99 } })!;
    expect(bad.settings.sfx).toBe(3);
    const legacy = JSON.parse(JSON.stringify(newSave()));
    delete legacy.settings.sfx;
    expect(normalizeSave(legacy)!.settings.sfx).toBe(2);
  });
});

describe('막힌 길 안내 · 보석 돌려받기 · 넘친 가방', () => {
  it('막힌 출구마다 실제로 잡아야 할 보스를 알려 준다', async () => {
    const { lockedExitHint } = await import('../src/systems/travel');
    const all = Object.values(MAPS).flatMap((m) => Object.values(m.exits)).filter((e) => e.requires);
    expect(all.length).toBeGreaterThan(0);
    const boss = { chiefDefeated: '고블린 족장', wolfDefeated: '거대 늑대', golemDefeated: '골렘', hydraDefeated: '히드라', dragonDefeated: '드래곤', stagDefeated: '큰사슴', viceDefeated: '부단장' } as const;
    for (const e of all) expect(lockedExitHint(e), `${e.to}`).toContain(boss[e.requires!]);
    expect(lockedExitHint({ to: 'swamp', arrive: 'a', requires: 'golemDefeated' })).not.toContain('족장');
  });

  it('팔거나 버린 장비의 보석은 주머니로 돌아온다', async () => {
    const { returnGems } = await import('../src/systems/gems');
    const bag: Record<string, number> = { ruby2: 1 };
    const item = { uid: 'x1', base: 'rusty_sword', rarity: 3 as const, tier: 1, affixes: [], plus: 0, gems: ['ruby2', 'topaz4'] };
    expect(returnGems(bag, item)).toBe(2);
    expect(bag).toEqual({ ruby2: 2, topaz4: 1 });
    expect(item.gems).toBeUndefined();
    expect(returnGems(bag, item)).toBe(0);
  });

  it('가방이 넘쳐도 저장·불러오기에서 장비가 잘리지 않는다 (한계까지)', async () => {
    const { INVENTORY_HARD_MAX } = await import('../src/state/save');
    const { INVENTORY_MAX } = await import('../src/state/game');
    expect(INVENTORY_HARD_MAX).toBeGreaterThan(INVENTORY_MAX);
    const s = newSave();
    for (let i = 0; i < INVENTORY_MAX + 5; i++) s.inventory.push({ uid: `it-${i}`, base: 'rusty_sword', rarity: 0, tier: 0, affixes: [], plus: 0 });
    expect(normalizeSave(JSON.parse(JSON.stringify(s)))!.inventory.length).toBe(INVENTORY_MAX + 5);
  });
});
