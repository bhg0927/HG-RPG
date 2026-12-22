import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/data/maps';
import { isOutdoor } from '../src/systems/daytime';
import { BLEND_MS, hasSky, skyTable, SPELL_MS, weatherAt } from '../src/systems/weather';

const mid = (n: number) => n * SPELL_MS + SPELL_MS / 2;
describe('날씨', () => {
  it('하늘이 보이는 곳에만 있고, 밤낮이 있는 곳과 같다', () => {
    for (const m of [...Object.keys(MAPS), 'deep'] as (keyof typeof MAPS)[]) expect(hasSky(m), m).toBe(isOutdoor(m));
    expect(weatherAt(mid(5), 'mine')).toEqual({ kind: 'clear', power: 0 });
  });
  it('처음 6분은 맑고, 요새와 초원의 날씨는 같다', () => {
    for (const m of ['field', 'forest', 'swamp', 'volcano'] as const) expect(weatherAt(mid(0), m).kind).toBe('clear');
    for (let n = 0; n < 200; n++) expect(weatherAt(mid(n), 'town')).toEqual(weatherAt(mid(n), 'field'));
  });
  it('비율이 표와 맞고, 지역마다 따로 바뀐다', () => {
    const N = 4000;
    for (const m of ['field', 'forest', 'swamp', 'volcano'] as const) {
      expect(skyTable(m).reduce((s, [, p]) => s + p, 0)).toBeCloseTo(1);
      const seen: Record<string, number> = {};
      for (let n = 1; n <= N; n++) seen[weatherAt(mid(n), m).kind] = (seen[weatherAt(mid(n), m).kind] ?? 0) + 1;
      for (const [w, p] of skyTable(m)) expect(Math.abs((seen[w] ?? 0) / N - p), `${m} ${w}`).toBeLessThan(0.04);
    }
    let same = 0;
    for (let n = 1; n <= N; n++) if ((weatherAt(mid(n), 'field').kind === 'clear') === (weatherAt(mid(n), 'forest').kind === 'clear')) same++;
    expect(same / N).toBeLessThan(0.65);
  });
  it('처음 두 시간 안에 지역마다 모든 날씨를 만난다', () => {
    for (const m of ['field', 'forest', 'swamp', 'volcano'] as const) {
      const seen = new Set(Array.from({ length: 20 }, (_, n) => weatherAt(mid(n), m).kind));
      expect([...seen].sort(), m).toEqual(skyTable(m).map(([w]) => w).sort());
    }
  });
  it('갑자기 바뀌지 않는다', () => {
    for (const m of ['field', 'forest', 'swamp', 'volcano'] as const) {
      let prev = weatherAt(0, m);
      for (let t = 0; t < 40 * SPELL_MS; t += 1000) {
        const w = weatherAt(t, m);
        if (w.kind === prev.kind) expect(Math.abs(w.power - prev.power)).toBeLessThanOrEqual(1000 / BLEND_MS + 1e-9);
        else expect(Math.max(w.power, prev.power)).toBeLessThanOrEqual(1000 / BLEND_MS + 1e-9);
        prev = w;
      }
    }
  });
});
