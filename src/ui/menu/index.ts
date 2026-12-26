/**
 * 메뉴 창의 틀: 위쪽 탭을 그리고 고른 탭의 내용을 붙인다.
 */
import { view, show, type Actions, type MenuTab } from '../panel';
import { persist, run } from '../../state/game';
import { emberLeft } from '../../systems/ember';
import { currentGoal } from '../../systems/journal';
import { giftReady } from '../../systems/mainRunes';
import { pointsLeft } from '../../systems/skills';
import { bagTab } from './bag';
import { codexTab } from './codex';
import { journalTab } from './journal';
import { settingsTab } from './settings';
import { skillsTab } from './skills';
import { statsTab } from './stats';

const TAB_BODY: Record<MenuTab, (acts: Actions) => string> = { bag: bagTab, skills: skillsTab, journal: journalTab, stats: statsTab, codex: codexTab, settings: settingsTab };

export function renderMenu() {
  const s = run.save;
  const pts = pointsLeft(s.level, s.skills) + emberLeft(s.ember) + (giftReady(s.techs, s.level) ? 1 : 0);
  const goal = currentGoal(s.flags, s.deepest);
  if (view.tab === 'journal' && s.journalSeen !== goal.id) {
    s.journalSeen = goal.id;
    persist();
  }
  const newGoal = s.journalSeen !== goal.id;
  const tabs = (['bag', 'skills', 'journal', 'stats', 'codex', 'settings'] as const)
    .map(
      (t) =>
        `<button class="tab ${view.tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${{ bag: '장비', skills: pts > 0 ? `스킬<span class="badge">${pts}</span>` : '스킬', journal: newGoal ? '수첩<span class="badge">!</span>' : '수첩', stats: '능력', codex: '도감', settings: '설정' }[t]}</button>`,
    )
    .join('');
  const acts: Actions = {
    tab: (el) => {
      view.tab = el.dataset.tab as typeof view.tab;
      view.selected = null;
      view.itemMore = false;
      view.confirm = null;
      view.importDraft = '';
      renderMenu();
    },
  };

  const body = TAB_BODY[view.tab](acts);
  // 작은 갈래나 부위를 바꾸면 맨 위부터 보여 준다
  const key = `menu:${view.tab}:${{ bag: view.bagFilter, skills: `${view.skillsSub}:${view.skillSlot}:${view.runeFor}`, stats: view.statsSub, codex: view.codexSub, journal: '', settings: view.settingsSub }[view.tab]}`;
  show(`<div class="head">${tabs}</div>${body}`, acts, { closable: true, wide: true, cls: 'keep', view: key });
}
