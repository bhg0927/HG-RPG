/**
 * 무기 기술 (변형 · 보스 고유 기술). Player.ts 에서 부른다.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { AXE, PLAYER, STAFF } from '../../config';
import { TECH_FX } from '../../data/techs';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { swingVisual } from './attack';
import { currentTech } from './moveset';
import { fxOf } from '../../fx/fx';
import { build, currentMasteryLevel, perks, run, skillFx, weaponType } from '../../state/game';
import { masteryTechFx, runeFx } from '../../systems/techs';

export function aimNearest(pl: Player, range: number): Enemy | null {
  const t = pl.arena.nearestEnemy(pl.x, pl.y, range);
  if (t) pl.facing = Math.atan2(t.y - pl.y, t.x - pl.x);
  return t;
}

export function lockFor(pl: Player, ms: number) {
  const time = pl.scene.time.now;
  pl.attackLockUntil = time + ms;
  pl.nextAttackAt = time + ms + 40;
}

export function ringFx(pl: Player, x: number, y: number, r: number, color: number, ms = 300) {
  const ring = pl.scene.add.circle(x, y, 5, color, 0.25).setStrokeStyle(3, color, 1).setDepth(y + 1);
  pl.scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: ms, onComplete: () => ring.destroy() });
}

export function castSkill(pl: Player, power: number) {
  const id = currentTech();
  const w = weaponType();
  const rf = runeFx(run.save.techs, run.save.level);
  const mf = masteryTechFx(w, currentMasteryLevel());
  const p = power * (1 + rf.dmgPct + mf.dmgPct + build().techPct);
  pl.siphonLeft = 5;
  sfx(id === 'sigwyrm' || id === 'sighydra' ? 'blast' : id === 'sigchief' || id === 'siggolem' ? 'slam' : id === 'frost' ? 'frost' : id === 'fireball' ? 'blast' : id === 'chain' ? 'bolt' : w === 'axe' ? 'slam' : 'spin');
  if (id === 'frost') frostField(pl, p);
  else if (id === 'slam') groundSlam(pl, p);
  else if (id === 'spin') spinSlash(pl, p);
  else if (id === 'lunge') lungeThrust(pl, p);
  else if (id === 'parry') parryStance(pl, p);
  else if (id === 'whirl') whirlwind(pl, p);
  else if (id === 'throw') throwAxe(pl, p);
  else if (id === 'fireball') fireball(pl, p);
  else if (id === 'sigchief') sigChief(pl, p);
  else if (id === 'sigwolf') sigWolf(pl, p);
  else if (id === 'siggolem') sigGolem(pl, p);
  else if (id === 'sighydra') sigHydra(pl, p);
  else if (id === 'sigwyrm') sigWyrm(pl, p);
  else chainBolt(pl, p);
}

/** 족장 「왕의 호령」: 앞으로 뻗는 충격파 (적마다 한 번만) */
export function sigChief(pl: Player, power: number) {
  const c = TECH_FX.sigchief;
  const k = techRange();
  aimNearest(pl, c.steps[2] * k + 20);
  lockFor(pl, 320);
  const skip = new Set<Enemy>();
  const { x, y, facing } = pl;
  c.steps.forEach((d, i) =>
    pl.scene.time.delayedCall(i * c.gapMs, () => {
      if (pl.dead || !pl.active) return;
      const bx = x + Math.cos(facing) * d * k;
      const by = y + Math.sin(facing) * d * k;
      pl.arena.playerBlast(bx, by, c.radius * k, { mult: c.mult * power, heavy: true, knock: 1, stunMs: techStun(c.stunMs), skip, tech: true, onHit: pl.techHit });
      ringFx(pl, bx, by, c.radius * k, 0xffb060);
      pl.scene.cameras.main.shake(80, 0.005);
    }),
  );
}

