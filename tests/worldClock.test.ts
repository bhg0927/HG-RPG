import { describe, expect, it } from 'vitest';
import { GAP_MS, WorldClock } from '../src/systems/worldClock';

describe('게임 속 시계', () => {
  it('평소에는 실제 시각과 똑같이 흐른다', () => {
    const c = new WorldClock();
    for (let t = 1000; t < 2000; t += 16) expect(c.step(t, 16)).toBe(t);
  });
  it('창을 열어 둔 동안은 흐르지 않고, 닫으면 이어서 흐른다', () => {
    const c = new WorldClock();
    c.step(1000, 16);
    c.hold();
    expect(c.step(4000, 16)).toBe(1016);
    expect(c.step(4016, 16)).toBe(1032);
    // 여러 번 여닫아도 쌓여서 틀어지지 않는다
    c.hold();
    expect(c.step(4116, 16)).toBe(1048);
  });
  it('앱을 내렸다가 돌아와도 건너뛰지 않고, 조금 버벅인 것은 그대로 흐른다', () => {
    const c = new WorldClock();
    c.step(1000, 16);
    expect(c.step(1000 + GAP_MS, 16)).toBe(1000 + GAP_MS);
    expect(c.step(60000, 16)).toBe(1000 + GAP_MS + 16);
  });
  it('뒤로 가지 않는다', () => {
    const c = new WorldClock();
    c.step(1000, 16);
    c.hold();
    expect(c.step(1005, 16)).toBeGreaterThanOrEqual(1000);
  });
});
