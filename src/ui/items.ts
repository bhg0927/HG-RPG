/**
 * 장비를 보여 주는 조각들: 이름 · 비교표 · 상세 창 · 보석 홈 · 재료 비용.
 */
import { view, esc, type Actions } from './panel';
import { sfx } from '../audio/sfx';
import { MATERIALS, MATERIAL_IDS, type Materials, type Recipe } from '../data/crafting';
import { unsocketGold } from '../data/gems';
import { type Affix, type Item, MINUS_STATS, type OptKey, OPT_KEYS, RARITIES, STAT_LABEL, SLOTS, SLOT_LABEL, WEAPON_LABEL } from '../data/items';
import { POWER_BY_ID } from '../data/powers';
import { SETS, SET_OF_BASE } from '../data/sets';
import { changed, equippedItems, persist, run, stats } from '../state/game';
import { setCounts, setInfo, statBonus } from '../systems/build';
import { codexBonus } from '../systems/codex';
import { gemColor, gemName, gemStat, parseGem, returnGems, socketCount } from '../systems/gems';
import { masteryLevel, powerOf, sidesOf } from '../systems/growth';
import { regionTag } from '../systems/regional';
import { affixInfo, evenedPlus, formatStat, getBase, itemName, itemStats, statLines, transferCost, weaponTypeOf } from '../systems/items';
import { type DerivedStats, computeStats } from '../systems/progression';
import { itemIcon, lootHtml } from './icons';
import { goldHtml } from './parts';
import { settings } from '../input/controls';
import { failRefund } from '../systems/services';
import { ui } from './ui';

export function itemMini(item: Item) {
  const s = itemStats(item);
  const parts: string[] = [];
  if (s.atk) parts.push(`공 ${s.atk}`);
  if (s.def) parts.push(`방 ${s.def}`);
  if (s.hp) parts.push(`체 ${s.hp}`);
  if (s.crit) parts.push(`치 ${s.crit}%`);
  if (s.moveSpeed) parts.push(`이속 ${s.moveSpeed}%`);
  if (s.attackSpeed) parts.push(`공속 ${s.attackSpeed}%`);
  if (s.mana) parts.push(`마나 ${s.mana}`);
  if (s.manaRegen) parts.push(`마나 회복 ${s.manaRegen}`);
  if (s.manaHit) parts.push(`적중 마나 ${s.manaHit}`);
  if (s.manaKill) parts.push(`처치 마나 ${s.manaKill}`);
  for (const k of OPT_KEYS) if (s[k]) parts.push(formatStat(k, s[k]!));
  return parts.join(' · ');
}

/** 옵션 한 줄: 값 · 그 단계의 범위. 위쪽 1/5 이면 금빛 */
export function affixHtml(a: Affix, tier: number, range = true): string {
  const i = affixInfo(a, tier);
  return `<span class="affix ${a.own ? 'own' : ''} ${i.top >= 0.8 ? 'hi' : ''}">${a.own ? '<em>전용</em>' : '◆'} ${esc(i.text)}${range ? ` <small>(${i.range})</small>` : ''}</span>`;
}

/** 공격 · 생존 · 편의가 얼마나 바뀌나 */
function sidesHtml(cur: DerivedStats, next: DerivedStats): string {
  const a = sidesOf(cur);
  const b = sidesOf(next);
  const one = (label: string, k: keyof typeof a) => {
    const d = Math.round((b[k] / a[k] - 1) * 1000) / 10;
    return `<div class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}"><small>${label}</small><b>${d === 0 ? '그대로' : `${d > 0 ? '▲' : '▼'}${Math.abs(d)}%`}</b></div>`;
  };
  return `<div class="sides">${one('공격', 'offense')}${one('생존', 'defense')}${one('편의', 'ease')}</div>`;
}

export function itemTitle(item: Item) {
  const r = RARITIES[item.rarity];
  const base = getBase(item);
  const kind = base.slot === 'weapon' ? WEAPON_LABEL[weaponTypeOf(item)] : SLOT_LABEL[base.slot];
  return `<span class="r${item.rarity}">${esc(itemName(item))}</span> <small class="muted">${esc(r.name)} ${esc(kind)} · ${base.tier}단계${base.region ? ` · <span class="region-tag">${esc(regionTag(item.base)!)}</span>` : ''}</small>`;
}

