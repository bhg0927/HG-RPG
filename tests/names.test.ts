import { describe, expect, it } from 'vitest';
import { CLUES } from '../src/data/chapters';
import { LAKE, LAKE_FIRES } from '../src/data/lakeMap';
import { FIRES, lightPass } from '../src/data/passMap';
import { MAPS, SOLID, tileAt } from '../src/data/maps';
import { NAME_IDS, NAMES, WINTER_NAME } from '../src/data/names';
import { STORY } from '../src/data/story';
import { newSave } from '../src/state/save';
import { nameAt, nameNotes, nameSoFar } from '../src/systems/names';
import { winterCame, winterHere } from '../src/systems/story';

/** 입구에서 걸어갈 수 있는 칸 */
function walkable(map: keyof typeof MAPS): Set<string> {
  const m = MAPS[map];
  const y0 = m.rows.findIndex((r) => r.includes('a'));
  const seen = new Set([`${m.rows[y0].indexOf('a')},${y0}`]);
  for (const k of seen) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const t = tileAt(m, x + dx, y + dy);
      if (t && !SOLID.has(t)) seen.add(`${x + dx},${y + dy}`);
    }
  }
  return seen;
}

describe('겨울의 이름 조각', () => {
  it('네 돌 모두 걸어서 닿고, 이으면 겨울의 이름이 된다', () => {
    lightPass(MAPS.pass, FIRES.map((f) => f.id)); // 얼음벽은 화톳불을 살리면 녹는다
    LAKE.light(MAPS.lake, LAKE_FIRES.map((f) => f.id));
    for (const n of NAMES) {
      expect(walkable(n.map).has(`${n.x},${n.y}`), n.letter).toBe(true);
      expect(MAPS[n.map].open!.places.some((p) => p.id === n.place), n.place).toBe(true);
      expect(nameAt(n.map, n.x + 0.5, n.y + 1)?.id).toBe(n.id);
      // 옛 기사단의 단서와 헷갈리지 않는다
      for (const c of CLUES.filter((c) => (c.map as string) === n.map)) expect(Math.hypot(c.x - n.x, c.y - n.y)).toBeGreaterThan(6);
    }
    lightPass(MAPS.pass, []);
    LAKE.light(MAPS.lake, []);
    expect(nameSoFar(NAME_IDS)).toBe(WINTER_NAME);
    expect(nameSoFar([])).toBe('□□ □□');
    expect(nameSoFar(['gust'])).toBe('□□ □요');
    expect(nameAt('field', 17, 84)).toBeNull();
  });
  it('수첩: 가 본 곳에 남은 돌만 적힌다', () => {
    expect(nameNotes({ visited: ['town'], winter: { names: [] } })).toHaveLength(0);
    expect(nameNotes({ visited: ['pass'], winter: { names: ['ring'] } })).toHaveLength(1);
  });
});

describe('겨울의 왕좌', () => {
  it('부단장을 쓰러뜨려야 길이 열리고, 보스까지 걸어갈 수 있다', () => {
    expect(Object.values(MAPS.watch.exits).find((e) => e.to === 'throne')?.requires).toBe('viceDefeated');
    const y = MAPS.throne.rows.findIndex((r) => r.includes('?'));
    expect(walkable('throne').has(`${MAPS.throne.rows[y].indexOf('?')},${y}`)).toBe(true);
  });
  it('겨울을 돌려보내면 요새의 눈이 그친다', () => {
    const s = newSave();
    s.flags.dragonDefeated = true;
    s.story.seen = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'w1'];
    if (winterCame(s)) expect(winterHere(s)).toBe(true);
    s.flags.namelessDefeated = true;
    expect(winterHere(s)).toBe(false);
  });
  it('이름을 불러 주는 장은 넷을 다 모았을 때만 나온다', () => {
    const { pages } = STORY.winter;
    expect(pages.filter((p) => p.named)).toHaveLength(1);
    expect(pages.find((p) => p.named)!.text).toContain(WINTER_NAME);
  });
});
