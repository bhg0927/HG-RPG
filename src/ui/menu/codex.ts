/**
 * 메뉴 「도감」 탭
 */
import { esc, type Actions } from '../panel';
import { ITEM_BASES, SLOTS, SLOT_LABEL } from '../../data/items';
import { run } from '../../state/game';
import { CODEX_MASTER_KILLS, CODEX_MONSTERS, codexBonus } from '../../systems/codex';

export function codexTab(_acts: Actions): string {
  const s = run.save;
  const cb = codexBonus(s.codex);
  const mons = CODEX_MONSTERS.map((m) => {
    const n = s.codex.kills[m.kind] ?? 0;
    const star = n > 0 && (m.boss || n >= CODEX_MASTER_KILLS) ? ' ★' : '';
    return n > 0
      ? `<div class="row static"><span>${m.boss ? '👑 ' : ''}${esc(m.name)}${star} <small class="muted">${esc(m.where)}</small></span><span class="small">${n.toLocaleString('ko-KR')}마리</span></div>`
      : `<div class="row static"><span class="muted">??? <small>${esc(m.where)}</small></span><span class="muted small">-</span></div>`;
  }).join('');
  const bySlot = SLOTS.map((slot) => {
    const all = ITEM_BASES.filter((b) => b.slot === slot);
    const got = all.filter((b) => s.codex.items.includes(b.id)).length;
    return `${SLOT_LABEL[slot]} ${got}/${all.length}`;
  }).join(' · ');
  const nextItems = 5 - (cb.items % 5);
  const body = `<div class="ui-scroll">
    <p class="small">몬스터 <b>${cb.monsters} / ${cb.monstersTotal}</b> → 공격력 +${(cb.atkPct * 100).toFixed(1)}%<br>
    장비 <b>${cb.items} / ${cb.itemsTotal}</b> → 체력 +${Math.round(cb.hpPct * 100)}% <span class="muted">(다음 보너스까지 ${nextItems}종)</span><br>
    <span class="muted">${esc(bySlot)}</span></p>
    <p class="muted small">새 몬스터를 잡거나 새 장비를 손에 넣으면 영원히 강해집니다. 일반 몬스터는 ${CODEX_MASTER_KILLS}마리를 잡으면 ★</p>
    <div class="list">${mons}</div></div>`;
  return body;
}