/** 늑대 「송곳니 연격」: 가까운 적 사이를 뛰어다니며 문다 */
export function sigWolf(pl: Player, power: number) {
  const c = TECH_FX.sigwolf;
  const total = c.bites * c.gapMs;
  const time = pl.scene.time.now;
  lockFor(pl, total);
  pl.invulnUntil = Math.max(pl.invulnUntil, time + total + 120);
  const range = c.range * techRange();
  for (let i = 0; i < c.bites; i++) {
    pl.scene.time.delayedCall(i * c.gapMs, () => {
      if (pl.dead || !pl.active) return;
      const near = pl.arena.enemiesNear(pl.x, pl.y, range).filter((e) => !e.downed);
      if (!near.length) return;
      const t = near[i % Math.min(3, near.length)];
      // 벽 속으로 들어가지 않게: 막혀 있으면 자리는 그대로 두고 물기만 한다
      const side = i % 2 ? 1 : -1;
      const nx = t.x + side * (t.radius + 9);
      if (!pl.arena.solidAt(nx, t.y) && !pl.arena.solidAt(nx, t.y - 6)) {
        const look = pl.skin ?? pl;
        const g = pl.scene.add.image(look.x, look.y, look.texture.key, look.frame.name).setOrigin(look.originX, look.originY).setScale(look.scaleX, look.scaleY).setFlipX(look.flipX).setTint(0xc0d0ff).setAlpha(0.6).setDepth(pl.y - 1);
        pl.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
        (pl.body as Phaser.Physics.Arcade.Body).reset(nx, t.y);
      }
      pl.facing = Math.atan2(t.y - pl.y, t.x - pl.x);
      pl.skin?.attack(c.gapMs, pl.facing);
      pl.arena.playerBlast(t.x, t.y, 99, { mult: c.mult * power, heavy: false, knock: 0.2, tech: true, onHit: pl.techHit }, t);
      const s = pl.scene.add.image(t.x, t.y - 4, 'slash').setRotation(pl.facing).setScale(0.6).setTint(0xdfe8ff).setDepth(t.y + 2);
      pl.scene.tweens.add({ targets: s, alpha: 0, duration: 160, onComplete: () => s.destroy() });
      sfx('spin');
    });
  }
}

/** 골렘 「심장석 파동」: 두 번 퍼진다 */
export function sigGolem(pl: Player, power: number) {
  const c = TECH_FX.siggolem;
  lockFor(pl, c.gapMs + 80);
  c.radii.forEach((base, i) =>
    pl.scene.time.delayedCall(i * c.gapMs, () => {
      if (pl.dead || !pl.active) return;
      const r = base * techRange();
      pl.arena.playerBlast(pl.x, pl.y, r, { mult: c.mult * power, heavy: true, knock: i ? 1.2 : 0, stunMs: i ? techStun(c.stunMs) : undefined, tech: true, onHit: pl.techHit });
      ringFx(pl, pl.x, pl.y, r, i ? 0xff7a30 : 0xffc060, 340);
      pl.scene.cameras.main.shake(120, 0.007);
      if (i) sfx('slam');
    }),
  );
}

/** 히드라 「맹독 분출」 */
export function sigHydra(pl: Player, power: number) {
  const c = TECH_FX.sighydra;
  const t = aimNearest(pl, c.range * techRange());
  lockFor(pl, 240);
  const x = t ? t.x : pl.x + Math.cos(pl.facing) * 50;
  const y = t ? t.y : pl.y + Math.sin(pl.facing) * 50;
  const r = c.radius * techRange();
  const onHit = (e: Enemy) => {
    if (e.alive) pl.arena.techDot(e, 'poison', c.poisonPerSec, c.poisonMs);
    pl.techHit(e);
  };
  pl.arena.playerBlast(x, y, r, { mult: c.mult * power, heavy: true, knock: 0.3, tech: true, onHit });
  ringFx(pl, x, y, r, 0x8ae04a, 420);
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12;
    const p = pl.scene.add.image(x, y - 4, 'px').setTint(0xa8f060).setScale(2).setDepth(9000);
    pl.scene.tweens.add({ targets: p, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, duration: 450, onComplete: () => p.destroy() });
  }
}

