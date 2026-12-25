/**
 * 메뉴 「스킬 → 룬」: 위에 끼운 룬, 가운데 가진 룬, 아래에 고른 룬의 설명과 단추
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { MAINS, type MainId } from '../../data/mains';
import { MAIN_SLOT_LEVELS, RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNE_TYPES, RUNES } from '../../data/techs';
import { ULTS } from '../../data/ult';
import { currentMain, currentMasteryLevel, currentUlt, persist, run, stats } from '../../state/game';
import { BASIC_MULT_PER_SEC, buildGain, critAvg } from '../../systems/balance';
import { activeEvo, equipMainRune, GIFT_RUNES, giftReady, mainRuneFx, mainRunes, misfit, unequipMainRune, upgradeMainRunes, withRune } from '../../systems/mainRunes';
import { weaponTypeOf } from '../../systems/items';
import { canMergeRune, equipRune, isTechRune, mergeRune, parseRune, runeDesc, runeMergeGold, runeName, runeSlots, unequipRune } from '../../systems/techs';
import { eulReul } from '../../systems/travel';
import { goldHtml, techIcon } from '../parts';
import { ui } from '../ui';
import { renderMenu } from './index';
import { mainIcon, pctText, runeGem } from './skills';

/** 룬 배치로 주는 피해: 한 적 · 무리 (마나 유지까지 셈한 어림값) */
function buildPower(id: MainId, keys: (string | null)[]) {
  const st = stats();
  const fx = mainRuneFx(keys, activeEvo(run.save.techs.evo, id, currentMasteryLevel()));
  const unit = st.atk * critAvg(st) * st.attackSpeed * BASIC_MULT_PER_SEC[MAINS[id].weapon];
  const one = buildGain(id, fx, st, 1);
  return { one: unit * one.gain, pack: unit * buildGain(id, fx, st, 4).gain, uptime: one.uptime };
}

