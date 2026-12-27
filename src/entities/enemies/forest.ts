/**
 * 검은 숲: 늑대, 투석병
 */
import Phaser from 'phaser';
import { SLINGER, WOLF, type EnemyStats } from '../../config';
import type { Player } from '../Player';
import { Enemy, type EnemyHost } from '../Enemy';

type WolfState = 'circle' | 'aim' | 'lunge' | 'recover';

/** 무리 전체가 함께 쓰는 "마지막으로 달려든 시각" (번갈아 공격하게) */
let packLastLunge = -1e9;

/** 늑대: 플레이어 둘레를 돌다가, 무리에서 한 마리씩 직선 예고 후 달려들어 문다 */
export class Wolf extends Enemy {
  readonly kind = 'wolf';
  private s: WolfState = 'circle';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private hit = false;
  private orbitDir = Math.random() < 0.5 ? 1 : -1;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = WOLF.stats) {
    super(scene, x, y, 'wolf', stats, host);
    this.attackReadyAt = scene.time.now + 700 + Math.random() * 900;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'circle': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= WOLF.lungeRange && time >= this.attackReadyAt && time - packLastLunge >= WOLF.packGapMs) {
          packLastLunge = time;
          this.s = 'aim';
          this.stateUntil = time + WOLF.aimMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.halt();
          this.skin?.face(this.aim);
          break;
        }
        if (this.skin) this.skin.running = true;
        // 둘레의 한 점을 향해 달린다 → 빙글빙글 포위
        const a = Math.atan2(this.y - player.y, this.x - player.x) + this.orbitDir * 0.55;
        const tx = player.x + Math.cos(a) * WOLF.circleRadius;
        const ty = player.y + Math.sin(a) * WOLF.circleRadius;
        this.moveToward(tx, ty, this.stats.speed * (d > WOLF.circleRadius * 1.6 ? 1 : 0.75));
        this.setFlipX(player.x < this.x);
        if (body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down) this.orbitDir *= -1;
        break;
      }
      case 'aim': {
        const progress = 1 - (this.stateUntil - time) / WOLF.aimMs;
        const len = (WOLF.lungeSpeed * WOLF.lungeMs) / 1000 + 8;
        this.drawLineTelegraph(this.aim, len, WOLF.lungeWidth * this.size, progress);
        this.setFlipX(Math.cos(this.aim) < 0);
        this.setScale((1 + progress * 0.08) * this.size, (1 - progress * 0.15) * this.size); // 몸을 낮춤
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.setScale(1.1 * this.size, 0.95 * this.size);
          this.s = 'lunge';
          this.skin?.attack(WOLF.lungeMs + 170, this.aim);
          this.hit = false;
          this.stateUntil = time + WOLF.lungeMs;
        }
        break;
      }
      case 'lunge':
        body.setVelocity(Math.cos(this.aim) * WOLF.lungeSpeed, Math.sin(this.aim) * WOLF.lungeSpeed);
        if (!this.hit && d <= this.radius + 7) {
          this.hit = true;
          player.hurt(this.stats.atk, this.x - Math.cos(this.aim) * 8, this.y - Math.sin(this.aim) * 8);
        }
        if (time >= this.stateUntil || !body.blocked.none) {
          this.setScale(this.size);
          this.halt();
          this.s = 'recover';
          this.stateUntil = time + WOLF.recoverMs;
          this.attackReadyAt = time + WOLF.recoverMs + WOLF.cooldownMs + Math.random() * 600;
          this.orbitDir = Math.random() < 0.5 ? 1 : -1;
        }
        break;
      case 'recover':
        body.velocity.scale(0.8);
        if (time >= this.stateUntil) this.s = 'circle';
        break;
    }
  }

  protected interrupt() {
    this.setScale(this.size);
    this.s = 'recover';
    this.stateUntil = this.scene.time.now;
  }

  protected onHurt() {
    if (this.s === 'aim') {
      this.telegraph.clear();
      this.interrupt();
      this.attackReadyAt = this.scene.time.now + WOLF.cooldownMs;
    }
  }
}

type SlingerState = 'move' | 'aim';

