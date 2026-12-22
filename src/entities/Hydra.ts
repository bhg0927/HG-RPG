import Phaser from 'phaser';
import { HYDRA, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import { Enemy } from './Enemy';
import type { ChiefHost } from './GoblinChief';
import type { Player } from './Player';

type St = 'chase' | 'bite' | 'spitWind' | 'sink' | 'hidden' | 'emerge' | 'stuck' | 'roar' | 'recover';

/**
 * 늪의 히드라 「세 머리」 (안개 늪 보스)
 * - 물어뜯기: 머리들이 번갈아 부채꼴로 (2단계 3번)
 * - 독 뱉기: 부채꼴로 독 덩어리 3개 (2단계 5개), 떨어진 자리에 독 웅덩이
 * - 잠수: 진흙 속으로 사라졌다가 플레이어 자리에 원형 예고 → 솟아오름.
 *   솟아오른 직후 머리가 땅에 박혀 1.6초 무방비 (받는 피해 ×1.4) → 반격 기회
 * - 체력 66%·33%에서 독두꺼비 소환, 50% 이하에서 빨라진다
 */
export class Hydra extends Enemy {
  readonly kind = 'hydra';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private phase = 1;
  private summonsDone = 0;
  private bitesLeft = 0;
  private lastAttack = '';
  private sinceDive = 0;
  private target = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly bossHost: ChiefHost, stats: EnemyStats = HYDRA.stats) {
    super(scene, x, y, 'hydra', stats, bossHost);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 120;
    this.exposeMult = HYDRA.stuckDamageMult;
    this.nextAttackAt = scene.time.now + 1200;
  }

  private get pace() {
    return (this.phase === 2 ? 1.25 : 1) * this.ragePace;
  }

  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  protected think(time: number, _delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    if (this.phase === 1 && ratio <= HYDRA.phase2) {
      this.phase = 2;
      this.setBaseTint(0xd0ffb0);
      this.bossHost.onBossPhase(2);
    }
    const calm = this.s === 'chase' || this.s === 'recover';
    if (calm && this.summonsDone < HYDRA.summonAt.length && ratio <= HYDRA.summonAt[this.summonsDone]) {
      this.summonsDone++;
      this.halt();
      this.enter('roar', time, 900);
      this.scene.cameras.main.shake(400, 0.007);
      this.scene.tweens.add({ targets: this, scaleY: 1.15, yoyo: true, duration: 200, repeat: 1 });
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
        if (d > HYDRA.bite.range - 6) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'bite': {
        const total = (this.bitesLeft === this.maxBites() ? HYDRA.bite.windup : HYDRA.bite.gap + 200) / this.pace;
        const p = 1 - (this.stateUntil - time) / total;
        this.drawSectorTelegraph(this.aim, HYDRA.bite.reach, HYDRA.bite.halfAngle, p);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (inSector(this, this.aim, player, HYDRA.bite.reach, HYDRA.bite.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
          const fx = this.scene.add
            .image(this.x + Math.cos(this.aim) * 22, this.y - 6 + Math.sin(this.aim) * 22, 'enemy-slash')
            .setRotation(this.aim)
            .setScale(1.2, 0.9)
            .setTint(0xb8ff8a)
            .setDepth(this.y + 1);
          this.scene.tweens.add({ targets: fx, alpha: 0, duration: 200, onComplete: () => fx.destroy() });
          this.bitesLeft--;
          if (this.bitesLeft > 0 && !player.dead) {
            // 다음 머리는 조금 다른 각도에서
            this.aim = Math.atan2(player.y - this.y, player.x - this.x) + (this.bitesLeft % 2 ? 0.35 : -0.35);
            this.setFlipX(Math.cos(this.aim) < 0);
            this.enter('bite', time, (HYDRA.bite.gap + 200) / this.pace);
          } else {
            this.enter('recover', time, HYDRA.recover / this.pace);
          }
        }
        break;
      }

      case 'spitWind': {
        const p = 1 - (this.stateUntil - time) / (HYDRA.spit.windup / this.pace);
        this.halt();
        this.setScale(1 - p * 0.06, 1 + p * 0.1);
        if (time >= this.stateUntil) {
          this.setScale(1);
          this.spit(player);
          this.enter('recover', time, (HYDRA.recover + 300) / this.pace);
        }
        break;
      }

      case 'sink': {
        const p = 1 - (this.stateUntil - time) / HYDRA.dive.sinkMs;
        this.halt();
        this.setScale(1 + p * 0.2, Math.max(0.05, 1 - p));
        if (time >= this.stateUntil) {
          this.bossHost.poisonPool?.(this.x, this.y, 18, 4000, this.stats.atk);
          this.setVisible(false);
          this.untargetable = true;
          this.body2().enable = false;
          this.enter('hidden', time, HYDRA.dive.hiddenMs / this.pace);
        }
        break;
      }

      case 'hidden':
        if (time >= this.stateUntil) {
          this.target = { x: player.x, y: player.y };
          this.enter('emerge', time, HYDRA.dive.emergeMs / this.pace);
        }
        break;

      case 'emerge': {
        const p = 1 - (this.stateUntil - time) / (HYDRA.dive.emergeMs / this.pace);
        this.drawCircleTelegraph(this.target.x, this.target.y, HYDRA.dive.radius, p);
        // 땅이 들썩인다
        if (Math.random() < 0.3) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * HYDRA.dive.radius;
          const bub = this.scene.add.image(this.target.x + Math.cos(a) * r, this.target.y + Math.sin(a) * r * 0.7, 'px').setTint(0x6a8a40).setDepth(2);
          this.scene.tweens.add({ targets: bub, y: bub.y - 5, alpha: 0, duration: 300, onComplete: () => bub.destroy() });
        }
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.setPosition(this.target.x, this.target.y);
          this.body2().enable = true;
          this.body2().reset(this.target.x, this.target.y);
          this.setVisible(true).setScale(1.2, 0.3);
          this.untargetable = false;
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 220, ease: 'Back.easeOut' });
          this.scene.cameras.main.shake(220, 0.01);
          if (!player.dead && Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) <= HYDRA.dive.radius + 3) {
            player.hurt(this.stats.atk * HYDRA.dive.mult, this.x, this.y);
          }
          const ring = this.scene.add.circle(this.x, this.y, 6).setStrokeStyle(4, 0x8ab84a, 1).setDepth(2);
          this.scene.tweens.add({ targets: ring, radius: HYDRA.dive.radius + 6, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
          // 머리가 땅에 박힘 → 무방비
          this.exposed = true;
          this.bossHost.onBossPhase(-1);
          this.enter('stuck', time, HYDRA.dive.stuckMs);
        }
        break;
      }

      case 'stuck':
        this.halt();
        this.angle = Math.sin(time * 0.04) * 4;
        if (time >= this.stateUntil) {
          this.exposed = false;
          this.angle = 0;
          this.enter('chase', time, 0);
          this.nextAttackAt = time + 500;
        }
        break;

      case 'roar':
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

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.stateUntil = time + ms;
    if (s === 'chase' || s === 'recover') this.setScale(1);
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) {
      this.nextAttackAt = time + Phaser.Math.Between(450, 900) / this.pace;
    }
  }

  private chooseAttack(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    let pick: 'bite' | 'spit' | 'dive';
    if (this.sinceDive >= 3) pick = 'dive';
    else if (d <= HYDRA.bite.range + 4) pick = Math.random() < 0.6 ? 'bite' : 'dive';
    else if (d > 80) pick = Math.random() < 0.6 ? 'spit' : 'dive';
    else pick = Math.random() < 0.5 ? 'spit' : 'dive';
    if (pick === this.lastAttack && pick !== 'bite') pick = pick === 'spit' ? 'dive' : 'spit';
    this.lastAttack = pick;
    this.sinceDive = pick === 'dive' ? 0 : this.sinceDive + 1;
    this.halt();
    if (pick === 'bite') {
      this.bitesLeft = this.maxBites();
      this.enter('bite', time, HYDRA.bite.windup / this.pace);
    } else if (pick === 'spit') {
      this.enter('spitWind', time, HYDRA.spit.windup / this.pace);
    } else {
      this.enter('sink', time, HYDRA.dive.sinkMs);
    }
    this.nextAttackAt = Number.POSITIVE_INFINITY;
  }

  /** 부채꼴로 독 덩어리를 뱉는다. 날아가다 플레이어에 닿거나 끝에서 웅덩이가 된다 */
  private spit(player: Player) {
    const scene = this.scene;
    const n = this.phase === 2 ? HYDRA.spit.countP2 : HYDRA.spit.count;
    const base = Math.atan2(player.y - this.y, player.x - this.x);
    const sx = this.x;
    const sy = this.y - 10;
    const atk = this.stats.atk;
    for (let i = 0; i < n; i++) {
      const ang = base + (i - (n - 1) / 2) * HYDRA.spit.spread;
      const dist = 150;
      const ex = sx + Math.cos(ang) * dist;
      const ey = sy + Math.sin(ang) * dist;
      const blob = scene.add.image(sx, sy, 'spit').setDepth(9000);
      let hit = false;
      scene.tweens.add({
        targets: blob,
        x: ex,
        y: ey,
        duration: (dist / HYDRA.spit.speed) * 1000,
        onUpdate: () => {
          if (hit || player.dead) return;
          if (Phaser.Math.Distance.Between(blob.x, blob.y, player.x, player.y - 4) <= HYDRA.spit.radius) {
            hit = true;
            player.hurt(atk * 0.8, blob.x, blob.y);
            blob.destroy();
          }
        },
        onComplete: () => {
          if (!hit) {
            this.bossHost.poisonPool?.(blob.x, blob.y + 4, 11, HYDRA.spit.poolMs, atk);
            blob.destroy();
          }
        },
      });
    }
  }

  protected die() {
    this.exposed = false;
    this.untargetable = false;
    this.setVisible(true);
    super.die();
  }
}
