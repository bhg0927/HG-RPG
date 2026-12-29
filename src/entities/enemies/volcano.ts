/**
 * 잿불 화산: 화염 정령, 드레이크와 불 효과
 */
import Phaser from 'phaser';
import { DRAKE, SPIRIT, type EnemyStats } from '../../config';
import { fireTex } from '../../scenes/cute';
import { inSector } from '../../systems/combat';
import type { Player } from '../Player';
import { Enemy, type EnemyHost } from '../Enemy';

/** 불덩이 한 발: 직선으로 날아가 플레이어에 닿으면 피해 (벽은 무시, 사거리 끝에서 사라짐) */
export function fireball(scene: Phaser.Scene, x: number, y: number, ang: number, dist: number, speed: number, hitR: number, atk: number, player: Player, tex = 'fireball') {
  const ball = scene.add.image(x, y, tex).setRotation(ang).setDepth(9000);
  if (tex !== 'fireball') ball.setScale(0.55).setOrigin(0.7, 0.5);
  let hit = false;
  scene.tweens.add({
    targets: ball,
    x: x + Math.cos(ang) * dist,
    y: y + Math.sin(ang) * dist,
    duration: (dist / speed) * 1000,
    onUpdate: () => {
      if (hit || player.dead) return;
      if (Phaser.Math.Distance.Between(ball.x, ball.y, player.x, player.y - 4) <= hitR) {
        hit = true;
        player.hurt(atk, ball.x, ball.y, true);
        ball.destroy();
      }
    },
    onComplete: () => ball.active && ball.destroy(),
  });
}

/** 불 뿜기: 입(from)에서 나와 커지며 퍼지는 불꽃. 닿는 자리는 (x, y) 에서 잰다 */
export function flameFx(scene: Phaser.Scene, x: number, y: number, ang: number, reach: number, half: number, n: number, from = { x, y }) {
  for (let i = 0; i < n; i++) {
    const a = ang + (Math.random() * 2 - 1) * half;
    const r = reach * (0.55 + Math.random() * 0.45);
    const p = scene.add.image(from.x, from.y, fireTex(scene, `puff${i % 3}`)).setScale(0.3).setRotation(a + Math.PI / 2).setDepth(9000);
    const s = 0.75 + Math.random() * 0.45;
    scene.tweens.add({ targets: p, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, scale: s, alpha: { value: 0, ease: 'Cubic.easeIn' }, duration: 300 + Math.random() * 180, onComplete: () => p.destroy() });
  }
}

/** 불 뿜기 효과 (부채꼴로 퍼지는 불씨) */
export function breathFx(scene: Phaser.Scene, x: number, y: number, ang: number, reach: number, half: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = ang + (Math.random() * 2 - 1) * half;
    const r = reach * (0.5 + Math.random() * 0.5);
    const p = scene.add.image(x, y, 'px').setTint(i % 3 === 0 ? 0xffe060 : i % 3 === 1 ? 0xff8a30 : 0xd03a20).setScale(2).setDepth(9000);
    scene.tweens.add({ targets: p, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, scale: 0.5, duration: 260 + Math.random() * 140, onComplete: () => p.destroy() });
  }
}

type SpiritState = 'float' | 'aim' | 'fire';

/** 화염 정령: 떠다니며 거리를 두고, 짧은 선 예고 뒤 불덩이 두 발 */
export class Spirit extends Enemy {
  readonly kind = 'spirit';
  private s: SpiritState = 'float';
  private stateUntil = 0;
  private readyAt = 0;
  private aim = 0;
  private shotsLeft = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = SPIRIT.stats) {
    super(scene, x, y, 'spirit', stats, host);
    this.readyAt = scene.time.now + 900;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    this.setOrigin(0.5, 0.8 + Math.sin(time * 0.006) * 0.08);
    switch (this.s) {
      case 'float': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= SPIRIT.range && time >= this.readyAt) {
          this.s = 'aim';
          this.stateUntil = time + SPIRIT.aimMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.skin?.attack(SPIRIT.aimMs + SPIRIT.shots * SPIRIT.shotGap, this.aim);
          this.halt();
          break;
        }
        const ang = Math.atan2(player.y - this.y, player.x - this.x);
        const dir = d < SPIRIT.keepDist - 12 ? -1 : d > SPIRIT.keepDist + 18 ? 1 : 0;
        const side = Math.sin(time * 0.002 + this.x) * 0.7;
        body.setVelocity(
          Math.cos(ang) * this.stats.speed * dir + Math.cos(ang + Math.PI / 2) * this.stats.speed * side,
          Math.sin(ang) * this.stats.speed * dir + Math.sin(ang + Math.PI / 2) * this.stats.speed * side,
        );
        break;
      }
      case 'aim': {
        const p = 1 - (this.stateUntil - time) / SPIRIT.aimMs;
        this.aim = Phaser.Math.Angle.RotateTo(this.aim, Math.atan2(player.y - this.y, player.x - this.x), 0.02);
        this.drawLineTelegraph(this.aim, 70, 8, p);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.shotsLeft = SPIRIT.shots;
          this.s = 'fire';
          this.stateUntil = time;
        }
        break;
      }
      case 'fire':
        this.halt();
        if (time >= this.stateUntil) {
          fireball(this.scene, this.x, this.y - 6, this.aim, SPIRIT.range + 20, SPIRIT.speed, SPIRIT.hitRadius, this.stats.atk, player, this.skin ? fireTex(this.scene, 'fireball') : 'fireball');
          this.shotsLeft--;
          this.stateUntil = time + SPIRIT.shotGap;
          if (this.shotsLeft <= 0) {
            this.s = 'float';
            this.readyAt = time + SPIRIT.cooldownMs;
          }
        }
        break;
    }
  }

  protected interrupt() {
    this.telegraph.clear();
    this.s = 'float';
    this.readyAt = Math.max(this.readyAt, this.scene.time.now + 800);
  }
}

