/**
 * 초원 · 어디서나: 슬라임, 고블린, 황금 슬라임, 보물 고블린, 박쥐
 */
import Phaser from 'phaser';
import { BAT, GOBLIN, GOLD_SLIME, HORN, LANCER, TREASURE_GOB, SLIME, type EnemyStats } from '../../config';
import { inSector } from '../../systems/combat';
import type { Player } from '../Player';
import { Enemy, type EnemyHost } from '../Enemy';

type SlimeState = 'hop' | 'rest' | 'telegraph' | 'leap' | 'recover';

/** 슬라임: 통통 튀며 다가오다가, 바닥 예고 후 점프 박치기 */
export class Slime extends Enemy {
  readonly kind = 'slime';
  private s: SlimeState = 'rest';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private target = { x: 0, y: 0 };
  private leapFrom = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = SLIME.stats) {
    super(scene, x, y, 'slime', stats, host);
    this.attackReadyAt = scene.time.now + 800;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'rest':
      case 'hop': {
        if (d <= SLIME.attackRange * this.size && time >= this.attackReadyAt && !player.dead) {
          this.s = 'telegraph';
          this.stateUntil = time + SLIME.telegraphMs;
          this.target = { x: player.x, y: player.y };
          this.halt();
          this.skin?.attack(SLIME.telegraphMs + SLIME.leapMs, Math.atan2(player.y - this.y, player.x - this.x));
          break;
        }
        if (time >= this.stateUntil) {
          if (this.s === 'rest') {
            this.s = 'hop';
            this.stateUntil = time + SLIME.hopMs;
            this.scene.tweens.add({ targets: this, scaleY: 1.2 * this.size, scaleX: 0.85 * this.size, yoyo: true, duration: SLIME.hopMs / 2 });
          } else {
            this.s = 'rest';
            this.stateUntil = time + SLIME.restMs;
          }
        }
        if (this.s === 'hop' && !player.dead) this.moveToward(player.x, player.y, this.stats.speed * 2);
        else this.halt();
        break;
      }
      case 'telegraph': {
        const progress = 1 - (this.stateUntil - time) / SLIME.telegraphMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, SLIME.hitRadius * this.size, progress);
        this.setScale((1 + Math.sin(time * 0.05) * 0.06) * this.size, (1 - progress * 0.25) * this.size); // 움츠리기
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'leap';
          this.stateUntil = time + SLIME.leapMs;
          this.leapFrom = { x: this.x, y: this.y };
          const vx = ((this.target.x - this.x) * 1000) / SLIME.leapMs;
          const vy = ((this.target.y - this.y) * 1000) / SLIME.leapMs;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(vx, vy);
          this.setScale(0.9 * this.size, 1.25 * this.size);
        }
        break;
      }
      case 'leap': {
        const progress = 1 - (this.stateUntil - time) / SLIME.leapMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, SLIME.hitRadius * this.size, 1);
        // 공중에 뜬 느낌: 그림만 위로
        this.setOrigin(0.5, 0.8 + Math.sin(progress * Math.PI) * 0.9);
        if (time >= this.stateUntil) {
          this.setOrigin(0.5, 0.8).setScale(1.25 * this.size, 0.8 * this.size);
          this.scene.tweens.add({ targets: this, scaleX: this.size, scaleY: this.size, duration: 200 });
          this.halt();
          this.telegraph.clear();
          const hitD = Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y);
          if (hitD <= SLIME.hitRadius * this.size + 4) player.hurt(this.stats.atk, this.leapFrom.x, this.leapFrom.y);
          this.s = 'recover';
          this.stateUntil = time + SLIME.recoverMs;
          this.attackReadyAt = time + SLIME.cooldownMs;
        }
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.s = 'rest';
        break;
    }
  }

  protected interrupt() {
    this.setOrigin(0.5, 0.8).setScale(this.size);
    this.s = 'recover';
    this.stateUntil = this.scene.time.now;
    this.attackReadyAt = Math.max(this.attackReadyAt, this.scene.time.now + 600);
  }

  protected onHurt() {
    // 점프 중에 맞으면 그림 위치를 원래대로
    if (this.s === 'leap') {
      this.setOrigin(0.5, 0.8);
      this.telegraph.clear();
      this.s = 'recover';
      this.stateUntil = this.scene.time.now + SLIME.recoverMs;
      this.attackReadyAt = this.scene.time.now + SLIME.cooldownMs;
    }
  }
}

type GoblinState = 'chase' | 'windup' | 'recover';

