import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { DRAGON, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import { fireTex } from '../scenes/cute';
import { dirOf } from '../scenes/lpc';
import { Enemy } from './Enemy';
import { breathFx, flameFx } from './enemies/volcano';
import type { ChiefHost } from './GoblinChief';
import type { Player } from './Player';

type St = 'chase' | 'claw' | 'breathWind' | 'breathing' | 'vent' | 'meteorWind' | 'diveWind' | 'diving' | 'roar' | 'recover';

/**
 * 흑요 드래곤 (잿불 화산 · 최종 보스)
 * - 할퀴기: 넓은 부채꼴
 * - 화염 숨결: 긴 부채꼴 예고 → 좌우로 쓸며 불을 뿜는다. 끝나면 목의 열기 배출구가 드러나 2.2초 무방비 (×1.5)
 * - 유성: 플레이어 주변에 불덩이가 떨어진다 (원형 예고, 2단계부터 7개)
 * - 날아 덮치기: 긴 직선 예고 → 빠르게 관통
 * - 체력 75%·45%에서 드레이크 소환, 60% 이하 빨라짐, 25% 이하 분노 (쉬는 틈에도 유성)
 */
export class Dragon extends Enemy {
  readonly kind = 'dragon';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private phase = 1;
  private summonsDone = 0;
  private lastAttack = '';
  private sinceBreath = 0;
  private from = { x: 0, y: 0 };
  private dashHit = false;
  private breathTickAt = 0;
  private rageMeteorAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly bossHost: ChiefHost, stats: EnemyStats = DRAGON.stats) {
    super(scene, x, y, 'dragon', stats, bossHost);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 130;
    this.exposeMult = DRAGON.vent.damageMult;
    this.nextAttackAt = scene.time.now + 1500;
  }

  private get pace() {
    return (this.phase >= 2 ? 1.2 : 1) * this.ragePace;
  }

  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  protected think(time: number, _delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    if (this.phase === 1 && ratio <= DRAGON.phase2) {
      this.phase = 2;
      this.setBaseTint(0xffc0b0);
      this.bossHost.onBossPhase(2);
    }
    if (this.phase === 2 && ratio <= DRAGON.phase3) {
      this.phase = 3;
      this.setBaseTint(0xff9080);
      this.bossHost.onBossPhase(3);
    }
    const calm = this.s === 'chase' || this.s === 'recover';
    if (calm && this.summonsDone < DRAGON.summonAt.length && ratio <= DRAGON.summonAt[this.summonsDone]) {
      this.summonsDone++;
      this.halt();
      this.enter('roar', time, 1100);
      this.scene.cameras.main.shake(600, 0.01);
      sfx('roar');
      this.scene.tweens.add({ targets: this, scaleY: 1.15, yoyo: true, duration: 220, repeat: 1 });
    }
    // 분노: 쉬는 틈에도 유성 한두 개
    if (this.phase === 3 && calm && time >= this.rageMeteorAt && !player.dead) {
      this.rageMeteorAt = time + 2600;
      this.meteors(player, 2);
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
        if (d > DRAGON.claw.range - 6) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'claw': {
        const p = 1 - (this.stateUntil - time) / (DRAGON.claw.windup / this.pace);
        this.drawSectorTelegraph(this.aim, DRAGON.claw.reach, DRAGON.claw.halfAngle, p);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (inSector(this, this.aim, player, DRAGON.claw.reach, DRAGON.claw.halfAngle, 6)) player.hurt(this.stats.atk, this.x, this.y);
          for (const off of [-0.25, 0, 0.25]) {
            const fx = this.scene.add
              .image(this.x + Math.cos(this.aim + off) * 24, this.y - 6 + Math.sin(this.aim + off) * 24, 'enemy-slash')
              .setRotation(this.aim + off)
              .setScale(1.3, 0.7)
              .setTint(0xffb080)
              .setDepth(this.y + 1);
            this.scene.tweens.add({ targets: fx, alpha: 0, duration: 220, onComplete: () => fx.destroy() });
          }
          this.scene.cameras.main.shake(140, 0.007);
          this.enter('recover', time, DRAGON.recover / this.pace);
        }
        break;
      }

      case 'breathWind': {
        const p = 1 - (this.stateUntil - time) / (DRAGON.breath.windup / this.pace);
        this.drawSectorTelegraph(this.aim, DRAGON.breath.reach, DRAGON.breath.halfAngle + DRAGON.breath.sweep / 2, p);
        this.halt();
        this.setScale(1, 1 + p * 0.06);
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.setScale(1);
          this.breathTickAt = time;
          this.enter('breathing', time, DRAGON.breath.ms);
        }
        break;
      }

      case 'breathing': {
        // 왼쪽 끝 → 오른쪽 끝으로 쓸기
        const p = 1 - (this.stateUntil - time) / DRAGON.breath.ms;
        const cur = this.aim - DRAGON.breath.sweep / 2 + DRAGON.breath.sweep * Math.min(1, p);
        this.halt();
        if (time >= this.breathTickAt) {
          this.breathTickAt = time + DRAGON.breath.tickMs;
          if (this.skin) {
            this.skin.face(cur);
            this.mouthFire(cur);
          } else breathFx(this.scene, this.x + Math.cos(cur) * 10, this.y - 10 + Math.sin(cur) * 10, cur, DRAGON.breath.reach, DRAGON.breath.halfAngle, 14);
          if (inSector(this, cur, player, DRAGON.breath.reach, DRAGON.breath.halfAngle, 5)) player.hurt(this.stats.atk * 0.9, this.x, this.y);
        }
        if (time >= this.stateUntil) {
          // 열기 배출: 무방비
          this.exposed = true;
          this.setBaseTint(0xffe0a0);
          this.bossHost.onBossPhase(-1);
          this.enter('vent', time, DRAGON.vent.ms);
        }
        break;
      }

      case 'vent':
        this.halt();
        if (Math.random() < 0.25) {
          const sm = this.scene.add.image(this.x + Phaser.Math.Between(-8, 8), this.y - 20, 'px').setTint(0x8a7a70).setScale(2).setDepth(this.y + 2);
          this.scene.tweens.add({ targets: sm, y: sm.y - 14, alpha: 0, duration: 600, onComplete: () => sm.destroy() });
        }
        if (time >= this.stateUntil) {
          this.exposed = false;
          this.setBaseTint(this.phase === 3 ? 0xff9080 : this.phase === 2 ? 0xffc0b0 : null);
          this.enter('chase', time, 0);
          this.nextAttackAt = time + 400;
        }
        break;

      case 'meteorWind':
        this.halt();
        if (time >= this.stateUntil) this.enter('recover', time, (DRAGON.recover + 400) / this.pace);
        break;

      case 'diveWind': {
        const p = 1 - (this.stateUntil - time) / (DRAGON.dive.windup / this.pace);
        this.drawLineTelegraph(this.aim, DRAGON.dive.length, DRAGON.dive.width, p);
        this.halt();
        this.setOrigin(0.5, 0.8 + p * 0.25);
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.from = { x: this.x, y: this.y };
          this.dashHit = false;
          this.enter('diving', time, (DRAGON.dive.length / DRAGON.dive.speed) * 1000 + 60);
        }
        break;
      }

      case 'diving': {
        const body = this.body2();
        body.setVelocity(Math.cos(this.aim) * DRAGON.dive.speed, Math.sin(this.aim) * DRAGON.dive.speed);
        if (!this.dashHit && d <= this.radius + 10) {
          this.dashHit = true;
          player.hurt(this.stats.atk * DRAGON.dive.mult, this.x, this.y);
        }
        this.afterimage();
        const t = Phaser.Math.Distance.Between(this.from.x, this.from.y, this.x, this.y);
        if (!body.blocked.none || t >= DRAGON.dive.length || time >= this.stateUntil) {
          this.halt();
          this.setOrigin(0.5, 0.8);
          this.scene.cameras.main.shake(200, 0.01);
          this.enter('recover', time, (DRAGON.recover + 300) / this.pace);
        }
        break;
      }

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
    if (this.skin) this.skin.pose = this.poseNow(time);
  }

  /** 지금 상태에 맞는 장면 (null 이면 날갯짓) */
  private poseNow(time: number): number | null {
    const p = (ms: number) => Phaser.Math.Clamp(1 - (this.stateUntil - time) / ms, 0, 1);
    if (this.s === 'claw') return Math.floor(p(DRAGON.claw.windup / this.pace) * 3.99);
    if (this.s === 'breathWind') return p(DRAGON.breath.windup / this.pace) < 0.5 ? 1 : 2;
    if (this.s === 'breathing') return 3 + (Math.floor(time / 90) % 3);
    if (this.s === 'meteorWind' || this.s === 'roar') return 4;
    if (this.s === 'vent') return 6;
    if (this.s === 'diving') return 2;
    return null;
  }

  /** 입에서 부채꼴 끝까지 불을 뿜는다 */
  private mouthFire(ang: number) {
    const mx = Math.cos(ang) * 30;
    const my = Math.sin(ang) * 14 - 18;
    // 그림이 보는 쪽(위 · 왼쪽 · 아래 · 오른쪽)의 입 자리
    const [dx, up] = [[Math.cos(ang) * 12, 46], [-54, 36], [Math.cos(ang) * 12, 28], [54, 36]][dirOf(ang)];
    const from = { x: this.x + dx, y: this.y - up };
    flameFx(this.scene, this.x + mx, this.y + my, ang, DRAGON.breath.reach - 22, DRAGON.breath.halfAngle * 0.8, 12, from);
  }

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.stateUntil = time + ms;
    if (s === 'chase' || s === 'recover') {
      this.setScale(1);
      this.setOrigin(0.5, 0.8);
    }
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) {
      this.nextAttackAt = time + Phaser.Math.Between(450, 900) / this.pace;
    }
  }

  private chooseAttack(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    let pick: 'claw' | 'breath' | 'meteor' | 'dive';
    if (this.sinceBreath >= 3) pick = 'breath';
    else if (d <= DRAGON.claw.range + 4) pick = Math.random() < 0.55 ? 'claw' : 'breath';
    else if (d > 100) pick = Math.random() < 0.55 ? 'dive' : 'meteor';
    else pick = (['breath', 'meteor', 'dive'] as const)[Math.floor(Math.random() * 3)];
    if (pick === this.lastAttack && pick !== 'claw') pick = pick === 'meteor' ? 'dive' : 'meteor';
    this.lastAttack = pick;
    this.sinceBreath = pick === 'breath' ? 0 : this.sinceBreath + 1;
    this.halt();
    this.skin?.face(this.aim);
    if (pick === 'claw') this.enter('claw', time, DRAGON.claw.windup / this.pace);
    else if (pick === 'breath') this.enter('breathWind', time, DRAGON.breath.windup / this.pace);
    else if (pick === 'dive') this.enter('diveWind', time, DRAGON.dive.windup / this.pace);
    else {
      this.enter('meteorWind', time, 600);
      this.meteors(player, this.phase >= 2 ? DRAGON.meteor.countP2 : DRAGON.meteor.count);
      this.scene.tweens.add({ targets: this, scaleY: 1.1, yoyo: true, duration: 200 });
    }
    this.nextAttackAt = Number.POSITIVE_INFINITY;
  }

  /** 하늘에서 불덩이 (첫 개는 플레이어 자리) */
  private meteors(player: Player, count: number) {
    const scene = this.scene;
    const r = DRAGON.meteor.radius;
    const atk = this.stats.atk * 0.85;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = i === 0 ? 0 : 20 + Math.random() * DRAGON.meteor.spread;
      const x = player.x + Math.cos(a) * dist;
      const y = player.y + Math.sin(a) * dist;
      const delay = DRAGON.meteor.delay / this.pace + i * 110;
      const g = scene.add.graphics().setDepth(2);
      scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: delay,
        onUpdate: (tw) => {
          const p = tw.getValue() ?? 0;
          g.clear();
          g.fillStyle(0xff3010, 0.12 + p * 0.25).fillCircle(x, y, r * p);
          g.lineStyle(1, 0xff6040, 0.9).strokeCircle(x, y, r);
        },
        onComplete: () => {
          g.destroy();
          const m = (this.skin ? scene.add.image(x - 30, y - 110, fireTex(scene, 'meteor')).setScale(0.6).setOrigin(0.77, 0.5) : scene.add.image(x - 30, y - 110, 'meteor')).setDepth(y + 4).setRotation(Math.atan2(110, 30));
          scene.tweens.add({
            targets: m,
            x,
            y,
            duration: 170,
            ease: 'Quad.easeIn',
            onComplete: () => {
              m.destroy();
              scene.cameras.main.shake(90, 0.005);
              sfx('explode');
              if (!player.dead && Phaser.Math.Distance.Between(x, y, player.x, player.y) <= r + 3) player.hurt(atk, x, y);
              const boom = scene.add.circle(x, y, 4, 0xffa040, 0.9).setDepth(y + 2);
              scene.tweens.add({ targets: boom, radius: r, alpha: 0, duration: 280, onComplete: () => boom.destroy() });
            },
          });
        },
      });
    }
  }

  private afterimage() {
    if (this.skin) {
      this.skin.ghost(0xff6040);
      return;
    }
    const img = this.scene.add.image(this.x, this.y, 'dragon').setOrigin(this.originX, this.originY).setFlipX(this.flipX).setAlpha(0.3).setTint(0xff6040).setDepth(this.y - 1);
    this.scene.tweens.add({ targets: img, alpha: 0, duration: 220, onComplete: () => img.destroy() });
  }

  protected die() {
    this.exposed = false;
    super.die();
  }
}

