/**
 * 메뉴 「스킬」 탭: 세 칸(주공격 · 버프 · 궁극기)을 누르면 그 칸의 목록과 룬 · 특성 트리 · 잔불 각인
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { MAINS, SIG_MAIN, MAINS_OF, type MainId } from '../../data/mains';
import { activeBuff, BUFF_IDS, BUFFS, buffUnlocked, type BuffId } from '../../data/buffs';
import { KEYSTONE_LEVEL, SKILL_BY_ID, SKILL_COLUMNS, SKILLS, type SkillDef, type SkillId } from '../../data/skills';
import { MAIN_SLOT_LEVELS, RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNE_TYPES, RUNES, SIG_STAGE } from '../../data/techs';
import { ULT_FX, ULTS, ULTS_OF, type UltId, ultUnlocked, type WeaponUltId } from '../../data/ult';
import { changed, currentMain, currentMasteryLevel, currentUlt, persist, run, stats, ultNow } from '../../state/game';
import { BASIC_MULT_PER_SEC, BASIC_PER_SEC, buildGain, critAvg } from '../../systems/balance';
import { EVO_MASTERY, evoDef, evosOf } from '../../data/evos';
import { activeEvo, equipMainRune, GIFT_RUNES, giftReady, mainRuneFx, mainRunes, mainSlots, misfit, unequipMainRune, upgradeMainRunes, withRune } from '../../systems/mainRunes';
import { mainUnlocked, manaFlow } from '../../systems/mana';
import { canInvest, EMBER_BREAK_DMG, EMBER_BREAK_EVERY, EMBER_DEFS, EMBER_STATS, emberBreaks, emberExpFor, emberLeft, emberSpent, invest, type EmberStat } from '../../systems/ember';
import { weaponTypeOf } from '../../systems/items';
import { eulReul } from '../../systems/travel';
import { MAX_LEVEL } from '../../systems/progression';
import { autoLearn, canLearn, keystoneOf, learn, pointsLeft, rankOf, resetCost } from '../../systems/skills';
import { canMergeRune, equipRune, isTechRune, mergeRune, nextReward, parseRune, pickUlt, runeDesc, runeMergeGold, runeName, runeSlots, sigOf, unequipRune } from '../../systems/techs';
import { STATE_IDS, STATES } from '../../systems/states';
import { iconHtml, lootHtml } from '../icons';
import { goldHtml, meter, subTabs, techIcon } from '../parts';
import { ui } from '../ui';
import { renderMenu } from './index';

/** 특성마다 어울리는 그림 (장비 그림판에서 빌려 쓴다) */
const SKILL_ART: Record<SkillId, string> = {
  sharp: 'runed_sword', precision: 'fang_necklace', finisher: 'chief_greatblade',
  focus: 'blackiron_sword', deepcut: 'wolfclaw_gloves', burst: 'lavadrake_ring', exploit: 'moon_ring', harvest: 'forest_boots',
  ks_devotion: 'runed_sword', ks_chainreact: 'silverfang_ring',
  spin_power: 'ember_ring', spin_fast: 'mist_charm', spin_wide: 'moon_pendant',
  vigor: 'wyrm_heart', guard: 'guard_plate', lifesteal: 'potion',
  ks_executioner: 'alpha_cleaver', ks_tempest: 'mistsilver_sword', ks_vortex: 'hydra_eye',
  ks_flow: 'seal_charm', ks_bulwark: 'seal_plate', ks_dancer: 'alpha_mantle',
};
const COL_CLASS = ['c-atk', 'c-tech', 'c-life'];

export function skillsTab(acts: Actions): string {
  const s = run.save;
  const pts = pointsLeft(s.level, s.skills);
  const ember = s.level >= MAX_LEVEL || s.ember.earned > 0;
  const sub = view.skillsSub;
  acts.sub = (el) => {
    view.skillsSub = el.dataset.id as typeof view.skillsSub;
    view.confirm = null;
    renderMenu();
  };
  const tabs = subTabs(sub, [
    { id: 'tech', label: '스킬', badge: giftReady(s.techs, s.level) ? '!' : 0 },
    { id: 'tree', label: '특성', badge: pts },
    { id: 'ember', label: '각인', badge: ember ? emberLeft(s.ember) : 0 },
  ]);
  const body = { tech: techPart, tree: treePart, ember: emberPart }[sub](acts);
  return tabs + body;
}

