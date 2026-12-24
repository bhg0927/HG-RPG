/**
 * 상인
 */
import { view, esc, show, type Actions } from '../panel';
import { POTION } from '../../config';
import { BASE_BY_ID, RARITIES, type Item } from '../../data/items';
import { MAPS } from '../../data/maps';
import { SHOP_GROUPS, shopGroups } from '../../data/shop';
import { INVENTORY_MAX, POTION_MAX, addItem, persist, removeItem, run, sellItem } from '../../state/game';
import { type MaterialId, MATERIALS } from '../../data/crafting';
import { FINE_ORE, SOLD_KEEP } from '../../data/rebuild';
import { RUNES } from '../../data/techs';
import { dayIndex, DAY_MS } from '../../systems/daytime';
import { gemName } from '../../systems/gems';
import { parseRune, runeDesc, runeName } from '../../systems/techs';
import { craftTier } from '../../systems/crafting';
import { buyBack, buyFine, buyMaterial, type FineGood, fineOf, knownMaterials, materialPrice } from '../../systems/rebuild';
import { bulkSellable, itemName, sellPrice } from '../../systems/items';
import { makeItem } from '../../systems/loot';
import { itemMini, gainTag, itemCard, powerGain } from '../items';
import { ui } from '../ui';
import { lootHtml } from '../icons';
import { npcHead, goldHtml } from '../parts';

const fineName = (g: FineGood) => (g.kind === 'gear' ? itemName(g.item!) : g.kind === 'gem' ? gemName(g.key!) : g.kind === 'rune' ? runeName(g.key!) : `철광석 ${FINE_ORE}개`);

function fineCard(g: FineGood, btn: string): string {
  if (g.item) return itemCard(g.item, `${esc(itemMini(g.item))}<br>${gainTag(g.item)}`, btn);
  const art = g.kind === 'rune' ? `<span class="rune" style="--g:${RUNES[parseRune(g.key!)!.type].color}">${parseRune(g.key!)!.grade}</span>` : `<span class="gem-box r2">${lootHtml(g.kind === 'gem' ? g.key! : 'ore')}</span>`;
  const desc = g.kind === 'rune' ? runeDesc(g.key!) : g.kind === 'gem' ? '희귀 · 전설 장비의 홈에 박습니다' : '브람이 평소에는 팔지 않는 것';
  return `<div class="card">${art}<div class="c-main"><div class="c-title">${esc(fineName(g))}</div><p>${esc(desc)}</p></div><div class="c-side">${btn}</div></div>`;
}

