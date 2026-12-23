/**
 * 메뉴 「스킬」 탭: 특수 기술과 보조 기술 · 기술 룬 · 특성 트리 · 잔불 각인
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { MAINS, MAINS_OF, type MainId } from '../../data/mains';
import { AUX, AUX_IDS, auxUnlocked } from '../../data/aux';
import { KEYSTONE_LEVEL, SKILL_BY_ID, SKILL_COLUMNS, SKILLS, type SkillDef, type SkillId } from '../../data/skills';
import { RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNES, SIG_STAGE, TECHS, TECHS_OF, type TechId } from '../../data/techs';
import { ULT, ULT_FX, ultUnlocked } from '../../data/ult';
import { changed, currentMain, currentMasteryLevel, persist, run, stats } from '../../state/game';
import { BASIC_PER_SEC } from '../../systems/balance';
import { mainUnlocked, manaFlow } from '../../systems/mana';
import { canInvest, EMBER_BREAK_DMG, EMBER_BREAK_EVERY, EMBER_DEFS, EMBER_STATS, emberBreaks, emberExpFor, emberLeft, emberSpent, invest, type EmberStat } from '../../systems/ember';
import { weaponTypeOf } from '../../systems/items';
import { MAX_LEVEL } from '../../systems/progression';
import { canLearn, keystoneOf, learn, pointsLeft, rankOf, resetCost } from '../../systems/skills';
import { activeTech, canMergeRune, equipRune, mergeRune, nextReward, parseRune, pickTech, runeDesc, runeMergeGold, runeName, runeSlots, sigOf, techUnlocked, unequipRune } from '../../systems/techs';
import { iconHtml, lootHtml } from '../icons';
import { goldHtml, meter, subTabs, techIcon } from '../parts';
import { ui } from '../ui';
import { renderMenu } from './index';

/** 특성마다 어울리는 그림 (장비 그림판에서 빌려 쓴다) */
const SKILL_ART: Record<SkillId, string> = {
  sharp: 'runed_sword', precision: 'fang_necklace', finisher: 'chief_greatblade',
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
    { id: 'tech', label: '기술' },
    { id: 'rune', label: '룬' },
    { id: 'tree', label: '특성', badge: pts },
    { id: 'ember', label: '각인', badge: ember ? emberLeft(s.ember) : 0 },
  ]);
  const body = { tech: techPart, rune: runePart, tree: treePart, ember: emberPart }[sub](acts);
  return tabs + body;
}

const curTech = () => {
  const s = run.save;
  const wt = weaponTypeOf(s.equip.weapon);
  const sig = sigOf(s.equip.weapon?.base, s.awaken);
  return { wt, sig, cur: activeTech(s.techs, wt, s.level, sig?.open ? sig.tech : null) };
};
const sec = (ms: number) => `${Number((ms / 1000).toFixed(1))}초`;

/** 기술 한 칸. right = 고르기 단추나 잠금 안내 */
const techCard = (icon: string, name: string, cd: number, desc: string, state: 'on' | 'open' | 'lock', right: string) =>
  `<div class="card tcard ${state}">${icon}<div class="c-main"><div class="c-title">${esc(name)}<small>대기 ${sec(cd)}</small></div><p>${esc(desc)}</p></div><div class="c-side">${right}</div></div>`;
const USING = '<b class="using">사용 중</b>';
const lock = (t: string) => `<small class="lock">🔒<br>${esc(t)}</small>`;

