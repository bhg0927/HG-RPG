/**
 * 화면 위에 겹치는 HTML 화면들: 제목, 대화창, 메뉴(장비·능력치·설정), 상점, 대장간, 알림.
 * 게임 그림(Phaser)과 따로 움직이며, 창이 열리면 onModalChange 로 알린다.
 */
import { audio, setIgnoreSilent, setSfxLevel, sfx } from '../audio/sfx';
import './theme.css';
import './ui.css';
import { BASE_BY_ID, ITEM_BASES, RARITIES, SLOT_LABEL, SLOTS, WEAPON_LABEL, type Item, type Slot } from '../data/items';
import { MAPS, type MapId, type NpcId } from '../data/maps';
import { deepWaypoints, entryArrive, WAYPOINT_IDS } from '../systems/travel';
import { currentGoal, sideNotes } from '../systems/journal';
import { ASPD_CAP, POTION } from '../config';
import { SHOP_GROUPS, shopGroups } from '../data/shop';
import { MATERIAL_IDS, MATERIALS, RECIPES, REROLL, type Materials, type Recipe } from '../data/crafting';
import { SKILL_COLUMNS, SKILLS, type SkillId } from '../data/skills';
import { settings } from '../input/controls';
import {
  changed,
  equip,
  equippedItems,
  eraseSave,
  hasSave,
  addItem,
  INVENTORY_MAX,
  weaponType,
  loadGame,
  persist,
  POTION_MAX,
  removeItem,
  run,
  startNewGame,
  stats,
  unequip,
  useSave,
} from '../state/game';
import { exportCode, importCode, parseSave, SAVE_KEY } from '../state/save';
import { enhanceChance, enhanceCost, getBase, itemName, itemStats, sellPrice, statLines, weaponTypeOf } from '../systems/items';
import { masteryKillsFor, masteryLevel, MASTERY_MAX, powerOf } from '../systems/growth';
import { canAfford, craftTier, pay, rerollAffixes } from '../systems/crafting';
import { makeItem } from '../systems/loot';
import { itemIcon, iconHtml, lootHtml } from './icons';
import { CODEX_MASTER_KILLS, CODEX_MONSTERS, codexBonus } from '../systems/codex';
import { MERC_COMBOS, MERC_IDS, MERC_PARTY2_LEVEL, MERC_SKILL_TRAIN, MERC_TRAIN_MAX, MERC_UNLOCK_TEXT, MERCS, type MercId } from '../data/mercs';
import { activeCombos, gearBonus, mercDamage, mercInterval, mercSkillCooldown, partyMax, toggleParty, trainCost } from '../systems/mercs';
import { canLearn, learn, pointsLeft, pointsTotal, rankOf, resetCost } from '../systems/skills';
import { computeStats, expToNext, MAX_LEVEL, type DerivedStats } from '../systems/progression';
import { POWER_BY_ID } from '../data/powers';
import { SET_OF_BASE, SETS } from '../data/sets';
import { GEM_MAX_GRADE, GEM_TYPES, GEMS, mergeGold, unsocketGold } from '../data/gems';
import { gemColor, gemKey, gemName, gemStat, merge, parseGem, returnGems, socketCount } from '../systems/gems';
import { setCounts, setInfo, statBonus, buildFx } from '../systems/build';
import { canInvest, EMBER_BREAK_DMG, EMBER_BREAK_EVERY, EMBER_DEFS, EMBER_STATS, emberBreaks, emberExpFor, emberLeft, emberSpent, invest, type EmberStat } from '../systems/ember';
import { AWAKEN_MAX, awakenedBoss, awakenScale, BOSS_INFO, BOSSES, clearedStage, isRift, maxPick, RIFT_EVERY, RIFT_FROM, sealedChance, type BossId } from '../systems/awaken';
import { earnedTitles, titleName, TITLES } from '../systems/titles';
import { RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNES, SIG_STAGE, TECHS, TECHS_OF, type TechId } from '../data/techs';
import { activeTech, canMergeRune, equipRune, mergeRune, nextReward, rewardsBetween, parseRune, pickTech, runeDesc, runeMergeGold, runeName, runeSlots, sigOf, techUnlocked, unequipRune } from '../systems/techs';
import { MASTERY_UNLOCKS, nextUnlock } from '../systems/growth';
import { keystoneOf, skillEffects } from '../systems/skills';
import { PITY_MAX } from '../systems/loot';
import { KEYSTONE_LEVEL, SKILL_BY_ID } from '../data/skills';
import { gainExp, lastEmberGain, stashItem } from '../state/game';
import { fillQuests, isDone, questHint, questReward, questTitle, QUEST_REGIONS, QUEST_STREAK, rerollCost } from '../systems/quests';
import { BOSS_KINDS, bossRankLabel, bossRankReward, bossRankScale } from '../systems/bossRank';
import { ULT_FX } from '../data/ult';
import { AUX, AUX_IDS, auxUnlocked, auxUnlockedBetween } from '../data/aux';

export interface StartInfo {
  map: MapId;
  arrive: string;
  intro?: boolean;
}

interface Choice {
  label: string;
  action: () => void;
  primary?: boolean;
}

type Actions = Record<string, (el: HTMLElement) => void>;

const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const nl = (s: string) => esc(s).replace(/\n/g, '<br>');

const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const HAS_AUDIO_SESSION = typeof navigator !== 'undefined' && 'audioSession' in navigator;

let root: HTMLDivElement;
let modal: HTMLDivElement;
let panel: HTMLDivElement;
let toasts: HTMLDivElement;
let actions: Actions = {};
let backdropCloses = false;
let open = false;

function init() {
  if (root) return;
  root = document.createElement('div');
  root.id = 'ui';
  root.innerHTML = '<div class="ui-toasts"></div><div class="ui-banners"></div><div class="ui-modal hidden"><div class="ui-panel"></div></div>';
  document.body.appendChild(root);
  toasts = root.querySelector('.ui-toasts')!;
  modal = root.querySelector('.ui-modal')!;
  panel = root.querySelector('.ui-panel')!;
  panel.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || el.hasAttribute('disabled')) return;
    if (el.tagName === 'BUTTON') sfx('click');
    actions[el.dataset.act!]?.(el);
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal && backdropCloses) ui.close();
  });
}

/** 지금 그려진 화면 (같은 화면을 다시 그릴 때만 스크롤 위치를 유지) */
let viewKey = '';

function show(html: string, acts: Actions, opts: { closable?: boolean; wide?: boolean; cls?: string; view?: string } = {}) {
  init();
  panel.className = `ui-panel${opts.wide ? ' wide' : ''}${opts.cls ? ' ' + opts.cls : ''}`;
  const closeBtn = opts.closable ? '<button class="ui-x" data-act="close" aria-label="닫기">✕</button>' : '';
  const keepScroll = panel.querySelector('.ui-scroll')?.scrollTop ?? 0;
  panel.innerHTML = closeBtn + html;
  const sc = panel.querySelector('.ui-scroll');
  const view = opts.view ?? '';
  if (sc && opts.cls === 'keep' && open && view === viewKey) sc.scrollTop = keepScroll;
  viewKey = view;
  actions = { close: () => ui.close(), ...acts };
  backdropCloses = !!opts.closable;
  modal.classList.remove('hidden');
  if (!open) {
    open = true;
    ui.onModalChange(true);
  }
}

