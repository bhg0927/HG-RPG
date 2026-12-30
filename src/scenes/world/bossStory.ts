/**
 * 보스를 쓰러뜨린 뒤: 이야기 · 새 길 · 각성 · 문
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { TILE } from '../../config';
import { MAPS } from '../../data/maps';
import { shopNews } from '../../data/shop';
import { firstText, STORY } from '../../data/story';
import { SIG_OF_SET, SIG_STAGE } from '../../data/techs';
import { persist, run } from '../../state/game';
import { BOSS_INFO, type BossId, onBossKill } from '../../systems/awaken';
import { type BossFlag, UNLOCK_NEWS } from '../../systems/journal';
import { makeItem } from '../../systems/loot';
import { earnedTitles, titleName } from '../../systems/titles';
import { ULTS } from '../../data/ult';
import { MAINS, SIG_MAIN } from '../../data/mains';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';
import { placeEcho } from './clues';
import { unblock } from './exits';
import { spawnPickup } from './loot';

/** 각성 단계가 열리면 알린다 */
export function stageUp(world: WorldScene, id: BossId, foughtLv: number): number | null {
  const opened = onBossKill(run.save.awaken, id, foughtLv);
  persist();
  if (opened) {
    const sig = Object.values(SIG_OF_SET).find((d) => d!.boss === id);
    world.time.delayedCall(1800, () => ui.banner(`${BOSS_INFO[id].short} 각성 ${opened}단계 개방`, '다음 만남은 더 강하게. 단계 변경은 촌장에게서', '#d8b0ff'));
    if (sig && foughtLv === SIG_STAGE) {
      world.time.delayedCall(6500, () => ui.banner(`궁극기 「${ULTS[sig.tech].name}」 · 주력 「${MAINS[SIG_MAIN[sig.tech]].name}」 해금!`, `${sig.who}의 무기를 들고 메뉴 → 스킬에서 선택`, '#ffb43a'));
    }
  }
  return opened;
}

/** 새로 얻은 칭호 알림 */
export function newTitles(world: WorldScene, before: string[], delay: number) {
  const got = earnedTitles(run.save).filter((t) => !before.includes(t));
  got.forEach((t, i) => world.time.delayedCall(delay + i * 1500, () => ui.toast(`🏅 새 칭호 「${titleName(t)}」 (메뉴 → 능력에서 달기)`, 'item', '#ffd27a')));
}

/** 균열의 보스를 쓰러뜨림: 창살이 열리고 계단과 상자가 나온다 */
export function onRiftCleared(world: WorldScene, x: number, y: number) {
  openGate(world, '1');
  world.cameras.main.flash(500, 200, 170, 255);
  persist();
  world.time.delayedCall(1200, () => ui.banner('균열 봉쇄', '위쪽 창살 개방. 상자를 열고 더 깊은 곳으로', '#d8b0ff'));
  placeEcho(world, x, y);
}

export function onChiefDefeated(world: WorldScene, x: number, y: number) {
  const s = run.save;
  const first = !s.flags.chiefDefeated;
  s.flags.chiefDefeated = true;
  if (first) s.shards = Math.max(s.shards, 1);
  persist();

  openPortal(world, x, y);

  world.time.delayedCall(1400, () => {
    if (first) {
      ui.dialog({
        title: STORY.chief.pages[0].title,
        text: firstText(STORY.chief),
        choices: [{ label: '확인', action: () => unlockNews(world, 'chiefDefeated') }],
      });
    } else {
      ui.toast('족장 재토벌. 푸른 문으로 요새 귀환 가능', 'good');
    }
  });
}

export function onWolfDefeated(world: WorldScene, x: number, y: number) {
  const s = run.save;
  const first = !s.flags.wolfDefeated;
  s.flags.wolfDefeated = true;
  if (first) {
    s.shards = Math.max(s.shards, 2);
    // 처음 잡으면 양손 도끼 확정
    spawnPickup(world, 'item', x, y, 1, makeItem(5, Math.random, { weapon: 'axe', minRarity: 2, allowBoss: true }));
  }
  persist();
  openPortal(world, x, y);
  world.time.delayedCall(1500, () => {
    if (first) {
      ui.dialog({
        title: STORY.bigwolf.pages[0].title,
        text: firstText(STORY.bigwolf),
        choices: [{ label: '확인', action: () => unlockNews(world, 'wolfDefeated') }],
      });
    } else {
      ui.toast('거대 늑대 재토벌. 푸른 문으로 요새 귀환 가능', 'good');
    }
  });
}