const weaponNow = () => {
  const s = run.save;
  const wt = weaponTypeOf(s.equip.weapon);
  const sig = sigOf(s.equip.weapon?.base, s.awaken);
  return { wt, sig };
};
const sec = (ms: number) => `${Number((ms / 1000).toFixed(1))}초`;

/** 기술 한 칸. right = 고르기 단추나 잠금 안내 */
const techCard = (icon: string, name: string, cd: number, desc: string, state: 'on' | 'open' | 'lock', right: string) =>
  `<div class="card tcard ${state}">${icon}<div class="c-main"><div class="c-title">${esc(name)}<small>대기 ${sec(cd)}</small></div><p>${esc(desc)}</p></div><div class="c-side">${right}</div></div>`;
const USING = '<b class="using">사용 중</b>';
const lock = (t: string) => `<small class="lock">🔒<br>${esc(t)}</small>`;

function techPart(acts: Actions): string {
  const s = run.save;
  const { wt, sig } = weaponNow();
  const buff = activeBuff(s.buff, s.level);
  const slot = view.skillSlot;
  const ultId = currentUlt();
  const ultOpen = ultUnlocked(s.level, ultId);
  const load = (id: typeof slot, icon: string, kind: string, name: string) => `<button class="${id === slot ? 'on' : ''}" data-act="slot" data-id="${id}">${icon}<small>${kind}</small><b>${esc(name)}</b></button>`;
  const main = currentMain();
  const mLv = currentMasteryLevel();
  const st = stats();
  const ids: MainId[] = [...MAINS_OF[wt], ...(sig ? [SIG_MAIN[sig.tech]] : [])];
  const mains = ids.map((id) => {
    const m = MAINS[id];
    const boss = sig && id === SIG_MAIN[sig.tech] ? sig : null;
    const open = boss ? boss.open : mainUnlocked(id, mLv);
    const keys = mainRunes(s.techs, id, s.level);
    const fx = mainRuneFx(keys, activeEvo(s.techs.evo, id, mLv));
    const gems = keys.filter((k): k is string => !!k).map(runeGem).join('');
    const f = manaFlow(id, st, st.attackSpeed, BASIC_PER_SEC[wt], fx);
    const flow = f.uptime >= 1 ? '<i class="up">마나가 마르지 않음</i>' : `계속 때릴 때 ${Math.round(f.uptime * 100)}%는 이 기술, 나머지는 평타`;
    return `<div class="card tcard ${id === main ? 'on' : open ? 'open' : 'lock'}">${techIcon(m.icon, 'fire', open ? '' : 'dim')}<div class="c-main"><div class="c-title">${boss ? '★ ' : ''}${esc(m.name)}<small class="mana-t">마나 ${Number((m.cost * fx.cost).toFixed(1))}${m.beats.length > 3 ? ' (한 번)' : ''}</small>${gems ? `<span class="mini-runes">${gems}</span>` : ''}</div><p>${boss ? '이 무기의 주력 기술. ' : ''}${esc(m.desc)}</p>${open && fx.evo ? `<p class="evo-now">◆ ${esc(evoDef(fx.evo).name)}</p>` : ''}${open ? `<p class="flow">${flow}</p>` : ''}</div><div class="c-side">${id === main ? USING : open ? `<button class="primary" data-act="main" data-id="${id}">고르기</button>` : lock(boss ? `${boss.who} 각성 ${SIG_STAGE}단계` : `숙련 ${m.mastery}`)}</div></div>`;
  });
  const wIcon = `<span class="tico fire">${s.equip.weapon ? iconHtml(s.equip.weapon.base) : ''}</span>`;
  mains.unshift(`<div class="card tcard ${main ? 'open' : 'on'}">${wIcon}<div class="c-main"><div class="c-title">평타<small>마나 없음</small></div><p>기본 연속 공격만 씁니다. 맞힐 때마다 마나를 조금 되찾습니다</p></div><div class="c-side">${main ? '<button class="primary" data-act="main" data-id="">고르기</button>' : USING}</div></div>`);
  const evos = main ? evosOf(main) : [];
  const evoNow = main ? activeEvo(s.techs.evo, main, mLv) : null;
  const evoOpen = mLv >= EVO_MASTERY;
  const evoHtml = !evos.length
    ? ''
    : `<h4 class="sect">「${esc(MAINS[main!].name)}」 진화 <small>${evoOpen ? '둘 중 하나, 언제든 공짜로 바꿈' : `무기 숙련 ${EVO_MASTERY}에 열림 (지금 ${mLv})`}</small></h4><div class="evos">${evos
        .map((d) => {
          const on = d.id === evoNow;
          return `<div class="card evo ${on ? 'on' : evoOpen ? 'open' : 'lock'}"><b>${esc(d.name)}</b><p>${esc(d.desc)}</p><p class="flow">한 적 ${pctText(d.gain[0])} · 무리 ${pctText(d.gain[1])}</p>${on ? '<button data-act="evo" data-id="">빼기</button>' : `<button class="primary" data-act="evo" data-id="${d.id}" ${evoOpen ? '' : 'disabled'}>고르기</button>`}</div>`;
        })
        .join('')}</div>`;
  acts.evo = (el) => {
    if (!main || !evoOpen) return;
    const d = evos.find((x) => x.id === el.dataset.id);
    if (d) {
      s.techs.evo[main] = d.id;
      sfx('legend');
      ui.toast(`진화 「${d.name}」`, 'good');
    } else delete s.techs.evo[main];
    persist();
    renderMenu();
  };
  const loadout = `<div class="loadout">
    ${load('main', main ? techIcon(MAINS[main].icon, 'fire') : wIcon, '주공격', main ? MAINS[main].name : '평타')}
    ${load('buff', techIcon(BUFFS[buff].icon, 'green'), '버프', BUFFS[buff].name)}
    ${load('ult', techIcon(ULTS[ultId].icon, 'fire', ultOpen ? '' : 'dim'), '궁극기', ultOpen ? ULTS[ultId].name : `Lv ${ULT_FX.level}에 열림`)}
  </div>`;
  acts.slot = (el) => {
    view.skillSlot = el.dataset.id as typeof slot;
    renderMenu();
  };
  const ultIds: UltId[] = [...ULTS_OF[wt], ...(sig ? [sig.tech] : [])];
  const ults = ultIds.map((id) => {
    const u = ULTS[id];
    const boss = sig && id === sig.tech ? sig : null;
    const ok = ultUnlocked(s.level, id) && (!boss || boss.open);
    const on = ok && id === ultId;
    const why = boss && !boss.open ? `${boss.who} 각성 ${SIG_STAGE}단계` : `Lv ${u.level}`;
    return techCard(techIcon(u.icon, 'fire', ok ? '' : 'dim'), `${boss ? '★ ' : ''}${u.name}`, ultNow(id).cooldownMs, `${u.desc}. 보스는 한 번에 최대 체력의 ${Math.round(ultNow(id).cap * 100)}%까지`, on ? 'on' : ok ? 'open' : 'lock', on ? USING : ok ? `<button class="primary" data-act="ult" data-id="${id}">고르기</button>` : lock(why));
  });
  acts.ult = (el) => {
    const id = el.dataset.id as UltId;
    if (sig && id === sig.tech) {
      if (!sig.open) return;
      s.techs.sigUlt = true;
    } else if (!pickUlt(s.techs, id as WeaponUltId, s.level)) return;
    persist();
    ui.toast(`궁극기 「${ULTS[id].name}」`, 'good');
    renderMenu();
  };
  const buffs = BUFF_IDS.map((id) => {
    const d = BUFFS[id];
    const on = id === buff;
    const ok = buffUnlocked(id, s.level);
    return techCard(techIcon(d.icon, 'green', ok ? '' : 'dim'), d.name, d.cooldown, d.desc, on ? 'on' : ok ? 'open' : 'lock', on ? USING : ok ? `<button class="primary" data-act="buff" data-id="${id}">고르기</button>` : lock(`Lv ${d.level}`));
  });
  acts.main = (el) => {
    const id = el.dataset.id as MainId | '';
    if (sig && id === SIG_MAIN[sig.tech]) {
      if (!sig.open) return;
      s.techs.sigMain = true;
    } else if (!id) {
      delete s.techs.main[wt];
      s.techs.sigMain = false;
    } else if (mainUnlocked(id, mLv)) {
      s.techs.main[wt] = id;
      s.techs.sigMain = false;
    }
    else return;
    persist();
    ui.toast(id ? `공격 버튼에 「${MAINS[id].name}」` : '공격 버튼에 평타', 'good');
    renderMenu();
  };
  acts.buff = (el) => {
    const id = el.dataset.id as BuffId;
    if (!buffUnlocked(id, s.level)) return;
    s.buff = id;
    persist();
    ui.toast(`버프 「${BUFFS[id].name}」`, 'good');
    renderMenu();
  };
  const nr = nextReward(s.level);
  const body =
    slot === 'main'
      ? `<h4 class="sect">주공격 <small>공격 버튼을 누르고 있으면 계속</small></h4><div class="list">${mains.join('')}</div>${evoHtml}${runePart(acts, true)}`
      : slot === 'buff'
        ? `<h4 class="sect">버프 <small>무기와 상관없이 하나, 마나 없이 대기시간만</small></h4><div class="list">${buffs.join('')}</div><p class="note">버프가 켜져 있을 때 묵직한 한 방을 먹이면 가득 찬 상태가 가장 세게 터집니다.</p>`
        : `<h4 class="sect">궁극기 <small>쓰는 동안 맞지 않습니다</small></h4><div class="list">${ults.join('')}</div>${runePart(acts, false)}`;
  return `${loadout}<div class="ui-scroll" data-slot="${slot}">${body}
    ${nr ? `<p class="note">다음 구간 보상 <b>Lv ${nr.level}</b> ${esc(nr.text)}</p>` : ''}</div>`;
}

