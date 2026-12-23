import { describe, expect, it } from 'vitest';
import { TILE } from '../src/config';
import { buildField, FIELD_REV } from '../src/data/fieldMap';
import { ARRIVALS, findChar, MAPS, SOLID } from '../src/data/maps';
import { VARIANTS } from '../src/data/variants';
import { newSave, normalizeSave } from '../src/state/save';
import { chestReady, dayKey, newRegionLog, reveal, sanitizeExplore, SEEN_CELL } from '../src/systems/explore';
import { openScale, zoneScale, ZONE_SCALE } from '../src/systems/levels';
import { sanitizePortal } from '../src/systems/travel';

const f = MAPS.field;
const o = f.open!;
const N = f.rows.length;
const at = (x: number, y: number) => f.rows[y]?.[x];

/** 입구에서 걸어서 닿는 칸까지의 걸음 수 */
function walk(sx: number, sy: number) {
  const dist = new Map([[sy * N + sx, 0]]);
  const solid = new Set(o.chests.map((c) => c.y * N + c.x));
  let q = [[sx, sy]];
  while (q.length) {
    const next: number[][] = [];
    for (const [x, y] of q) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const c = at(nx, ny);
        const k = ny * N + nx;
        if (!c || SOLID.has(c) || c === '@' || dist.has(k) || solid.has(k)) continue;
        dist.set(k, dist.get(y * N + x)! + 1);
        next.push([nx, ny]);
      }
    }
    q = next;
  }
  return dist;
}
const a = findChar(f, 'a')!;
const dist = walk(a.tx, a.ty);
const reach = (x: number, y: number) => dist.has(y * N + x);
const beside = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => reach(x + i, y + j));

describe('넓은 초원 지도', () => {
  it('128×128 이고 언제 만들어도 같다', () => {
    expect(N).toBe(128);
    expect(f.rows.every((r) => r.length === 128)).toBe(true);
    expect(JSON.stringify(buildField())).toBe(JSON.stringify({ rows: f.rows, open: { ...o, areaAt: undefined } }));
  });
  it('몬스터 · 상자 · 길잡이 돌 · 명소에 모두 걸어서 닿는다', () => {
    for (const s of o.spawns) expect(reach(s.x, s.y), `몬스터 ${s.x},${s.y}`).toBe(true);
    for (const c of o.chests) expect(beside(c.x, c.y), `상자 ${c.id}`).toBe(true);
    for (const s of o.stones) expect(beside(s.x, s.y), `돌 ${s.id}`).toBe(true);
    for (const p of o.places) {
      const near = [...dist.keys()].some((k) => Math.hypot((k % N) - p.x, Math.floor(k / N) - p.y) < p.r);
      expect(near, `명소 ${p.id}`).toBe(true);
    }
  });
  it('길잡이 돌의 도착 글자가 지도에 하나씩 있다', () => {
    for (const s of o.stones) {
      expect(ARRIVALS).toContain(s.arrive);
      expect(f.rows.join('').split(s.arrive).length).toBe(2);
    }
  });
  it('닿을 수 있는 땅 어디서든 8초 안쪽(40칸)에 들를 곳이 있다', () => {
    const goals = [...o.places, ...o.stones];
    for (const k of dist.keys()) {
      const d = Math.min(...goals.map((p) => Math.hypot(p.x - (k % N), p.y - Math.floor(k / N))));
      expect(d).toBeLessThan(40);
    }
  });
  it('소품의 막힌 칸과 그림이 짝이 맞는다', () => {
    const count = f.rows.join('').split('Y').length - 1;
    expect(count).toBeGreaterThan(40);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (at(x, y) === 'Y') expect(o.props.some((p) => x >= p.x && x < p.x + p.w && y <= p.y && y > p.y - 4), `빈 벽 ${x},${y}`).toBe(true);
  });
  it('남쪽은 순하고 북쪽은 거칠다. 야영지마다 정예와 상자가 하나씩', () => {
    expect(o.areaAt(63, 120).level).toBeLessThan(o.areaAt(63, 20).level);
    for (const p of o.places.filter((x) => x.kind === 'camp')) {
      const crew = o.spawns.filter((s) => s.camp === p.id);
      expect(crew.filter((s) => s.elite).length).toBe(1);
      expect(crew.length).toBeGreaterThanOrEqual(4);
      expect(o.chests.filter((c) => c.camp === p.id).length).toBe(1);
    }
    for (const s of o.spawns) if (s.variant) expect(VARIANTS[s.variant].base).toBe(s.kind);
  });
});

describe('구역 레벨', () => {
  it('초원과 초소 사이를 잇는다', () => {
    expect(openScale(3).hp).toBeCloseTo(zoneScale('field').hp);
    expect(openScale(7).atk).toBeCloseTo(ZONE_SCALE.dungeon.atk);
    expect(openScale(2).hp).toBeLessThan(openScale(5).hp);
  });
});

describe('탐험 기록', () => {
  it('둘레만 밝히고, 다시 가도 새로 밝힌 것이 없으면 거짓', () => {
    const log = newRegionLog();
    expect(reveal(log, 63, 124, 128, 128)).toBe(true);
    expect(log.seen).toContain(Math.floor(124 / SEEN_CELL) * 16 + Math.floor(63 / SEEN_CELL));
    expect(log.seen.length).toBeLessThan(12);
    expect(reveal(log, 63, 124, 128, 128)).toBe(false);
  });
  it('상자는 하루에 한 번, 날이 바뀌면 다시', () => {
    const log = newRegionLog();
    const today = dayKey(new Date(2026, 11, 22, 23, 59));
    expect(today).toBe(20261222);
    expect(chestReady(log, 'farm', today)).toBe(true);
    log.chests.farm = today;
    expect(chestReady(log, 'farm', today)).toBe(false);
    expect(chestReady(log, 'farm', dayKey(new Date(2026, 11, 23, 0, 1)))).toBe(true);
  });
  it('망가진 기록은 버리고 알맞은 것만 남긴다', () => {
    expect(sanitizeExplore(null)).toEqual({});
    const e = sanitizeExplore({ field: { seen: [3, 3, -1, 9999, 'x'], places: ['farm', 'nope'], stones: 'bad', chests: { farm: 20261222, nope: 1, battle: 'x' } }, town: { seen: [1] } });
    expect(e).toEqual({ field: { seen: [3], places: ['farm'], stones: [], chests: { farm: 20261222 } } });
  });
  it('저장했다 불러와도 남고, 예전 저장에는 빈 기록이 생긴다', () => {
    const s = newSave();
    s.explore.field = { seen: [5], places: ['well'], stones: ['south'], chests: { well: 1, farm: 20261222 } };
    const back = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect(back.explore.field).toEqual({ seen: [5], places: ['well'], stones: ['south'], chests: { farm: 20261222 } });
    const old = JSON.parse(JSON.stringify(newSave()));
    delete old.explore;
    expect(normalizeSave(old)!.explore).toEqual({});
  });
  it('예전 초원에서 저장한 귀환 자리는 입구로 옮긴다', () => {
    const p = sanitizePortal({ map: 'field', x: 100, y: 100 })!;
    expect([Math.floor(p.x / TILE), Math.floor(p.y / TILE)]).toEqual([a.tx, a.ty]);
    expect(sanitizePortal({ map: 'field', x: 900, y: 700, rev: FIELD_REV })).toMatchObject({ x: 900, y: 700 });
  });
});
