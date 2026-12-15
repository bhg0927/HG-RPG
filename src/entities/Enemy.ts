import Phaser from 'phaser';
import { BAT, ENEMY_AI, FEEL, GOBLIN, SLIME, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import type { Player } from './Player';

/** 적이 전투 장면에 알리는 것들 */
export interface EnemyHost {
  onEnemyDamaged(enemy: Enemy, amount: number, crit: boolean): void;
  onEnemyKilled(enemy: Enemy): void;
}

/**
 * 적 공통: 체력, 맞았을 때 반응(번쩍임·밀려남), 바닥 예고 그리기, 죽는 연출.
 * 행동은 Slime / Goblin 이 think()에서 정한다.
 */
export type EnemyKind = 'slime' | 'goblin' | 'bat' | 'chief';

export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  abstract readonly kind: EnemyKind;
  hp: number;
  /** 플레이어를 알아챘는가. 알아채기 전엔 근처를 어슬렁거린다 */
  aggro = false;
  aggroRange: number = ENEMY_AI.aggroRange;
  /** 던전 방 번호 (-1 = 방에 속하지 않음) */
  room = -1;
  /** 정예 (더 세고 전리품이 좋다) */
  elite = false;
  home: { x: number; y: number };
  /** 맞으면 밀려나며 행동이 끊기는가 (보스는 false) */
  protected staggerable = true;
  protected showHpBar = true;
  private wanderUntil = 0;
  private wanderVec = { x: 0, y: 0 };
  readonly maxHp: number;
  readonly stats: EnemyStats;
  protected readonly telegraph: Phaser.GameObjects.Graphics;
  protected readonly shadowImg: Phaser.GameObjects.Image;
  private readonly hpBar: Phaser.GameObjects.Graphics;
  protected knockUntil = 0;
  private hpBarUntil = 0;
  alive = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture: string,
    stats: EnemyStats,
    protected readonly host: EnemyHost,
  ) {
    super(scene, x, y, texture);
    this.stats = stats;
    this.hp = stats.hp;
    this.maxHp = stats.hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(stats.radius, this.width / 2 - stats.radius, this.height - stats.radius * 2 - 1);
    body.setCollideWorldBounds(true);
    body.setBounce(0);
    this.setOrigin(0.5, 0.8);
    this.telegraph = scene.add.graphics().setDepth(2);
    this.shadowImg = scene.add.image(x, y, 'shadow').setDepth(1);
    this.hpBar = scene.add.graphics();
    this.home = { x, y };
  }

  get radius() {
    return this.stats.radius;
  }

  /** 매 프레임 */
  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (!this.aggro) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
      if (d <= this.aggroRange && !player.dead) this.notice();
    }
    if (time < this.knockUntil) {
      // 밀려나는 중엔 생각하지 않는다 (속도는 맞을 때 정해 둠)
      body.velocity.scale(0.86);
    } else if (!this.aggro) {
      this.wander(time);
    } else {
      this.think(time, delta, player);
    }
    this.setDepth(this.y);
    this.shadowImg.setPosition(this.x, this.y + 1);
    this.drawHpBar(time);
  }

  protected abstract think(time: number, delta: number, player: Player): void;

  /** 플레이어를 알아챔: 머리 위에 '!' */
  notice() {
    if (this.aggro || !this.alive) return;
    this.aggro = true;
    const mark = this.scene.add
      .text(this.x, this.y - this.displayHeight - 2, '!', { fontFamily: 'monospace', fontSize: '10px', color: '#ffdd55', stroke: '#000', strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setResolution(4)
      .setDepth(9999);
    this.scene.tweens.add({ targets: mark, y: mark.y - 6, alpha: 0, duration: 600, delay: 200, onComplete: () => mark.destroy() });
  }

  private wander(time: number) {
    if (time >= this.wanderUntil) {
      const dHome = Phaser.Math.Distance.Between(this.x, this.y, this.home.x, this.home.y);
      if (Math.random() < 0.45) {
        this.wanderVec = { x: 0, y: 0 };
      } else {
        // 집에서 멀어졌으면 돌아가는 쪽으로
        const ang = dHome > 36 ? Math.atan2(this.home.y - this.y, this.home.x - this.x) : Math.random() * Math.PI * 2;
        const sp = this.stats.speed * ENEMY_AI.wanderSpeed;
        this.wanderVec = { x: Math.cos(ang) * sp, y: Math.sin(ang) * sp };
        if (this.wanderVec.x !== 0) this.setFlipX(this.wanderVec.x < 0);
      }
      this.wanderUntil = time + Phaser.Math.Between(700, 1600);
    }
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(this.wanderVec.x, this.wanderVec.y);
  }

  protected moveToward(x: number, y: number, speed: number) {
    const ang = Math.atan2(y - this.y, x - this.x);
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    this.setFlipX(x < this.x);
  }

  protected halt() {
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
  }

  takeHit(amount: number, crit: boolean, fromAngle: number, heavy: boolean) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hpBarUntil = this.scene.time.now + 2000;
    this.notice();
    if (this.staggerable) {
      const kb = FEEL.enemyKnockback * this.stats.knockbackTaken * (heavy ? 1.6 : 1);
      (this.body as Phaser.Physics.Arcade.Body).setVelocity(Math.cos(fromAngle) * kb, Math.sin(fromAngle) * kb);
      this.knockUntil = this.scene.time.now + (heavy ? 220 : 140);
    }
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.alive && this.clearTint());
    this.onHurt();
    this.host.onEnemyDamaged(this, amount, crit);
    if (this.hp <= 0) this.die();
  }

  /** 맞았을 때 하위 클래스가 반응할 곳 (예: 예고 중이었으면 유지) */
  protected onHurt() {}

  protected die() {
    this.alive = false;
    this.telegraph.clear();
    this.hpBar.clear();
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    const scene = this.scene;
    // 연기처럼 흩어짐
    for (let i = 0; i < 8; i++) {
      const p = scene.add.image(this.x, this.y - 4, 'px').setTint(i % 2 ? 0xdedede : 0x9a9a9a).setDepth(this.y + 1);
      const a = (Math.PI * 2 * i) / 8;
      scene.tweens.add({
        targets: p,
        x: p.x + Math.cos(a) * 12,
        y: p.y + Math.sin(a) * 8 - 4,
        alpha: 0,
        scale: 0.5,
        duration: 380,
        onComplete: () => p.destroy(),
      });
    }
    scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleY: 0.2,
      duration: 220,
      onComplete: () => this.destroy(),
    });
    this.host.onEnemyKilled(this);
  }

  private drawHpBar(time: number) {
    this.hpBar.clear();
    if (!this.showHpBar || time > this.hpBarUntil || this.hp >= this.maxHp) return;
    const w = 14;
    const x = this.x - w / 2;
    const y = this.y - this.displayHeight * 0.8 - 4;
    this.hpBar.setDepth(this.y + 2);
    this.hpBar.fillStyle(0x000000, 0.6).fillRect(x - 1, y - 1, w + 2, 4);
    this.hpBar.fillStyle(0xe74c3c, 1).fillRect(x, y, w * Math.max(0, this.hp / this.maxHp), 2);
  }

  /** 원형 바닥 예고: progress(0~1)만큼 안쪽이 차오른다 */
  protected drawCircleTelegraph(x: number, y: number, r: number, progress: number) {
    const g = this.telegraph;
    g.clear();
    g.fillStyle(0xff3030, 0.18).fillCircle(x, y, r);
    g.fillStyle(0xff3030, 0.35).fillCircle(x, y, r * Phaser.Math.Clamp(progress, 0, 1));
    g.lineStyle(1, 0xff5050, 0.9).strokeCircle(x, y, r);
  }

  /** 직선 바닥 예고 (돌진) */
  protected drawLineTelegraph(angle: number, length: number, width: number, progress: number) {
    const g = this.telegraph;
    g.clear();
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const hw = width / 2;
    const quad = (len: number) => [
      { x: this.x - sn * hw, y: this.y + c * hw },
      { x: this.x + sn * hw, y: this.y - c * hw },
      { x: this.x + sn * hw + c * len, y: this.y - c * hw + sn * len },
      { x: this.x - sn * hw + c * len, y: this.y + c * hw + sn * len },
    ];
    g.fillStyle(0xff3030, 0.18).fillPoints(quad(length), true);
    g.fillStyle(0xff3030, 0.35).fillPoints(quad(length * Phaser.Math.Clamp(progress, 0, 1)), true);
    g.lineStyle(1, 0xff5050, 0.9).strokePoints(quad(length), true);
  }

  /** 부채꼴 바닥 예고 */
  protected drawSectorTelegraph(angle: number, reach: number, halfAngle: number, progress: number) {
    const g = this.telegraph;
    g.clear();
    const draw = (r: number, alpha: number) => {
      g.fillStyle(0xff3030, alpha);
      g.slice(this.x, this.y, r, angle - halfAngle, angle + halfAngle, false);
      g.fillPath();
    };
    draw(reach, 0.18);
    draw(reach * Phaser.Math.Clamp(progress, 0, 1), 0.35);
    g.lineStyle(1, 0xff5050, 0.9);
    g.slice(this.x, this.y, reach, angle - halfAngle, angle + halfAngle, false);
    g.strokePath();
  }

  destroy(fromScene?: boolean) {
    this.telegraph?.destroy();
    this.shadowImg?.destroy();
    this.hpBar?.destroy();
    super.destroy(fromScene);
  }
}