/** 룬 그림 */
const runeGem = (k: string) => `<span class="rune" style="--g:${RUNES[parseRune(k)!.type].color}">${parseRune(k)!.grade}</span>`;
const pctText = (r: number) => {
  const n = Math.round((r - 1) * 100);
  return n > 0 ? `<i class="up">▲${n}%</i>` : n < 0 ? `<i class="down">▼${-n}%</i>` : '그대로';
};

/** 룬 배치로 주는 피해: 한 적 · 무리 (마나 유지까지 셈한 어림값) */
function buildPower(id: MainId, keys: (string | null)[]) {
  const st = stats();
  const fx = mainRuneFx(keys, activeEvo(run.save.techs.evo, id, currentMasteryLevel()));
  const unit = st.atk * critAvg(st) * st.attackSpeed * BASIC_MULT_PER_SEC[MAINS[id].weapon];
  const one = buildGain(id, fx, st, 1);
  const pack = buildGain(id, fx, st, 4);
  return { one: unit * one.gain, pack: unit * pack.gain, uptime: one.uptime };
}

/** 고른 칸의 룬: 주공격 룬이거나 궁극기 룬 */
function runePart(acts: Actions, forMain: boolean): string {
  const s = run.save;
  const st = s.techs;
  const { wt } = weaponNow();
  const slots = runeSlots(s.level);
  const main = currentMain();
  const mine = main ? mainRunes(st, main, s.level) : [];
  const slotHtml = (levels: number[], keys: (string | null)[], act: string, isMain: boolean) =>
    levels.map((lv, i) => {
      if (s.level < lv) return `<div class="rslot lock"><span class="rune none">🔒</span><small>Lv ${lv}에 열림</small></div>`;
      const k = keys[i];
      return k
        ? `<div class="rslot on">${runeGem(k)}<b style="color:${RUNES[parseRune(k)!.type].color}">${esc(runeName(k))}</b>${isMain ? '' : `<small>${esc(runeDesc(k))}</small>`}<button data-act="${act}" data-i="${i}">빼기</button></div>`
        : `<div class="rslot"><span class="rune none"></span><small>비어 있음</small></div>`;
    }).join('');
  const now = main ? buildPower(main, mine) : null;
  const plain = main ? buildPower(main, []) : null;
  const n0 = (n: number) => Math.round(n).toLocaleString('ko-KR');
  const mainHtml = main && now && plain
    ? `<div class="rune-top">${techIcon(MAINS[main].icon, 'fire')}<div class="rslots three">${slotHtml(MAIN_SLOT_LEVELS, mine, 'mruneoff', true)}</div></div>
      ${mine.some(Boolean) ? `<ul class="rune-lines">${mine.filter((k): k is string => !!k).map((k) => `<li style="--g:${RUNES[parseRune(k)!.type].color}">${esc(runeDesc(k, true))}</li>`).join('')}</ul>` : ''}
      <div class="rune-dps"><span>초당 피해 <b>${n0(now.one)}</b> ${mine.some(Boolean) ? pctText(now.one / plain.one) : ''}</span><span>무리 넷 <b>${n0(now.pack)}</b> ${mine.some(Boolean) ? pctText(now.pack / plain.pack) : ''}</span><span>주력 유지 <b>${Math.round(now.uptime * 100)}%</b></span></div>`
    : `<p class="note">평타에는 룬을 끼울 수 없습니다. 위에서 주력 기술을 먼저 골라 주세요${currentMasteryLevel() < 1 ? ' (무기 숙련 1에 열립니다)' : ''}.</p>`;
  const gift = giftReady(st, s.level)
    ? `<h4 class="sect">첫 룬 고르기 <small>하나만 받습니다</small></h4><div class="list">${GIFT_RUNES[wt].map((t) => `<div class="card open">${runeGem(`${t}1`)}<div class="c-main"><div class="c-title"><span style="color:${RUNES[t].color}">${esc(RUNES[t].name)}</span></div><p>${esc(runeDesc(`${t}1`, true))}</p></div><div class="c-side"><button class="primary" data-act="runegift" data-t="${t}">받기</button></div></div>`).join('')}</div>`
    : '';
  // 가진 룬 (궁극기 칸에 끼운 것도 주력에는 쓸 수 있다)
  const keys = [...new Set([...Object.keys(st.bag).filter((k) => (st.bag[k] ?? 0) > 0), ...(forMain ? st.runes.filter((k): k is string => !!k) : [])])]
    .filter((k) => forMain || isTechRune(parseRune(k)!.type))
    .sort((a, b) => RUNE_TYPES.indexOf(parseRune(a)!.type) - RUNE_TYPES.indexOf(parseRune(b)!.type) || parseRune(b)!.grade - parseRune(a)!.grade);
  const bagHtml = keys.map((k) => {
    const n = st.bag[k] ?? 0;
    const r = parseRune(k)!;
    const why = main ? misfit(r.type, main) : null;
    const next = main && !why ? withRune(mine, main, k) : null;
    let line = '';
    let put = '';
    if (!forMain) {
      if (slots > 0) put = `<button class="primary" data-act="runeon" data-k="${k}">끼우기</button>`;
    } else if (main && why) line = `<p class="flow">주력: ${esc(why)}</p>`;
    else if (main && mine.includes(k)) line = '<p class="flow"><i class="up">주력에 끼움</i></p>';
    else if (main && now) {
      if (next) {
        const p = buildPower(main, next);
        line = `<p class="flow">끼우면 한 적 ${pctText(p.one / now.one)} · 무리 ${pctText(p.pack / now.pack)}</p>`;
      }
      if (mainSlots(s.level) > 0) put += `<button class="${next ? 'primary' : ''}" data-act="mruneon" data-k="${k}">끼우기</button>`;
    }
    const mg = n >= 3 && r.grade < RUNE_MAX_GRADE ? `<button data-act="runemerge" data-k="${k}" ${canMergeRune(st.bag, k, s.gold) ? '' : 'disabled'}>합치기<small>${goldHtml(runeMergeGold(r.grade))}</small></button>` : '';
    return `<div class="card">${runeGem(k)}<div class="c-main"><div class="c-title"><span style="color:${RUNES[r.type].color}">${esc(runeName(k))}</span><small>${n > 0 ? `×${n}` : '궁극기 칸에'}</small></div><p>${esc(runeDesc(k, forMain && !why && !!main))}</p>${line}</div><div class="c-side">${put}${mg}</div></div>`;
  }).join('');
  acts.mruneon = (el) => {
    if (main && equipMainRune(st, main, el.dataset.k!, s.level)) persist();
    else ui.toast('주력 룬 칸이 가득 찼습니다. 먼저 하나를 빼 주세요', 'warn');
    renderMenu();
  };
  acts.mruneoff = (el) => {
    if (main) unequipMainRune(st, main, Number(el.dataset.i), s.level);
    persist();
    renderMenu();
  };
  acts.runegift = (el) => {
    const t = GIFT_RUNES[wt].find((x) => x === el.dataset.t);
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
    const type = parseRune(k)?.type;
    const same = st.runes.findIndex((x, i) => i < slots && parseRune(x)?.type === type);
    const free = Array.from({ length: slots }, (_, i) => i).find((i) => !st.runes[i]);
    const at = same >= 0 ? same : free;
    if (at !== undefined && equipRune(st, at, k, s.level)) persist();
    else ui.toast('궁극기 룬 칸이 가득 찼습니다. 먼저 하나를 빼 주세요', 'warn');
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
      persist();
      sfx('legend');
      ui.toast(`✧ ${runeName(to)}이 되었습니다`, 'item', RUNES[r.type].color);
    }
    renderMenu();
  };
  const top = forMain
    ? `${gift}<h4 class="sect">주력 룬 <small>${main ? esc(MAINS[main].name) : '평타'}</small></h4>${mainHtml}`
    : `<h4 class="sect">궁극기 룬 <small>어느 궁극기를 쓰든 듣습니다</small></h4><div class="rune-top">${techIcon(ULTS[currentUlt()].icon, 'fire')}<div class="rslots">${slotHtml(RUNE_SLOT_LEVELS, st.runes, 'runeoff', false)}</div></div>`;
  return `${top}
    <h4 class="sect">${forMain ? '가진 룬' : '궁극기에 맞는 룬'} <small>${keys.length}종 · 같은 룬 3개는 합치기</small></h4>
    ${forMain ? '<p class="note">주력 룬은 가방에 그대로 남아 여러 기술에 함께 끼울 수 있습니다. 피해는 어림값입니다.</p>' : ''}
    <div class="list">${bagHtml || '<div class="empty-note">가진 룬이 없습니다.<br><small>보스는 반드시, 강화 몬스터와 정예는 가끔 떨어뜨립니다.</small></div>'}</div>`;
}

