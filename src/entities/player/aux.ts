/**
 * 보조 기술 (돌진 베기 · 수호 태세 · 화염병 · 전투 함성). Player.ts 에서 부른다.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { AUX_FX } from '../../data/aux';
import type { Player } from '../Player';
import { swingVisual } from './attack';
import { controls } from '../../input/controls';

export function auxDash(pl: Player, time: number) {
  const target = pl.arena.nearestEnemy(pl.x, pl.y, 90);
  const mx = controls.moveX;
  const my = controls.moveY;
  const len = Math.hypot(mx, my);
  const ang = len > 0.2 ? Math.atan2(my, mx) : target ? Math.atan2(target.y - pl.y, target.x - pl.x) : pl.facing;
  pl.facing = ang;
  pl.dashDir = { x: Math.cos(ang), y: Math.sin(ang) };
  pl.dashUntil = time + AUX_FX.dash.ms;
  pl.dashHits = new Set();
  pl.pstate = 'dash';
  pl.attackLockUntil = 0;
  pl.setAlpha(0.85);
  sfx('dodge');
  sfx('heavy');
  swingVisual(pl, true, true);
  pl.dust(5);
}

export function auxGuard(pl: Player, time: number) {
  pl.guardUntil = time + AUX_FX.guard.ms;
  sfx('success');
  const burst = pl.scene.add.circle(pl.x, pl.y - 5, 6).setStrokeStyle(3, 0xffd86a, 1).setDepth(pl.y + 3);
  pl.scene.tweens.add({ targets: burst, radius: 22, alpha: 0, duration: 320, onComplete: () => burst.destroy() });
  pl.arena.floatText(pl.x, pl.y - 20, '수호 태세', '#ffd86a', 13);
}

export function auxBomb(pl: Player) {
  const fx = AUX_FX.bomb;
  const target = pl.arena.nearestEnemy(pl.x, pl.y, fx.range);
  const tx = target ? target.x : pl.x + Math.cos(pl.facing) * 50;
  const ty = target ? target.y : pl.y + Math.sin(pl.facing) * 50;
  if (target) pl.facing = Math.atan2(ty - pl.y, tx - pl.x);
  const scene = pl.scene;
  const sx = pl.x;
  const sy = pl.y - 8;
  const bomb = scene.add.image(sx, sy, 'bomb-proj').setDepth(9000);
  sfx('swing');
  const shadow = scene.add.image(sx, pl.y + 1, 'shadow').setScale(0.5).setDepth(1.5);
  const prog = { t: 0 };
  scene.tweens.add({
    targets: prog,
    t: 1,
    duration: fx.flight,
    onUpdate: () => {
      const t = prog.t;
      bomb.setPosition(sx + (tx - sx) * t, sy + (ty - 4 - sy) * t - Math.sin(t * Math.PI) * 26).setRotation(t * 8);
      shadow.setPosition(sx + (tx - sx) * t, pl.y + 1 + (ty - pl.y) * t);
    },
    onComplete: () => {
      bomb.destroy();
      shadow.destroy();
      if (pl.dead || !pl.active) return;
      sfx('explode');
      scene.cameras.main.shake(140, 0.006);
      pl.arena.playerBlast(tx, ty, fx.radius, { mult: fx.mult, heavy: true, knock: 1 });
      const boom = scene.add.image(tx, ty - 2, 'glow').setTint(0xff7a2a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setDepth(9500);
      scene.tweens.add({ targets: boom, scale: fx.radius / 10, alpha: 0, duration: 300, onComplete: () => boom.destroy() });
      const ring = scene.add.circle(tx, ty, 4).setStrokeStyle(3, 0xffb060, 1).setDepth(9001);
      scene.tweens.add({ targets: ring, radius: fx.radius, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
      for (let i = 0; i < fx.fires; i++) {
        const a = (Math.PI * 2 * i) / fx.fires;
        pl.arena.spawnFire(tx + Math.cos(a) * 10, ty + Math.sin(a) * 7);
      }
      pl.arena.spawnFire(tx, ty);
    },
  });
}

export function auxCry(pl: Player, time: number) {
  pl.cryUntil = time + AUX_FX.cry.ms;
  sfx('roar');
  pl.scene.cameras.main.shake(160, 0.004);
  for (let k = 0; k < 2; k++) {
    const ring = pl.scene.add.circle(pl.x, pl.y - 4, 4).setStrokeStyle(3, 0xff5a4a, 1).setDepth(pl.y + 5);
    pl.scene.tweens.add({ targets: ring, radius: 30, alpha: 0, duration: 450, delay: k * 120, onComplete: () => ring.destroy() });
  }
  pl.arena.floatText(pl.x, pl.y - 22, '전투 함성!', '#ff8a7a', 15);
}
