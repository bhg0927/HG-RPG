import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/systems/loot';
import { fillQuests, isDone, makeQuest, newQuestState, questProgress, questReward, sanitizeQuests, QUEST_SLOTS } from '../src/systems/quests';
import { bossRankReward, bossRankScale, rankDown, rankUp, sanitizeBossRanks, BOSS_RANK_MAX } from '../src/systems/bossRank';
import { activeBuff, BUFF_IDS, BUFFS, buffsUnlockedBetween, sanitizeBuff } from '../src/data/buffs';
import { newSave, normalizeSave } from '../src/state/save';

const noFlags = {};
const allFlags = { chiefDefeated: true, wolfDefeated: true, golemDefeated: true, hydraDefeated: true, dragonDefeated: true };

describe('의뢰 게시판', () => {
  it('빈 자리를 3개로 채우고, 처치 의뢰가 같은 몬스터로 겹치지 않는다', () => {
    for (let seed = 1; seed < 40; seed++) {
      const st = newQuestState();
      fillQuests(st, allFlags, seededRng(seed));
      expect(st.list.length).toBe(QUEST_SLOTS);
      const kills = st.list.filter((q) => q.kind === 'kill').map((q) => q.target);
      expect(new Set(kills).size).toBe(kills.length);
      const others = st.list.filter((q) => q.kind !== 'kill').map((q) => q.kind);
      expect(new Set(others).size).toBe(others.length);
    }
  });

  it('처음엔 초원 몬스터·고블린 족장만 나온다', () => {
    for (let seed = 1; seed < 60; seed++) {
      const q = makeQuest(noFlags, seededRng(seed), seed);
      if (q.kind === 'kill') expect(['slime', 'goblin']).toContain(q.target);
      if (q.kind === 'boss') expect(q.target).toBe('chief');
      expect(['treasure', 'chest']).not.toContain(q.kind);
    }
  });

  it('처치·강화 몬스터·연속 처치로 진행되고 끝난 순간을 알려 준다', () => {
    const st = newQuestState();
    st.list = [
      { id: 'q1', kind: 'kill', target: 'slime', need: 2, have: 0, tier: 1 },
      { id: 'q2', kind: 'champion', need: 1, have: 0, tier: 1 },
      { id: 'q3', kind: 'combo', need: 10, have: 0, tier: 1 },
    ];
    expect(questProgress(st, { type: 'kill', kind: 'slime', champion: false })).toEqual([]);
    const fin = questProgress(st, { type: 'kill', kind: 'slime', champion: true });
    expect(fin.map((q) => q.id).sort()).toEqual(['q1', 'q2']);
    expect(questProgress(st, { type: 'kill', kind: 'slime', champion: false })).toEqual([]);
    questProgress(st, { type: 'combo', n: 7 });
    expect(st.list[2].have).toBe(7);
    expect(questProgress(st, { type: 'combo', n: 12 }).map((q) => q.id)).toEqual(['q3']);
    expect(st.list.every(isDone)).toBe(true);
  });

  it('보상은 레벨이 오를수록, 지역 단계가 높을수록 크다', () => {
    const q = { id: 'q1', kind: 'kill' as const, target: 'wolf', need: 20, have: 20, tier: 4 };
    const a = questReward(q, 5, seededRng(1));
    const b = questReward(q, 20, seededRng(1));
    const c = questReward({ ...q, tier: 8 }, 20, seededRng(1));
    expect(b.exp).toBeGreaterThan(a.exp);
    expect(c.gold).toBeGreaterThan(b.gold);
    expect(c.exp).toBeGreaterThan(b.exp); // 앞선 지역일수록 경험치도 크다
  });

  it('저장 데이터 검증: 이상한 값은 버린다', () => {
    const st = sanitizeQuests({ done: 3, seq: 9, list: [{ id: 'q1', kind: 'kill', target: 'slime', need: 20, have: 999, tier: 1 }, { kind: 'hack' }, { kind: 'kill' }] });
    expect(st.list.length).toBe(1);
    expect(st.list[0].have).toBe(20);
    expect(st.done).toBe(3);
  });
});

