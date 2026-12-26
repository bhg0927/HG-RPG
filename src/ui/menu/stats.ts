/**
 * 메뉴 「능력」 탭: 능력치(누르면 뜻이 나온다) · 성장 · 칭호 · 기록
 */
import { blessingList } from '../npc/deepGate';
import { view, esc, fmtTime, type Actions } from '../panel';
import { ASPD_CAP } from '../../config';
import { MINUS_STATS, OPT_CAP, type OptKey, PERCENT_STATS, STAT_LABEL, WEAPON_LABEL, type WeaponType } from '../../data/items';
import { MERCS } from '../../data/mercs';
import { mealUntil } from '../../systems/rebuild';
import { MEAL_BY_ID } from '../../data/rebuild';
import { SETS } from '../../data/sets';
import { KEYSTONE_LEVEL, SKILL_BY_ID } from '../../data/skills';
import { build, equippedItems, persist, POTION_MAX, run, stats } from '../../state/game';
import { BOSSES, clearedStage } from '../../systems/awaken';
import { buildFx, setCounts } from '../../systems/build';
import { EMBER_BREAK_EVERY, emberBreaks, emberSpent } from '../../systems/ember';
import { MANA } from '../../systems/mana';
import { gemName, parseGem } from '../../systems/gems';
import { MASTERY_MAX, MASTERY_UNLOCKS, masteryBonus, masteryKillsFor, masteryLevel, nextUnlock, powerOf } from '../../systems/growth';
import { weaponTypeOf } from '../../systems/items';
import { PITY_MAX } from '../../systems/loot';
import { mercDamage } from '../../systems/mercs';
import { CRIT_CAP, expToNext, MAX_LEVEL } from '../../systems/progression';
import { keystoneOf, skillEffects } from '../../systems/skills';
import { earnedTitles, titleName, TITLES } from '../../systems/titles';
import { iconHtml, lootHtml } from '../icons';
import { goldHtml, meter, subTabs } from '../parts';
import { renderMenu } from './index';

const num = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

export function statsTab(acts: Actions): string {
  acts.sub = (el) => {
    view.statsSub = el.dataset.id as typeof view.statsSub;
    renderMenu();
  };
  const tabs = subTabs(view.statsSub, [
    { id: 'me', label: '능력치' },
    { id: 'grow', label: '성장' },
    { id: 'title', label: '칭호' },
    { id: 'log', label: '기록' },
  ]);
  return tabs + { me, grow, title, log }[view.statsSub](acts);
}

const fxNow = () => buildFx(equippedItems(), run.save.ember, skillEffects(run.save.skills).dmgTaken);
const pct = (v: number) => `${num(Math.round(v * 1000) / 10)}%`;

/** 능력치 한 줄. 누르면 아래에 desc 가 나온다 */
interface StatRow {
  id: string;
  label: string;
  value: string;
  desc: string;
  /** 더 오르지 않는 값. full = 이미 다 참 */
  cap?: string;
  full?: boolean;
}

/** 장비 옵션의 뜻 */
const OPT_DESC: Record<OptKey, string> = {
  critDmg: '', // 「치명타 피해」 줄에 이미 들어 있다
  mainDmg: '궁극기를 뺀 공격의 피해가 늘어납니다',
  stateDmg: '화상 · 출혈 같은 상태 피해와, 가득 찬 상태가 터지는 피해가 늘어납니다',
  bossDmg: '보스와 거인에게 주는 피해가 늘어납니다',
  ultDmg: '궁극기 피해가 늘어납니다',
  rollDmg: '구른 뒤 2초 동안 주는 피해가 늘어납니다',
  guard: '모든 피해를 덜 받습니다',
  trapRes: '함정과 바닥 장판에서 받는 피해가 줄어듭니다',
  potion: '물약으로 채우는 체력이 늘어납니다',
  killHp: '적을 쓰러뜨릴 때마다 체력을 되찾습니다',
  dodgeCd: '구르기를 다시 쓰기까지 걸리는 시간이 줄어듭니다',
  buffMs: '버프가 더 오래 이어집니다',
  buffCd: '버프를 다시 쓰기까지 걸리는 시간이 줄어듭니다',
  ultCd: '궁극기를 다시 쓰기까지 걸리는 시간이 줄어듭니다 (아무리 줄여도 20초)',
  gold: '얻는 골드가 늘어납니다',
};