function treePart(acts: Actions): string {
  const s = run.save;
  const pts = pointsLeft(s.level, s.skills);
  const art = (k: SkillDef) => (SKILL_ART[k.id] === 'potion' ? lootHtml('potion') : iconHtml(SKILL_ART[k.id]));
  const node = (k: SkillDef) => {
    const r = rankOf(s.skills, k.id);
    const chk = canLearn(s.level, s.skills, k.id);
    const full = r >= k.max;
    const locked = !chk.ok && !full && chk.reason !== '포인트 부족';
    const foot = chk.ok
      ? `<button class="primary" data-act="learn" data-id="${k.id}">${k.keystone ? '선택' : '배우기'}</button>`
      : `<div class="n-why ${full ? 'full' : ''}">${full ? (k.keystone ? '선택함' : '완성') : esc(chk.reason)}</div>`;
    return `<div class="node ${k.keystone ? 'ks' : ''} ${r > 0 ? 'has' : ''} ${locked ? 'locked' : ''}">
      <div class="n-art">${art(k)}${k.keystone ? '' : `<b>${r}<small>/${k.max}</small></b>`}</div>
      <div class="n-name">${esc(k.name)}</div>${k.keystone ? '' : meter(r / k.max, 'var(--cc)')}
      <div class="n-per">${esc(k.per)}</div>${foot}</div>`;
  };
  const cols = SKILL_COLUMNS.map((title, c) => `<div class="tree-col ${COL_CLASS[c]}"><h4>${title}</h4>${SKILLS.filter((k) => k.col === c && !k.keystone).sort((a, b) => a.row - b.row).map(node).join('<i class="link"></i>')}</div>`).join('');
  const ks = SKILL_COLUMNS.map((title, c) => `<div class="ks-pair ${COL_CLASS[c]}"><span>${title}</span>${SKILLS.filter((k) => k.col === c && k.keystone).map(node).join('')}</div>`).join('');
  const cost = s.freeReset ? 0 : resetCost(s.level);
  const price = s.freeReset ? '무료 1회' : goldHtml(cost);
  const advice = autoLearn(s.level, s.skills) !== s.skills;
  const armed = view.confirm === 'skreset';
  acts.learn = (el) => {
    const id = el.dataset.id as SkillId;
    s.skills = learn(s.level, s.skills, id);
    changed();
    persist();
    const def = SKILL_BY_ID[id];
    if (def.keystone && keystoneOf(s.skills, def.col) === id) {
      sfx('legend');
      ui.banner(`핵심 특성 「${def.name}」`, def.per, '#ffd27a');
    }
    renderMenu();
  };
  acts.skauto = () => {
    s.skills = autoLearn(s.level, s.skills);
    changed();
    persist();
    sfx('legend');
    renderMenu();
  };
  acts.skreset = () => {
    if (view.confirm !== 'skreset') {
      view.confirm = 'skreset';
    } else if (s.gold >= cost) {
      s.gold -= cost;
      s.skills = {};
      s.freeReset = false;
      changed();
      persist();
      view.confirm = null;
      ui.toast('스킬 포인트를 돌려받았습니다', 'good');
    }
    renderMenu();
  };
  return `<div class="points ${pts ? 'have' : ''}"><span>남은 포인트</span><b>${pts}</b><small>40까지 레벨마다 1점, 그 뒤 2레벨마다 1점. 다 찍을 수 없으니 골라서</small></div>
    <div class="ui-scroll"><details class="states"><summary>상태 연계: 묻히고, 쌓고, 터뜨리기</summary><p>상태가 묻은 적을 주력 · 평타로 때리면 머리 위 칸이 셋까지 찹니다. 셋이 다 찬 적은 묵직한 한 방에 터집니다: 평소 40%, 버프가 켜져 있으면 100% (적마다 4초에 한 번). 궁극기는 맞은 적을 모두, 찬 칸만큼(40 · 70 · 100%) 터뜨립니다.</p>${STATE_IDS.map((k) => `<div><i style="background:#${STATES[k].color.toString(16).padStart(6, '0')}"></i><b>${STATES[k].name}</b><span>${STATES[k].desc}</span></div>`).join('')}<p>속성 룬 · 특성 「깊은 상처」 · 버프 「원소 부여」 · 일부 궁극기 · 전설 효과로 묻힙니다.</p></details>${advice ? '<div class="btns"><button class="wide-btn" data-act="skauto">남은 포인트 추천대로 찍기</button></div>' : ''}<div class="tree">${cols}</div>
    <h4 class="sect">핵심 특성 <small>레벨 ${KEYSTONE_LEVEL}부터 갈래마다 하나만</small></h4>${ks}
    <div class="btns"><button class="wide-btn ${armed ? 'danger' : ''}" data-act="skreset" ${s.gold < cost ? 'disabled' : ''}>${armed ? `정말 초기화 (${price})` : `특성 초기화 ${price}`}</button></div></div>`;
}

