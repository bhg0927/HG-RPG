import { describe, expect, it } from 'vitest';
import { BROKEN_KEY, keepPrev, newSave, pickSave, PREV_KEY, SAVE_KEY } from '../src/state/save';
import { isFrosted, questTitle, type Quest } from '../src/systems/quests';

const store = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const at = (level: number) => JSON.stringify({ ...newSave(), level });

describe('저장 보호', () => {
  it('멀쩡하면 마지막 저장을 쓴다', () => {
    const r = pickSave(store({ [SAVE_KEY]: at(12), [PREV_KEY]: at(11) }));
    expect([r.save?.level, r.from, r.lost]).toEqual([12, 'last', false]);
  });
  it('마지막 저장이 깨지면 직전 저장으로', () => {
    const r = pickSave(store({ [SAVE_KEY]: at(12).slice(0, 200), [PREV_KEY]: at(11) }));
    expect([r.save?.level, r.from, r.lost]).toEqual([11, 'prev', true]);
  });
  it('둘 다 못 읽으면 잃었다고 알리고, 처음 하는 사람에게는 알리지 않는다', () => {
    expect(pickSave(store({ [SAVE_KEY]: '{' }))).toMatchObject({ save: null, lost: true });
    expect(pickSave(store())).toMatchObject({ save: null, lost: false });
    expect(pickSave(null)).toMatchObject({ save: null, lost: false });
  });
  it('깨진 저장은 직전 저장을 덮지 않고 따로 남는다', () => {
    const s = store({ [SAVE_KEY]: '{', [PREV_KEY]: at(11) });
    keepPrev(s);
    expect(pickSave(s).save?.level).toBe(11);
    expect(s.m.get(BROKEN_KEY)).toBe('{');
  });
  it('적을 자리가 없어도 멈추지 않는다', () => {
    const s = store({ [SAVE_KEY]: at(3) });
    expect(() => keepPrev({ ...s, setItem: () => { throw new Error('full'); } })).not.toThrow();
  });
});

describe('겨울 의뢰의 이름', () => {
  const q = (target: string, map?: string): Quest => ({ id: 'q', kind: 'kill', target, need: 20, have: 0, tier: 9, map });
  it('그곳에 사는 것의 이름으로 적는다', () => {
    expect(questTitle(q('spirit', 'lake'))).toBe('호수의 서릿불 20마리 처치');
    expect(questTitle(q('wolf', 'pass'))).toBe('고개의 서리 늑대 20마리 처치');
    expect(questTitle(q('fox', 'lake'))).toBe('호수의 눈여우 20마리 처치');
    expect(questTitle(q('spirit'))).toBe('화염 정령 20마리 처치');
    expect([isFrosted(q('spirit', 'lake')), isFrosted(q('spirit')), isFrosted(q('fox', 'lake'))]).toEqual([true, false, false]);
  });
});
