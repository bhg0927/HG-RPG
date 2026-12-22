import { describe, expect, it } from 'vitest';
import { DEEP_BODY, deepDropTier, type DropKind } from '../src/config';
import { BLESSINGS, type BlessingId } from '../src/data/blessings';
import { ITEM_BASES, SLOTS } from '../src/data/items';
import { newSave, normalizeSave } from '../src/state/save';
import { bestPowers, blessGain, refStats } from '../src/systems/balance';
import { blessFx, blessingOffer, type DeepRun, enterFloor, floorsToNextPick, newDeepRun, PICK_MAX, pickBlessing, picksDue, picksEarned, recommendedFloor, sanitizeDeepRun } from '../src/systems/deepRun';
import { enemyWeights } from '../src/systems/dungeonGen';
import { seededRng } from '../src/systems/loot';

const at = (start: number, floor: number): DeepRun => ({ ...newDeepRun(start, 12345), floor });
const pickAll = (r: DeepRun) => {
  while (picksDue(r) > 0) pickBlessing(r, blessingOffer(r)[0]);
  return r;
};

describe('시련의 굴 도전', () => {
  it('5층 이상에서 시작하면 셋을 먼저, 그 뒤 3층마다 하나, 최대 8개', () => {
    expect(picksEarned(at(1, 1))).toBe(0);
    expect(picksEarned(at(1, 3))).toBe(0);
    expect(picksEarned(at(1, 4))).toBe(1);
    expect(picksEarned(at(20, 20))).toBe(3);
    expect(picksEarned(at(20, 35))).toBe(PICK_MAX);
    expect(picksEarned(at(20, 90))).toBe(PICK_MAX);
    expect(floorsToNextPick(at(20, 21))).toBe(2);
    expect(floorsToNextPick(at(20, 35))).toBe(0);
  });

  it('같은 층이나 다음 층이면 이어지고, 다른 층이면 새 도전', () => {
    const r = pickAll(at(20, 20));
    expect(enterFloor(r, 20, 9).picks).toEqual(r.picks);
    expect(enterFloor(r, 21, 9)).toMatchObject({ start: 20, floor: 21, picks: r.picks });
    expect(enterFloor(r, 5, 9)).toMatchObject({ start: 5, floor: 5, picks: [] });
    expect(enterFloor(null, 7, 9)).toMatchObject({ start: 7, picks: [] });
  });

  it('고를 셋은 서로 다르고 이미 고른 것은 빠지며, 껐다 켜도 같다', () => {
    const seen = new Set<BlessingId>();
    for (let seed = 1; seed < 200; seed++) {
      const r = newDeepRun(20, seed);
      while (picksDue(r) > 0) {
        const o = blessingOffer(r);
        expect(new Set(o).size).toBe(3);
        expect(blessingOffer(JSON.parse(JSON.stringify(r)))).toEqual(o);
        expect(o.some((id) => r.picks.includes(id))).toBe(false);
        o.forEach((id) => seen.add(id));
        pickBlessing(r, o[seed % 3]);
      }
    }
    expect(seen.size).toBe(BLESSINGS.length);
  });

  it('차례가 아니거나 보여 주지 않은 축복은 못 고른다', () => {
    const r = at(20, 20);
    const other = BLESSINGS.find((b) => !blessingOffer(r).includes(b.id))!;
    expect(pickBlessing(r, other.id)).toBe(false);
    expect(pickBlessing(pickAll(r), blessingOffer(r)[0])).toBe(false);
  });

  it('추천 층은 내 레벨에 맞고 가 본 층 안', () => {
    expect(recommendedFloor(60, 47)).toBe(25);
    expect(recommendedFloor(60, 12)).toBe(10);
    expect(recommendedFloor(5, 47)).toBe(1);
    expect(recommendedFloor(60, 0)).toBe(1);
  });

  it('저장을 오가고, 이상한 값은 버린다', () => {
    const deep = pickAll(at(20, 23));
    const s = { ...newSave(), deepest: 23, deep };
    expect(normalizeSave(JSON.parse(JSON.stringify(s)))!.deep).toEqual(deep);
    const old = JSON.parse(JSON.stringify(newSave()));
    delete old.deep;
    expect(normalizeSave(old)!.deep).toBeNull();
    for (const bad of [5, 'x', {}, { start: 5, floor: 3 }, { start: 1, floor: 99 }]) expect(sanitizeDeepRun(bad, 23)).toBeNull();
    const many = sanitizeDeepRun({ start: 20, floor: 20, seed: 1, picks: ['glass', 'glass', 'nope', 'toString', ...BLESSINGS.map((b) => b.id)] }, 23)!;
    expect(many.picks).toHaveLength(3);
    expect(new Set(many.picks).size).toBe(3);
  });
});

