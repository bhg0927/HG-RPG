/**
 * 보스를 쓰러뜨린 뒤: 이야기 · 새 길 · 각성 · 문
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { TILE } from '../../config';
import { MAPS } from '../../data/maps';
import { shopNews } from '../../data/shop';
import { SIG_OF_SET, SIG_STAGE, TECHS } from '../../data/techs';
import { persist, run } from '../../state/game';
import { type BossId, onBossKill } from '../../systems/awaken';
import { type BossFlag, UNLOCK_NEWS } from '../../systems/journal';
import { makeItem } from '../../systems/loot';
import { earnedTitles, titleName } from '../../systems/titles';
import { MAINS, SIG_MAIN } from '../../data/mains';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';
import { spawnPickup } from './loot';

/** 각성 단계가 열리면 알린다 */
export function stageUp(world: WorldScene, id: BossId, foughtLv: number): number | null {
  const opened = onBossKill(run.save.awaken, id, foughtLv);
  persist();
  if (opened) {
    const sig = Object.values(SIG_OF_SET).find((d) => d!.boss === id)!;
    world.time.delayedCall(1800, () => ui.banner(`${sig.who} 각성 ${opened}단계가 열렸습니다`, '다음에 만나면 더 강합니다. 단계는 촌장에게서 바꿀 수 있어요', '#d8b0ff'));
    if (foughtLv === SIG_STAGE) {
      world.time.delayedCall(6500, () => ui.banner(`「${TECHS[sig.tech].name}」 · 주력 「${MAINS[SIG_MAIN[sig.tech]].name}」 해금!`, `${sig.who}의 무기를 들고 메뉴 → 스킬에서 고르세요`, '#ffb43a'));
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
export function onRiftCleared(world: WorldScene) {
  openGate(world, '1');
  world.cameras.main.flash(500, 200, 170, 255);
  persist();
  world.time.delayedCall(1200, () => ui.banner('균열이 닫혔습니다', '위쪽 창살이 열렸습니다. 상자를 열고 더 깊이 내려가세요', '#d8b0ff'));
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
        title: '고블린 족장을 쓰러뜨렸다!',
        text:
          '족장의 목에 걸려 있던 검은 돌이 빛을 내며 부서집니다.\n\n' +
          '[봉인석 파편]을 얻었습니다.\n\n' +
          '파편에서 희미한 열기가 느껴집니다. 아주 먼 곳, 화산 쪽에서 무언가가 뒤척이는 것 같습니다…\n\n' +
          '푸른 빛의 문을 지나면 요새로 돌아갑니다.',
        choices: [{ label: '확인', action: () => unlockNews(world, 'chiefDefeated') }],
      });
    } else {
      ui.toast('족장을 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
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
        title: '거대 늑대를 쓰러뜨렸다!',
        text:
          '잿빛 갈기 아래에서 두 번째 [봉인석 파편]이 굴러 나옵니다. (2 / 5)\n\n' +
          '굴 안쪽 나무꾼의 오두막 터에서 커다란 양손 도끼를 찾았습니다.\n\n' +
          '■ 양손 도끼: 느리지만 넓고 강하게 베고, 적을 멀리 밀어냅니다.\n' +
          '■ 기술 「대지 강타」: 내려찍어 주변 적을 기절시킵니다.\n' +
          '메뉴 → 장비에서 도끼를 장착하면 싸우는 방식이 바뀝니다. 숙련도는 무기마다 따로 쌓입니다.',
        choices: [{ label: '확인', action: () => unlockNews(world, 'wolfDefeated') }],
      });
    } else {
      ui.toast('거대 늑대를 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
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
        title: '광산의 골렘을 쓰러뜨렸다!',
        text:
          '무너진 돌 더미 속에서 심장석이 식어 갑니다. 그 안에 세 번째 [봉인석 파편]이 박혀 있었습니다. (3 / 5)\n\n' +
          '광산 입구에 갇혀 있던 방패병 브론이 풀려났습니다. 요새의 용병대장에게 가면 고용할 수 있습니다.\n\n' +
          '■ 대장장이가 더 높은 단계의 장비를 만들 수 있게 되었습니다.\n' +
          '■ 상점에 새 물건이 들어옵니다.',
        choices: [{ label: '확인', action: () => unlockNews(world, 'golemDefeated') }],
      });
    } else {
      ui.toast('골렘을 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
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
    else if (!opened) ui.toast('드래곤을 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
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
        '■ 마법 지팡이: 멀리 있는 적에게 마법탄을 쏩니다. 3번째 탄은 터지며 주변까지 맞힙니다.\n' +
        '■ 기술 「서리 장판」: 적 발밑에 얼음 장판을 깔아 여러 번 피해를 주고 얼립니다.\n' +
        '■ 한 방은 약하지만 멀리서 싸울 수 있습니다. 메뉴 → 장비에서 바꿔 들어 보세요.',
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
        title: '늪의 히드라를 쓰러뜨렸다!',
        text:
          '마지막 머리가 진흙 속으로 무너지자 안개가 조금 걷힙니다. 히드라의 목구멍에서 네 번째 [봉인석 파편]이 나왔습니다. (4 / 5)\n\n' +
          '파편 넷이 서로 끌어당기며 뜨겁게 달아오릅니다. 남은 하나는… 화산, 드래곤이 잠든 곳에 있습니다.\n\n' +
          '■ 대장장이가 더 높은 단계의 장비를 만들 수 있게 되었습니다.',
        choices: [{ label: '확인', action: () => unlockNews(world, 'hydraDefeated') }],
      });
    } else {
      ui.toast('히드라를 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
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
  if (g) world.time.delayedCall(delay, () => ui.toast(`🛒 상인 브람에게 「${MAPS[g.zone].name}」 장비가 들어왔습니다`, 'good'));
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
    ui.toast('묵직한 철창이 올라갑니다… 안쪽에서 거친 숨소리가 들립니다', 'warn');
    if (world.boss) world.boss.aggroRange = 100;
  } else {
    ui.toast('철창이 열렸습니다');
  }
}
