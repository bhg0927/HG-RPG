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
import type { FxPal } from '../../fx/art';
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

  const mult = beatMult(pl, time, step, ambush);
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
  if (hits > 0) pl.manaHit(true, step.heavy);
  if (step.heavy && build().powers.has('magnet')) magnet(pl, pl.x + Math.cos(pl.facing) * 14, pl.y + Math.sin(pl.facing) * 14);
  if (step.heavy && build().powers.has('quake')) quake(pl);

  // 맞힐 적이 멀면 앞으로 조금 내딛는다
  const lungeTime = 70;
  pl.lungeVec = {
    x: (Math.cos(pl.facing) * step.lunge * 1000) / lungeTime,
    y: (Math.sin(pl.facing) * step.lunge * 1000) / lungeTime,
  };
  pl.lungeUntil = time + lungeTime;

  const interval = step.interval / pl.aspd(time);
  swingVisual(pl, { heavy: step.heavy, hit: hits > 0, reach: step.reach, axe: ms.tex === 'axe', thrust: step.halfAngle < 0.6, full: step.halfAngle >= Math.PI, ms: interval * 0.85 });
  sfx(step.heavy || ms.tex === 'axe' ? 'heavy' : 'swing');
  pl.nextAttackAt = time + interval;
  pl.attackLockUntil = time + interval * 0.7;
  pl.lastAttackAt = time;
  pl.comboIndex = (pl.comboIndex + 1) % ms.combo.length;
}

/** 이번 한 박자의 배율: 묵직한 한 방 특성 · 기습 · 연환까지 (평타와 주력 기술이 함께 쓴다) */
export function beatMult(pl: Player, time: number, step: { mult: number; heavy: boolean }, ambush: boolean): number {
  let mult = (step.mult + (step.heavy ? skillFx().finisherMult : 0)) * (ambush ? POWER_FX.ambush.mult : 1);
  if (pl.empowerLeft > 0 && time < pl.empowerUntil) {
    pl.empowerLeft--;
    mult *= 1 + masteryTechFx(weaponType(), currentMasteryLevel()).empowerMult;
    pl.spark(0xfff0a0);
  }
  return mult;
}

/** 끌어당기는 손: 막타 자리로 주변 적을 모은다 */
export function magnet(pl: Player, x: number, y: number) {
  const m = POWER_FX.magnet;
  pl.arena.playerBlast(x, y, m.radius, { mult: m.mult, heavy: false, knock: m.knock, proc: false });
  const ring = pl.scene.add.circle(x, y, m.radius).setStrokeStyle(2, 0xc9a0ff, 0.8).setDepth(1.8);
  pl.scene.tweens.add({ targets: ring, radius: 8, alpha: 0.1, duration: 220, onComplete: () => ring.destroy() });
}

/** 대지의 울림: 막타 충격파 */
export function quake(pl: Player, at?: { x: number; y: number }) {
  const q = POWER_FX.quake;
  const x = at?.x ?? pl.x + Math.cos(pl.facing) * 12;
  const y = at?.y ?? pl.y + Math.sin(pl.facing) * 12;
  pl.scene.time.delayedCall(80, () => {
    if (pl.dead) return;
    pl.arena.playerBlast(x, y, q.radius, { mult: q.mult, heavy: false, knock: build().powers.has('magnet') ? -0.5 : 0.8, proc: false });
    fxOf(pl.scene).groundHit(x, y, q.radius, 'earth', { crack: 'earth', debris: 0x8a6a4a });
  });
}

