/**
 * 구해 오는 사람들과의 대화: 구할 때 · 데려다준 뒤 · 부탁 · 요새의 잡담
 */
import { sfx } from '../../audio/sfx';
import { PERSON_BY_ID, type PersonDef, type PersonId } from '../../data/people';
import { persist, run } from '../../state/game';
import { isNight } from '../../systems/daytime';
import { accept, choose, errandAt, findErrand, giveReward, rescue, rewardText, STEP } from '../../systems/people';
import { earnedTitles, titleName } from '../../systems/titles';
import { ui } from '../ui';
import { playLines } from './story';

const nothing = () => {};

/** 요새에 함께 살게 됐다 */
function join(p: PersonDef) {
  if (!rescue(run.save.people, p.id)) return;
  giveReward(run.save, p.reward);
  persist();
  sfx('success');
  ui.banner(`${p.name} 구조!`, `요새에서 지냅니다 · ${rewardText(p.reward)}`, '#ffb0e0');
  if (ui.here === 'town') ui.hooks.folkHome();
  else ui.hooks.folk(p.id, 'saved');
}

/** 데려다줄 곳에 닿았다 */
export function broughtHome(id: PersonId) {
  const p = PERSON_BY_ID[id];
  playLines(p.name, p.thanks ?? p.hello, () => join(p));
}

export function talkPerson(id: PersonId) {
  const p = PERSON_BY_ID[id];
  const st = run.save.people[id];
  const e = p.errand;
  if (st.at === STEP.away) {
    if (!p.bring) return playLines(p.name, p.hello, () => join(p));
    return playLines(p.name, p.hello, nothing, [
      { label: '같이 갑시다', action: () => ui.hooks.folk(id, 'follow') },
      { label: '조금 뒤에', action: nothing },
    ]);
  }
  if (st.at === STEP.home) {
    return playLines(e.title, e.ask, nothing, [
      {
        label: '찾아보겠습니다',
        action: () => {
          accept(run.save.people, id);
          persist();
          ui.toast('부탁을 맡았습니다. 지도와 수첩에 자리가 표시됩니다', 'good');
        },
      },
      { label: '나중에', action: nothing },
    ]);
  }
  if (st.at === STEP.found) return pickOne(p);
  const list = isNight(run.save.clock) ? p.chat.night : p.chat.day;
  ui.dialog({
    speaker: p.name,
    text: st.at === STEP.asked ? e.remind : list[Math.floor(Math.random() * list.length)],
    choices: [{ label: '알겠습니다', action: nothing }, ...(st.at === STEP.done ? [{ label: e.again, action: () => pickOne(p) }] : [])],
  });
}

/** 부탁의 끝: 하나를 고른다. 보상은 처음 한 번 */
function pickOne(p: PersonDef) {
  const e = p.errand;
  const lines = run.save.people[p.id].at === STEP.done ? e.back.slice(-1) : e.back;
  playLines(e.title, lines, nothing, e.picks.map((o) => ({
    label: o.label,
    action: () => {
      const before = earnedTitles(run.save);
      const first = choose(run.save.people, p, o.id);
      if (first) giveReward(run.save, e.reward);
      persist();
      ui.hooks.folkHome();
      playLines(e.title, [{ who: p.name, text: o.reply }], () => {
        if (!first) return;
        sfx('success');
        ui.banner(`${e.title} 끝`, rewardText(e.reward), '#ffb0e0');
        for (const t of earnedTitles(run.save)) if (!before.includes(t)) ui.toast(`🏅 새 칭호 「${titleName(t)}」 (메뉴 → 능력에서 달기)`, 'item', '#ffd27a');
      });
    },
  })));
}

/** 부탁의 자리에서 살펴보기 */
export function lookErrand() {
  const p = ui.hereAt && errandAt(run.save.people, ui.here, ui.hereAt.x, ui.hereAt.y);
  if (!p) return;
  playLines(p.errand.title, p.errand.found, () => {
    if (!findErrand(run.save.people, p.id)) return;
    persist();
    sfx('success');
    ui.toast(`${p.errand.name}: 찾았습니다. 요새의 ${p.name}에게 알려 주세요`, 'good');
    ui.hooks.folk(p.id, 'found');
  });
}
