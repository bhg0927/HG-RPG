/**
 * 메뉴 「스킬」 탭의 틀과 「기술」 화면.
 * 네 화면(기술 · 룬 · 특성 · 각인)이 같은 방식이다: 위에서 그림을 누르면 아래에 설명과 단추 하나가 나온다.
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { MAINS, SIG_MAIN, MAINS_OF, type MainId } from '../../data/mains';
import { activeBuff, activeBuffs, BUFF2_LEVEL, BUFF_IDS, BUFFS, buffUnlocked, type BuffId } from '../../data/buffs';
import { SIG_STAGE } from '../../data/techs';
import { ULT_FX, ULTS, ULTS_OF, type UltId, ultUnlocked, type WeaponUltId } from '../../data/ult';
import { currentMain, currentMasteryLevel, currentUlt, persist, run, stats, ultNow } from '../../state/game';
import { BASIC_PER_SEC, buildGain } from '../../systems/balance';
import { EVO_MASTERY, evosOf } from '../../data/evos';
import { activeEvo, giftReady, mainRuneFx, mainRunes } from '../../systems/mainRunes';
import { mainUnlocked, manaFlow } from '../../systems/mana';
import { emberLeft } from '../../systems/ember';
import { weaponTypeOf } from '../../systems/items';
import { MAX_LEVEL } from '../../systems/progression';
import { pointsLeft } from '../../systems/skills';
import { nextReward, pickUlt, runeSlots, sigOf } from '../../systems/techs';
import { iconHtml } from '../icons';
import { subTabs, techIcon } from '../parts';
import { ui } from '../ui';
import { emberPart } from './ember';
import { renderMenu } from './index';
import { runePart } from './runes';
import { runeGem } from '../runeArt';
import { treePart } from './tree';

export function skillsTab(acts: Actions): string {
  const s = run.save;
  const ember = s.level >= MAX_LEVEL || s.ember.earned > 0;
  const sub = view.skillsSub;
  acts.sub = (el) => {
    view.skillsSub = el.dataset.id as typeof view.skillsSub;
    view.confirm = null;
    renderMenu();
  };
  const tabs = subTabs(sub, [
    { id: 'tech', label: '기술' },
    { id: 'rune', label: '룬', badge: giftReady(s.techs, s.level) ? '!' : 0 },
    { id: 'tree', label: '특성', badge: pointsLeft(s.level, s.skills) },
    { id: 'ember', label: '각인', badge: ember ? emberLeft(s.ember) : 0 },
  ]);
  return tabs + { tech: techPart, rune: runePart, tree: treePart, ember: emberPart }[sub](acts);
}

const sec = (ms: number) => `${Number((ms / 1000).toFixed(1))}초`;
/** 배율을 오르내림으로 */
export const pctText = (r: number) => {
  const n = Math.round((r - 1) * 100);
  return n > 0 ? `<i class="up">▲${n}%</i>` : n < 0 ? `<i class="down">▼${-n}%</i>` : '그대로';
};
/** 평타일 때는 들고 있는 무기 그림 */
export const mainIcon = (id: MainId | null, cls = '') => (id ? techIcon(MAINS[id].icon, 'fire', cls) : `<span class="tico fire">${run.save.equip.weapon ? iconHtml(run.save.equip.weapon.base) : ''}</span>`);

/** 고를 수 있는 것 하나: 목록에는 그림과 이름, 누르면 아래에 나머지 */
interface Pick {
  id: string;
  icon: string;
  name: string;
  /** 이름 옆의 짧은 값 (마나 · 대기시간) */
  tag: string;
  desc: string;
  on: boolean;
  /** 잠긴 이유. 열렸으면 '' */
  lock: string;
  /** 설명 아래에 붙는 것 */
  extra?: string;
  /** 진화 고르기 (주공격만) */
  evo?: string;
}