/** 드래곤 「용염 베기」: 부채꼴 불길 */
export function sigWyrm(pl: Player, power: number) {
  const c = TECH_FX.sigwyrm;
  const reach = c.reach * techRange();
  aimNearest(pl, reach + 20);
  lockFor(pl, 300);
  pl.skin?.attack(300, pl.facing);
  const onHit = (e: Enemy) => {
    if (e.alive) pl.arena.techDot(e, 'fire', c.burnPerSec, c.burnMs);
    pl.techHit(e);
  };
  pl.arena.playerStrike({ reach, halfAngle: c.halfAngle, mult: c.mult * power, angle: pl.facing, heavy: true, knock: 0.8, tech: true, onHit });
  for (let i = 0; i < 26; i++) {
    const a = pl.facing + (Math.random() * 2 - 1) * c.halfAngle;
    const d = reach * (0.5 + Math.random() * 0.5);
    const p = pl.scene.add.circle(pl.x, pl.y - 4, 3, [0xff6a2a, 0xffa040, 0xffe08a][i % 3], 0.9).setDepth(9000);
    pl.scene.tweens.add({ targets: p, x: pl.x + Math.cos(a) * d, y: pl.y - 4 + Math.sin(a) * d, scale: 1.8, alpha: 0, duration: 320 + Math.random() * 160, onComplete: () => p.destroy() });
  }
}

/** 기술 범위 배율 (스킬 트리 + 룬 + 숙련) */
export function techRange() {
  return 1 + skillFx().spinRadiusPct + runeFx(run.save.techs, run.save.level).rangePct + masteryTechFx(weaponType(), currentMasteryLevel()).rangePct;
}

/** 기술 기절 시간 배율 (도끼 숙련 40) */
export function techStun(ms: number) {
  return Math.round(ms * (1 + masteryTechFx(weaponType(), currentMasteryLevel()).stunPct));
}

/** 검 「돌진 찌르기」: 앞으로 미끄러지며 길 위의 적을 꿰뚫고 출혈 */
export function lungeThrust(pl: Player, power: number) {
  const c = TECH_FX.lunge;
  const time = pl.scene.time.now;
  const target = pl.arena.nearestEnemy(pl.x, pl.y, c.length * techRange());
  if (target) pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  const len = c.length * techRange();
  const ms = (len / c.speed) * 1000;
  pl.lungeVec = { x: Math.cos(pl.facing) * c.speed, y: Math.sin(pl.facing) * c.speed };
  pl.lungeUntil = time + ms;
  pl.skin?.attack(ms + 60, pl.facing);
  pl.attackLockUntil = time + ms + 120;
  pl.nextAttackAt = time + ms + 140;
  pl.invulnUntil = Math.max(pl.invulnUntil, time + ms + 100);
  const skip = new Set<Enemy>();
  const onHit = (e: Enemy, dmg: number) => {
    if (e.alive) pl.arena.techDot(e, 'bleed', c.bleedPerSec, c.bleedMs);
    pl.techHit(e);
    void dmg;
  };
  const scene = pl.scene;
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.4).setRotation(pl.facing);
  const ev = scene.time.addEvent({
    delay: 30,
    repeat: Math.ceil(ms / 30),
    callback: () => {
      if (pl.dead || !pl.active) return;
      pl.arena.playerBlast(pl.x, pl.y - 3, c.width, { mult: c.mult * power, heavy: true, knock: 0.8, skip, tech: true, onHit });
      const g = scene.add.image(pl.x, pl.y - 4, 'slash').setRotation(pl.facing).setScale(0.5).setTint(0xffe0e0).setAlpha(0.6).setDepth(pl.y);
      scene.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
    },
  });
  scene.time.delayedCall(ms + 60, () => {
    ev.remove();
    pl.sword.setVisible(false);
  });
}