type DrakeState = 'chase' | 'breath' | 'dashWind' | 'dashing' | 'recover';

/** 드레이크: 가까우면 불 뿜기(부채꼴), 멀면 직선 돌진 */
export class Drake extends Enemy {
  readonly kind = 'drake';
  private s: DrakeState = 'chase';
  private stateUntil = 0;
  private readyAt = 0;
  private aim = 0;
  private from = { x: 0, y: 0 };
  private dashHit = false;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = DRAKE.stats) {
    super(scene, x, y, 'drake', stats, host);
    this.readyAt = scene.time.now + 900;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'chase':
        if (player.dead) {
          this.halt();
          break;
        }
        if (time >= this.readyAt) {
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.setFlipX(Math.cos(this.aim) < 0);
          if (d <= DRAKE.breath.range * this.size) {
            this.s = 'breath';
            this.stateUntil = time + DRAKE.breath.windup;
            this.skin?.attack(DRAKE.breath.windup * 1.7, this.aim);
            this.halt();
            break;
          }
          if (d <= DRAKE.dash.range) {
            this.s = 'dashWind';
            this.stateUntil = time + DRAKE.dash.windup;
            this.skin?.face(this.aim);
            this.halt();
            break;
          }
        }
        this.moveToward(player.x, player.y, this.stats.speed);
        break;
      case 'breath': {
        const p = 1 - (this.stateUntil - time) / DRAKE.breath.windup;
        this.drawSectorTelegraph(this.aim, DRAKE.breath.reach * this.size, DRAKE.breath.halfAngle, p);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (inSector(this, this.aim, player, DRAKE.breath.reach * this.size, DRAKE.breath.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
          if (this.skin) flameFx(this.scene, this.x + Math.cos(this.aim) * 15, this.y - 9 + Math.sin(this.aim) * 6, this.aim, DRAKE.breath.reach * this.size - 12, DRAKE.breath.halfAngle, 9, this.mouth());
          else breathFx(this.scene, this.x, this.y - 4, this.aim, DRAKE.breath.reach * this.size, DRAKE.breath.halfAngle, 10);
          this.s = 'recover';
          this.stateUntil = time + DRAKE.recoverMs;
        }
        break;
      }
      case 'dashWind': {
        const p = 1 - (this.stateUntil - time) / DRAKE.dash.windup;
        this.drawLineTelegraph(this.aim, DRAKE.dash.length, DRAKE.dash.width * this.size, p);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.from = { x: this.x, y: this.y };
          this.dashHit = false;
          this.s = 'dashing';
          this.stateUntil = time + (DRAKE.dash.length / DRAKE.dash.speed) * 1000 + 50;
        }
        break;
      }
      case 'dashing': {
        body.setVelocity(Math.cos(this.aim) * DRAKE.dash.speed, Math.sin(this.aim) * DRAKE.dash.speed);
        if (!this.dashHit && d <= this.radius + 7) {
          this.dashHit = true;
          player.hurt(this.stats.atk, this.x, this.y);
        }
        const t = Phaser.Math.Distance.Between(this.from.x, this.from.y, this.x, this.y);
        if (!body.blocked.none || t >= DRAKE.dash.length || time >= this.stateUntil) {
          this.halt();
          this.s = 'recover';
          this.stateUntil = time + DRAKE.recoverMs;
        }
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'chase';
          this.readyAt = time + DRAKE.cooldownMs;
        }
        break;
    }
  }

  /** 새 그림은 머리가 더 높다 */
  private mouth() {
    const [k, up] = this.skin?.texture.key.includes('cute-') ? [this.size, 22] : [1, 9];
    return { x: this.x + Math.cos(this.aim) * 15 * k, y: this.y - up * k + Math.sin(this.aim) * 6 };
  }

  protected interrupt() {
    this.telegraph.clear();
    this.s = 'chase';
    this.readyAt = Math.max(this.readyAt, this.scene.time.now + 700);
  }
}
