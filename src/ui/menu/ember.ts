/**
 * 메뉴 「스킬 → 각인」: 최고 레벨 뒤의 잔불 각인
 */
import { esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { changed, persist, run } from '../../state/game';
import { canInvest, EMBER_BREAK_DMG, EMBER_BREAK_EVERY, EMBER_DEFS, EMBER_STATS, emberBreaks, emberExpFor, emberLeft, emberSpent, invest, type EmberStat } from '../../systems/ember';
import { MAX_LEVEL } from '../../systems/progression';
import { meter } from '../parts';
import { ui } from '../ui';
import { renderMenu } from './index';

export function emberPart(acts: Actions): string {
  const s = run.save;
  const e = s.ember;
  if (s.level < MAX_LEVEL && e.earned <= 0) {
    return `<div class="ui-scroll"><div class="empty-note big">레벨 ${MAX_LEVEL}에 열립니다<br><small>최고 레벨 뒤에도 경험치로 끝없이 강해지는 「잔불 각인」입니다.</small>${meter(s.level / MAX_LEVEL, '#ff9a3c', `Lv ${s.level} / ${MAX_LEVEL}`)}</div></div>`;
  }
  const left = emberLeft(e);
  const need = emberExpFor(e.earned);
  const into = emberSpent(e) % EMBER_BREAK_EVERY;
  const rows = EMBER_STATS.map((k) => {
    const d = EMBER_DEFS[k];
    const n = e.spent[k] ?? 0;
    return `<div class="card"><div class="c-main"><div class="c-title">${esc(d.name)}<small>${n} / ${d.max}</small></div>${meter(n / d.max, '#ff9a3c')}<p>${esc(d.per)}</p></div>
      <div class="c-side"><button class="primary" data-act="ember" data-k="${k}" ${canInvest(e, k) ? '' : 'disabled'}>+1</button></div></div>`;
  }).join('');
  acts.ember = (el) => {
    const r = invest(s.ember, el.dataset.k as EmberStat);
    if (!r.ok) return;
    changed();
    persist();
    if (r.broke) {
      sfx('legend');
      ui.banner(`잔불 돌파 ${emberBreaks(s.ember)}회!`, `주는 피해 +${Math.round(EMBER_BREAK_DMG * 100)}% (누적 +${Math.round(emberBreaks(s.ember) * EMBER_BREAK_DMG * 100)}%)`, '#ffb050');
    }
    renderMenu();
  };
  return `<div class="points ${left ? 'have' : ''}"><b>${left}</b><span>남은 포인트<small>레벨 ${MAX_LEVEL} 뒤의 경험치가 포인트가 됩니다</small></span></div>
    <div class="ember-bars"><small>다음 포인트</small>${meter(e.exp / need, 'var(--exp)', `${e.exp.toLocaleString('ko-KR')} / ${need.toLocaleString('ko-KR')}`)}
    <small>다음 돌파</small>${meter(into / EMBER_BREAK_EVERY, '#ff9a3c', `${into} / ${EMBER_BREAK_EVERY}점`)}</div>
    <p class="note">돌파 ${emberBreaks(e)}회, 주는 피해 +${Math.round(emberBreaks(e) * EMBER_BREAK_DMG * 100)}%</p>
    <div class="ui-scroll list">${rows}</div>`;
}
