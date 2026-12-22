import { describe, expect, it } from 'vitest';
import { FOE_CHARS } from '../src/data/foes';
import { buildForest } from '../src/data/forestMap';
import { ARRIVALS, findChar, type MapId, MAPS, SOLID, tileAt } from '../src/data/maps';
import { buildMine } from '../src/data/mineMap';
import { buildSwamp } from '../src/data/swampMap';
import { buildVolcano } from '../src/data/volcanoMap';
import { VARIANTS } from '../src/data/variants';
import { currentGoal, GOAL_MAP, goalExit } from '../src/systems/journal';
import { newSave } from '../src/state/save';

const builds = { forest: buildForest, mine: buildMine, swamp: buildSwamp, volcano: buildVolcano };

for (const [id, build] of Object.entries(builds)) {
  const m = MAPS[id as keyof typeof builds];
  const o = m.open!;
  const N = m.rows.length;
  const chests = new Set(o.chests.map((c) => c.y * N + c.x));
  const a = findChar(m, 'a')!;
  const dist = new Map([[a.ty * N + a.tx, 0]]);
  let q = [[a.tx, a.ty]];
  while (q.length) {
    const next: number[][] = [];
    for (const [x, y] of q) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const c = m.rows[ny]?.[nx];
        const k = ny * N + nx;
        if (!c || SOLID.has(c) || c === '@' || dist.has(k) || chests.has(k)) continue;
        dist.set(k, dist.get(y * N + x)! + 1);
        next.push([nx, ny]);
      }
    }
    q = next;
  }
  const reach = (x: number, y: number) => dist.has(y * N + x);
  const beside = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => reach(x + i, y + j));

  describe(`넓은 지도: ${m.name}`, () => {
    it('128×128 이고 언제 만들어도 같다', () => {
      expect([N, ...new Set(m.rows.map((r) => r.length))]).toEqual([128, 128]);
      expect(JSON.stringify(build())).toBe(JSON.stringify({ rows: m.rows, open: { ...o, areaAt: undefined } }));
    });
    it('출구 · 몬스터 · 상자 · 길잡이 돌 · 명소에 모두 걸어서 닿는다', () => {
      for (const ch of Object.keys(m.exits)) {
        let n = 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (m.rows[y][x] === ch && reach(x, y)) n++;
        expect(n, `출구 ${ch}`).toBeGreaterThanOrEqual(2);
      }
      for (const s of o.spawns) expect(reach(s.x, s.y), `몬스터 ${s.x},${s.y}`).toBe(true);
      for (const c of o.chests) expect(beside(c.x, c.y), `상자 ${c.id}`).toBe(true);
      for (const s of o.stones) expect(beside(s.x, s.y), `돌 ${s.id}`).toBe(true);
      for (const p of o.places) expect([...dist.keys()].some((k) => Math.hypot((k % N) - p.x, Math.floor(k / N) - p.y) < p.r), `명소 ${p.id}`).toBe(true);
    });
    it('도착 글자가 하나씩 있고, 들어오는 길의 도착 자리도 있다', () => {
      for (const s of o.stones) {
        expect(ARRIVALS).toContain(s.arrive);
        expect(m.rows.join('').split(s.arrive).length, s.id).toBe(2);
      }
      for (const from of Object.values(MAPS)) for (const e of Object.values(from.exits)) if (e.to === m.id) {
        const at = findChar(m, e.arrive)!;
        expect(at && reach(at.tx, at.ty), `${from.id} → ${e.arrive}`).toBe(true);
      }
    });
    it('야영지마다 우두머리와 상자가 하나씩, 강적이 하나', () => {
      const camps = o.places.filter((p) => p.kind === 'camp');
      expect(camps.length).toBe(3);
      for (const p of camps) {
        const crew = o.spawns.filter((s) => s.camp === p.id);
        expect(crew.filter((s) => s.elite).length, p.id).toBe(1);
        expect(crew.length, p.id).toBeGreaterThanOrEqual(4);
        expect(o.chests.filter((c) => c.camp === p.id).length).toBe(1);
      }
      expect(o.spawns.filter((s) => s.variant && VARIANTS[s.variant].king).length).toBe(1);
      for (const s of o.spawns) if (s.variant) expect(VARIANTS[s.variant].base).toBe(s.kind);
      for (const s of o.spawns) expect(Object.values(FOE_CHARS)).toContain(s.kind);
    });
    it('볼거리와 몬스터가 넉넉하고, 어디서든 8초(40칸) 안에 들를 곳이 있다', () => {
      expect(o.places.length).toBeGreaterThanOrEqual(15);
      expect(o.chests.length).toBeGreaterThanOrEqual(9);
      expect(o.spawns.length).toBeGreaterThan(90);
      const goals = [...o.places, ...o.stones];
      for (const k of dist.keys()) expect(Math.min(...goals.map((p) => Math.hypot(p.x - (k % N), p.y - Math.floor(k / N))))).toBeLessThan(40);
    });
    it('길잡이 돌로 이동한 자리 둘레에는 몬스터가 없다', () => {
      for (const t of o.stones) for (const s of o.spawns) expect(Math.hypot(t.x - s.x, t.y + 2 - s.y), `${t.id} ${s.kind}`).toBeGreaterThanOrEqual(9);
    });
    it('막힌 소품 칸에는 그림이 있다', () => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (tileAt(m, x, y) === 'Y') expect(o.props.some((p) => x >= p.x && x < p.x + p.w && y <= p.y && y > p.y - 4), `빈 벽 ${x},${y}`).toBe(true);
      for (const p of o.props) expect(p.x >= 0 && p.x + p.w <= N && p.y < N, p.tex).toBe(true);
    });
  });
}

describe('목표로 가는 출구', () => {
  it('어느 지역에서든 목표 쪽 출구를 가리킨다', () => {
    const want: [MapId, string, string][] = [
      ['field', 'wolf', '<'], ['forest', 'wolf', 'O'], ['forest', 'golem', 'U'], ['mine', 'golem', '>'],
      ['swamp', 'hydra', 'O'], ['volcano', 'dragon', '>'], ['field', 'hydra', 'J'], ['field', 'dragon', 'U'], ['field', 'deep', 'Q'],
    ];
    for (const [from, goal, ch] of want) expect(goalExit(from, goal), `${from} → ${goal}`).toBe(ch);
    // 다른 지역에 있으면 돌아 나오는 출구
    expect(MAPS[MAPS.swamp.exits[goalExit('swamp', 'dragon')!].to as 'field'].id).toBe('field');
    expect(goalExit('den', 'wolf')).toBeNull();
  });
  it('목표마다 지도가 정해져 있다', () => {
    const f = { ...newSave().flags };
    for (const k of ['introSeen', 'chiefDefeated', 'wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated'] as const) {
      f[k] = true;
      expect(GOAL_MAP[currentGoal(f).id], k).toBeTruthy();
    }
  });
});