function techPart(acts: Actions): string {
  const s = run.save;
  const { wt, sig, cur } = curTech();
  const ultOpen = ultUnlocked(s.level);
  const load = (icon: string, kind: string, name: string) => `<div>${icon}<small>${kind}</small><b>${esc(name)}</b></div>`;
  const main = currentMain();
  const mLv = currentMasteryLevel();
  const st = stats();
  const mains = MAINS_OF[wt].map((id) => {
    const m = MAINS[id];
    const open = mainUnlocked(id, mLv);
    const f = manaFlow(id, st, st.attackSpeed, BASIC_PER_SEC[wt]);
    const flow = f.uptime >= 1 ? '<i class="up">마나가 마르지 않음</i>' : `계속 때릴 때 ${Math.round(f.uptime * 100)}%는 이 기술, 나머지는 평타`;
    return `<div class="card tcard ${id === main ? 'on' : open ? 'open' : 'lock'}">${techIcon(m.icon, 'fire', open ? '' : 'dim')}<div class="c-main"><div class="c-title">${esc(m.name)}<small class="mana-t">마나 ${m.cost}${m.id === 'whirl' ? ' (한 바퀴)' : ''}</small></div><p>${esc(m.desc)}</p>${open ? `<p class="flow">${flow}</p>` : ''}</div><div class="c-side">${id === main ? USING : open ? `<button class="primary" data-act="main" data-id="${id}">고르기</button>` : lock(`숙련 ${m.mastery}`)}</div></div>`;
  });
  const wIcon = `<span class="tico fire">${s.equip.weapon ? iconHtml(s.equip.weapon.base) : ''}</span>`;
  mains.unshift(`<div class="card tcard ${main ? 'open' : 'on'}">${wIcon}<div class="c-main"><div class="c-title">평타<small>마나 없음</small></div><p>기본 연속 공격만 씁니다. 맞힐 때마다 마나를 조금 되찾습니다</p></div><div class="c-side">${main ? '<button class="primary" data-act="main" data-id="">고르기</button>' : USING}</div></div>`);
  const loadout = `<div class="loadout four">
    <div>${main ? techIcon(MAINS[main].icon, 'fire') : wIcon}<small>공격 버튼</small><b>${main ? esc(MAINS[main].name) : '평타'}</b></div>
    ${load(techIcon(TECHS[cur].icon, 'violet'), '특수 기술', TECHS[cur].name)}
    ${load(techIcon(`ico-${s.aux}`, 'green'), '보조 기술', AUX[s.aux].name)}
    ${load(techIcon(`ico-ult-${wt}`, 'fire', ultOpen ? '' : 'dim'), '필살기', ultOpen ? ULT[wt].name : `Lv ${ULT_FX.level}에 열림`)}
  </div>`;
  const techs = TECHS_OF[wt].map((id) => {
    const t = TECHS[id];
    const open = techUnlocked(id, s.level);
    const on = id === cur;
    return techCard(techIcon(t.icon, 'violet', open ? '' : 'dim'), t.name, t.cooldown, t.desc, on ? 'on' : open ? 'open' : 'lock', on ? USING : open ? `<button class="primary" data-act="tech" data-id="${id}">고르기</button>` : lock(`Lv ${t.level}`));
  });
  // 보스 무기를 들었을 때만: 고유 기술
  if (sig) {
    const t = TECHS[sig.tech];
    const on = cur === sig.tech;
    techs.push(techCard(techIcon(t.icon, 'violet', sig.open ? '' : 'dim'), `★ ${t.name}`, t.cooldown, `이 무기의 고유 기술. ${t.desc}`, on ? 'on' : sig.open ? 'open' : 'lock', on ? USING : sig.open ? '<button class="primary" data-act="techsig">고르기</button>' : lock(`${sig.who} 각성 ${SIG_STAGE}단계`)));
  }
  const auxs = AUX_IDS.map((id) => {
    const d = AUX[id];
    const on = s.aux === id;
    const ok = auxUnlocked(id, s.level);
    return techCard(techIcon(`ico-${id}`, 'green', ok ? '' : 'dim'), d.name, d.cooldown, d.desc, on ? 'on' : ok ? 'open' : 'lock', on ? USING : ok ? `<button class="primary" data-act="aux" data-id="${id}">고르기</button>` : lock(`Lv ${d.level}`));
  });
  acts.main = (el) => {
    const id = el.dataset.id as MainId | '';
    if (!id) delete s.techs.main[wt];
    else if (mainUnlocked(id, mLv)) s.techs.main[wt] = id;
    else return;
    persist();
    ui.toast(id ? `공격 버튼에 「${MAINS[id].name}」` : '공격 버튼에 평타', 'good');
    renderMenu();
  };
  acts.tech = (el) => {
    const id = el.dataset.id as TechId;
    if (pickTech(s.techs, id, s.level)) {
      persist();
      ui.toast(`기술 「${TECHS[id].name}」`, 'good');
    }
    renderMenu();
  };
  acts.techsig = () => {
    if (!sig?.open) return;
    s.techs.sig = true;
    persist();
    ui.toast(`고유 기술 「${TECHS[sig.tech].name}」`, 'good');
    renderMenu();
  };
  acts.aux = (el) => {
    const id = el.dataset.id as (typeof AUX_IDS)[number];
    if (!auxUnlocked(id, s.level)) return;
    s.aux = id;
    persist();
    renderMenu();
  };
  const nr = nextReward(s.level);
  return `${loadout}<div class="ui-scroll">
    <h4 class="sect">주력 기술 <small>공격 버튼을 누르고 있으면 계속</small></h4><div class="list">${mains.join('')}</div>
    <h4 class="sect">특수 기술 <small>기술 버튼, 마나 없이 대기시간만</small></h4><div class="list">${techs.join('')}</div>
    <h4 class="sect">보조 기술 <small>무기와 상관없이 하나</small></h4><div class="list">${auxs.join('')}</div>
    <h4 class="sect">필살기</h4><div class="list">${techCard(techIcon(`ico-ult-${wt}`, 'fire', ultOpen ? '' : 'dim'), ULT[wt].name, ULT_FX.cooldownMs, ULT[wt].desc, ultOpen ? 'on' : 'lock', ultOpen ? '' : lock(`Lv ${ULT_FX.level}`))}</div>
    ${nr ? `<p class="note">다음 구간 보상 <b>Lv ${nr.level}</b> ${esc(nr.text)}</p>` : ''}</div>`;
}

