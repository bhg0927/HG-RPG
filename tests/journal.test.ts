import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/data/maps';
import { currentGoal, sideNotes, UNLOCK_NEWS } from '../src/systems/journal';
import { newSave, normalizeSave } from '../src/state/save';

const ORDER = ['chiefDefeated', 'wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated'] as const;

describe('모험 수첩', () => {
  it('보스를 잡을 때마다 목표가 다음으로 넘어간다', () => {
    const f: Record<string, boolean> = {};
    const ids = [currentGoal(f).id];
    for (const k of ORDER) {
      f[k] = true;
      ids.push(currentGoal(f).id);
    }
    expect(ids).toEqual(['chief', 'wolf', 'golem', 'hydra', 'dragon', 'deep']);
  });

  it('단서는 실제로 있는 지역 이름을 가리킨다', () => {
    const names = [...Object.values(MAPS).map((m) => m.name), '시련의 굴'];
    const f: Record<string, boolean> = {};
    for (const k of [null, ...ORDER]) {
      if (k) f[k] = true;
      const g = currentGoal(f, 3);
      const quoted = [...g.clue.matchAll(/「([^」]+)」/g)].map((m) => m[1]);
      expect(quoted.length, g.id).toBeGreaterThan(0);
      for (const q of quoted) expect(names, `${g.id}: ${q}`).toContain(q);
      expect(g.rumor.length).toBeGreaterThan(10);
    }
  });

  it('막힌 출구를 여는 보스마다 새 길 소식이 있다', () => {
    const flags = new Set(Object.values(MAPS).flatMap((m) => Object.values(m.exits)).map((e) => e.requires).filter(Boolean));
    for (const fl of flags) expect(UNLOCK_NEWS[fl!], fl).toBeTruthy();
  });

  it('곁가지 소문: 용병 · 지팡이', () => {
    expect(sideNotes({ wolfDefeated: true }, { mercOwned: false, level: 10 }).some((n) => n.includes('용병'))).toBe(true);
    expect(sideNotes({ wolfDefeated: true }, { mercOwned: true, level: 10 }).some((n) => n.includes('용병'))).toBe(false);
  });

  it('마지막으로 본 목표가 저장된다 (이상한 값은 버림)', () => {
    const s = newSave();
    s.journalSeen = 'golem';
    expect(normalizeSave(JSON.parse(JSON.stringify(s)))!.journalSeen).toBe('golem');
    expect(normalizeSave({ ...JSON.parse(JSON.stringify(s)), journalSeen: '<b>' })!.journalSeen).toBe('');
  });
});

describe('막힌 길 앞 말풍선', () => {
  it('막힌 길이 바로 지금 목표면 "지금 목표", 아니면 먼저 할 일을 알려 준다', async () => {
    const { blockedAdvice } = await import('../src/systems/journal');
    // 족장은 잡았고 늑대는 아직: 늪(골렘 필요)은 아직 이르다 → 먼저 늑대
    const f = { chiefDefeated: true };
    const swamp = blockedAdvice('golemDefeated', f);
    expect(swamp.isNow).toBe(false);
    expect(swamp.later).toContain('골렘');
    expect(swamp.next).toContain('늑대');
    expect(swamp.next).toContain('검은 숲');
    // 늑대까지 잡음: 광산 갱도(늑대 필요)는 이미 열렸고, 늪은 골렘이 지금 목표
    const now = blockedAdvice('golemDefeated', { chiefDefeated: true, wolfDefeated: true });
    expect(now.isNow).toBe(true);
    expect(now.next).toContain('지금 목표');
  });
});

it('조사: 족장을 · 늑대를 · 골렘을 · 히드라를', async () => {
  const { eulReul } = await import('../src/systems/travel');
  expect(['고블린 족장', '거대 늑대', '광산의 골렘', '늪의 히드라', '흑요 드래곤'].map(eulReul)).toEqual(['고블린 족장을', '거대 늑대를', '광산의 골렘을', '늪의 히드라를', '흑요 드래곤을']);
});
