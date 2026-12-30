import { describe, expect, it } from 'vitest';
import type { Line } from '../src/data/chapters';
import { castOf } from '../src/data/foes';
import { LAKE } from '../src/data/lakeMap';
import { MAPS, SOLID, tileAt } from '../src/data/maps';
import { GARDEN_AT, PEOPLE, PERSON_BY_ID } from '../src/data/people';
import { exportCode, importCode, newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { accept, choose, errandAt, errandsIn, findErrand, giveReward, hasWord, newPeople, peopleMarks, peopleNotes, rescue, rewardText, sanitizePeople } from '../src/systems/people';
import { earnedTitles } from '../src/systems/titles';

LAKE.light(MAPS.lake, LAKE.fires.map((f) => f.id)); // 호수의 사람은 화톳불을 살려 가며 만난다
const sentences = (t: string) => (t.replace(/[「」…]/g, '').match(/[.!?]+/g) ?? []).length;

describe('글', () => {
  it('이야기와 같은 규칙: 두 문장 · 75자 · 다섯 개까지, 말하는 이는 그 사람', () => {
    for (const p of PEOPLE) {
      const sets: Line[][] = [p.hello, p.thanks ?? p.hello, p.errand.ask, p.errand.found, p.errand.back, p.errand.picks.map((o) => ({ who: p.name, text: o.reply })), [...p.chat.day, ...p.chat.night, p.errand.remind].map((text) => ({ who: p.name, text }))];
      sets.slice(0, 5).forEach((s) => expect(s.length).toBeLessThanOrEqual(5));
      for (const l of sets.flat()) {
        expect(sentences(l.text), l.text).toBeLessThanOrEqual(2);
        expect(l.text.length, l.text).toBeLessThanOrEqual(75);
        if (l.who) expect(l.who).toBe(p.name);
      }
      expect(p.errand.picks.length).toBeGreaterThan(1);
    }
  });
});

/** 시작 칸에서 걸어갈 수 있는 칸 */
function reach(map: keyof typeof MAPS, start: number[]) {
  const m = MAPS[map];
  const seen = new Set([start.join()]);
  const todo = [start];
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      const t = tileAt(m, x + dx, y + dy);
      if (!t || SOLID.has(t) || seen.has(k)) continue;
      seen.add(k);
      todo.push([x + dx, y + dy]);
    }
  }
  return seen;
}

describe('자리', () => {
  it('사람 · 발자국 · 데려다줄 곳 · 부탁의 자리에 걸어갈 수 있고 명소 안이다', () => {
    for (const p of PEOPLE) {
      const m = MAPS[p.map];
      const y0 = m.rows.findIndex((r) => r.includes('a'));
      const ok = reach(p.map, [m.rows[y0].indexOf('a'), y0]);
      for (const [x, y] of [[p.x, p.y], ...(p.trail ?? []), [p.errand.x, p.errand.y]]) expect(ok.has(`${x},${y}`), `${p.id} ${x},${y}`).toBe(true);
      for (const [id, x, y] of [[p.place, p.x, p.y], [p.errand.place, p.errand.x, p.errand.y]] as const) {
        const q = m.open!.places.find((o) => o.id === id)!;
        expect(Math.hypot(q.x - x, q.y - y), p.id).toBeLessThanOrEqual(q.r);
      }
      // 발자국은 화면 한두 개 거리마다 이어진다
      const pts = p.trail ? [...p.trail, [p.x, p.y]] : [];
      pts.slice(1).forEach((q, i) => expect(Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])).toBeLessThanOrEqual(14));
      // 짧은 거리만 데려온다
      if (p.bring) {
        expect(m.open!.stones.some((s) => s.x === p.bring!.x && s.y === p.bring!.y && s.name === p.bring!.name)).toBe(true);
        expect(Math.hypot(p.bring.x - p.x, p.bring.y - p.y)).toBeLessThanOrEqual(45);
      }
    }
  });
  it('요새에서 서는 자리와 밭은 빈 칸이다', () => {
    const free = (x: number, y: number) => !SOLID.has(tileAt(MAPS.town, Math.floor(x), Math.floor(y)));
    const spots = PEOPLE.flatMap((p) => [p.day, p.night]);
    for (const [x, y] of spots) expect(free(x, y), `${x},${y}`).toBe(true);
    // 한자리에 겹쳐 서지 않는다 (엉뚱한 사람에게 말을 걸지 않게)
    for (const at of ['day', 'night'] as const) PEOPLE.forEach((p, i) => PEOPLE.slice(i + 1).forEach((q) => expect(Math.hypot(p[at][0] - q[at][0], p[at][1] - q[at][1]), `${at} ${p.id} ${q.id}`).toBeGreaterThan(1)));
    // 요새에 놓는 것은 고를 것마다 그림이 있고 빈 칸에 선다
    for (const p of PEOPLE) if (p.decor) {
      expect(Object.keys(p.decor.picks).sort()).toEqual(p.errand.picks.map((o) => o.id).sort());
      expect(free(p.decor.x, p.decor.y - 0.1), p.id).toBe(true);
    }
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) expect(free(GARDEN_AT.x + dx, GARDEN_AT.y + dy)).toBe(true);
  });
});

describe('몬스터', () => {
  it('그 지역에 사는 몬스터만 나온다 (그림이 올라와 있어야 한다)', () => {
    for (const p of PEOPLE) {
      const cast = castOf(MAPS[p.map]);
      for (const k of p.ring ?? []) expect(cast.has(k), `${p.id} ${k}`).toBe(true);
      const there = castOf(MAPS[p.errand.map]);
      for (const k of (p.errand.waves ?? []).flat()) expect(there.has(k), `${p.id} ${k}`).toBe(true);
    }
  });
});