function runePart(acts: Actions): string {
  const s = run.save;
  const { cur } = curTech();
  const slots = runeSlots(s.level);
  const gem = (k: string) => `<span class="rune" style="--g:${RUNES[parseRune(k)!.type].color}">${parseRune(k)!.grade}</span>`;
  const slotHtml = RUNE_SLOT_LEVELS.map((lv, i) => {
    if (i >= slots) return `<div class="rslot lock"><span class="rune none">🔒</span><small>Lv ${lv}에 열림</small></div>`;
    const k = s.techs.runes[i];
    return k
      ? `<div class="rslot on">${gem(k)}<b style="color:${RUNES[parseRune(k)!.type].color}">${esc(runeName(k))}</b><small>${esc(runeDesc(k))}</small><button data-act="runeoff" data-i="${i}">빼기</button></div>`
      : `<div class="rslot"><span class="rune none"></span><small>${i + 1}칸 비어 있음</small></div>`;
  }).join('');
  const bag = Object.keys(s.techs.bag).filter((k) => (s.techs.bag[k] ?? 0) > 0).sort();
  const bagHtml = bag.map((k) => {
    const n = s.techs.bag[k];
    const r = parseRune(k)!;
    const dup = s.techs.runes.some((x, i) => i < slots && parseRune(x)?.type === r.type);
    const put = Array.from({ length: slots }, (_, i) => `<button data-act="runeon" data-k="${k}" data-i="${i}" ${dup && parseRune(s.techs.runes[i])?.type !== r.type ? 'disabled' : ''}>${slots > 1 ? `${i + 1}칸에` : '끼우기'}</button>`).join('');
    const mg = n >= 3 && r.grade < RUNE_MAX_GRADE ? `<button data-act="runemerge" data-k="${k}" ${canMergeRune(s.techs.bag, k, s.gold) ? '' : 'disabled'}>합치기<small>${goldHtml(runeMergeGold(r.grade))}</small></button>` : '';
    return `<div class="card">${gem(k)}<div class="c-main"><div class="c-title"><span style="color:${RUNES[r.type].color}">${esc(runeName(k))}</span><small>×${n}</small></div><p>${esc(runeDesc(k))}</p></div><div class="c-side">${put}${mg}</div></div>`;
  }).join('');
  acts.runeon = (el) => {
    if (equipRune(s.techs, Number(el.dataset.i), el.dataset.k!, s.level)) persist();
    else ui.toast('같은 종류의 룬은 한 칸에만 끼울 수 있습니다', 'warn');
    renderMenu();
  };
  acts.runeoff = (el) => {
    unequipRune(s.techs, Number(el.dataset.i));
    persist();
    renderMenu();
  };
  acts.runemerge = (el) => {
    const cost = mergeRune(s.techs.bag, el.dataset.k!, s.gold);
    if (cost > 0) {
      s.gold -= cost;
      persist();
      sfx('legend');
      const r = parseRune(el.dataset.k!)!;
      ui.toast(`✧ ${runeName(`${r.type}${r.grade + 1}`)}이(가) 되었습니다`, 'item', RUNES[r.type].color);
    }
    renderMenu();
  };
  return `<div class="rune-top">${techIcon(TECHS[cur].icon, 'violet')}<div class="rslots">${slotHtml}</div></div>
    <p class="note">룬은 특수 기술 「${esc(TECHS[cur].name)}」에 힘을 더합니다. 같은 룬 3개는 한 등급 위로 합칠 수 있습니다.</p>
    <div class="ui-scroll"><h4 class="sect">가진 룬 <small>${bag.length}종</small></h4>
    <div class="list">${bagHtml || '<div class="empty-note">가진 룬이 없습니다.<br><small>25레벨 이상 지역의 보스는 반드시, 강화 몬스터와 정예는 가끔 떨어뜨립니다.</small></div>'}</div></div>`;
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
  const cost = resetCost(s.level);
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
  acts.skreset = () => {
    if (view.confirm !== 'skreset') {
      view.confirm = 'skreset';
    } else if (s.gold >= cost) {
      s.gold -= cost;
      s.skills = {};
      changed();
      persist();
      view.confirm = null;
      ui.toast('스킬 포인트를 돌려받았습니다', 'good');
    }
    renderMenu();
  };
  return `<div class="points ${pts ? 'have' : ''}"><span>남은 포인트</span><b>${pts}</b><small>40까지 레벨마다 1점, 그 뒤 2레벨마다 1점. 다 찍을 수 없으니 골라서</small></div>
    <div class="ui-scroll"><div class="tree">${cols}</div>
    <h4 class="sect">핵심 특성 <small>레벨 ${KEYSTONE_LEVEL}부터 갈래마다 둘 중 하나</small></h4>${ks}
    <div class="btns"><button class="wide-btn ${armed ? 'danger' : ''}" data-act="skreset" ${s.gold < cost ? 'disabled' : ''}>${armed ? `정말 초기화 (${goldHtml(cost)})` : `특성 초기화 ${goldHtml(cost)}`}</button></div></div>`;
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