export function renderShop() {
  const s = run.save;
  const stage = s.town.built.shop;
  if ((view.shopTab === 'back' && stage < 1) || (view.shopTab === 'mat' && stage < 2) || (view.shopTab === 'fine' && stage < 3)) view.shopTab = 'buy';
  const tabs = `<button class="tab ${view.shopTab === 'buy' ? 'on' : ''}" data-act="tab" data-tab="buy">사기</button>
    <button class="tab ${view.shopTab === 'sell' ? 'on' : ''}" data-act="tab" data-tab="sell">팔기</button>${stage >= 1 ? `<button class="tab ${view.shopTab === 'back' ? 'on' : ''}" data-act="tab" data-tab="back">되사기</button>` : ''}${stage >= 2 ? `<button class="tab ${view.shopTab === 'mat' ? 'on' : ''}" data-act="tab" data-tab="mat">재료</button>` : ''}${stage >= 3 ? `<button class="tab ${view.shopTab === 'fine' ? 'on' : ''}" data-act="tab" data-tab="fine">귀한 것</button>` : ''}`;
  const acts: Actions = {
    tab: (el) => {
      view.shopTab = el.dataset.tab as typeof view.shopTab;
      view.confirm = null;
      renderShop();
    },
  };
  let body: string;
  if (view.shopTab === 'buy') {
    const potionRow = `<div class="card"><span class="gem-box">${lootHtml('potion')}</span><div class="c-main"><div class="c-title">물약<small>${s.potions} / ${POTION_MAX}</small></div><p>최대 체력의 ${Math.round(POTION.healRatio * 100)}% 회복</p></div>
      <div class="c-side"><button class="price" data-act="buyPotion" ${s.gold < POTION.price || s.potions >= POTION_MAX ? 'disabled' : ''}>${goldHtml(POTION.price)}</button></div></div>`;
    const itemRow = (id: string) => {
      const b = BASE_BY_ID[id];
      const preview: Item = { uid: 'p', base: id, rarity: 0, tier: b.tier, affixes: [], plus: 0 };
      return itemCard(preview, `${esc(itemMini(preview))}<br>${gainTag(preview)}`, `<button class="price" data-act="buy" data-id="${id}" ${s.gold < b.price ? 'disabled' : ''}>${goldHtml(b.price)}</button>`);
    };
    const rows = shopGroups(s.flags)
      .map((g) => `<h4 class="sect">${esc(MAPS[g.zone].name)} <small>${BASE_BY_ID[g.items[0]].tier}단계 장비</small></h4>${g.items.map(itemRow).join('')}`)
      .join('');
    const more = SHOP_GROUPS.some((g) => g.flag && !s.flags[g.flag]) ? '<p class="note">우두머리를 쓰러뜨릴 때마다 새 장비가 들어옵니다.</p>' : '';
    body = `<div class="ui-scroll list">${more}${potionRow}${rows}</div>`;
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
  } else if (view.shopTab === 'back') {
    const full = s.inventory.length >= INVENTORY_MAX;
    const rows = s.town.sold
      .map((it) => itemCard(it, `${esc(itemMini(it))}<br>${gainTag(it)}`, `<button class="price" data-act="back" data-uid="${esc(it.uid)}" ${full || s.gold < sellPrice(it) ? 'disabled' : ''}>${full ? '가득' : goldHtml(sellPrice(it))}</button>`))
      .join('');
    body = `<p class="note">최근에 판 장비 ${SOLD_KEEP}개를 판 값 그대로 되삽니다. 박혀 있던 보석은 팔 때 주머니로 돌아왔습니다.</p>
      <div class="ui-scroll list">${rows || '<div class="empty-note">최근에 판 장비가 없습니다.</div>'}</div>`;
    acts.back = (el) => {
      if (s.inventory.length >= INVENTORY_MAX) return;
      const it = buyBack(s, el.dataset.uid!);
      if (!it) return;
      addItem(it);
      persist();
      ui.toast(`${itemName(it)}을(를) 되샀습니다`, 'good');
      renderShop();
    };
  } else if (view.shopTab === 'mat') {
    const tier = craftTier(!!s.flags.chiefDefeated, s.deepest, !!s.flags.wolfDefeated, !!s.flags.golemDefeated, !!s.flags.hydraDefeated, !!s.flags.dragonDefeated);
    const price = materialPrice(tier);
    const rows = knownMaterials(s)
      .filter((m) => m !== 'ore')
      .map((m) => {
        const btn = (n: number) => `<button class="price" data-act="mat" data-id="${m}" data-n="${n}" ${s.gold < price * n || (s.materials[m] ?? 0) + n > 999 ? 'disabled' : ''}>${n}개<small>${goldHtml(price * n)}</small></button>`;
        return `<div class="card"><span class="gem-box">${lootHtml(m)}</span><div class="c-main"><div class="c-title">${MATERIALS[m].name}<small class="nw">${s.materials[m] ?? 0}개</small></div><p>${MATERIALS[m].from}</p></div><div class="c-side pair">${btn(1)}${btn(5)}</div></div>`;
      })
      .join('');
    body = `<p class="note">가 본 지역의 재료만 들여옵니다. 우두머리를 잡을수록 값이 오릅니다. 철광석은 팔지 않습니다.</p><div class="ui-scroll list">${rows}</div>`;
    acts.mat = (el) => {
      if (!buyMaterial(s, el.dataset.id as MaterialId, Number(el.dataset.n), tier)) return;
      persist();
      renderShop();
    };
  } else if (view.shopTab === 'fine') {
    const day = dayIndex(s.clock);
    const g = fineOf(day);
    const sold = s.town.fine >= day;
    const full = g.kind === 'gear' && s.inventory.length >= INVENTORY_MAX;
    const btn = `<button class="price" data-act="fine" ${sold || full || s.gold < g.price ? 'disabled' : ''}>${sold ? '샀음' : full ? '가득' : goldHtml(g.price)}</button>`;
    const left = Math.max(1, Math.ceil(((day + 1) * DAY_MS - s.clock) / 60000));
    body = `<p class="note">게임 속 하루에 하나씩 들여옵니다. 사지 않아도 아침이 오면 다른 물건으로 바뀝니다 (${left}분쯤 뒤).</p><div class="ui-scroll list">${fineCard(g, btn)}</div>`;
    acts.fine = () => {
      if (g.kind === 'gear' && s.inventory.length >= INVENTORY_MAX) return;
      const got = buyFine(s, day);
      if (!got) return;
      if (got.item) addItem(got.item);
      persist();
      ui.toast(`${fineName(got)}을(를) 샀습니다`, 'item', '#ffd27a');
      renderShop();
    };
  } else {
    const rows = s.inventory
      .map((it) => {
        const armed = view.confirm === 'sell:' + it.uid;
        return itemCard(it, `${esc(itemMini(it))}${it.gems?.length ? `<br>보석 ${it.gems.length}개는 주머니로 돌아옵니다` : `<br>${gainTag(it)}`}`, `<button class="price ${armed ? 'danger' : ''}" data-act="sell" data-uid="${esc(it.uid)}">${armed ? '판매 확인' : goldHtml(sellPrice(it))}</button>`);
      })
      .join('');
    // 등급별로 한 번에 팔기: 아껴 둘 만한 장비는 빼고 센다 (systems/items.ts 의 bulkSellable)
    const groups = ([0, 1, 2] as const)
      .map((rarity) => {
        const items = s.inventory.filter((it) => it.rarity === rarity && bulkSellable(it, powerGain(it)));
        return { rarity, items, sum: items.reduce((g, it) => g + sellPrice(it), 0) };
      })
      .filter((g) => g.items.length);
    const armed = groups.find((g) => view.confirm === `bulk:${g.rarity}`);
    const bulkBtn = groups.length
      ? `<div class="btns bulk">${groups.map((g) => `<button class="${g === armed ? 'danger' : ''}" data-act="sellBulk" data-r="${g.rarity}"><span class="r${g.rarity}">${RARITIES[g.rarity].name} ${g.items.length}개</span><small>${g === armed ? '한 번 더 눌러 팔기' : goldHtml(g.sum)}</small></button>`).join('')}</div>
        <p class="note">등급별로 한 번에 팔기. 더 강한 장비(▲) · 세트 · 강화했거나 보석을 박은 장비는 남깁니다.</p>`
      : '';
    body = `${bulkBtn}<div class="ui-scroll list">${rows || '<div class="empty-note">팔 물건이 없습니다.<br><small>장착 중인 장비는 팔 수 없습니다.</small></div>'}</div>`;
    acts.sellBulk = (el) => {
      const g = groups.find((x) => x.rarity === Number(el.dataset.r));
      if (!g) return;
      if (view.confirm !== `bulk:${g.rarity}`) {
        view.confirm = `bulk:${g.rarity}`;
        renderShop();
        return;
      }
      for (const it of g.items) {
        if (removeItem(it.uid)) sellItem(it);
      }
      view.confirm = null;
      ui.toast(`${RARITIES[g.rarity].name} 장비 ${g.items.length}개를 ${g.sum.toLocaleString('ko-KR')} G에 팔았습니다`, 'good');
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
        const { gems } = sellItem(it);
        if (gems) ui.toast(`박혀 있던 보석 ${gems}개를 주머니로 돌려받았습니다`, 'good');
      }
      view.confirm = null;
      renderShop();
    };
  }
  show(
    `${npcHead('merchant', '상인 브람', { buy: '좋은 물건 들어왔네!', sell: '값은 후하게 쳐 주지.', back: '아직 안 팔고 놔뒀다네.', mat: '필요한 건 다 구해다 주지.', fine: '오늘 딱 하나 구해 왔다네.' }[view.shopTab])}<div class="head">${tabs}</div>${body}`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: `shop:${view.shopTab}` },
  );
}
