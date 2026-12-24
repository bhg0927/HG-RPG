/**
 * 용병대장
 */
import { esc, show, type Actions } from '../panel';
import { WEAPON_LABEL } from '../../data/items';
import { MERCS, MERC_COMBOS, MERC_IDS, MERC_PARTY2_LEVEL, MERC_SKILL_TRAIN, MERC_TRAIN_MAX, MERC_UNLOCK_TEXT, type MercId } from '../../data/mercs';
import { INVENTORY_MAX, persist, run, stats, weaponType } from '../../state/game';
import { getBase, itemName } from '../../systems/items';
import { activeCombos, gearBonus, mercDamage, mercInterval, mercSkillCooldown, partyMax, toggleParty, trainCost } from '../../systems/mercs';
import { trainBones } from '../../systems/rebuild';
import { ui } from '../ui';
import { itemBox, itemCard } from '../items';
import { goldHtml, face, meter, npcHead } from '../parts';

export function renderCaptain(pickFor: MercId | null = null) {
  const s = run.save;
  const m = s.mercs;
  const atk = stats().atk;
  const max = partyMax(s.level);
  const w = weaponType();
  if (pickFor) return renderMercGearPick(pickFor);
  const rows = MERC_IDS.map((id: MercId) => {
    const d = MERCS[id];
    const owned = m.owned.includes(id);
    const unlocked = !!s.flags[d.unlock];
    const lv = m.train[id] ?? 0;
    const skillOn = lv >= MERC_SKILL_TRAIN && owned;
    const card = (cls: string, lines: string, foot: string) => `<div class="merc ${cls}"><div class="m-top">${face(id, unlocked ? '' : 'unknown')}<div class="c-main"><div class="c-title">${unlocked ? esc(d.name) : '???'}<small>${d.ranged ? '원거리' : '근접'}</small></div>${lines}</div></div>${foot}</div>`;
    const skillLine = `<div class="m-skill ${skillOn ? 'on' : ''}"><b>${esc(d.skill.name)}</b><small>${skillOn ? `대기 ${(mercSkillCooldown(id, s.level) / 1000).toFixed(0)}초` : `훈련 ${MERC_SKILL_TRAIN}단계에 열림`}</small><p>${esc(d.skill.desc)}</p></div>`;
    if (!unlocked) return card('lock', `<p>${MERC_UNLOCK_TEXT[d.unlock]} 합류</p>`, '');
    if (!owned) {
      return card('', `<p>${esc(d.desc)}</p><p>피해 ${mercDamage(atk, id, 0)}, ${(mercInterval(id, 0) / 1000).toFixed(1)}초마다</p>`, `${skillLine}<div class="btns"><button class="primary" data-act="hire" data-id="${id}" ${s.gold < d.hire ? 'disabled' : ''}>고용 ${goldHtml(d.hire)}</button></div>`);
    }
    const inParty = m.party.includes(id);
    const maxed = lv >= MERC_TRAIN_MAX;
    const cost = trainCost(lv);
    const need = trainBones(cost.materials.bone ?? 0, s.town);
    const bones = s.materials.bone ?? 0;
    const can = !maxed && s.gold >= cost.gold && bones >= need;
    const g = m.gear[id];
    const gb = gearBonus(g);
    const size = inParty ? m.party.length : Math.min(max, m.party.length + 1);
    const dmg = (t: number) => mercDamage(atk, id, t, { partySize: size, gear: g });
    const gearLine = g
      ? `<div class="m-gear">${itemBox(g)}<span><b class="r${g.rarity}">${esc(itemName(g))}</b><small>피해 +${gb.atk}${gb.crit ? `, 치명타 ${Math.round(gb.crit * 100)}%` : ''}${id === 'healer' && gb.hp ? `, 치료 +${gb.hp}` : ''}</small></span><button data-act="ungear" data-id="${id}" ${s.inventory.length >= INVENTORY_MAX ? 'disabled' : ''}>돌려받기</button></div>`
      : `<div class="m-gear"><span class="gem-box empty">+</span><span><small>장신구를 맡기면 더 세집니다</small></span><button data-act="gear" data-id="${id}">맡기기</button></div>`;
    return card(
      inParty ? 'on' : '',
      `${meter(lv / MERC_TRAIN_MAX, '#d9a441', `훈련 ${lv} / ${MERC_TRAIN_MAX}`)}<p>피해 <b>${dmg(lv)}</b>${maxed ? '' : ` → <b class="up">${dmg(lv + 1)}</b>`}, ${(mercInterval(id, lv) / 1000).toFixed(2)}초마다${size >= 2 ? ' <small>(2명 동행: 절반)</small>' : ''}</p>`,
      `${skillLine}${gearLine}<div class="btns"><button data-act="toggle" data-id="${id}" class="${inParty ? 'on' : 'primary'}">${inParty ? '동행 중' : '데려가기'}</button>
      <button data-act="train" data-id="${id}" ${can ? '' : 'disabled'}>${maxed ? '훈련 완료' : `훈련<small>${goldHtml(cost.gold)}, 뼛조각 ${bones}/${need}</small>`}</button></div>`,
    );
  }).join('');
  const on = new Set(activeCombos(m.party, w));
  const combos = MERC_COMBOS.map((c) => {
    const who = c.mercs.map((x) => MERCS[x].name.split(' ')[1]).join(' + ');
    const wl = c.weapon ? ` + ${WEAPON_LABEL[c.weapon]}` : '';
    return `<div class="combo ${on.has(c.id) ? 'on' : ''}"><b>${esc(c.name)}</b><small>${esc(who)}${wl}</small><p>${esc(c.desc)}</p></div>`;
  }).join('');
  const acts: Actions = {
    hire: (el) => {
      const id = el.dataset.id as MercId;
      const d = MERCS[id];
      if (s.gold < d.hire || m.owned.includes(id)) return;
      s.gold -= d.hire;
      m.owned.push(id);
      toggleParty(m, id, s.level);
      persist();
      ui.toast(`${d.name}을(를) 고용했습니다! 사냥터에서 함께 싸웁니다`, 'good');
      renderCaptain();
    },
    toggle: (el) => {
      toggleParty(m, el.dataset.id as MercId, s.level);
      persist();
      renderCaptain();
    },
    train: (el) => {
      const id = el.dataset.id as MercId;
      const lv = m.train[id] ?? 0;
      if (lv >= MERC_TRAIN_MAX) return;
      const cost = trainCost(lv);
      const need = trainBones(cost.materials.bone ?? 0, s.town);
      if (s.gold < cost.gold || (s.materials.bone ?? 0) < need) return;
      s.gold -= cost.gold;
      s.materials.bone = (s.materials.bone ?? 0) - need;
      m.train[id] = lv + 1;
      persist();
      ui.toast(lv + 1 === MERC_SKILL_TRAIN ? `${MERCS[id].name}: 고유 기술 「${MERCS[id].skill.name}」을(를) 익혔습니다!` : `${MERCS[id].name} 훈련 ${lv + 1}단계!`, 'good');
      renderCaptain();
    },
    gear: (el) => renderCaptain(el.dataset.id as MercId),
    ungear: (el) => {
      const id = el.dataset.id as MercId;
      const g = m.gear[id];
      if (!g || s.inventory.length >= INVENTORY_MAX) return;
      s.inventory.push(g);
      delete m.gear[id];
      persist();
      renderCaptain();
    },
  };
  const partyText = s.level >= MERC_PARTY2_LEVEL ? `용병을 <b>두 명</b>까지 데려갈 수 있습니다 (두 명이면 한 명의 피해는 절반).` : `용병은 한 명만 데려갈 수 있습니다 (레벨 ${MERC_PARTY2_LEVEL}부터 두 명).`;
  show(
    `${npcHead('captain', '용병대장 하르크', `동행 ${m.party.length} / ${max}명`)}
     <p class="note">${partyText} 용병은 맞지 않고, 피해는 내 공격력에 비례합니다. 맡긴 장신구 공격력의 3배가 용병 피해에 더해집니다.${s.town.built.yard >= 2 ? ' <b>훈련장 2단계: 훈련에 드는 뼛조각 절반.</b>' : ''}</p>
     <div class="ui-scroll list">${rows}
       <h4 class="sect">조합 효과 <small>지금 동행과 무기 기준</small></h4><div class="combos">${combos}</div>
     </div>`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: 'captain' },
  );
}