/** 검 「반격 자세」: 막는 동안 맞으면 큰 반격, 아니면 가벼운 베기 */
export function parryStance(pl: Player, power: number) {
  const c = TECH_FX.parry;
  const time = pl.scene.time.now;
  pl.parryUntil = time + c.ms;
  pl.parryPower = power;
  pl.attackLockUntil = time + c.ms;
  pl.nextAttackAt = time + c.ms;
  const scene = pl.scene;
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.3).setRotation(-Math.PI / 2 + 0.3);
  const ring = scene.add.circle(pl.x, pl.y - 4, 12).setStrokeStyle(2, 0x9fe0ff, 0.9).setDepth(pl.y + 2);
  scene.tweens.add({ targets: ring, alpha: 0.3, yoyo: true, repeat: 2, duration: c.ms / 6, onUpdate: () => ring.setPosition(pl.x, pl.y - 4), onComplete: () => ring.destroy() });
  scene.time.delayedCall(c.ms, () => {
    if (pl.parryUntil === 0 || pl.dead) return; // 이미 반격함
    pl.parryUntil = 0;
    pl.sword.setVisible(false);
    pl.arena.playerStrike({ reach: 28 * techRange(), halfAngle: Math.PI / 2, mult: c.missMult * power, angle: pl.facing, heavy: false, tech: true, onHit: pl.techHit });
    swingVisual(pl, false, true, false);
  });
}

