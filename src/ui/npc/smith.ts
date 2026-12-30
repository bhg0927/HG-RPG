/**
 * 대장간: 강화(옮기기) · 제작 · 재련 · 보석 · 거인 · 재료(분해 · 교환)
 */
import { view, esc, show, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { type MaterialId, MATERIALS, RECIPES, REROLL, REROLL_LOCK } from '../../data/crafting';
import { SWAP_RATE, SWAP_RATE_ORE } from '../../data/services';
import { failRefund, knownMaterials, salvage, swapMaterials, swapRate } from '../../systems/services';
import { GEMS, GEM_MAX_GRADE, GEM_TYPES, mergeGold } from '../../data/gems';
import { OWN_RARITY, RARITIES, SLOTS, SLOT_LABEL, STAT_LABEL, type Item, type Slot } from '../../data/items';
import { INVENTORY_MAX, addItem, changed, persist, removeItem, run } from '../../state/game';
import { addMaterials, canAfford, craftTier, pay, rerollAffixes } from '../../systems/crafting';
import { gemColor, gemKey, gemName, gemStat, merge, parseGem } from '../../systems/gems';
import { bulkSellable, canRise, riseCost, canTransfer, enhanceChance, enhanceCost, itemName, itemStats, transferCost, transferPlus } from '../../systems/items';
import { makeItem } from '../../systems/loot';
import { GIANTS, HEART_COST } from '../../data/giants';
import { POWER_BY_ID } from '../../data/powers';
import { beaten, GIANT_REGIONS, giantGear, tradeHearts } from '../../systems/giants';
import { lootHtml, iconHtml } from '../icons';
import { affixHtml, STAT_NAMES, costHtml, gainTag, giveBackGems, powerGain, formatStatShort, matsHtml, itemCard } from '../items';
import { ui } from '../ui';
import { meter, npcHead, goldHtml, subTabs } from '../parts';

/** 제작 목록에 보일 그림 */
const CRAFT_ART: Record<string, string> = { weapon: 'iron_sword', armor: 'chain_mail', axe: 'woodsman_axe', staff: 'apprentice_staff', accessory: 'copper_ring', helmet: 'guard_helm', gloves: 'hide_gloves', boots: 'leather_boots', ring: 'copper_band' };

/** 이 장비에서 잠근 줄 번호 */
const lockOf = (it: Item): number | null => (view.rerollLock?.uid === it.uid && it.affixes.length > 1 && view.rerollLock.i in it.affixes ? view.rerollLock.i : null);

export function renderSmith() {
  const s = run.save;
  // 「거인」은 심장석을 얻어 본 다음부터
  const giant = s.hearts > 0 || Object.keys(s.giants).length > 0;
  if (view.smithTab === 'giant' && !giant) view.smithTab = 'enhance';
  const refund = failRefund(s.flags);
  const tabs = (['enhance', 'craft', 'reroll', 'gem', ...(giant ? (['giant'] as const) : []), 'mat'] as const)
    .map((t) => `<button class="tab ${view.smithTab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${{ enhance: '강화', craft: '제작', reroll: '재련', gem: '보석', giant: '거인', mat: '재료' }[t]}</button>`)
    .join('');
  const acts: Actions = {
    tab: (el) => {
      view.smithTab = el.dataset.tab as typeof view.smithTab;
      view.confirm = null;
      renderSmith();
    },
  };
  // 「재료」 탭: 분해 · 교환
  acts.sub = (el) => {
    view.matSub = el.dataset.id as typeof view.matSub;
    view.confirm = null;
    renderSmith();
  };
  const matTabs = subTabs(view.matSub, [{ id: 'break', label: '장비 분해' }, { id: 'swap', label: '재료 교환' }]);
  let body = '';
  if (view.smithTab === 'enhance') {
    const rows = SLOTS.map((slot) => {
      const it = s.equip[slot];
      if (!it) return `<div class="card lock"><span class="gem-box empty">+</span><div class="c-main"><p>${SLOT_LABEL[slot]}: 장착한 장비 없음</p></div></div>`;
      const chance = enhanceChance(it.plus);
      const cost = enhanceCost(it);
      const maxed = chance <= 0;
      const now = itemStats(it);
      const up = itemStats({ ...it, plus: it.plus + 1 });
      const diff = maxed ? '' : ([['atk', '공격력'], ['def', '방어력'], ['hp', '체력'], ['mana', '마나'], ['manaRegen', '마나 회복']] as const).filter(([k]) => now[k] !== up[k]).map(([k, label]) => `${label} ${now[k]} → <b class="up">${up[k]}</b>`).join('  ');
      return itemCard(it, maxed ? '최대 강화' : `${diff}<br>${meter(chance, chance >= 0.7 ? '#6fae5c' : chance >= 0.4 ? '#d9a441' : '#d0583f', `성공 ${Math.round(chance * 100)}%`)}`, `<button class="price" data-act="enh" data-slot="${slot}" ${maxed || s.gold < cost ? 'disabled' : ''}>${maxed ? '완료' : `+${it.plus + 1} 강화<small>${goldHtml(cost)}</small>`}</button>`);
    }).join('');
    // 끼고 있는 장비마다: 가방에서 같은 부위 중 가장 많이 강화된 것
    const pairs = SLOTS.flatMap((slot) => {
      const to = s.equip[slot];
      if (!to) return [];
      const from = s.inventory.filter((it) => canTransfer(it, to)).sort((a, b) => b.plus - a.plus || transferCost(a, to, refund) - transferCost(b, to, refund))[0];
      return from ? [{ slot, from, to, cost: transferCost(from, to, refund) }] : [];
    });
    const moves = pairs
      .map(({ slot, from, to, cost }) => {
        const armed = view.confirm === `move:${from.uid}`;
        return itemCard(to, `가방의 <b class="r${from.rarity}">${esc(itemName(from))}</b> 에서<br>+${to.plus} → <b class="up">+${from.plus}</b> (원래 장비는 +0)`, `<button class="price ${armed ? 'danger' : ''}" data-act="move" data-slot="${slot}" ${s.gold < cost ? 'disabled' : ''}>${armed ? '한 번 더' : '옮기기'}<small>${goldHtml(cost)}</small></button>`);
      })
      .join('');
    // 승급: 8단계 장비 → 9단계. 서리 결정을 얻어 본 다음부터
    const rising = s.materials.rime === undefined ? [] : SLOTS.flatMap((slot) => (s.equip[slot] && canRise(s.equip[slot]!) ? [s.equip[slot]!] : []));
    const rises = rising
      .map((it) => {
        const cost = riseCost(it);
        const now = itemStats(it);
        const up = itemStats({ ...it, up: true });
        const diff = (Object.keys(now) as (keyof typeof now)[]).filter((k) => now[k] !== up[k]).map((k) => `${STAT_LABEL[k]} ${now[k]} → <b class="up">${up[k]}</b>`).join('  ');
        const armed = view.confirm === `rise:${it.uid}`;
        return itemCard(it, `${diff}<br>${costHtml(cost)}`, `<button class="price ${armed ? 'danger' : ''}" data-act="rise" data-uid="${esc(it.uid)}" ${canAfford(s, cost) ? '' : 'disabled'}>${armed ? '한 번 더' : '승급'}</button>`);
      })
      .join('');
    const riseHead = rises ? `<h4 class="sect">승급 <small>옵션 · 강화 · 보석은 그대로, 되돌리기 불가</small></h4>${rises}` : '';
    acts.rise = (el) => {
      const it = rising.find((x) => x.uid === el.dataset.uid);
      if (!it || !canAfford(s, riseCost(it))) return;
      if (view.confirm !== `rise:${it.uid}`) {
        view.confirm = `rise:${it.uid}`;
        renderSmith();
        return;
      }
      view.confirm = null;
      if (!pay(s, riseCost(it))) return;
      it.up = true;
      changed();
      persist();
      sfx('legend');
      ui.toast(`승급 완료: ${itemName(it)}`, 'good');
      renderSmith();
    };
    const head = moves ? `<h4 class="sect">강화 옮기기 <small>가방에서 가져오기, 실패 없음</small></h4>${moves}` : '';
    body = `<p class="note">장착 중인 장비 강화. 실패해도 단계 유지${refund ? ', <b>골드 절반 환급</b>' : ', 비용은 소모'}.${head ? '' : ' 벗은 장비의 강화가 더 높으면 여기서 옮기기 가능.'}</p>
      <div class="ui-scroll list">${riseHead}${head}${head || riseHead ? '<h4 class="sect">강화하기</h4>' : ''}${rows}</div>`;
    acts.move = (el) => {
      const p = pairs.find((x) => x.slot === el.dataset.slot);
      if (!p || s.gold < p.cost) return;
      if (view.confirm !== `move:${p.from.uid}`) {
        view.confirm = `move:${p.from.uid}`;
        renderSmith();
        return;
      }
      view.confirm = null;
      if (!transferPlus(p.from, p.to)) return;
      s.gold -= p.cost;
      changed();
      persist();
      sfx('success');
      ui.toast(`강화 이전 완료: ${itemName(p.to)}`, 'good');
      renderSmith();
    };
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
        const back = Math.floor(cost * refund);
        s.gold += back;
        ui.toast(`강화 실패… 쇠가 버티지 못했다${back ? ` (${back.toLocaleString('ko-KR')} G 돌려받음)` : ''}`, 'danger');
      }
      persist();
      renderSmith();
    };
  } else if (view.smithTab === 'craft') {
    const tier = craftTier(!!s.flags.chiefDefeated, s.deepest, !!s.flags.wolfDefeated, !!s.flags.golemDefeated, !!s.flags.hydraDefeated, !!s.flags.dragonDefeated, !!s.flags.stagDefeated);
    const rows = RECIPES.map((r) => {
      const full = s.inventory.length >= INVENTORY_MAX;
      const art = iconHtml(CRAFT_ART[r.id] ?? 'copper_ring');
      return `<div class="card"><span class="gem-box r1">${art}</span><div class="c-main"><div class="c-title">${esc(r.name)}<small>${tier}단계</small></div><p>${esc(r.desc)}</p><div class="cost">${costHtml(r)}</div></div>
        <div class="c-side"><button data-act="craft" data-id="${r.id}" class="${canAfford(s, r) && !full ? 'primary' : ''}" ${!canAfford(s, r) || full ? 'disabled' : ''}>${full ? '가득' : '제작'}</button></div></div>`;
    }).join('');
    body = `<p class="note">몬스터가 떨어뜨린 재료로 제작. 장비 단계는 우두머리를 쓰러뜨릴 때마다, 시련의 굴을 4층 내려갈 때마다 상승.${s.flags.dragonDefeated && !s.flags.stagDefeated ? ' 9단계는 고개의 우두머리를 쓰러뜨린 뒤.' : ''}</p>
      <div class="ui-scroll list">${rows}</div>`;
    acts.craft = (el) => {
      const r = RECIPES.find((x) => x.id === el.dataset.id);
      if (!r || !pay(s, r)) return;
      const item = makeItem(tier, Math.random, { slot: r.slot, weapon: r.weapon, minRarity: 1 });
      addItem(item);
      sfx(item.rarity >= 3 ? 'legend' : item.rarity >= 2 ? 'rare' : 'success');
      ui.toast(`${itemName(item)} 완성!`, 'item', RARITIES[item.rarity].color);
      persist();
      renderSmith();
    };
  } else if (view.smithTab === 'giant') {
    const full = s.inventory.length >= INVENTORY_MAX;
    const can = s.hearts >= HEART_COST && !full;
    const rows = GIANT_REGIONS.flatMap(giantGear).map((b) => {
      if (!beaten(s, b.region!)) return `<div class="card lock"><span class="gem-box">?</span><div class="c-main"><div class="c-title">???<small>${SLOT_LABEL[b.slot]} · ${b.tier}단계</small></div><p>${esc(GIANTS[b.region!]!.name)} 처치 필요</p></div></div>`;
      const pw = POWER_BY_ID[b.power!];
      const has = s.codex.items.includes(b.id);
      return `<div class="card"><span class="gem-box r2">${iconHtml(b.id)}</span><div class="c-main"><div class="c-title">${esc(b.name)}<small>${SLOT_LABEL[b.slot]} · ${b.tier}단계${has ? ' · 얻음' : ''}</small></div><p>★ ${esc(pw.name)} — ${esc(pw.desc)}</p></div>
        <div class="c-side"><button data-act="forge" data-id="${b.id}" class="${can ? 'primary' : ''}" ${can ? '' : 'disabled'}>${full ? '가득' : `만들기<small>심장석 ${HEART_COST}</small>`}</button></div></div>`;
    }).join('');
    body = `<p class="note">거인의 심장석 <b>${s.hearts}개</b>. ${HEART_COST}개로 원하는 거인 장비를 희귀 이상으로 제작. 잡아 본 거인의 장비만 가능, 심장석은 거인을 잡을 때마다 하나씩 획득.</p>
      <div class="ui-scroll list">${rows}</div>`;
    acts.forge = (el) => {
      if (s.inventory.length >= INVENTORY_MAX) return;
      const item = tradeHearts(s, el.dataset.id!, Math.random);
      if (!item) return;
      addItem(item);
      sfx('legend');
      ui.toast(`${itemName(item)} 완성!`, 'item', RARITIES[item.rarity].color);
      persist();
      renderSmith();
    };
  } else if (view.smithTab === 'mat' && view.matSub === 'break') {
    const back = (it: Item) => Object.entries(salvage(it)).map(([m, n]) => `<span class="nw">${lootHtml(m, 'mini-i')}${MATERIALS[m as MaterialId].name} ${n}</span>`).join(' ');
    const take = (it: Item) => {
      if (!removeItem(it.uid)) return;
      giveBackGems(it);
      addMaterials(s, salvage(it));
    };
    const rows = s.inventory
      .map((it) => {
        const armed = view.confirm === `break:${it.uid}`;
        return itemCard(it, `${gainTag(it)}<br>${back(it)}`, `<button class="${armed ? 'danger' : ''}" data-act="break" data-uid="${esc(it.uid)}">${armed ? '분해 확인' : '분해'}</button>`);
      })
      .join('');
    const groups = ([0, 1, 2] as const).map((r) => ({ r, items: s.inventory.filter((it) => it.rarity === r && bulkSellable(it, powerGain(it))) })).filter((g) => g.items.length);
    const bulk = groups.length
      ? `<div class="btns bulk">${groups.map((g) => { const armed = view.confirm === `bulk:${g.r}`; return `<button class="${armed ? 'danger' : ''}" data-act="breakBulk" data-r="${g.r}"><span class="r${g.r}">${RARITIES[g.r].name} ${g.items.length}개</span><small>${armed ? '한 번 더 눌러 분해' : '모두 분해'}</small></button>`; }).join('')}</div>`
      : '';
    body = `${matTabs}<p class="note">가방의 장비를 재료로 분해. 되돌리기 불가, 골드 없음. 한꺼번에 할 때는 더 강한 장비(▲) · 세트 · 강화한 장비 제외.</p>${bulk}
      <div class="ui-scroll list">${rows || '<div class="empty-note">가방에 장비 없음.</div>'}</div>`;
    acts.break = (el) => {
      const it = s.inventory.find((x) => x.uid === el.dataset.uid);
      if (!it) return;
      if (view.confirm !== `break:${it.uid}`) view.confirm = `break:${it.uid}`;
      else {
        view.confirm = null;
        take(it);
        sfx('success');
        persist();
      }
      renderSmith();
    };
    acts.breakBulk = (el) => {
      const g = groups.find((x) => x.r === Number(el.dataset.r));
      if (!g) return;
      if (view.confirm !== `bulk:${g.r}`) view.confirm = `bulk:${g.r}`;
      else {
        view.confirm = null;
        g.items.forEach(take);
        sfx('success');
        ui.toast(`${RARITIES[g.r].name} 장비 ${g.items.length}개 분해 완료`, 'good');
        persist();
      }
      renderSmith();
    };
  } else if (view.smithTab === 'mat') {
    const known = knownMaterials(s);
    const from = view.swapFrom && known.includes(view.swapFrom) ? view.swapFrom : known.reduce((a, b) => ((s.materials[b] ?? 0) > (s.materials[a] ?? 0) ? b : a));
    const have = s.materials[from] ?? 0;
    const chips = known.map((m) => `<button class="chip ${m === from ? 'on' : ''}" data-act="from" data-id="${m}">${lootHtml(m, 'mini-i')}${s.materials[m] ?? 0}</button>`).join('');
    const rows = known
      .filter((m) => m !== from)
      .map((m) => {
        const rate = swapRate(m);
        const btn = (n: number) => `<button data-act="swap" data-id="${m}" data-n="${n}" ${have < rate * n || (s.materials[m] ?? 0) + n > 999 ? 'disabled' : ''}>${n}개<small>${rate * n}개 내기</small></button>`;
        return `<div class="card"><span class="gem-box">${lootHtml(m)}</span><div class="c-main"><div class="c-title">${MATERIALS[m].name}<small class="nw">${s.materials[m] ?? 0}개</small></div><p>${MATERIALS[from].name} ${rate}개 → 1개</p></div><div class="c-side pair">${btn(1)}${btn(5)}</div></div>`;
      })
      .join('');
    body = `${matTabs}<p class="note">내놓을 재료 선택. ${SWAP_RATE}개를 다른 재료 하나로 바꾸고, 철광석은 ${SWAP_RATE_ORE}개 필요. 가 본 지역의 재료만 가능.</p>
      <div class="swap-row">${chips}</div><div class="ui-scroll list">${rows}</div>`;
    acts.from = (el) => {
      view.swapFrom = el.dataset.id as MaterialId;
      renderSmith();
    };
    acts.swap = (el) => {
      view.swapFrom = from;
      if (!swapMaterials(s, from, el.dataset.id as MaterialId, Number(el.dataset.n))) return;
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
        const pay = mergeGold(g);
        cells.push(`<div class="gemcell ${n ? '' : 'none'}">${lootHtml(k)}${n ? `<b>×${n}</b>` : ''}
          <small>+${GEMS[t].values[g - 1]}${GEMS[t].stat === 'crit' ? '%' : ''}</small>
          ${g < GEM_MAX_GRADE ? `<button class="${can && s.gold >= pay ? 'primary' : ''}" data-act="merge" data-k="${k}" ${can && s.gold >= pay ? '' : 'disabled'}>합치기<small>${pay} G</small></button>` : '<small class="top-g">최고 등급</small>'}</div>`);
      }
      return `<div class="gemrow"><div class="gemrow-h" style="color:${GEMS[t].color}">${GEMS[t].name} <small class="muted">${STAT_NAMES[GEMS[t].stat]}</small></div><div class="gemcells">${cells.join('')}</div></div>`;
    }).join('');
    body = `<p class="note">같은 보석 3개를 합쳐 한 등급 위 보석 1개로. 등급이 오를수록 수치 대폭 상승 (5등급 = 왕실의 보석). 박는 곳: 장비 창에서 희귀·전설 장비를 눌러 빈 홈.</p>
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
        ui.banner(`${gemName(up)} 완성!`, `${formatStatShort(gemStat(up)!.stat, gemStat(up)!.value)} — 장비 홈에 장착 가능`, gemColor(up));
      } else {
        sfx('success');
        ui.toast(`${gemName(up)} 완성`, 'good');
      }
      renderSmith();
    };
  } else {
    const rows = SLOTS.map((slot) => {
      const it = s.equip[slot];
      if (!it) return `<div class="card lock"><span class="gem-box empty">+</span><div class="c-main"><p>${SLOT_LABEL[slot]}: 장착한 장비 없음</p></div></div>`;
      const ok = it.rarity >= 1;
      const lock = lockOf(it);
      const cost = lock === null ? REROLL : REROLL_LOCK;
      // 줄이 하나뿐이면 잠글 까닭이 없다
      const lines = it.affixes.map((a, i) => (it.affixes.length > 1 ? `<button class="lockline ${lock === i ? 'on' : ''}" data-act="lock" data-slot="${slot}" data-i="${i}" aria-pressed="${lock === i}">${affixHtml(a, it.tier)}<i>${lock === i ? '잠금' : '잠그기'}</i></button>` : `<div>${affixHtml(a, it.tier)}</div>`)).join('');
      const card = itemCard(it, ok ? '' : '옵션 없음', `<button class="price" data-act="reroll" data-slot="${slot}" ${!ok || !canAfford(s, cost) ? 'disabled' : ''}>${ok ? `재련<small>${lock === null ? '전부 새로' : '잠근 줄 빼고'}</small>` : '고급 이상만'}</button>`);
      return `<div class="reroll">${card}${lines ? `<div class="locklines">${lines}</div>` : ''}</div>`;
    }).join('');
    const old = SLOTS.some((slot) => (s.equip[slot]?.rarity ?? 0) >= OWN_RARITY && !s.equip[slot]!.affixes.some((a) => a.own));
    body = `<p class="note">고급 이상 장비의 옵션 다시 뽑기. 옵션 줄을 누르면 그 줄은 잠기고 나머지만 변경. 괄호는 나올 수 있는 범위.${old ? ' 전용 옵션이 없는 희귀 · 전설은 재련하면 한 줄 추가.' : ''}</p>
      <div class="cost reroll-cost"><span>전부 ${costHtml(REROLL)}</span><span>한 줄 잠금 ${costHtml(REROLL_LOCK)}</span></div>
      <div class="ui-scroll list">${rows}</div>`;
    acts.lock = (el) => {
      const it = s.equip[el.dataset.slot as Slot];
      if (!it) return;
      const i = Number(el.dataset.i);
      view.rerollLock = lockOf(it) === i ? null : { uid: it.uid, i };
      renderSmith();
    };
    acts.reroll = (el) => {
      const it = s.equip[el.dataset.slot as Slot];
      if (!it || it.rarity < 1) return;
      const lock = lockOf(it);
      if (!pay(s, lock === null ? REROLL : REROLL_LOCK)) return;
      const kept = lock === null ? null : it.affixes[lock];
      it.affixes = rerollAffixes(it, Math.random, lock);
      if (kept) view.rerollLock = { uid: it.uid, i: it.affixes.indexOf(kept) };
      changed();
      persist();
      ui.toast(kept ? '나머지 옵션 새로 각인' : '새 옵션 각인', 'good');
      renderSmith();
    };
  }
  show(
    `${npcHead('smith', '대장장이 고른', '뭘 손봐 줄까?')}<div class="head many">${tabs}</div>
     <div class="mats">${matsHtml(s.materials)}</div>${body}`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: `smith:${view.smithTab}` },
  );
}