export function runePart(acts: Actions): string {
  const s = run.save;
  const st = s.techs;
  const forMain = view.runeFor === 'main';
  const main = currentMain();
  const gifts = GIFT_RUNES[weaponTypeOf(s.equip.weapon)];
  const mine = main ? mainRunes(st, main, s.level) : [];
  const levels = forMain ? MAIN_SLOT_LEVELS : RUNE_SLOT_LEVELS;
  const set: (string | null)[] = forMain ? mine : st.runes.slice(0, runeSlots(s.level));
  /** 고른 칸에 쓸 수 없는 까닭 (쓸 수 있으면 null) */
  const why = (k: string) => {
    const t = parseRune(k)!.type;
    if (forMain) return main ? misfit(t, main) : '평타에는 끼울 수 없습니다';
    return isTechRune(t) ? null : '주공격 전용';
  };
  const all = [...new Set([...Object.keys(st.bag).filter((k) => (st.bag[k] ?? 0) > 0), ...st.runes.filter((k): k is string => !!k)])].sort(
    (a, b) => Number(!!why(a)) - Number(!!why(b)) || RUNE_TYPES.indexOf(parseRune(a)!.type) - RUNE_TYPES.indexOf(parseRune(b)!.type) || parseRune(b)!.grade - parseRune(a)!.grade,
  );
  const pick = all.find((k) => k === view.runePick) ?? null;

  acts.runefor = (el) => {
    view.runeFor = el.dataset.id as typeof view.runeFor;
    renderMenu();
  };
  acts.runelook = (el) => {
    view.runePick = el.dataset.k!;
    renderMenu();
  };
  acts.mruneon = (el) => {
    if (main && equipMainRune(st, main, el.dataset.k!, s.level)) persist();
    else ui.toast('룬 칸이 가득 찼습니다. 끼운 룬을 눌러 먼저 빼 주세요', 'warn');
    renderMenu();
  };
  acts.mruneoff = (el) => {
    if (main) unequipMainRune(st, main, Number(el.dataset.i), s.level);
    persist();
    renderMenu();
  };
  acts.runegift = (el) => {
    const t = gifts.find((x) => x === el.dataset.t);
    if (!t || !giftReady(st, s.level)) return;
    const k = `${t}1`;
    st.gift = true;
    st.bag[k] = (st.bag[k] ?? 0) + 1;
    if (main && !misfit(t, main)) equipMainRune(st, main, k, s.level);
    persist();
    sfx('legend');
    ui.toast(`✧ ${eulReul(RUNES[t].name)} 받았습니다`, 'item', RUNES[t].color);
    renderMenu();
  };
  acts.runeon = (el) => {
    const k = el.dataset.k!;
    const slots = runeSlots(s.level);
    const type = parseRune(k)?.type;
    const same = st.runes.findIndex((x, i) => i < slots && parseRune(x)?.type === type);
    const free = Array.from({ length: slots }, (_, i) => i).find((i) => !st.runes[i]);
    const at = same >= 0 ? same : free;
    if (at !== undefined && equipRune(st, at, k, s.level)) persist();
    else ui.toast('룬 칸이 가득 찼습니다. 끼운 룬을 눌러 먼저 빼 주세요', 'warn');
    renderMenu();
  };
  acts.runeoff = (el) => {
    unequipRune(st, Number(el.dataset.i));
    persist();
    renderMenu();
  };
  acts.runemerge = (el) => {
    const from = el.dataset.k!;
    const cost = mergeRune(st.bag, from, s.gold);
    if (cost > 0) {
      const r = parseRune(from)!;
      const to = `${r.type}${r.grade + 1}`;
      upgradeMainRunes(st, from, to);
      s.gold -= cost;
      view.runePick = to;
      persist();
      sfx('legend');
      ui.toast(`✧ ${runeName(to)}이 되었습니다`, 'item', RUNES[r.type].color);
    }
    renderMenu();
  };

  const colored = (k: string) => `<b style="color:${RUNES[parseRune(k)!.type].color}">${esc(runeName(k))}</b>`;
  const target = (id: typeof view.runeFor, icon: string, kind: string, name: string) => `<button class="${id === view.runeFor ? 'on' : ''}" data-act="runefor" data-id="${id}">${icon}<span><small>${kind}</small><b>${esc(name)}</b></span></button>`;
  const slotsHtml = levels
    .map((lv, i) => {
      if (s.level < lv) return `<div class="rslot"><span class="rune none">🔒</span><small>레벨 ${lv}</small></div>`;
      const k = set[i];
      return k ? `<button class="rslot ${k === pick ? 'look' : ''}" data-act="runelook" data-k="${k}">${runeGem(k)}<small>${esc(RUNES[parseRune(k)!.type].name)}</small></button>` : '<div class="rslot"><span class="rune none"></span><small>빈칸</small></div>';
    })
    .join('');
  const now = forMain && main ? buildPower(main, mine) : null;
  const n0 = (n: number) => Math.round(n).toLocaleString('ko-KR');
  let sum = '';
  if (now) {
    const plain = buildPower(main!, []);
    const up = (a: number, b: number) => (mine.some(Boolean) ? pctText(a / b) : '');
    sum = `<div class="facts"><div><small>한 적 초당 피해</small><b>${n0(now.one)}</b>${up(now.one, plain.one)}</div><div><small>무리 초당 피해</small><b>${n0(now.pack)}</b>${up(now.pack, plain.pack)}</div><div><small>마나 유지</small><b>${Math.round(now.uptime * 100)}%</b></div></div>`;
  }
  const gift = giftReady(st, s.level)
    ? `<h4 class="sect">첫 룬 선물 <small>하나만 받습니다</small></h4><div class="list">${gifts.map((t) => `<div class="card">${runeGem(`${t}1`)}<div class="c-main"><div class="c-title">${colored(`${t}1`)}</div><p>${esc(runeDesc(`${t}1`, true))}</p></div><div class="c-side"><button class="primary" data-act="runegift" data-t="${t}">받기</button></div></div>`).join('')}</div>`
    : '';
  const bag = all.map((k) => `<button class="${k === pick ? 'look' : ''} ${set.includes(k) ? 'on' : ''} ${why(k) ? 'lock' : ''}" data-act="runelook" data-k="${k}">${runeGem(k)}<b>${esc(RUNES[parseRune(k)!.type].name.replace(/의 룬$/, ''))}</b>${(st.bag[k] ?? 0) > 1 ? `<em>×${st.bag[k]}</em>` : ''}</button>`).join('');

  let dock = `<p class="empty">${all.length ? '룬을 누르면 여기에 설명이 나옵니다' : '보스는 룬을 반드시, 강화 몬스터와 정예는 가끔 떨어뜨립니다'}</p>`;
  if (pick) {
    const r = parseRune(pick)!;
    const n = st.bag[pick] ?? 0;
    const no = why(pick);
    const at = set.indexOf(pick);
    let line = no ? `<p class="lock-t">${esc(no)}</p>` : '';
    let main1 = '';
    if (at >= 0) main1 = `<button data-act="${forMain ? 'mruneoff' : 'runeoff'}" data-i="${at}">빼기</button>`;
    else if (!no && set.length && (!forMain ? n > 0 : true)) {
      main1 = `<button class="primary" data-act="${forMain ? 'mruneon' : 'runeon'}" data-k="${pick}">끼우기</button>`;
      const next = now ? withRune(mine, main!, pick) : null;
      if (now && next) {
        const p = buildPower(main!, next);
        line = `<p>끼우면 한 적 ${pctText(p.one / now.one)} 무리 ${pctText(p.pack / now.pack)}</p>`;
      }
    }
    const merge = r.grade < RUNE_MAX_GRADE && n > 1 ? `<button data-act="runemerge" data-k="${pick}" ${canMergeRune(st.bag, pick, s.gold) ? '' : 'disabled'}>3개 합치기 <small>${goldHtml(runeMergeGold(r.grade))}</small></button>` : '';
    dock = `<div class="d-row">${runeGem(pick)}<div class="d-main"><div class="d-head">${colored(pick)}<small>${n > 0 ? `${n}개` : '궁극기에 끼움'}</small></div><p>${esc(runeDesc(pick, forMain && !no))}</p>${line}</div></div>${main1 || merge ? `<div class="d-btns">${main1}${merge}</div>` : ''}`;
  }
  return `<div class="targets">${target('main', mainIcon(main), '주공격', main ? MAINS[main].name : '평타')}${target('ult', techIcon(ULTS[currentUlt()].icon, 'fire'), '궁극기', '모든 궁극기')}</div>
    <div class="ui-scroll" data-for="${view.runeFor}">${gift}
      ${forMain && !main ? '<p class="note">평타에는 룬을 끼울 수 없습니다. 「기술」에서 주공격 기술을 먼저 골라 주세요.</p>' : `<div class="rslots">${slotsHtml}</div>${sum}`}
      <h4 class="sect">가진 룬 <small>${forMain ? '한 룬을 여러 기술에 함께 쓸 수 있음' : '흐린 룬은 주공격 전용'}</small></h4>
      <div class="picks gems" style="--n:5">${bag}</div>${all.length ? '' : '<div class="empty-note">가진 룬이 없습니다.</div>'}</div>
    <div class="dock">${dock}</div>`;
}