describe('보스 다시 도전 단계', () => {
  it('잡으면 오르고 쓰러지면 내려간다 (0 ~ 10)', () => {
    const r = {};
    for (let i = 0; i < 15; i++) rankUp(r, 'golem');
    expect(r).toEqual({ golem: BOSS_RANK_MAX });
    rankDown(r, 'golem');
    expect(r).toEqual({ golem: BOSS_RANK_MAX - 1 });
    const z = {};
    rankDown(z, 'chief');
    expect(z).toEqual({ chief: 0 });
    expect(rankUp(z, 'slime')).toBe(0);
  });

  it('단계가 높을수록 세지고 보상도 커진다', () => {
    expect(bossRankScale(0)).toEqual({ hp: 1, atk: 1 });
    expect(bossRankScale(5).hp).toBeGreaterThan(bossRankScale(2).hp);
    expect(bossRankReward(4).bonusItem).toBe(0);
    expect(bossRankReward(5).bonusItem).toBe(2);
    expect(bossRankReward(10).bonusItem).toBe(3);
  });

  it('예전 저장은 잡은 횟수로 2단계까지 채운다', () => {
    const old = JSON.parse(JSON.stringify(newSave()));
    delete old.bossRank;
    old.codex.kills = { chief: 7, bigwolf: 1 };
    const d = normalizeSave(old)!;
    expect(d.bossRank).toEqual({ chief: 2, bigwolf: 1 });
    expect(sanitizeBossRanks({ chief: 99, hack: 3 })).toEqual({ chief: 10 });
  });
});

describe('버프', () => {
  it('레벨에 따라 열리고, 잠긴 것을 골라 두었으면 전투 함성', () => {
    expect(activeBuff('cry', 1)).toBe('cry');
    expect(activeBuff('counter', 24)).toBe('cry');
    expect(activeBuff('counter', 25)).toBe('counter');
    // 한 번에 여러 레벨이 올라도 빠뜨리지 않는다
    expect(buffsUnlockedBetween(7, 15).map((d) => d.id)).toEqual(['guard', 'gale']);
    expect(buffsUnlockedBetween(25, 60)).toEqual([]);
  });
  it('켜져 있는 시간이 대기시간의 절반을 넘지 않는다', () => {
    for (const id of BUFF_IDS) expect(BUFFS[id].ms / BUFFS[id].cooldown).toBeLessThan(0.5);
  });
  it('예전 보조 기술을 이어받고 이상한 값은 전투 함성', () => {
    expect(sanitizeBuff(undefined, 'dash')).toBe('gale');
    expect(sanitizeBuff(undefined, 'bomb')).toBe('infuse');
    expect(sanitizeBuff(undefined, 'guard')).toBe('guard');
    expect(sanitizeBuff('counter', 'dash')).toBe('counter');
    expect(sanitizeBuff('nope')).toBe('cry');
    expect(sanitizeBuff(undefined, 'toString')).toBe('cry');
    const { buff, ...rest } = newSave();
    const d = normalizeSave({ ...rest, rules: 13, aux: 'dash' })!;
    expect([buff, d.buff]).toEqual(['cry', 'gale']);
    expect(d.migrated).toContain('버프');
    // 옮긴 저장을 다시 읽어도 그대로이고 안내가 또 붙지 않는다
    const again = normalizeSave(JSON.parse(JSON.stringify(d)))!;
    expect([again.buff, again.migrated]).toEqual([d.buff, d.migrated]);
  });
});

import { MAPS, MARKERS } from '../src/data/maps';
describe('지도', () => {
  it('출구 글자가 몬스터·표시 글자와 겹치지 않는다 (겹치면 출구에 몬스터가 생긴다)', () => {
    const bad: string[] = [];
    for (const m of Object.values(MAPS)) for (const k of Object.keys(m.exits)) if (MARKERS.has(k)) bad.push(`${m.id}:${k}`);
    expect(bad).toEqual([]);
  });
});
