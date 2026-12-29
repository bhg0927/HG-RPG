import { mineTex } from '../scenes/lpcMineCute';
import Phaser from 'phaser';
import { GOLEM, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import { Enemy } from './Enemy';
import type { ChiefHost } from './GoblinChief';
import type { Player } from './Player';

type St = 'chase' | 'slam' | 'rockWind' | 'shockWind' | 'exposed' | 'roar' | 'recover';

/** 내려치기 그림 7장 가운데 5번째에서 땅을 친다: 예고 시간 × 이 값 = 동작 전체 */
const SMASH = 7 / 4;

/**
 * 광산의 골렘 「무쇠심장」 (버려진 광산 보스)
 * - 내려치기: 넓은 부채꼴 예고 → 묵직한 한 방
 * - 낙석: 플레이어 주변에 원형 예고 여러 개 → 돌이 떨어진다 (2단계 6개)
 * - 충격파: 자기 둘레 큰 원 예고 → 폭발 뒤 가슴의 심장석이 드러난다 (방어 무시, 받는 피해 ×1.6)
 *   → "피하고 나서 몰아친다"가 이 보스의 리듬
 * - 체력 66%·33%에서 땅을 울려 광산 몬스터를 부른다, 50% 이하에서 빨라진다
 * 방어력이 높아서 평소엔 잘 안 박힌다. 충격파 후 틈이 핵심.
 */
export class Golem extends Enemy {
  readonly kind = 'golem';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private phase = 1;
  private summonsDone = 0;
  private lastAttack = '';
  private sinceShock = 0;
  private core?: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly bossHost: ChiefHost, stats: EnemyStats = GOLEM.stats) {
    super(scene, x, y, 'golem', stats, bossHost);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 120;
    this.nextAttackAt = scene.time.now + 1300;
  }

  /** 심장석의 높이 */
  private get coreY() {
    if (!this.skin) return 8;
    return this.skin.texture.key.includes('cute-') ? 13 : 17; // 새 그림은 웅크리면 가슴이 더 낮다
  }

  private get pace() {
    return (this.phase === 2 ? 1.25 : 1) * this.ragePace;
  }

  protected think(time: number, _delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    if (this.phase === 1 && ratio <= GOLEM.phase2) {
      this.phase = 2;
      this.setBaseTint(0xffc0a0);
      this.bossHost.onBossPhase(2);
    }
    const calm = this.s === 'chase' || this.s === 'recover';
    if (calm && this.summonsDone < GOLEM.summonAt.length && ratio <= GOLEM.summonAt[this.summonsDone]) {
      this.summonsDone++;
      this.halt();
      this.enter('roar', time, 1000);
      this.skin?.attack(1000 * SMASH, this.aim);
      this.scene.cameras.main.shake(500, 0.008);
      this.scene.tweens.add({ targets: this, scaleY: 1.12, yoyo: true, duration: 240, repeat: 1 });
    }
    if (this.core) this.core.setPosition(this.x, this.y - this.coreY);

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
        if (d > GOLEM.slam.range - 6) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'slam': {
        const progress = 1 - (this.stateUntil - time) / (GOLEM.slam.windup / this.pace);
        this.drawSectorTelegraph(this.aim, GOLEM.slam.reach, GOLEM.slam.halfAngle, progress);
        this.setScale(1, 1 + progress * 0.1);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.setScale(1.1, 0.9);
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 200 });
          this.scene.cameras.main.shake(150, 0.008);
          if (inSector(this, this.aim, player, GOLEM.slam.reach, GOLEM.slam.halfAngle, 6)) player.hurt(this.stats.atk, this.x, this.y);
          const fx = this.scene.add
            .image(this.x + Math.cos(this.aim) * 20, this.y - 4 + Math.sin(this.aim) * 20, 'enemy-slash')
            .setRotation(this.aim)
            .setScale(1.4, 1)
            .setTint(0xd8c8a8)
            .setDepth(this.y + 1);
          this.scene.tweens.add({ targets: fx, alpha: 0, duration: 220, onComplete: () => fx.destroy() });
          this.dust(this.x + Math.cos(this.aim) * 26, this.y + Math.sin(this.aim) * 26, 6);
          this.enter('recover', time, GOLEM.recover / this.pace);
        }
        break;
      }

      case 'rockWind':
        this.halt();
        this.x += Math.sin(time * 0.06) * 0.2;
        if (time >= this.stateUntil) this.enter('recover', time, (GOLEM.recover + 300) / this.pace);
        break;

      case 'shockWind': {
        const progress = 1 - (this.stateUntil - time) / (GOLEM.shockwave.windup / this.pace);
        this.drawCircleTelegraph(this.x, this.y, GOLEM.shockwave.radius, progress);
        this.setScale(1 + progress * 0.06, 1 - progress * 0.12);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.setScale(1);
          this.scene.cameras.main.shake(260, 0.012);
          if (d <= GOLEM.shockwave.radius + 3) player.hurt(this.stats.atk * 1.2, this.x, this.y);
          const ring = this.scene.add.circle(this.x, this.y, 8).setStrokeStyle(4, 0xffb060, 1).setDepth(2);
          this.scene.tweens.add({ targets: ring, radius: GOLEM.shockwave.radius + 6, alpha: 0, duration: 340, onComplete: () => ring.destroy() });
          this.dust(this.x, this.y, 12);
          this.expose(time);
        }
        break;
      }

      case 'exposed':
        this.halt();
        if (this.core) this.core.setRadius(3 + Math.sin(time * 0.02) * 1);
        if (this.skin) this.skin.pose = 5; // 주먹을 땅에 짚은 채 숨을 고른다
        if (time >= this.stateUntil) this.unexpose(time);
        break;

      case 'roar':
        this.halt();
        if (time >= this.stateUntil) {
          this.bossHost.summonMinions(this.x, this.y);
          this.enter('chase', time, 0);
          this.nextAttackAt = time + 800;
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
    if (s === 'chase' || s === 'recover') this.setScale(1);
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) {
      this.nextAttackAt = time + Phaser.Math.Between(500, 1000) / this.pace;
    }
  }

  private chooseAttack(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    let pick: 'slam' | 'rock' | 'shock';
    // 충격파가 너무 오래 안 나오면 강제 → 반격 기회 보장
    if (this.sinceShock >= 3) pick = 'shock';
    else if (d <= GOLEM.slam.range + 4) pick = Math.random() < 0.6 ? 'slam' : 'shock';
    else if (d > 70) pick = 'rock';
    else pick = Math.random() < 0.55 ? 'rock' : 'shock';
    if (pick === this.lastAttack && pick !== 'slam') pick = pick === 'rock' ? 'shock' : 'rock';
    this.lastAttack = pick;
    this.halt();
    if (pick === 'shock') this.sinceShock = 0;
    else this.sinceShock++;
    const windup = pick === 'slam' ? GOLEM.slam.windup : pick === 'shock' ? GOLEM.shockwave.windup : 500 * this.pace;
    this.skin?.attack((windup / this.pace) * SMASH, this.aim);
    if (pick === 'slam') this.enter('slam', time, GOLEM.slam.windup / this.pace);
    else if (pick === 'shock') this.enter('shockWind', time, GOLEM.shockwave.windup / this.pace);
    else {
      this.enter('rockWind', time, 500);
      this.rockfall(player);
    }
    this.nextAttackAt = Number.POSITIVE_INFINITY;
  }

  private rockfall(player: Player) {
    const scene = this.scene;
    const count = this.phase === 2 ? GOLEM.rockfall.count + 2 : GOLEM.rockfall.count;
    const r = GOLEM.rockfall.radius;
    const atk = this.stats.atk * 0.8;
    for (let i = 0; i < count; i++) {
      // 첫 돌은 플레이어 자리, 나머지는 주변에 흩뿌림
      const a = Math.random() * Math.PI * 2;
      const dist = i === 0 ? 0 : 18 + Math.random() * GOLEM.rockfall.spread;
      const x = player.x + Math.cos(a) * dist;
      const y = player.y + Math.sin(a) * dist;
      const delay = GOLEM.rockfall.delay / this.pace + i * 90;
      const g = scene.add.graphics().setDepth(2);
      scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: delay,
        onUpdate: (tw) => {
          const p = tw.getValue() ?? 0;
          g.clear();
          g.fillStyle(0x000000, 0.18 + p * 0.2).fillEllipse(x, y, r * 2 * (0.4 + p * 0.6), r * 1.3 * (0.4 + p * 0.6));
          g.lineStyle(1, 0xff5050, 0.8).strokeCircle(x, y, r);
        },
        onComplete: () => {
          g.destroy();
          const rock = this.skin ? scene.add.image(x, y - 90, mineTex(scene), `rock${i % 6}`).setScale(0.6).setDepth(y + 4) : scene.add.image(x, y - 90, 'boulder').setDepth(y + 4);
          scene.tweens.add({
            targets: rock,
            y,
            duration: 160,
            ease: 'Quad.easeIn',
            onComplete: () => {
              rock.destroy();
              scene.cameras.main.shake(80, 0.004);
              if (!player.dead && Phaser.Math.Distance.Between(x, y, player.x, player.y) <= r + 3) player.hurt(atk, x, y);
              this.dust(x, y, 6);
            },
          });
        },
      });
    }
  }

  private expose(time: number) {
    this.exposed = true;
    this.enter('exposed', time, GOLEM.expose.ms);
    this.core?.destroy();
    this.core = this.scene.add.circle(this.x, this.y - this.coreY, 3, 0xff6030, 1).setDepth(this.y + 5);
    this.core.setStrokeStyle(1, 0xffd0a0, 1);
    this.setBaseTint(this.phase === 2 ? 0xd09080 : 0xa8a0a0);
    this.bossHost.onBossPhase(-1); // -1 = 약점 노출 안내
  }

  private unexpose(time: number) {
    this.exposed = false;
    if (this.skin) this.skin.pose = null;
    this.core?.destroy();
    this.core = undefined;
    this.setBaseTint(this.phase === 2 ? 0xffc0a0 : null);
    this.enter('chase', time, 0);
    this.nextAttackAt = time + 400;
  }

  private dust(x: number, y: number, n: number) {
    if (!this.scene) return; // 낙석이 떨어지는 사이 골렘이 사라졌을 수 있다
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const p = this.scene.add.image(x, y, 'px').setTint(i % 2 ? 0x8a7a68 : 0x5c5048).setScale(1.5).setDepth(y + 2);
      this.scene.tweens.add({ targets: p, x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 10 - 4, alpha: 0, duration: 360, onComplete: () => p.destroy() });
    }
  }

  protected die() {
    this.core?.destroy();
    this.core = undefined;
    this.exposed = false;
    super.die();
  }
}
