/**
 * 평타: 연속 공격 · 마법탄. Player.ts 에서 부른다.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { type ComboStep, STAFF } from '../../config';
import { POWER_FX } from '../../data/powers';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { moveset } from './moveset';
import { fxOf } from '../../fx/fx';
import { settings } from '../../input/controls';
import { build, currentMasteryLevel, perks, skillFx, weaponType } from '../../state/game';
import { masteryTechFx } from '../../systems/techs';

export function attack(pl: Player, time: number, target: Enemy | null) {
  if (target) pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  const ms = moveset();
  const step: ComboStep = ms.combo[pl.comboIndex % ms.combo.length];
  const ambush = pl.takeAmbush(time);
  if (ms.tex === 'staff') {
    castBolt(pl, step, target, ambush);
    const interval = step.interval / pl.aspd(time);
    pl.nextAttackAt = time + interval;
    pl.attackLockUntil = time + interval * 0.5;
    pl.lastAttackAt = time;
    pl.comboIndex = (pl.comboIndex + 1) % ms.combo.length;
    return;
  }

  let mult = (step.mult + (step.heavy ? skillFx().finisherMult : 0)) * (ambush ? POWER_FX.ambush.mult : 1);
  if (pl.empowerLeft > 0 && time < pl.empowerUntil) {
    pl.empowerLeft--;
    mult *= 1 + masteryTechFx(weaponType(), currentMasteryLevel()).empowerMult;
    pl.spark(0xfff0a0);
  }
  const hits = pl.arena.playerStrike({
    reach: step.reach,
    halfAngle: step.halfAngle,
    mult,
    angle: pl.facing,
    heavy: step.heavy,
    knock: ms.knock,
    finisher: step.heavy,
    forceCrit: ambush,
  });
  if (step.heavy && build().powers.has('quake')) quake(pl);

  // 맞힐 적이 멀면 앞으로 조금 내딛는다
  const lungeTime = 70;
  pl.lungeVec = {
    x: (Math.cos(pl.facing) * step.lunge * 1000) / lungeTime,
    y: (Math.sin(pl.facing) * step.lunge * 1000) / lungeTime,
  };
  pl.lungeUntil = time + lungeTime;

  swingVisual(pl, step.heavy, hits > 0, ms.tex === 'axe');
  sfx(step.heavy || ms.tex === 'axe' ? 'heavy' : 'swing');
  const interval = step.interval / pl.aspd(time);
  pl.nextAttackAt = time + interval;
  pl.attackLockUntil = time + interval * 0.7;
  pl.lastAttackAt = time;
  pl.comboIndex = (pl.comboIndex + 1) % ms.combo.length;
}

/** 대지의 울림: 막타 충격파 */
export function quake(pl: Player) {
  const q = POWER_FX.quake;
  const x = pl.x + Math.cos(pl.facing) * 12;
  const y = pl.y + Math.sin(pl.facing) * 12;
  pl.scene.time.delayedCall(80, () => {
    if (pl.dead) return;
    pl.arena.playerBlast(x, y, q.radius, { mult: q.mult, heavy: false, knock: 0.8, proc: false });
    const ring = pl.scene.add.circle(x, y, 4).setStrokeStyle(3, 0xffc27a, 1).setDepth(pl.y + 1);
    pl.scene.tweens.add({ targets: ring, radius: q.radius, alpha: 0, duration: 260, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  });
}

export function swingVisual(pl: Player, heavy: boolean, hit: boolean, axe = false) {
  const scene = pl.scene;
  pl.skin?.attack(heavy ? 300 : 240, pl.facing);
  const arc = (heavy ? 1.6 : 1.1) * (axe ? 1.15 : 1);
  pl.swingFlip = !pl.swingFlip;
  const from = pl.facing + (pl.swingFlip ? -arc : arc);
  const to = pl.facing + (pl.swingFlip ? arc : -arc);
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setRotation(from).setScale(heavy ? 1.25 : 1);
  scene.tweens.add({
    targets: pl.sword,
    rotation: to,
    duration: (heavy ? 150 : 100) * (axe ? 1.4 : 1),
    ease: 'Cubic.easeOut',
    onComplete: () => pl.sword.setVisible(false),
  });

  const off = 10;
  const fine = pl.skin ? 0.5 : 1;
  const slash = scene.add
    .image(pl.x + Math.cos(pl.facing) * off, pl.y - 4 + Math.sin(pl.facing) * off, pl.skin ? 'lpc-slash' : 'slash')
    .setRotation(pl.facing)
    .setScale((heavy ? 0.95 : 0.7) * (axe ? 1.2 : 1) * fine, (heavy ? 0.95 : 0.7) * (axe ? 1.2 : 1) * fine * (pl.swingFlip ? 1 : -1))
    .setDepth(pl.y + 1)
    .setAlpha(hit ? 1 : 0.7);
  scene.tweens.add({
    targets: slash,
    alpha: 0,
    scaleX: slash.scaleX * 1.15,
    duration: heavy ? 200 : 130,
    onComplete: () => slash.destroy(),
  });
}

/** 마법탄: 날아가다 처음 닿는 적을 맞힌다. 3타째는 터져서 주변까지 */
export function castBolt(pl: Player, step: ComboStep, target: Enemy | null, ambush = false) {
  const pk = perks();
  if (step.heavy && pk.cap) {
    // 삼중탄
    for (const off of [-STAFF.tripleSpread, STAFF.tripleSpread]) fireBolt(pl, step, target, pl.facing + off, false, false);
  }
  fireBolt(pl, step, target, pl.facing, ambush, pk.combo && !step.heavy);
}

export function fireBolt(pl: Player, step: ComboStep, target: Enemy | null, ang: number, ambush: boolean, pierce: boolean) {
  const scene = pl.scene;
  const heavy = step.heavy;
  const sx = pl.x + Math.cos(ang) * 6;
  const sy = pl.y - 6 + Math.sin(ang) * 6;
  const range = step.reach + (target ? 10 : 0);
  const mult = (step.mult + (heavy ? skillFx().finisherMult : 0)) * (ambush ? POWER_FX.ambush.mult : 1);
  const quake = heavy && build().powers.has('quake');
  let pierced: Enemy | null = null;
  const bolt = scene.add.image(sx, sy, heavy ? 'bolt-big' : 'bolt').setRotation(ang).setDepth(9000);
  sfx('bolt');
  // 지팡이 들어 올리기
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1).setRotation(ang - 0.5);
  scene.tweens.add({ targets: pl.sword, rotation: ang, duration: 120, onComplete: () => pl.sword.setVisible(false) });
  const flash = scene.add.circle(sx, sy, heavy ? 5 : 3, 0xbfe6ff, 0.9).setDepth(9001);
  scene.tweens.add({ targets: flash, alpha: 0, scale: 2, duration: 140, onComplete: () => flash.destroy() });

  let travelled = 0;
  let done = false;
  const speed = STAFF.bolt.speed;
  const finish = (hitEnemy: Enemy | null) => {
    if (done) return;
    done = true;
    scene.events.off('update', step2);
    const bx = bolt.x;
    const by = bolt.y;
    bolt.destroy();
    fxOf(scene).flash(bx, by, 0x9fd3ff, heavy ? 0.9 : 0.5, heavy ? 2 : 1);
    if (heavy) fxOf(scene).burst(bx, by, 0xbfe6ff, 14, 120);
    if (heavy) {
      sfx('blast');
      const r = STAFF.bolt.blastRadius * (quake ? 1.6 : 1);
      pl.arena.playerBlast(bx, by + 4, r, { mult: mult + (quake ? 0.6 : 0), heavy: true, knock: 0.7, finisher: true, forceCrit: ambush });
      const ring = scene.add.circle(bx, by + 2, 4).setStrokeStyle(3, quake ? 0xffc27a : 0x9fd3ff, 1).setDepth(9001);
      scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
    } else if (hitEnemy) {
      pl.arena.playerBlast(bx, by, 99, { mult, heavy: false, knock: 0.5, forceCrit: ambush }, hitEnemy);
    }
    for (let i = 0; i < (heavy ? 8 : 4); i++) {
      const a = Math.random() * Math.PI * 2;
      const p = scene.add.image(bx, by, 'px').setTint(i % 2 ? 0xbfe6ff : 0x6aa8ff).setDepth(9001);
      scene.tweens.add({ targets: p, x: bx + Math.cos(a) * 8, y: by + Math.sin(a) * 6, alpha: 0, duration: 220, onComplete: () => p.destroy() });
    }
  };
  const step2 = (_t: number, delta: number) => {
    if (!bolt.active || pl.dead) {
      // 지도를 옮겨 탄이 사라졌으면 조용히 정리
      done = true;
      scene.events.off('update', step2);
      if (bolt.active) bolt.destroy();
      return;
    }
    const d = (speed * delta) / 1000;
    if (!settings.lowFx && Math.random() < 0.7) {
      const tp = scene.add.image(bolt.x, bolt.y, 'px').setTint(heavy ? 0x9fd3ff : 0xbfe6ff).setDepth(8999).setBlendMode(Phaser.BlendModes.ADD).setScale(heavy ? 1.3 : 1);
      scene.tweens.add({ targets: tp, alpha: 0, scale: 0.2, y: tp.y + Phaser.Math.Between(-2, 2), duration: 220, onComplete: () => tp.destroy() });
    }
    bolt.x += Math.cos(ang) * d;
    bolt.y += Math.sin(ang) * d;
    travelled += d;
    const e = pl.arena.nearestEnemy(bolt.x, bolt.y + 4, STAFF.bolt.hitRadius + 6);
    if (e && e !== pierced) {
      if (pierce && !pierced) {
        // 관통탄: 첫 적을 맞히고 계속 날아간다
        pierced = e;
        pl.arena.playerBlast(bolt.x, bolt.y, 99, { mult, heavy: false, knock: 0.5, forceCrit: ambush }, e);
        bolt.setTint(0xd8f0ff);
        return;
      }
      return finish(e);
    }
    if (travelled >= range || pl.arena.solidAt(bolt.x, bolt.y + 4)) finish(null);
  };
  scene.events.on('update', step2);
}
