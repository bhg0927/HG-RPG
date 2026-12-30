import { describe, expect, it } from 'vitest';
import { ANSWERS, CHAPTERS, CLUES, ECHOES, LEADER, ME, type Line } from '../src/data/chapters';
import { MAPS, SOLID, tileAt } from '../src/data/maps';
import { exportCode, importCode, newSave, normalizeSave, RULES_VERSION } from '../src/state/save';
import { chapterLines, clueAt, clueNotes, cluesFound, findClue, newStory, nextEcho, passedChapters, pendingChapter, sanitizeStory, unanswered } from '../src/systems/story';

const ALL = [...CLUES, ...ECHOES].map((c) => c.id);
const MAIN = CHAPTERS.filter((c) => !c.when);
const PEOPLE = [ME, '촌장 에드릭', '상인 브람', '대장장이 고른', '용병대장 하르크', LEADER];
const sentences = (t: string) => (t.replace(/[「」…]/g, '').match(/[.!?]+/g) ?? []).length;

describe('글', () => {
  it('말풍선은 두 문장 · 짧게, 한 번에 다섯 개까지', () => {
    const check = (lines: Line[], where: string) => {
      expect(lines.length, where).toBeLessThanOrEqual(5);
      for (const l of lines) {
        expect(sentences(l.text), l.text).toBeLessThanOrEqual(2);
        expect(l.text.length, l.text).toBeLessThanOrEqual(75);
        if (l.who) expect(PEOPLE).toContain(l.who);
      }
    };
    for (const c of CHAPTERS) {
      check(chapterLines(c, []), c.id);
      check(chapterLines(c, ALL), c.id);
    }
    for (const c of [...CLUES, ...ECHOES]) check(c.lines, c.id);
    for (const a of Object.values(ANSWERS)) check([a.line], 'answer');
  });
  it('단서를 찾으면 장마다 한 줄이 더 나오고, 없어도 큰 줄기는 같다', () => {
    for (const c of CHAPTERS.filter((x) => x.lines.some((l) => l.clue))) {
      const base = chapterLines(c, []);
      const more = chapterLines(c, ALL);
      expect(more.length).toBe(base.length + 1);
      expect(more.filter((l) => base.some((b) => b.text === l.text))).toEqual(base);
    }
    expect(chapterLines(CHAPTERS[4], ['helm']).some((l) => l.text.includes('투구'))).toBe(true);
    expect(new Set(CHAPTERS.flatMap((c) => c.lines.flatMap((l) => l.clue ?? [])))).toEqual(new Set(ALL.filter((id) => id !== 'echo1')));
  });
});

describe('긴 겨울의 결말', () => {
  it('재회는 겨울이 끝나야 열리고, 5장의 물음에 한 대답이 단장의 말에 비친다', () => {
    const c = CHAPTERS.find((x) => x.id === 'w4')!;
    const yes = chapterLines(c, [], 'yes').map((l) => l.text);
    const no = chapterLines(c, [], 'no').map((l) => l.text);
    expect(yes).toHaveLength(no.length);
    expect(yes.filter((t) => !no.includes(t))).toHaveLength(1);
    expect(chapterLines(c, []).map((l) => l.text)).toEqual(no);
    expect(c.after).toBe('namelessDefeated');
  });
});

describe('단서 자리', () => {
  it('명소 안이고, 입구에서 걸어갈 수 있는 칸이다', () => {
    for (const map of new Set(CLUES.map((c) => c.map))) {
      const m = MAPS[map];
      const y0 = m.rows.findIndex((r) => r.includes('a'));
      const start = [m.rows[y0].indexOf('a'), y0];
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
      for (const c of CLUES.filter((c) => c.map === map)) {
        expect(seen.has(`${c.x},${c.y}`), c.id).toBe(true);
        const p = m.open!.places.find((q) => q.id === c.place)!;
        expect(Math.hypot(p.x - c.x, p.y - c.y), c.id).toBeLessThanOrEqual(p.r);
        expect(clueAt(map, c.x + 0.5, c.y + 1)?.id).toBe(c.id);
      }
    }
    expect(clueAt('field', 5, 5)).toBeNull();
  });
});