function fmtTime(ms: number) {
  const m = Math.floor(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`;
}

function itemMini(item: Item) {
  const s = itemStats(item);
  const parts: string[] = [];
  if (s.atk) parts.push(`공 ${s.atk}`);
  if (s.def) parts.push(`방 ${s.def}`);
  if (s.hp) parts.push(`체 ${s.hp}`);
  if (s.crit) parts.push(`치 ${s.crit}%`);
  if (s.moveSpeed) parts.push(`이속 ${s.moveSpeed}%`);
  if (s.attackSpeed) parts.push(`공속 ${s.attackSpeed}%`);
  return parts.join(' · ');
}

function itemTitle(item: Item) {
  const r = RARITIES[item.rarity];
  const base = getBase(item);
  const kind = base.slot === 'weapon' ? WEAPON_LABEL[weaponTypeOf(item)] : SLOT_LABEL[base.slot];
  return `<span class="r${item.rarity}">${esc(itemName(item))}</span> <small class="muted">${esc(r.name)} ${esc(kind)} · ${base.tier}단계</small>`;
}

/** 이 아이템으로 바꿔 끼면 능력치가 어떻게 바뀌나 */
function statsWith(item: Item): { cur: DerivedStats; next: DerivedStats } {
  const slot = getBase(item).slot;
  const cur = stats();
  const others = equippedItems().filter((i) => getBase(i).slot !== slot && i.uid !== item.uid);
  const newWeapon = slot === 'weapon' ? item : run.save.equip.weapon;
  const mLv = masteryLevel(run.save.mastery[weaponTypeOf(newWeapon)] ?? 0);
  const eq = [...others, item];
  const next = computeStats(run.save.level, eq, run.save.skills, mLv, statBonus(codexBonus(run.save.codex), eq, run.save.ember));
  return { cur, next };
}

/** 이 아이템으로 바꾸면 전투력이 얼마나 바뀌나 */
function powerGain(item: Item): number {
  const { cur, next } = statsWith(item);
  return powerOf(next) - powerOf(cur);
}

/** 지금 장비와 나란히 비교하는 표 */
function deltaHtml(item: Item): string {
  const slot = getBase(item).slot;
  const { cur, next } = statsWith(item);
  const style =
    slot === 'weapon' && weaponTypeOf(item) !== weaponTypeOf(run.save.equip.weapon)
      ? `<div class="muted small">싸우는 방식이 ${WEAPON_LABEL[weaponTypeOf(item)]}(으)로 바뀝니다</div>`
      : '';
  const line = (label: string, a: number, b: number, pct = '', cls = '') => {
    const d = b - a;
    return `<tr class="${cls}"><td>${label}</td><td>${a.toLocaleString('ko-KR')}${pct}</td><td><b>${b.toLocaleString('ko-KR')}${pct}</b></td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d === 0 ? '-' : `${d > 0 ? '▲' : '▼'}${Math.abs(d).toLocaleString('ko-KR')}`}</td></tr>`;
  };
  const rows: [keyof DerivedStats, string, number][] = [
    ['atk', '공격력', 1],
    ['def', '방어력', 1],
    ['maxHp', '최대 체력', 1],
    ['crit', '치명타', 100],
    ['moveSpeed', '이동 속도', 100],
    ['attackSpeed', '공격 속도', 100],
  ];
  const changedRows = rows.map(([k, label, mul]) => ({ label, a: Math.round(cur[k] * mul), b: Math.round(next[k] * mul), pct: mul === 100 ? '%' : '' })).filter((r) => r.a !== r.b);
  return `<table class="cmp"><tr><th></th><th>지금</th><th>바꾸면</th><th></th></tr>${line('전투력', powerOf(cur), powerOf(next), '', 'pw')}${changedRows.map((r) => line(r.label, r.a, r.b, r.pct)).join('')}</table>${style}`;
}

/** 등급 색 받침 위의 장비 그림 */
function itemBox(item: Item): string {
  return `<span class="gem-box r${item.rarity}">${itemIcon(item)}${item.plus ? `<span class="plus">+${item.plus}</span>` : ''}</span>`;
}

/** 장비창 위쪽: 내 모습 · 끼고 있는 장비 · 능력치 한 줄 */
function dollHtml(): string {
  const s = run.save;
  const st = stats();
  const wt = weaponTypeOf(s.equip.weapon);
  const sets = SETS.map((set) => ({ set, n: setCounts(equippedItems())[set.id] ?? 0 })).filter((x) => x.n >= 2);
  const legend = SLOTS.some((sl) => (s.equip[sl]?.rarity ?? 0) >= 3);
  const slots = SLOTS.map((slot) => {
    const it = s.equip[slot];
    return it
      ? `<button class="eq" data-act="sel" data-uid="${esc(it.uid)}">${itemBox(it)}<span class="eq-txt"><span class="eq-slot">${slot === 'weapon' ? WEAPON_LABEL[wt] : SLOT_LABEL[slot]}</span>
          <span class="eq-name r${it.rarity}">${it.awk ? '각성한 ' : ''}${esc(getBase(it).name)}${it.power ? ` <small class="pw">★${esc(POWER_BY_ID[it.power].name)}</small>` : ''}</span><span class="mini">${esc(itemMini(it))}</span></span></button>`
      : `<button class="eq" disabled><span class="gem-box empty">＋</span><span class="eq-txt"><span class="eq-slot">${SLOT_LABEL[slot]}</span><span class="muted">비어 있음</span></span></button>`;
  }).join('');
  const cell = (label: string, v: string | number) => `<div><small>${label}</small><b>${v}</b></div>`;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  // 그림판: 128px 칸, 10번째 줄이 앞을 보고 서 있는 모습
  return `<div class="doll">
      <div class="hero ${sets.some((x) => x.n >= 3) ? 'set' : legend ? 'lit' : ''}"><div class="hero-img" style="background-image:url(assets/lpc/knight-${wt === 'sword' ? 'sword' : 'bare'}.png);background-position-y:${-128 * 10}px"></div>
        <div class="hero-pw"><small>전투력</small><b>${powerOf(st).toLocaleString('ko-KR')}</b></div></div>
      <div class="eqs">${slots}</div>
    </div>
    <div class="statbar">${cell('공격', st.atk)}${cell('방어', st.def)}${cell('체력', st.maxHp)}${cell('치명타', pct(st.crit))}${cell('공속', pct(st.attackSpeed))}${cell('이속', pct(st.moveSpeed))}</div>
    ${sets.map((x) => `<div class="setline">◆ ${esc(x.set.name)} 세트 ${x.n}/3 · ${esc(x.n >= 3 ? x.set.three.desc : x.set.two.desc)}</div>`).join('')}`;
}

/** 보석 표시 점 (가방 칸처럼 좁은 곳). 넓은 곳은 lootHtml */
function gemDot(key: string, cls = '') {
  return `<span class="gem ${cls}" style="--g:${gemColor(key)}"></span>`;
}

/** 보석 홈 고르기 중 (어느 장비의 몇 번째 홈) */
let sockPick: { uid: string; i: number } | null = null;

/** 아이템 정보 팝업 (창 위에 겹침). 바깥을 누르면 닫힌다 */
function itemPopup(item: Item, equipped: boolean, buttons: string): string {
  const lines = statLines(item);
  const slot = getBase(item).slot;
  const cur = run.save.equip[slot];
  const vs = !equipped && cur ? `<div class="cmp-with">지금 장착: <span class="r${cur.rarity}">${esc(itemName(cur))}</span> · ${esc(itemMini(cur))}</div>` : '';
  const power = item.power ? `<div class="power">★ ${esc(POWER_BY_ID[item.power].name)} <span>${esc(POWER_BY_ID[item.power].desc)}</span></div>` : '';
  // 보석 홈
  const n = socketCount(item);
  let sockets = '';
  if (n > 0) {
    const cells: string[] = [];
    for (let i = 0; i < n; i++) {
      const g = item.gems?.[i];
      if (g) {
        const gs = gemStat(g)!;
        const grade = parseGem(g)!.grade;
        cells.push(`<button class="sock full" data-act="unsock" data-uid="${esc(item.uid)}" data-i="${i}">${lootHtml(g)}<span>${esc(gemName(g))}<br><small>${esc(formatStatShort(gs.stat, gs.value))} · 빼기 ${unsocketGold(grade)} G</small></span></button>`);
      } else {
        cells.push(`<button class="sock" data-act="sockpick" data-uid="${esc(item.uid)}" data-i="${i}"><span class="gem empty"></span><span>빈 홈<br><small>눌러서 보석 박기</small></span></button>`);
      }
    }
    sockets = `<div class="socks">${cells.join('')}</div>`;
    if (sockPick && sockPick.uid === item.uid) {
      const owned = Object.entries(run.save.gems).filter(([, c]) => c > 0).sort((a, b) => parseGem(b[0])!.grade - parseGem(a[0])!.grade);
      sockets += owned.length
        ? `<div class="gempick">${owned.map(([k, c]) => `<button data-act="sock" data-g="${k}">${lootHtml(k)} ${esc(gemName(k))} ×${c}<br><small>${esc(formatStatShort(gemStat(k)!.stat, gemStat(k)!.value))}</small></button>`).join('')}</div>`
        : '<div class="muted small">가진 보석이 없습니다. 몬스터·보스가 가끔 떨어뜨립니다.</div>';
    }
  }
  // 세트
  const setId = SET_OF_BASE[item.base];
  let setHtml = '';
  if (setId) {
    const eq = equippedItems();
    const withThis = equipped ? eq : [...eq.filter((i) => getBase(i).slot !== slot), item];
    const info = setInfo(setId, withThis);
    setHtml = `<div class="setbox"><b>세트: ${esc(info.name)}</b> <small>(${equipped ? '' : '끼면 '}${info.count}/3)</small>
      ${info.lines.map((l) => `<div class="${l.on ? 'on' : 'off'}">${l.need}세트: ${esc(l.desc)}</div>`).join('')}</div>`;
  }
  return `<div class="pop-bg" data-act="unsel"><div class="pop r${item.rarity}" data-act="noop">
    <div class="pop-head">${itemBox(item)}<div class="detail-title">${itemTitle(item)}</div></div>
    <div class="lines">${lines.base.map((l) => `<div>${esc(l)}</div>`).join('')}${lines.affix.map((l) => `<div class="affix">◆ ${esc(l)}</div>`).join('')}</div>
    ${power}${sockets}${setHtml}
    ${equipped ? '<div class="muted small">장착 중</div>' : `${deltaHtml(item)}${vs}`}
    <div class="btns">${buttons}</div>
  </div></div>`;
}

const STAT_NAMES: Record<string, string> = { atk: '공격력', def: '방어력', hp: '최대 체력', crit: '치명타' };

function formatStatShort(stat: string, v: number) {
  const label: Record<string, string> = { atk: '공격력', def: '방어력', hp: '체력', crit: '치명타', moveSpeed: '이속', attackSpeed: '공속' };
  return `${label[stat] ?? stat} +${v}${stat === 'crit' || stat === 'moveSpeed' || stat === 'attackSpeed' ? '%' : ''}`;
}

/** 보석 박기·빼기 동작 (가방·장착 장비 모두) */
function socketActs(acts: Actions, rerender: () => void) {
  const s = run.save;
  const find = (uid: string) => s.inventory.find((i) => i.uid === uid) ?? SLOTS.map((sl) => s.equip[sl]).find((i) => i?.uid === uid);
  acts.sockpick = (el) => {
    sockPick = { uid: el.dataset.uid!, i: Number(el.dataset.i) };
    rerender();
  };
  acts.sock = (el) => {
    if (!sockPick) return;
    const it = find(sockPick.uid);
    const g = el.dataset.g!;
    if (!it || (s.gems[g] ?? 0) <= 0) return;
    const gems = [...(it.gems ?? [])];
    while (gems.length < sockPick.i) gems.push('');
    gems[sockPick.i] = g;
    it.gems = gems.filter(Boolean).slice(0, socketCount(it));
    s.gems[g]--;
    if (s.gems[g] <= 0) delete s.gems[g];
    sockPick = null;
    changed();
    persist();
    sfx('success');
    ui.toast(`${gemName(g)}을(를) 박았습니다`, 'good');
    rerender();
  };
  acts.unsock = (el) => {
    const it = find(el.dataset.uid!);
    const i = Number(el.dataset.i);
    const g = it?.gems?.[i];
    if (!it || !g) return;
    const cost = unsocketGold(parseGem(g)!.grade);
    if (s.gold < cost) {
      ui.toast(`골드가 부족합니다 (${cost} G)`, 'warn');
      return;
    }
    s.gold -= cost;
    it.gems = it.gems!.filter((_, k) => k !== i);
    if (!it.gems.length) delete it.gems;
    s.gems[g] = (s.gems[g] ?? 0) + 1;
    changed();
    persist();
    rerender();
  };
}

/** 세트 효과가 새로 켜졌으면 큰 알림 */
function announceSets(before: Partial<Record<string, number>>) {
  const after = setCounts(equippedItems());
  for (const set of SETS) {
    const a = after[set.id] ?? 0;
    const b = before[set.id] ?? 0;
    if (a > b && (a === 2 || a === 3)) {
      sfx('legend');
      ui.banner(`세트 효과 「${set.name}」 ${a}세트!`, a === 3 ? set.three.desc : set.two.desc, '#6fffd2');
    }
  }
}

/** 팔거나 버린 장비의 보석을 주머니로 돌려주고 알린다 */
function giveBackGems(it: Item) {
  const n = returnGems(run.save.gems, it);
  if (n > 0) ui.toast(`박혀 있던 보석 ${n}개를 주머니로 돌려받았습니다`, 'good');
}

// ---------------------------------------------------------------------------
let menuTab: 'bag' | 'skills' | 'journal' | 'stats' | 'codex' | 'settings' = 'bag';
/** 수첩에서 단서를 펼친 목표 */
const cluesShown = new Set<string>();

function matsHtml(m: Materials): string {
  const parts = MATERIAL_IDS.filter((id) => (m[id] ?? 0) > 0).map((id) => `<span style="color:${MATERIALS[id].color}">${lootHtml(id, 'mini-i')}${MATERIALS[id].name} ${m[id]}</span>`);
  return parts.length ? parts.join(' · ') : '<span class="muted">재료 없음</span>';
}

/** 제작법 비용: 가진 양 / 필요한 양 */
function costHtml(r: Recipe): string {
  const s = run.save;
  const mats = MATERIAL_IDS.filter((id) => r.cost[id]).map((id) => {
    const have = s.materials[id] ?? 0;
    const need = r.cost[id]!;
    return `<span class="${have >= need ? '' : 'lack'}">${lootHtml(id, 'mini-i')}${MATERIALS[id].name} ${have}/${need}</span>`;
  });
  mats.push(`<span class="${s.gold >= r.gold ? '' : 'lack'}">${r.gold} G</span>`);
  return mats.join(' · ');
}
/** 알림 줄 (한 번에 하나) */
const TOAST_QUEUE_MAX = 5;
const toastQueue: { text: string; kind: string; color?: string }[] = [];
let toastNow: string | null = null;
function pumpToast() {
  if (toastNow !== null || !toastQueue.length) return;
  const t = toastQueue.shift()!;
  toastNow = t.text;
  const el = document.createElement('div');
  el.className = `ui-toast ${t.kind}`;
  el.textContent = t.text;
  if (t.color) el.style.borderColor = t.color;
  if (t.color && t.kind === 'item') el.style.color = t.color;
  toasts.appendChild(el);
  // 글이 길수록 오래, 뒤에 기다리는 알림이 있으면 짧게
  let ms = Math.min(4800, Math.max(2000, 1400 + t.text.length * 55));
  if (toastQueue.length) ms = Math.min(ms, t.kind === 'danger' ? 3200 : 1700);
  setTimeout(() => {
    el.classList.add('out');
    toastNow = null;
    pumpToast();
  }, ms);
  setTimeout(() => el.remove(), ms + 450);
}

let selected: string | null = null;
let bagFilter: 'all' | Slot = 'all';
let confirmKey: string | null = null;
/** 불러오기 확인 중인 저장 코드 (다시 그려도 입력이 사라지지 않게) */
let importDraft = '';
let importPreview = '';

function renderMenu() {
  const s = run.save;
  const pts = pointsLeft(s.level, s.skills) + emberLeft(s.ember);
  const goal = currentGoal(s.flags, s.deepest);
  if (menuTab === 'journal' && s.journalSeen !== goal.id) {
    s.journalSeen = goal.id;
    persist();
  }
  const newGoal = s.journalSeen !== goal.id;
  const tabs = (['bag', 'skills', 'journal', 'stats', 'codex', 'settings'] as const)
    .map(
      (t) =>
        `<button class="tab ${menuTab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${{ bag: '장비', skills: pts > 0 ? `스킬<span class="badge">${pts}</span>` : '스킬', journal: newGoal ? '수첩<span class="badge">!</span>' : '수첩', stats: '능력', codex: '도감', settings: '설정' }[t]}</button>`,
    )
    .join('');
  let body = '';
  const acts: Actions = {
    tab: (el) => {
      menuTab = el.dataset.tab as typeof menuTab;
      selected = null;
      confirmKey = null;
      importDraft = '';
      renderMenu();
    },
  };

  if (menuTab === 'bag') {
    const counts: Record<string, number> = { all: s.inventory.length };
    for (const it of s.inventory) counts[getBase(it).slot] = (counts[getBase(it).slot] ?? 0) + 1;
    const chips = (['all', ...SLOTS] as const)
      .map((f) => `<button class="chip ${bagFilter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${f === 'all' ? '전체' : SLOT_LABEL[f]} ${counts[f] ?? 0}</button>`)
      .join('');
    const order = { weapon: 0, armor: 1, accessory: 2 } as const;
    const shown = s.inventory
      .filter((it) => bagFilter === 'all' || getBase(it).slot === bagFilter)
      .map((it) => ({ it, b: getBase(it), gain: powerGain(it) }))
      .sort((x, y) => order[x.b.slot] - order[y.b.slot] || y.b.tier - x.b.tier || y.it.rarity - x.it.rarity || y.it.plus - x.it.plus);
    const tiles = shown
      .map(
        ({ it, gain }) => `<button class="tile r${it.rarity}" data-act="sel" data-uid="${esc(it.uid)}" aria-label="${esc(itemName(it))}">
          ${itemIcon(it)}${it.plus ? `<span class="plus">+${it.plus}</span>` : ''}${gain > 0 ? '<span class="gain">▲</span>' : ''}${SET_OF_BASE[it.base] ? '<span class="setmark">세트</span>' : ''}${it.gems?.length ? `<span class="gems">${it.gems.map((g) => gemDot(g, 'sm')).join('')}</span>` : ''}
        </button>`,
      )
      .join('');
    const empty = s.inventory.length
      ? '<div class="muted pad">이 종류의 장비가 없습니다.</div>'
      : '<div class="muted pad">가방이 비었습니다. 몬스터를 쓰러뜨려 장비를 모으세요.</div>';
    let pop = '';
    const selEq = SLOTS.map((sl) => s.equip[sl]).find((i) => i?.uid === selected);
    const selInv = s.inventory.find((i) => i.uid === selected);
    if (selEq) {
      pop = itemPopup(selEq, true, `<button data-act="unequip" data-slot="${getBase(selEq).slot}">해제</button><button data-act="unsel">닫기</button>`);
    } else if (selInv) {
      const armed = confirmKey === 'drop:' + selInv.uid;
      pop = itemPopup(
        selInv,
        false,
        `<button class="primary" data-act="equip" data-uid="${esc(selInv.uid)}">장착</button>
         <button class="${armed ? 'danger' : ''}" data-act="drop" data-uid="${esc(selInv.uid)}">${armed ? (selInv.gems?.length ? '정말 버리기 (보석은 돌려받음)' : '정말 버리기') : '버리기'}</button>
         <button data-act="unsel">닫기</button>`,
      );
    }
    body = `
      ${dollHtml()}
      <div class="sub">가방 <b class="${s.inventory.length > INVENTORY_MAX ? 'lack' : ''}">${s.inventory.length}</b> / ${INVENTORY_MAX}${s.inventory.length >= INVENTORY_MAX ? ' <span class="lack small">가득 참 · 정리 필요</span>' : ''} <span class="muted">· 물약 ${s.potions} · ${s.gold.toLocaleString('ko-KR')} G</span>
        <span class="muted small hint">▲ = 지금보다 강해짐</span></div>
      <div class="chips">${chips}</div>
      <div class="ui-scroll"><div class="grid">${tiles}${bagFilter === 'all' ? '<span class="tile-empty"></span>'.repeat(Math.max(0, INVENTORY_MAX - shown.length)) : ''}</div>${shown.length ? '' : empty}</div>
      <div class="sub small mats">재료: ${matsHtml(s.materials)}</div>${pop}`;
    acts.sel = (el) => {
      selected = el.dataset.uid || null;
      confirmKey = null;
      sockPick = null;
      renderMenu();
    };
    acts.unsel = () => {
      selected = null;
      confirmKey = null;
      sockPick = null;
      renderMenu();
    };
    acts.noop = () => {};
    acts.filter = (el) => {
      bagFilter = el.dataset.f as typeof bagFilter;
      renderMenu();
    };
    acts.equip = (el) => {
      const before = setCounts(equippedItems());
      equip(el.dataset.uid!);
      selected = null;
      sockPick = null;
      announceSets(before);
      renderMenu();
    };
    socketActs(acts, renderMenu);
    acts.unequip = (el) => {
      if (!unequip(el.dataset.slot as Slot)) ui.toast('가방이 가득 찼습니다', 'warn');
      selected = null;
      renderMenu();
    };
    acts.drop = (el) => {
      const key = 'drop:' + el.dataset.uid;
      if (confirmKey !== key) {
        confirmKey = key;
      } else {
        const it = removeItem(el.dataset.uid!);
        if (it) giveBackGems(it);
        selected = null;
        confirmKey = null;
      }
      renderMenu();
    };
  } else if (menuTab === 'skills') {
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
    const armed = confirmKey === 'skreset';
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
    body = `<div class="sub">남은 포인트 <b>${skPts}</b> <span class="muted">· 40까지 레벨마다 1점, 그 뒤 2레벨마다 1점 · 다 찍을 수 없으니 골라서</span></div>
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
      if (confirmKey !== 'skreset') {
        confirmKey = 'skreset';
      } else if (s.gold >= cost) {
        s.gold -= cost;
        s.skills = {};
        changed();
        persist();
        confirmKey = null;
        ui.toast('스킬 포인트를 돌려받았습니다', 'good');
      }
      renderMenu();
    };
  } else if (menuTab === 'journal') {
    const shown = cluesShown.has(goal.id);
    const notes = sideNotes(s.flags, { mercOwned: s.mercs.owned.length > 0, level: s.level });
    const places = WAYPOINT_IDS.filter((id) => s.visited.includes(id)).map((id) => esc(MAPS[id].name));
    body = `<div class="ui-scroll">
      <h4>📜 지금 목표 · ${esc(goal.title)}</h4>
      <div class="journal-rumor">“${esc(goal.rumor)}”</div>
      ${shown
        ? `<div class="journal-clue"><b>단서</b> ${esc(goal.clue)}</div>`
        : '<div class="btns"><button data-act="clue">단서 더 보기 <small>헤맬 때만 펼쳐 보세요</small></button></div>'}
      ${notes.length ? `<h4>곁가지 소문</h4><ul class="journal-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <h4>가 본 곳 <small class="muted">${places.length} / ${WAYPOINT_IDS.length}</small></h4>
      <p class="small">${places.length ? places.join(' · ') : '<span class="muted">아직 없음</span>'}</p>
      <p class="muted small">지도 가장자리의 이정표가 어디로 이어지는지 알려 줍니다 (가 본 곳만 이름이 보임). 가시덤불 · 잔해 · 물 · 용암으로 막힌 길은 보스를 쓰러뜨리면 열립니다.</p>
    </div>`;
    acts.clue = () => {
      cluesShown.add(goal.id);
      renderMenu();
    };
  } else if (menuTab === 'codex') {
    const cb = codexBonus(s.codex);
    const mons = CODEX_MONSTERS.map((m) => {
      const n = s.codex.kills[m.kind] ?? 0;
      const star = n > 0 && (m.boss || n >= CODEX_MASTER_KILLS) ? ' ★' : '';
      return n > 0
        ? `<div class="row static"><span>${m.boss ? '👑 ' : ''}${esc(m.name)}${star} <small class="muted">${esc(m.where)}</small></span><span class="small">${n.toLocaleString('ko-KR')}마리</span></div>`
        : `<div class="row static"><span class="muted">??? <small>${esc(m.where)}</small></span><span class="muted small">-</span></div>`;
    }).join('');
    const bySlot = SLOTS.map((slot) => {
      const all = ITEM_BASES.filter((b) => b.slot === slot);
      const got = all.filter((b) => s.codex.items.includes(b.id)).length;
      return `${SLOT_LABEL[slot]} ${got}/${all.length}`;
    }).join(' · ');
    const nextItems = 5 - (cb.items % 5);
    body = `<div class="ui-scroll">
      <p class="small">몬스터 <b>${cb.monsters} / ${cb.monstersTotal}</b> → 공격력 +${(cb.atkPct * 100).toFixed(1)}%<br>
      장비 <b>${cb.items} / ${cb.itemsTotal}</b> → 체력 +${Math.round(cb.hpPct * 100)}% <span class="muted">(다음 보너스까지 ${nextItems}종)</span><br>
      <span class="muted">${esc(bySlot)}</span></p>
      <p class="muted small">새 몬스터를 잡거나 새 장비를 손에 넣으면 영원히 강해집니다. 일반 몬스터는 ${CODEX_MASTER_KILLS}마리를 잡으면 ★</p>
      <div class="list">${mons}</div></div>`;
  } else if (menuTab === 'stats') {
    const st = stats();
    const row = (k: string, v: string | number) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
    const mRow = (w: 'sword' | 'axe' | 'staff') => {
      const kills = s.mastery[w] ?? 0;
      const lv = masteryLevel(kills);
      const next = lv >= MASTERY_MAX ? '최대' : `다음까지 ${masteryKillsFor(lv + 1) - kills}마리`;
      return row(`${WEAPON_LABEL[w]} 숙련`, `${lv}  (공격력 +${lv}% · ${next})`);
    };
    const w = weaponTypeOf(s.equip.weapon);
    const mlv = masteryLevel(s.mastery[w] ?? 0);
    const nu = nextUnlock(w, mlv);
    const got = MASTERY_UNLOCKS[w].filter((u) => u.lv <= mlv).map((u) => u.name);
    const eqs = equippedItems();
    const bfx = buildFx(eqs, s.ember, skillEffects(s.skills).dmgTaken);
    const counts = setCounts([...eqs]);
    const ownedBases = new Set([...s.inventory, ...eqs].map((i) => i.base));
    const setRows = SETS.filter((set) => Object.values(set.pieces).some((ids) => ids?.some((id) => ownedBases.has(id))))
      .map((set) => {
        const have = Object.values(set.pieces).filter((ids) => ids?.some((id) => ownedBases.has(id))).length;
        return `${esc(set.name)} ${have}/3${(counts[set.id] ?? 0) >= 2 ? ` (착용 ${counts[set.id]})` : ''}`;
      });
    const keys = [0, 1, 2].map((c) => keystoneOf(s.skills, c)).filter(Boolean).map((id) => SKILL_BY_ID[id!].name);
    const gemBest = Object.keys(s.gems).sort((a, b) => parseGem(b)!.grade - parseGem(a)!.grade)[0];
    const goal = (title: string, now: string, next: string) => `<div class="goal"><b>${esc(title)}</b><span>${now}</span><small class="muted">${next}</small></div>`;
    const growth = `<h4>성장 단계</h4><div class="goals">
      ${goal(`${WEAPON_LABEL[w]} 숙련 ${mlv}`, got.length ? esc(got.join(' · ')) : '해금 없음', nu ? `숙련 ${nu.lv}에 「${esc(nu.name)}」 · ${masteryKillsFor(nu.lv) - (s.mastery[w] ?? 0)}마리 남음` : '모두 해금')}
      ${goal('핵심 특성', keys.length ? esc(keys.join(' · ')) : '없음', s.level < KEYSTONE_LEVEL ? `레벨 ${KEYSTONE_LEVEL}에 열림` : keys.length < 3 ? '스킬 창 아래쪽에서 선택' : '세 갈래 모두 선택')}
      ${goal('보스 세트', setRows.length ? setRows.join('<br>') : '없음', '보스를 쓰러뜨리면 세트 조각 (처음엔 반드시)')}
      ${goal('전설 장비', `고유 효과 ${bfx.powers.size}개 착용`, `${PITY_MAX - s.pity}개 안에 전설 확정`)}
      ${goal('보석', gemBest ? `최고: ${esc(gemName(gemBest))}` : '없음', '같은 보석 3개 → 대장간에서 상위 보석')}
      ${s.level >= MAX_LEVEL ? goal('잔불 각인', `${s.ember.earned}점 · 돌파 ${emberBreaks(s.ember)}회`, `다음 돌파까지 ${EMBER_BREAK_EVERY - (emberSpent(s.ember) % EMBER_BREAK_EVERY)}점`) : ''}
    </div>`;
    const titles = earnedTitles(s);
    const titleHtml = `<h4>🏅 칭호 <small class="muted">${titles.length} / ${TITLES.length} · 화면 왼쪽 위에 표시 (능력치 변화 없음)</small></h4><div class="list">${TITLES.map((t) => {
      const has = titles.includes(t.id);
      return `<div class="row static"><span class="${has ? '' : 'muted'}">${has ? '' : '🔒 '}${esc(t.name)}<br><small class="muted">${esc(t.how)}</small></span>${has ? `<button data-act="title" data-id="${t.id}" class="${s.title === t.id ? 'on' : ''}">${s.title === t.id ? '떼기' : '달기'}</button>` : ''}</div>`;
    }).join('')}</div>`;
    acts.title = (el) => {
      s.title = s.title === el.dataset.id ? '' : el.dataset.id!;
      persist();
      renderMenu();
    };
    body = `<div class="ui-scroll">${growth}<table class="stats">
      ${row('전투력', powerOf(st).toLocaleString('ko-KR'))}
      ${bfx.dmgMult > 1 ? row('주는 피해', `+${Math.round((bfx.dmgMult - 1) * 100)}%`) : ''}
      ${bfx.takenMult < 1 ? row('받는 피해', `-${Math.round((1 - bfx.takenMult) * 100)}%`) : ''}
      ${row('레벨', `${s.level}  (경험치 ${s.exp} / ${expToNext(s.level)})`)}
      ${mRow('sword')}
      ${s.flags.wolfDefeated || s.mastery.axe || weaponTypeOf(s.equip.weapon) === 'axe' ? mRow('axe') : ''}
      ${s.flags.staffFound || s.mastery.staff || weaponTypeOf(s.equip.weapon) === 'staff' ? mRow('staff') : ''}
      ${row('체력', `${run.hp} / ${st.maxHp}`)}
      ${row('공격력', st.atk)}
      ${row('방어력', st.def)}
      ${row('치명타 확률', `${Math.round(st.crit * 100)}%`)}
      ${row('이동 속도', `${Math.round(st.moveSpeed * 100)}%`)}
      ${row('공격 속도', `${Math.round(st.attackSpeed * 100)}%${st.attackSpeed >= ASPD_CAP.base ? ' (최대)' : ''}`)}
      ${row('골드', `${s.gold} G`)}
      ${row('물약', `${s.potions} / ${POTION_MAX}`)}
      ${row('봉인석 파편', `${s.shards} / 5`)}
      ${s.mercs.party.length ? row('동행 용병', s.mercs.party.map((id) => `${MERCS[id].name} (훈련 ${s.mercs.train[id] ?? 0} · 피해 ${mercDamage(st.atk, id, s.mercs.train[id] ?? 0, { partySize: s.mercs.party.length, gear: s.mercs.gear[id] })})`).join(', ')) : ''}
      ${s.title ? row('칭호', esc(titleName(s.title))) : ''}
      ${s.flags.dragonDefeated ? row('보스 각성 (처치한 단계)', BOSSES.map((b) => `${b.short} ${clearedStage(s.awaken, b.id)}`).join(' · ')) : ''}
      ${row('시련의 굴 최고', s.deepest ? `지하 ${s.deepest}층` : '-')}
      ${row('처치한 몬스터', s.stats.kills)}
      ${row('최고 연속 처치', s.stats.bestCombo)}
      ${row('주운 전설 장비', s.stats.legendaries)}
      ${row('쓰러진 횟수', s.stats.deaths)}
      ${row('플레이 시간', fmtTime(s.stats.playMs))}
    </table>
    <p class="muted small">피해 = 공격력 × 기술 배율 × 100/(100+방어력) × 치명타 1.5배</p>${titleHtml}</div>`;
  } else {
    const code = exportCode(s);
    const armed = confirmKey === 'reset';
    body = `<div class="ui-scroll">
      <div class="set-row"><span>자동 공격 <small class="muted">(가까운 적을 알아서 공격)</small></span>
        <button class="toggle ${settings.autoAttack ? 'on' : ''}" data-act="auto">${settings.autoAttack ? '켬' : '끔'}</button></div>
      <div class="set-row"><span>효과음</span><span class="seg">${['끔', '작게', '보통', '크게']
        .map((l, i) => `<button class="toggle ${audio.level === i ? 'on' : ''}" data-act="sfx" data-v="${i}">${l}</button>`)
        .join('')}</span></div>
      ${
        HAS_AUDIO_SESSION
          ? `<div class="set-row"><span>무음 모드에서도 소리 <small class="muted">(아이폰 옆 무음 스위치를 켜 둬도 재생)</small></span>
        <button class="toggle ${audio.ignoreSilent ? 'on' : ''}" data-act="silent">${audio.ignoreSilent ? '켬' : '끔'}</button></div>`
          : '<p class="muted small">아이폰은 무음 모드(옆 스위치)를 켜면 효과음이 들리지 않습니다.</p>'
      }
      ${
        CAN_VIBRATE
          ? `<div class="set-row"><span>진동</span>
        <button class="toggle ${settings.vibrate ? 'on' : ''}" data-act="vib">${settings.vibrate ? '켬' : '끔'}</button></div>`
          : '<p class="muted small">진동: 이 기기의 브라우저는 진동을 지원하지 않습니다 (아이폰은 크롬·사파리 모두 미지원).</p>'
      }
      <div class="set-row"><span>효과 줄이기 <small class="muted">(폰이 버벅이면 켜기: 입자·화면 흔들림·공기 효과를 줄임)</small></span>
        <button class="toggle ${settings.lowFx ? 'on' : ''}" data-act="lowfx">${settings.lowFx ? '켬' : '끔'}</button></div>
      <h4>저장</h4>
      <p class="muted small">게임은 이 브라우저에 자동 저장됩니다 (마지막 저장: ${s.savedAt ? esc(new Date(s.savedAt).toLocaleString('ko-KR')) : '없음'}).
      브라우저 데이터를 지우거나 다른 브라우저·홈 화면 앱으로 옮기면 저장이 따로 놀 수 있으니, 가끔 <b>저장 코드</b>를 복사해 메모장에 보관하세요.</p>
      <textarea class="code" readonly rows="3">${esc(code)}</textarea>
      <div class="btns"><button data-act="copy">저장 코드 복사</button></div>
      <h4>저장 코드로 불러오기</h4>
      <textarea class="code" id="import-code" rows="3" placeholder="EMBER1: 로 시작하는 코드를 붙여넣기">${esc(importDraft)}</textarea>
      ${confirmKey === 'import' ? `<p class="small lack">불러올 저장: ${esc(importPreview)}<br>지금 진행(Lv ${s.level} · ${s.gold.toLocaleString('ko-KR')} G)은 덮어써져 사라집니다. 먼저 위의 저장 코드를 복사해 두세요.</p>` : ''}
      <div class="btns"><button class="${confirmKey === 'import' ? 'danger' : ''}" data-act="import">${confirmKey === 'import' ? '정말 덮어쓰고 불러오기' : '불러오기'}</button></div>
      <h4>처음부터</h4>
      <div class="btns"><button class="${armed ? 'danger' : ''}" data-act="reset">${armed ? '정말 지우고 처음부터' : '모든 진행 지우기'}</button></div>
      <p class="muted small">조작: 왼쪽 화면 드래그 = 이동 · 공격 버튼 길게 = 연속 공격 · PC는 WASD / J 공격 / K 구르기 / L 기술 / Q 물약 / E 대화 / I 메뉴</p>
      <h4>그림 출처</h4>
      <p class="muted small">Kenney — Tiny Dungeon · Tiny Town (CC0)<br>
      장비 · 재료 · 보석 아이콘 — 7Soul1 (CC0)<br>
      Liberated Pixel Cup (LPC) — Lanea Zimmerman (Sharm), Stephen Challener (Redshrike), William.Thompsonj, Charles Sanchez (CharlesGabriel), bluecarrot16, Johannes Sjölund (wulax), Michael Whitlock (bigbeargames), Matthew Krohn (makrohn), JaidynReiman, ElizaWy, Benjamin K. Smith (BenCreating), Reemax (Tuomo Untinen), Casper Nilsson, Daniel Armstrong (HughSpectrum), Xenodora, Hyptosis, Guido Bos, Daniel Eddeland (daneeklu), DarkwallLKE, Nila122, Sander Frenken (castelonia), Jetrel, Zabin, Surt, Buch, Johann Charlot, Gaurav Munjal, Ivan Voirol (Silver IV), Yar, Paulina Riva (PauR), ansimuz, Leonard Pabin, Chris Phillips, Barbara Rivera, Pierre Vigier (pvigier), Joe White, Luke Mehl, Manuel Riecke (MrBeast), Napsio (Vitruvian Studio), TheraHedwig, Evert, MuffinElZangano, Durrani, Dr. Jamgo, Ahmad3366, kheftel, Puffolotti, Buko Studios, bagzie 외<br>
      라이선스: OGA-BY 3.0 · CC-BY 3.0 · CC-BY-SA 3.0. <a href="assets/lpc/CREDITS.md" target="_blank" rel="noopener" style="color:#ffd98a">그림별 작가·라이선스·원본 주소</a></p>
    </div>`;
    acts.auto = () => {
      settings.autoAttack = !settings.autoAttack;
      renderMenu();
    };
    acts.sfx = (el) => {
      setSfxLevel(Number(el.dataset.v));
      persist();
      renderMenu();
      sfx('coin');
    };
    acts.silent = () => {
      setIgnoreSilent(!audio.ignoreSilent);
      persist();
      renderMenu();
    };
    acts.vib = () => {
      settings.vibrate = !settings.vibrate;
      renderMenu();
    };
    acts.lowfx = () => {
      settings.lowFx = !settings.lowFx;
      persist();
      renderMenu();
    };
    acts.copy = () => copyText(code);
    acts.import = () => {
      const ta = panel.querySelector<HTMLTextAreaElement>('#import-code')!;
      const data = importCode(ta.value);
      if (!data) {
        ui.toast('저장 코드가 올바르지 않습니다', 'danger');
        return;
      }
      if (confirmKey !== 'import' || ta.value !== importDraft) {
        // 한 번 더 눌러야 덮어쓴다
        importDraft = ta.value;
        importPreview = `Lv ${data.level} · ${data.gold.toLocaleString('ko-KR')} G · 봉인석 파편 ${data.shards}/5`;
        confirmKey = 'import';
        renderMenu();
        return;
      }
      importDraft = '';
      importPreview = '';
      confirmKey = null;
      useSave(data);
      persist();
      ui.close();
      ui.toast('저장 코드를 불러왔습니다', 'good');
      ui.hooks.restartWorld({ map: 'town', arrive: 'a' });
    };
    acts.reset = () => {
      if (confirmKey !== 'reset') {
        confirmKey = 'reset';
        renderMenu();
        return;
      }
      confirmKey = null;
      eraseSave();
      startNewGame();
      ui.close();
      ui.hooks.restartWorld({ map: 'town', arrive: 'a', intro: true });
    };
  }
  show(`<div class="head">${tabs}</div>${body}`, acts, { closable: true, wide: true, cls: 'keep', view: `menu:${menuTab}` });
}