function emberPart(acts: Actions): string {
  const s = run.save;
  const e = s.ember;
  if (s.level < MAX_LEVEL && e.earned <= 0) {
    return `<div class="ui-scroll"><div class="empty-note big">레벨 ${MAX_LEVEL}에 열립니다<br><small>최고 레벨 뒤에도 경험치로 끝없이 강해지는 「잔불 각인」입니다.</small>${meter(s.level / MAX_LEVEL, '#ff9a3c', `Lv ${s.level} / ${MAX_LEVEL}`)}</div></div>`;
  }
  const left = emberLeft(e);
  const need = emberExpFor(e.earned);
  const into = emberSpent(e) % EMBER_BREAK_EVERY;
  const rows = EMBER_STATS.map((k) => {
    const d = EMBER_DEFS[k];
    const n = e.spent[k] ?? 0;
    return `<div class="card"><div class="c-main"><div class="c-title">${esc(d.name)}<small>${n} / ${d.max}</small></div>${meter(n / d.max, '#ff9a3c')}<p>${esc(d.per)}</p></div>
      <div class="c-side"><button class="primary" data-act="ember" data-k="${k}" ${canInvest(e, k) ? '' : 'disabled'}>+1</button></div></div>`;
  }).join('');
  acts.ember = (el) => {
    const r = invest(s.ember, el.dataset.k as EmberStat);
    if (!r.ok) return;
    changed();
    persist();
    if (r.broke) {
      sfx('legend');
      ui.banner(`잔불 돌파 ${emberBreaks(s.ember)}회!`, `주는 피해 +${Math.round(EMBER_BREAK_DMG * 100)}% (누적 +${Math.round(emberBreaks(s.ember) * EMBER_BREAK_DMG * 100)}%)`, '#ffb050');
    }
    renderMenu();
  };
  return `<div class="points ${left ? 'have' : ''}"><span>남은 포인트</span><b>${left}</b><small>레벨 ${MAX_LEVEL} 뒤의 경험치가 포인트가 됩니다</small></div>
    <div class="ember-bars"><small>다음 포인트</small>${meter(e.exp / need, 'var(--exp)', `${e.exp.toLocaleString('ko-KR')} / ${need.toLocaleString('ko-KR')}`)}
    <small>다음 돌파</small>${meter(into / EMBER_BREAK_EVERY, '#ff9a3c', `${into} / ${EMBER_BREAK_EVERY}점`)}</div>
    <p class="note">돌파 ${emberBreaks(e)}회, 주는 피해 +${Math.round(emberBreaks(e) * EMBER_BREAK_DMG * 100)}%</p>
    <div class="ui-scroll list">${rows}</div>`;
}
