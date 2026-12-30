/**
 * 이야기 진행 (순수 함수): 요새에서 볼 장면, 찾은 단서, 촌장에게 한 대답
 */
import { type Answer, type Chapter, type ChapterId, CHAPTERS, type Clue, type ClueId, CLUES, type Echo, ECHOES, type Line } from '../data/chapters';
import { MAPS } from '../data/maps';

export interface StoryState {
  seen: ChapterId[];
  clues: ClueId[];
  forgave: Answer | '';
}
type Flags = Record<string, boolean>;

export const newStory = (): StoryState => ({ seen: [], clues: [], forgave: '' });

/** 지금 요새에서 보여 줄 장면: 아직 안 본 것 가운데 가장 앞 */
export const pendingChapter = (s: { flags: Flags; story: StoryState }): Chapter | null =>
  CHAPTERS.find((c) => s.flags[c.after] && !s.story.seen.includes(c.id) && (!c.when || (c.when === 'echo' ? s.story.clues.includes('echo1') : s.story.seen.includes('c5')))) ?? null;

/** 드래곤을 재우고 5장까지 들었다: 요새에 눈이 내린다 */
export const winterCame = (s: { flags: Flags; story: StoryState }) => !!s.flags.dragonDefeated && s.story.seen.includes('c5');

/** 아직 겨울이 물러가지 않았다 */
export const winterHere = (s: { flags: Flags; story: StoryState }) => winterCame(s) && !s.flags.namelessDefeated;

/** 균열에서 다음에 들릴 목소리 (모두 들었으면 null) */
export const nextEcho = (s: { flags: Flags; story: StoryState }): Echo | null => (s.flags.dragonDefeated && ECHOES.find((e) => !s.story.clues.includes(e.id))) || null;

/** 명소에서 찾은 단서 수 (균열의 목소리는 빼고) */
export const cluesFound = (st: StoryState) => CLUES.filter((c) => st.clues.includes(c.id)).length;

/** 촌장의 물음에 아직 답하지 않았다 */
export const unanswered = (st: StoryState) => st.seen.includes('c5') && !st.forgave;

/** 그 장의 말풍선. 단서로 나오는 줄은 하나까지 */
export function chapterLines(c: Chapter, clues: ClueId[], forgave: Answer | '' = ''): Line[] {
  const hit = c.lines.find((l) => l.clue && clues.includes(l.clue));
  return c.lines.filter((l) => (!l.clue || l === hit) && (!l.answer || l.answer === (forgave || 'no'))).map(({ who, text, mood }) => ({ who, text, mood }));
}

/** 살펴본 자리에서 가장 가까운 단서 */
export function clueAt(map: string, x: number, y: number): Clue | null {
  const d = (c: Clue) => Math.hypot(c.x + 0.5 - x, c.y + 0.5 - y);
  return CLUES.filter((c) => c.map === map && d(c) < 4).sort((a, b) => d(a) - d(b))[0] ?? null;
}

/** 단서를 처음 찾으면 참 */
export function findClue(st: StoryState, id: ClueId): boolean {
  if (st.clues.includes(id)) return false;
  st.clues.push(id);
  return true;
}

/** 수첩의 소문: 가 본 지역에 남은 단서 */
export const clueNotes = (s: { visited: string[]; story: StoryState }): string[] =>
  CLUES.filter((c) => s.visited.includes(c.map) && !s.story.clues.includes(c.id)).map((c) => `${MAPS[c.map].name} 「${MAPS[c.map].open!.places.find((p) => p.id === c.place)!.name}」에 옛 기사단의 흔적이 남아 있다고 한다.`);

/** 하던 저장: 이미 지나온 장은 본 것으로 (한꺼번에 틀지 않고 회관에 모아 둔다) */
export const passedChapters = (f: Flags): ChapterId[] => CHAPTERS.filter((c) => f[c.after] && !c.when).map((c) => c.id);

export function sanitizeStory(raw: unknown, flags: Flags): StoryState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof StoryState, unknown>>;
  const has = (v: unknown, id: string) => Array.isArray(v) && v.includes(id);
  const seen = CHAPTERS.filter((c) => flags[c.after] && has(r.seen, c.id)).map((c) => c.id);
  return { seen, clues: [...CLUES, ...(flags.dragonDefeated ? ECHOES : [])].filter((c) => has(r.clues, c.id)).map((c) => c.id), forgave: seen.includes('c5') && (r.forgave === 'yes' || r.forgave === 'no') ? r.forgave : '' };
}
