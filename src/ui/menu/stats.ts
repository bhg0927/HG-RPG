/**
 * 메뉴 「능력」 탭
 */
import { esc, fmtTime, type Actions } from '../panel';
import { ASPD_CAP } from '../../config';
import { WEAPON_LABEL } from '../../data/items';
import { MERCS } from '../../data/mercs';
import { SETS } from '../../data/sets';
import { KEYSTONE_LEVEL, SKILL_BY_ID } from '../../data/skills';
import { POTION_MAX, equippedItems, persist, run, stats } from '../../state/game';
import { BOSSES, clearedStage } from '../../systems/awaken';
import { buildFx, setCounts } from '../../systems/build';
import { EMBER_BREAK_EVERY, emberBreaks, emberSpent } from '../../systems/ember';
import { gemName, parseGem } from '../../systems/gems';
import { MASTERY_MAX, MASTERY_UNLOCKS, masteryKillsFor, masteryLevel, nextUnlock, powerOf } from '../../systems/growth';
import { weaponTypeOf } from '../../systems/items';
import { PITY_MAX } from '../../systems/loot';
import { mercDamage } from '../../systems/mercs';
import { MAX_LEVEL, expToNext } from '../../systems/progression';
import { keystoneOf, skillEffects } from '../../systems/skills';
import { TITLES, earnedTitles, titleName } from '../../systems/titles';
import { renderMenu } from './index';

export function statsTab(acts: Actions): string {
  const s = run.save;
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
  const body = `<div class="ui-scroll">${growth}<table class="stats">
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
  return body;
}