function statGroups(): { name: string; cls: string; rows: StatRow[] }[] {
  const st = stats();
  const fx = build();
  const opts = (...keys: OptKey[]): StatRow[] =>
    keys.filter((k) => st.opt[k] > 0).map((k) => {
      const unit = PERCENT_STATS.has(k) ? '%' : '';
      const sign = MINUS_STATS.has(k) ? '−' : '+';
      return { id: k, label: STAT_LABEL[k], value: `${sign}${num(st.opt[k])}${unit}`, desc: OPT_DESC[k], cap: `${sign}${OPT_CAP[k]}${unit}`, full: st.opt[k] >= OPT_CAP[k] };
    });
  return [
    { name: '공격', cls: 'c-atk', rows: [
      { id: 'atk', label: '공격력', value: num(st.atk), desc: `모든 피해의 바탕입니다${fx.dmgMult > 1 ? `. 여기에 주는 피해 +${pct(fx.dmgMult - 1)}가 더 붙습니다` : ''}` },
      { id: 'crit', label: '치명타', value: pct(st.crit), desc: '치명타가 터질 확률. 넘친 만큼의 절반은 치명타 피해가 됩니다', cap: pct(CRIT_CAP), full: st.crit >= CRIT_CAP },
      { id: 'cdmg', label: '치명타 피해', value: pct(st.critDmg), desc: '치명타가 터졌을 때 피해가 몇 배인지입니다' },
      { id: 'aspd', label: '공격 속도', value: pct(st.attackSpeed), desc: '평타와 주공격이 나가는 빠르기. 전투 중 효과가 붙으면 더 빨라질 수 있습니다', cap: pct(ASPD_CAP.base), full: st.attackSpeed >= ASPD_CAP.base },
      ...opts('mainDmg', 'stateDmg', 'bossDmg', 'ultDmg', 'rollDmg'),
    ] },
    { name: '생존', cls: 'c-life', rows: [
      { id: 'hp', label: '최대 체력', value: num(st.maxHp), desc: `지금 체력은 ${num(Math.ceil(run.hp))}입니다` },
      { id: 'def', label: '방어력', value: num(st.def), desc: `맞을 때 피해를 ${pct(st.def / (100 + st.def))} 덜 받습니다${fx.takenMult < 1 ? `. 여기에 받는 피해 −${pct(1 - fx.takenMult)}가 더 붙습니다` : ''}` },
      ...opts('guard', 'trapRes', 'dodgeCd', 'killHp', 'potion'),
    ] },
    { name: '마나 · 편의', cls: 'c-tech', rows: [
      { id: 'mana', label: '최대 마나', value: num(st.maxMana), desc: `주공격 기술에 쓰입니다. 지금 마나는 ${num(Math.floor(run.mana))}입니다` },
      { id: 'regen', label: '초당 마나 회복', value: num(st.manaRegen), desc: `가만히 있어도 차는 마나 (기본 ${MANA.regen})` },
      ...(st.manaHit > 0 ? [{ id: 'mhit', label: '적중 시 마나', value: `+${num(st.manaHit)}`, desc: '공격을 맞힐 때 장비 옵션으로 더 되찾는 마나' }] : []),
      ...(st.manaKill > 0 ? [{ id: 'mkill', label: '처치 시 마나', value: `+${num(st.manaKill)}`, desc: '적을 쓰러뜨릴 때 장비 옵션으로 되찾는 마나' }] : []),
      { id: 'move', label: '이동 속도', value: pct(st.moveSpeed), desc: '걷는 빠르기' },
      ...opts('buffMs', 'buffCd', 'ultCd', 'gold'),
    ] },
  ];
}

