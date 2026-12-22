/**
 * 메뉴 「스킬」 탭: 무기 기술 · 룬 · 보조 기술 · 스킬 · 핵심 특성 · 잔불 각인
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { AUX, AUX_IDS, auxUnlocked } from '../../data/aux';
import { WEAPON_LABEL } from '../../data/items';
import { KEYSTONE_LEVEL, SKILLS, SKILL_BY_ID, SKILL_COLUMNS, type SkillId } from '../../data/skills';
import { RUNES, RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, SIG_STAGE, TECHS, TECHS_OF, type TechId, runeMergeGold } from '../../data/techs';
import { changed, persist, run } from '../../state/game';
import { EMBER_BREAK_DMG, EMBER_BREAK_EVERY, EMBER_DEFS, EMBER_STATS, type EmberStat, canInvest, emberBreaks, emberExpFor, emberLeft, emberSpent, invest } from '../../systems/ember';
import { weaponTypeOf } from '../../systems/items';
import { MAX_LEVEL } from '../../systems/progression';
import { canLearn, keystoneOf, learn, pointsLeft, rankOf, resetCost } from '../../systems/skills';
import { activeTech, canMergeRune, equipRune, mergeRune, nextReward, parseRune, pickTech, runeDesc, runeName, runeSlots, sigOf, techUnlocked, unequipRune } from '../../systems/techs';
import { renderMenu } from './index';
import { ui } from '../ui';

export function skillsTab(acts: Actions): string {
  const s = run.save;
  const skPts = pointsLeft(s.level, s.skills);
  const card = (k: (typeof SKILLS)[number]) => {
    const r = rankOf(s.skills, k.id);
    const chk = canLearn(s.level, s.skills, k.id);
    const locked = !chk.ok && chk.reason !== '포인트 부족' && chk.reason !== '최대 단계';
    const ks = k.keystone ? ' ks' : '';
    const rank = k.keystone ? (r > 0 ? '<b class="ks-on">선택함</b>' : '') : `${'●'.repeat(r)}${'○'.repeat(k.max - r)}`;
    return `<div class="skill${ks} ${r > 0 ? 'has' : ''} ${locked ? 'locked' : ''}">
      <div class="sk-name">${esc(k.name)}</div>
      <div class="sk-rank">${rank}</div>
      <div class="sk-per">${esc(k.per)}</div>
      ${chk.ok ? `<button class="primary" data-act="learn" data-id="${k.id}">${k.keystone ? '선택' : '배우기'}</button>` : `<div class="sk-why">${esc(r >= k.max ? (k.keystone ? '' : '완성') : chk.reason)}</div>`}
    </div>`;
  };
  const cols = SKILL_COLUMNS.map((title, col) => {
    const normal = SKILLS.filter((k) => k.col === col && !k.keystone).sort((a, b) => a.row - b.row).map(card).join('');
    return `<div class="sk-col"><h4>${title}</h4>${normal}</div>`;
  }).join('');
  const ksRows = SKILL_COLUMNS.map((title, col) => `<div class="ks-row"><div class="ks-col">${title}</div>${SKILLS.filter((k) => k.col === col && k.keystone).map(card).join('')}</div>`).join('');
  const cost = resetCost(s.level);
  const armed = view.confirm === 'skreset';
  // 잔불 각인
  let ember = '';
  if (s.level >= MAX_LEVEL || s.ember.earned > 0) {
    const e = s.ember;
    const left = emberLeft(e);
    const need = emberExpFor(e.earned);
    const spent = emberSpent(e);
    const toBreak = EMBER_BREAK_EVERY - (spent % EMBER_BREAK_EVERY);
    const rows = EMBER_STATS.map((k) => {
      const d = EMBER_DEFS[k];
      const n = e.spent[k] ?? 0;
      return `<div class="row static"><span>${esc(d.name)} <b>${n}</b><small class="muted">/${d.max}</small><br><small class="muted">${esc(d.per)}</small></span>
        <button data-act="ember" data-k="${k}" ${canInvest(e, k) ? '' : 'disabled'}>+1</button></div>`;
    }).join('');
    ember = `<h4 class="ember-h">✦ 잔불 각인 <small class="muted">레벨 ${MAX_LEVEL} 이후 경험치로 계속 성장</small></h4>
      <div class="sub small">남은 포인트 <b>${left}</b> · 다음 포인트 ${e.exp.toLocaleString('ko-KR')} / ${need.toLocaleString('ko-KR')}<br>
      돌파 ${emberBreaks(e)}회 (주는 피해 +${Math.round(emberBreaks(e) * EMBER_BREAK_DMG * 100)}%) · <b>다음 돌파까지 ${toBreak}점</b></div>
      <div class="list">${rows}</div>`;
  } else {
    ember = `<p class="muted small">✦ 레벨 ${MAX_LEVEL}이 되면 「잔불 각인」이 열려 끝없이 강해질 수 있습니다.</p>`;
  }
  const auxRows = AUX_IDS.map((id) => {
    const d = AUX[id];
    const on = s.aux === id;
    const ok = auxUnlocked(id, s.level);
    return `<div class="row static"><span>${esc(d.name)} <small class="muted">대기 ${d.cooldown / 1000}초</small><br><small class="muted">${esc(d.desc)}</small></span>
      ${ok ? `<button data-act="aux" data-id="${id}" class="${on ? 'on' : ''}">${on ? '끼는 중' : '끼기'}</button>` : `<small class="muted">🔒 Lv ${d.level}</small>`}</div>`;
  }).join('');
  // ---- 무기 기술 (변형 · 룬) ----
  const wt = weaponTypeOf(s.equip.weapon);
  const sig = sigOf(s.equip.weapon?.base, s.awaken);
  const cur = activeTech(s.techs, wt, s.level, sig?.open ? sig.tech : null);
  const techCards = TECHS_OF[wt]
    .map((id) => {
      const t = TECHS[id];
      const open = techUnlocked(id, s.level);
      const on = id === cur;
      return `<div class="skill tech ${on ? 'has' : ''} ${open ? '' : 'locked'}">
        <div class="sk-name">${esc(t.name)}</div>
        <div class="sk-per">${esc(t.desc)}</div>
        <div class="sk-rank muted">대기 ${(t.cooldown / 1000).toFixed(1)}초</div>
        ${on ? '<div class="sk-why"><b class="ks-on">사용 중</b></div>' : open ? `<button class="primary" data-act="tech" data-id="${id}">고르기</button>` : `<div class="sk-why">🔒 레벨 ${t.level}</div>`}
      </div>`;
    })
    .join('');
  // 보스 무기를 들었을 때만: 고유 기술
  const sigCard = sig
    ? `<div class="skill tech ${cur === sig.tech ? 'has' : ''} ${sig.open ? '' : 'locked'}">
        <div class="sk-name">★ ${esc(TECHS[sig.tech].name)}</div>
        <div class="sk-per">${esc(TECHS[sig.tech].desc)}</div>
        <div class="sk-rank muted">대기 ${(TECHS[sig.tech].cooldown / 1000).toFixed(1)}초 · 이 무기의 고유 기술</div>
        ${cur === sig.tech ? '<div class="sk-why"><b class="ks-on">사용 중</b></div>' : sig.open ? '<button class="primary" data-act="techsig">고르기</button>' : `<div class="sk-why">🔒 ${esc(sig.who)} 각성 ${SIG_STAGE}단계 처치</div>`}
      </div>`
    : '';
  const slots = runeSlots(s.level);
  const slotHtml = RUNE_SLOT_LEVELS.map((lv, i) => {
    if (i >= slots) return `<div class="row static"><span class="muted">룬 ${i + 1}칸 · 🔒 레벨 ${lv}</span></div>`;
    const k = s.techs.runes[i];
    return k
      ? `<div class="row static"><span><b style="color:${RUNES[parseRune(k)!.type].color}">✧ ${esc(runeName(k))}</b><br><small class="muted">${esc(runeDesc(k))}</small></span><button data-act="runeoff" data-i="${i}">빼기</button></div>`
      : `<div class="row static"><span class="muted">룬 ${i + 1}칸 · 비어 있음</span></div>`;
  }).join('');
  const bagKeys = Object.keys(s.techs.bag).filter((k) => (s.techs.bag[k] ?? 0) > 0).sort();
  const bagHtml = bagKeys.length
    ? bagKeys
        .map((k) => {
          const n = s.techs.bag[k];
          const r = parseRune(k)!;
          const dup = s.techs.runes.some((x, i) => i < slots && parseRune(x)?.type === r.type);
          const putBtns = slots === 0 ? '' : Array.from({ length: slots }, (_, i) => `<button data-act="runeon" data-k="${k}" data-i="${i}" ${dup && parseRune(s.techs.runes[i])?.type !== r.type ? 'disabled' : ''}>${slots > 1 ? `${i + 1}칸에` : '끼우기'}</button>`).join('');
          const mg = n >= 3 && r.grade < RUNE_MAX_GRADE ? `<button data-act="runemerge" data-k="${k}" ${canMergeRune(s.techs.bag, k, s.gold) ? '' : 'disabled'}>합치기 ${runeMergeGold(r.grade)} G</button>` : '';
          return `<div class="row static"><span><b style="color:${RUNES[r.type].color}">✧ ${esc(runeName(k))}</b> ×${n}<br><small class="muted">${esc(runeDesc(k))}</small></span><span class="btns-inline">${putBtns}${mg}</span></div>`;
        })
        .join('')
    : `<p class="muted small">가진 룬이 없습니다. 25레벨 이상 지역의 보스는 반드시, 강화 몬스터 · 정예는 가끔 룬을 떨어뜨립니다.</p>`;
  const nr = nextReward(s.level);
  const techSection = `<div class="tech-wrap"><h4>⚔ 무기 기술 <small class="muted">${esc(WEAPON_LABEL[wt])} · 기술 버튼에 쓸 기술 하나</small></h4>
    <div class="sk-grid">${techCards}${sigCard}</div>
    <h4>✧ 기술 룬 <small class="muted">지금 쓰는 기술에만 · 같은 룬 3개 → 한 등급 위</small></h4>
    <div class="list">${slotHtml}</div><div class="list">${bagHtml}</div>
    ${nr ? `<p class="muted small">다음 구간 보상 · <b>Lv ${nr.level}</b>: ${esc(nr.text)}</p>` : ''}</div>`;
  acts.tech = (el) => {
    if (pickTech(s.techs, el.dataset.id as TechId, s.level)) {
      persist();
      ui.toast(`기술 「${TECHS[el.dataset.id as TechId].name}」`, 'good');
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
  const body = `<div class="sub">남은 포인트 <b>${skPts}</b> <span class="muted">· 40까지 레벨마다 1점, 그 뒤 2레벨마다 1점 · 다 찍을 수 없으니 골라서</span></div>
    <div class="ui-scroll">${techSection}<h4>◇ 보조 기술 <small class="muted">초록 버튼 · 무기와 상관없이 하나만</small></h4><div class="list">${auxRows}</div><div class="sk-grid">${cols}</div>
    <div class="ks-wrap"><h4>◆ 핵심 특성</h4><p class="muted small">레벨 ${KEYSTONE_LEVEL}부터 · 갈래마다 둘 중 하나만 · 싸우는 방식이 바뀝니다 (초기화로 다시 고를 수 있음)</p>${ksRows}</div>
    <div class="btns"><button class="${armed ? 'danger' : ''}" data-act="skreset" ${s.gold < cost ? 'disabled' : ''}>${armed ? `정말 초기화 (${cost} G)` : `스킬 초기화 ${cost} G`}</button></div>
    ${ember}</div>`;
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
  acts.aux = (el) => {
    const id = el.dataset.id as (typeof AUX_IDS)[number];
    if (!auxUnlocked(id, s.level)) return;
    s.aux = id;
    persist();
    renderMenu();
  };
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
  return body;
}
