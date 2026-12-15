import Phaser from 'phaser';
import { CHIEF, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import { Enemy, type EnemyHost } from './Enemy';
import type { Player } from './Player';

export interface ChiefHost extends EnemyHost {
  summonMinions(x: number, y: number): void;
  onBossPhase(phase: number): void;
}

type St = 'chase' | 'cleave' | 'cleave2' | 'slamWind' | 'slamJump' | 'chargeWind' | 'charging' | 'stunned' | 'recover' | 'roar';

/**
 * 고블린 족장 (변경 초원 보스)
 * - 대도 휘두르기: 부채꼴 예고 → 베기 (2단계에선 한 번 더)
 * - 내려찍기: 플레이어 자리에 원형 예고 → 뛰어올라 착지
 * - 돌진: 직선 예고 → 돌진. 벽에 부딪히거나 끝나면 잠깐 멍해진다 (반격 기회)
 * - 체력 65%, 30%에서 함성 + 졸개 소환, 50%에서 분노(빨라짐)
 */
export class GoblinChief extends Enemy {
  readonly kind = 'chief';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private target = { x: 0, y: 0 };
  private from = { x: 0, y: 0 };
  private phase = 1;
  private summonsDone = 0;
  private chargeHit = false;
  private lastAttack = '';
  private stars?: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly chiefHost: ChiefHost, stats: EnemyStats = CHIEF.stats) {
    super(scene, x, y, 'chief', stats, chiefHost);
    this.staggerable = false;
    this.showHpBar = false;
    this.aggroRange = 120;
    this.nextAttackAt = scene.time.now + 1200;
  }

  private get pace() {
    return this.phase === 2 ? 1.25 : 1;
  }

  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  protected think(time: number, _delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    if (this.phase === 1 && ratio <= CHIEF.phase2) {
      this.phase = 2;
      this.setTint(0xff9a8a);
      this.chiefHost.onBossPhase(2);
    }
    const canInterrupt = this.s === 'chase' || this.s === 'recover';
    if (canInterrupt && this.summonsDone < CHIEF.summonAt.length && ratio <= CHIEF.summonAt[this.summonsDone]) {
      this.summonsDone++;
      this.enter('roar', time, 800);
      this.halt();
      this.scene.cameras.main.shake(300, 0.008);
      this.scene.tweens.add({ targets: this, scaleX: 1.15, scaleY: 1.15, yoyo: true, duration: 200, repeat: 1 });
    }

    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);

    switch (this.s) {
      case 'chase': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (time >= this.nextAttackAt) {
          this.chooseAttack(time, d, player);
          break;
        }
        if (d > CHIEF.cleave.range - 6) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;
      }

      case 'cleave':
      case 'cleave2': {
        const total = this.s === 'cleave' ? CHIEF.cleave.windup : CHIEF.cleave.windup2;
        const progress = 1 - (this.stateUntil - time) / (total / this.pace);
        this.drawSectorTelegraph(this.aim, CHIEF.cleave.reach, CHIEF.cleave.halfAngle, progress);
        this.setAngle((Math.cos(this.aim) < 0 ? 1 : -1) * progress * 14);
        this.halt();
        if (time >= this.stateUntil) {
          this.cleaveStrike(player);
          if (this.s === 'cleave' && this.phase === 2) {
            this.aim = Math.atan2(player.y - this.y, player.x - this.x);
            this.setFlipX(Math.cos(this.aim) < 0);
            this.enter('cleave2', time, CHIEF.cleave.windup2 / this.pace);
          } else {
            this.enter('recover', time, CHIEF.recover / this.pace);
          }
        }
        break;
      }

      case 'slamWind': {
        const progress = 1 - (this.stateUntil - time) / (CHIEF.slam.windup / this.pace);
        this.drawCircleTelegraph(this.target.x, this.target.y, CHIEF.slam.radius, progress);
        this.setScale(1 + progress * 0.1, 1 - progress * 0.2);
        this.halt();
        if (time >= this.stateUntil) {
          this.from = { x: this.x, y: this.y };
          this.enter('slamJump', time, CHIEF.slam.jump);
          const vx = ((this.target.x - this.x) * 1000) / CHIEF.slam.jump;
          const vy = ((this.target.y - this.y) * 1000) / CHIEF.slam.jump;
          this.body2().setVelocity(vx, vy);
          this.setScale(0.9, 1.15);
        }
        break;
      }

      case 'slamJump': {
        const progress = 1 - (this.stateUntil - time) / CHIEF.slam.jump;
        this.drawCircleTelegraph(this.target.x, this.target.y, CHIEF.slam.radius, 1);
        this.setOrigin(0.5, 0.8 + Math.sin(Math.min(1, progress) * Math.PI) * 1.2);
        if (time >= this.stateUntil) this.land(time, player);
        break;
      }

      case 'chargeWind': {
        const progress = 1 - (this.stateUntil - time) / (CHIEF.charge.windup / this.pace);
        this.drawLineTelegraph(progress);
        this.halt();
        this.x += Math.sin(time * 0.08) * 0.3; // 부들부들
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.from = { x: this.x, y: this.y };
          this.chargeHit = false;
          this.enter('charging', time, (CHIEF.charge.length / CHIEF.charge.speed) * 1000 + 80);
          this.body2().setVelocity(Math.cos(this.aim) * CHIEF.charge.speed, Math.sin(this.aim) * CHIEF.charge.speed);
        }
        break;
      }

      case 'charging': {
        const body = this.body2();
        body.setVelocity(Math.cos(this.aim) * CHIEF.charge.speed, Math.sin(this.aim) * CHIEF.charge.speed);
        if (!this.chargeHit && d <= this.radius + 7) {
          this.chargeHit = true;
          player.hurt(this.stats.atk * CHIEF.charge.mult, this.x - Math.cos(this.aim) * 10, this.y - Math.sin(this.aim) * 10);
        }
        if (time % 3 < 1) this.dust(1);
        const travelled = Phaser.Math.Distance.Between(this.from.x, this.from.y, this.x, this.y);
        const bumped = !body.blocked.none;
        if (bumped || travelled >= CHIEF.charge.length || time >= this.stateUntil) {
          this.halt();
          if (bumped) this.scene.cameras.main.shake(160, 0.006);
          this.stun(time, bumped ? CHIEF.charge.stun * 1.3 : CHIEF.charge.stun);
        }
        break;
      }

      case 'stunned':
        this.halt();
        this.stars?.setPosition(this.x, this.y - 22);
        if (time >= this.stateUntil) {
          this.stars?.destroy();
          this.stars = undefined;
          this.enter('chase', time, 0);
        }
        break;

      case 'roar':
        this.halt();
        if (time >= this.stateUntil) {
          this.chiefHost.summonMinions(this.x, this.y);
          this.enter('chase', time, 0);
          this.nextAttackAt = time + 600;
        }
        break;

      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.enter('chase', time, 0);
        break;
    }
  }

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.stateUntil = time + ms;
    if (s === 'chase' || s === 'recover') {
      this.setAngle(0);
      this.setScale(1);
    }
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) {
      this.nextAttackAt = time + Phaser.Math.Between(450, 900) / this.pace;
    }
  }

  private chooseAttack(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    let pick: 'cleave' | 'slam' | 'charge';
    if (d <= CHIEF.cleave.range + 4) pick = Math.random() < 0.7 ? 'cleave' : 'slam';
    else if (d > 70) pick = Math.random() < 0.55 ? 'charge' : 'slam';
    else pick = Math.random() < 0.5 ? 'slam' : 'charge';
    if (pick === this.lastAttack && pick !== 'cleave') pick = pick === 'charge' ? 'slam' : 'charge';
    this.lastAttack = pick;
    this.halt();

    if (pick === 'cleave') {
      this.enter('cleave', time, CHIEF.cleave.windup / this.pace);
    } else if (pick === 'slam') {
      this.target = { x: player.x, y: player.y };
      this.enter('slamWind', time, CHIEF.slam.windup / this.pace);
    } else {
      this.enter('chargeWind', time, CHIEF.charge.windup / this.pace);
    }
    this.nextAttackAt = Number.POSITIVE_INFINITY; // 공격이 끝나고 다시 정한다
  }

  private cleaveStrike(player: Player) {
    this.telegraph.clear();
    this.setAngle(0);
    if (inSector(this, this.aim, player, CHIEF.cleave.reach, CHIEF.cleave.halfAngle, 5)) {
      player.hurt(this.stats.atk, this.x, this.y);
    }
    const fx = this.scene.add
      .image(this.x + Math.cos(this.aim) * 16, this.y - 4 + Math.sin(this.aim) * 16, 'enemy-slash')
      .setRotation(this.aim)
      .setScale(1.4)
      .setDepth(this.y + 1);
    this.scene.tweens.add({ targets: fx, alpha: 0, duration: 220, onComplete: () => fx.destroy() });
    this.body2().setVelocity(Math.cos(this.aim) * 80, Math.sin(this.aim) * 80);
    this.scene.time.delayedCall(90, () => this.alive && this.halt());
  }

  private land(time: number, player: Player) {
    this.setOrigin(0.5, 0.8).setScale(1.2, 0.85);
    this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 220 });
    this.halt();
    this.telegraph.clear();
    this.scene.cameras.main.shake(180, 0.009);
    const hitD = Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y);
    if (hitD <= CHIEF.slam.radius + 4) player.hurt(this.stats.atk * CHIEF.slam.mult, this.target.x, this.target.y);
    const ring = this.scene.add.circle(this.x, this.y, 6).setStrokeStyle(3, 0xd8c08a, 1).setDepth(2);
    this.scene.tweens.add({ targets: ring, radius: CHIEF.slam.radius + 6, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    this.dust(8);
    this.enter('recover', time, (CHIEF.recover + 200) / this.pace);
  }

  private stun(time: number, ms: number) {
    this.enter('stunned', time, ms);
    this.stars = this.scene.add
      .text(this.x, this.y - 22, '✦ ✦', { fontFamily: 'monospace', fontSize: '8px', color: '#ffe680', stroke: '#000', strokeThickness: 2 })
      .setOrigin(0.5)
      .setResolution(4)
      .setDepth(9999);
  }

  private drawLineTelegraph(progress: number) {
    const g = this.telegraph;
    g.clear();
    const c = Math.cos(this.aim);
    const sn = Math.sin(this.aim);
    const hw = CHIEF.charge.width / 2;
    const quad = (len: number) => [
      { x: this.x - sn * hw, y: this.y + c * hw },
      { x: this.x + sn * hw, y: this.y - c * hw },
      { x: this.x + sn * hw + c * len, y: this.y - c * hw + sn * len },
      { x: this.x - sn * hw + c * len, y: this.y + c * hw + sn * len },
    ];
    g.fillStyle(0xff3030, 0.18).fillPoints(quad(CHIEF.charge.length), true);
    g.fillStyle(0xff3030, 0.35).fillPoints(quad(CHIEF.charge.length * Phaser.Math.Clamp(progress, 0, 1)), true);
    g.lineStyle(1, 0xff5050, 0.9).strokePoints(quad(CHIEF.charge.length), true);
  }

  private dust(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-8, 8), this.y + Phaser.Math.Between(-2, 2), 'px').setTint(0xc9b78e).setDepth(2);
      this.scene.tweens.add({ targets: p, y: p.y - Phaser.Math.Between(4, 10), alpha: 0, duration: 400, onComplete: () => p.destroy() });
    }
  }

  protected onHurt() {
    // 공중에 있을 때 맞아도 그림 위치는 그대로 (행동은 끊기지 않음)
  }

  destroy(fromScene?: boolean) {
    this.stars?.destroy();
    super.destroy(fromScene);
  }
}
