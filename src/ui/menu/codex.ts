/**
 * 메뉴 「도감」 탭: 몬스터와 장비를 작은 그림으로 늘어놓고, 누른 것만 아래에서 설명한다. 아직 못 본 것은 그림자
 */
import { view, esc, type Actions } from '../panel';
import { ITEM_BASES, SLOT_LABEL, SLOTS, type ItemBase } from '../../data/items';
import { MAPS } from '../../data/maps';
import { POWER_BY_ID } from '../../data/powers';
import { REGIONAL, REGIONS } from '../../systems/regional';
import { giantGear } from '../../systems/giants';
import { run } from '../../state/game';
import { CODEX_ITEM_STEP, CODEX_MASTER_KILLS, CODEX_MONSTERS, codexBonus, type CodexMonster } from '../../systems/codex';
import { iconHtml } from '../icons';
import { formatStatShort } from '../items';
import { face, meter, subTabs } from '../parts';
import { renderMenu } from './index';

export function codexTab(acts: Actions): string {
  const cb = codexBonus(run.save.codex);
  acts.sub = (el) => {
    view.codexSub = el.dataset.id as typeof view.codexSub;
    renderMenu();
  };
  const tabs = subTabs(view.codexSub, [
    { id: 'mon', label: `몬스터 ${cb.monsters}/${cb.monstersTotal}` },
    { id: 'item', label: `장비 ${cb.items}/${cb.itemsTotal}` },
  ]);
  return tabs + (view.codexSub === 'mon' ? monsters(acts, cb.atkPct) : items(acts, cb.items, cb.hpPct));
}

function monsters(acts: Actions, atkPct: number): string {
  const kills = (m: CodexMonster) => run.save.codex.kills[m.kind] ?? 0;
  const starred = (m: CodexMonster) => kills(m) > 0 && (m.boss || kills(m) >= CODEX_MASTER_KILLS);
  const pick = CODEX_MONSTERS.find((m) => m.kind === view.codexMon) ?? CODEX_MONSTERS[0];
  acts.look = (el) => {
    view.codexMon = el.dataset.id!;
    renderMenu();
  };
  const grid = (list: CodexMonster[]) =>
    `<div class="picks codex" style="--n:5">${list.map((m) => `<button class="${m === pick ? 'look' : ''}" data-act="look" data-id="${m.kind}" aria-label="${kills(m) ? esc(m.name) : '???'}">${starred(m) ? '<i class="star">★</i>' : ''}${face(m.kind, kills(m) ? '' : 'unknown')}</button>`).join('')}</div>`;
  const group = (title: string, list: CodexMonster[]) => `<h4 class="sect">${title} <small>${list.filter(kills).length} / ${list.length}</small></h4>${grid(list)}`;
  const n = kills(pick);
  const count = pick.boss
    ? `<p>${n ? `${n.toLocaleString('ko-KR')}회 처치` : '아직 만나지 못한 우두머리'}</p>`
    : meter(n / CODEX_MASTER_KILLS, starred(pick) ? '#e0b04a' : '#7da35a', starred(pick) ? `★ ${n.toLocaleString('ko-KR')}마리` : `${n} / ${CODEX_MASTER_KILLS}`);
  return `<div class="codex-sum"><span>새 몬스터를 잡을 때마다 영구 강화</span><span>공격력 <b>+${(atkPct * 100).toFixed(1)}%</b></span></div>
    <div class="ui-scroll">${group('우두머리', CODEX_MONSTERS.filter((m) => m.boss))}${group('몬스터', CODEX_MONSTERS.filter((m) => !m.boss))}</div>
    <div class="dock book"><div class="d-row">${face(pick.kind, n ? '' : 'unknown')}<div class="d-main"><div class="d-head"><b>${n ? esc(pick.name) : '???'}</b></div>
      <p><small>나오는 곳</small>${esc(pick.where)}</p>${count}</div></div></div>`;
}

/** 어디서 얻는지. 못 찾은 것도 알려 준다 (노리고 찾아갈 수 있게) */
function source(b: ItemBase): string {
  if (b.region) return `${MAPS[b.region].name}의 ${b.giant ? '거인' : b.king ? '강적' : '상자 · 야영지 · 몬스터'}`;
  if (b.sealed) return '각성한 우두머리';
  return b.bossOnly ? '우두머리' : '';
}

function items(acts: Actions, found: number, hpPct: number): string {
  const s = run.save;
  const has = (b: ItemBase) => s.codex.items.includes(b.id);
  acts.look = (el) => {
    view.codexItem = el.dataset.id!;
    renderMenu();
  };
  // 못 가 본 지역의 장비는 통째로 가린다
  const groups = [
    ...REGIONS.filter((r) => s.visited.includes(r)).map((r) => ({ title: `${MAPS[r].name} 한정`, list: [...REGIONAL[r], ...giantGear(r)] })),
    ...SLOTS.map((slot) => ({ title: SLOT_LABEL[slot], list: ITEM_BASES.filter((b) => b.slot === slot && !b.region) })),
  ];
  const all = groups.flatMap((g) => g.list);
  const pick = all.find((b) => b.id === view.codexItem) ?? all.find(has) ?? all[0];
  const known = has(pick);
  const power = pick.power ? POWER_BY_ID[pick.power] : null;
  const from = source(pick);
  const stat = Object.entries(pick.stats).map(([k, v]) => formatStatShort(k, v)).join(' · ');
  return `<div class="codex-sum"><span>다음 보너스까지 새 장비 ${CODEX_ITEM_STEP - (found % CODEX_ITEM_STEP)}종</span><span>체력 <b>+${Math.round(hpPct * 100)}%</b></span></div>
    <div class="ui-scroll">${groups.map((g) => `<h4 class="sect">${esc(g.title)} <small>${g.list.filter(has).length} / ${g.list.length}</small></h4>
      <div class="picks codex" style="--n:7">${g.list.map((b) => `<button class="${b === pick ? 'look' : ''} ${has(b) ? '' : 'none'}" data-act="look" data-id="${b.id}" aria-label="${has(b) ? esc(b.name) : '???'}"><span class="gem-box">${iconHtml(b.id)}</span></button>`).join('')}</div>`).join('')}</div>
    <div class="dock book"><div class="d-row"><span class="gem-box ${known ? '' : 'none'}">${iconHtml(pick.id)}</span><div class="d-main"><div class="d-head"><b>${known ? esc(pick.name) : '???'}</b><small>${SLOT_LABEL[pick.slot]} · ${pick.tier}단계</small></div>
      ${power ? `<p><small>★ ${esc(power.name)}</small>${esc(power.desc)}</p>` : known && stat ? `<p><small>기본</small>${esc(stat)}</p>` : ''}${from ? `<p><small>나오는 곳</small>${esc(from)}</p>` : known ? '' : '<p>아직 찾지 못한 장비</p>'}</div></div></div>`;
}
