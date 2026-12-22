import { expect, it } from 'vitest';
import { newSave, normalizeSave } from '../src/state/save';

it('공개판 저장(회차 · 효과 줄이기)을 불러온다: 회차만 버리고 나머지는 유지', () => {
  const old = JSON.parse(JSON.stringify(newSave())) as Record<string, any>;
  for (const k of ['rules', 'awaken', 'techs', 'title', 'mercs']) delete old[k];
  Object.assign(old, { level: 40, gold: 1234, cycle: 2, cycleBosses: ['chief'], mercs: { owned: ['archer'], active: 'archer', train: { archer: 3 } } });
  old.settings.lowFx = true;
  for (const k of Object.keys(old.flags)) old.flags[k] = true;
  const s = normalizeSave(old)!;
  expect([s.level, s.gold, s.settings.lowFx, s.awaken.dragon.unlocked]).toEqual([40, 1234, true, 1]);
  expect(s.mercs.party).toEqual(['archer']);
  expect('cycle' in s).toBe(false);
});
