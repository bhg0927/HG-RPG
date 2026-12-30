/**
 * 얼어붙은 호수: 눈여우, 서리 곰
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { BEAR, type EnemyStats, FOX } from '../../config';
import { fxOf } from '../../fx/fx';
import { Enemy, type EnemyHost } from '../Enemy';
import type { Player } from '../Player';

const dist = Phaser.Math.Distance.Between;

type FoxState = 'circle' | 'aim' | 'dash' | 'flee';
/** 여우 무리가 함께 쓰는 "마지막으로 달려든 시각" */
let packLastDash = -1e9;

/** 눈여우: 멀찍이 돌다가 짧은 예고 뒤 플레이어를 스쳐 지나가고, 곧바로 달아난다. 멈춰 선 순간이 기회 */
export class Fox extends Enemy {
  readonly kind = 'fox';
  private s: FoxState = 'circle';
  private stateUntil = 0;
  private readyAt = 0;
  private aim = 0;
  private hit = false;
  private turn = Math.random() < 0.5 ? 1 : -1;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = FOX.stats) {
    super(scene, x, y, 'fox', stats, host);
    this.readyAt = scene.time.now + 500 + Math.random() * 1100;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = dist(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'circle': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= FOX.range && time >= this.readyAt && time - packLastDash >= FOX.packGapMs) {
          packLastDash = time;
          this.s = 'aim';
          this.stateUntil = time + FOX.aimMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.halt();
          this.skin?.face(this.aim);
          break;
        }
        const a = Math.atan2(this.y - player.y, this.x - player.x) + this.turn * 0.5;
        this.moveToward(player.x + Math.cos(a) * FOX.circle, player.y + Math.sin(a) * FOX.circle, this.stats.speed * (d > FOX.circle * 1.5 ? 1 : 0.7));
        if (!body.blocked.none) this.turn *= -1;
        break;
      }
      case 'aim': {
        const p = 1 - (this.stateUntil - time) / FOX.aimMs;
        this.drawLineTelegraph(this.aim, (FOX.dashSpeed * FOX.dashMs) / 1000 + 6, FOX.width * this.size, p);
        this.setFlipX(Math.cos(this.aim) < 0);
        if (this.skin) this.skin.pose = p < 0.4 ? 0 : 1; // 점점 낮게 웅크린다
        else this.setScale((1 + p * 0.1) * this.size, (1 - p * 0.2) * this.size);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.setScale(this.size);
        this.hit = false;
        this.s = 'dash';
        this.stateUntil = time + FOX.dashMs;
        break;
      }
      case 'dash':
        if (this.skin) this.skin.pose = this.stateUntil - time > FOX.dashMs / 2 ? 2 : 3;
        body.setVelocity(Math.cos(this.aim) * FOX.dashSpeed, Math.sin(this.aim) * FOX.dashSpeed);
        if (!this.hit && d <= this.radius + 7) {
          this.hit = true;
          player.hurt(this.stats.atk, this.x - Math.cos(this.aim) * 8, this.y - Math.sin(this.aim) * 8);
        }
        if (time >= this.stateUntil || !body.blocked.none) {
          this.s = 'flee';
          if (this.skin) this.skin.pose = null;
          this.stateUntil = time + FOX.fleeMs;
          this.readyAt = time + FOX.fleeMs + FOX.cooldownMs + Math.random() * 700;
          this.turn = Math.random() < 0.5 ? 1 : -1;
        }
        break;
      case 'flee': {
        // 지친 채로 잠깐 멈췄다가 물러난다
        if (this.stateUntil - time > FOX.fleeMs * 0.55) this.halt();
        else this.moveToward(this.x * 2 - player.x, this.y * 2 - player.y, this.stats.speed);
        if (time >= this.stateUntil) this.s = 'circle';
        break;
      }
    }
  }

  protected interrupt() {
    this.setScale(this.size);
    if (this.skin) this.skin.pose = null;
    this.s = 'circle';
    this.readyAt = this.scene.time.now + FOX.cooldownMs;
  }

  protected onHurt() {
    if (this.s !== 'aim') return;
    this.telegraph.clear();
    this.interrupt();
  }
}

type BearState = 'chase' | 'slam' | 'chargeWind' | 'charge' | 'recover';

