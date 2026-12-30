/**
 * 버려진 광산: 해골 병사, 코볼트
 */
import { tidyKey } from '../../scenes/cute';
import { sfx } from '../../audio/sfx';
import Phaser from 'phaser';
import { KOBOLD, SKELETON, type EnemyStats } from '../../config';
import { inSector } from '../../systems/combat';
import type { Player } from '../Player';
import { Enemy, type EnemyHost } from '../Enemy';

type SkeletonState = 'chase' | 'windup' | 'recover' | 'down';

/** 해골 병사: 고블린처럼 베고, 처음 쓰러지면 뼈 무더기가 됐다가 다시 일어난다 */
export class Skeleton extends Enemy {
  readonly kind = 'skeleton';
  private s: SkeletonState = 'chase';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private revived = false;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = SKELETON.stats) {
    super(scene, x, y, 'skeleton', stats, host);
    this.attackReadyAt = scene.time.now + 700;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'down':
        this.halt();
        // 다시 일어나기 직전 덜그럭
        if (this.stateUntil - time < 600) this.x += Math.sin(time * 0.1) * 0.25;
        if (time >= this.stateUntil) this.rise();
        break;
      case 'chase': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= SKELETON.attackRange * this.size && time >= this.attackReadyAt) {
          this.s = 'windup';
          this.stateUntil = time + SKELETON.windupMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.skin?.attack(SKELETON.windupMs * 1.5, this.aim);
          this.halt();
          break;
        }
        if (d > SKELETON.attackRange * this.size - 4) {
          const ang = Math.atan2(player.y - this.y, player.x - this.x) + this.strafe * 0.3;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(Math.cos(ang) * this.stats.speed, Math.sin(ang) * this.stats.speed);
          this.setFlipX(player.x < this.x);
        } else this.halt();
        break;
      }
      case 'windup': {
        const progress = 1 - (this.stateUntil - time) / SKELETON.windupMs;
        this.drawSectorTelegraph(this.aim, SKELETON.reach * this.size, SKELETON.halfAngle, progress);
        this.setFlipX(Math.cos(this.aim) < 0);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (inSector(this, this.aim, player, SKELETON.reach * this.size, SKELETON.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
          const fx = this.scene.add
            .image(this.x + Math.cos(this.aim) * 10, this.y - 3 + Math.sin(this.aim) * 10, 'enemy-slash')
            .setRotation(this.aim)
            .setScale(0.75 * this.size)
            .setDepth(this.y + 1);
          this.scene.tweens.add({ targets: fx, alpha: 0, duration: 180, onComplete: () => fx.destroy() });
          this.s = 'recover';
          this.stateUntil = time + SKELETON.recoverMs;
          this.attackReadyAt = time + SKELETON.recoverMs + SKELETON.cooldownMs;
        }
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.s = 'chase';
        break;
    }
  }

  takeHit(amount: number, crit: boolean, fromAngle: number, heavy: boolean) {
    if (!this.alive) return;
    sfx(crit ? 'crit' : 'hit');
    if (this.downed) {
      if (!heavy) {
        // 가벼운 공격은 튕겨 나간다
        const p = this.scene.add.image(this.x, this.y - 3, 'px').setTint(0xe8e2cc).setDepth(this.y + 1);
        this.scene.tweens.add({ targets: p, y: p.y - 6, alpha: 0, duration: 200, onComplete: () => p.destroy() });
        return;
      }
      this.downed = false;
      this.hp = 0;
      super.die();
      return;
    }
    super.takeHit(amount, crit, fromAngle, heavy);
  }

  protected die() {
    if (this.revived) {
      super.die();
      return;
    }
    // 첫 죽음: 뼈 무더기
    this.revived = true;
    this.downed = true;
    this.hp = 1;
    this.s = 'down';
    this.stateUntil = this.scene.time.now + SKELETON.downMs;
    this.staggerable = false;
    this.telegraph.clear();
    this.halt();
    this.setTexture('bones').setAngle(0);
    this.skin?.lie(320);
    this.host.onSkeletonDown?.(this);
  }

  private rise() {
    this.downed = false;
    this.staggerable = true;
    this.hp = Math.round(this.maxHp * SKELETON.reviveHp);
    this.setTexture('skeleton');
    this.s = 'recover';
    this.stateUntil = this.scene.time.now + 300;
    if (this.skin) {
      this.skin.lie(300, true);
      return;
    }
    this.setScale(this.size, 0.4 * this.size);
    this.scene.tweens.add({ targets: this, scaleY: this.size, duration: 260, ease: 'Back.easeOut' });
  }

  protected interrupt() {
    if (this.s === 'down') return;
    this.s = 'chase';
  }
}

