/**
 * 메뉴 「도감」 탭: 몬스터와 장비를 그림으로. 아직 못 본 것은 그림자
 */
import { view, esc, type Actions } from '../panel';
import { ITEM_BASES, SLOT_LABEL, SLOTS } from '../../data/items';
import { run } from '../../state/game';
import { CODEX_ITEM_STEP, CODEX_MASTER_KILLS, CODEX_MONSTERS, codexBonus } from '../../systems/codex';
import { iconHtml } from '../icons';
import { face, meter, subTabs } from '../parts';
import { renderMenu } from './index';

export function codexTab(acts: Actions): string {
  const s = run.save;
  const cb = codexBonus(s.codex);
  acts.sub = (el) => {
    view.codexSub = el.dataset.id as typeof view.codexSub;
    renderMenu();
  };
  const tabs = subTabs(view.codexSub, [
    { id: 'mon', label: `몬스터 ${cb.monsters}/${cb.monstersTotal}` },
    { id: 'item', label: `장비 ${cb.items}/${cb.itemsTotal}` },
  ]);
  if (view.codexSub === 'mon') {
    const cell = (m: (typeof CODEX_MONSTERS)[number]) => {
      const n = s.codex.kills[m.kind] ?? 0;
      const star = n > 0 && (m.boss || n >= CODEX_MASTER_KILLS);
      return `<div class="mon ${n ? '' : 'none'} ${m.boss ? 'boss' : ''}">${star ? '<i class="star">★</i>' : ''}${face(m.kind, n ? '' : 'unknown')}
        <b>${n ? esc(m.name) : '???'}</b><small>${esc(m.where)}</small>${m.boss ? `<small class="kills">${n ? `${n}회 처치` : '-'}</small>` : meter(n / CODEX_MASTER_KILLS, star ? '#e0b04a' : '#7da35a', n.toLocaleString('ko-KR'))}</div>`;
    };
    return `${tabs}<div class="codex-sum">${meter(cb.monsters / cb.monstersTotal, '#7da35a')}<span>공격력 <b>+${(cb.atkPct * 100).toFixed(1)}%</b></span></div>
      <div class="ui-scroll"><p class="note">새 몬스터를 잡으면 영원히 강해집니다. ${CODEX_MASTER_KILLS}마리를 잡으면 ★</p>
      <h4 class="sect">우두머리</h4><div class="mons">${CODEX_MONSTERS.filter((m) => m.boss).map(cell).join('')}</div>
      <h4 class="sect">몬스터</h4><div class="mons">${CODEX_MONSTERS.filter((m) => !m.boss).map(cell).join('')}</div></div>`;
  }
  const groups = SLOTS.map((slot) => {
    const all = ITEM_BASES.filter((b) => b.slot === slot);
    const has = (id: string) => s.codex.items.includes(id);
    return `<h4 class="sect">${SLOT_LABEL[slot]} <small>${all.filter((b) => has(b.id)).length} / ${all.length}</small></h4>
      <div class="found">${all.map((b) => `<div class="${has(b.id) ? '' : 'none'}"><span class="gem-box">${iconHtml(b.id)}</span><small>${has(b.id) ? esc(b.name) : '???'}</small></div>`).join('')}</div>`;
  }).join('');
  return `${tabs}<div class="codex-sum">${meter(cb.items / cb.itemsTotal, '#5a86c4')}<span>체력 <b>+${Math.round(cb.hpPct * 100)}%</b></span></div>
    <div class="ui-scroll"><p class="note">새 장비를 손에 넣을수록 영원히 강해집니다. 다음 보너스까지 ${CODEX_ITEM_STEP - (cb.items % CODEX_ITEM_STEP)}종</p>${groups}</div>`;
}