describe('진행', () => {
  it('구하기 → 부탁 → 찾기 → 고르기. 순서를 건너뛸 수 없고 보상은 한 번', () => {
    const s = newSave();
    const p = PERSON_BY_ID.farmer;
    const st = s.people;
    expect([accept(st, 'farmer'), findErrand(st, 'farmer'), choose(st, p, 'flower')]).toEqual([false, false, false]);
    expect([rescue(st, 'farmer'), rescue(st, 'farmer')]).toEqual([true, false]);
    expect(hasWord(st.farmer)).toBe(true);
    expect(errandsIn(st, 'field')).toHaveLength(0);
    expect(accept(st, 'farmer')).toBe(true);
    expect(errandsIn(st, 'field')).toEqual([p]);
    expect(errandAt(st, 'field', p.errand.x + 1, p.errand.y)).toBe(p);
    expect(errandAt(st, 'field', 5, 5)).toBeNull();
    expect(findErrand(st, 'farmer')).toBe(true);
    expect(choose(st, p, '없는 것')).toBe(false);
    expect(choose(st, p, 'flower')).toBe(true);
    // 마음이 바뀌면 다시 고를 수 있지만 보상은 없다
    expect(choose(st, p, 'crop')).toBe(false);
    expect(st.farmer).toEqual({ at: 4, pick: 'crop' });
  });
  it('보상은 재료와 보석뿐이다', () => {
    const s = newSave();
    for (const p of PEOPLE) for (const r of [p.reward, p.errand.reward]) {
      giveReward(s, r);
      expect(Object.keys(r).every((k) => ['materials', 'gems'].includes(k))).toBe(true);
      expect(rewardText(r)).not.toContain('undefined');
    }
    expect(Object.values(s.gems).reduce((a, b) => a! + b!, 0)).toBe(PEOPLE.length);
    expect(Object.keys(s.gems).every((k) => /^(ruby|sapphire|emerald|topaz)[123]$/.test(k))).toBe(true);
  });
  it('수첩: 가 본 지역의 소문, 맡은 부탁, 돌아가 알릴 일', () => {
    const s = { visited: [] as string[], people: newPeople() };
    expect(peopleNotes(s)).toEqual([]);
    s.visited.push('field');
    expect(peopleNotes(s)).toHaveLength(2);
    s.people.farmer.at = 2;
    expect(peopleNotes(s)[0]).toContain('들꽃 언덕');
    s.people.farmer.at = 4;
    expect(peopleNotes(s)).toHaveLength(1);
  });
  it('지도: 명소를 찾은 뒤의 사람, 맡은 부탁', () => {
    const st = newPeople();
    expect(peopleMarks(st, 'field', [])).toEqual([]);
    expect(peopleMarks(st, 'field', ['farm']).map((m) => [m.label, m.pin])).toEqual([['농부 마로', false]]);
    st.farmer.at = 2;
    expect(peopleMarks(st, 'field', []).map((m) => [m.label, m.pin])).toEqual([['씨앗 주머니', true]]);
    expect(peopleMarks(st, 'forest', ['farm'])).toEqual([]);
  });
  it('칭호: 초원 두 사람, 본편 열 사람 모두, 호수 네 사람', () => {
    const s = newSave();
    PEOPLE.filter((p) => p.map !== 'lake').forEach((p, i) => {
      expect(earnedTitles(s).includes('meadow')).toBe(i >= 2);
      expect(earnedTitles(s)).not.toContain('neighbor');
      s.people[p.id] = { at: 4, pick: p.errand.picks[0].id };
    });
    // 이미 받은 칭호는 새 사람이 늘어도 그대로다
    expect(earnedTitles(s)).toContain('neighbor');
    expect(earnedTitles(s)).not.toContain('north');
    for (const p of PEOPLE) s.people[p.id] = { at: 4, pick: p.errand.picks[0].id };
    expect(earnedTitles(s)).toContain('north');
  });
});

describe('저장', () => {
  it('하던 저장: 그대로 이어지고 두 사람은 기다리고 있다', () => {
    const old = JSON.parse(JSON.stringify({ ...newSave(), rules: 11, level: 41, gold: 77 }));
    delete old.people;
    const s = normalizeSave(old)!;
    expect([s.rules, s.level, s.gold]).toEqual([RULES_VERSION, 41, 77]);
    expect(s.people).toEqual(newPeople());
    expect(s.migrated).toContain('도움을 기다리는 사람');
    s.people.hunter = { at: 4, pick: 'bam' };
    expect(importCode(exportCode(s))!.people).toEqual(s.people);
  });
  it('초원 두 사람만 있던 저장: 구한 사람은 그대로, 새 사람은 기다린다', () => {
    const old = JSON.parse(JSON.stringify({ ...newSave(), rules: 12, people: { farmer: { at: 4, pick: 'crop' }, hunter: { at: 2, pick: '' } } }));
    const s = normalizeSave(old)!;
    expect(s.people).toEqual({ ...newPeople(), farmer: { at: 4, pick: 'crop' }, hunter: { at: 2, pick: '' } });
    expect(s.migrated).toContain('초원에서 구한 사람은 그대로');
  });
  it('이상한 값은 고친다', () => {
    expect(sanitizePeople('x')).toEqual(newPeople());
    expect(sanitizePeople({ farmer: { at: 9, pick: 'flower' }, hunter: { at: 4, pick: '?' } })).toEqual({ ...newPeople(), farmer: { at: 0, pick: '' }, hunter: { at: 3, pick: '' } });
  });
});
