import { esc, show, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { auxUnlockedBetween } from '../../data/aux';
import { RARITIES } from '../../data/items';
import { POTION_MAX, addItem, changed, gainExp, lastEmberGain, persist, run, stashItem } from '../../state/game';
import { BOSS_KINDS, bossRankLabel, bossRankReward, bossRankScale } from '../../systems/bossRank';
import { CODEX_MONSTERS } from '../../systems/codex';
import { gemName } from '../../systems/gems';
import { itemName } from '../../systems/items';
import { makeItem } from '../../systems/loot';
import { QUEST_REGIONS, QUEST_STREAK, fillQuests, isDone, questHint, questReward, questTitle, rerollCost } from '../../systems/quests';
import { pointsTotal } from '../../systems/skills';
import { rewardsBetween } from '../../systems/techs';
import { ui } from '../ui';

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