/** 같은 부위에 지금 낀 것 (강화가 다를 때만 맞춰 볼 뜻이 있다) */
function unevenWorn(item: Item): Item | null {
  const worn = run.save.equip[getBase(item).slot];
  return worn && worn.uid !== item.uid && worn.plus !== item.plus ? worn : null;
}

/** 이 아이템으로 바꿔 끼면 능력치가 어떻게 바뀌나. even: 두 장비의 강화를 높은 쪽으로 맞춰서 */
export function statsWith(item: Item, even = false): { cur: DerivedStats; next: DerivedStats } {
  const slot = getBase(item).slot;
  const worn = even ? unevenWorn(item) : null;
  const others = equippedItems().filter((i) => getBase(i).slot !== slot && i.uid !== item.uid);
  const wear = (it: Item) => {
    const mLv = masteryLevel(run.save.mastery[weaponTypeOf(slot === 'weapon' ? it : run.save.equip.weapon)] ?? 0);
    const eq = [...others, it];
    return computeStats(run.save.level, eq, run.save.skills, mLv, statBonus(codexBonus(run.save.codex), eq, run.save.ember));
  };
  if (!worn) return { cur: stats(), next: wear(item) };
  const [a, b] = evenedPlus(worn, item);
  return { cur: a.plus === worn.plus ? stats() : wear(a), next: wear(b) };
}

/** 이 아이템으로 바꾸면 전투력이 얼마나 바뀌나 */
export function powerGain(item: Item, even = false): number {
  const { cur, next } = statsWith(item, even);
  return powerOf(next) - powerOf(cur);
}

/** 켜고 끄는 단추: 강화 맞춰 비교. 두 장비의 강화가 다를 때만 나온다 */
function evenHtml(item: Item): string {
  const worn = unevenWorn(item);
  if (!worn) return '';
  const on = settings.evenPlus;
  const top = Math.max(worn.plus, item.plus);
  // 지금 것이 더 높으면 새 장비로 옮길 수 있다 (대장간)
  const move = worn.plus > item.plus ? ` · 옮기기 ${goldHtml(transferCost(worn, item, failRefund(run.save.flags)))}` : '로 계산';
  return `<button class="even ${on ? 'on' : ''}" data-act="even" aria-pressed="${on}"><i></i><span>강화 맞춰 비교</span><small>${on ? `둘 다 +${top}${move}` : `지금 +${worn.plus} · 이것 +${item.plus}`}</small></button>`;
}

/** 지금 장비와 나란히 비교하는 표 */
export function deltaHtml(item: Item): string {
  const slot = getBase(item).slot;
  const { cur, next } = statsWith(item, settings.evenPlus);
  const worn = settings.evenPlus ? unevenWorn(item) : null;
  const tag = worn ? ` +${Math.max(worn.plus, item.plus)}` : '';
  const style =
    slot === 'weapon' && weaponTypeOf(item) !== weaponTypeOf(run.save.equip.weapon)
      ? `<div class="muted small">싸우는 방식이 ${WEAPON_LABEL[weaponTypeOf(item)]}(으)로 변경</div>`
      : '';
  const line = (label: string, a: number, b: number, pct = '', cls = '') => {
    const d = b - a;
    const n = (v: number) => v.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
    return `<tr class="${cls}"><td>${label}</td><td>${n(a)}${pct}</td><td><b>${n(b)}${pct}</b></td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d === 0 ? '-' : `${d > 0 ? '▲' : '▼'}${n(Math.abs(d))}`}</td></tr>`;
  };
  const rows: [Exclude<keyof DerivedStats, 'opt'>, string, number][] = [
    ['atk', '공격력', 1],
    ['def', '방어력', 1],
    ['maxHp', '최대 체력', 1],
    ['crit', '치명타', 100],
    ['critDmg', '치명타 피해', 100],
    ['moveSpeed', '이동 속도', 100],
    ['attackSpeed', '공격 속도', 100],
    ['maxMana', '최대 마나', 1],
    ['manaRegen', '초당 마나 회복', 1],
    ['manaHit', '적중 시 마나', 1],
    ['manaKill', '처치 시 마나', 1],
  ];
  const changedRows = rows.map(([k, label, mul]) => ({ label, a: Math.round(cur[k] * mul), b: Math.round(next[k] * mul), pct: mul === 100 ? '%' : '' })).filter((r) => r.a !== r.b);
  const optRows = OPT_KEYS.filter((k) => k !== 'critDmg' && cur.opt[k] !== next.opt[k]).map((k: OptKey) => ({ label: `${STAT_LABEL[k]}${MINUS_STATS.has(k) ? ' 감소' : ''}`, a: cur.opt[k], b: next.opt[k], pct: k === 'killHp' ? '' : '%' }));
  return `${sidesHtml(cur, next)}<table class="cmp"><tr><th></th><th>지금${tag}</th><th>바꾸면${tag}</th><th></th></tr>${line('전투력', powerOf(cur), powerOf(next), '', 'pw')}${[...changedRows, ...optRows].map((r) => line(r.label, r.a, r.b, r.pct)).join('')}</table>${style}`;
}

