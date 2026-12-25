/**
 * 메뉴 「장비」 탭
 */
import { view, esc, type Actions } from '../panel';
import { renderMenu } from './index';
import { SLOTS, SLOT_LABEL, type Slot, WEAPON_LABEL } from '../../data/items';
import { SETS, SET_OF_BASE } from '../../data/sets';
import { INVENTORY_MAX, equip, equippedItems, removeItem, run, stats, unequip } from '../../state/game';
import { setCounts } from '../../systems/build';
import { powerOf } from '../../systems/growth';
import { getBase, itemName, weaponTypeOf } from '../../systems/items';
import { itemIcon } from '../icons';
import { announceSets, gemDot, giveBackGems, itemBox, itemPopup, matsHtml, powerGain, socketActs } from '../items';
import { ui } from '../ui';

/** 캐릭터 양옆에 놓이는 순서 */
const LEFT: Slot[] = ['weapon', 'gloves', 'accessory', 'ring'];
const RIGHT: Slot[] = ['helmet', 'armor', 'boots'];

/** 장비창 위쪽: 내 모습 · 끼고 있는 장비 · 능력치 한 줄 */
export function dollHtml(): string {
  const s = run.save;
  const st = stats();
  const wt = weaponTypeOf(s.equip.weapon);
  const sets = SETS.map((set) => ({ set, n: setCounts(equippedItems())[set.id] ?? 0 })).filter((x) => x.n >= 2);
  const legend = SLOTS.some((sl) => (s.equip[sl]?.rarity ?? 0) >= 3);
  const box = (slot: Slot) => {
    const it = s.equip[slot];
    const label = slot === 'weapon' ? WEAPON_LABEL[wt] : SLOT_LABEL[slot];
    if (!it) return `<button class="eq" disabled><span class="gem-box empty">＋</span><span class="eq-txt"><span class="eq-slot">${label}</span><span class="muted">비어 있음</span></span></button>`;
    return `<button class="eq" data-act="sel" data-uid="${esc(it.uid)}" aria-label="${esc(itemName(it))}">${itemBox(it)}<span class="eq-txt"><span class="eq-slot">${label}${it.power ? ' <b class="pw">★</b>' : ''}</span>
      <span class="eq-name r${it.rarity}">${it.awk ? '각성한 ' : ''}${esc(getBase(it).name)}</span></span></button>`;
  };
  const cell = (label: string, v: string | number) => `<div><small>${label}</small><b>${v}</b></div>`;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  // 그림판: 128px 칸, 10번째 줄이 앞을 보고 서 있는 모습
  return `<div class="doll">
      <div class="eqs">${LEFT.map(box).join('')}</div>
      <div class="hero ${sets.some((x) => x.n >= 3) ? 'set' : legend ? 'lit' : ''}"><div class="hero-img" style="background-image:url(assets/lpc/knight-${wt === 'sword' ? 'sword' : 'bare'}.png);background-position-y:${-128 * 10}px"></div></div>
      <div class="eqs">${RIGHT.map(box).join('')}<div class="hero-pw"><small>전투력</small><b>${powerOf(st).toLocaleString('ko-KR')}</b></div></div>
    </div>
    <div class="statbar">${cell('공격', Math.round(st.atk))}${cell('방어', Math.round(st.def))}${cell('체력', Math.round(st.maxHp))}${cell('치명타', pct(st.crit))}${cell('공속', pct(st.attackSpeed))}${cell('이속', pct(st.moveSpeed))}</div>
    ${sets.map((x) => `<div class="setline">◆ ${esc(x.set.name)} 세트 ${x.n}/3 · ${esc(x.n >= 3 ? x.set.three.desc : x.set.two.desc)}</div>`).join('')}`;
}

