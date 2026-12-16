import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { AXE, FEEL, PLAYER, POTION, STAFF, type ComboStep } from '../config';
import { controls, settings, vibrate } from '../input/controls';
import { run, skillFx, stats, weaponType } from '../state/game';
import { computeDamage } from '../systems/combat';
import type { Enemy } from './Enemy';

export interface StrikeSpec {
  reach: number;
  halfAngle: number;
  mult: number;
  angle: number;
  heavy: boolean;
  /** 밀쳐내기 배율 */
  knock?: number;
  /** 맞은 적 기절 시간 */
  stunMs?: number;
}

/** 범위 공격 (마법탄 폭발·서리 장판) */
export interface BlastSpec {
  mult: number;
  heavy: boolean;
  knock?: number;
  stunMs?: number;
}

/** 무기 종류별 싸우는 방식 */
function moveset() {
  if (weaponType() === 'staff') return { combo: STAFF.combo, resetMs: STAFF.comboResetMs, skill: STAFF.skill, knock: 0.5, tex: 'staff' };
  if (weaponType() === 'axe') return { combo: AXE.combo, resetMs: AXE.comboResetMs, skill: AXE.skill, knock: AXE.knockback, tex: 'axe' };
  return { combo: PLAYER.combo, resetMs: PLAYER.comboResetMs, skill: PLAYER.skill, knock: 1, tex: 'sword' };
}

/** HUD 기술 버튼 이름 */
export function currentSkillName() {
  return moveset().skill.name;
}

/** 플레이어가 지도 장면(WorldScene)에 요청하는 것들 */
export interface ArenaApi {
  nearestEnemy(x: number, y: number, range: number): Enemy | null;
  playerStrike(spec: StrikeSpec): number;
  /** (x, y) 둘레 radius 안의 적에게 피해. only 가 있으면 그 적만 */
  playerBlast(x: number, y: number, radius: number, spec: BlastSpec, only?: Enemy): number;
  solidAt(x: number, y: number): boolean;
  onPlayerHurt(amount: number): void;
  onPlayerDead(): void;
  onPlayerHealed(amount: number): void;
}

type PlayerState = 'normal' | 'dodge' | 'knock' | 'dead';