/** 서리 곰: 느리게 다가와 앞을 내리찍는다. 거리가 벌어지면 곧장 들이받는다. 맞아도 하던 일을 멈추지 않는다 */
export class Bear extends Enemy {
  readonly kind = 'bear';
  private s: BearState = 'chase';
  private stateUntil = 0;
  private readyAt = 0;
  private aim = 0;
  private hit = false;
  /** 이곳으로 곧장 간다 (화톳불을 덮치는 곰) */
  lure: { x: number; y: number } | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = BEAR.stats) {
    super(scene, x, y, 'bear', stats, host);
    // 맞는 범위보다 몸통을 작게: 한 칸짜리 길에 끼지 않는다
    const r = BEAR.bodyRadius;
    (this.body as Phaser.Physics.Arcade.Body).setCircle(r, this.width / 2 - r, this.height - r * 2 - 1);
    this.readyAt = scene.time.now + 600 + Math.random() * 600;
  }

  private begin(s: BearState, until: number, player: Player) {
    this.s = s;
    this.stateUntil = until;
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    this.skin?.face(this.aim);
    this.halt();
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = dist(this.x, this.y, player.x, player.y);
    const k = this.size;
    switch (this.s) {
      case 'chase':
        if (player.dead) {
          this.halt();
          break;
        }
        if (this.lure) {
          this.moveToward(this.lure.x, this.lure.y, this.stats.speed * 1.15);
          break;
        }
        if (time >= this.readyAt && d <= BEAR.slam.range * k) {
          this.begin('slam', time + BEAR.slam.windup, player);
          this.skin?.attack(BEAR.slam.windup + 420, this.aim, { hitAt: BEAR.slam.windup });
          break;
        }
        if (time >= this.readyAt && d >= BEAR.charge.from && d <= BEAR.charge.to * Math.max(1, k * 0.8)) {
          this.begin('chargeWind', time + BEAR.charge.windup, player);
          if (this.skin) this.skin.slump = 1; // 고개를 낮추고 노려본다
          break;
        }
        if (d > BEAR.slam.range * k * 0.7) this.moveToward(player.x, player.y, this.stats.speed);
        else this.halt();
        break;
      case 'slam': {
        const x = this.x + Math.cos(this.aim) * BEAR.slam.ahead * k;
        const y = this.y + Math.sin(this.aim) * BEAR.slam.ahead * k;
        const r = BEAR.slam.radius * k;
        this.drawCircleTelegraph(x, y, r, 1 - (this.stateUntil - time) / BEAR.slam.windup);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        sfx('slam');
        fxOf(this.scene).play('shock', 'ice', x, y, { size: r * 2.1, depth: 1.8 });
        if (k > 1.3) this.scene.cameras.main.shake(140, 0.005);
        if (dist(x, y, player.x, player.y) <= r + 3) player.hurt(this.stats.atk, this.x, this.y);
        this.rest(time);
        break;
      }
      case 'chargeWind':
        this.drawLineTelegraph(this.aim, BEAR.charge.length, BEAR.charge.width * k, 1 - (this.stateUntil - time) / BEAR.charge.windup);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.hit = false;
        this.s = 'charge';
        if (this.skin) Object.assign(this.skin, { slump: null, running: true });
        this.stateUntil = time + (BEAR.charge.length / BEAR.charge.speed) * 1000;
        break;
      case 'charge':
        body.setVelocity(Math.cos(this.aim) * BEAR.charge.speed, Math.sin(this.aim) * BEAR.charge.speed);
        if (!this.hit && d <= this.radius + 8) {
          this.hit = true;
          player.hurt(this.stats.atk * BEAR.charge.mult, this.x - Math.cos(this.aim) * 8, this.y - Math.sin(this.aim) * 8);
        }
        if (time >= this.stateUntil || !body.blocked.none) this.rest(time);
        break;
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.s = 'chase';
        break;
    }
  }

  private rest(time: number) {
    this.halt();
    if (this.skin) Object.assign(this.skin, { slump: null, running: false });
    this.s = 'recover';
    this.stateUntil = time + BEAR.recover;
    this.readyAt = time + BEAR.recover + BEAR.cooldownMs + Math.random() * 500;
  }

  protected interrupt() {
    this.rest(this.scene.time.now);
  }
}
