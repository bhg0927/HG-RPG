import { describe, expect, it } from 'vitest';
import { FIRES, lightPass } from '../src/data/passMap';
import { LAKE } from '../src/data/lakeMap';
import { ARRIVALS, GATES, MAPS, NPC_CHARS, SOLID } from '../src/data/maps';

lightPass(MAPS.pass, FIRES.map((f) => f.id));
LAKE.light(MAPS.lake, LAKE.fires.map((f) => f.id)); // 고개와 호수의 길은 화톳불을 다 살려야 이어진다

/** 출구 글자가 벽 · 통 같은 막힌 칸 글자와 겹치면 문이 열려도 지나갈 수 없다 (검은 숲 입구가 그랬다) */
describe('모든 지도의 출구', () => {
  for (const m of Object.values(MAPS)) {
    if (!m.rows.length) continue;
    it(`${m.name}: 어느 도착 자리에서든 모든 출구까지 걸어갈 수 있다`, () => {
      for (const ch of Object.keys(m.exits)) {
        expect(SOLID.has(ch) || GATES.includes(ch) || ch in NPC_CHARS, `출구 글자 ${ch}`).toBe(false);
        expect(m.rows.join('').includes(ch), `출구 ${ch} 가 지도에 없음`).toBe(true);
      }
      const at = (x: number, y: number) => m.rows[y]?.[x];
      const starts = m.rows.flatMap((r, y) => [...r].flatMap((c, x) => (ARRIVALS.includes(c) && !m.exits[c] ? [[x, y]] : [])));
      expect(starts.length).toBeGreaterThan(0);
      for (const [sx, sy] of starts) {
        const seen = new Set([`${sx},${sy}`]);
        const found = new Set<string>();
        const queue = [[sx, sy]];
        while (queue.length) {
          const [x, y] = queue.pop()!;
          const c = at(x, y)!;
          if (m.exits[c]) {
            found.add(c);
            continue; // 출구를 밟으면 떠나므로 그 너머로는 못 간다
          }
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            const n = at(nx, ny);
            if (n === undefined || SOLID.has(n) || seen.has(`${nx},${ny}`)) continue;
            seen.add(`${nx},${ny}`);
            queue.push([nx, ny]);
          }
        }
        expect([...found].sort(), `${sx},${sy} 에서`).toEqual(Object.keys(m.exits).sort());
      }
    });
  }
});