/** 좁은 목록용 한 줄 비교: 전투력이 얼마나 오르내리나 */
export function gainTag(item: Item, even = false): string {
  const d = powerGain(item, even);
  if (weaponTypeOf(item) !== weaponTypeOf(run.save.equip.weapon) && getBase(item).slot === 'weapon') return `<span class="gain-tag other">${WEAPON_LABEL[weaponTypeOf(item)]}</span>`;
  return d === 0 ? '<span class="gain-tag">전투력 그대로</span>' : `<span class="gain-tag ${d > 0 ? 'up' : 'down'}">전투력 ${d > 0 ? '▲' : '▼'}${Math.abs(d).toLocaleString('ko-KR')}</span>`;
}

/** 목록 한 칸: 장비 그림 · 이름 · 설명 줄 · 오른쪽 단추 */
export function itemCard(item: Item, lines: string, right: string): string {
  return `<div class="card">${itemBox(item)}<div class="c-main"><div class="c-title r${item.rarity}">${esc(itemName(item))}</div><p>${lines}</p></div><div class="c-side">${right}</div></div>`;
}

/** 등급 색 받침 위의 장비 그림 */
export function itemBox(item: Item): string {
  return `<span class="gem-box r${item.rarity}">${itemIcon(item)}${item.plus ? `<span class="plus">+${item.plus}</span>` : ''}</span>`;
}

/** 보석 표시 점 (가방 칸처럼 좁은 곳). 넓은 곳은 lootHtml */
export function gemDot(key: string, cls = '') {
  return `<span class="gem ${cls}" style="--g:${gemColor(key)}"></span>`;
}

/** 아래 설명 칸의 요약: 이름 · 전투력 차이 · 능력치와 옵션 · 공격/생존/편의 */
export function itemBrief(item: Item, equipped: boolean): string {
  const lines = statLines(item);
  const { cur, next } = equipped ? { cur: stats(), next: stats() } : statsWith(item, settings.evenPlus);
  return `<div class="d-row">${itemBox(item)}<div class="d-main detail-title">${itemTitle(item)}</div>${equipped ? '<span class="gain-tag">장착 중</span>' : gainTag(item, settings.evenPlus)}</div>
    <div class="brief"><span>${lines.base.map(esc).join(' · ')}</span>${item.affixes.map((a) => affixHtml(a, item.tier, false)).join('')}${item.power ? `<span class="affix hi">★ ${esc(POWER_BY_ID[item.power].name)}</span>` : ''}${socketCount(item) ? `<span class="muted">보석 홈 ${item.gems?.length ?? 0} / ${socketCount(item)}</span>` : ''}</div>${equipped ? '' : `${evenHtml(item)}${sidesHtml(cur, next)}`}`;
}