function me(acts: Actions): string {
  const s = run.save;
  const st = stats();
  const need = expToNext(s.level);
  const groups = statGroups();
  const rows = groups.flatMap((g) => g.rows.map((r) => ({ ...r, cls: g.cls })));
  const pick = rows.find((r) => r.id === view.statPick) ?? rows[0];
  acts.stat = (el) => {
    view.statPick = el.dataset.id!;
    renderMenu();
  };
  const active = [
    ...s.mercs.party.map((id) => `<div class="line"><span>용병 ${esc(MERCS[id].name)}</span><b>피해 ${num(mercDamage(st.atk, id, s.mercs.train[id] ?? 0, { partySize: s.mercs.party.length, gear: s.mercs.gear[id] }))}</b></div>`),
    ...(s.town.meal ? [`<div class="line"><span>${MEAL_BY_ID[s.town.meal].name} <small>${mealUntil(s.town)}</small></span><b>${MEAL_BY_ID[s.town.meal].desc}</b></div>`] : []),
  ];
  return `<div class="me-top"><div class="me-lv"><small>레벨</small><b>${s.level}</b></div>
      <div class="me-mid">${s.title ? `<div class="me-title">${esc(titleName(s.title))}</div>` : ''}<div class="me-pw"><small>전투력</small><b>${num(powerOf(st))}</b></div>
      ${s.level >= MAX_LEVEL ? '<small class="muted">최고 레벨</small>' : meter(s.exp / need, 'var(--exp)', `${num(s.exp)} / ${num(need)}`)}</div></div>
    <div class="ui-scroll">${groups.map((g) => `<div class="sgroup ${g.cls}"><h4>${g.name}</h4><div>${g.rows.map((r) => `<button class="${r.id === pick.id ? 'look' : ''} ${r.full ? 'full' : ''}" data-act="stat" data-id="${r.id}"><span>${r.label}</span><b>${r.value}</b></button>`).join('')}</div></div>`).join('')}
      ${active.length ? `<h4 class="sect">함께하는 것</h4>${active.join('')}` : ''}${blessingList()}</div>
    <div class="dock short ${pick.cls}"><div class="d-head"><b>${pick.label}</b><small>${pick.value}${pick.cap ? ` / 최대 ${pick.cap}` : ''}</small></div><p>${pick.desc}</p></div>`;
}

function log(): string {
  const s = run.save;
  const row = (k: string, v: string | number) => `<div class="line"><span>${esc(k)}</span><b>${v}</b></div>`;
  return `<div class="ui-scroll">
    <h4 class="sect">가진 것</h4>${row('골드', goldHtml(s.gold))}${row('물약', `${s.potions} / ${POTION_MAX}`)}${row('봉인석 파편', `${s.shards} / 5`)}
    <h4 class="sect">싸움</h4>${row('처치한 몬스터', num(s.stats.kills))}${row('최고 연속 처치', num(s.stats.bestCombo))}${row('시련의 굴 최고', s.deepest ? `지하 ${s.deepest}층` : '-')}
    ${row('주운 전설 장비', num(s.stats.legendaries))}${row('쓰러진 횟수', num(s.stats.deaths))}${row('플레이 시간', fmtTime(s.stats.playMs))}
    ${s.flags.dragonDefeated ? `<h4 class="sect">각성 처치 단계</h4>${BOSSES.map((b) => row(b.short, clearedStage(s.awaken, b.id) || '-')).join('')}` : ''}</div>`;
}

const MASTERY_ART: Record<WeaponType, string> = { sword: 'iron_sword', axe: 'woodsman_axe', staff: 'apprentice_staff' };

