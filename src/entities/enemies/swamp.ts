/**
 * 안개 늪: 독두꺼비, 마녀
 */
import Phaser from 'phaser';
import { TOAD, WITCH, type EnemyStats } from '../../config';
import type { Player } from '../Player';
import { Enemy, type EnemyHost } from '../Enemy';

type ToadState = 'idle' | 'windup' | 'leap' | 'recover';

/** 독두꺼비: 원형 예고 뒤 뛰어올라 덮치고, 떨어진 자리에 독 웅덩이 */
export class Toad extends Enemy {
  readonly kind = 'toad';
  private s: ToadState = 'idle';
  private stateUntil = 0;
  private readyAt = 0;
  private target = { x: 0, y: 0 };
  private hopAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = TOAD.stats) {
    super(scene, x, y, 'toad', stats, host);
    this.readyAt = scene.time.now + 800;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'idle':
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= TOAD.attackRange * Math.min(1.4, this.size) && time >= this.readyAt) {
          this.s = 'windup';
          this.stateUntil = time + TOAD.windupMs;
          this.target = { x: player.x, y: player.y };
          if (this.skin) {
            this.skin.face(Math.atan2(player.y - this.y, player.x - this.x));
            this.skin.pose = 0; // 웅크린다
          }
          this.halt();
          break;
        }
        // 짧게 깡충깡충 다가간다
        if (time >= this.hopAt) {
          this.hopAt = time + 700;
          this.skin?.attack(420, Math.atan2(player.y - this.y, player.x - this.x));
          this.moveToward(player.x, player.y, this.stats.speed * 1.6);
          this.scene.tweens.add({ targets: this, scaleY: 0.8 * this.size, yoyo: true, duration: 120 });
          this.scene.time.delayedCall(260, () => this.active && this.alive && this.s === 'idle' && this.halt());
        }
        break;
      case 'windup': {
        const p = 1 - (this.stateUntil - time) / TOAD.windupMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, TOAD.hitRadius * this.size, p);
        this.setScale((1 + p * 0.15) * this.size, (1 - p * 0.25) * this.size);
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'leap';
          this.stateUntil = time + TOAD.leapMs;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(((this.target.x - this.x) * 1000) / TOAD.leapMs, ((this.target.y - this.y) * 1000) / TOAD.leapMs);
          this.setScale(0.9 * this.size, 1.15 * this.size);
          if (this.skin) {
            this.skin.pose = null;
            this.skin.attack(TOAD.leapMs, Math.atan2(this.target.y - this.y, this.target.x - this.x));
          }
        }
        break;
      }
      case 'leap': {
        const p = 1 - (this.stateUntil - time) / TOAD.leapMs;
        this.setOrigin(0.5, 0.8 + Math.sin(Math.min(1, p) * Math.PI) * 1.2);
        this.drawCircleTelegraph(this.target.x, this.target.y, TOAD.hitRadius * this.size, 1);
        if (time >= this.stateUntil) {
          this.halt();
          this.setOrigin(0.5, 0.8).setScale(1.2 * this.size, 0.85 * this.size);
          this.scene.tweens.add({ targets: this, scaleX: this.size, scaleY: this.size, duration: 160 });
          this.telegraph.clear();
          if (Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) <= TOAD.hitRadius * this.size + 3) player.hurt(this.stats.atk, this.x, this.y);
          this.host.poisonPool?.(this.x, this.y, TOAD.pool.radius * this.size, TOAD.pool.ms, this.stats.atk);
          this.s = 'recover';
          this.stateUntil = time + TOAD.recoverMs;
          this.readyAt = time + TOAD.recoverMs + TOAD.cooldownMs;
        }
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.s = 'idle';
        break;
    }
  }

  protected interrupt() {
    this.s = 'idle';
    if (this.skin) this.skin.pose = null;
    this.setOrigin(0.5, 0.8).setScale(this.size);
  }
}

type WitchState = 'roam' | 'cast' | 'blink';

