/**
 * 메뉴 「장비」 탭: 위에 낀 것, 가운데 가방, 아래에 고른 장비의 비교와 단추
 */
import { HAS_CUTE, urlOf } from '../../scenes/cute';
import { view, esc, type Actions } from '../panel';
import { renderMenu } from './index';
import { SLOTS, SLOT_LABEL, type Slot } from '../../data/items';
import { SETS, SET_OF_BASE } from '../../data/sets';
import { settings } from '../../input/controls';
import { INVENTORY_MAX, equip, equippedItems, persist, removeItem, run, stats, unequip } from '../../state/game';
import { setCounts } from '../../systems/build';
import { powerOf } from '../../systems/growth';
import { getBase, itemName, weaponTypeOf } from '../../systems/items';
import { itemIcon } from '../icons';
import { goldHtml } from '../parts';
import { announceSets, gemDot, giveBackGems, itemBox, itemBrief, itemPopup, matsHtml, powerGain, socketActs } from '../items';
import { ui } from '../ui';

/** 위쪽 두 줄에 놓이는 순서 */
const ORDER: Slot[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'accessory', 'ring'];

/** 장비창 위쪽: 내 모습 · 끼고 있는 장비 (누르면 아래 가방이 그 부위만 보인다) */
function dollHtml(): string {
  const s = run.save;
  const wt = weaponTypeOf(s.equip.weapon);
  const count = setCounts(equippedItems());
  const sets = SETS.map((set) => ({ set, n: count[set.id] ?? 0 })).filter((x) => x.n >= 2);
  const legend = SLOTS.some((sl) => (s.equip[sl]?.rarity ?? 0) >= 3);
  const box = (slot: Slot) => {
    const it = s.equip[slot];
    const label = slot === 'weapon' ? '무기' : SLOT_LABEL[slot];
    return `<button class="eq ${view.bagFilter === slot ? 'look' : ''}" data-act="slotpick" data-slot="${slot}" aria-label="${label} ${it ? esc(itemName(it)) : '비어 있음'}">${it ? itemBox(it) : '<span class="gem-box empty">＋</span>'}<small>${label}${it?.power ? ' <i>★</i>' : ''}</small></button>`;
  };
  // 새 그림은 64px 칸, 일곱째 줄이 앞을 보고 서 있는 모습
  const kind = wt === 'sword' ? 'hero' : 'hero-bare';
  const me = HAS_CUTE ? `<div class="hero-img cute" style="background-image:url('${urlOf(kind)}')"></div>${s.equip.weapon ? `<span class="hero-wp">${itemIcon(s.equip.weapon)}</span>` : ''}` : '';
  // 그림판: 128px 칸, 10번째 줄이 앞을 보고 서 있는 모습
  return `<div class="doll">
      <div class="hero ${sets.some((x) => x.n >= 3) ? 'set' : legend ? 'lit' : ''}">${me || `<div class="hero-img" style="background-image:url(assets/lpc/knight-${wt === 'sword' ? 'sword' : 'bare'}.png);background-position-y:${-128 * 10}px"></div>`}</div>
      <div class="eqs">${ORDER.map(box).join('')}<div class="hero-pw"><small>전투력</small><b>${powerOf(stats()).toLocaleString('ko-KR')}</b></div></div>
    </div>
    ${sets.map((x) => `<div class="setline">◆ ${esc(x.set.name)} 세트 ${x.n}/3 · ${esc(x.n >= 3 ? x.set.three.desc : x.set.two.desc)}</div>`).join('')}`;
}