export function bagTab(acts: Actions): string {
  const s = run.save;
  const counts: Record<string, number> = { all: s.inventory.length };
  for (const it of s.inventory) counts[getBase(it).slot] = (counts[getBase(it).slot] ?? 0) + 1;
  const chips = (['all', ...SLOTS] as const)
    .map((f) => `<button class="chip ${view.bagFilter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${f === 'all' ? '전체' : SLOT_LABEL[f]} ${counts[f] ?? 0}</button>`)
    .join('');
  const order = Object.fromEntries(SLOTS.map((sl, i) => [sl, i])) as Record<Slot, number>;
  const shown = s.inventory
    .filter((it) => view.bagFilter === 'all' || getBase(it).slot === view.bagFilter)
    .map((it) => ({ it, b: getBase(it), gain: powerGain(it) }))
    .sort((x, y) => order[x.b.slot] - order[y.b.slot] || y.b.tier - x.b.tier || y.it.rarity - x.it.rarity || y.it.plus - x.it.plus);
  const tiles = shown
    .map(
      ({ it, gain }) => `<button class="tile r${it.rarity}" data-act="sel" data-uid="${esc(it.uid)}" aria-label="${esc(itemName(it))}">
        ${itemIcon(it)}${it.plus ? `<span class="plus">+${it.plus}</span>` : ''}${gain > 0 ? '<span class="gain">▲</span>' : ''}${SET_OF_BASE[it.base] ? '<span class="setmark">세트</span>' : getBase(it).region ? '<span class="setmark reg">한정</span>' : ''}${it.gems?.length ? `<span class="gems">${it.gems.map((g) => gemDot(g, 'sm')).join('')}</span>` : ''}
      </button>`,
    )
    .join('');
  const empty = s.inventory.length
    ? '<div class="muted pad">이 종류의 장비가 없습니다.</div>'
    : '<div class="muted pad">가방이 비었습니다. 몬스터를 쓰러뜨려 장비를 모으세요.</div>';
  let pop = '';
  const selEq = SLOTS.map((sl) => s.equip[sl]).find((i) => i?.uid === view.selected);
  const selInv = s.inventory.find((i) => i.uid === view.selected);
  if (selEq) {
    pop = itemPopup(selEq, true, `<button data-act="unequip" data-slot="${getBase(selEq).slot}">해제</button><button data-act="unsel">닫기</button>`);
  } else if (selInv) {
    const armed = view.confirm === 'drop:' + selInv.uid;
    pop = itemPopup(
      selInv,
      false,
      `<button class="primary" data-act="equip" data-uid="${esc(selInv.uid)}">장착</button>
       <button class="${armed ? 'danger' : ''}" data-act="drop" data-uid="${esc(selInv.uid)}">${armed ? (selInv.gems?.length ? '정말 버리기 (보석은 돌려받음)' : '정말 버리기') : '버리기'}</button>
       <button data-act="unsel">닫기</button>`,
    );
  }
  const body = `
    ${dollHtml()}
    <div class="sub">가방 <b class="${s.inventory.length > INVENTORY_MAX ? 'lack' : ''}">${s.inventory.length}</b> / ${INVENTORY_MAX}${s.inventory.length >= INVENTORY_MAX ? ' <span class="lack small">가득 참</span>' : ''} <span class="muted small">▲ 더 강함</span>
      <span class="muted hint nw">${s.gold.toLocaleString('ko-KR')} G</span></div>
    <div class="chips by4">${chips}</div>
    <div class="ui-scroll"><div class="grid">${tiles}${view.bagFilter === 'all' ? '<span class="tile-empty"></span>'.repeat(Math.max(0, INVENTORY_MAX - shown.length)) : ''}</div>${shown.length ? '' : empty}
      <div class="sub small mats">재료: ${matsHtml(s.materials)}</div></div>${pop}`;
  acts.sel = (el) => {
    view.selected = el.dataset.uid || null;
    view.confirm = null;
    view.sock = null;
    renderMenu();
  };
  acts.unsel = () => {
    view.selected = null;
    view.confirm = null;
    view.sock = null;
    renderMenu();
  };
  acts.noop = () => {};
  acts.filter = (el) => {
    view.bagFilter = el.dataset.f as typeof view.bagFilter;
    renderMenu();
  };
  acts.equip = (el) => {
    const before = setCounts(equippedItems());
    equip(el.dataset.uid!);
    view.selected = null;
    view.sock = null;
    announceSets(before);
    renderMenu();
  };
  socketActs(acts, renderMenu);
  acts.unequip = (el) => {
    if (!unequip(el.dataset.slot as Slot)) ui.toast('가방이 가득 찼습니다', 'warn');
    view.selected = null;
    renderMenu();
  };
  acts.drop = (el) => {
    const key = 'drop:' + el.dataset.uid;
    if (view.confirm !== key) {
      view.confirm = key;
    } else {
      const it = removeItem(el.dataset.uid!);
      if (it) giveBackGems(it);
      view.selected = null;
      view.confirm = null;
    }
    renderMenu();
  };
  return body;
}
