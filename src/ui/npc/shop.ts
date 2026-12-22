/**
 * 상인
 */
import { view, esc, show, type Actions } from '../panel';
import { POTION } from '../../config';
import { BASE_BY_ID, type Item, SLOT_LABEL } from '../../data/items';
import { MAPS } from '../../data/maps';
import { SHOP_GROUPS, shopGroups } from '../../data/shop';
import { INVENTORY_MAX, POTION_MAX, addItem, removeItem, run } from '../../state/game';
import { returnGems } from '../../systems/gems';
import { itemName, sellPrice } from '../../systems/items';
import { makeItem } from '../../systems/loot';
import { iconHtml, itemIcon } from '../icons';
import { deltaHtml, giveBackGems, itemMini } from '../items';
import { ui } from '../ui';

export function renderShop() {
  const s = run.save;
  const tabs = `<button class="tab ${view.shopTab === 'buy' ? 'on' : ''}" data-act="tab" data-tab="buy">사기</button>
    <button class="tab ${view.shopTab === 'sell' ? 'on' : ''}" data-act="tab" data-tab="sell">팔기</button>`;
  const acts: Actions = {
    tab: (el) => {
      view.shopTab = el.dataset.tab as typeof view.shopTab;
      view.confirm = null;
      renderShop();
    },
  };
  let body: string;
  if (view.shopTab === 'buy') {
    const potionRow = `<div class="row static"><span>물약 <small class="muted">최대 체력의 ${Math.round(POTION.healRatio * 100)}% 회복 · ${s.potions}/${POTION_MAX}</small></span>
      <button data-act="buyPotion" ${s.gold < POTION.price || s.potions >= POTION_MAX ? 'disabled' : ''}>${POTION.price} G</button></div>`;
    const itemRow = (id: string) => {
      const b = BASE_BY_ID[id];
      const preview: Item = { uid: 'p', base: id, rarity: 0, tier: b.tier, affixes: [], plus: 0 };
      return `<div class="row static">${iconHtml(id)}<span><span class="r0">${esc(b.name)}</span> <small class="muted">${esc(SLOT_LABEL[b.slot])} · ${esc(itemMini(preview))}</small>
        <br><small>${deltaHtml(preview)}</small></span>
        <button data-act="buy" data-id="${id}" ${s.gold < b.price ? 'disabled' : ''}>${b.price} G</button></div>`;
    };
    const rows = shopGroups(s.flags)
      .map((g) => `<h4>${esc(MAPS[g.zone].name)} <small class="muted">${BASE_BY_ID[g.items[0]].tier}단계 장비</small></h4>${g.items.map(itemRow).join('')}`)
      .join('');
    const more = SHOP_GROUPS.some((g) => g.flag && !s.flags[g.flag]) ? '<p class="muted small">🔒 우두머리를 쓰러뜨릴 때마다 새 장비가 들어옵니다.</p>' : '';
    body = `<div class="ui-scroll list">${potionRow}${more}${rows}</div>`;
    acts.buyPotion = () => {
      if (s.gold < POTION.price || s.potions >= POTION_MAX) return;
      s.gold -= POTION.price;
      s.potions++;
      renderShop();
    };
    acts.buy = (el) => {
      const b = BASE_BY_ID[el.dataset.id!];
      if (s.gold < b.price) return;
      if (s.inventory.length >= INVENTORY_MAX) {
        ui.toast('가방이 가득 찼습니다', 'warn');
        return;
      }
      s.gold -= b.price;
      addItem(makeItem(b.tier, Math.random, { baseId: b.id, rarity: 0 }));
      ui.toast(`${b.name}을(를) 샀습니다. 메뉴 → 장비에서 장착하세요`, 'good');
      renderShop();
    };
  } else {
    const rows = s.inventory
      .map((it) => {
        const armed = view.confirm === 'sell:' + it.uid;
        return `<div class="row static">${itemIcon(it)}<span><span class="r${it.rarity}">${esc(itemName(it))}</span> <small class="muted">${esc(itemMini(it))}</small>${it.gems?.length ? `<br><small class="muted">보석 ${it.gems.length}개는 주머니로 돌아옵니다</small>` : ''}</span>
          <button class="${armed ? 'danger' : ''}" data-act="sell" data-uid="${esc(it.uid)}">${armed ? '판매 확인' : `${sellPrice(it)} G`}</button></div>`;
      })
      .join('');
    const commons = s.inventory.filter((it) => it.rarity === 0);
    const bulk = commons.reduce((g, it) => g + sellPrice(it), 0);
    const bulkArmed = view.confirm === 'sellCommons';
    const bulkBtn = commons.length
      ? `<div class="btns"><button class="${bulkArmed ? 'danger' : ''}" data-act="sellCommons">${bulkArmed ? `정말 일반 ${commons.length}개 팔기 (${bulk} G)` : `일반 장비 모두 팔기 · ${commons.length}개 ${bulk} G`}</button></div>`
      : '';
    body = `${bulkBtn}<div class="ui-scroll list">${rows || '<div class="muted pad">팔 물건이 없습니다. (장착 중인 장비는 팔 수 없습니다)</div>'}</div>`;
    acts.sellCommons = () => {
      if (view.confirm !== 'sellCommons') {
        view.confirm = 'sellCommons';
        renderShop();
        return;
      }
      for (const it of commons) {
        if (!removeItem(it.uid)) continue;
        s.gold += sellPrice(it);
        returnGems(s.gems, it);
      }
      view.confirm = null;
      ui.toast(`일반 장비 ${commons.length}개를 ${bulk} G에 팔았습니다`, 'good');
      renderShop();
    };
    acts.sell = (el) => {
      const key = 'sell:' + el.dataset.uid;
      if (view.confirm !== key) {
        view.confirm = key;
        renderShop();
        return;
      }
      const it = removeItem(el.dataset.uid!);
      if (it) {
        s.gold += sellPrice(it);
        giveBackGems(it);
      }
      view.confirm = null;
      renderShop();
    };
  }
  show(
    `<div class="head"><div class="speaker">상인 브람</div><div class="gold">${s.gold} G</div></div><div class="head">${tabs}</div>${body}`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: `shop:${view.shopTab}` },
  );
}