function grow(acts: Actions): string {
  const s = run.save;
  const w = weaponTypeOf(s.equip.weapon);
  const shown: WeaponType[] = ['sword'];
  if (s.flags.wolfDefeated || s.mastery.axe || w === 'axe') shown.push('axe');
  if (s.flags.staffFound || s.mastery.staff || w === 'staff') shown.push('staff');
  const pick = shown.find((k) => k === view.masteryPick) ?? (shown.includes(w) ? w : shown[0]);
  acts.mastery = (el) => {
    view.masteryPick = el.dataset.id as WeaponType;
    renderMenu();
  };
  const tiles = shown.map((k) => `<button class="${k === pick ? 'look' : ''} ${k === w ? 'on' : ''}" data-act="mastery" data-id="${k}"><span class="gem-box">${iconHtml(MASTERY_ART[k])}</span><b>${WEAPON_LABEL[k]} ${masteryLevel(s.mastery[k] ?? 0)}</b></button>`).join('');
  const kills = s.mastery[pick] ?? 0;
  const lv = masteryLevel(kills);
  const from = masteryKillsFor(lv);
  const to = masteryKillsFor(lv + 1);
  const b = masteryBonus(lv);
  const nu = nextUnlock(pick, lv);
  const got = MASTERY_UNLOCKS[pick].filter((u) => u.lv <= lv).map((u) => u.name);
  const mastery = `<div class="picks" style="--n:3">${tiles}</div><div class="detail"><div class="d-head"><b>${WEAPON_LABEL[pick]} 숙련 ${lv}</b><small>공격력 +${(b.atkPct * 100).toFixed(1)}%${b.critAdd ? `, 치명타 +${Math.round(b.critAdd * 100)}%` : ''}</small></div>
    ${lv >= MASTERY_MAX ? meter(1, '#e0b04a', '최대') : meter((kills - from) / (to - from), '#e0b04a', `다음까지 ${num(to - kills)}마리`)}
    ${got.length ? `<p><small>익힌 동작</small>${esc(got.join(', '))}</p>` : ''}${nu ? `<p><small>숙련 ${nu.lv}</small>「${esc(nu.name)}」 ${esc(nu.desc)}</p>` : ''}</div>`;
  const eqs = equippedItems();
  const counts = setCounts([...eqs]);
  const owned = new Set([...s.inventory, ...eqs].map((i) => i.base));
  const setRows = SETS.map((set) => ({ set, have: Object.values(set.pieces).filter((ids) => ids?.some((id) => owned.has(id))).length }))
    .filter((r) => r.have > 0)
    .map(({ set, have }) => `${esc(set.name)} ${have}/3${(counts[set.id] ?? 0) >= 2 ? ` (착용 ${counts[set.id]})` : ''}`);
  const keys = [0, 1, 2].map((c) => keystoneOf(s.skills, c)).filter(Boolean).map((id) => SKILL_BY_ID[id!].name);
  const gemBest = Object.keys(s.gems).sort((a, b) => parseGem(b)!.grade - parseGem(a)!.grade)[0];
  const goal = (icon: string, title: string, now: string, next: string) => `<div class="gline"><span class="gem-box">${icon}</span><div><b>${title}</b><small>${next}</small></div><em>${now}</em></div>`;
  return `<div class="ui-scroll"><h4 class="sect">무기 숙련 <small>그 무기로 잡은 만큼 영원히</small></h4>${mastery}
    <h4 class="sect">더 강해지는 길</h4>
    ${goal(iconHtml('seal_core'), '핵심 특성', keys.length ? esc(keys.join(', ')) : '아직 없음', s.level < KEYSTONE_LEVEL ? `레벨 ${KEYSTONE_LEVEL}에 열립니다` : keys.length < 3 ? '스킬 → 특성에서 고르세요' : '세 갈래 모두 골랐습니다')}
    ${goal(iconHtml('alpha_mantle'), '보스 세트', setRows.length ? setRows.join('<br>') : '아직 없음', '보스를 쓰러뜨리면 세트 조각이 나옵니다 (처음엔 반드시)')}
    ${goal(iconHtml('wyrm_fang'), '전설 장비', `고유 효과 ${fxNow().powers.size}개 착용`, `${PITY_MAX - s.pity}개 안에 전설 확정`)}
    ${goal(lootHtml(gemBest ?? 'ruby1'), '보석', gemBest ? `최고 ${esc(gemName(gemBest))}` : '아직 없음', '같은 보석 3개를 대장간에서 합치면 한 등급 위')}
    ${s.level >= MAX_LEVEL ? goal(iconHtml('ember_ring'), '잔불 각인', `${s.ember.earned}점, 돌파 ${emberBreaks(s.ember)}회`, `다음 돌파까지 ${EMBER_BREAK_EVERY - (emberSpent(s.ember) % EMBER_BREAK_EVERY)}점`) : ''}</div>`;
}

function title(acts: Actions): string {
  const s = run.save;
  const got = earnedTitles(s);
  acts.title = (el) => {
    s.title = s.title === el.dataset.id ? '' : el.dataset.id!;
    persist();
    renderMenu();
  };
  const row = (t: (typeof TITLES)[number], has: boolean) => {
    const text = `<span>${s.title === t.id ? '✓ ' : ''}${esc(t.name)}</span><small>${esc(t.how)}</small>`;
    return has ? `<button class="trow ${s.title === t.id ? 'on' : ''}" data-act="title" data-id="${t.id}">${text}</button>` : `<div class="trow off">${text}</div>`;
  };
  const has = TITLES.filter((t) => got.includes(t.id));
  const not = TITLES.filter((t) => !got.includes(t.id));
  return `<div class="ui-scroll"><h4 class="sect">얻은 칭호 <small>${has.length} / ${TITLES.length} · 누르면 달고, 다시 누르면 뗌</small></h4>
    ${has.length ? has.map((t) => row(t, true)).join('') : '<p class="note">아직 없습니다. 아래 일을 해내면 얻습니다.</p>'}
    ${not.length ? `<h4 class="sect">아직 얻지 못한 칭호</h4>${not.map((t) => row(t, false)).join('')}` : ''}
    <p class="note">칭호는 왼쪽 위 이름표에 보입니다. 능력치는 바뀌지 않습니다.</p></div>`;
}