type KoboldState = 'approach' | 'plant' | 'flee';

/** 코볼트 광부: 다가와 폭약을 놓고 도망친다. 폭약 둘레에 원형 예고 */
export class Kobold extends Enemy {
  readonly kind = 'kobold';
  private s: KoboldState = 'approach';
  private stateUntil = 0;
  private readyAt = 0;
  private fleeAng = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = KOBOLD.stats) {
    super(scene, x, y, 'kobold', stats, host);
    this.readyAt = scene.time.now + 600;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'approach':
        if (player.dead) {
          this.halt();
          break;
        }
        if (time < this.readyAt) {
          // 대기 중엔 적당히 떨어져서 어슬렁
          const ang = Math.atan2(this.y - player.y, this.x - player.x) + 1.2;
          if (d < 70) body.setVelocity(Math.cos(ang) * this.stats.speed * 0.6, Math.sin(ang) * this.stats.speed * 0.6);
          else this.halt();
          break;
        }
        if (d <= KOBOLD.plantRange) {
          this.s = 'plant';
          this.stateUntil = time + KOBOLD.plantMs;
          this.halt();
          this.skin?.attack(KOBOLD.plantMs * 1.1, Math.atan2(player.y - this.y, player.x - this.x));
          this.scene.tweens.add({ targets: this, scaleY: 0.8 * this.size, yoyo: true, duration: KOBOLD.plantMs / 2 });
          break;
        }
        this.moveToward(player.x, player.y, this.stats.speed);
        break;
      case 'plant':
        this.halt();
        if (time >= this.stateUntil) {
          this.plantBomb(this.x, this.y + 2, player);
          this.s = 'flee';
          this.stateUntil = time + KOBOLD.fleeMs;
          this.fleeAng = Math.atan2(this.y - player.y, this.x - player.x);
        }
        break;
      case 'flee': {
        const sp = this.stats.speed * 1.25;
        if (!body.blocked.none) this.fleeAng += Math.PI / 2;
        body.setVelocity(Math.cos(this.fleeAng) * sp, Math.sin(this.fleeAng) * sp);
        this.setFlipX(Math.cos(this.fleeAng) < 0);
        if (time >= this.stateUntil) {
          this.s = 'approach';
          this.readyAt = time + KOBOLD.cooldownMs;
        }
        break;
      }
    }
  }

  private plantBomb(x: number, y: number, player: Player) {
    const scene = this.scene;
    const atk = this.stats.atk;
    const r = KOBOLD.bombRadius;
    const bomb = scene.add.image(x, y, this.skin ? tidyKey(scene, 'lpc-bomb', true) : 'bomb').setDepth(y);
    const size = this.skin ? 0.5 : 1;
    bomb.setScale(size);
    const g = scene.add.graphics().setDepth(2);
    scene.tweens.add({ targets: bomb, scale: size * 1.2, yoyo: true, repeat: -1, duration: 140 });
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: KOBOLD.fuseMs,
      onUpdate: (tw) => {
        const p = tw.getValue() ?? 0;
        g.clear();
        g.fillStyle(0xff3030, 0.16).fillCircle(x, y, r);
        g.fillStyle(0xff3030, 0.34).fillCircle(x, y, r * p);
        g.lineStyle(1, 0xff5050, 0.9).strokeCircle(x, y, r);
      },
      onComplete: () => {
        g.destroy();
        scene.tweens.killTweensOf(bomb);
        bomb.destroy();
        if (!player.dead && Phaser.Math.Distance.Between(x, y, player.x, player.y) <= r + 3) player.hurt(atk, x, y);
        scene.cameras.main.shake(120, 0.006);
        sfx('explode');
        const boom = scene.add.circle(x, y, 4, 0xffb040, 0.9).setDepth(y + 2);
        scene.tweens.add({ targets: boom, radius: r, alpha: 0, duration: 260, onComplete: () => boom.destroy() });
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8;
          const pc = scene.add.image(x, y, 'px').setTint(i % 2 ? 0xffd040 : 0x6e6862).setDepth(y + 2);
          scene.tweens.add({ targets: pc, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.7, alpha: 0, duration: 320, onComplete: () => pc.destroy() });
        }
      },
    });
  }

  protected interrupt() {
    this.s = 'approach';
    this.readyAt = Math.max(this.readyAt, this.scene.time.now + 600);
  }
}