function techPart(acts: Actions): string {
  const s = run.save;
  const wt = weaponTypeOf(s.equip.weapon);
  const sig = sigOf(s.equip.weapon?.base, s.awaken);
  const slot = view.skillSlot;
  const main = currentMain();
  const buff = activeBuff(s.buff, s.level);
  const buffsNow = activeBuffs(s.buff, s.buff2, s.level);
  const two = s.level >= BUFF2_LEVEL;
  const ultId = currentUlt();
  const ultOpen = ultUnlocked(s.level, ultId);
  const mLv = currentMasteryLevel();

  const mains = (): Pick[] => {
    const st = stats();
    const ids: MainId[] = [...MAINS_OF[wt], ...(sig ? [SIG_MAIN[sig.tech]] : [])];
    const list = ids.map((id): Pick => {
      const m = MAINS[id];
      const boss = sig && id === SIG_MAIN[sig.tech] ? sig : null;
      const open = boss ? boss.open : mainUnlocked(id, mLv);
      const fx = mainRuneFx(mainRunes(s.techs, id, s.level), activeEvo(s.techs.evo, id, mLv), s.techs.fxPick[id]);
      const f = manaFlow(id, st, st.attackSpeed, BASIC_PER_SEC[wt], fx);
      const facts = `<div class="facts"><div><small>한 적</small><b>${pctText(buildGain(id, fx, st, 1).gain)}</b></div><div><small>무리</small><b>${pctText(buildGain(id, fx, st, 4).gain)}</b></div><div><small>마나 유지</small><b>${Math.round(Math.min(1, f.uptime) * 100)}%</b></div></div><p class="note">피해는 평타만 쓸 때와 견준 어림값. 마나가 떨어진 동안에는 평타 발동.</p>`;
      return { id, icon: mainIcon(id, open ? '' : 'dim'), name: `${boss ? '★ ' : ''}${m.name}`, tag: `마나 ${Number((m.cost * fx.cost).toFixed(1))}${m.beats.length > 3 ? ' (한 번)' : ''}`, desc: m.desc, on: id === main, lock: open ? '' : boss ? `${boss.who} 각성 ${SIG_STAGE}단계에 열림` : `무기 숙련 ${m.mastery}에 열림`, extra: open ? facts : '', evo: open ? evoHtml(id) : '' };
    });
    return [{ id: '', icon: mainIcon(null), name: '평타', tag: '마나 없음', desc: '기본 연속 공격. 맞힐 때마다 마나 소량 회복', on: !main, lock: '' }, ...list];
  };
  const evoOpen = mLv >= EVO_MASTERY;
  const evoHtml = (id: MainId) => {
    const defs = evosOf(id);
    const now = activeEvo(s.techs.evo, id, mLv);
    if (!defs.length) return '';
    return `<h4 class="sect">진화 <small>${evoOpen ? '둘 중 하나, 언제든 무료로 바꿈' : `무기 숙련 ${EVO_MASTERY}에 열림 (지금 ${mLv})`}</small></h4><div class="evos">${defs
      .map((d) => `<button class="evo ${d.id === now ? 'on' : ''}" data-act="evo" data-id="${d.id === now ? '' : d.id}" data-main="${id}" ${evoOpen ? '' : 'disabled'}><b>${d.id === now ? '✓ ' : ''}${esc(d.name)}</b><span>${esc(d.desc)}</span><span class="gain-t"><span>한 적 ${pctText(d.gain[0])}</span><span>무리 ${pctText(d.gain[1])}</span></span></button>`)
      .join('')}</div>`;
  };
  const buffs = (): Pick[] =>
    BUFF_IDS.map((id) => {
      const d = BUFFS[id];
      const ok = buffUnlocked(id, s.level);
      return { id, icon: techIcon(d.icon, 'green', ok ? '' : 'dim'), name: d.name, tag: `대기 ${sec(d.cooldown)}`, desc: d.desc, on: buffsNow.includes(id), lock: ok ? '' : `레벨 ${d.level}에 열림` };
    });
  const ults = (): Pick[] =>
    ([...ULTS_OF[wt], ...(sig ? [sig.tech] : [])] as UltId[]).map((id) => {
      const u = ULTS[id];
      const boss = sig && id === sig.tech ? sig : null;
      const ok = ultUnlocked(s.level, id) && (!boss || boss.open);
      return { id, icon: techIcon(u.icon, 'fire', ok ? '' : 'dim'), name: `${boss ? '★ ' : ''}${u.name}`, tag: `대기 ${sec(ultNow(id).cooldownMs)}`, desc: `${u.desc}. 보스는 한 번에 최대 체력의 ${Math.round(ultNow(id).cap * 100)}%까지`, on: ok && id === ultId, lock: ok ? '' : boss && !boss.open ? `${boss.who} 각성 ${SIG_STAGE}단계에 열림` : `레벨 ${u.level}에 열림` };
    });

  const list = { main: mains, buff: buffs, ult: ults }[slot]();
  const cur = list.find((p) => p.id === view.skillPick) ?? list.find((p) => p.on) ?? list[0];
  const hint = {
    main: '공격 버튼을 누르고 있으면 연속 발동',
    buff: `${two ? '버튼 한 번에 둘 다 발동, 대기시간은 긴 쪽. ' : ''}켜진 동안 묵직한 한 방을 먹이면 가득 찬 상태가 가장 세게 폭발`,
    ult: '쓰는 동안 무적',
  }[slot];

  acts.slot = (el) => {
    view.skillSlot = el.dataset.id as typeof slot;
    view.skillPick = null;
    renderMenu();
  };
  acts.look = (el) => {
    view.skillPick = el.dataset.id!;
    renderMenu();
  };
  acts.torune = () => {
    view.skillsSub = 'rune';
    view.runeFor = slot === 'ult' ? 'ult' : 'main';
    view.runePick = null;
    renderMenu();
  };
  acts.evo = (el) => {
    const id = el.dataset.main as MainId;
    if (!evoOpen) return;
    const d = evosOf(id).find((x) => x.id === el.dataset.id);
    if (d) {
      s.techs.evo[id] = d.id;
      sfx('legend');
      ui.toast(`진화 「${d.name}」`, 'good');
    } else delete s.techs.evo[id];
    persist();
    renderMenu();
  };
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
    } else return;
    persist();
    ui.toast(id ? `공격 버튼에 「${MAINS[id].name}」` : '공격 버튼에 평타', 'good');
    renderMenu();
  };
  acts.buff = (el) => {
    const id = el.dataset.id as BuffId;
    if (!buffUnlocked(id, s.level)) return;
    if (id === s.buff2) s.buff2 = buff;
    s.buff = id;
    persist();
    ui.toast(`버프 「${BUFFS[id].name}」`, 'good');
    renderMenu();
  };
  /** 둘째 칸 (이미 첫째 칸에 있으면 자리를 바꾼다) */
  acts.buff2 = (el) => {
    const id = el.dataset.id as BuffId | '';
    if (!two || (id && !buffUnlocked(id, s.level))) return;
    if (id && id === buff) s.buff = buffsNow[1] ?? BUFF_IDS.find((b) => b !== id)!;
    s.buff2 = id;
    persist();
    ui.toast(id ? `둘째 버프 「${BUFFS[id].name}」` : '둘째 버프 비움', 'good');
    renderMenu();
  };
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

  const buffButtons = (id: BuffId) => {
    const at = buffsNow.indexOf(id);
    const btn = (act: string, n: number, label: string) => (at === n ? `<div class="d-state">✓ ${label}</div>` : `<button class="primary" data-act="${act}" data-id="${id}">${label}에 넣기</button>`);
    return `<div class="btns">${btn('buff', 0, '첫째 칸')}${btn('buff2', 1, '둘째 칸')}</div>`;
  };
  const load = (id: typeof slot, icon: string, kind: string, name: string) => `<button class="${id === slot ? 'on' : ''}" data-act="slot" data-id="${id}">${icon}<small>${kind}</small><b>${esc(name)}</b></button>`;
  const gems = slot === 'main' ? (main ? mainRunes(s.techs, main, s.level) : []) : slot === 'ult' ? s.techs.runes.slice(0, runeSlots(s.level)) : [];
  const runeRow = gems.length ? `<button class="go-rune" data-act="torune"><span>끼운 룬</span>${gems.map((k) => (k ? runeGem(k) : '<span class="rune none"></span>')).join('')}<i>바꾸기 ›</i></button>` : '';
  const nr = nextReward(s.level);
  return `<div class="loadout">
      ${load('main', mainIcon(main), '주공격', main ? MAINS[main].name : '평타')}
      ${load('buff', techIcon(BUFFS[buff].icon, 'green'), '버프', buffsNow.map((id) => BUFFS[id].name).join(' + '))}
      ${load('ult', techIcon(ULTS[ultId].icon, 'fire', ultOpen ? '' : 'dim'), '궁극기', ultOpen ? ULTS[ultId].name : `레벨 ${ULT_FX.level}에 열림`)}
    </div>
    <div class="ui-scroll" data-slot="${slot}">
      <div class="picks" style="--n:${Math.max(4, list.length)}">${list.map((p) => `<button class="${p === cur ? 'look' : ''} ${p.on ? 'on' : ''} ${p.lock ? 'lock' : ''}" data-act="look" data-id="${p.id}">${p.icon}<b>${esc(p.name)}</b></button>`).join('')}</div>
      <div class="detail"><div class="d-head"><b>${esc(cur.name)}</b><small>${esc(cur.tag)}</small></div><p>${esc(cur.desc)}</p>
        ${slot === 'buff' && two && !cur.lock ? buffButtons(cur.id as BuffId) : cur.on ? '<div class="d-state">✓ 사용 중</div>' : cur.lock ? `<div class="d-state off">🔒 ${esc(cur.lock)}</div>` : `<button class="primary wide-btn" data-act="${slot}" data-id="${cur.id}">이 기술 쓰기</button>`}
        ${cur.extra ?? ''}</div>
      ${runeRow}${cur.evo ?? ''}
      <p class="note">${hint}${nr ? `<br>다음 보상 <b>레벨 ${nr.level}</b> ${esc(nr.text)}` : ''}</p></div>`;
}
