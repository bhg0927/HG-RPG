/**
 * 메뉴 「수첩」 탭: 지금 목표 · 봉인석 여정 · 곁가지 소문
 */
import { esc, type Actions } from '../panel';
import { MAPS } from '../../data/maps';
import { run } from '../../state/game';
import { BOSSES } from '../../systems/awaken';
import { currentGoal, sideNotes } from '../../systems/journal';
import { PEOPLE } from '../../data/people';
import { peopleNotes, saved } from '../../systems/people';
import { clueNotes } from '../../systems/story';
import { WAYPOINT_IDS } from '../../systems/travel';
import { face } from '../parts';
import { renderMenu } from './index';

/** 단서를 펼친 목표 */
const cluesShown = new Set<string>();

/** 봉인석 파편을 지키는 보스 (이야기 순서) */
const TRAIL = [
  { boss: 'chief', flag: 'chiefDefeated' },
  { boss: 'bigwolf', flag: 'wolfDefeated' },
  { boss: 'golem', flag: 'golemDefeated' },
  { boss: 'hydra', flag: 'hydraDefeated' },
  { boss: 'dragon', flag: 'dragonDefeated' },
] as const;

export function journalTab(acts: Actions): string {
  const s = run.save;
  const goal = currentGoal(s.flags, s.deepest);
  const folk = peopleNotes(s);
  const notes = [...clueNotes(s), ...sideNotes(s.flags, { mercOwned: s.mercs.owned.length > 0, level: s.level })];
  const target = TRAIL.find((t) => t.flag === goal.boss);
  const now = TRAIL.findIndex((t) => !s.flags[t.flag]);
  const trail = TRAIL.map((t, i) => {
    const done = s.flags[t.flag];
    const name = done || i === now ? (BOSSES.find((b) => b.id === t.boss)?.short ?? '') : '???';
    return `<div class="${done ? 'done' : i === now ? 'now' : ''}">${face(t.boss, done || i === now ? '' : 'unknown')}<small>${esc(name)}</small></div>`;
  }).join('');
  const places = WAYPOINT_IDS.map((id) => (s.visited.includes(id) ? `<span class="tag">${esc(MAPS[id].name)}</span>` : '<span class="tag off">???</span>')).join('');
  acts.clue = () => {
    cluesShown.add(goal.id);
    renderMenu();
  };
  return `<div class="ui-scroll">
    <div class="quest-page">
      ${target ? face(target.boss, 'huge') : ''}
      <small>지금 목표</small><h3>${esc(goal.title)}</h3>
      <p>${esc(goal.rumor)}</p>
      ${cluesShown.has(goal.id) ? `<div class="clue"><b>단서</b>${esc(goal.clue)}</div>` : '<button data-act="clue">단서 펼치기</button>'}
    </div>
    <h4 class="sect">봉인석 파편 <small>${s.shards} / 5</small></h4><div class="trail">${trail}</div>
    ${folk.length ? `<h4 class="sect">사람과 부탁 <small>${saved(s.people).length} / ${PEOPLE.length}</small></h4><ul class="notes">${folk.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    ${notes.length ? `<h4 class="sect">곁가지 소문</h4><ul class="notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <h4 class="sect">가 본 곳 <small>${WAYPOINT_IDS.filter((id) => s.visited.includes(id)).length} / ${WAYPOINT_IDS.length}</small></h4><div class="tags">${places}</div>
    <p class="note">가시덤불, 잔해, 물, 용암으로 막힌 길은 보스를 쓰러뜨리면 열립니다. 지도 가장자리의 이정표가 가 본 곳의 이름을 알려 줍니다.</p>
  </div>`;
}
