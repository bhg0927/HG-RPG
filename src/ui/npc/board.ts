import { esc, show, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { buffsUnlockedBetween } from '../../data/buffs';
import { RARITIES } from '../../data/items';
import { POTION_MAX, addItem, changed, gainExp, lastEmberGain, persist, run, stashItem } from '../../state/game';
import { BOSS_KINDS, bossRankLabel, bossRankReward, bossRankScale } from '../../systems/bossRank';
import { CODEX_MONSTERS } from '../../systems/codex';
import { gemName } from '../../systems/gems';
import { itemName } from '../../systems/items';
import { makeItem } from '../../systems/loot';
import { QUEST_REGIONS, QUEST_STREAK, fillQuests, isDone, questHint, questReward, questTitle, rerollCost, type QuestKind } from '../../systems/quests';
import { pointsTotal } from '../../systems/skills';
import { rewardsBetween } from '../../systems/techs';
import { ui } from '../ui';
import { goldHtml, face, meter } from '../parts';
import { iconHtml, lootHtml } from '../icons';

/** 대상이 정해지지 않은 의뢰의 그림 */
const QUEST_FACE: Partial<Record<QuestKind, string>> = { champion: 'elite', horde: 'goblin', treasure: 'treasure' };

/** 의뢰 게시판: 짧은 목표 3개 + 보상, 보스 다시 도전 단계 */
export function renderBoard() {
  const s = run.save;
  const qs = s.quests;
  fillQuests(qs, s.flags, Math.random);
  const cost = rerollCost(s.level);
  const rows = qs.list
    .map((q) => {
      const done = isDone(q);
      const rw = questReward(q, s.level, () => 0.99);
      const icon = q.kind === 'combo' || q.kind === 'chest' ? `<span class="gem-box">${q.kind === 'combo' ? iconHtml('chief_greatblade') : lootHtml('coin')}</span>` : face(q.target ?? QUEST_FACE[q.kind] ?? 'goblin');
      return `<div class="paper ${done ? 'done' : ''}">${icon}<div class="c-main"><div class="c-title">${esc(questTitle(q))}</div><p>${esc(questHint(q))}</p>${meter(q.have / q.need, done ? '#6fae5c' : '#d9a441', `${q.have} / ${q.need}`)}
        <div class="rewards"><span>${lootHtml('coin', 'mini-i')}${rw.gold.toLocaleString('ko-KR')}</span><span>경험치 ${rw.exp.toLocaleString('ko-KR')}</span><span>${lootHtml('potion', 'mini-i')}${rw.potions}</span><span>${lootHtml('ruby1', 'mini-i')}${q.kind === 'boss' ? '확정' : '확률'}</span></div></div>
        <div class="c-side">${done ? `<button class="primary" data-act="claim" data-id="${q.id}">보상 받기</button>` : `<button data-act="reroll" data-id="${q.id}" ${s.gold < cost ? 'disabled' : ''}>바꾸기<small>${goldHtml(cost)}</small></button>`}</div></div>`;
    })
    .join('');
  const toStreak = QUEST_STREAK - (qs.done % QUEST_STREAK);
  const ranks = s.flags.dragonDefeated ? '' : BOSS_KINDS.filter((k) => (s.codex.kills[k] ?? 0) > 0)
    .map((k) => {
      const r = s.bossRank[k] ?? 0;
      const sc = bossRankScale(r);
      const rw = bossRankReward(r);
      const name = CODEX_MONSTERS.find((m) => m.kind === k)?.name ?? k;
      return `<div class="card">${face(k)}<div class="c-main"><div class="c-title">${esc(name)}<small>${r > 0 ? bossRankLabel(r) : '기본'}</small></div><p>${r === 0 ? '처음 만났을 때의 강함' : `체력 +${Math.round((sc.hp - 1) * 100)}%, 보상 +${Math.round((rw.exp - 1) * 100)}%`}${rw.bonusItem === 3 ? ', 전설 확정' : rw.bonusItem === 2 ? ', 희귀 장비 덤' : ''}</p></div></div>`;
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
        const news = [...rewardsBetween(from, s.level), ...buffsUnlockedBetween(from, s.level).map((d) => `버프 「${d.name}」`)];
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
    `<div class="board-head"><h3>의뢰 게시판</h3><div class="purse">${goldHtml(s.gold)}</div></div>
     <div class="streak">${meter((qs.done % QUEST_STREAK) / QUEST_STREAK, '#5a86c4', `희귀 이상 장비까지 ${toStreak}개`)}<small>지금까지 ${qs.done}개 완료</small></div>
     <div class="ui-scroll list">${rows}
     ${ranks ? `<h4 class="sect">보스 다시 도전</h4><p class="note">잡을 때마다 한 단계 올라 세지고 보상이 커집니다 (최대 ★10). 그 보스에게 쓰러지면 한 단계 내려갑니다.</p>${ranks}` : ''}</div>`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: 'board' },
  );
}