// ---------------------------------------------------------------------------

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
        if (d <= SLIME.attackRange && time >= this.attackReadyAt && !player.dead) {
          this.s = 'telegraph';
          this.stateUntil = time + SLIME.telegraphMs;
          this.target = { x: player.x, y: player.y };
          this.halt();
          break;
        }
        if (time >= this.stateUntil) {
          if (this.s === 'rest') {
            this.s = 'hop';
            this.stateUntil = time + SLIME.hopMs;
            this.scene.tweens.add({ targets: this, scaleY: 1.2, scaleX: 0.85, yoyo: true, duration: SLIME.hopMs / 2 });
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
        this.drawCircleTelegraph(this.target.x, this.target.y, SLIME.hitRadius, progress);
        this.setScale(1 + Math.sin(time * 0.05) * 0.06, 1 - progress * 0.25); // 움츠리기
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'leap';
          this.stateUntil = time + SLIME.leapMs;
          this.leapFrom = { x: this.x, y: this.y };
          const vx = ((this.target.x - this.x) * 1000) / SLIME.leapMs;
          const vy = ((this.target.y - this.y) * 1000) / SLIME.leapMs;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(vx, vy);
          this.setScale(0.9, 1.25);
        }
        break;
      }
      case 'leap': {
        const progress = 1 - (this.stateUntil - time) / SLIME.leapMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, SLIME.hitRadius, 1);
        // 공중에 뜬 느낌: 그림만 위로
        this.setOrigin(0.5, 0.8 + Math.sin(progress * Math.PI) * 0.9);
        if (time >= this.stateUntil) {
          this.setOrigin(0.5, 0.8).setScale(1.25, 0.8);
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 200 });
          this.halt();
          this.telegraph.clear();
          const hitD = Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y);
          if (hitD <= SLIME.hitRadius + 4) player.hurt(this.stats.atk, this.leapFrom.x, this.leapFrom.y);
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

// ---------------------------------------------------------------------------

type GoblinState = 'chase' | 'windup' | 'recover';

/** 고블린: 쫓아와서 칼을 치켜들고(부채꼴 예고) 베기 */
export class Goblin extends Enemy {
  readonly kind = 'goblin';
  private s: GoblinState = 'chase';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private strafe = Math.random() < 0.5 ? 1 : -1;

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

// ---------------------------------------------------------------------------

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

  protected onHurt() {
    if (this.s === 'aim') {
      this.telegraph.clear();
      this.s = 'recover';
      this.stateUntil = this.scene.time.now + BAT.recoverMs;
      this.attackReadyAt = this.scene.time.now + BAT.recoverMs + BAT.cooldownMs;
    }
  }
}
