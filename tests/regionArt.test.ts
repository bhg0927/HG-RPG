// @ts-expect-error 노드 타입은 설치하지 않았다 (테스트에서만 씀)
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { castOf, MINIONS, REGION_SHEETS, sheetsFor } from '../src/data/foes';
import { MAPS } from '../src/data/maps';

/** 펼친 그림의 크기 (MB). PNG 머리글에서 읽는다 */
const mb = (n: string) => {
  const b = readFileSync(`public/assets/lpc/${n}.png`);
  return (b.readUInt32BE(16) * b.readUInt32BE(20) * 4) / 1048576;
};

describe('지역마다 필요한 그림', () => {
  it('보스 방에는 보스와 부하의 그림이 모두 있다', () => {
    const rooms = { dungeon: 'chief', den: 'bigwolf', quarry: 'golem', lair: 'hydra', peak: 'dragon', antler: 'stag' } as const;
    for (const [id, boss] of Object.entries(rooms)) {
      const cast = castOf(MAPS[id as keyof typeof rooms]);
      for (const k of [boss, ...MINIONS[boss]]) expect(cast.has(k), `${id}: ${k}`).toBe(true);
    }
  });
  it('출구 글자는 몬스터로 치지 않는다', () => {
    expect([...castOf({ rows: ['y.s'], exits: { y: { to: 'mine', arrive: 'a' } } })]).toEqual(['slime']);
  });
  it('용병은 데려가는 사람만, 요새에서는 아무도', () => {
    expect(sheetsFor(MAPS.field, ['archer'])).toEqual(['merc-archer']);
    expect(sheetsFor(MAPS.town, ['archer', 'mage'])).toEqual([]);
  });
  it('그림 파일이 있고 칸 크기로 나누어떨어진다', () => {
    for (const [n, [w, h]] of Object.entries(REGION_SHEETS)) {
      expect(existsSync(`public/assets/lpc/${n}.png`), n).toBe(true);
      const b = readFileSync(`public/assets/lpc/${n}.png`);
      expect([b.readUInt32BE(16) % w, b.readUInt32BE(20) % h], n).toEqual([0, 0]);
    }
  });
  it('한 지도에 올리는 몬스터 · 보스 그림은 25MB 를 넘지 않는다', () => {
    for (const m of Object.values(MAPS)) expect(sheetsFor(m, []).reduce((s, n) => s + mb(n), 0), m.id).toBeLessThan(25);
  });
});