function copyText(text: string) {
  const done = () => ui.toast('복사했습니다. 메모장 등에 붙여넣어 보관하세요', 'good');
  const fallback = () => {
    const ta = panel.querySelector<HTMLTextAreaElement>('textarea.code');
    if (!ta) return;
    ta.select();
    ta.setSelectionRange(0, text.length);
    try {
      document.execCommand('copy');
      done();
    } catch {
      ui.toast('자동 복사가 안 됩니다. 글자를 길게 눌러 직접 복사하세요', 'warn');
    }
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback);
  else fallback();
}

// ---------------------------------------------------------------------------
let shopTab: 'buy' | 'sell' = 'buy';

function renderShop() {
  const s = run.save;
  const tabs = `<button class="tab ${shopTab === 'buy' ? 'on' : ''}" data-act="tab" data-tab="buy">사기</button>
    <button class="tab ${shopTab === 'sell' ? 'on' : ''}" data-act="tab" data-tab="sell">팔기</button>`;
  const acts: Actions = {
    tab: (el) => {
      shopTab = el.dataset.tab as typeof shopTab;
      confirmKey = null;
      renderShop();
    },
  };
  let body: string;
  if (shopTab === 'buy') {
    const potionRow = `<div class="row static"><span>물약 <small class="muted">최대 체력의 ${Math.round(POTION.healRatio * 100)}% 회복 · ${s.potions}/${POTION_MAX}</small></span>
      <button data-act="buyPotion" ${s.gold < POTION.price || s.potions >= POTION_MAX ? 'disabled' : ''}>${POTION.price} G</button></div>`;
    const itemRow = (id: string) => {
      const b = BASE_BY_ID[id];
      const preview: Item = { uid: 'p', base: id, rarity: 0, tier: b.tier, affixes: [], plus: 0 };
      return `<div class="row static">${iconHtml(id)}<span><span class="r0">${esc(b.name)}</span> <small class="muted">${esc(SLOT_LABEL[b.slot])} · ${esc(itemMini(preview))}</small>
        <br><small>${deltaHtml(preview)}</small></span>
        <button data-act="buy" data-id="${id}" ${s.gold < b.price ? 'disabled' : ''}>${b.price} G</button></div>`;
    };
    const rows = shopGroups(s.flags)
      .map((g) => `<h4>${esc(MAPS[g.zone].name)} <small class="muted">${BASE_BY_ID[g.items[0]].tier}단계 장비</small></h4>${g.items.map(itemRow).join('')}`)
      .join('');
    const more = SHOP_GROUPS.some((g) => g.flag && !s.flags[g.flag]) ? '<p class="muted small">🔒 우두머리를 쓰러뜨릴 때마다 새 장비가 들어옵니다.</p>' : '';
    body = `<div class="ui-scroll list">${potionRow}${more}${rows}</div>`;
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
  } else {
    const rows = s.inventory
      .map((it) => {
        const armed = confirmKey === 'sell:' + it.uid;
        return `<div class="row static">${itemIcon(it)}<span><span class="r${it.rarity}">${esc(itemName(it))}</span> <small class="muted">${esc(itemMini(it))}</small>${it.gems?.length ? `<br><small class="muted">보석 ${it.gems.length}개는 주머니로 돌아옵니다</small>` : ''}</span>
          <button class="${armed ? 'danger' : ''}" data-act="sell" data-uid="${esc(it.uid)}">${armed ? '판매 확인' : `${sellPrice(it)} G`}</button></div>`;
      })
      .join('');
    const commons = s.inventory.filter((it) => it.rarity === 0);
    const bulk = commons.reduce((g, it) => g + sellPrice(it), 0);
    const bulkArmed = confirmKey === 'sellCommons';
    const bulkBtn = commons.length
      ? `<div class="btns"><button class="${bulkArmed ? 'danger' : ''}" data-act="sellCommons">${bulkArmed ? `정말 일반 ${commons.length}개 팔기 (${bulk} G)` : `일반 장비 모두 팔기 · ${commons.length}개 ${bulk} G`}</button></div>`
      : '';
    body = `${bulkBtn}<div class="ui-scroll list">${rows || '<div class="muted pad">팔 물건이 없습니다. (장착 중인 장비는 팔 수 없습니다)</div>'}</div>`;
    acts.sellCommons = () => {
      if (confirmKey !== 'sellCommons') {
        confirmKey = 'sellCommons';
        renderShop();
        return;
      }
      for (const it of commons) {
        if (!removeItem(it.uid)) continue;
        s.gold += sellPrice(it);
        returnGems(s.gems, it);
      }
      confirmKey = null;
      ui.toast(`일반 장비 ${commons.length}개를 ${bulk} G에 팔았습니다`, 'good');
      renderShop();
    };
    acts.sell = (el) => {
      const key = 'sell:' + el.dataset.uid;
      if (confirmKey !== key) {
        confirmKey = key;
        renderShop();
        return;
      }
      const it = removeItem(el.dataset.uid!);
      if (it) {
        s.gold += sellPrice(it);
        giveBackGems(it);
      }
      confirmKey = null;
      renderShop();
    };
  }
  show(
    `<div class="head"><div class="speaker">상인 브람</div><div class="gold">${s.gold} G</div></div><div class="head">${tabs}</div>${body}`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: `shop:${shopTab}` },
  );
}

