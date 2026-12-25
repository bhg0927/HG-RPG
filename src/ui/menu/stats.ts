/**
 * 메뉴 「능력」 탭: 내 능력치 · 성장 목표 · 칭호
 */
import { blessingList } from '../npc/deepGate';
import { view, esc, fmtTime, type Actions } from '../panel';
import { ASPD_CAP } from '../../config';
import { OPT_CAP, OPT_KEYS, WEAPON_LABEL, type WeaponType } from '../../data/items';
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
import { formatStat, weaponTypeOf } from '../../systems/items';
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
  const s = run.save;
  acts.sub = (el) => {
    view.statsSub = el.dataset.id as typeof view.statsSub;
    renderMenu();
  };
  const tabs = subTabs(view.statsSub, [
    { id: 'me', label: '능력치' },
    { id: 'grow', label: '성장' },
    { id: 'title', label: `칭호 ${earnedTitles(s).length}/${TITLES.length}` },
  ]);
  return `${tabs}<div class="ui-scroll">${{ me, grow, title }[view.statsSub](acts)}</div>`;
}

const fxNow = () => buildFx(equippedItems(), run.save.ember, skillEffects(run.save.skills).dmgTaken);

function me(): string {
  const s = run.save;
  const st = stats();
  const fx = build();
  const need = expToNext(s.level);
  const cell = (k: string, v: string, note = '') => `<div><small>${k}</small><b>${v}</b>${note ? `<i>${note}</i>` : ''}</div>`;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const row = (k: string, v: string | number) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`;
  const party = s.mercs.party.map((id) => `${esc(MERCS[id].name)} <small class="muted">피해 ${num(mercDamage(st.atk, id, s.mercs.train[id] ?? 0, { partySize: s.mercs.party.length, gear: s.mercs.gear[id] }))}</small>`).join('<br>');
  const on = OPT_KEYS.filter((k) => st.opt[k] > 0);
  const opts = on.length ? `<h4 class="sect">장비 옵션 합계 <small>금빛은 상한</small></h4><div class="optsum">${on.map((k) => `<span class="${st.opt[k] >= OPT_CAP[k] ? 'max' : ''}">${formatStat(k, st.opt[k])}</span>`).join('')}</div>` : '';
  return `<div class="me-top"><div class="me-lv"><small>레벨</small><b>${s.level}</b></div>
      <div class="me-mid">${s.title ? `<div class="me-title">${esc(titleName(s.title))}</div>` : ''}<div class="me-pw"><small>전투력</small><b>${num(powerOf(st))}</b></div>
      ${s.level >= MAX_LEVEL ? '<small class="muted">최고 레벨</small>' : meter(s.exp / need, 'var(--exp)', `${num(s.exp)} / ${num(need)}`)}</div></div>
    <div class="cells">
      ${cell('체력', num(st.maxHp), `지금 ${num(run.hp)}`)}${cell('공격력', num(st.atk), fx.dmgMult > 1 ? `피해 +${pct(fx.dmgMult - 1)}` : '')}${cell('방어력', num(st.def), fx.takenMult < 1 ? `받는 피해 -${pct(1 - fx.takenMult)}` : '')}
      ${cell('치명타', pct(st.crit), `피해 ${pct(st.critDmg)}`)}${cell('이동 속도', pct(st.moveSpeed))}${cell('공격 속도', pct(st.attackSpeed), st.attackSpeed >= ASPD_CAP.base ? '최대' : '')}
      ${cell('최대 마나', num(st.maxMana), `지금 ${num(Math.floor(run.mana))}`)}${cell('초당 마나 회복', num(st.manaRegen), `기본 ${MANA.regen}`)}${cell('적중 · 처치 마나', `${num(st.manaHit)} · ${num(st.manaKill)}`, '장비 옵션')}
    </div>
    ${opts}${blessingList()}
    <h4 class="sect">기록</h4><table class="stats">
      ${party ? row('동행 용병', party) : ''}
      ${s.town.meal ? row('식사', `${MEAL_BY_ID[s.town.meal].name} <small class="muted">${MEAL_BY_ID[s.town.meal].desc}, ${mealUntil(s.town)}</small>`) : ''}
      ${row('골드', goldHtml(s.gold))}${row('물약', `${s.potions} / ${POTION_MAX}`)}${row('봉인석 파편', `${s.shards} / 5`)}
      ${s.flags.dragonDefeated ? row('각성 처치 단계', BOSSES.map((b) => `${b.short} ${clearedStage(s.awaken, b.id)}`).join(' · ')) : ''}
      ${row('시련의 굴 최고', s.deepest ? `지하 ${s.deepest}층` : '-')}${row('처치한 몬스터', num(s.stats.kills))}${row('최고 연속 처치', num(s.stats.bestCombo))}
      ${row('주운 전설 장비', num(s.stats.legendaries))}${row('쓰러진 횟수', num(s.stats.deaths))}${row('플레이 시간', fmtTime(s.stats.playMs))}
    </table><p class="note">피해 = 공격력 × 기술 배율 × 100/(100+방어력) × 치명타 ${st.critDmg.toFixed(2)}배. 치명타 확률은 ${pct(CRIT_CAP)}까지이고, 넘친 만큼의 절반이 치명타 피해가 됩니다.</p>`;
}

const MASTERY_ART: Record<WeaponType, string> = { sword: 'iron_sword', axe: 'woodsman_axe', staff: 'apprentice_staff' };

function grow(): string {
  const s = run.save;
  const w = weaponTypeOf(s.equip.weapon);
  const shown: WeaponType[] = ['sword'];
  if (s.flags.wolfDefeated || s.mastery.axe || w === 'axe') shown.push('axe');
  if (s.flags.staffFound || s.mastery.staff || w === 'staff') shown.push('staff');
  const mastery = shown.map((k) => {
    const kills = s.mastery[k] ?? 0;
    const lv = masteryLevel(kills);
    const from = masteryKillsFor(lv);
    const to = masteryKillsFor(lv + 1);
    const b = masteryBonus(lv);
    const nu = nextUnlock(k, lv);
    const got = MASTERY_UNLOCKS[k].filter((u) => u.lv <= lv).map((u) => u.name);
    return `<div class="card ${k === w ? 'on' : ''}"><span class="gem-box">${iconHtml(MASTERY_ART[k])}</span><div class="c-main"><div class="c-title">${WEAPON_LABEL[k]} 숙련 ${lv}<small>공격력 +${(b.atkPct * 100).toFixed(1)}%${b.critAdd ? `, 치명타 +${Math.round(b.critAdd * 100)}%` : ''}</small></div>
      ${lv >= MASTERY_MAX ? meter(1, '#e0b04a', '최대') : meter((kills - from) / (to - from), '#e0b04a', `다음까지 ${num(to - kills)}마리`)}
      <p>${got.length ? `익힌 동작: ${esc(got.join(', '))}` : ''}${got.length && nu ? '<br>' : ''}${nu ? `숙련 ${nu.lv}에 「${esc(nu.name)}」 ${esc(nu.desc)}` : ''}</p></div></div>`;
  }).join('');
  const eqs = equippedItems();
  const counts = setCounts([...eqs]);
  const owned = new Set([...s.inventory, ...eqs].map((i) => i.base));
  const setRows = SETS.map((set) => ({ set, have: Object.values(set.pieces).filter((ids) => ids?.some((id) => owned.has(id))).length }))
    .filter((r) => r.have > 0)
    .map(({ set, have }) => `${esc(set.name)} ${have}/3${(counts[set.id] ?? 0) >= 2 ? ` (착용 ${counts[set.id]})` : ''}`);
  const keys = [0, 1, 2].map((c) => keystoneOf(s.skills, c)).filter(Boolean).map((id) => SKILL_BY_ID[id!].name);
  const gemBest = Object.keys(s.gems).sort((a, b) => parseGem(b)!.grade - parseGem(a)!.grade)[0];
  const goal = (icon: string, title: string, now: string, next: string) => `<div class="card"><span class="gem-box">${icon}</span><div class="c-main"><div class="c-title">${title}</div><div>${now}</div><p>${next}</p></div></div>`;
  return `<h4 class="sect">무기 숙련 <small>그 무기로 잡은 만큼 영원히</small></h4><div class="list">${mastery}</div>
    <h4 class="sect">더 강해지는 길</h4><div class="list">
    ${goal(iconHtml('seal_core'), '핵심 특성', keys.length ? esc(keys.join(', ')) : '아직 없음', s.level < KEYSTONE_LEVEL ? `레벨 ${KEYSTONE_LEVEL}에 열립니다` : keys.length < 3 ? '스킬 → 특성 아래쪽에서 고르세요' : '세 갈래 모두 골랐습니다')}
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
  return `<p class="note">고른 칭호는 화면 왼쪽 위 이름표에 보입니다. 능력치는 바뀌지 않습니다.</p><div class="list">${TITLES.map((t) => {
    const has = got.includes(t.id);
    const on = s.title === t.id;
    return `<div class="card ${on ? 'on' : ''} ${has ? '' : 'lock'}"><div class="c-main"><div class="c-title ${has ? 'gold-t' : ''}">${esc(t.name)}</div><p>${esc(t.how)}</p></div><div class="c-side">${has ? `<button data-act="title" data-id="${t.id}">${on ? '떼기' : '달기'}</button>` : '<small class="lock">🔒</small>'}</div></div>`;
  }).join('')}</div>`;
}