/** 고블린: 쫓아와서 칼을 치켜들고(부채꼴 예고) 베기 */
export class Goblin extends Enemy {
  readonly kind = 'goblin';
  private s: GoblinState = 'chase';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private strafe = Math.random() < 0.5 ? 1 : -1;
  /** 칼을 휘두르는 중이 아님 */
  protected get idle() {
    return this.s === 'chase';
  }

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = GOBLIN.stats) {
    super(scene, x, y, 'goblin', stats, host);
    this.attackReadyAt = scene.time.now + 600;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'chase': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= GOBLIN.attackRange && time >= this.attackReadyAt) {
          this.s = 'windup';
          this.stateUntil = time + GOBLIN.windupMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.halt();
          // 칼을 뒤로 뺐다가, 예고가 끝나는 순간 휘두른다
          this.skin?.attack(GOBLIN.windupMs * 1.7, this.aim);
          break;
        }
        if (d > GOBLIN.attackRange - 4) {
          // 정면으로만 오지 않고 살짝 비스듬히 접근
          const ang = Math.atan2(player.y - this.y, player.x - this.x) + this.strafe * 0.35;
          const body = this.body as Phaser.Physics.Arcade.Body;
          body.setVelocity(Math.cos(ang) * this.stats.speed, Math.sin(ang) * this.stats.speed);
          this.setFlipX(player.x < this.x);
        } else {
          this.halt();
        }
        break;
      }
      case 'windup': {
        const progress = 1 - (this.stateUntil - time) / GOBLIN.windupMs;
        this.drawSectorTelegraph(this.aim, GOBLIN.reach, GOBLIN.halfAngle, progress);
        this.setFlipX(Math.cos(this.aim) < 0);
        this.setAngle((Math.cos(this.aim) < 0 ? 1 : -1) * progress * 12); // 몸을 뒤로 젖힘
        this.halt();
        if (time >= this.stateUntil) this.strike(time, player);
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'chase';
          this.strafe = Math.random() < 0.5 ? 1 : -1;
        }
        break;
    }
  }

  protected interrupt() {
    this.s = 'chase';
    this.attackReadyAt = Math.max(this.attackReadyAt, this.scene.time.now + 500);
  }

  private strike(time: number, player: Player) {
    this.telegraph.clear();
    this.setAngle(0);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(Math.cos(this.aim) * GOBLIN.lunge * 12, Math.sin(this.aim) * GOBLIN.lunge * 12);
    this.scene.time.delayedCall(80, () => this.alive && this.halt());
    if (inSector(this, this.aim, player, GOBLIN.reach, GOBLIN.halfAngle, 5)) {
      player.hurt(this.stats.atk, this.x, this.y);
    }
    const fx = this.scene.add
      .image(this.x + Math.cos(this.aim) * 10, this.y - 3 + Math.sin(this.aim) * 10, 'enemy-slash')
      .setRotation(this.aim)
      .setScale(0.75)
      .setDepth(this.y + 1);
    this.scene.tweens.add({ targets: fx, alpha: 0, duration: 180, onComplete: () => fx.destroy() });
    this.s = 'recover';
    this.stateUntil = time + GOBLIN.recoverMs;
    this.attackReadyAt = time + GOBLIN.recoverMs + GOBLIN.cooldownMs;
  }
}

/** 고블린 돌격병: 거리가 벌어지면 직선 예고 뒤 곧장 달려든다. 붙으면 보통 고블린처럼 벤다 */
export class GoblinLancer extends Goblin {
  private c: 'none' | 'aim' | 'dash' | 'rest' = 'none';
  private until = 0;
  private readyAt = 0;
  private dir = 0;
  private struck = false;

  protected think(time: number, delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    if (this.c === 'none') {
      if (this.idle && !player.dead && time >= this.readyAt && d > 38 && d < LANCER.range) {
        this.c = 'aim';
        this.until = time + LANCER.aimMs;
        this.dir = Math.atan2(player.y - this.y, player.x - this.x);
        this.skin?.face(this.dir);
        this.halt();
      } else super.think(time, delta, player);
      return;
    }
    if (this.c === 'aim') {
      this.halt();
      this.drawLineTelegraph(this.dir, (LANCER.speed * LANCER.dashMs) / 1000 + 8, 12, 1 - (this.until - time) / LANCER.aimMs);
      if (time < this.until) return;
      this.telegraph.clear();
      this.c = 'dash';
      this.struck = false;
      this.until = time + LANCER.dashMs;
      this.skin?.attack(LANCER.dashMs * 1.5, this.dir);
    } else if (this.c === 'dash') {
      body.setVelocity(Math.cos(this.dir) * LANCER.speed, Math.sin(this.dir) * LANCER.speed);
      if (!this.struck && d <= this.radius + 8) {
        this.struck = true;
        player.hurt(this.stats.atk, this.x - Math.cos(this.dir) * 8, this.y - Math.sin(this.dir) * 8);
      }
      if (time < this.until && body.blocked.none) return;
      this.halt();
      this.c = 'rest';
      this.until = time + LANCER.restMs;
    } else {
      this.halt();
      if (time < this.until) return;
      this.c = 'none';
      this.readyAt = time + LANCER.cooldownMs;
    }
  }