describe('진행', () => {
  it('우두머리를 잡으면 그 장이 한 번 나온다. 여럿 밀렸으면 앞에서부터', () => {
    const s = newSave();
    expect(pendingChapter(s)).toBeNull();
    s.flags.chiefDefeated = s.flags.wolfDefeated = true;
    expect(pendingChapter(s)!.id).toBe('c1');
    s.story.seen.push('c1');
    expect(pendingChapter(s)!.id).toBe('c2');
    s.story.seen.push('c2');
    expect(pendingChapter(s)).toBeNull();
  });
  it('뒷이야기: 목소리를 들은 뒤, 여섯 채를 다 지은 뒤. 엔딩 전에는 없다', () => {
    const s = newSave();
    expect(nextEcho(s)).toBeNull();
    for (const c of MAIN) s.flags[c.after] = true;
    s.story.seen = [...MAIN.map((c) => c.id), 'w1']; // 첫눈은 tests/winter.test.ts
    expect(pendingChapter(s)).toBeNull();
    expect(nextEcho(s)!.id).toBe('echo1');
    findClue(s.story, 'echo1');
    expect(nextEcho(s)!.id).toBe('echo2');
    expect(pendingChapter(s)!.id).toBe('c6');
    s.story.seen.splice(-1, 0, 'c6'); // 저장은 장의 순서대로 적힌다
    findClue(s.story, 'echo2');
    expect(nextEcho(s)).toBeNull();
    expect(cluesFound(s.story)).toBe(0);
    expect(pendingChapter(s)).toBeNull();
    expect(normalizeSave(JSON.parse(JSON.stringify(s)))!.story).toEqual(s.story);
    expect(sanitizeStory({ clues: ['echo1'] }, {}).clues).toEqual([]);
  });
  it('소문은 가 본 지역의 못 찾은 단서만', () => {
    const s = { visited: ['field', 'volcano'], story: newStory() };
    expect(clueNotes(s)).toHaveLength(3);
    expect(findClue(s.story, 'shrine')).toBe(true);
    expect(findClue(s.story, 'shrine')).toBe(false);
    expect(clueNotes(s)).toHaveLength(2);
    expect(clueNotes(s).join()).not.toContain('위령비');
  });
});

describe('저장', () => {
  const old = (flags: Record<string, boolean>) => {
    const s = JSON.parse(JSON.stringify({ ...newSave(), rules: 10, level: 33, gold: 5, flags: { ...newSave().flags, ...flags } }));
    delete s.story;
    return s;
  };
  it('하던 저장: 지나온 장은 틀지 않고 회관에 모아 둔다', () => {
    const s = normalizeSave(old({ chiefDefeated: true, wolfDefeated: true }))!;
    expect(s.rules).toBe(RULES_VERSION);
    expect([s.level, s.gold]).toEqual([33, 5]);
    expect(s.story).toEqual({ seen: ['c1', 'c2'], clues: [], forgave: '' });
    expect(pendingChapter(s)).toBeNull();
    expect(s.migrated).toContain('2장은');
    s.flags.golemDefeated = true;
    expect(pendingChapter(s)!.id).toBe('c3');
  });
  it('엔딩을 본 저장: 촌장의 물음이 남아 있다', () => {
    const f = Object.fromEntries(CHAPTERS.map((c) => [c.after, true]));
    const s = normalizeSave(old(f))!;
    expect(s.story.seen).toEqual(passedChapters(f));
    expect(unanswered(s.story)).toBe(true);
    s.story.forgave = 'no';
    expect(unanswered(s.story)).toBe(false);
    expect(importCode(exportCode(s))!.story).toEqual(s.story);
  });
  it('이상한 값은 고친다', () => {
    expect(sanitizeStory({ seen: ['c1', 'c5', 'x'], clues: ['helm', 3], forgave: 'yes' }, { chiefDefeated: true })).toEqual({ seen: ['c1'], clues: ['helm'], forgave: '' });
    expect(sanitizeStory('x', {})).toEqual(newStory());
  });
});