/** 아이템 정보 팝업 (창 위에 겹침). 바깥을 누르면 닫힌다 */
export function itemPopup(item: Item, equipped: boolean, buttons: string): string {
  const lines = statLines(item);
  const slot = getBase(item).slot;
  const cur = run.save.equip[slot];
  const vs = !equipped && cur ? `<div class="cmp-with">지금 장착: <span class="r${cur.rarity}">${esc(itemName(cur))}</span></div>` : '';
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
    if (view.sock && view.sock.uid === item.uid) {
      const owned = Object.entries(run.save.gems).filter(([, c]) => c > 0).sort((a, b) => parseGem(b[0])!.grade - parseGem(a[0])!.grade);
      sockets += owned.length
        ? `<div class="gempick">${owned.map(([k, c]) => `<button data-act="sock" data-g="${k}">${lootHtml(k)} ${esc(gemName(k))} ×${c}<br><small>${esc(formatStatShort(gemStat(k)!.stat, gemStat(k)!.value))}</small></button>`).join('')}</div>`
        : '<div class="muted small">가진 보석 없음. 몬스터·보스가 가끔 떨어뜨림.</div>';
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
  return `<div class="pop-bg" data-act="less"><div class="pop r${item.rarity}" data-act="noop">
    <div class="pop-head">${itemBox(item)}<div class="detail-title">${itemTitle(item)}</div></div>
    <div class="lines">${lines.base.map((l) => `<div>${esc(l)}</div>`).join('')}${item.affixes.map((a) => `<div>${affixHtml(a, item.tier)}</div>`).join('')}</div>
    ${power}${sockets}${setHtml}
    ${equipped ? '' : `${vs}${evenHtml(item)}${deltaHtml(item)}`}
    <div class="btns">${buttons}</div>
  </div></div>`;
}

export const STAT_NAMES: Record<string, string> = { atk: '공격력', def: '방어력', hp: '최대 체력', crit: '치명타' };

export function formatStatShort(stat: string, v: number) {
  const label: Record<string, string> = { atk: '공격력', def: '방어력', hp: '체력', crit: '치명타', moveSpeed: '이속', attackSpeed: '공속' };
  return `${label[stat] ?? stat} +${v}${stat === 'crit' || stat === 'moveSpeed' || stat === 'attackSpeed' ? '%' : ''}`;
}

/** 보석 박기·빼기 동작 (가방·장착 장비 모두) */
export function socketActs(acts: Actions, rerender: () => void) {
  const s = run.save;
  const find = (uid: string) => s.inventory.find((i) => i.uid === uid) ?? SLOTS.map((sl) => s.equip[sl]).find((i) => i?.uid === uid);
  acts.sockpick = (el) => {
    view.sock = { uid: el.dataset.uid!, i: Number(el.dataset.i) };
    rerender();
  };
  acts.sock = (el) => {
    if (!view.sock) return;
    const it = find(view.sock.uid);
    const g = el.dataset.g!;
    if (!it || (s.gems[g] ?? 0) <= 0) return;
    const gems = [...(it.gems ?? [])];
    while (gems.length < view.sock.i) gems.push('');
    gems[view.sock.i] = g;
    it.gems = gems.filter(Boolean).slice(0, socketCount(it));
    s.gems[g]--;
    if (s.gems[g] <= 0) delete s.gems[g];
    view.sock = null;
    changed();
    persist();
    sfx('success');
    ui.toast(`${gemName(g)} 장착`, 'good');
    rerender();
  };
  acts.unsock = (el) => {
    const it = find(el.dataset.uid!);
    const i = Number(el.dataset.i);
    const g = it?.gems?.[i];
    if (!it || !g) return;
    const cost = unsocketGold(parseGem(g)!.grade);
    if (s.gold < cost) {
      ui.toast(`골드 부족 (${cost} G)`, 'warn');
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
export function announceSets(before: Partial<Record<string, number>>) {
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
export function giveBackGems(it: Item) {
  const n = returnGems(run.save.gems, it);
  if (n > 0) ui.toast(`박혀 있던 보석 ${n}개 주머니로 회수`, 'good');
}

export function matsHtml(m: Materials): string {
  const parts = MATERIAL_IDS.filter((id) => (m[id] ?? 0) > 0).map((id) => `<span class="nw" style="color:${MATERIALS[id].color}">${lootHtml(id, 'mini-i')}${MATERIALS[id].name} ${m[id]}</span>`);
  return parts.length ? parts.join(' ') : '<span class="muted">재료 없음</span>';
}

/** 제작법 비용: 가진 양 / 필요한 양 */
export function costHtml(r: Recipe): string {
  const s = run.save;
  const mats = MATERIAL_IDS.filter((id) => r.cost[id]).map((id) => {
    const have = s.materials[id] ?? 0;
    const need = r.cost[id]!;
    return `<span class="nw ${have >= need ? '' : 'lack'}">${lootHtml(id, 'mini-i')}${MATERIALS[id].name} ${have}/${need}</span>`;
  });
  mats.push(`<span class="${s.gold >= r.gold ? '' : 'lack'}">${r.gold} G</span>`);
  return mats.join('  ');
}
