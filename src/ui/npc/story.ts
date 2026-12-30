/**
 * 이야기 장면: 화면 아래 말풍선을 한 장씩 넘긴다. 언제든 건너뛸 수 있다.
 */
import { sfx } from '../../audio/sfx';
import { type Answer, ANSWERS, type Chapter, type ClueId, CLUES, ECHOES, type Line, ME } from '../../data/chapters';
import { NAME_IDS, type NamePiece } from '../../data/names';
import { persist, run } from '../../state/game';
import { nameAt, nameSoFar } from '../../systems/names';
import { earnedTitles, titleName } from '../../systems/titles';
import { chapterLines, clueAt, cluesFound, findClue, nextEcho } from '../../systems/story';
import { face } from '../parts';
import { esc, show } from '../panel';
import { SPEAKER_FACE, ui } from '../ui';

interface Choice {
  label: string;
  action: () => void;
}

const CHOICE_GUARD_MS = 600;

/** 장면을 튼다. choices 가 있으면 마지막 장에서 고르게 하고 (건너뛰어도 고르는 장까지만 간다), 없으면 onDone */
export function playLines(title: string, lines: Line[], onDone: () => void, choices: Choice[] = [], i = 0) {
  const line = lines[i];
  const last = i >= lines.length - 1;
  const end = (then: () => void) => {
    ui.close();
    then();
  };
  const ask = last && choices.length > 0;
  const acts: Record<string, () => unknown> = {
    next: () => (last ? end(onDone) : playLines(title, lines, onDone, choices, i + 1)),
    skip: () => (choices.length ? playLines(title, lines, onDone, choices, lines.length - 1) : end(onDone)),
  };
  // 「다음」을 연달아 누르다 대답까지 눌러 버리지 않게, 고르는 단추는 잠깐 뒤부터 듣는다
  const from = performance.now() + CHOICE_GUARD_MS;
  choices.forEach((c, n) => (acts[`c${n}`] = () => performance.now() >= from && end(c.action)));
  const who = line.who ?? '';
  const dots = lines.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('');
  const buttons = ask
    ? `<div class="btns col">${choices.map((c, n) => `<button data-act="c${n}">${esc(c.label)}</button>`).join('')}</div>`
    : `<div class="sc-foot">${last ? '<span></span>' : '<button class="sc-skip" data-act="skip">건너뛰기</button>'}<button class="primary" data-act="next">${last ? '확인' : '다음'}</button></div>`;
  show(
    `<div class="sc-top"><small>${esc(title)}</small><span class="sc-dots">${dots}</span></div>
     <div class="sc-body ${who === ME ? 'me' : who ? '' : 'tell'}">${SPEAKER_FACE[who] ? face(SPEAKER_FACE[who], '', line.mood) : ''}<div>${who ? `<b>${esc(who)}</b>` : ''}<p>${esc(line.text)}</p></div></div>
     ${buttons}`,
    acts,
    { cls: 'dialog scene' },
  );
}

/** 한 장. 처음 보면 기록하고, 촌장의 물음에 아직 답하지 않았으면 고르게 한다 */
export function playChapter(c: Chapter, onDone: () => void) {
  const st = run.save.story;
  const lines = chapterLines(c, st.clues, st.forgave);
  const seen = () => {
    if (!st.seen.includes(c.id)) st.seen.push(c.id);
    persist();
  };
  if (c.id !== 'c5') return playLines(c.name, lines, () => { seen(); onDone(); });
  if (st.forgave) return playLines(c.name, [...lines, { who: ME, text: `${ANSWERS[st.forgave].label}.` }, ANSWERS[st.forgave].line], onDone);
  playLines(c.name, lines, onDone, (Object.keys(ANSWERS) as Answer[]).map((a) => ({
    label: ANSWERS[a].label,
    action: () => {
      seen();
      st.forgave = a;
      persist();
      playLines(c.name, [ANSWERS[a].line], onDone);
    },
  })));
}

/** 찾은 단서를 다시 읽는다 */
export function readClue(id: ClueId, onDone: () => void) {
  const c = [...CLUES, ...ECHOES].find((x) => x.id === id)!;
  playLines(c.name, c.lines, onDone);
}

/** 겨울의 이름이 새겨진 선돌 */
function readName(n: NamePiece) {
  playLines('이름 조각', n.lines, () => {
    const { names } = run.save.winter;
    if (names.includes(n.id)) return;
    const before = earnedTitles(run.save);
    names.push(n.id);
    names.sort((a, b) => NAME_IDS.indexOf(a) - NAME_IDS.indexOf(b));
    persist();
    sfx('legend');
    ui.banner(`이름 조각 「${n.letter}」`, `겨울의 이름 「${nameSoFar(names)}」 · ${n.move}: ${n.weak}`, '#9fe0ff');
    for (const t of earnedTitles(run.save)) if (!before.includes(t)) ui.toast(`🏅 새 칭호 「${titleName(t)}」 (메뉴 → 능력에서 달기)`, 'item', '#ffd27a');
    ui.hooks.nameFound(n.id);
  });
}

/** 명소에서 살펴보기 · 균열에 귀 기울이기 */
export function lookClue() {
  // 이름을 새긴 선돌이면 그것부터
  const stone = ui.hereAt && nameAt(ui.here, ui.hereAt.x, ui.hereAt.y);
  if (stone) return readName(stone);
  const echo = ui.here === 'deep';
  const c = echo ? nextEcho(run.save) : ui.hereAt && clueAt(ui.here, ui.hereAt.x, ui.hereAt.y);
  if (!c) return;
  readClue(c.id, () => {
    const st = run.save.story;
    if (!findClue(st, c.id)) return;
    persist();
    sfx('success');
    ui.toast(echo ? '🔎 촌장 에드릭에게 이 목소리 이야기 전하기' : `🔎 옛 기사단의 단서 ${cluesFound(st)} / ${CLUES.length}`, 'good', '#ffe9b8');
    ui.hooks.clueFound(c.id);
  });
}