/** 길잡이 돌: 가본 지역으로 바로 이동 */
function renderWaypoints() {
  const s = run.save;
  const rows = WAYPOINT_IDS.map((id) => {
    const m = MAPS[id];
    const ok = s.visited.includes(id);
    return ok
      ? `<div class="row static"><span>${esc(m.name)} <small class="muted">${esc(m.level ?? '')}</small></span><button class="primary" data-act="go" data-id="${id}">이동</button></div>`
      : `<div class="row static"><span class="muted">??? <small>아직 가보지 않은 곳</small></span></div>`;
  }).join('');
  const deep = deepWaypoints(s.deepest)
    .map((d) => `<button data-act="deep" data-d="${d}">지하 ${d}층${isRift(d) ? ' ✦균열' : ''}</button>`)
    .join('');
  const ret = s.portal
    ? `<p class="small">↩ 귀환 문이 열려 있습니다: <b>${esc(s.portal.map === 'deep' ? `시련의 굴 지하 ${s.portal.depth}층` : MAPS[s.portal.map as Exclude<MapId, 'deep'>].name)}</b> <span class="muted">(요새의 푸른 문)</span></p>`
    : '';
  show(
    `<h3>🗿 길잡이 돌</h3>
     <p class="muted small">한 번 가본 곳으로 바로 이동합니다. 밖에서는 오른쪽 위 <b>귀환</b> 버튼으로 요새에 돌아올 수 있고, 돌아온 자리로 가는 푸른 문이 요새에 열립니다.</p>
     ${ret}
     <div class="ui-scroll list">${rows}
       ${deep ? `<h4>시련의 굴 <small class="muted">· 최고 ${s.deepest}층, 5층마다 바로 이동</small></h4><div class="btns">${deep}</div>` : ''}
     </div>`,
    {
      go: (el) => {
        const id = el.dataset.id as Exclude<MapId, 'deep'>;
        ui.close();
        ui.onTravel(id, entryArrive(id));
      },
      deep: (el) => {
        ui.close();
        ui.onTravel('deep', 'a', Number(el.dataset.d));
      },
    },
    { closable: true, wide: true },
  );
}