/** 늪 마녀: 거리를 두고 플레이어 자리에 독 웅덩이를 부른다. 붙으면 순간이동 */
export class Witch extends Enemy {
  readonly kind = 'witch';
  private s: WitchState = 'roam';
  private stateUntil = 0;
  private castReadyAt = 0;
  private blinkReadyAt = 0;
  private target = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = WITCH.stats) {
    super(scene, x, y, 'witch', stats, host);
    this.castReadyAt = scene.time.now + 900;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    this.setFlipX(player.x < this.x);
    switch (this.s) {
      case 'roam': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d < WITCH.blinkWhenCloser && time >= this.blinkReadyAt) {
          this.s = 'blink';
          this.stateUntil = time + 260;
          this.halt();
          this.scene.tweens.add({ targets: this, alpha: 0, scaleX: 0.3 * this.size, duration: 240 });
          break;
        }
        if (d <= WITCH.castRange && time >= this.castReadyAt) {
          this.s = 'cast';
          this.stateUntil = time + WITCH.castMs;
          this.skin?.attack(WITCH.castMs * 1.25, Math.atan2(player.y - this.y, player.x - this.x));
          this.target = { x: player.x, y: player.y };
          this.halt();
          break;
        }
        // 거리 유지: 가까우면 물러나고 멀면 다가간다
        const ang = Math.atan2(player.y - this.y, player.x - this.x);
        const keep = WITCH.keepDist * (this.trick ? 0.3 : 1); // 사냥꾼은 물러나지 않고 맞선다
        const dir = d < keep - 10 ? -1 : d > keep + 20 ? 1 : 0;
        const side = Math.sin(time * 0.0015) * 0.6;
        body.setVelocity(Math.cos(ang) * this.stats.speed * dir + Math.cos(ang + Math.PI / 2) * this.stats.speed * side, Math.sin(ang) * this.stats.speed * dir + Math.sin(ang + Math.PI / 2) * this.stats.speed * side);
        break;
      }
      case 'cast': {
        const p = 1 - (this.stateUntil - time) / WITCH.castMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, WITCH.castRadius, p);
        this.halt();
        this.y += Math.sin(time * 0.03) * 0.15;
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (!player.dead && Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y) <= WITCH.castRadius + 3) player.hurt(this.stats.atk, this.target.x, this.target.y);
          this.host.poisonPool?.(this.target.x, this.target.y, WITCH.castRadius, WITCH.poolMs * (this.trick ? 0.4 : 1), this.stats.atk);
          const burst = this.scene.add.circle(this.target.x, this.target.y, 4, 0x9ad04a, 0.8).setDepth(2);
          this.scene.tweens.add({ targets: burst, radius: WITCH.castRadius, alpha: 0, duration: 260, onComplete: () => burst.destroy() });
          this.s = 'roam';
          this.castReadyAt = time + WITCH.cooldownMs;
        }
        break;
      }
      case 'blink':
        this.halt();
        if (time >= this.stateUntil) {
          // 플레이어 반대편 쪽 먼 자리로
          type Find = (x: number, y: number, min: number, max: number) => { x: number; y: number } | null;
          const host = this.host as EnemyHost & { freeSpotNear?: Find; openSpotNear?: Find };
          // 사냥꾼은 걸어서 다가갈 수 있는 곳으로만
          const spot = this.trick ? host.openSpotNear?.(player.x, player.y, 45, 80) : host.freeSpotNear?.(player.x, player.y, 70, 100);
          if (spot) this.setPosition(spot.x, spot.y);
          this.scene.tweens.killTweensOf(this); // 느린 기기에서 사라지는 효과가 늦게 끝나 투명한 채로 남지 않게
          this.setAlpha(1).setScale(this.size);
          this.scene.tweens.add({ targets: this, scaleY: { from: 0.4 * this.size, to: this.size }, duration: 200 });
          this.s = 'roam';
          this.blinkReadyAt = time + WITCH.blinkCdMs * (this.trick ? 2.5 : 1);
          this.castReadyAt = Math.min(this.castReadyAt, time + 600);
        }
        break;
    }
  }

  protected interrupt() {
    this.telegraph.clear();
    this.scene.tweens.killTweensOf(this);
    this.setAlpha(1).setScale(this.size);
    this.s = 'roam';
    this.castReadyAt = Math.max(this.castReadyAt, this.scene.time.now + 900);
  }
}