  protected interrupt() {
    super.interrupt();
    this.c = 'none';
    this.readyAt = Math.max(this.readyAt, this.scene.time.now + 900);
  }
}

/** 고블린 나팔수: 알아채고 잠시 뒤 나팔을 불어 둘레의 동료를 모두 깨운다. 그 전에 쓰러뜨리면 막을 수 있다 */
export class GoblinHorn extends Goblin {
  private blown = false;

  notice() {
    const first = !this.aggro && this.alive;
    super.notice();
    if (!first || this.blown) return;
    this.blown = true;
    this.skin?.attack(HORN.windupMs, 0);
    this.scene.time.delayedCall(HORN.windupMs, () => {
      if (!this.alive || !this.active || !this.aggro) return;
      const ring = this.scene.add.circle(this.x, this.y - 6, 8).setStrokeStyle(2, 0xffe06a, 0.9).setDepth(this.y + 3);
      this.scene.tweens.add({ targets: ring, radius: HORN.range, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
      this.host.rally?.(this.x, this.y, HORN.range);
    });
  }
}

/** 황금 슬라임: 공격하지 않고 도망만 다닌다. 시간이 지나면 사라진다 */
export class GoldSlime extends Enemy {
  readonly kind = 'goldslime';
  /** 플레이어를 알아챈 뒤부터 시간이 흐른다 */
  private vanishAt = Number.POSITIVE_INFINITY;
  private nextSparkle = 0;
  private turn = Math.random() < 0.5 ? 1 : -1;
  onEscape?: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = GOLD_SLIME.stats) {
    super(scene, x, y, 'goldslime', stats, host);
    this.aggroRange = 90;
    this.showHpBar = true;
  }

  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    if (time >= this.nextSparkle) {
      this.nextSparkle = time + 160;
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-6, 6), this.y - Phaser.Math.Between(2, 12), 'px').setTint(0xfff3a0).setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - 6, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
    if (this.aggro && !Number.isFinite(this.vanishAt)) this.vanishAt = time + GOLD_SLIME.lifeMs;
    if (time >= this.vanishAt) {
      this.escape();
      return;
    }
    super.tick(time, delta, player);
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const away = Math.atan2(this.y - player.y, this.x - player.x) + Math.sin(time * 0.003) * 0.6;
    const ang = body.blocked.none ? away : away + this.turn * (Math.PI / 2);
    if (!body.blocked.none && Math.random() < 0.02) this.turn *= -1;
    body.setVelocity(Math.cos(ang) * this.stats.speed, Math.sin(ang) * this.stats.speed);
    this.setFlipX(Math.cos(ang) < 0);
    this.setScale(1, 1 + Math.sin(time * 0.03) * 0.08);
  }

  /** 도망침: 쓰러진 것으로 치지 않는다 */
  private escape() {
    this.alive = false;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.onEscape?.();
    this.scene.tweens.add({ targets: this, alpha: 0, y: this.y - 10, duration: 400, onComplete: () => this.destroy() });
  }
}