export class Player extends Phaser.Physics.Arcade.Sprite {
  facing = 0;
  private potionReadyAt = 0;
  private pstate: PlayerState = 'normal';
  private comboIndex = 0;
  private nextAttackAt = 0;
  private lastAttackAt = -99999;
  private attackLockUntil = 0;
  private lungeUntil = 0;
  private lungeVec = { x: 0, y: 0 };
  private dodgeUntil = 0;
  private dodgeReadyAt = 0;
  private dodgeDir = { x: 1, y: 0 };
  private skillReadyAt = 0;
  private skillCooldown: number = PLAYER.skill.cooldown;
  private invulnUntil = 0;
  private knockUntil = 0;
  private knockVec = { x: 0, y: 0 };
  private swingFlip = false;
  private readonly sword: Phaser.GameObjects.Image;
  private readonly shadowImg: Phaser.GameObjects.Image;
  private bobPhase = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly arena: ArenaApi) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(PLAYER.radius, 8 - PLAYER.radius, 14 - PLAYER.radius * 2);
    body.setCollideWorldBounds(true);
    this.setOrigin(0.5, 0.75);

    this.shadowImg = scene.add.image(x, y, 'shadow').setDepth(1);
    this.sword = scene.add.image(x, y, 'sword').setOrigin(0.1, 0.5).setVisible(false);
  }

  /** 체력은 게임 상태(run.hp)에 둔다: 지도를 옮겨도 유지 */
  get hp() {
    return run.hp;
  }
  set hp(v: number) {
    run.hp = Math.max(0, Math.min(stats().maxHp, Math.round(v)));
  }

  get dead() {
    return this.pstate === 'dead';
  }
  get invulnerable() {
    return this.pstate === 'dodge' || this.scene.time.now < this.invulnUntil;
  }
  /** HUD 쿨타임 표시용 (0 = 사용 가능, 1 = 방금 씀) */
  get dodgeCooldownRatio() {
    const total = PLAYER.dodge.duration + PLAYER.dodge.cooldown;
    return Phaser.Math.Clamp((this.dodgeReadyAt - this.scene.time.now) / total, 0, 1);
  }
  get skillCooldownRatio() {
    return Phaser.Math.Clamp((this.skillReadyAt - this.scene.time.now) / this.skillCooldown, 0, 1);
  }

  tick(time: number, delta: number) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.pstate === 'dead') {
      body.setVelocity(0, 0);
      return;
    }

    // ---- 버튼 입력 ----
    if (controls.dodgeQueued) {
      controls.dodgeQueued = false;
      if (time >= this.dodgeReadyAt && this.pstate === 'normal') this.startDodge(time);
    }
    if (controls.skillQueued) {
      controls.skillQueued = false;
      if (time >= this.skillReadyAt && this.pstate === 'normal') this.useSkill(time);
    }
    if (controls.potionQueued) {
      controls.potionQueued = false;
      this.drinkPotion(time);
    }

    const mx = controls.moveX;
    const my = controls.moveY;
    const moving = mx !== 0 || my !== 0;

    if (this.pstate === 'dodge') {
      body.setVelocity(this.dodgeDir.x * PLAYER.dodge.speed, this.dodgeDir.y * PLAYER.dodge.speed);
      if (time >= this.dodgeUntil) this.endDodge();
    } else if (this.pstate === 'knock') {
      body.setVelocity(this.knockVec.x, this.knockVec.y);
      if (time >= this.knockUntil) this.pstate = 'normal';
    } else {
      // ---- 공격 ----
      const ms = moveset();
      if (this.sword.texture.key !== ms.tex) this.sword.setTexture(ms.tex);
      this.comboIndex %= ms.combo.length;
      const reachNow = ms.combo[this.comboIndex].reach;
      const target = this.arena.nearestEnemy(this.x, this.y, ms.tex === 'staff' ? STAFF.autoAimRange : PLAYER.autoAimRange);
      const autoWants = settings.autoAttack && target !== null && Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y) <= reachNow + 6;
      if (time - this.lastAttackAt > ms.resetMs) this.comboIndex = 0;
      if ((controls.attackHeld || controls.attackKey || autoWants) && time >= this.nextAttackAt) this.attack(time, target);

      // ---- 이동 ----
      const attacking = time < this.attackLockUntil;
      const speed = PLAYER.speed * stats().moveSpeed * (attacking ? PLAYER.attackMoveFactor : 1);
      let vx = mx * speed;
      let vy = my * speed;
      if (time < this.lungeUntil) {
        vx += this.lungeVec.x;
        vy += this.lungeVec.y;
      }
      body.setVelocity(vx, vy);
      if (!attacking && moving) this.facing = Math.atan2(my, mx);
    }

    // ---- 보이는 모습 ----
    this.setFlipX(Math.cos(this.facing) < 0);
    if (moving && this.pstate === 'normal') {
      this.bobPhase += delta * 0.02;
      this.setScale(1, 1 + Math.sin(this.bobPhase) * 0.06);
    } else if (this.pstate !== 'dodge') {
      this.setScale(1, 1);
    }
    this.setDepth(this.y);
    this.shadowImg.setPosition(this.x, this.y + 1);
    this.sword.setPosition(this.x, this.y - 5).setDepth(this.y + 0.5);
  }

  private attack(time: number, target: Enemy | null) {
    if (target) this.facing = Math.atan2(target.y - this.y, target.x - this.x);
    const ms = moveset();
    const step: ComboStep = ms.combo[this.comboIndex % ms.combo.length];
    if (ms.tex === 'staff') {
      this.castBolt(step, target);
      const interval = step.interval / stats().attackSpeed;
      this.nextAttackAt = time + interval;
      this.attackLockUntil = time + interval * 0.5;
      this.lastAttackAt = time;
      this.comboIndex = (this.comboIndex + 1) % ms.combo.length;
      return;
    }

    const hits = this.arena.playerStrike({
      reach: step.reach,
      halfAngle: step.halfAngle,
      mult: step.mult + (step.heavy ? skillFx().finisherMult : 0),
      angle: this.facing,
      heavy: step.heavy,
      knock: ms.knock,
    });

    // 맞힐 적이 멀면 앞으로 조금 내딛는다
    const lungeTime = 70;
    this.lungeVec = {
      x: (Math.cos(this.facing) * step.lunge * 1000) / lungeTime,
      y: (Math.sin(this.facing) * step.lunge * 1000) / lungeTime,
    };
    this.lungeUntil = time + lungeTime;

    this.swingVisual(step.heavy, hits > 0, ms.tex === 'axe');
    sfx(step.heavy || ms.tex === 'axe' ? 'heavy' : 'swing');
    const interval = step.interval / stats().attackSpeed;
    this.nextAttackAt = time + interval;
    this.attackLockUntil = time + interval * 0.7;
    this.lastAttackAt = time;
    this.comboIndex = (this.comboIndex + 1) % ms.combo.length;
  }

  private swingVisual(heavy: boolean, hit: boolean, axe = false) {
    const scene = this.scene;
    const arc = (heavy ? 1.6 : 1.1) * (axe ? 1.15 : 1);
    this.swingFlip = !this.swingFlip;
    const from = this.facing + (this.swingFlip ? -arc : arc);
    const to = this.facing + (this.swingFlip ? arc : -arc);
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setRotation(from).setScale(heavy ? 1.25 : 1);
    scene.tweens.add({
      targets: this.sword,
      rotation: to,
      duration: (heavy ? 150 : 100) * (axe ? 1.4 : 1),
      ease: 'Cubic.easeOut',
      onComplete: () => this.sword.setVisible(false),
    });

    const off = 10;
    const slash = scene.add
      .image(this.x + Math.cos(this.facing) * off, this.y - 4 + Math.sin(this.facing) * off, 'slash')
      .setRotation(this.facing)
      .setScale((heavy ? 0.95 : 0.7) * (axe ? 1.2 : 1), (heavy ? 0.95 : 0.7) * (axe ? 1.2 : 1) * (this.swingFlip ? 1 : -1))
      .setDepth(this.y + 1)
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
  private castBolt(step: ComboStep, target: Enemy | null) {
    const scene = this.scene;
    const heavy = step.heavy;
    const ang = this.facing;
    const sx = this.x + Math.cos(ang) * 6;
    const sy = this.y - 6 + Math.sin(ang) * 6;
    const range = step.reach + (target ? 10 : 0);
    const mult = step.mult + (heavy ? skillFx().finisherMult : 0);
    const bolt = scene.add.image(sx, sy, heavy ? 'bolt-big' : 'bolt').setRotation(ang).setDepth(9000);
    sfx('bolt');
    // 지팡이 들어 올리기
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1).setRotation(ang - 0.5);
    scene.tweens.add({ targets: this.sword, rotation: ang, duration: 120, onComplete: () => this.sword.setVisible(false) });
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
      if (heavy) {
        sfx('blast');
        this.arena.playerBlast(bx, by + 4, STAFF.bolt.blastRadius, { mult, heavy: true, knock: 0.7 });
        const ring = scene.add.circle(bx, by + 2, 4).setStrokeStyle(3, 0x9fd3ff, 1).setDepth(9001);
        scene.tweens.add({ targets: ring, radius: STAFF.bolt.blastRadius, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
      } else if (hitEnemy) {
        this.arena.playerBlast(bx, by, 99, { mult, heavy: false, knock: 0.5 }, hitEnemy);
      }
      for (let i = 0; i < (heavy ? 8 : 4); i++) {
        const a = Math.random() * Math.PI * 2;
        const p = scene.add.image(bx, by, 'px').setTint(i % 2 ? 0xbfe6ff : 0x6aa8ff).setDepth(9001);
        scene.tweens.add({ targets: p, x: bx + Math.cos(a) * 8, y: by + Math.sin(a) * 6, alpha: 0, duration: 220, onComplete: () => p.destroy() });
      }
    };
    const step2 = (_t: number, delta: number) => {
      if (!bolt.active || this.dead) {
        // 지도를 옮겨 탄이 사라졌으면 조용히 정리
        done = true;
        scene.events.off('update', step2);
        if (bolt.active) bolt.destroy();
        return;
      }
      const d = (speed * delta) / 1000;
      bolt.x += Math.cos(ang) * d;
      bolt.y += Math.sin(ang) * d;
      travelled += d;
      const e = this.arena.nearestEnemy(bolt.x, bolt.y + 4, STAFF.bolt.hitRadius + 6);
      if (e) return finish(e);
      if (travelled >= range || this.arena.solidAt(bolt.x, bolt.y + 4)) finish(null);
    };
    scene.events.on('update', step2);
  }

  /** 지팡이 기술 「서리 장판」: 적 발밑에 얼음 장판. 여러 번 피해 + 얼림 */
  private frostField(time: number) {
    const fx = skillFx();
    const sk = STAFF.skill;
    const radius = sk.radius * (1 + fx.spinRadiusPct);
    this.skillCooldown = Math.max(1500, sk.cooldown - fx.spinCdMs);
    this.skillReadyAt = time + this.skillCooldown;
    this.attackLockUntil = time + 250;
    this.nextAttackAt = time + 260;
    const target = this.arena.nearestEnemy(this.x, this.y, sk.range);
    const x = target ? target.x : this.x + Math.cos(this.facing) * 40;
    const y = target ? target.y : this.y + Math.sin(this.facing) * 40;
    const scene = this.scene;
    const field = scene.add.image(x, y, 'frost').setDepth(1.7).setAlpha(0).setScale((radius * 2) / 64);
    scene.tweens.add({ targets: field, alpha: 0.85, duration: 150 });
    this.sword.setVisible(true).setScale(1.2).setRotation(-Math.PI / 2);
    scene.time.delayedCall(220, () => this.sword.setVisible(false));
    let n = 0;
    const tick = () => {
      n++;
      this.arena.playerBlast(x, y, radius, { mult: sk.mult + fx.spinMult * 0.25, heavy: false, knock: 0, stunMs: sk.stunMs });
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * radius;
        const p = scene.add.image(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 'px').setTint(0xe6f6ff).setDepth(2);
        scene.tweens.add({ targets: p, y: p.y - 8, alpha: 0, duration: 400, onComplete: () => p.destroy() });
      }
      if (n >= sk.ticks) scene.tweens.add({ targets: field, alpha: 0, duration: 300, onComplete: () => field.destroy() });
    };
    tick();
    scene.time.addEvent({ delay: sk.tickMs, repeat: sk.ticks - 2, callback: tick });
  }

  private useSkill(time: number) {
    sfx(weaponType() === 'staff' ? 'frost' : weaponType() === 'axe' ? 'slam' : 'spin');
    if (weaponType() === 'staff') {
      this.frostField(time);
      return;
    }
    if (weaponType() === 'axe') {
      this.groundSlam(time);
      return;
    }
    const fx = skillFx();
    const radius = PLAYER.skill.radius * (1 + fx.spinRadiusPct);
    this.skillCooldown = Math.max(1000, PLAYER.skill.cooldown - fx.spinCdMs);
    this.skillReadyAt = time + this.skillCooldown;
    this.arena.playerStrike({ reach: radius, halfAngle: Math.PI, mult: PLAYER.skill.mult + fx.spinMult, angle: this.facing, heavy: true });
    this.attackLockUntil = time + 280;
    this.nextAttackAt = time + 300;

    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.5).setRotation(this.facing);
    scene.tweens.add({
      targets: this.sword,
      rotation: this.facing + Math.PI * 2,
      duration: 260,
      ease: 'Sine.easeOut',
      onComplete: () => this.sword.setVisible(false),
    });
    const ring = scene.add.circle(this.x, this.y - 3, 6).setStrokeStyle(3, 0xfff3c4, 1).setDepth(this.y + 1);
    scene.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  /** 도끼 기술 「대지 강타」: 살짝 뛰어올라 내려찍어 주변 적을 기절시킨다 */
  private groundSlam(time: number) {
    const fx = skillFx();
    const sk = AXE.skill;
    const radius = sk.radius * (1 + fx.spinRadiusPct);
    this.skillCooldown = Math.max(1200, sk.cooldown - fx.spinCdMs);
    this.skillReadyAt = time + this.skillCooldown;
    this.attackLockUntil = time + 420;
    this.nextAttackAt = time + 440;
    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.5).setRotation(-Math.PI / 2 + (Math.cos(this.facing) < 0 ? -0.6 : 0.6));
    scene.tweens.add({ targets: this, scaleY: 1.2, duration: 110, yoyo: true });
    scene.tweens.add({
      targets: this.sword,
      rotation: Math.cos(this.facing) < 0 ? Math.PI * 0.9 : Math.PI * 0.1,
      duration: 170,
      delay: 110,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.sword.setVisible(false);
        if (this.dead) return;
        this.arena.playerStrike({ reach: radius, halfAngle: Math.PI, mult: sk.mult + fx.spinMult, angle: this.facing, heavy: true, knock: 0.6, stunMs: sk.stunMs });
        scene.cameras.main.shake(160, 0.01);
        const ring = scene.add.circle(this.x, this.y, 6).setStrokeStyle(4, 0xffc27a, 1).setDepth(this.y + 1);
        scene.tweens.add({ targets: ring, radius, alpha: 0, duration: 320, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        const crack = scene.add.circle(this.x, this.y, radius * 0.6, 0x6b4a2a, 0.35).setDepth(1.6);
        scene.tweens.add({ targets: crack, alpha: 0, duration: 600, onComplete: () => crack.destroy() });
        this.dust(10);
      },
    });
  }

  private startDodge(time: number) {
    sfx('dodge');
    const mx = controls.moveX;
    const my = controls.moveY;
    const len = Math.hypot(mx, my);
    this.dodgeDir = len > 0 ? { x: mx / len, y: my / len } : { x: Math.cos(this.facing), y: Math.sin(this.facing) };
    this.facing = Math.atan2(this.dodgeDir.y, this.dodgeDir.x);
    this.pstate = 'dodge';
    this.dodgeUntil = time + PLAYER.dodge.duration;
    this.dodgeReadyAt = time + PLAYER.dodge.duration + PLAYER.dodge.cooldown;
    this.attackLockUntil = 0;
    this.comboIndex = 0;
    this.setAlpha(0.65);
    this.scene.tweens.add({
      targets: this,
      angle: this.dodgeDir.x >= 0 ? 360 : -360,
      duration: PLAYER.dodge.duration,
      onComplete: () => this.setAngle(0),
    });
    this.dust(3);
  }

  private endDodge() {
    this.pstate = 'normal';
    this.setAlpha(1);
  }

  private dust(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-4, 4), this.y, 'px').setTint(0xd8cfb5).setDepth(2);
      this.scene.tweens.add({
        targets: p,
        y: p.y - Phaser.Math.Between(3, 7),
        alpha: 0,
        duration: 300,
        onComplete: () => p.destroy(),
      });
    }
  }

  /** 물약: 최대 체력의 일부 회복 */
  private drinkPotion(time: number) {
    if (this.dead || time < this.potionReadyAt || run.save.potions <= 0 || this.hp >= stats().maxHp) return;
    run.save.potions--;
    sfx('potion');
    this.potionReadyAt = time + POTION.cooldownMs;
    const before = this.hp;
    this.hp += stats().maxHp * POTION.healRatio;
    this.arena.onPlayerHealed(this.hp - before);
    for (let i = 0; i < 6; i++) {
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-5, 5), this.y - Phaser.Math.Between(0, 8), 'px').setTint(0x7dff9a).setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - 12, alpha: 0, duration: 500, delay: i * 40, onComplete: () => p.destroy() });
    }
  }

  /** 회복 (레벨 업 등) */
  healFull() {
    this.hp = stats().maxHp;
  }

  /** 적에게 맞음. atk = 적 공격력 (내 방어력으로 줄인다). 무적이면 false */
  hurt(atk: number, fromX: number, fromY: number): boolean {
    if (this.dead || this.invulnerable) return false;
    const time = this.scene.time.now;
    const amount = computeDamage(atk, 1, stats().def, false, Math.random());
    this.hp = this.hp - amount;
    this.invulnUntil = time + PLAYER.hurtInvulnMs;
    const ang = Math.atan2(this.y - fromY, this.x - fromX);
    this.knockVec = { x: Math.cos(ang) * PLAYER.hurtKnockback, y: Math.sin(ang) * PLAYER.hurtKnockback };
    this.knockUntil = time + 120;
    this.pstate = 'knock';
    this.attackLockUntil = 0;

    sfx('hurt');
    this.setTintFill(0xff4040);
    this.scene.time.delayedCall(90, () => this.clearTint());
    this.scene.tweens.add({ targets: this, alpha: 0.4, yoyo: true, repeat: 3, duration: 80, onComplete: () => this.setAlpha(1) });
    this.scene.cameras.main.shake(FEEL.shakeHurt.ms, FEEL.shakeHurt.intensity);
    vibrate(FEEL.vibrateHurtMs);
    this.arena.onPlayerHurt(amount);

    if (this.hp <= 0) {
      this.pstate = 'dead';
      this.setTint(0x777777).setAngle(90);
      this.sword.setVisible(false);
      this.arena.onPlayerDead();
    }
    return true;
  }

  destroy(fromScene?: boolean) {
    this.sword?.destroy();
    this.shadowImg?.destroy();
    super.destroy(fromScene);
  }
}
