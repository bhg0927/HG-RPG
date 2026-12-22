/**
 * 대장간: 강화 · 제작 · 재련 · 보석
 */
import { view, esc, show, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { RECIPES, REROLL } from '../../data/crafting';
import { GEMS, GEM_MAX_GRADE, GEM_TYPES, mergeGold } from '../../data/gems';
import { RARITIES, SLOTS, SLOT_LABEL, type Slot } from '../../data/items';
import { INVENTORY_MAX, POTION_MAX, addItem, changed, persist, run } from '../../state/game';
import { canAfford, craftTier, pay, rerollAffixes } from '../../systems/crafting';
import { gemColor, gemKey, gemName, gemStat, merge, parseGem } from '../../systems/gems';
import { enhanceChance, enhanceCost, itemName, statLines } from '../../systems/items';
import { makeItem } from '../../systems/loot';
import { itemIcon, lootHtml } from '../icons';
import { STAT_NAMES, costHtml, formatStatShort, matsHtml } from '../items';
import { ui } from '../ui';

export function renderSmith() {
  const s = run.save;
  const tabs = (['enhance', 'craft', 'reroll', 'gem'] as const)
    .map((t) => `<button class="tab ${view.smithTab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${{ enhance: '강화', craft: '제작', reroll: '재련', gem: '보석' }[t]}</button>`)
    .join('');
  const acts: Actions = {
    tab: (el) => {
      view.smithTab = el.dataset.tab as typeof view.smithTab;
      renderSmith();
    },
  };
  let body = '';
  if (view.smithTab === 'enhance') {
    const rows = SLOTS.map((slot) => {
      const it = s.equip[slot];
      if (!it) return `<div class="row static"><span class="muted">${SLOT_LABEL[slot]}: 없음</span></div>`;
      const chance = enhanceChance(it.plus);
      const cost = enhanceCost(it);
      const maxed = chance <= 0;
      return `<div class="row static">${itemIcon(it)}<span><span class="r${it.rarity}">${esc(itemName(it))}</span><br>
        <small class="muted">${maxed ? '최대 강화' : `+${it.plus} → +${it.plus + 1} · 성공 ${Math.round(chance * 100)}% · 기본 능력치 +10%`}</small></span>
        <button data-act="enh" data-slot="${slot}" ${maxed || s.gold < cost ? 'disabled' : ''}>${maxed ? '완료' : `${cost} G`}</button></div>`;
    }).join('');
    body = `<p class="muted small">장착 중인 장비를 강화합니다. 실패해도 단계가 내려가지는 않지만 비용은 사라집니다.</p>
      <div class="ui-scroll list">${rows}</div>`;
    acts.enh = (el) => {
      const it = s.equip[el.dataset.slot as Slot];
      if (!it) return;
      const cost = enhanceCost(it);
      const chance = enhanceChance(it.plus);
      if (s.gold < cost || chance <= 0) return;
      s.gold -= cost;
      if (Math.random() < chance) {
        it.plus++;
        changed();
        sfx('success');
        ui.toast(`강화 성공! ${itemName(it)}`, 'good');
      } else {
        sfx('fail');
        ui.toast('강화 실패… 쇠가 버티지 못했다', 'danger');
      }
      persist();
      renderSmith();
    };
  } else if (view.smithTab === 'craft') {
    const tier = craftTier(!!s.flags.chiefDefeated, s.deepest, !!s.flags.wolfDefeated, !!s.flags.golemDefeated, !!s.flags.hydraDefeated, !!s.flags.dragonDefeated);
    const rows = RECIPES.map((r) => {
      const full = r.kind === 'potion' ? s.potions >= POTION_MAX : s.inventory.length >= INVENTORY_MAX;
      return `<div class="row static"><span>${esc(r.name)} <small class="muted">${esc(r.desc)}${r.kind === 'item' ? ` · ${tier}단계` : ''}</small><br>
        <small>${costHtml(r)}</small></span>
        <button data-act="craft" data-id="${r.id}" ${!canAfford(s, r) || full ? 'disabled' : ''}>${full ? '가득' : '제작'}</button></div>`;
    }).join('');
    body = `<p class="muted small">몬스터가 떨어뜨린 재료로 만듭니다. 장비 단계는 우두머리를 쓰러뜨릴 때마다, 시련의 굴을 4층 내려갈 때마다 오릅니다.</p>
      <div class="ui-scroll list">${rows}</div>`;
    acts.craft = (el) => {
      const r = RECIPES.find((x) => x.id === el.dataset.id);
      if (!r || !pay(s, r)) return;
      if (r.kind === 'potion') {
        s.potions = Math.min(POTION_MAX, s.potions + 1);
        ui.toast('물약을 달였습니다', 'good');
      } else {
        const item = makeItem(tier, Math.random, { slot: r.slot, weapon: r.weapon, minRarity: 1 });
        addItem(item);
        sfx(item.rarity >= 3 ? 'legend' : item.rarity >= 2 ? 'rare' : 'success');
        ui.toast(`${itemName(item)} 완성!`, 'item', RARITIES[item.rarity].color);
      }
      persist();
      renderSmith();
    };
  } else if (view.smithTab === 'gem') {
    const rows = GEM_TYPES.map((t) => {
      const cells = [];
      for (let g = 1; g <= GEM_MAX_GRADE; g++) {
        const k = gemKey(t, g);
        const n = s.gems[k] ?? 0;
        const can = g < GEM_MAX_GRADE && n >= 3;
        cells.push(`<div class="gemcell ${n ? '' : 'none'}">${lootHtml(k)}<small>${g}등급</small><b>${n}</b>
          <small class="muted">+${GEMS[t].values[g - 1]}${GEMS[t].stat === 'crit' ? '%' : ''}</small>
          ${g < GEM_MAX_GRADE ? `<button data-act="merge" data-k="${k}" ${can && s.gold >= mergeGold(g) ? '' : 'disabled'}>합치기<br><small>${mergeGold(g)} G</small></button>` : ''}</div>`);
      }
      return `<div class="gemrow"><div class="gemrow-h" style="color:${GEMS[t].color}">${GEMS[t].name} <small class="muted">${STAT_NAMES[GEMS[t].stat]}</small></div><div class="gemcells">${cells.join('')}</div></div>`;
    }).join('');
    body = `<p class="muted small">같은 보석 3개를 합쳐 한 등급 위 보석 1개를 만듭니다. 등급이 오를수록 수치가 크게 뜁니다 (5등급 = 왕실의 보석). 박는 곳: 장비 창에서 희귀·전설 장비를 눌러 빈 홈.</p>
      <div class="ui-scroll">${rows}</div>`;
    acts.merge = (el) => {
      const k = el.dataset.k!;
      const g = parseGem(k)!.grade;
      if (s.gold < mergeGold(g)) return;
      const up = merge(s.gems, k);
      if (!up) return;
      s.gold -= mergeGold(g);
      persist();
      if (g + 1 >= 4) {
        sfx('legend');
        ui.banner(`${gemName(up)} 완성!`, `${formatStatShort(gemStat(up)!.stat, gemStat(up)!.value)} — 장비 홈에 박으세요`, gemColor(up));
      } else {
        sfx('success');
        ui.toast(`${gemName(up)}을(를) 만들었습니다`, 'good');
      }
      renderSmith();
    };
  } else {
    const rows = SLOTS.map((slot) => {
      const it = s.equip[slot];
      if (!it) return `<div class="row static"><span class="muted">${SLOT_LABEL[slot]}: 없음</span></div>`;
      const ok = it.rarity >= 1;
      const aff = statLines(it).affix.join(', ') || '옵션 없음';
      return `<div class="row static">${itemIcon(it)}<span><span class="r${it.rarity}">${esc(itemName(it))}</span><br><small class="muted">${esc(aff)}</small></span>
        <button data-act="reroll" data-slot="${slot}" ${!ok || !canAfford(s, REROLL) ? 'disabled' : ''}>${ok ? '재련' : '불가'}</button></div>`;
    }).join('');
    body = `<p class="muted small">고급 이상 장비의 랜덤 옵션을 다시 뽑습니다. 비용: ${costHtml(REROLL)}</p>
      <div class="ui-scroll list">${rows}</div>`;
    acts.reroll = (el) => {
      const it = s.equip[el.dataset.slot as Slot];
      if (!it || it.rarity < 1 || !pay(s, REROLL)) return;
      it.affixes = rerollAffixes(it, Math.random);
      changed();
      persist();
      ui.toast('새 옵션이 새겨졌습니다', 'good');
      renderSmith();
    };
  }
  show(
    `<div class="head"><div class="speaker">대장장이 고른</div><div class="gold">${s.gold} G</div></div><div class="head">${tabs}</div>
     <div class="sub small">${matsHtml(s.materials)}</div>${body}`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: `smith:${view.smithTab}` },
  );
}
