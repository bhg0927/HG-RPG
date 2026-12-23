/**
 * 특수 기술 (변형 · 보스 고유 기술). Player.ts 에서 부른다.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { AXE, PLAYER, STAFF } from '../../config';
import { TECH_FX } from '../../data/techs';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { swingVisual } from './attack';
import { currentTech } from './moveset';
import { fxKey } from '../../fx/art';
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

export function castSkill(pl: Player, power: number) {
  const id = currentTech();
  const w = weaponType();
  const rf = runeFx(run.save.techs, run.save.level);
  const mf = masteryTechFx(w, currentMasteryLevel());
  const p = power * skillFx().techMult * (1 + skillFx().spinMult) * (1 + rf.dmgPct + mf.dmgPct + build().techPct);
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
      fxOf(pl.scene).groundHit(bx, by, c.radius * k, 'gold', { crack: 'earth', debris: 0xb08a5a });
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
      const fxs = fxOf(pl.scene);
      fxs.play('slash', 'blood', t.x - Math.cos(pl.facing) * 10, t.y - 5, { size: 46, rot: pl.facing - 0.35, depth: t.y + 2 });
      fxs.play('slash', 'steel', t.x - Math.cos(pl.facing) * 10, t.y - 5, { size: 40, rot: pl.facing + 0.35, flip: true, depth: t.y + 3 });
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
      fxOf(pl.scene).groundHit(pl.x, pl.y, r, i ? 'fire' : 'earth', { crack: i ? 'fire' : 'earth', debris: 0x8a7a6a });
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
  const fxs = fxOf(pl.scene);
  fxs.explode(x, y, r, 'poison', 0x9ae04a);
  for (let i = 0; i < (fxs.low ? 2 : 5); i++) {
    const a = (Math.PI * 2 * i) / 5 + Math.random();
    pl.scene.time.delayedCall(60 + i * 60, () => fxs.play('blast', 'poison', x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.5, { size: r * 0.8 }));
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
  const fxs = fxOf(pl.scene);
  fxs.play('cleave', 'fire', pl.x, pl.y - 4, { size: reach * 2.1, rot: pl.facing, ms: 340 });
  fxs.play('slash', 'gold', pl.x, pl.y - 4, { size: reach * 1.5, rot: pl.facing, flip: true });
  // 부채꼴을 따라 불길이 번져 나간다
  const n = fxs.low ? 3 : 7;
  for (let i = 0; i < n; i++) {
    const a = pl.facing + ((i / (n - 1)) * 2 - 1) * c.halfAngle * 0.85;
    const d = reach * (0.55 + (i % 2) * 0.3);
    const x = pl.x + Math.cos(a) * d;
    const y = pl.y - 6 + Math.sin(a) * d;
    pl.scene.time.delayedCall(50 + (i % 3) * 45, () => fxs.play('blast', 'fire', x, y, { size: 30 + (i % 3) * 7 }));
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
  fxOf(scene).play('thrust', 'blood', pl.x + Math.cos(pl.facing) * len * 0.6, pl.y - 4 + Math.sin(pl.facing) * len * 0.6, { size: len * 1.3, rot: pl.facing, ms: ms + 140 });
  const ev = scene.time.addEvent({
    delay: 30,
    repeat: Math.ceil(ms / 30),
    callback: () => {
      if (pl.dead || !pl.active) return;
      pl.arena.playerBlast(pl.x, pl.y - 3, c.width, { mult: c.mult * power, heavy: true, knock: 0.8, skip, tech: true, onHit });
      if (pl.skin) pl.skin.ghost(0xffb0b0);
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
    swingVisual(pl, { heavy: false, hit: true, reach: 28 * techRange() });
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
  const fxs = fxOf(scene);
  const cr = c.counterReach * techRange();
  fxs.play('spin', 'gold', pl.x, pl.y - 4, { size: cr * 2.2, rot: pl.facing });
  fxs.play('shock', 'ice', pl.x, pl.y, { size: cr * 2.2, depth: 1.8 });
  fxs.play('impact', 'gold', (pl.x + fromX) / 2, (pl.y + fromY) / 2 - 4, { size: 60 });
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
      const fxs = fxOf(scene);
      fxs.play('spin', last ? 'fire' : 'earth', pl.x, pl.y - 3, { size: r * 2.15, rot: pl.facing + i * 2, ms: c.gapMs + 90 });
      if (last) fxs.play('shock', 'earth', pl.x, pl.y, { size: r * 2.2, depth: 1.8 });
      pl.dust(4);
    });
  }
}

/** 도끼 「투척 도끼」: 갈 때 한 번, 돌아올 때 한 번 */
export function throwAxe(pl: Player, power: number) {
  const c = TECH_FX.throw;
  const range = c.range * techRange();
  aimNearest(pl, range);
  lockFor(pl, 220);
  flyAxe(pl, range, c.speed, 1.3, (x, y, skip) => pl.arena.playerBlast(x, y, c.radius, { mult: c.mult * power, heavy: true, knock: 0.6, skip, tech: true, onHit: pl.techHit }));
}

