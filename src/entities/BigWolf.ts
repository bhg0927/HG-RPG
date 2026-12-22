import Phaser from 'phaser';
import { BIGWOLF, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import { Enemy } from './Enemy';
import type { ChiefHost } from './GoblinChief';
import type { Player } from './Player';

type St = 'chase' | 'bite' | 'pounceWind' | 'pounceJump' | 'dashWind' | 'dashing' | 'howl' | 'recover';

/**
 * 거대 늑대 「잿빛 송곳니」 (검은 숲 보스)
 * - 물어뜯기: 짧은 부채꼴 예고 → 2번 연속 (2단계 3번)
 * - 덮치기: 플레이어 자리에 원형 예고 → 뛰어올라 착지
 * - 질주: 직선 예고 → 빠르게 관통. 2단계에선 방향을 틀어 한 번 더
 * - 체력 70%·35%에서 울부짖어 늑대 무리를 부른다, 50% 이하에서 분노
 * 족장과 달리 멍해지는 틈이 짧다 → 구르기 타이밍이 중요
 */
export class BigWolf extends Enemy {
  readonly kind = 'bigwolf';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private target = { x: 0, y: 0 };
  private from = { x: 0, y: 0 };
  private phase = 1;
  private howlsDone = 0;
  private bitesLeft = 0;
  private dashesLeft = 0;
  private dashHit = false;
  private lastAttack = '';

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly bossHost: ChiefHost, stats: EnemyStats = BIGWOLF.stats) {
    super(scene, x, y, 'bigwolf', stats, bossHost);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 110;
    this.nextAttackAt = scene.time.now + 1000;
  }

  private get pace() {
    return (this.phase === 2 ? 1.3 : 1) * this.ragePace;
  }

  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  protected think(time: number, _delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    if (this.phase === 1 && ratio <= BIGWOLF.phase2) {
      this.phase = 2;
      this.setBaseTint(0xffb0a0);
      this.bossHost.onBossPhase(2);
    }
    const calm = this.s === 'chase' || this.s === 'recover';
    if (calm && this.howlsDone < BIGWOLF.howlAt.length && ratio <= BIGWOLF.howlAt[this.howlsDone]) {
      this.howlsDone++;
      this.halt();
      this.enter('howl', time, 900);
      this.skin?.howl(900, this.flipX ? Math.PI : 0);
      this.scene.cameras.main.shake(400, 0.007);
      this.scene.tweens.add({ targets: this, scaleY: 1.2, yoyo: true, duration: 220, repeat: 1 });
    }

    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'chase':
        if (player.dead) {
          this.halt();
          break;
        }
        if (time >= this.nextAttackAt) {
          this.chooseAttack(time, d, player);
          break;
        }
        if (d > BIGWOLF.bite.range - 6) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'bite': {
        const total = (this.bitesLeft === this.maxBites() ? BIGWOLF.bite.windup : BIGWOLF.bite.gap + 160) / this.pace;
        const progress = 1 - (this.stateUntil - time) / total;
        this.drawSectorTelegraph(this.aim, BIGWOLF.bite.reach, BIGWOLF.bite.halfAngle, progress);
        this.halt();
        if (time >= this.stateUntil) {
          this.biteStrike(player);
          this.bitesLeft--;
          if (this.bitesLeft > 0) {
            this.aim = Math.atan2(player.y - this.y, player.x - this.x);
            this.setFlipX(Math.cos(this.aim) < 0);
            this.enter('bite', time, (BIGWOLF.bite.gap + 160) / this.pace);
            this.skin?.attack(((BIGWOLF.bite.gap + 160) / this.pace) * 1.3, this.aim);
          } else {
            this.enter('recover', time, BIGWOLF.recover / this.pace);
          }
        }
        break;
      }

      case 'pounceWind': {
        const progress = 1 - (this.stateUntil - time) / (BIGWOLF.pounce.windup / this.pace);
        this.drawCircleTelegraph(this.target.x, this.target.y, BIGWOLF.pounce.radius, progress);
        this.setScale(1 + progress * 0.08, 1 - progress * 0.18);
        this.halt();
        if (time >= this.stateUntil) {
          this.from = { x: this.x, y: this.y };
          this.enter('pounceJump', time, BIGWOLF.pounce.jump);
          this.skin?.attack(BIGWOLF.pounce.jump * 1.4, this.aim);
          this.body2().setVelocity(((this.target.x - this.x) * 1000) / BIGWOLF.pounce.jump, ((this.target.y - this.y) * 1000) / BIGWOLF.pounce.jump);
          this.setScale(0.92, 1.12);
        }
        break;
      }

      case 'pounceJump': {
        const progress = 1 - (this.stateUntil - time) / BIGWOLF.pounce.jump;
        this.drawCircleTelegraph(this.target.x, this.target.y, BIGWOLF.pounce.radius, 1);
        this.setOrigin(0.5, 0.8 + Math.sin(Math.min(1, progress) * Math.PI) * 1.1);
        if (time >= this.stateUntil) this.land(time, player);
        break;
      }

      case 'dashWind': {
        const total = (this.dashesLeft === this.maxDashes() ? BIGWOLF.dash.windup : BIGWOLF.dash.windup * 0.75) / this.pace;
        const progress = 1 - (this.stateUntil - time) / total;
        this.drawLineTelegraph(this.aim, BIGWOLF.dash.length, BIGWOLF.dash.width, progress);
        this.halt();
        this.x += Math.sin(time * 0.09) * 0.3;
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.from = { x: this.x, y: this.y };
          this.dashHit = false;
          this.enter('dashing', time, (BIGWOLF.dash.length / BIGWOLF.dash.speed) * 1000 + 60);
        }
        break;
      }

      case 'dashing': {
        const body = this.body2();
        body.setVelocity(Math.cos(this.aim) * BIGWOLF.dash.speed, Math.sin(this.aim) * BIGWOLF.dash.speed);
        if (!this.dashHit && d <= this.radius + 8) {
          this.dashHit = true;
          player.hurt(this.stats.atk * BIGWOLF.dash.mult, this.x - Math.cos(this.aim) * 10, this.y - Math.sin(this.aim) * 10);
        }
        this.afterimage();
        const travelled = Phaser.Math.Distance.Between(this.from.x, this.from.y, this.x, this.y);
        if (!body.blocked.none || travelled >= BIGWOLF.dash.length || time >= this.stateUntil) {
          this.halt();
          this.dashesLeft--;
          if (this.dashesLeft > 0 && !player.dead) {
            this.aim = Math.atan2(player.y - this.y, player.x - this.x);
            this.setFlipX(Math.cos(this.aim) < 0);
            this.enter('dashWind', time, (BIGWOLF.dash.windup * 0.75) / this.pace);
            this.skin?.face(this.aim);
          } else {
            this.enter('recover', time, (BIGWOLF.recover + 250) / this.pace);
          }
        }
        break;
      }

      case 'howl':
        this.halt();
        if (time >= this.stateUntil) {
          this.bossHost.summonMinions(this.x, this.y);
          this.enter('chase', time, 0);
          this.nextAttackAt = time + 700;
        }
        break;

      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.enter('chase', time, 0);
        break;
    }
  }

  private maxBites() {
    return this.phase === 2 ? 3 : 2;
  }
  private maxDashes() {
    return this.phase === 2 ? 2 : 1;
  }

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.stateUntil = time + ms;
    if (this.skin) this.skin.running = s === 'dashing' || (s === 'chase' && this.phase === 2);
    if (s === 'chase' || s === 'recover') {
      this.setAngle(0);
      this.setScale(1);
      this.setOrigin(0.5, 0.8);
    }
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) {
      this.nextAttackAt = time + Phaser.Math.Between(350, 750) / this.pace;
    }
  }

  private chooseAttack(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    let pick: 'bite' | 'pounce' | 'dash';
    if (d <= BIGWOLF.bite.range + 4) pick = Math.random() < 0.65 ? 'bite' : 'pounce';
    else if (d > 80) pick = Math.random() < 0.6 ? 'dash' : 'pounce';
    else pick = Math.random() < 0.5 ? 'pounce' : 'dash';
    if (pick === this.lastAttack && pick !== 'bite') pick = pick === 'dash' ? 'pounce' : 'dash';
    this.lastAttack = pick;
    this.halt();
    this.skin?.face(this.aim);
    if (pick === 'bite') {
      this.skin?.attack((BIGWOLF.bite.windup / this.pace) * 1.3, this.aim);
      this.bitesLeft = this.maxBites();
      this.enter('bite', time, BIGWOLF.bite.windup / this.pace);
    } else if (pick === 'pounce') {
      this.target = { x: player.x, y: player.y };
      this.enter('pounceWind', time, BIGWOLF.pounce.windup / this.pace);
    } else {
      this.dashesLeft = this.maxDashes();
      this.enter('dashWind', time, BIGWOLF.dash.windup / this.pace);
    }
    this.nextAttackAt = Number.POSITIVE_INFINITY;
  }

  private biteStrike(player: Player) {
    this.telegraph.clear();
    if (inSector(this, this.aim, player, BIGWOLF.bite.reach, BIGWOLF.bite.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
    const fx = this.scene.add
      .image(this.x + Math.cos(this.aim) * 16, this.y - 4 + Math.sin(this.aim) * 16, 'enemy-slash')
      .setRotation(this.aim)
      .setScale(1.1, 0.8)
      .setDepth(this.y + 1);
    this.scene.tweens.add({ targets: fx, alpha: 0, duration: 180, onComplete: () => fx.destroy() });
    this.body2().setVelocity(Math.cos(this.aim) * 110, Math.sin(this.aim) * 110);
    this.scene.time.delayedCall(80, () => this.alive && this.halt());
  }

  private land(time: number, player: Player) {
    this.setOrigin(0.5, 0.8).setScale(1.15, 0.88);
    this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 200 });
    this.halt();
    this.telegraph.clear();
    this.scene.cameras.main.shake(160, 0.008);
    if (Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y) <= BIGWOLF.pounce.radius + 4) {
      player.hurt(this.stats.atk * BIGWOLF.pounce.mult, this.target.x, this.target.y);
    }
    const ring = this.scene.add.circle(this.x, this.y, 6).setStrokeStyle(3, 0xc8c0b0, 1).setDepth(2);
    this.scene.tweens.add({ targets: ring, radius: BIGWOLF.pounce.radius + 6, alpha: 0, duration: 280, onComplete: () => ring.destroy() });
    this.enter('recover', time, BIGWOLF.recover / this.pace);
  }

  private afterimage() {
    if (this.skin) {
      this.skin.ghost(0x8090b0);
      return;
    }
    const img = this.scene.add
      .image(this.x, this.y, 'bigwolf')
      .setOrigin(this.originX, this.originY)
      .setFlipX(this.flipX)
      .setAlpha(0.35)
      .setTint(0x8090b0)
      .setDepth(this.y - 1);
    this.scene.tweens.add({ targets: img, alpha: 0, duration: 200, onComplete: () => img.destroy() });
  }
}