/** 용병에게 맡길 장신구 고르기 */
function renderMercGearPick(id: MercId) {
  const s = run.save;
  const list = s.inventory.filter((i) => getBase(i).slot === 'accessory');
  const rows = list.length
    ? list
        .map((it) => {
          const gb = gearBonus(it);
          return itemCard(it, `용병 피해 +${gb.atk}${gb.crit ? `, 치명타 ${Math.round(gb.crit * 100)}%` : ''}${id === 'healer' && gb.hp ? `, 치료 +${gb.hp}` : ''}`, `<button class="primary" data-act="put" data-uid="${esc(it.uid)}">맡기기</button>`);
        })
        .join('')
    : '<div class="empty-note">가방에 장신구가 없습니다.</div>';
  show(
    `<div class="npc-head">${face(id)}<div class="npc-who"><b>${esc(MERCS[id].name)}</b><small>맡길 장신구 고르기</small></div></div>
     <p class="note">맡긴 장신구는 언제든 돌려받습니다. 강화 · 옵션 · 보석은 용병 능력에 들어가지만, 세트 · 전설 고유 능력은 적용되지 않습니다.</p>
     <div class="ui-scroll list">${rows}</div>
     <div class="btns"><button class="wide-btn" data-act="back">돌아가기</button></div>`,
    {
      put: (el) => {
        const idx = s.inventory.findIndex((i) => i.uid === el.dataset.uid);
        if (idx < 0) return;
        const [it] = s.inventory.splice(idx, 1);
        const old = s.mercs.gear[id];
        if (old) s.inventory.push(old);
        s.mercs.gear[id] = it;
        persist();
        ui.toast(`${MERCS[id].name}에게 ${itemName(it)}을(를) 맡겼습니다`, 'good');
        renderCaptain();
      },
      back: () => renderCaptain(),
    },
    { closable: true, wide: true, cls: 'keep', view: 'captain' },
  );
}
