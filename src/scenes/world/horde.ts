/**
 * 몬스터 습격
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DROPS, HORDE, deepDropTier } from '../../config';
import { Enemy } from '../../entities/Enemy';
import { build, gainExp, lastEmberGain, persist, run } from '../../state/game';
import { rollDrop } from '../../systems/loot';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';
import { trackPity, spawnDrop } from './loot';
import { tierScale, makeEnemy } from './spawns';
import { expToNext } from '../../systems/progression';

export function scheduleHorde(world: WorldScene) {
  if (world.map.safe || world.boss || world.gates.size > 0 || !HORDE.maps.includes(world.map.id) || world.mapKinds.length === 0) return;
  if (Math.random() >= HORDE.chance) return;
  world.hordeAt = world.time.now + Phaser.Math.Between(HORDE.delayMs[0], HORDE.delayMs[1]);
}

export function updateHorde(world: WorldScene, time: number) {
  if (world.hordeAt && time >= world.hordeAt && !world.horde) {
    if (world.recall || world.player.dead) {
      world.hordeAt = time + 3000;
      return;
    }
    world.hordeAt = 0;
    world.horde = { wave: 0, left: new Set(), nextWaveAt: time + 2200 };
    sfx('roar');
    world.cameras.main.shake(300, 0.005);
    ui.banner('⚔ 몬스터 무리가 몰려온다!', `${HORDE.waves}번에 걸쳐 몰려옵니다. 모두 쓰러뜨리면 보상`, '#ff9a7a');
    return;
  }
  const h = world.horde;
  if (!h || world.player.dead) return;
  for (const e of h.left) if (!e.alive) h.left.delete(e);
  if (h.left.size > 0) return;
  if (h.wave < HORDE.waves) {
    if (h.nextWaveAt === 0) {
      h.nextWaveAt = time + 1400;
      ui.toast(`${h.wave + 1}번째 무리가 옵니다!`, 'danger');
    }
    if (time < h.nextWaveAt) return;
    h.wave++;
    h.nextWaveAt = 0;
    spawnHordeWave(world, h);
    return;
  }
  world.horde = null;
  hordeCleared(world);
}

export function spawnHordeWave(world: WorldScene, h: NonNullable<WorldScene['horde']>) {
  const n = HORDE.wave + Math.floor(Math.max(1, world.map.tier) / 2) + (h.wave - 1);
  const p = world.player;
  for (let i = 0; i < n; i++) {
    const spot = world.freeSpotNear(p.x, p.y, 55, 100);
    if (!spot) continue;
    const kind = world.mapKinds[Math.floor(Math.random() * world.mapKinds.length)];
    const portal = world.add.ellipse(spot.x, spot.y, 4, 2, 0xff5a4a, 0.6).setDepth(1.5);
    world.tweens.add({ targets: portal, width: 18, height: 8, duration: 450, ease: 'Back.easeOut' });
    // 자리를 잡아 두지 않으면 같은 프레임에 겹쳐 나온다
    const placeholder = { alive: true } as unknown as Enemy;
    h.left.add(placeholder);
    world.time.delayedCall(450 + i * 70, () => {
      portal.destroy();
      h.left.delete(placeholder);
      if (world.player.dead || world.leaving) return;
      const e = makeEnemy(world, kind, spot.x, spot.y, true);
      e.horde = true;
      e.room = -1;
      e.notice();
      h.left.add(e);
    });
  }
}

export function hordeCleared(world: WorldScene) {
  const p = world.player;
  const b = build();
  const tier = world.map.depth ? deepDropTier(world.map.depth) : Math.max(1, world.map.tier);
  const drop = rollDrop(DROPS.chest, tier, Math.random, { itemChance: 2, luck: b.fortune * 1.5, pity: run.save.pity });
  trackPity(drop);
  drop.gold = Math.round(drop.gold * 2 * tierScale(world).gold * b.goldMult);
  spawnDrop(world, drop, p.x, p.y - 6, 8);
  const exp = Math.round(expToNext(Math.min(run.save.level, tierScale(world).level + 3)) * 0.12);
  world.floatAt(p.x, p.y - 26, `+${exp} EXP`, '#b9a6ff', 14);
  const before = run.save.level;
  if (gainExp(exp) > 0) world.levelUp(before);
  if (lastEmberGain > 0) world.emberPoint();
  world.bigMoment(0xff9a7a);
  ui.banner('⚔ 무리를 막아냈다!', '보상이 바닥에 떨어졌습니다', '#ff9a7a');
  world.questEvent({ type: 'horde' });
  persist();
}