export function onGolemDefeated(world: WorldScene, x: number, y: number) {
  const s = run.save;
  const first = !s.flags.golemDefeated;
  s.flags.golemDefeated = true;
  if (first) {
    s.shards = Math.max(s.shards, 3);
    spawnPickup(world, 'item', x, y, 1, makeItem(6, Math.random, { minRarity: 2, allowBoss: true }));
  }
  persist();
  openPortal(world, x, y);
  world.time.delayedCall(1500, () => {
    if (first) {
      ui.dialog({
        title: STORY.golem.pages[0].title,
        text: firstText(STORY.golem),
        choices: [{ label: '확인', action: () => unlockNews(world, 'golemDefeated') }],
      });
    } else {
      ui.toast('골렘 재토벌. 푸른 문으로 요새 귀환 가능', 'good');
    }
  });
}

/** 최종 보스 처치 → 엔딩 */
export function onDragonDefeated(world: WorldScene, x: number, y: number, foughtLv: number) {
  const s = run.save;
  const first = !s.flags.dragonDefeated;
  s.flags.dragonDefeated = true;
  const opened = first ? onBossKill(s.awaken, 'dragon', foughtLv) : foughtLv > 0 ? stageUp(world, 'dragon', foughtLv) : null;
  s.shards = Math.max(s.shards, 5);
  if (first) spawnPickup(world, 'item', x, y, 1, makeItem(8, Math.random, { minRarity: 3, allowBoss: true }));
  persist();
  world.cameras.main.flash(800, 255, 230, 200);
  world.cameras.main.shake(800, 0.012);
  openPortal(world, x, y);
  world.time.delayedCall(2200, () => {
    if (first) ui.ending(() => world.travel('town', 'a'));
    else if (!opened) ui.toast('드래곤 토벌. 푸른 문으로 요새 귀환 가능', 'good');
  });
}

/** 서리뿔 큰사슴: 긴 겨울 1막의 끝 */
export function onStagDefeated(world: WorldScene, x: number, y: number) {
  const s = run.save;
  const first = !s.flags.stagDefeated;
  s.flags.stagDefeated = true;
  if (first) spawnPickup(world, 'item', x, y, 1, makeItem(9, Math.random, { minRarity: 3 }));
  persist();
  if (first) unblock(world, 'stagDefeated');
  world.cameras.main.flash(700, 220, 236, 255);
  openPortal(world, x, y);
  world.time.delayedCall(1700, () => {
    if (first) {
      ui.dialog({
        title: STORY.stag.pages[0].title,
        text: firstText(STORY.stag),
        choices: [{ label: '확인', action: () => ui.toast('벌판 북쪽에 호수로 내려가는 길이 열렸다. 푸른 문으로 요새 귀환 가능', 'good') }],
      });
    } else ui.toast('큰사슴 재토벌. 푸른 문으로 요새 귀환 가능', 'good');
  });
}

export function onViceDefeated(world: WorldScene, x: number, y: number) {
  const s = run.save;
  const first = !s.flags.viceDefeated;
  s.flags.viceDefeated = true;
  if (first) spawnPickup(world, 'item', x, y, 1, makeItem(9, Math.random, { minRarity: 3 }));
  persist();
  if (first) unblock(world, 'viceDefeated');
  world.cameras.main.flash(700, 220, 236, 255);
  openPortal(world, x, y);
  world.time.delayedCall(1700, () => {
    if (first) {
      ui.dialog({
        title: STORY.vice.pages[0].title,
        text: firstText(STORY.vice),
        choices: [{ label: '확인', action: () => ui.toast('망루 북쪽에 길이 열렸다. 촌장도 이야기를 기다린다', 'good') }],
      });
    } else ui.toast('부단장 재토벌. 푸른 문으로 요새 귀환 가능', 'good');
  });
}

/** 이름 없는 겨울: 긴 겨울의 끝. 처음이면 결말 */
export function onNamelessDefeated(world: WorldScene, x: number, y: number, foughtLv: number) {
  const s = run.save;
  const first = !s.flags.namelessDefeated;
  s.flags.namelessDefeated = true;
  const opened = first ? onBossKill(s.awaken, 'nameless', foughtLv) : foughtLv > 0 ? stageUp(world, 'nameless', foughtLv) : null;
  if (first) spawnPickup(world, 'item', x, y, 1, makeItem(9, Math.random, { minRarity: 3 }));
  persist();
  world.cameras.main.flash(1100, 255, 240, 220);
  openPortal(world, x, y);
  world.time.delayedCall(first ? 2600 : 1700, () => {
    if (first) ui.winterEnding(() => world.travel('town', 'a'));
    else if (!opened) ui.toast('겨울을 다시 재웠다. 푸른 문으로 요새 귀환 가능', 'good');
  });
}