// ---------------------------------------------------------------------------

let smithTab: 'enhance' | 'craft' | 'reroll' | 'gem' = 'enhance';

function renderSmith() {
  const s = run.save;
  const tabs = (['enhance', 'craft', 'reroll', 'gem'] as const)
    .map((t) => `<button class="tab ${smithTab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${{ enhance: '강화', craft: '제작', reroll: '재련', gem: '보석' }[t]}</button>`)
    .join('');
  const acts: Actions = {
    tab: (el) => {
      smithTab = el.dataset.tab as typeof smithTab;
      renderSmith();
    },
  };
  let body = '';
  if (smithTab === 'enhance') {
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
  } else if (smithTab === 'craft') {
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
  } else if (smithTab === 'gem') {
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
    { closable: true, wide: true, cls: 'keep', view: `smith:${smithTab}` },
  );
}

// ---------------------------------------------------------------------------
function renderCaptain(pickFor: MercId | null = null) {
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
    const head = `<span>${esc(d.name)} <small class="muted">${d.ranged ? '원거리' : '근접'} · ${esc(d.desc)}</small><br>`;
    const skillLine = `<small class="${lv >= MERC_SKILL_TRAIN && owned ? '' : 'muted'}">✦ ${esc(d.skill.name)}: ${esc(d.skill.desc)} · ${(mercSkillCooldown(id, s.level) / 1000).toFixed(0)}초${lv >= MERC_SKILL_TRAIN && owned ? '' : ` (훈련 ${MERC_SKILL_TRAIN}단계에 열림)`}</small>`;
    if (!unlocked) {
      return `<div class="row static">${head}<small class="muted">🔒 ${MERC_UNLOCK_TEXT[d.unlock]} 합류</small></span></div>`;
    }
    if (!owned) {
      return `<div class="row static">${head}<small>피해 ${mercDamage(atk, id, 0)} · ${(mercInterval(id, 0) / 1000).toFixed(1)}초마다</small><br>${skillLine}</span>
        <button data-act="hire" data-id="${id}" ${s.gold < d.hire ? 'disabled' : ''}>고용 ${d.hire} G</button></div>`;
    }
    const inParty = m.party.includes(id);
    const maxed = lv >= MERC_TRAIN_MAX;
    const cost = trainCost(lv);
    const bones = s.materials.bone ?? 0;
    const can = !maxed && s.gold >= cost.gold && bones >= (cost.materials.bone ?? 0);
    const g = m.gear[id];
    const gb = gearBonus(g);
    const size = inParty ? m.party.length : Math.min(max, m.party.length + 1);
    const dmg = (t: number) => mercDamage(atk, id, t, { partySize: size, gear: g });
    const gearLine = g
      ? `💍 <span class="r${g.rarity}">${esc(itemName(g))}</span> <small class="muted">(피해 +${gb.atk}${gb.crit ? ` · 치명 ${Math.round(gb.crit * 100)}%` : ''}${id === 'healer' && gb.hp ? ` · 치료 +${gb.hp}` : ''})</small>`
      : '<small class="muted">💍 장신구 칸 비어 있음</small>';
    return `<div class="row static">${head}<small>훈련 ${lv}/${MERC_TRAIN_MAX} · 피해 ${dmg(lv)}${maxed ? '' : ` → ${dmg(lv + 1)}`} · ${(mercInterval(id, lv) / 1000).toFixed(2)}초마다${size >= 2 ? ' <span class="muted">(2명 동행: 한 명 피해 절반)</span>' : ''}</small>
      ${maxed ? '' : `<br><small class="muted">훈련 비용: ${cost.gold} G · 뼛조각 ${cost.materials.bone} (보유 ${bones})</small>`}<br>${skillLine}<br>${gearLine}</span>
      <span class="btns col"><button data-act="toggle" data-id="${id}" class="${inParty ? 'on' : ''}">${inParty ? '동행 중' : '데려가기'}</button>
      <button data-act="train" data-id="${id}" ${can ? '' : 'disabled'}>${maxed ? '최대' : '훈련'}</button>
      ${g ? `<button data-act="ungear" data-id="${id}" ${s.inventory.length >= INVENTORY_MAX ? 'disabled' : ''}>장신구 받기</button>` : `<button data-act="gear" data-id="${id}">장신구 맡기기</button>`}</span></div>`;
  }).join('');
  const on = new Set(activeCombos(m.party, w));
  const combos = MERC_COMBOS.map((c) => {
    const who = c.mercs.map((x) => MERCS[x].name.split(' ')[1]).join(' + ');
    const wl = c.weapon ? ` + ${WEAPON_LABEL[c.weapon]}` : '';
    return `<div class="${on.has(c.id) ? '' : 'muted'} small">${on.has(c.id) ? '✅' : '▫'} <b>${esc(c.name)}</b> <small>(${esc(who)}${wl})</small> — ${esc(c.desc)}</div>`;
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
      const need = cost.materials.bone ?? 0;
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
    `<div class="head"><div class="speaker">용병대장 하르크</div><div class="gold">${s.gold} G</div></div>
     <p class="muted small">${partyText} 용병은 맞지 않고, 피해는 내 공격력에 비례합니다. 남는 장신구를 맡기면 그 공격력의 3배가 용병 피해에 더해집니다.</p>
     <div class="ui-scroll list">${rows}
       <div class="row static"><span><b>조합 효과</b> <small class="muted">(지금 동행 · 지금 무기 기준)</small>${combos}</span></div>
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
          return `<div class="row static">${itemIcon(it)}<span><span class="r${it.rarity}">${esc(itemName(it))}</span><br><small class="muted">용병 피해 +${gb.atk}${gb.crit ? ` · 치명 ${Math.round(gb.crit * 100)}%` : ''}${id === 'healer' && gb.hp ? ` · 치료 +${gb.hp}` : ''}</small></span>
          <button data-act="put" data-uid="${esc(it.uid)}">맡기기</button></div>`;
        })
        .join('')
    : '<p class="muted small">가방에 장신구가 없습니다.</p>';
  show(
    `<div class="head"><div class="speaker">${esc(MERCS[id].name)}에게 장신구 맡기기</div></div>
     <p class="muted small">맡긴 장신구는 '장신구 받기'로 언제든 돌려받습니다. 강화 · 옵션 · 보석은 용병 능력에 들어가지만, 세트 · 전설 고유 능력은 적용되지 않습니다.</p>
     <div class="ui-scroll list">${rows}</div>
     <div class="btns"><button data-act="back">돌아가기</button></div>`,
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

// ---------------------------------------------------------------------------
/** 의뢰 게시판: 짧은 목표 3개 + 보상, 보스 다시 도전 단계 */
function renderBoard() {
  const s = run.save;
  const qs = s.quests;
  fillQuests(qs, s.flags, Math.random);
  const cost = rerollCost(s.level);
  const rows = qs.list
    .map((q) => {
      const done = isDone(q);
      const rw = questReward(q, s.level, () => 0.99);
      const pct = Math.round((q.have / q.need) * 100);
      return `<div class="row static quest ${done ? 'done' : ''}"><span><b>${esc(questTitle(q))}</b> <small class="muted">${q.have} / ${q.need}</small>
        <div class="qbar"><i style="width:${pct}%"></i></div>
        <small class="muted">${esc(questHint(q))}</small><br>
        <small>보상: ${rw.gold.toLocaleString('ko-KR')} G · 경험치 ${rw.exp.toLocaleString('ko-KR')} · 물약 ${rw.potions}${q.kind === 'boss' ? ' · 보석' : ' · 보석(확률)'}</small></span>
        ${done ? `<button class="primary" data-act="claim" data-id="${q.id}">보상 받기</button>` : `<button data-act="reroll" data-id="${q.id}" ${s.gold < cost ? 'disabled' : ''}>바꾸기<br><small>${cost} G</small></button>`}</div>`;
    })
    .join('');
  const toStreak = QUEST_STREAK - (qs.done % QUEST_STREAK);
  const ranks = s.flags.dragonDefeated ? '' : BOSS_KINDS.filter((k) => (s.codex.kills[k] ?? 0) > 0)
    .map((k) => {
      const r = s.bossRank[k] ?? 0;
      const sc = bossRankScale(r);
      const rw = bossRankReward(r);
      const name = CODEX_MONSTERS.find((m) => m.kind === k)?.name ?? k;
      return `<div class="row static"><span>${esc(name)} <b>${r > 0 ? bossRankLabel(r) : '기본'}</b><br><small class="muted">체력 +${Math.round((sc.hp - 1) * 100)}% · 보상 +${Math.round((rw.exp - 1) * 100)}%${rw.bonusItem === 3 ? ' · 전설 확정' : rw.bonusItem === 2 ? ' · 희귀 장비 덤' : ''}</small></span></div>`;
    })
    .join('');
  const acts: Actions = {
    claim: (el) => {
      const i = qs.list.findIndex((q) => q.id === el.dataset.id);
      if (i < 0 || !isDone(qs.list[i])) return;
      const q = qs.list[i];
      const rw = questReward(q, s.level, Math.random);
      qs.list.splice(i, 1);
      qs.done++;
      s.gold += rw.gold;
      s.potions = Math.min(POTION_MAX, s.potions + rw.potions);
      if (rw.gem) s.gems[rw.gem] = (s.gems[rw.gem] ?? 0) + 1;
      const from = s.level;
      const lv = gainExp(rw.exp);
      sfx('success');
      ui.toast(`의뢰 보상: ${rw.gold} G · 경험치 ${rw.exp}${rw.gem ? ` · ${gemName(rw.gem)}` : ''}`, 'good', '#ffe08a');
      if (lv > 0) {
        sfx('levelup');
        const pts = pointsTotal(s.level) - pointsTotal(from);
        ui.toast(`레벨 ${s.level}!${pts > 0 ? ` 스킬 포인트 +${pts}` : ''}`, 'good');
        const news = [...rewardsBetween(from, s.level), ...auxUnlockedBetween(from, s.level).map((d) => `보조 기술 「${d.name}」`)];
        if (news.length) ui.banner('새로 열렸습니다!', `${news.join(' · ')} (가방 메뉴 → 스킬)`, '#ffd27a');
      }
      if (lastEmberGain > 0) ui.toast(`잔불 각인 포인트 +${lastEmberGain}`, 'good');
      if (qs.done % QUEST_STREAK === 0) {
        const tier = Math.max(...QUEST_REGIONS.filter((r) => !r.needs || s.flags[r.needs as keyof typeof s.flags]).map((r) => r.tier));
        const item = makeItem(tier, Math.random, { minRarity: 2 });
        if (addItem(item) || stashItem(item)) {
          sfx('rare');
          ui.banner(`📜 의뢰 ${qs.done}회 달성!`, `[${RARITIES[item.rarity].name}] ${itemName(item)} 을(를) 받았습니다`, RARITIES[item.rarity].color);
        }
      }
      fillQuests(qs, s.flags, Math.random);
      changed();
      persist();
      renderBoard();
    },
    reroll: (el) => {
      const i = qs.list.findIndex((q) => q.id === el.dataset.id);
      if (i < 0 || s.gold < cost) return;
      s.gold -= cost;
      qs.list.splice(i, 1);
      fillQuests(qs, s.flags, Math.random);
      persist();
      renderBoard();
    },
  };
  show(
    `<div class="head"><div class="speaker">📜 의뢰 게시판</div><div class="gold">${s.gold} G</div></div>
     <p class="muted small">끝낸 의뢰는 여기서 보상을 받습니다. ${QUEST_STREAK}개마다 희귀 이상 장비 (다음까지 <b>${toStreak}</b>개 · 지금까지 ${qs.done}개)</p>
     <div class="ui-scroll list">${rows}
     ${ranks ? `<h4>보스 다시 도전 단계</h4><p class="muted small">잡을 때마다 한 단계 올라 세지고 보상이 커집니다 (최대 ★10). 그 보스에게 쓰러지면 한 단계 내려갑니다.</p>${ranks}` : ''}</div>`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: 'board' },
  );
}

/** 조작법 (엔딩 뒤 내용은 엔딩을 본 다음에만) */
function helpText(): string {
  return (
    '【조작】\n' +
    '■ 이동: 화면 왼쪽 아무 데나 누르고 끌기\n' +
    '■ 공격(큰 주황 버튼): 길게 누르면 연속 공격, 가까운 적 자동 조준. 사람 옆에선 말풍선으로 바뀌어 대화\n' +
    '■ 구르기(파란 화살표): 잠깐 무적. 바닥의 빨간 예고를 보고 피하세요\n' +
    '■ 기술(보라 버튼): 무기마다 다른 강한 공격. 그림이 지금 고른 기술\n' +
    '■ 보조 기술(초록 버튼): 돌진 베기 · 수호 태세(Lv 8) · 화염병(Lv 14) · 전투 함성(Lv 20) 중 하나. 가방 → 스킬에서 고르기\n' +
    `■ 필살기(타오르는 버튼, Lv ${ULT_FX.level}): 화면의 적을 한꺼번에 쓸어버립니다. 대기 ${ULT_FX.cooldownMs / 1000}초, 쓰는 동안 무적. 보스는 한 번에 최대 체력의 ${ULT_FX.bossCap * 100}%까지\n` +
    '■ 물약(빨간 병): 체력 회복. 숫자는 남은 개수\n' +
    '■ 귀환(가방 아래 푸른 소용돌이): 1.5초 가만히 있으면 요새로. 요새의 푸른 문으로 떠났던 자리에 돌아갑니다\n\n' +
    '【길 찾기】\n' +
    '■ 가방 → 수첩: 지금 목표와 소문. 단서를 누르면 자세한 길\n' +
    '■ 길잡이 돌(요새의 푸른 룬 돌): 가본 지역과 시련의 굴(1층 · 5층마다)로 바로 이동\n' +
    '■ 지역 이름 옆 Lv가 나보다 높으면 주는 피해는 줄고 받는 피해는 늘어납니다. 너무 낮은 곳은 경험치가 줄어듭니다\n\n' +
    '【강해지기】\n' +
    '■ 가방 → 스킬: 스킬 포인트(★ 표시), 무기 기술 고르기(레벨 25 · 45에 하나씩 추가), 기술 룬(레벨 30 · 50에 한 칸씩)\n' +
    '■ 의뢰 게시판(요새 북쪽): 짧은 목표를 끝내고 보상 받기. 사냥터엔 가끔 몬스터 무리와 보물 고블린이 나타납니다\n' +
    '■ 상인: 우두머리를 쓰러뜨릴 때마다 새 장비가 들어옵니다\n' +
    '■ 대장간: 강화 · 제작 · 재련 · 보석 합치기\n' +
    `■ 용병대장(거대 늑대 처치 뒤): 용병 고용. 훈련 ${MERC_SKILL_TRAIN}단계에 고유 기술, 레벨 ${MERC_PARTY2_LEVEL}부터 두 명 동행, 남는 장신구를 맡길 수 있고 무기와 맞으면 조합 효과` +
    (run.save.flags.dragonDefeated
      ? '\n\n【엔딩 뒤】\n' +
        '■ 각성: 우두머리 다섯이 드래곤 급으로 강해집니다. 단계는 촌장에게서 고르기\n' +
        `■ 각성 ${SIG_STAGE}단계를 잡으면 그 보스 무기의 고유 기술이 열리고, 「봉인 수호자」 세트 조각이 나옵니다\n` +
        `■ 시련의 굴 ${RIFT_FROM}층부터 ${RIFT_EVERY}층마다 보스가 지키는 「봉인의 균열」\n` +
        `■ 레벨 ${MAX_LEVEL} 뒤의 경험치는 「잔불 각인」으로\n` +
        '■ 칭호: 가방 → 능력에서 달기'
      : '')
  );
}

function talkElder() {
  const f = run.save.flags;
  const text = f.dragonDefeated
    ? '자네 덕에 드래곤은 다시 깊은 잠에 들었네. 다섯 파편이 모여 봉인은 백 년 전보다 단단해졌지.\n\n이제 자네는 견습이 아니라 이 변경의 기사일세.\n\n그래도 몬스터가 다 사라진 건 아니야. 「시련의 굴」은 여전히 깊고, 아직 못 본 장비도 많을 걸세. 도감을 채워 보는 것도 좋겠지.\n\n화산에서 내려온 마법사 오르반이 용병대장 하르크 밑에 들어갔다네. 상인 브람도 안개 늪에서 구한 장비를 들여왔더군.'
    : f.hydraDefeated
    ? '네 번째 파편… 이제 남은 건 화산뿐이네. 드래곤이 잠든 바로 그곳 말일세.\n\n초원 북동쪽 끝, 용암이 식으며 「잿불 화산」으로 오르는 길이 열렸다네. 꼭대기 「용의 둥지」에 흑요 드래곤이 깨어나려 하고 있어.\n\n화산엔 불덩이를 쏘는 화염 정령과 불을 뿜는 드레이크가 있다네. 분화구가 붉게 달아오르면 피하게.\n\n드래곤은 불을 뿜고 나면 목의 열기 배출구가 드러난다고 하네. 그때를 노리게. 준비가 되면 가게, 기사여.\n\n늪에서 구해 낸 치유사 세린이 하르크에게 갔다더군. 다치면 치료해 줄 게야.'
    : f.golemDefeated
    ? '세 번째 파편까지… 자네가 아니었으면 이 요새는 벌써 무너졌을 걸세.\n\n네 번째 파편은 「안개 늪」에 있다네. 초원 남동쪽 끝, 물이 빠지면서 늪으로 가는 길이 드러났다더군. 늪 깊은 곳 히드라가 파편을 삼켰다는 이야기야.\n\n늪은 안개가 짙어 멀리 보이지 않고, 초록 독 웅덩이는 밟기만 해도 아프다네. 늪 마녀들은 묘한 지팡이를 쓴다더군. 하나 빼앗아 써 보는 것도 좋겠지.\n\n광산에서 풀려난 방패병이 용병대장 하르크를 찾아갔다더군. 둘이 함께라면 든든할 게야.'
    : f.wolfDefeated
    ? '두 번째 파편이로군… 검은 숲의 늑대들까지 날뛰었던 건 봉인이 흔들려서였어.\n\n세 번째 파편은 「버려진 광산」 깊은 곳에 있다네. 검은 숲 서쪽 끝에 무너졌던 갱도 입구가 늑대가 사라지면서 드러났다는군. 광산의 골렘이 심장에 파편을 품고 있다는 이야기가 있네.\n\n광산엔 쓰러져도 다시 일어나는 해골과 폭약을 놓고 도망치는 코볼트가 있다고 하니 조심하게. 바닥의 가시 함정도.\n\n요새에 용병대장 하르크가 왔다네. 혼자가 버겁다면 그를 찾아가 보게.\n\n(무기마다 숙련도가 쌓입니다. 메뉴 → 능력에서 확인하세요.)'
    : f.chiefDefeated
    ? '그 검은 파편… 봉인석이 틀림없네. 정말로 봉인이 깨지고 있는 게야.\n\n남은 파편은 검은 숲, 광산, 늪, 그리고 화산에 흩어져 있다고 전해지네. 그 길들은 아직 막혀 있지만… 때가 오면 자네가 가야 하네.\n\n초원 서쪽 가시덤불이 걷혔다네. 그 너머 「검은 숲」에 늑대 무리가 들끓는데, 무리의 우두머리가 두 번째 파편을 삼켰다는 소문이야. 늑대는 둘러싸고 번갈아 덤비니 조심하게.\n\n북동쪽 무너진 굴 「시련의 굴」도 다시 열렸네. 들어갈 때마다 모양이 바뀌고, 깊이 내려갈수록 강한 적과 좋은 장비가 기다릴 걸세.\n\n(레벨이 오르면 메뉴 → 스킬에서 포인트를 쓰고, 대장간에서 재료로 장비를 만들어 보세요.)'
    : '왔는가, 견습 기사.\n\n북쪽 초원에 고블린이 들끓고 있네. 초원 끝 바위 동굴은 옛 기사단 초소의 지하로 이어지는데, 고블린 족장이 거기 눌러앉았다는군.\n\n놈을 쓰러뜨려 주게. 가기 전에 상인 브람에게 물약을 사 두고, 바닥이 빨갛게 빛나면 구르게.';
  ui.dialog({
    speaker: '촌장 에드릭',
    text: f.dragonDefeated ? `${text}\n\n…그런데 봉인석이 다시 떨리고 있네. 드래곤뿐 아니라 자네가 쓰러뜨린 다섯 우두머리가 모두 깨어났어. 이번엔 하나같이 드래곤만큼 강하고, 쓰러질 때마다 더 강해져서 돌아온다네.\n\n시련의 굴 30층부터는 5층마다 「봉인의 균열」이 길을 막는다는군.` : text,
    choices: [
      { label: '알겠습니다', action: () => {}, primary: true },
      ...(f.dragonDefeated ? [{ label: '보스 각성 단계 고르기', action: () => pickAwakenBoss() }] : []),
      { label: '조작법 보기', action: () => ui.dialog({ title: '조작법', text: helpText(), choices: [{ label: '확인', action: () => {} }] }) },
    ],
  });
}

/** 각성: 어느 보스의 단계를 바꿀까 */
function pickAwakenBoss() {
  const aw = run.save.awaken;
  ui.dialog({
    title: '보스 각성 단계',
    text:
      '보스마다 단계를 따로 고릅니다. 열린 가장 높은 단계를 잡으면 다음 단계가 열립니다.\n\n' +
      `■ 각성 ${SIG_STAGE}단계 처치: 그 보스 무기의 고유 기술 해금\n` +
      '■ 각성한 보스의 세트 조각은 「각성한」 장비: 초반 보스 것도 최종 장비만큼 강합니다\n' +
      `■ 각성 3단계부터: 「봉인 수호자」 세트 조각\n` +
      '■ 5단계 · 10단계: 칭호',
    choices: [
      ...BOSSES.map((b) => ({ label: `${b.short} · ${aw[b.id].pick === 0 ? '원래 모습' : `${aw[b.id].pick}단계`} (처치 ${clearedStage(aw, b.id)})`, action: () => pickAwaken(b.id) })),
      { label: '닫기', action: () => {}, primary: true },
    ],
  });
}

/** 각성 단계 고르기: 낮추기 · 올리기를 눌러 가며 정한다 */
function pickAwaken(id: BossId) {
  const aw = run.save.awaken[id];
  const b = BOSS_INFO[id];
  const top = maxPick(aw);
  const sc = awakenScale(aw.pick);
  const set = (lv: number) => {
    aw.pick = Math.max(0, Math.min(top, lv));
    persist();
    pickAwaken(id);
  };
  const st = aw.pick > 0 ? awakenedBoss(id, aw.pick) : null;
  const sealed = sealedChance(aw.pick, false);
  ui.dialog({
    title: `${b.short} · ${aw.pick === 0 ? '원래 모습' : `각성 ${aw.pick}단계`}`,
    text: st
      ? `다음에 「${b.where}」에서 만날 때의 강함입니다.\n\n` +
        `■ 체력 ${st.hp.toLocaleString('ko-KR')} · 공격 ${st.atk.toLocaleString('ko-KR')} · 방어 ${st.def} · 공격 준비 ${Math.round((sc.pace - 1) * 100)}% 빨라짐\n` +
        `■ 보상: 경험치 ×${sc.exp.toFixed(1)} · 골드 ×${sc.gold.toFixed(1)} · 전설 장비 +${sc.bonusItems}개${sealed ? ` · 봉인 세트 조각 ${Math.round(sealed * 100)}%` : ''}\n\n` +
        `지금 열린 단계: ${top} / ${AWAKEN_MAX}`
      : `이야기에서 처음 만났을 때의 모습입니다. 쉽게 잡을 수 있지만 다음 단계는 열리지 않습니다.\n\n지금 열린 단계: ${top} / ${AWAKEN_MAX}`,
    choices: [
      { label: '이 단계로 하겠습니다', action: () => pickAwakenBoss(), primary: true },
      ...(aw.pick < top ? [{ label: `한 단계 올리기 (→ ${aw.pick + 1})`, action: () => set(aw.pick + 1) }] : []),
      ...(aw.pick > 0 ? [{ label: aw.pick === 1 ? '원래 모습으로' : `한 단계 낮추기 (→ ${aw.pick - 1})`, action: () => set(aw.pick - 1) }] : []),
      ...(aw.pick < top - 1 ? [{ label: `가장 높은 단계로 (→ ${top})`, action: () => set(top) }] : []),
    ],
  });
}

// ---------------------------------------------------------------------------
export const ui = {
  /** 창이 열리고 닫힐 때 (main.ts 에서 게임을 멈추고 다시 움직이는 데 쓴다) */
  onModalChange: (_open: boolean) => {},
  /** 다른 지도로 이동 (WorldScene 이 채운다) */
  onTravel: (_to: MapId, _arrive: string, _depth?: number) => {},
  hooks: {
    restartWorld: (_start: StartInfo) => {},
  },

  isOpen() {
    return open;
  },

  close() {
    if (!open) return;
    modal.classList.add('hidden');
    panel.innerHTML = '';
    actions = {};
    open = false;
    confirmKey = null;
    importDraft = '';
    ui.onModalChange(false);
  },

  /** 알림을 화면 위쪽에 띄울지 (캐릭터가 화면 아래쪽에 있으면 위로 피한다) */
  /** 화면 요소를 얹는 바탕 (전투 화면 표시가 쓴다) */
  root(): HTMLElement {
    init();
    return root;
  },

  toastSide(top: boolean) {
    init();
    toasts.classList.toggle('top', top);
  },

  /** 지역을 옮길 때: 기다리던 알림은 버린다 (지난 지역 안내가 남지 않게) */
  clearToasts() {
    toastQueue.length = 0;
  },

  /**
   * 짧은 알림. 한 번에 하나씩 차례로 띄워 화면을 덮지 않는다.
   * 위험(danger)은 줄 앞으로, 같은 문장은 한 번만, 밀리면 짧게 보여 준다.
   */
  toast(text: string, kind: 'info' | 'good' | 'warn' | 'danger' | 'item' = 'info', color?: string) {
    init();
    if (toastNow === text || toastQueue.some((t) => t.text === text)) return;
    const t = { text, kind, color };
    if (kind === 'danger') toastQueue.unshift(t);
    else toastQueue.push(t);
    // 너무 밀리면 오래된 가벼운 알림부터 버린다
    while (toastQueue.length > TOAST_QUEUE_MAX) {
      const i = toastQueue.findIndex((q) => q.kind !== 'danger');
      toastQueue.splice(i < 0 ? 0 : i, 1);
    }
    pumpToast();
  },

  /** 큰 성장 순간 알림 (화면 가운데 위, 잠깐) */
  banner(title: string, sub: string, color = '#ffb43a') {
    init();
    const box = root.querySelector('.ui-banners')!;
    const el = document.createElement('div');
    el.className = 'ui-banner';
    el.style.setProperty('--c', color);
    el.innerHTML = `<div class="b-title">${esc(title)}</div><div class="b-sub">${esc(sub)}</div>`;
    box.appendChild(el);
    while (box.children.length > 2) box.firstElementChild?.remove();
    setTimeout(() => el.classList.add('out'), 3600);
    setTimeout(() => el.remove(), 4200);
  },

  dialog(d: { title?: string; speaker?: string; text: string; choices: Choice[] }) {
    const choices = d.choices
      .map((c, i) => `<button class="${c.primary || i === 0 ? 'primary' : ''}" data-act="c${i}">${esc(c.label)}</button>`)
      .join('');
    const acts: Actions = {};
    d.choices.forEach((c, i) => {
      acts[`c${i}`] = () => {
        ui.close();
        c.action();
      };
    });
    show(
      `${d.title ? `<h3>${esc(d.title)}</h3>` : ''}${d.speaker ? `<div class="speaker">${esc(d.speaker)}</div>` : ''}
       <div class="ui-scroll text">${nl(d.text)}</div><div class="btns col">${choices}</div>`,
      acts,
      { cls: 'dialog' },
    );
  },

  talk(npc: NpcId) {
    if (npc === 'board') {
      renderBoard();
    } else if (npc === 'waypoint') {
      renderWaypoints();
    } else if (npc === 'elder') {
      talkElder();
    } else if (npc === 'captain') {
      ui.dialog({
        speaker: '용병대장 하르크',
        text: '늑대 우두머리를 잡았다는 그 견습 기사로군. 내 사람들이 일거리를 찾고 있네.\n\n돈만 내면 사냥터까지 따라가 주지. 뼛조각을 가져오면 훈련도 시켜 주고. 맞아도 죽지는 않는 질긴 놈들이니 걱정 말게.',
        choices: [
          { label: '용병 보기', action: () => renderCaptain(), primary: true },
          { label: '그만두기', action: () => {} },
        ],
      });
    } else if (npc === 'merchant') {
      ui.dialog({
        speaker: '상인 브람',
        text: '어서 오게! 요즘 길이 험해서 물건 구하기가 하늘의 별 따기야. 그래도 자네한텐 싸게 주지.',
        choices: [
          {
            label: '물건 보기',
            action: () => {
              shopTab = 'buy';
              renderShop();
            },
          },
          { label: '그만두기', action: () => {} },
        ],
      });
    } else if (!run.save.flags.chiefDefeated) {
      ui.dialog({
        speaker: '대장장이 고른',
        text: '화덕이 식은 지 오래야. 고블린 놈들이 광석 길을 막아서 쇠를 구할 수가 없거든.\n\n족장 놈을 처리하면 자네 장비를 제대로 손봐 주지.',
        choices: [{ label: '알겠습니다', action: () => {} }],
      });
    } else {
      ui.dialog({
        speaker: '대장장이 고른',
        text: '족장을 잡았다며? 덕분에 화덕에 다시 불이 붙었네. 뭘 손봐 줄까?',
        choices: [
          {
            label: '대장간 열기',
            action: () => {
              smithTab = 'enhance';
              renderSmith();
            },
          },
          { label: '그만두기', action: () => {} },
        ],
      });
    }
  },

  /** 엔딩: 이야기 몇 장 → 기록 화면 → onDone */
  ending(onDone: () => void) {
    const s = run.save;
    const pages = [
      { title: '흑요 드래곤을 쓰러뜨렸다!', text: '거대한 몸이 용암 속으로 무너지며, 마지막 다섯 번째 [봉인석 파편]이 당신의 발 앞에 떨어집니다. (5 / 5)' },
      { title: '봉인', text: '다섯 개의 파편이 서로를 끌어당기며 하나의 돌이 됩니다.\n\n돌에서 흘러나온 빛이 화산 꼭대기를 덮고, 깨어나려던 드래곤의 숨결이 천천히 잦아듭니다.\n\n백 년 전 기사단이 했던 일을, 당신 혼자서 해냈습니다.' },
      { title: '변경 요새', text: '요새로 돌아오자 촌장, 상인, 대장장이, 용병들이 문 앞에 모여 있습니다.\n\n「견습 기사」라고 부르던 사람은 이제 아무도 없습니다.\n\n변경에 새 기사가 생겼습니다.' },
    ];
    const credits = () => {
      const cb = codexBonus(s.codex);
      const rows = [
        ['레벨', s.level],
        ['플레이 시간', fmtTime(s.stats.playMs)],
        ['처치한 몬스터', s.stats.kills.toLocaleString('ko-KR')],
        ['최고 연속 처치', s.stats.bestCombo],
        ['주운 전설 장비', s.stats.legendaries],
        ['쓰러진 횟수', s.stats.deaths],
        ['도감', `몬스터 ${cb.monsters}/${cb.monstersTotal} · 장비 ${cb.items}/${cb.itemsTotal}`],
      ]
        .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
        .join('');
      show(
        `<h3>용의 잔불 — 끝</h3>
         <div class="ui-scroll"><table class="stats">${rows}</table>
         <p class="muted small">여기까지 함께해 주셔서 고맙습니다.<br>모험은 계속됩니다: 「시련의 굴」을 더 깊이, 도감을 끝까지, 전설 장비를 모두.</p></div>
         <div class="btns col"><button class="primary big" data-act="done">요새로 돌아가기</button></div>`,
        { done: () => { ui.close(); onDone(); } },
        { cls: 'dialog' },
      );
    };
    const step = (i: number) => {
      if (i >= pages.length) return credits();
      ui.dialog({ title: pages[i].title, text: pages[i].text, choices: [{ label: i < pages.length - 1 ? '다음' : '기록 보기', action: () => step(i + 1), primary: true }] });
    };
    step(0);
  },

  openMenu(tab?: typeof menuTab) {
    if (open && !panel.classList.contains('keep')) return; // 대화 중엔 열지 않음
    if (tab) menuTab = tab;
    selected = null;
    confirmKey = null;
    renderMenu();
  },

  showTitle(onStart: (start: StartInfo) => void) {
    init();
    const saved = hasSave() ? parseSave(localStorageGet()) : null;
    const bg = titleBackdrop(saved?.settings.lowFx ?? false);
    const go = (start: StartInfo) => {
      bg.classList.add('out');
      modal.classList.remove('on-title');
      setTimeout(() => bg.remove(), 600);
      onStart(start);
    };
    modal.classList.add('on-title');
    let armed = false;
    const render = () => {
      const cont = saved
        ? `<button class="primary big" data-act="cont">이어하기 <small>Lv ${saved.level} · ${saved.gold} G${saved.flags.chiefDefeated ? ' · 족장 처치' : ''}</small></button>`
        : '';
      const ios = /iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone;
      show(
        `<div class="title-logo">용의 잔불</div>
         <div class="title-sub">Embers of the Wyrm · 가제</div>
         <div class="btns col">${cont}
           <button class="${saved ? (armed ? 'danger' : '') : 'primary big'}" data-act="new">${armed ? '기존 저장을 지우고 새로 시작' : '새로 시작'}</button>
         </div>
         ${ios ? '<p class="muted small">팁: Safari 공유 버튼 → “홈 화면에 추가”로 실행하면 전체 화면이 되고 저장도 더 오래 유지됩니다.</p>' : ''}
         <p class="muted small">한 손 세로 화면 · 효과음 크기는 메뉴 → 설정</p>`,
        {
          cont: () => {
            loadGame();
            ui.close();
            go({ map: 'town', arrive: 'a', intro: !run.save.flags.introSeen });
          },
          new: () => {
            if (saved && !armed) {
              armed = true;
              render();
              return;
            }
            startNewGame();
            ui.close();
            go({ map: 'town', arrive: 'a', intro: true });
          },
        },
        { cls: 'title' },
      );
    };
    render();
  },
};

/** 타이틀 뒤 풍경: 밤하늘, 산맥과 붉게 빛나는 화산, 날아가는 용 그림자, 솟아오르는 불씨 */
function titleBackdrop(low: boolean): HTMLDivElement {
  root.querySelector('.title-bg')?.remove();
  const bg = document.createElement('div');
  bg.className = 'title-bg';
  const embers = Array.from({ length: low ? 8 : 26 }, () => {
    const left = Math.random() * 100;
    const dur = 5 + Math.random() * 6;
    const delay = -Math.random() * dur;
    const size = 2 + Math.random() * 3;
    const drift = (Math.random() - 0.5) * 60;
    return `<i style="left:${left.toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;animation-duration:${dur.toFixed(1)}s;animation-delay:${delay.toFixed(1)}s;--dx:${drift.toFixed(0)}px"></i>`;
  }).join('');
  bg.innerHTML = `
    <div class="tb-glow"></div>
    <svg class="tb-wyrm" viewBox="0 0 120 50" aria-hidden="true"><path d="M60 26 C52 14 40 6 22 4 C30 10 34 14 36 20 C28 16 16 16 4 20 C18 22 30 26 40 30 C46 31 52 31 56 30 L50 40 L58 34 L62 44 L64 32 C70 33 78 33 84 30 C94 26 106 22 116 20 C104 16 92 16 84 20 C86 14 90 10 98 4 C80 6 68 14 60 26 Z"/></svg>
    <svg class="tb-hills" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
      <path class="far" d="M0 110 L40 80 L70 95 L110 60 L150 90 L190 70 L230 96 L270 64 L310 88 L350 72 L400 92 L400 160 L0 160 Z"/>
      <path class="volcano" d="M150 160 L205 52 L218 48 L232 54 L290 160 Z"/>
      <path class="lava" d="M210 50 L216 70 L212 92 L220 120 L224 160 L218 160 L214 122 L206 94 L211 70 Z"/>
      <path class="near" d="M0 130 L50 112 L90 126 L140 108 L180 130 L240 118 L300 134 L350 116 L400 128 L400 160 L0 160 Z"/>
    </svg>
    <div class="tb-embers">${embers}</div>`;
  root.prepend(bg);
  return bg;
}

function localStorageGet(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