/** 맞는 순간 반격 자세였으면 막고 반격 */
export function tryParry(pl: Player, time: number, fromX: number, fromY: number): boolean {
  if (time >= pl.parryUntil) return false;
  const c = TECH_FX.parry;
  pl.parryUntil = 0;
  pl.invulnUntil = time + c.invulnMs;
  pl.facing = Math.atan2(fromY - pl.y, fromX - pl.x);
  sfx('legend');
  pl.scene.cameras.main.flash(120, 200, 240, 255);
  pl.arena.floatText(pl.x, pl.y - 20, '반격!', '#9fe0ff', 16);
  pl.arena.playerStrike({ reach: c.counterReach * techRange(), halfAngle: Math.PI, mult: c.counterMult * pl.parryPower, angle: pl.facing, heavy: true, forceCrit: true, knock: 1.4, tech: true, onHit: pl.techHit });
  const scene = pl.scene;
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.6).setRotation(pl.facing - 1.2);
  pl.skin?.spin(220);
  scene.tweens.add({ targets: pl.sword, rotation: pl.facing + 1.2, duration: 160, onComplete: () => pl.sword.setVisible(false) });
  const ring = scene.add.circle(pl.x, pl.y - 3, 6).setStrokeStyle(3, 0x9fe0ff, 1).setDepth(pl.y + 1);
  scene.tweens.add({ targets: ring, radius: c.counterReach, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
  pl.attackLockUntil = time + 200;
  pl.nextAttackAt = time + 220;
  return true;
}

/** 도끼 「휩쓸기」: 세 바퀴, 마지막에 끌어당김 */
export function whirlwind(pl: Player, power: number) {
  const c = TECH_FX.whirl;
  const time = pl.scene.time.now;
  const total = c.gapMs * c.spins;
  pl.attackLockUntil = time + total;
  pl.nextAttackAt = time + total + 40;
  const scene = pl.scene;
  for (let i = 0; i < c.spins; i++) {
    scene.time.delayedCall(i * c.gapMs, () => {
      if (pl.dead || !pl.active) return;
      const last = i === c.spins - 1;
      pl.skin?.spin(c.gapMs);
      const r = c.reach * techRange();
      pl.arena.playerStrike({ reach: r, halfAngle: Math.PI, mult: c.mult * power, angle: pl.facing, heavy: last, knock: last ? -1.1 : skillKnock(0.4), tech: true, onHit: pl.techHit });
      if (i > 0) sfx('spin');
      scene.tweens.killTweensOf(pl.sword);
      pl.sword.setVisible(true).setScale(1.5).setRotation(pl.facing);
      scene.tweens.add({ targets: pl.sword, rotation: pl.facing + Math.PI * 2, duration: c.gapMs - 20, onComplete: () => pl.sword.setVisible(false) });
      const ring = scene.add.circle(pl.x, pl.y - 3, 6).setStrokeStyle(3, last ? 0xff9a4a : 0xffc27a, 1).setDepth(pl.y + 1);
      scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
      pl.dust(4);
    });
  }
}

/** 도끼 「투척 도끼」: 갈 때 한 번, 돌아올 때 한 번 */
export function throwAxe(pl: Player, power: number) {
  const c = TECH_FX.throw;
  const time = pl.scene.time.now;
  const scene = pl.scene;
  const target = pl.arena.nearestEnemy(pl.x, pl.y, c.range * techRange());
  if (target) pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  pl.attackLockUntil = time + 200;
  pl.nextAttackAt = time + 260;
  const range = c.range * techRange();
  const sx = pl.x;
  const sy = pl.y - 5;
  const tx = sx + Math.cos(pl.facing) * range;
  const ty = sy + Math.sin(pl.facing) * range;
  pl.skin?.attack(200, pl.facing);
  const axe = scene.add.image(sx, sy, 'axe').setDepth(9000).setScale(1.3);
  const outSkip = new Set<Enemy>();
  const backSkip = new Set<Enemy>();
  const hitAt = (skip: Set<Enemy>) => {
    if (!axe.active || pl.dead) return;
    axe.rotation += 0.5;
    pl.arena.playerBlast(axe.x, axe.y + 4, c.radius, { mult: c.mult * power, heavy: true, knock: 0.6, skip, tech: true, onHit: pl.techHit });
  };
  const outMs = (range / c.speed) * 1000;
  scene.tweens.add({
    targets: axe,
    x: tx,
    y: ty,
    duration: outMs,
    ease: 'Sine.easeOut',
    onUpdate: () => hitAt(outSkip),
    onComplete: () => {
      if (!axe.active) return;
      const back = { t: 0 };
      const fx0 = axe.x;
      const fy0 = axe.y;
      scene.tweens.add({
        targets: back,
        t: 1,
        duration: outMs,
        ease: 'Sine.easeIn',
        onUpdate: () => {
          if (!axe.active) return;
          axe.setPosition(fx0 + (pl.x - fx0) * back.t, fy0 + (pl.y - 5 - fy0) * back.t);
          hitAt(backSkip);
        },
        onComplete: () => axe.destroy(),
      });
    },
  });
}

/** 지팡이 「화염구」: 큰 불덩이가 터지며 화상 */
export function fireball(pl: Player, power: number) {
  const c = TECH_FX.fireball;
  const time = pl.scene.time.now;
  const scene = pl.scene;
  const range = c.range * techRange();
  const target = pl.arena.nearestEnemy(pl.x, pl.y, range);
  if (target) pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  pl.attackLockUntil = time + 250;
  pl.nextAttackAt = time + 280;
  const tx = target ? target.x : pl.x + Math.cos(pl.facing) * range * 0.7;
  const ty = target ? target.y : pl.y + Math.sin(pl.facing) * range * 0.7;
  const sx = pl.x + Math.cos(pl.facing) * 6;
  const sy = pl.y - 6;
  const ball = scene.add.circle(sx, sy, 5, 0xff8a3a, 1).setStrokeStyle(2, 0xffe0a0, 1).setDepth(9000);
  const dist = Math.hypot(tx - sx, ty - sy);
  scene.tweens.add({
    targets: ball,
    x: tx,
    y: ty - 4,
    duration: Math.max(120, (dist / c.speed) * 1000),
    onUpdate: () => {
      const p = scene.add.image(ball.x, ball.y, 'px').setTint(0xffb050).setDepth(8999);
      scene.tweens.add({ targets: p, alpha: 0, y: p.y - 4, duration: 200, onComplete: () => p.destroy() });
    },
    onComplete: () => {
      ball.destroy();
      if (pl.dead || !pl.active) return;
      const r = c.radius * techRange();
      sfx('blast');
      scene.cameras.main.shake(140, 0.008);
      const onHit = (e: Enemy) => {
        if (e.alive) pl.arena.techDot(e, 'fire', c.burnPerSec, c.burnMs);
        pl.techHit(e);
      };
      pl.arena.playerBlast(tx, ty, r, { mult: c.mult * power, heavy: true, knock: 1, tech: true, onHit });
      const ring = scene.add.circle(tx, ty, 6, 0xff8a3a, 0.5).setStrokeStyle(4, 0xffc27a, 1).setDepth(9001);
      scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
    },
  });
}

/** 지팡이 「번개 사슬」: 적 사이를 튄다 */
export function chainBolt(pl: Player, power: number) {
  const c = TECH_FX.chain;
  const time = pl.scene.time.now;
  const scene = pl.scene;
  pl.attackLockUntil = time + 220;
  pl.nextAttackAt = time + 260;
  const range = c.range * techRange();
  let cur = pl.arena.nearestEnemy(pl.x, pl.y, c.firstRange * techRange());
  if (!cur) {
    pl.arena.floatText(pl.x, pl.y - 18, '대상 없음', '#bfe6ff', 11);
    return;
  }
  const hit = new Set<Enemy>();
  let px = pl.x;
  let py = pl.y - 8;
  const jump = (n: number) => {
    if (!cur || pl.dead || !pl.active) return;
    const e = cur;
    hit.add(e);
    const g = scene.add.graphics().setDepth(9600);
    g.lineStyle(2, 0xbfe6ff, 1);
    g.beginPath();
    g.moveTo(px, py);
    for (let k = 1; k < 4; k++) g.lineTo(px + ((e.x - px) * k) / 4 + Phaser.Math.Between(-4, 4), py + ((e.y - 4 - py) * k) / 4 + Phaser.Math.Between(-4, 4));
    g.lineTo(e.x, e.y - 4);
    g.strokePath();
    scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
    pl.arena.playerBlast(e.x, e.y, 99, { mult: c.mult * power, heavy: false, knock: 0.3, stunMs: techStun(c.stunMs), tech: true, onHit: pl.techHit }, e);
    px = e.x;
    py = e.y - 4;
    if (n + 1 >= c.jumps) return;
    cur = pl.arena.enemiesNear(e.x, e.y, range).find((x) => !hit.has(x)) ?? null;
    if (cur) scene.time.delayedCall(70, () => jump(n + 1));
  };
  jump(0);
}

/** 소용돌이 특성이면 기술에 맞은 적을 끌어당긴다 */
export function skillKnock(normal: number) {
  return skillFx().pull ? -1.1 : normal;
}

/** 검 기술 「회전 베기」 (+ 숙련 15: 사방으로 검기) */
export function spinSlash(pl: Player, power: number) {
  const fx = skillFx();
  const time = pl.scene.time.now;
  const radius = PLAYER.skill.radius * techRange();
  pl.arena.playerStrike({ reach: radius, halfAngle: Math.PI, mult: (PLAYER.skill.mult + fx.spinMult) * power, angle: pl.facing, heavy: true, knock: skillKnock(1), tech: true, onHit: pl.techHit });
  pl.attackLockUntil = time + 280;
  pl.skin?.spin(340);
  pl.nextAttackAt = time + 300;

  const scene = pl.scene;
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.5).setRotation(pl.facing);
  scene.tweens.add({
    targets: pl.sword,
    rotation: pl.facing + Math.PI * 2,
    duration: 260,
    ease: 'Sine.easeOut',
    onComplete: () => pl.sword.setVisible(false),
  });
  const ring = scene.add.circle(pl.x, pl.y - 3, 6).setStrokeStyle(3, power < 1 ? 0xffd27a : 0xfff3c4, 1).setDepth(pl.y + 1);
  scene.tweens.add({ targets: ring, radius, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  // 회전 잔상: 칼날 자국 네 개가 함께 돈다 + 둘레에서 불꽃
  const fxs = fxOf(scene);
  for (let i = 0; i < 4; i++) {
    const a0 = pl.facing + (Math.PI / 2) * i;
    const sl = scene.add.image(pl.x, pl.y - 3, 'slash').setScale(0.75).setAlpha(0.8).setTint(0xfff3c4).setDepth(pl.y + 1.5).setBlendMode(Phaser.BlendModes.ADD);
    const st = { a: a0 };
    scene.tweens.add({
      targets: st,
      a: a0 + Math.PI * 1.5,
      duration: 260,
      ease: 'Sine.easeOut',
      onUpdate: () => sl.setPosition(pl.x + Math.cos(st.a) * radius * 0.55, pl.y - 3 + Math.sin(st.a) * radius * 0.45).setRotation(st.a + Math.PI / 2),
      onComplete: () => sl.destroy(),
    });
    scene.tweens.add({ targets: sl, alpha: 0, duration: 260, ease: 'Cubic.easeIn' });
  }
  scene.time.delayedCall(120, () => fxs.ringBurst(pl.x, pl.y - 3, radius * 0.8, 0xfff0b0, 16));

  if (perks().skill) {
    // 검기: 여덟 갈래로 날아가는 칼바람
    const wv = PLAYER.waves;
    const x0 = pl.x;
    const y0 = pl.y - 3;
    scene.time.delayedCall(90, () => {
      if (pl.dead) return;
      pl.arena.playerBlast(x0, y0, wv.radius * (1 + fx.spinRadiusPct * 0.5), { mult: wv.mult * power * (1 + fx.spinMult * 0.3), heavy: false, knock: 0.6 });
    });
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const sl = scene.add.image(x0, y0, 'slash').setRotation(a).setScale(0.6).setDepth(pl.y + 2).setTint(0xfff3c4);
      scene.tweens.add({ targets: sl, x: x0 + Math.cos(a) * wv.radius, y: y0 + Math.sin(a) * wv.radius, alpha: 0, duration: 300, ease: 'Cubic.easeOut', onComplete: () => sl.destroy() });
    }
  }
}

/** 지팡이 기술 「서리 장판」: 적 발밑에 얼음 장판. 여러 번 피해 + 얼림 (+ 숙련 15: 끝날 때 폭발) */
export function frostField(pl: Player, power: number) {
  const fx = skillFx();
  const sk = STAFF.skill;
  const time = pl.scene.time.now;
  const radius = sk.radius * techRange();
  pl.attackLockUntil = time + 250;
  pl.nextAttackAt = time + 260;
  const target = pl.arena.nearestEnemy(pl.x, pl.y, sk.range);
  const x = target ? target.x : pl.x + Math.cos(pl.facing) * 40;
  const y = target ? target.y : pl.y + Math.sin(pl.facing) * 40;
  const scene = pl.scene;
  const field = scene.add.image(x, y, 'frost').setDepth(1.7).setAlpha(0).setScale((radius * 2) / 64 * 0.6);
  scene.tweens.add({ targets: field, alpha: 0.85, scale: (radius * 2) / 64, duration: 200, ease: 'Back.easeOut' });
  const fxs = fxOf(scene);
  fxs.ring(x, y, radius, 0xd8f4ff, 300, 2);
  fxs.burst(x, y - 2, 0xbfe6ff, 10, 70);
  pl.sword.setVisible(true).setScale(1.2).setRotation(-Math.PI / 2);
  scene.time.delayedCall(220, () => pl.sword.setVisible(false));
  const burst = perks().skill;
  let n = 0;
  const tick = () => {
    n++;
    fxs.shards(x, y, radius * 0.9, 5);
    pl.arena.playerBlast(x, y, radius, { mult: (sk.mult + fx.spinMult * 0.25) * power, heavy: false, knock: skillFx().pull ? -0.6 : 0, stunMs: techStun(sk.stunMs), tech: true, onHit: pl.techHit });
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * radius;
      const p = scene.add.image(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 'px').setTint(0xe6f6ff).setDepth(2);
      scene.tweens.add({ targets: p, y: p.y - 8, alpha: 0, duration: 400, onComplete: () => p.destroy() });
    }
    if (n >= sk.ticks) {
      scene.tweens.add({ targets: field, alpha: 0, duration: 300, onComplete: () => field.destroy() });
      if (burst && !pl.dead) {
        sfx('blast');
        pl.arena.playerBlast(x, y, radius * 1.2, { mult: STAFF.frostBurst * power * (1 + fx.spinMult * 0.3), heavy: true, knock: 1 });
        const ring = scene.add.circle(x, y, 6).setStrokeStyle(4, 0xbfe6ff, 1).setDepth(9001);
        scene.tweens.add({ targets: ring, radius: radius * 1.2, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
      }
    }
  };
  tick();
  scene.time.addEvent({ delay: sk.tickMs, repeat: sk.ticks - 2, callback: tick });
}

/** 도끼 기술 「대지 강타」: 살짝 뛰어올라 내려찍어 주변 적을 기절시킨다 (+ 숙련 15: 여진) */
export function groundSlam(pl: Player, power: number) {
  const fx = skillFx();
  const sk = AXE.skill;
  const time = pl.scene.time.now;
  const radius = sk.radius * techRange();
  pl.attackLockUntil = time + 420;
  pl.nextAttackAt = time + 440;
  const scene = pl.scene;
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.5).setRotation(-Math.PI / 2 + (Math.cos(pl.facing) < 0 ? -0.6 : 0.6));
  scene.tweens.add({ targets: pl, scaleY: 1.2, duration: 110, yoyo: true });
  const shock = (r: number, mult: number, color: number) => {
    pl.arena.playerStrike({ reach: r, halfAngle: Math.PI, mult, angle: pl.facing, heavy: true, knock: skillKnock(0.6), stunMs: techStun(sk.stunMs), tech: true, onHit: pl.techHit });
    scene.cameras.main.shake(160, 0.01);
    const ring = scene.add.circle(pl.x, pl.y, 6).setStrokeStyle(4, color, 1).setDepth(pl.y + 1);
    scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 320, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    // 바닥이 갈라지고 흙·돌이 튄다
    const crack = scene.add.graphics().setDepth(1.6);
    crack.lineStyle(1.5, 0x2a1a10, 0.85);
    for (let i = 0; i < 7; i++) {
      let a = (Math.PI * 2 * i) / 7 + Math.random() * 0.5;
      let cx = pl.x;
      let cy = pl.y;
      crack.beginPath();
      crack.moveTo(cx, cy);
      for (let k = 0; k < 3; k++) {
        a += (Math.random() - 0.5) * 0.8;
        const seg = (r * 0.75) / 3;
        cx += Math.cos(a) * seg;
        cy += Math.sin(a) * seg * 0.7;
        crack.lineTo(cx, cy);
      }
      crack.strokePath();
    }
    crack.fillStyle(0x6b4a2a, 0.3).fillEllipse(pl.x, pl.y, r * 1.1, r * 0.75);
    scene.tweens.add({ targets: crack, alpha: 0, duration: 900, delay: 300, onComplete: () => crack.destroy() });
    const fxs = fxOf(scene);
    fxs.debris(pl.x, pl.y, r * 0.6, 0x8a6a4a, 18);
    fxs.dust(pl.x, pl.y, 14);
    fxs.flash(pl.x, pl.y, color, 0.6, 2);
  };
  scene.tweens.add({
    targets: pl.sword,
    rotation: Math.cos(pl.facing) < 0 ? Math.PI * 0.9 : Math.PI * 0.1,
    duration: 170,
    delay: 110,
    ease: 'Cubic.easeIn',
    onComplete: () => {
      pl.sword.setVisible(false);
      if (pl.dead) return;
      shock(radius, (sk.mult + fx.spinMult) * power, 0xffc27a);
      if (perks().skill) {
        const af = AXE.aftershock;
        scene.time.delayedCall(af.delayMs, () => {
          if (pl.dead || !pl.active) return;
          sfx('slam');
          shock(radius * af.radiusMult, (sk.mult + fx.spinMult) * power * af.mult, 0xff9a4a);
        });
      }
    },
  });
}