/** 휘두르는 모습. 크기는 실제 판정 거리, 길이는 공격 간격에 맞춘다 */
export function swingVisual(pl: Player, o: { heavy: boolean; hit: boolean; reach: number; axe?: boolean; thrust?: boolean; full?: boolean; ms?: number; pal?: FxPal; tint?: number }) {
  const { heavy, axe = false } = o;
  const scene = pl.scene;
  const ms = o.ms ?? (heavy ? 300 : 240);
  const quick = Math.min(1, ms / (heavy ? 300 : 240));
  const arc = o.thrust ? 0.1 : (heavy ? 1.6 : 1.1) * (axe ? 1.15 : 1);
  pl.swingFlip = !pl.swingFlip;
  // 타격과 칼이 지나가는 순간을 맞춘다
  pl.skin?.attack(Math.min(ms, axe ? 340 : 280), pl.facing, { hitAt: 0, cw: pl.swingFlip });
  const from = pl.facing + (pl.swingFlip ? -arc : arc);
  const to = pl.facing + (pl.swingFlip ? arc : -arc);
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setRotation(from).setScale(heavy ? 1.25 : 1);
  scene.tweens.add({
    targets: pl.sword,
    rotation: to,
    duration: (heavy ? 150 : 100) * (axe ? 1.4 : 1) * quick,
    ease: 'Cubic.easeOut',
    onComplete: () => pl.sword.setVisible(false),
  });

  const fx = fxOf(scene);
  const alpha = o.hit ? 1 : 0.75;
  const pal = o.pal ?? (axe ? 'earth' : heavy ? 'gold' : 'steel');
  const x = pl.x;
  const y = pl.y - 4;
  const depth = 9040; // 몬스터에 가려지지 않게
  if (o.thrust) {
    const d = o.reach * 0.55;
    fx.play('thrust', pal, x + Math.cos(pl.facing) * d, y + Math.sin(pl.facing) * d, { size: o.reach * 1.35, rot: pl.facing, depth, alpha, tint: o.tint, ms: 200 * quick });
    return;
  }
  const shape = o.full ? 'spin' : axe || heavy ? 'cleave' : 'slash';
  const use: FxPal = shape === 'cleave' && pal === 'steel' ? 'gold' : pal;
  fx.play(shape, use, x, y, { size: o.reach * (heavy ? 2.25 : 2.05), rot: pl.facing, flip: !pl.swingFlip, depth, alpha, tint: o.tint, ms: (axe ? 260 : heavy ? 240 : 190) * quick });
  if (axe && heavy && !o.full) {
    // 도끼 막타는 땅까지 찍는다
    const gx = pl.x + Math.cos(pl.facing) * o.reach * 0.6;
    const gy = pl.y + Math.sin(pl.facing) * o.reach * 0.6;
    fx.crack(gx, gy, 34, 'earth', 600);
    fx.debris(gx, gy, 8, 0x8a6a4a, 7);
    fx.dust(gx, gy, 5);
  }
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
  const bolt = fxOf(scene).orb(heavy ? 'violet' : 'arcane', sx, sy, ang, heavy ? 38 : 26);
  pl.skin?.attack(240, ang);
  sfx('bolt');
  // 지팡이 들어 올리기
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1).setRotation(ang - 0.5);
  scene.tweens.add({ targets: pl.sword, rotation: ang, duration: 120, onComplete: () => pl.sword.setVisible(false) });
  fxOf(scene).play('impact', heavy ? 'violet' : 'arcane', sx, sy, { size: heavy ? 28 : 18, rot: ang });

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
    if (heavy) {
      sfx('blast');
      const r = STAFF.bolt.blastRadius * (quake ? 1.6 : 1);
      if (pl.arena.playerBlast(bx, by + 4, r, { mult: mult + (quake ? 0.6 : 0), heavy: true, knock: 0.7, finisher: true, forceCrit: ambush }) > 0) pl.manaHit(true, true);
      if (build().powers.has('magnet')) magnet(pl, bx, by + 4);
      fxOf(scene).explode(bx, by + 2, r, quake ? 'earth' : 'violet', quake ? 0xffc27a : 0xb79bff);
    } else if (hitEnemy) {
      pl.arena.playerBlast(bx, by, 99, { mult, heavy: false, knock: 0.5, forceCrit: ambush }, hitEnemy);
      pl.manaHit(true, false);
    }
    for (let i = 0; i < 4; i++) {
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
