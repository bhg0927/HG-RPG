/**
 * 메뉴 「스킬 → 룬」: 위에 끼운 룬, 가운데 가진 룬, 아래에 고른 룬의 설명과 단추
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { MAINS, type MainId } from '../../data/mains';
import { groupOf, MAIN_SLOT_LEVELS, RUNE_GRADES, RUNE_GROUP_IDS, RUNE_GROUPS, RUNE_LEGEND, RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNE_SWAP_COUNT, RUNE_TYPES, RUNES, runeSwapGold, TECH_RUNES, type RuneType } from '../../data/techs';
import { LEGENDS, RESO_IDS, RESOS, type ResoId } from '../../data/runeBonds';
import { ULTS } from '../../data/ult';
import { currentMain, currentMasteryLevel, currentUlt, persist, run, stats } from '../../state/game';
import { BASIC_MULT_PER_SEC, buildGain, critAvg } from '../../systems/balance';
import { activeEvo, clashAt, equipMainRune, GIFT_RUNES, giftReady, mainRuneFx, legendsOf, mainRunes, misfit, resosOf, unequipMainRune, upgradeMainRunes, withRune } from '../../systems/mainRunes';
import { weaponTypeOf } from '../../systems/items';
import { canMergeRune, equipRune, isTechRune, mergeRune, parseRune, runeDesc, runeMergeGold, runeName, runeSlots, swapPlan, swapRune, unequipRune } from '../../systems/techs';
import { goldHtml, techIcon } from '../parts';
import { ui } from '../ui';
import { renderMenu } from './index';
import { homesOf, runeGem, shortRune } from '../runeArt';
import { mainIcon, pctText } from './skills';

/** 룬 배치로 주는 피해: 한 적 · 무리 (마나 유지까지 셈한 어림값) */
function buildPower(id: MainId, keys: (string | null)[]) {
  const st = stats();
  const fx = mainRuneFx(keys, activeEvo(run.save.techs.evo, id, currentMasteryLevel()), run.save.techs.fxPick[id]);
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
    if (forMain) return main ? misfit(t, main) : '평타에는 장착 불가';
    return isTechRune(t) ? null : '주공격 전용';
  };
  const all = [...new Set([...Object.keys(st.bag).filter((k) => (st.bag[k] ?? 0) > 0), ...st.runes.filter((k): k is string => !!k)])].sort(
    (a, b) => Number(!!why(a)) - Number(!!why(b)) || RUNE_TYPES.indexOf(parseRune(a)!.type) - RUNE_TYPES.indexOf(parseRune(b)!.type) || parseRune(b)!.grade - parseRune(a)!.grade,
  );
  const pick = parseRune(view.runePick) ? view.runePick : null;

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
    else ui.toast('룬 칸 가득 참. 끼운 룬을 눌러 먼저 빼기', 'warn');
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
    ui.toast(`✧ ${RUNES[t].name} 획득`, 'item', RUNES[t].color);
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
    else ui.toast('룬 칸 가득 참. 끼운 룬을 눌러 먼저 빼기', 'warn');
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
      ui.toast(`✧ ${runeName(to)} 완성`, 'item', RUNES[r.type].color);
    }
    renderMenu();
  };

  acts.runefx = (el) => {
    if (!main) return;
    const { reso, legend } = el.dataset;
    st.fxPick[main] = { ...st.fxPick[main], ...(reso && { reso: reso as ResoId }), ...(legend && { legend: legend as RuneType }) };
    persist();
    renderMenu();
  };

  acts.runeswap = (el) => {
    const to = el.dataset.k!;
    const cost = swapRune(st.bag, to, s.gold);
    if (cost > 0) {
      s.gold -= cost;
      persist();
      sfx('legend');
      ui.toast(`✧ ${runeName(to)} 획득`, 'item', RUNES[parseRune(to)!.type].color);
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
  // 켜진 공명 · 전설 효과 (둘 이상이면 눌러서 고른다)
  const live = forMain && main ? mainRuneFx(mine, null, st.fxPick[main]) : null;
  const resos = live ? resosOf(mine) : [];
  const legends = live ? legendsOf(mine) : [];
  const fresh = resos.filter((r) => !st.resoSeen.includes(r));
  if (fresh.length) {
    st.resoSeen.push(...fresh);
    persist();
    sfx('legend');
    ui.toast(`✦ 룬 공명 「${RESOS[fresh[0]].name}」 발견`, 'item', RUNES[RESOS[fresh[0]].pair[0]].color);
  }
  const fxRow = (kind: 'reso' | 'legend', id: string, on: boolean, many: boolean, color: string, name: string, desc: string) =>
    `<button class="${on ? 'on' : ''}" style="--c:${color}" ${many ? `data-act="runefx" data-${kind}="${id}"` : 'disabled'}><b>${kind === 'reso' ? '공명' : '전설'} 「${esc(name)}」${many ? `<em>${on ? '켜짐' : '눌러서 바꾸기'}</em>` : ''}</b><span>${esc(desc)}</span></button>`;
  const bonds = live && (resos.length || legends.length)
    ? `<div class="bonds">${resos.map((r) => fxRow('reso', r, live.reso === r, resos.length > 1, RUNES[RESOS[r].pair[0]].color, RESOS[r].name, RESOS[r].desc)).join('')}${legends.map((t) => fxRow('legend', t, live.legend === t, legends.length > 1, RUNE_GRADES[4].color, shortRune(t), LEGENDS[t]!)).join('')}</div>`
    : '';
  const resoList = forMain && main
    ? `<h4 class="sect">룬 공명 <small>두 룬을 함께 끼우면 덤 · 발견 ${st.resoSeen.length}/${RESO_IDS.length}</small></h4><div class="resos">${[...RESO_IDS]
        .sort((a, b) => Number(RESOS[a].pair.some((t) => misfit(t, main))) - Number(RESOS[b].pair.some((t) => misfit(t, main))))
        .map((r) => {
          const d = RESOS[r];
          const seen = st.resoSeen.includes(r);
          const no = d.pair.some((t) => misfit(t, main));
          return `<div class="${live?.reso === r ? 'on' : ''} ${no ? 'no' : ''}">${d.pair.map((t) => runeGem(`${t}1`)).join('')}<p><b>${seen ? esc(d.name) : '???'}</b> <small>${d.pair.map((t) => esc(shortRune(t))).join(' + ')}${no ? ' · 이 기술에는 불가' : ''}</small><br>${seen ? esc(d.desc) : '함께 끼우면 밝혀짐'}</p></div>`;
        })
        .join('')}</div>`
    : '';
  const gift = giftReady(st, s.level)
    ? `<h4 class="sect">첫 룬 선물 <small>단 하나만 선택</small></h4><div class="list">${gifts.map((t) => `<div class="card">${runeGem(`${t}1`)}<div class="c-main"><div class="c-title">${colored(`${t}1`)}</div><p>${esc(runeDesc(`${t}1`, true))}</p></div><div class="c-side"><button class="primary" data-act="runegift" data-t="${t}">받기</button></div></div>`).join('')}</div>`
    : '';
  const cell = (k: string, own = true) => `<button class="${k === pick ? 'look' : ''} ${set.includes(k) ? 'on' : ''} ${why(k) ? 'lock' : ''} ${own ? '' : 'ghost'}" data-act="runelook" data-k="${k}">${runeGem(k)}<b>${esc(shortRune(parseRune(k)!.type))}</b>${(st.bag[k] ?? 0) > 1 ? `<em>×${st.bag[k]}</em>` : ''}</button>`;
  /** 가진 등급을 모두, 하나도 없으면 흐린 그림 하나 (바꿔 받을 수 있는 가장 높은 등급) */
  const cells = (types: readonly RuneType[]) =>
    types
      .flatMap((t) => {
        const mineOf = all.filter((k) => parseRune(k)!.type === t);
        if (mineOf.length) return mineOf.map((k) => cell(k));
        const g = [3, 2, 1].find((n) => swapPlan(st.bag, `${t}${n}`)) ?? 1;
        return cell(`${t}${g}`, false);
      })
      .join('');
  const grid = (html: string) => `<div class="picks gems" style="--n:5">${html}</div>`;
  const usable = (t: RuneType) => !why(`${t}1`);
  const off = all.filter((k) => why(k));
  const rest = off.length ? `<h4 class="sect">${forMain ? (main ? '이 기술에는 못 끼우는 룬' : '가진 룬') : '주공격 전용'}</h4>${grid(off.map((k) => cell(k)).join(''))}` : '';
  const bag = forMain
    ? RUNE_GROUP_IDS.map((g) => ({ g, types: RUNE_GROUPS[g].types.filter(usable) }))
        .filter((x) => x.types.length)
        .map(({ g, types }) => {
          const on = mine[clashAt(mine, types[0])];
          return `<h4 class="sect">${RUNE_GROUPS[g].name} <small>${RUNE_GROUPS[g].hint} · 하나만</small>${on ? `<i class="pickd">${esc(shortRune(parseRune(on)!.type))}</i>` : ''}</h4>${grid(cells(types))}`;
        })
        .join('')
    : `<h4 class="sect">궁극기 룬</h4>${grid(cells(TECH_RUNES))}`;

  let dock = `<p class="empty">${all.length ? '룬을 누르면 여기에 설명 표시' : '보스는 반드시, 강화 몬스터와 정예는 가끔 룬을 떨어뜨림'}</p>`;
  if (pick) {
    const r = parseRune(pick)!;
    const n = st.bag[pick] ?? 0;
    const no = why(pick);
    const at = set.indexOf(pick);
    let line = no ? `<p class="lock-t">${esc(no)}</p>` : '';
    let main1 = '';
    const own = all.includes(pick);
    if (!own) line += `<p>아직 없음. 잘 나오는 곳: ${esc(homesOf(r.type).join(' · '))}</p>`;
    if (at >= 0) main1 = `<button data-act="${forMain ? 'mruneoff' : 'runeoff'}" data-i="${at}">빼기</button>`;
    else if (own && !no && set.length && (!forMain ? n > 0 : true)) {
      main1 = `<button class="primary" data-act="${forMain ? 'mruneon' : 'runeon'}" data-k="${pick}">끼우기</button>`;
      const next = now ? withRune(mine, main!, pick) : null;
      if (now && next) {
        const p = buildPower(main!, next);
        const old = clashAt(mine, r.type);
        line = `<p>${old >= 0 ? `「${esc(shortRune(parseRune(mine[old])!.type))}」 대신 끼우면` : '끼우면'} 한 적 ${pctText(p.one / now.one)} 무리 ${pctText(p.pack / now.pack)}</p>`;
      }
    }
    if (!no && r.grade === RUNE_LEGEND) line = (forMain || !groupOf(r.type) ? `<p class="legend-t">전설: ${esc(LEGENDS[r.type]!)}</p>` : '<p class="muted">전설 효과는 주공격에서만. 궁극기에서는 희귀와 같음</p>') + line;
    const pals = forMain && !no ? RESO_IDS.filter((x) => RESOS[x].pair.includes(r.type)).map((x) => RESOS[x].pair.find((t) => t !== r.type)!).filter((t) => main && !misfit(t, main)) : [];
    if (pals.length) line += `<p><small>공명 짝</small>${pals.map((t) => esc(shortRune(t))).join(' · ')}</p>`;
    const merge = r.grade < RUNE_MAX_GRADE && parseRune(`${r.type}${r.grade + 1}`) && n > 1 ? `<button data-act="runemerge" data-k="${pick}" ${canMergeRune(st.bag, pick, s.gold) ? '' : 'disabled'}>3개 합치기 <small>${goldHtml(runeMergeGold(r.grade))}</small></button>` : '';
    const plan = swapPlan(st.bag, pick);
    const swap = plan ? `<button data-act="runeswap" data-k="${pick}" ${s.gold >= runeSwapGold(r.grade) ? '' : 'disabled'}>바꿔 받기 <small>${goldHtml(runeSwapGold(r.grade))}</small></button>` : '';
    if (plan) line += `<p><small>바꿀 때 쓰는 룬</small>${Object.entries(plan).map(([k, c]) => `${esc(shortRune(parseRune(k)!.type))} ${c}`).join(', ')}</p>`;
    else if (!own && r.grade < RUNE_LEGEND) line += `<p class="muted">겹치는 ${RUNE_GRADES[r.grade].name} 룬 ${RUNE_SWAP_COUNT}개로도 교환 가능 (종류마다 하나는 남김)</p>`;
    dock = `<div class="d-row">${runeGem(pick)}<div class="d-main"><div class="d-head">${colored(pick)}<small>${n > 0 ? `${n}개` : own ? '궁극기에 끼움' : '없음'}</small></div><p>${esc(runeDesc(pick, forMain && !no))}</p>${line}</div></div>${main1 || merge || swap ? `<div class="d-btns">${main1}${merge}${swap}</div>` : ''}`;
  }
  return `<div class="targets">${target('main', mainIcon(main), '주공격', main ? MAINS[main].name : '평타')}${target('ult', techIcon(ULTS[currentUlt()].icon, 'fire'), '궁극기', '모든 궁극기')}</div>
    <div class="ui-scroll" data-for="${view.runeFor}">${gift}
      ${forMain && !main ? '<p class="note">평타에는 룬 장착 불가. 「기술」에서 주공격 기술 먼저 선택.</p>' : `<div class="rslots">${slotsHtml}</div>${bonds}${sum}`}
      ${bag}${rest}${resoList}</div>
    <div class="dock">${dock}</div>`;
}
