/**
 * 메뉴 「수첩」 탭
 */
import { esc, type Actions } from '../panel';
import { MAPS } from '../../data/maps';
import { run } from '../../state/game';
import { currentGoal, sideNotes } from '../../systems/journal';
import { WAYPOINT_IDS } from '../../systems/travel';
import { renderMenu } from './index';

/** 수첩에서 단서를 펼친 목표 */
const cluesShown = new Set<string>();

export function journalTab(acts: Actions): string {
  const s = run.save;
  const goal = currentGoal(s.flags, s.deepest);
  const shown = cluesShown.has(goal.id);
  const notes = sideNotes(s.flags, { mercOwned: s.mercs.owned.length > 0, level: s.level });
  const places = WAYPOINT_IDS.filter((id) => s.visited.includes(id)).map((id) => esc(MAPS[id].name));
  const body = `<div class="ui-scroll">
    <h4>📜 지금 목표 · ${esc(goal.title)}</h4>
    <div class="journal-rumor">“${esc(goal.rumor)}”</div>
    ${shown
      ? `<div class="journal-clue"><b>단서</b> ${esc(goal.clue)}</div>`
      : '<div class="btns"><button data-act="clue">단서 더 보기 <small>헤맬 때만 펼쳐 보세요</small></button></div>'}
    ${notes.length ? `<h4>곁가지 소문</h4><ul class="journal-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <h4>가 본 곳 <small class="muted">${places.length} / ${WAYPOINT_IDS.length}</small></h4>
    <p class="small">${places.length ? places.join(' · ') : '<span class="muted">아직 없음</span>'}</p>
    <p class="muted small">지도 가장자리의 이정표가 어디로 이어지는지 알려 줍니다 (가 본 곳만 이름이 보임). 가시덤불 · 잔해 · 물 · 용암으로 막힌 길은 보스를 쓰러뜨리면 열립니다.</p>
  </div>`;
  acts.clue = () => {
    cluesShown.add(goal.id);
    renderMenu();
  };
  return body;
}