describe('시련의 굴 몬스터 · 전리품', () => {
  const KIND: Record<string, DropKind> = { s: 'slime', g: 'goblin', b: 'bat', f: 'wolf', k: 'slinger', z: 'skeleton', o: 'kobold', t: 'toad', m: 'witch', i: 'spirit', y: 'drake' };
  it('열한 종이 모두 나오고, 어느 층이나 평균 몸집은 예전(체력 34 · 공격 12)과 비슷하다', () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 60; d++) {
      const ws = enemyWeights(d);
      const total = ws.reduce((s, w) => s + w.w, 0);
      const avg = (k: 'hp' | 'atk' | 'reward') => ws.reduce((s, w) => s + w.w * DEEP_BODY[KIND[w.ch]]![k], 0) / total;
      ws.forEach((w) => seen.add(w.ch));
      expect(avg('hp'), `${d}층`).toBeGreaterThan(30);
      expect(avg('hp'), `${d}층`).toBeLessThan(38);
      expect(avg('atk'), `${d}층`).toBeGreaterThan(11);
      expect(avg('atk'), `${d}층`).toBeLessThan(13);
      expect(avg('reward'), `${d}층`).toBeLessThan(1.2);
    }
    expect(seen.size).toBe(11);
  });

  it('20층부터 7단계, 30층부터 8단계 장비', () => {
    expect([1, 9, 19, 20, 29, 30, 60].map(deepDropTier)).toEqual([2, 6, 6, 7, 7, 8, 8]);
  });
});

describe('축복의 세기', () => {
  const st = refStats({ level: 60, gearTier: 8, rarity: 3, plus: 10, masteryLv: 50, codexAtkPct: 0.07, gem: 5, bossGear: true });
  const powers = bestPowers(st, SLOTS, { targets: 4 }).powers;
  it('그림이 모두 있다', () => {
    for (const b of BLESSINGS) expect(ITEM_BASES.some((i) => i.id === b.art), b.id).toBe(true);
  });
  it('전설 효과를 다 낀 채 가장 센 여덟 개를 모아도 초당 피해는 2.2배 이하, 아무 셋이나 평균 1.3배 이하', () => {
    const ids = BLESSINGS.map((b) => b.id);
    let best = 1;
    const walk = (i: number, got: BlessingId[]) => {
      if (got.length === PICK_MAX) return void (best = Math.max(best, blessGain(st, got, { targets: 4, powers })));
      for (let k = i; k <= ids.length - (PICK_MAX - got.length); k++) walk(k + 1, [...got, ids[k]]);
    };
    walk(0, []);
    expect(best).toBeLessThan(2.2);
    const rng = seededRng(3);
    let sum = 0;
    for (let i = 0; i < 400; i++) sum += blessGain(st, [...ids].sort(() => rng() - 0.5).slice(0, 3), { targets: 4, powers });
    expect(sum / 400).toBeLessThan(1.3);
  });
  it('대가가 있는 축복은 정말 대가를 치른다', () => {
    expect(blessFx(['glass']).taken).toBeGreaterThan(1);
    expect(blessFx(['blood', 'gale']).hp).toBeLessThan(0.7);
    expect(blessFx(['greed']).dmg).toBeLessThan(0);
    expect(blessFx([]).dmg).toBe(0);
  });
});