/** 첫 늪 마녀: 마법 지팡이 확정 */
export function onFirstStaff(world: WorldScene, x: number, y: number) {
  run.save.flags.staffFound = true;
  spawnPickup(world, 'item', x, y, 1, makeItem(7, Math.random, { weapon: 'staff', minRarity: 1 }));
  persist();
  world.time.delayedCall(600, () => {
    ui.dialog({
      title: '마녀의 지팡이를 주웠다!',
      text:
        '늪 마녀가 쓰던 지팡이에서 차가운 기운이 흐릅니다.\n\n' +
        '■ 마법 지팡이: 멀리 있는 적에게 마법탄 발사. 3번째 탄은 터지며 주변까지 타격.\n' +
        '■ 기술 「서리 장판」: 적 발밑에 얼음 장판, 여러 번 피해와 빙결.\n' +
        '■ 한 방은 약하지만 원거리 전투 가능. 메뉴 → 장비에서 교체.',
      choices: [{ label: '확인', action: () => {} }],
    });
  });
}

export function onHydraDefeated(world: WorldScene, x: number, y: number) {
  const s = run.save;
  const first = !s.flags.hydraDefeated;
  s.flags.hydraDefeated = true;
  if (first) {
    s.shards = Math.max(s.shards, 4);
    spawnPickup(world, 'item', x, y, 1, makeItem(7, Math.random, { minRarity: 2, allowBoss: true }));
  }
  persist();
  openPortal(world, x, y);
  world.time.delayedCall(1500, () => {
    if (first) {
      ui.dialog({
        title: STORY.hydra.pages[0].title,
        text: firstText(STORY.hydra),
        choices: [{ label: '확인', action: () => unlockNews(world, 'hydraDefeated') }],
      });
    } else {
      ui.toast('히드라 재토벌. 푸른 문으로 요새 귀환 가능', 'good');
    }
  });
}

/** 보스를 처음 잡은 뒤: 어디에 새 길이 열렸는지 대략 알려 준다 */
export function unlockNews(world: WorldScene, flag: BossFlag) {
  const news = UNLOCK_NEWS[flag];
  if (!news) return;
  sfx('success');
  ui.banner('🗺 새 길이 열렸다', `${news} (메뉴 → 수첩)`, '#9fe0ff');
  shopArrival(world, flag, 1500);
}

/** 상인에게 새 장비가 들어왔다는 알림 */
export function shopArrival(world: WorldScene, flag: BossFlag, delay: number) {
  const g = shopNews(flag);
  if (g) world.time.delayedCall(delay, () => ui.toast(`🛒 상인 브람에게 「${MAPS[g.zone].name}」 장비 입고`, 'good'));
}

/** 보스를 잡으면 요새로 돌아가는 푸른 문 */
export function openPortal(world: WorldScene, x: number, y: number) {
  const cx = Phaser.Math.Clamp(x, 40, world.map.rows[0].length * TILE - 40);
  const gfx = world.add.ellipse(cx, y + 20, 4, 2, 0x5ab0ff, 0.75).setDepth(1.5);
  world.tweens.add({ targets: gfx, width: 20, height: 10, duration: 600, ease: 'Back.easeOut' });
  world.tweens.add({ targets: gfx, alpha: 0.45, yoyo: true, repeat: -1, duration: 700, delay: 600 });
  world.time.delayedCall(700, () => (world.portal = { x: cx, y: y + 20, gfx }));
}

export function openGate(world: WorldScene, ch: string) {
  const gate = world.gates.get(ch);
  if (!gate || gate.open) return;
  gate.open = true;
  for (const z of gate.zones) z.destroy();
  for (const img of gate.images) {
    world.tweens.add({ targets: img, y: img.y - (world.lpc ? 26 : 10), alpha: 0, duration: 500, onComplete: () => img.destroy() });
  }
  world.cameras.main.shake(200, 0.004);
  if (ch === '3') {
    ui.toast('올라가는 묵직한 철창… 안쪽에서 들리는 거친 숨소리', 'warn');
    if (world.boss) world.boss.aggroRange = 100;
  } else {
    ui.toast('철창 개방');
  }
}