/** 도끼가 날아갔다 돌아온다. hit 은 매 순간 불리고, skip 은 갈 때 · 올 때 따로 (적마다 한 번씩) */
export function flyAxe(pl: Player, range: number, speed: number, scale: number, hit: (x: number, y: number, skip: Set<Enemy>) => void, look: { tint?: number; trail?: boolean } = {}) {
  const { tint, trail = true } = look;
  const scene = pl.scene;
  const sx = pl.x;
  const sy = pl.y - 5;
  const tx = sx + Math.cos(pl.facing) * range;
  const ty = sy + Math.sin(pl.facing) * range;
  pl.skin?.attack(200, pl.facing);
  const axe = scene.add.image(sx, sy, 'axe').setDepth(9000).setScale(scale);
  if (tint !== undefined) axe.setTint(tint);
  let trailAt = 0;
  const outSkip = new Set<Enemy>();
  const backSkip = new Set<Enemy>();
  const hitAt = (skip: Set<Enemy>) => {
    if (!axe.active || pl.dead) return;
    axe.rotation += 0.5;
    if (trail && scene.time.now > trailAt) {
      trailAt = scene.time.now + 55;
      fxOf(scene).play('spin', tint === undefined ? 'earth' : 'steel', axe.x, axe.y, { tint, size: 40, rot: axe.rotation, depth: 8999, ms: 150, alpha: 0.85 });
    }
    hit(axe.x, axe.y + 4, skip);
  };
  const outMs = (range / speed) * 1000;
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
  pl.skin?.attack(260, pl.facing);
  const ball = fxOf(scene).orb('fire', sx, sy, Math.atan2(ty - 4 - sy, tx - sx), 46);
  const dist = Math.hypot(tx - sx, ty - sy);
  scene.tweens.add({
    targets: ball,
    x: tx,
    y: ty - 4,
    duration: Math.max(120, (dist / c.speed) * 1000),
    onUpdate: () => {
      if (fxOf(scene).low) return;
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
      fxOf(scene).explode(tx, ty, r, 'fire', 0xffa040);
      fxOf(scene).crack(tx, ty, r * 1.7, 'fire', 1000);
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
  pl.skin?.attack(240, pl.facing);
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
    fxOf(scene).lightning(px, py, e.x, e.y - 4, 1.2);
    fxOf(scene).play('impact', 'arcane', e.x, e.y - 4, { size: 40 });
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
  pl.arena.playerStrike({ reach: radius, halfAngle: Math.PI, mult: PLAYER.skill.mult * power, angle: pl.facing, heavy: true, knock: skillKnock(1), tech: true, onHit: pl.techHit });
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
  const fxs = fxOf(scene);
  fxs.play('spin', 'gold', pl.x, pl.y - 3, { size: radius * 2.15, rot: pl.facing });
  fxs.play('spin', 'steel', pl.x, pl.y - 3, { size: radius * 1.5, rot: pl.facing + Math.PI, ms: 260 });
  fxs.play('shock', 'gold', pl.x, pl.y, { size: radius * 2, depth: 1.8, alpha: 0.7 });
  scene.time.delayedCall(120, () => fxs.ringBurst(pl.x, pl.y - 3, radius * 0.8, 0xfff0b0, 16));

  if (perks().skill) {
    // 검기: 여덟 갈래로 날아가는 칼바람
    const wv = PLAYER.waves;
    const x0 = pl.x;
    const y0 = pl.y - 3;
    scene.time.delayedCall(90, () => {
      if (pl.dead) return;
      pl.arena.playerBlast(x0, y0, wv.radius * (1 + fx.spinRadiusPct * 0.5), { mult: wv.mult * power, heavy: false, knock: 0.6 });
    });
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const sl = scene.add.sprite(x0, y0, fxKey('slash', 'gold'), 1).setRotation(a).setScale(0.4).setDepth(pl.y + 2);
      scene.tweens.add({ targets: sl, x: x0 + Math.cos(a) * wv.radius, y: y0 + Math.sin(a) * wv.radius, alpha: 0, duration: 300, ease: 'Cubic.easeOut', onComplete: () => sl.destroy() });
    }
  }
}

/** 지팡이 기술 「서리 장판」: 적 발밑에 얼음 장판. 여러 번 피해 + 얼림 (+ 숙련 15: 끝날 때 폭발) */
export function frostField(pl: Player, power: number) {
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
  pl.skin?.attack(300, pl.facing);
  pl.sword.setVisible(true).setScale(1.2).setRotation(-Math.PI / 2);
  scene.time.delayedCall(220, () => pl.sword.setVisible(false));
  const burst = perks().skill;
  let n = 0;
  const tick = () => {
    n++;
    fxs.play('ice', 'ice', x, y - 6, { size: radius * 1.9, depth: y + 3, flip: false });
    fxs.shards(x, y, radius * 0.9, 3);
    pl.arena.playerBlast(x, y, radius, { mult: sk.mult * power, heavy: false, knock: skillFx().pull ? -0.6 : 0, stunMs: techStun(sk.stunMs), tech: true, onHit: pl.techHit });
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
        pl.arena.playerBlast(x, y, radius * 1.2, { mult: STAFF.frostBurst * power, heavy: true, knock: 1 });
        fxs.play('shock', 'ice', x, y, { size: radius * 2.6, depth: 1.8 });
        fxs.play('ice', 'ice', x, y - 8, { size: radius * 2.6 });
        fxs.flash(x, y, 0xbfe6ff, 0.7, 2);
      }
    }
  };
  tick();
  scene.time.addEvent({ delay: sk.tickMs, repeat: sk.ticks - 2, callback: tick });
}

/** 도끼 기술 「대지 강타」: 살짝 뛰어올라 내려찍어 주변 적을 기절시킨다 (+ 숙련 15: 여진) */
export function groundSlam(pl: Player, power: number) {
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
    const strong = color === 0xffc27a;
    fxOf(scene).groundHit(pl.x, pl.y, r, strong ? 'earth' : 'fire', { crack: strong ? 'earth' : 'fire', debris: 0x8a6a4a });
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
      shock(radius, sk.mult * power, 0xffc27a);
      if (perks().skill) {
        const af = AXE.aftershock;
        scene.time.delayedCall(af.delayMs, () => {
          if (pl.dead || !pl.active) return;
          sfx('slam');
          shock(radius * af.radiusMult, sk.mult * power * af.mult, 0xff9a4a);
        });
      }
    },
  });
}