/** 고블린 투석병: 거리를 두고, 떨어질 자리에 원형 예고 → 돌이 날아와 떨어진다 */
export class Slinger extends Enemy {
  readonly kind = 'slinger';
  private s: SlingerState = 'move';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private strafe = Math.random() < 0.5 ? 1 : -1;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = SLINGER.stats) {
    super(scene, x, y, 'slinger', stats, host);
    this.attackReadyAt = scene.time.now + 900 + Math.random() * 700;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    const toPlayer = Math.atan2(player.y - this.y, player.x - this.x);
    switch (this.s) {
      case 'move': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= SLINGER.throwRange && time >= this.attackReadyAt) {
          this.s = 'aim';
          this.stateUntil = time + SLINGER.aimMs;
          this.halt();
          this.setFlipX(player.x < this.x);
          // 새총을 당겼다가, 예고가 끝나는 순간 놓는다
          this.skin?.attack(SLINGER.aimMs * 1.5, toPlayer);
          this.scene.tweens.add({ targets: this, angle: (player.x < this.x ? 1 : -1) * 14, yoyo: true, duration: SLINGER.aimMs / 2 });
          break;
        }
        const body = this.body as Phaser.Physics.Arcade.Body;
        let ang: number;
        let sp = this.stats.speed;
        if (d < SLINGER.keepMin) ang = toPlayer + Math.PI + this.strafe * 0.4; // 물러서기
        else if (d > SLINGER.keepMax) ang = toPlayer + this.strafe * 0.3;
        else {
          ang = toPlayer + this.strafe * (Math.PI / 2);
          sp *= 0.45;
        }
        body.setVelocity(Math.cos(ang) * sp, Math.sin(ang) * sp);
        if (!body.blocked.none) this.strafe *= -1;
        this.setFlipX(player.x < this.x);
        break;
      }
      case 'aim':
        this.halt();
        if (time >= this.stateUntil) {
          this.throwRock(player.x, player.y, player);
          this.s = 'move';
          this.attackReadyAt = time + SLINGER.cooldownMs + Math.random() * 500;
          this.strafe = Math.random() < 0.5 ? 1 : -1;
        }
        break;
    }
  }

  /** 돌 하나: 자기 예고 그림을 따로 가진다 (던진 사람이 쓰러져도 떨어진다) */
  private throwRock(tx: number, ty: number, player: Player) {
    const scene = this.scene;
    const atk = this.stats.atk;
    const g = scene.add.graphics().setDepth(2);
    const rock = scene.add.image(this.x, this.y - 8, 'rock-proj').setDepth(9998);
    const from = { x: this.x, y: this.y - 8 };
    const shadow = scene.add.image(from.x, from.y + 8, 'shadow').setScale(0.5).setDepth(1.5);
    const r = SLINGER.hitRadius;
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: SLINGER.flightMs,
      onUpdate: (tw) => {
        const p = tw.getValue() ?? 0;
        g.clear();
        g.fillStyle(0xff3030, 0.18).fillCircle(tx, ty, r);
        g.fillStyle(0xff3030, 0.35).fillCircle(tx, ty, r * p);
        g.lineStyle(1, 0xff5050, 0.9).strokeCircle(tx, ty, r);
        const x = from.x + (tx - from.x) * p;
        const y = from.y + (ty - from.y) * p;
        rock.setPosition(x, y - Math.sin(p * Math.PI) * 26).setRotation(p * 8);
        shadow.setPosition(x, y + 2);
      },
      onComplete: () => {
        g.destroy();
        rock.destroy();
        shadow.destroy();
        if (!player.dead && Phaser.Math.Distance.Between(tx, ty, player.x, player.y) <= r + 3) player.hurt(atk, tx, ty - 4, true);
        for (let i = 0; i < 5; i++) {
          const pc = scene.add.image(tx, ty, 'px').setTint(0x9a948a).setDepth(ty + 1);
          const a = (Math.PI * 2 * i) / 5;
          scene.tweens.add({ targets: pc, x: tx + Math.cos(a) * 8, y: ty + Math.sin(a) * 5 - 3, alpha: 0, duration: 260, onComplete: () => pc.destroy() });
        }
      },
    });
  }

  protected interrupt() {
    this.s = 'move';
    this.setAngle(0);
  }
}