/** 보물 고블린: 자루를 메고 도망친다. 때릴 때마다 금화가 떨어지고, 잡으면 큰 보상. 시간이 지나면 문을 열고 사라진다 */
export class TreasureGoblin extends Enemy {
  readonly kind = 'treasure';
  private vanishAt = Number.POSITIVE_INFINITY;
  private nextSparkle = 0;
  private turn = Math.random() < 0.5 ? 1 : -1;
  onEscape?: () => void;
  /** 맞을 때마다 (금화 떨어뜨리기) */
  onStruck?: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = TREASURE_GOB.stats) {
    super(scene, x, y, 'treasuregob', stats, host);
    this.aggroRange = 100;
    this.setTitle('보물 고블린', '#ffd54a');
  }

  /** 남은 시간 (0~1). 알아채기 전엔 1 */
  get timeLeft() {
    if (!Number.isFinite(this.vanishAt)) return 1;
    return Phaser.Math.Clamp((this.vanishAt - this.scene.time.now) / TREASURE_GOB.lifeMs, 0, 1);
  }

  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    if (time >= this.nextSparkle) {
      this.nextSparkle = time + 140;
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-5, 5), this.y - Phaser.Math.Between(2, 12), 'px').setTint(0xffd54a).setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - 6, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
    if (this.aggro && !Number.isFinite(this.vanishAt)) this.vanishAt = time + TREASURE_GOB.lifeMs;
    if (time >= this.vanishAt) {
      this.escape();
      return;
    }
    super.tick(time, delta, player);
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    // 멀어지면 숨을 고른다 (따라잡을 기회)
    const speed = this.stats.speed * (d > 120 ? 0.45 : 1);
    const away = Math.atan2(this.y - player.y, this.x - player.x) + Math.sin(time * 0.004) * 0.8;
    const ang = body.blocked.none ? away : away + this.turn * (Math.PI / 2);
    if (!body.blocked.none && Math.random() < 0.03) this.turn *= -1;
    body.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    this.setFlipX(Math.cos(ang) < 0);
  }

  protected onHurt() {
    this.onStruck?.();
  }

  private escape() {
    this.alive = false;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.onEscape?.();
    const portal = this.scene.add.ellipse(this.x, this.y + 2, 4, 2, 0xffd54a, 0.8).setDepth(1.5);
    this.scene.tweens.add({ targets: portal, width: 20, height: 9, duration: 250, yoyo: true, hold: 250, onComplete: () => portal.destroy() });
    this.scene.tweens.add({ targets: this, alpha: 0, scaleY: 0.2, duration: 400, delay: 200, onComplete: () => this.destroy() });
  }
}

type BatState = 'fly' | 'aim' | 'dash' | 'recover';

/** 박쥐: 흔들흔들 날아오다가 직선 예고 후 빠르게 돌진 */
export class Bat extends Enemy {
  readonly kind = 'bat';
  private s: BatState = 'fly';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private hit = false;
  private wobble = Math.random() * 10;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = BAT.stats) {
    super(scene, x, y, 'bat', stats, host);
    this.attackReadyAt = scene.time.now + 900;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    // 날갯짓: 그림만 위아래로
    this.setOrigin(0.5, 0.9 + Math.sin(time * 0.012 + this.wobble) * 0.12);
    switch (this.s) {
      case 'fly': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= BAT.attackRange && time >= this.attackReadyAt) {
          this.s = 'aim';
          this.stateUntil = time + BAT.aimMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.skin?.face(this.aim);
          this.halt();
          break;
        }
        const ang = Math.atan2(player.y - this.y, player.x - this.x) + Math.sin(time * 0.004 + this.wobble) * 0.9;
        const sp = d < 30 ? -this.stats.speed * 0.5 : this.stats.speed;
        body.setVelocity(Math.cos(ang) * sp, Math.sin(ang) * sp);
        this.setFlipX(player.x < this.x);
        break;
      }
      case 'aim': {
        const progress = 1 - (this.stateUntil - time) / BAT.aimMs;
        const len = (BAT.dashSpeed * BAT.dashMs) / 1000 + 8;
        this.drawLineTelegraph(this.aim, len, BAT.dashWidth, progress);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.s = 'dash';
          this.hit = false;
          this.stateUntil = time + BAT.dashMs;
          this.skin?.attack(BAT.dashMs * 2, this.aim);
        }
        break;
      }
      case 'dash':
        body.setVelocity(Math.cos(this.aim) * BAT.dashSpeed, Math.sin(this.aim) * BAT.dashSpeed);
        if (!this.hit && d <= this.radius + 7) {
          this.hit = true;
          player.hurt(this.stats.atk, this.x - Math.cos(this.aim) * 8, this.y - Math.sin(this.aim) * 8);
        }
        if (time >= this.stateUntil || !body.blocked.none) {
          this.halt();
          this.s = 'recover';
          this.stateUntil = time + BAT.recoverMs;
          this.attackReadyAt = time + BAT.recoverMs + BAT.cooldownMs;
        }
        break;
      case 'recover':
        body.velocity.scale(0.8);
        if (time >= this.stateUntil) this.s = 'fly';
        break;
    }
  }

  protected interrupt() {
    this.s = 'recover';
    this.stateUntil = this.scene.time.now;
  }

  protected onHurt() {
    if (this.s === 'aim') {
      this.telegraph.clear();
      this.s = 'recover';
      this.stateUntil = this.scene.time.now + BAT.recoverMs;
      this.attackReadyAt = this.scene.time.now + BAT.recoverMs + BAT.cooldownMs;
    }
  }
}