export function bagTab(acts: Actions): string {
  const s = run.save;
  const order = Object.fromEntries(ORDER.map((sl, i) => [sl, i])) as Record<Slot, number>;
  const shown = s.inventory
    .filter((it) => view.bagFilter === 'all' || getBase(it).slot === view.bagFilter)
    .map((it) => ({ it, b: getBase(it), gain: powerGain(it, settings.evenPlus) }))
    .sort((x, y) => order[x.b.slot] - order[y.b.slot] || y.b.tier - x.b.tier || y.it.rarity - x.it.rarity || y.it.plus - x.it.plus);
  const tiles = shown
    .map(
      ({ it, gain }) => `<button class="tile r${it.rarity} ${it.uid === view.selected ? 'look' : ''}" data-act="sel" data-uid="${esc(it.uid)}" aria-label="${esc(itemName(it))}">
        ${itemIcon(it)}${it.plus ? `<span class="plus">+${it.plus}</span>` : ''}${gain > 0 ? '<span class="gain">▲</span>' : ''}${SET_OF_BASE[it.base] ? '<span class="setmark">세트</span>' : getBase(it).region ? '<span class="setmark reg">한정</span>' : ''}${it.gems?.length ? `<span class="gems">${it.gems.map((g) => gemDot(g, 'sm')).join('')}</span>` : ''}
      </button>`,
    )
    .join('');
  const selEq = SLOTS.map((sl) => s.equip[sl]).find((i) => i?.uid === view.selected);
  const selInv = s.inventory.find((i) => i.uid === view.selected);
  const sel = selEq ?? selInv;
  let dock = `<div class="dock"><p class="empty">${s.inventory.length ? '장비를 누르면 여기에서 비교<br>위쪽 칸을 누르면 그 부위만 표시' : '장비는 몬스터를 쓰러뜨려 획득'}</p></div>`;
  let pop = '';
  if (sel) {
    const armed = view.confirm === 'drop:' + sel.uid;
    const main = selEq
      ? `<button data-act="unequip" data-slot="${getBase(sel).slot}">해제</button>`
      : `<button class="primary" data-act="equip" data-uid="${esc(sel.uid)}">장착</button>`;
    const drop = selEq ? '' : `<button class="${armed ? 'danger' : ''}" data-act="drop" data-uid="${esc(sel.uid)}">${armed ? (sel.gems?.length ? '정말? 보석은 돌려받음' : '정말 버리기') : '버리기'}</button>`;
    dock = `<div class="dock item r${sel.rarity}">${itemBrief(sel, !!selEq)}<div class="d-btns">${main}<button data-act="more">자세히</button>${drop}</div></div>`;
    if (view.itemMore) pop = itemPopup(sel, !!selEq, `${main}<button data-act="less">닫기</button>`);
  }
  const all = view.bagFilter === 'all';
  const full = s.inventory.length >= INVENTORY_MAX;
  const body = `
    ${dollHtml()}
    <div class="bag-head"><b>${all ? '가방' : `${view.bagFilter === 'weapon' ? '무기' : SLOT_LABEL[view.bagFilter as Slot]} ${shown.length}개`}</b>${all ? `<span class="${full ? 'lack' : ''}">${s.inventory.length} / ${INVENTORY_MAX}${full ? ' 가득 참' : ''}</span>` : '<button data-act="allbag">전체 보기</button>'}${settings.evenPlus ? '<button class="even-on" data-act="even" aria-label="강화 맞춰 비교 끄기">강화 맞춤 ✕</button>' : ''}<em>${goldHtml(s.gold)}</em></div>
    <div class="ui-scroll">${shown.length ? `<div class="grid">${tiles}</div>` : `<div class="empty-note">${s.inventory.length ? '이 부위의 다른 장비 없음' : '텅 빈 가방'}</div>`}
      <p class="note mats">${matsHtml(s.materials)}</p></div>${dock}${pop}`;
  acts.slotpick = (el) => {
    const slot = el.dataset.slot as Slot;
    const again = view.bagFilter === slot;
    view.bagFilter = again ? 'all' : slot;
    view.selected = again ? null : (s.equip[slot]?.uid ?? null);
    view.confirm = null;
    renderMenu();
  };
  acts.allbag = () => {
    view.bagFilter = 'all';
    view.selected = null;
    view.confirm = null;
    renderMenu();
  };
  acts.more = () => {
    view.itemMore = true;
    renderMenu();
  };
  acts.less = () => {
    view.itemMore = false;
    view.sock = null;
    view.confirm = null;
    renderMenu();
  };
  acts.sel = (el) => {
    view.selected = el.dataset.uid || null;
    view.confirm = null;
    view.sock = null;
    renderMenu();
    // 아래 설명 칸이 커지며 가려졌으면 보이는 곳으로
    document.querySelector('.ui-panel .tile.look')?.scrollIntoView({ block: 'nearest' });
  };
  acts.even = () => {
    settings.evenPlus = !settings.evenPlus;
    persist();
    renderMenu();
  };
  acts.noop = () => {};
  acts.equip = (el) => {
    const before = setCounts(equippedItems());
    equip(el.dataset.uid!);
    view.itemMore = false;
    view.sock = null;
    announceSets(before);
    renderMenu();
  };
  socketActs(acts, renderMenu);
  acts.unequip = (el) => {
    if (!unequip(el.dataset.slot as Slot)) ui.toast('가방 가득 참', 'warn');
    view.itemMore = false;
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
