import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { BAT, ENEMY_AI, FEEL, PLAYER, RAGE, GOBLIN, GOLD_SLIME, TREASURE_GOB, DRAKE, KOBOLD, SKELETON, SLIME, SLINGER, SPIRIT, TOAD, WITCH, WOLF, type EnemyStats } from '../config';
import { inSector } from '../systems/combat';
import { LpcSkin } from '../scenes/lpc';
import { fxOf, KIND_COLOR } from '../fx/fx';
import { settings } from '../input/controls';

/** 걸을 때 통통 튀는 몬스터 (원래 뛰거나 나는 몬스터는 제외) */
const WALKERS = new Set(['goblin', 'wolf', 'slinger', 'skeleton', 'kobold', 'witch', 'drake']);
import type { Player } from './Player';

/** 적이 전투 장면에 알리는 것들 */
export interface EnemyHost {
  onEnemyDamaged(enemy: Enemy, amount: number, crit: boolean): void;
  onEnemyKilled(enemy: Enemy): void;
  /** 해골이 뼈 무더기가 됨 (처음 한 번 안내용) */
  onSkeletonDown?(enemy: Enemy): void;
  /** 바닥에 독 웅덩이 (ms 동안, atk = 한 번 맞을 때 공격력) */
  poisonPool?(x: number, y: number, radius: number, ms: number, atk: number): void;
  /** 지속 피해 숫자 */
  onEnemyDot?(enemy: Enemy, amount: number, color: string): void;
  /** 보스 광폭화 시작 (안내용) */
  onBossEnrage?(enemy: Enemy): void;
}

/**
 * 적 공통: 체력, 맞았을 때 반응(번쩍임·밀려남), 바닥 예고 그리기, 죽는 연출.
 * 행동은 Slime / Goblin 이 think()에서 정한다.
 */
export type EnemyKind = 'slime' | 'goblin' | 'bat' | 'wolf' | 'slinger' | 'skeleton' | 'kobold' | 'toad' | 'witch' | 'spirit' | 'drake' | 'goldslime' | 'treasure' | 'chief' | 'bigwolf' | 'golem' | 'hydra' | 'dragon';

export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  abstract readonly kind: EnemyKind;
  hp: number;
  /** 플레이어를 알아챘는가. 알아채기 전엔 근처를 어슬렁거린다 */
  aggro = false;
  aggroRange: number = ENEMY_AI.aggroRange;
  /** 던전 방 번호 (-1 = 방에 속하지 않음) */
  room = -1;
  /** 각성 단계 (보스만, 0 = 원래 모습) */
  awaken = 0;
  /** 봉인의 균열에서 나온 보스 */
  rift = false;
  /** 각성으로 빨라진 준비 동작 배율 */
  basePace = 1;
  /** 정예 (더 세고 전리품이 좋다) */
  elite = false;
  /** 강화 몬스터 특성 이름 (예: '흉포한') */
  champion: string | null = null;
  /** 맞고 번쩍인 뒤 돌아갈 색 */
  private baseTint: number | null = null;
  private title?: Phaser.GameObjects.Text;
  private stunStars?: Phaser.GameObjects.Text;
  /** 밀쳐내기 배율 (도끼는 크게 민다) */
  knockMult = 1;
  /** 약점이 드러남: 방어력 무시 + 받는 피해 증가 (골렘) */
  exposed = false;
  /** 약점 노출 중 받는 피해 배율 */
  exposeMult = 1.6;
  /** 숨어 있어 맞지 않음 (히드라 잠수) */
  untargetable = false;
  /** 쓰러졌지만 아직 끝나지 않음 (해골 뼈 무더기) → 자동 조준은 하되 묵직한 공격만 통한다 */
  downed = false;
  home: { x: number; y: number };
  /** 맞으면 밀려나며 행동이 끊기는가 (보스는 false) */
  protected staggerable = true;
  protected showHpBar = true;
  private wanderUntil = 0;
  private wanderVec = { x: 0, y: 0 };
  readonly maxHp: number;
  readonly stats: EnemyStats;
  protected readonly telegraph: Phaser.GameObjects.Graphics;
  protected readonly shadowImg: Phaser.GameObjects.Image;
  /** 새 그림 지도에서 이 적의 겉모습 (없으면 예전 그림) */
  protected readonly skin: LpcSkin | null;
  private readonly hpBar: Phaser.GameObjects.Graphics;
  protected knockUntil = 0;
  private hpBarUntil = 0;
  alive = true;
  /** 몬스터 무리 습격으로 나온 적 */
  horde = false;
  /** 보스 다시 도전 단계 (엔딩 전 ★) */
  rank = 0;

  /** 보스 광폭화를 쓰는가 (보스 클래스가 켠다) */
  protected enrageEnabled = false;
  /** 광폭화 중 */
  enraged = false;
  private nextWaveAt = 0;
  private wave: { x: number; y: number; r: number; at: number } | null = null;
  private rageGfx?: Phaser.GameObjects.Graphics;
  private rageSparkAt = 0;
  /** 걷기 통통 (발 달린 몬스터만) */
  private walkPhase = Math.random() * Math.PI * 2;
  private walking = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture: string,
    stats: EnemyStats,
    protected readonly host: EnemyHost,
  ) {
    super(scene, x, y, texture);
    // 광폭화가 공격력을 바꾸므로 원본 데이터는 건드리지 않게 복사
    this.stats = { ...stats };
    this.hp = this.stats.hp;
    this.maxHp = this.stats.hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(stats.radius, this.width / 2 - stats.radius, this.height - stats.radius * 2 - 1);
    body.setCollideWorldBounds(true);
    body.setBounce(0);
    this.setOrigin(0.5, 0.8);
    this.telegraph = scene.add.graphics().setDepth(2);
    this.shadowImg = scene.add.image(x, y, 'shadow').setDepth(1);
    this.hpBar = scene.add.graphics();
    this.skin = LpcSkin.for(this, texture);
    if (this.skin) this.shadowImg.setTexture('lpc-shadow').setScale(this.skin.shadowScale * 0.5);
    this.home = { x, y };
  }

  get radius() {
    return this.stats.radius;
  }

  /** 발밑에서 머리 위까지 (이름표·체력 막대·피해 숫자 자리) */
  get headRoom() {
    return this.skin ? this.skin.headRoom : this.displayHeight * 0.8;
  }

  /** 매 프레임 */
  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (!this.aggro) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
      if (d <= this.aggroRange && !player.dead) this.notice();
    }
    if (time < this.knockUntil) {
      // 밀려나는 중엔 생각하지 않는다 (속도는 맞을 때 정해 둠)
      body.velocity.scale(0.86);
    } else if (!this.aggro) {
      this.wander(time);
    } else {
      this.think(time, delta, player);
      if (this.enrageEnabled && this.alive) this.updateRage(time, player);
    }
    this.walkBob(time, delta);
    this.setDepth(this.y);
    this.shadowImg.setPosition(this.x, this.y + 1);
    this.title?.setPosition(this.x, this.y - this.headRoom - 6);
    if (this.stunStars) {
      if (time >= this.knockUntil) {
        this.stunStars.destroy();
        this.stunStars = undefined;
      } else {
        this.stunStars.setPosition(this.x, this.y - this.headRoom - 4);
      }
    }
    this.drawHpBar(time);
    if (this.skin) {
      // 밀려나는 중엔 방향을 바꾸지 않는다
      const v = body.velocity;
      const walking = time >= this.knockUntil && Math.hypot(v.x, v.y) > 4;
      this.skin.sync(time, walking, walking ? Math.atan2(v.y, v.x) : null);
    }
  }

  /** 기본 색 (정예·강화 몬스터 표시). 맞고 번쩍인 뒤 이 색으로 돌아간다 */
  setBaseTint(color: number | null) {
    this.baseTint = color;
    if (color === null) this.clearTint();
    else this.setTint(color);
  }

  /** 머리 위 이름표 */
  setTitle(text: string, color: string) {
    this.title?.destroy();
    this.title = this.scene.add
      .text(this.x, this.y, text, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color, stroke: '#000000', strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setResolution(6)
      .setDepth(9000);
  }

  /** 기절: 잠깐 아무것도 못 한다 (보스는 안 걸림) */
  stun(ms: number) {
    if (!this.alive || !this.staggerable) return;
    const until = this.scene.time.now + ms;
    if (until <= this.knockUntil) return;
    this.knockUntil = until;
    this.telegraph.clear();
    this.setAngle(0);
    this.skin?.cancel();
    this.interrupt();
    if (!this.stunStars) {
      this.stunStars = this.scene.add
        .text(this.x, this.y - 12, '✦✦', { fontFamily: 'monospace', fontSize: '7px', color: '#ffe680', stroke: '#000', strokeThickness: 2 })
        .setOrigin(0.5, 1)
        .setResolution(4)
        .setDepth(9999);
    }
  }

  /** 하던 행동을 끊고 처음 상태로 (기절 등) */
  protected interrupt() {}

  protected abstract think(time: number, delta: number, player: Player): void;

  /** 발 달린 몬스터가 걸을 때 통통 튄다 (모습만, 몸통 위치는 그대로) */
  private walkBob(time: number, delta: number) {
    if (this.skin || !WALKERS.has(this.kind) || !this.alive) return; // 새 그림은 걷는 동작이 따로 있다
    const body = this.body as Phaser.Physics.Arcade.Body;
    const moving = time >= this.knockUntil && body.velocity.lengthSq() > 64;
    if (moving) {
      this.walkPhase += delta * 0.024;
      this.setOrigin(0.5, 0.8 + Math.abs(Math.sin(this.walkPhase)) * 0.1);
      this.walking = true;
    } else if (this.walking) {
      this.setOrigin(0.5, 0.8);
      this.walking = false;
    }
  }

  /** 행동 속도: 각성 단계 × 광폭화. 각성이 높아도 예고를 보고 피할 수 있게 상한을 둔다 */
  protected get ragePace() {
    return this.enraged ? Math.max(this.basePace, Math.min(RAGE.paceMax, this.basePace * RAGE.pace)) : this.basePace;
  }

  /** 보스 광폭화: 켜기 판단 + 광폭 파동 */
  private updateRage(time: number, player: Player) {
    if (!this.enraged) {
      if (this.hp / this.maxHp > RAGE.hpBelow) return;
      this.enraged = true;
      (this.stats as { atk: number }).atk = Math.round(this.stats.atk * RAGE.atk);
      this.nextWaveAt = time + RAGE.firstWaveMs;
      this.rageGfx = this.scene.add.graphics();
      this.host.onBossEnrage?.(this);
    }
    // 붉은 기운 (발밑에서 맥박치듯) + 솟아오르는 붉은 불씨
    if (time - this.rageSparkAt > (settings.lowFx ? 260 : 70)) {
      this.rageSparkAt = time;
      const p = this.scene.add
        .image(this.x + Phaser.Math.Between(-this.radius * 1.4, this.radius * 1.4), this.y - Phaser.Math.Between(0, this.displayHeight * 0.6), 'px')
        .setTint(Math.random() < 0.5 ? 0xff3a20 : 0xff8a40)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - Phaser.Math.Between(10, 20), alpha: 0, scale: 0.4, duration: 600, onComplete: () => p.destroy() });
    }
    const g = this.rageGfx!;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.012);
    g.setDepth(this.y - 1);
    g.fillStyle(0xff2020, 0.12 + 0.12 * pulse).fillEllipse(this.x, this.y + 1, this.radius * 3.2, this.radius * 1.6);

    if (this.wave) {
      const w = this.wave;
      const progress = Phaser.Math.Clamp(1 - (w.at - time) / RAGE.windupMs, 0, 1);
      g.setDepth(2);
      g.fillStyle(0xff3030, 0.14).fillCircle(w.x, w.y, w.r);
      g.lineStyle(2, 0xff4040, 0.5 + 0.5 * pulse).strokeCircle(w.x, w.y, w.r * progress);
      g.lineStyle(1, 0xff6060, 0.9).strokeCircle(w.x, w.y, w.r);
      if (time >= w.at) {
        this.wave = null;
        this.rageBurst(w.x, w.y, w.r, player);
        this.nextWaveAt = time + RAGE.waveEveryMs / this.ragePace;
      }
      return;
    }
    // 숨었거나(히드라 잠수) 약점이 드러난 동안엔 파동을 쉬어 반격 기회를 지킨다
    if (time >= this.nextWaveAt && !player.dead && !this.untargetable && !this.exposed) {
      this.wave = { x: this.x, y: this.y, r: this.radius + RAGE.waveRange, at: time + RAGE.windupMs };
      sfx('roar');
    }
  }

  private rageBurst(x: number, y: number, r: number, player: Player) {
    sfx('slam');
    this.scene.cameras.main.shake(160, 0.006);
    const ring = this.scene.add.circle(x, y, r * 0.6).setStrokeStyle(3, 0xff5030, 1).setDepth(y + 2);
    this.scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
    if (Phaser.Math.Distance.Between(x, y, player.x, player.y) <= r + PLAYER.radius) {
      player.hurt(Math.round(this.stats.atk * RAGE.waveMult), x, y);
    }
  }

  /** 플레이어를 알아챔: 머리 위에 '!' */
  notice() {
    if (this.aggro || !this.alive) return;
    this.aggro = true;
    const mark = this.scene.add
      .text(this.x, this.y - (this.skin ? this.headRoom : this.displayHeight) - 2, '!', { fontFamily: 'monospace', fontSize: '10px', color: '#ffdd55', stroke: '#000', strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setResolution(4)
      .setDepth(9999);
    this.scene.tweens.add({ targets: mark, y: mark.y - 6, alpha: 0, duration: 600, delay: 200, onComplete: () => mark.destroy() });
  }

  private wander(time: number) {
    if (time >= this.wanderUntil) {
      const dHome = Phaser.Math.Distance.Between(this.x, this.y, this.home.x, this.home.y);
      if (Math.random() < 0.45) {
        this.wanderVec = { x: 0, y: 0 };
      } else {
        // 집에서 멀어졌으면 돌아가는 쪽으로
        const ang = dHome > 36 ? Math.atan2(this.home.y - this.y, this.home.x - this.x) : Math.random() * Math.PI * 2;
        const sp = this.stats.speed * ENEMY_AI.wanderSpeed;
        this.wanderVec = { x: Math.cos(ang) * sp, y: Math.sin(ang) * sp };
        if (this.wanderVec.x !== 0) this.setFlipX(this.wanderVec.x < 0);
      }
      this.wanderUntil = time + Phaser.Math.Between(700, 1600);
    }
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(this.wanderVec.x, this.wanderVec.y);
  }

  protected moveToward(x: number, y: number, speed: number) {
    const ang = Math.atan2(y - this.y, x - this.x);
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    this.setFlipX(x < this.x);
  }

  protected halt() {
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
  }

  takeHit(amount: number, crit: boolean, fromAngle: number, heavy: boolean) {
    if (!this.alive) return;
    sfx(crit ? 'crit' : 'hit');
    this.hp -= amount;
    this.hpBarUntil = this.scene.time.now + 2000;
    this.notice();
    if (this.staggerable) {
      const kb = FEEL.enemyKnockback * this.stats.knockbackTaken * (heavy ? 1.6 : 1) * this.knockMult;
      (this.body as Phaser.Physics.Arcade.Body).setVelocity(Math.cos(fromAngle) * kb, Math.sin(fromAngle) * kb);
      this.knockUntil = this.scene.time.now + (heavy ? 220 : 140);
    }
    this.setTintFill(0xffffff);
    fxOf(this.scene).hit(this.x, this.y - (this.skin ? this.headRoom * 0.5 : this.displayHeight * 0.35), fromAngle, crit, heavy);
    this.scene.time.delayedCall(70, () => {
      if (!this.alive) return;
      if (this.baseTint === null) this.clearTint();
      else this.setTint(this.baseTint);
    });
    this.onHurt();
    this.host.onEnemyDamaged(this, amount, crit);
    if (this.hp <= 0) this.die();
  }

  /** 맞았을 때 하위 클래스가 반응할 곳 (예: 예고 중이었으면 유지) */
  protected onHurt() {}

  /** 기절 중인가 */
  get stunned() {
    return !!this.stunStars;
  }

  /** 지속 피해 (불·독): 밀려나거나 행동이 끊기지 않는다 */
  takeDot(amount: number, color: string) {
    if (!this.alive || this.downed || this.untargetable) return;
    this.hp -= amount;
    this.hpBarUntil = this.scene.time.now + 2000;
    this.notice();
    this.host.onEnemyDot?.(this, amount, color);
    if (this.hp <= 0) this.die();
  }

  protected die() {
    this.alive = false;
    this.telegraph.clear();
    this.hpBar.clear();
    this.title?.destroy();
    this.stunStars?.destroy();
    this.rageGfx?.destroy();
    this.wave = null;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    const scene = this.scene;
    this.skin?.collapse(true);
    // 몸 색 조각이 튀고 연기처럼 흩어짐 (보스는 크게 터진다)
    fxOf(scene).death(this.x, this.y - 4, this.baseTint ?? KIND_COLOR[this.kind] ?? 0xbdbdbd, this.enrageEnabled);
    scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleY: 0.2,
      duration: 220,
      onComplete: () => this.destroy(),
    });
    this.host.onEnemyKilled(this);
  }

  private drawHpBar(time: number) {
    this.hpBar.clear();
    if (!this.showHpBar || time > this.hpBarUntil || this.hp >= this.maxHp) return;
    const w = 14;
    const x = this.x - w / 2;
    const y = this.y - this.headRoom - 4;
    this.hpBar.setDepth(this.y + 2);
    this.hpBar.fillStyle(0x000000, 0.6).fillRect(x - 1, y - 1, w + 2, 4);
    this.hpBar.fillStyle(0xe74c3c, 1).fillRect(x, y, w * Math.max(0, this.hp / this.maxHp), 2);
  }

  /** 원형 바닥 예고: progress(0~1)만큼 안쪽이 차오른다 */
  protected drawCircleTelegraph(x: number, y: number, r: number, progress: number) {
    const g = this.telegraph;
    g.clear();
    g.fillStyle(0xff3030, 0.18).fillCircle(x, y, r);
    g.fillStyle(0xff3030, 0.35).fillCircle(x, y, r * Phaser.Math.Clamp(progress, 0, 1));
    g.lineStyle(1, 0xff5050, 0.9).strokeCircle(x, y, r);
  }

  /** 직선 바닥 예고 (돌진) */
  protected drawLineTelegraph(angle: number, length: number, width: number, progress: number) {
    const g = this.telegraph;
    g.clear();
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const hw = width / 2;
    const quad = (len: number) => [
      { x: this.x - sn * hw, y: this.y + c * hw },
      { x: this.x + sn * hw, y: this.y - c * hw },
      { x: this.x + sn * hw + c * len, y: this.y - c * hw + sn * len },
      { x: this.x - sn * hw + c * len, y: this.y + c * hw + sn * len },
    ];
    g.fillStyle(0xff3030, 0.18).fillPoints(quad(length), true);
    g.fillStyle(0xff3030, 0.35).fillPoints(quad(length * Phaser.Math.Clamp(progress, 0, 1)), true);
    g.lineStyle(1, 0xff5050, 0.9).strokePoints(quad(length), true);
  }

  /** 부채꼴 바닥 예고 */
  protected drawSectorTelegraph(angle: number, reach: number, halfAngle: number, progress: number) {
    const g = this.telegraph;
    g.clear();
    const draw = (r: number, alpha: number) => {
      g.fillStyle(0xff3030, alpha);
      g.slice(this.x, this.y, r, angle - halfAngle, angle + halfAngle, false);
      g.fillPath();
    };
    draw(reach, 0.18);
    draw(reach * Phaser.Math.Clamp(progress, 0, 1), 0.35);
    g.lineStyle(1, 0xff5050, 0.9);
    g.slice(this.x, this.y, reach, angle - halfAngle, angle + halfAngle, false);
    g.strokePath();
  }

  destroy(fromScene?: boolean) {
    this.telegraph?.destroy();
    this.shadowImg?.destroy();
    if (this.skin && this.alive) this.skin.destroy();
    this.hpBar?.destroy();
    this.title?.destroy();
    this.stunStars?.destroy();
    super.destroy(fromScene);
  }
}

// ---------------------------------------------------------------------------

type SlimeState = 'hop' | 'rest' | 'telegraph' | 'leap' | 'recover';

/** 슬라임: 통통 튀며 다가오다가, 바닥 예고 후 점프 박치기 */
export class Slime extends Enemy {
  readonly kind = 'slime';
  private s: SlimeState = 'rest';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private target = { x: 0, y: 0 };
  private leapFrom = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = SLIME.stats) {
    super(scene, x, y, 'slime', stats, host);
    this.attackReadyAt = scene.time.now + 800;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'rest':
      case 'hop': {
        if (d <= SLIME.attackRange && time >= this.attackReadyAt && !player.dead) {
          this.s = 'telegraph';
          this.stateUntil = time + SLIME.telegraphMs;
          this.target = { x: player.x, y: player.y };
          this.halt();
          this.skin?.attack(SLIME.telegraphMs + SLIME.leapMs, Math.atan2(player.y - this.y, player.x - this.x));
          break;
        }
        if (time >= this.stateUntil) {
          if (this.s === 'rest') {
            this.s = 'hop';
            this.stateUntil = time + SLIME.hopMs;
            this.scene.tweens.add({ targets: this, scaleY: 1.2, scaleX: 0.85, yoyo: true, duration: SLIME.hopMs / 2 });
          } else {
            this.s = 'rest';
            this.stateUntil = time + SLIME.restMs;
          }
        }
        if (this.s === 'hop' && !player.dead) this.moveToward(player.x, player.y, this.stats.speed * 2);
        else this.halt();
        break;
      }
      case 'telegraph': {
        const progress = 1 - (this.stateUntil - time) / SLIME.telegraphMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, SLIME.hitRadius, progress);
        this.setScale(1 + Math.sin(time * 0.05) * 0.06, 1 - progress * 0.25); // 움츠리기
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'leap';
          this.stateUntil = time + SLIME.leapMs;
          this.leapFrom = { x: this.x, y: this.y };
          const vx = ((this.target.x - this.x) * 1000) / SLIME.leapMs;
          const vy = ((this.target.y - this.y) * 1000) / SLIME.leapMs;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(vx, vy);
          this.setScale(0.9, 1.25);
        }
        break;
      }
      case 'leap': {
        const progress = 1 - (this.stateUntil - time) / SLIME.leapMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, SLIME.hitRadius, 1);
        // 공중에 뜬 느낌: 그림만 위로
        this.setOrigin(0.5, 0.8 + Math.sin(progress * Math.PI) * 0.9);
        if (time >= this.stateUntil) {
          this.setOrigin(0.5, 0.8).setScale(1.25, 0.8);
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 200 });
          this.halt();
          this.telegraph.clear();
          const hitD = Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y);
          if (hitD <= SLIME.hitRadius + 4) player.hurt(this.stats.atk, this.leapFrom.x, this.leapFrom.y);
          this.s = 'recover';
          this.stateUntil = time + SLIME.recoverMs;
          this.attackReadyAt = time + SLIME.cooldownMs;
        }
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) this.s = 'rest';
        break;
    }
  }

  protected interrupt() {
    this.setOrigin(0.5, 0.8).setScale(1);
    this.s = 'recover';
    this.stateUntil = this.scene.time.now;
    this.attackReadyAt = Math.max(this.attackReadyAt, this.scene.time.now + 600);
  }

  protected onHurt() {
    // 점프 중에 맞으면 그림 위치를 원래대로
    if (this.s === 'leap') {
      this.setOrigin(0.5, 0.8);
      this.telegraph.clear();
      this.s = 'recover';
      this.stateUntil = this.scene.time.now + SLIME.recoverMs;
      this.attackReadyAt = this.scene.time.now + SLIME.cooldownMs;
    }
  }
}

// ---------------------------------------------------------------------------

type GoblinState = 'chase' | 'windup' | 'recover';

/** 고블린: 쫓아와서 칼을 치켜들고(부채꼴 예고) 베기 */
export class Goblin extends Enemy {
  readonly kind = 'goblin';
  private s: GoblinState = 'chase';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private strafe = Math.random() < 0.5 ? 1 : -1;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = GOBLIN.stats) {
    super(scene, x, y, 'goblin', stats, host);
    this.attackReadyAt = scene.time.now + 600;
  }

  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'chase': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= GOBLIN.attackRange && time >= this.attackReadyAt) {
          this.s = 'windup';
          this.stateUntil = time + GOBLIN.windupMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.halt();
          // 칼을 뒤로 뺐다가, 예고가 끝나는 순간 휘두른다
          this.skin?.attack(GOBLIN.windupMs * 1.7, this.aim);
          break;
        }
        if (d > GOBLIN.attackRange - 4) {
          // 정면으로만 오지 않고 살짝 비스듬히 접근
          const ang = Math.atan2(player.y - this.y, player.x - this.x) + this.strafe * 0.35;
          const body = this.body as Phaser.Physics.Arcade.Body;
          body.setVelocity(Math.cos(ang) * this.stats.speed, Math.sin(ang) * this.stats.speed);
          this.setFlipX(player.x < this.x);
        } else {
          this.halt();
        }
        break;
      }
      case 'windup': {
        const progress = 1 - (this.stateUntil - time) / GOBLIN.windupMs;
        this.drawSectorTelegraph(this.aim, GOBLIN.reach, GOBLIN.halfAngle, progress);
        this.setFlipX(Math.cos(this.aim) < 0);
        this.setAngle((Math.cos(this.aim) < 0 ? 1 : -1) * progress * 12); // 몸을 뒤로 젖힘
        this.halt();
        if (time >= this.stateUntil) this.strike(time, player);
        break;
      }
      case 'recover':
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'chase';
          this.strafe = Math.random() < 0.5 ? 1 : -1;
        }
        break;
    }
  }

  protected interrupt() {
    this.s = 'chase';
    this.attackReadyAt = Math.max(this.attackReadyAt, this.scene.time.now + 500);
  }

  private strike(time: number, player: Player) {
    this.telegraph.clear();
    this.setAngle(0);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(Math.cos(this.aim) * GOBLIN.lunge * 12, Math.sin(this.aim) * GOBLIN.lunge * 12);
    this.scene.time.delayedCall(80, () => this.alive && this.halt());
    if (inSector(this, this.aim, player, GOBLIN.reach, GOBLIN.halfAngle, 5)) {
      player.hurt(this.stats.atk, this.x, this.y);
    }
    const fx = this.scene.add
      .image(this.x + Math.cos(this.aim) * 10, this.y - 3 + Math.sin(this.aim) * 10, 'enemy-slash')
      .setRotation(this.aim)
      .setScale(0.75)
      .setDepth(this.y + 1);
    this.scene.tweens.add({ targets: fx, alpha: 0, duration: 180, onComplete: () => fx.destroy() });
    this.s = 'recover';
    this.stateUntil = time + GOBLIN.recoverMs;
    this.attackReadyAt = time + GOBLIN.recoverMs + GOBLIN.cooldownMs;
  }
}

// ---------------------------------------------------------------------------

type BatState = 'fly' | 'aim' | 'dash' | 'recover';

/** 박쥐: 흔들흔들 날아오다가 직선 예고 후 빠르게 돌진 */
export class Bat extends Enemy {
  readonly kind = 'bat';
  private s: BatState = 'fly';
  private stateUntil = 0;
  private attackReadyAt = 0;
  private aim = 0;
  private hit = false;
  private wobble = Math.random() * 10;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = BAT.stats) {
    super(scene, x, y, 'bat', stats, host);
    this.attackReadyAt = scene.time.now + 900;
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    // 날갯짓: 그림만 위아래로
    this.setOrigin(0.5, 0.9 + Math.sin(time * 0.012 + this.wobble) * 0.12);
    switch (this.s) {
      case 'fly': {
        if (player.dead) {
          this.halt();
          break;
        }
        if (d <= BAT.attackRange && time >= this.attackReadyAt) {
          this.s = 'aim';
          this.stateUntil = time + BAT.aimMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.skin?.face(this.aim);
          this.halt();
          break;
        }
        const ang = Math.atan2(player.y - this.y, player.x - this.x) + Math.sin(time * 0.004 + this.wobble) * 0.9;
        const sp = d < 30 ? -this.stats.speed * 0.5 : this.stats.speed;
        body.setVelocity(Math.cos(ang) * sp, Math.sin(ang) * sp);
        this.setFlipX(player.x < this.x);
        break;
      }
      case 'aim': {
        const progress = 1 - (this.stateUntil - time) / BAT.aimMs;
        const len = (BAT.dashSpeed * BAT.dashMs) / 1000 + 8;
        this.drawLineTelegraph(this.aim, len, BAT.dashWidth, progress);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.s = 'dash';
          this.hit = false;
          this.stateUntil = time + BAT.dashMs;
          this.skin?.attack(BAT.dashMs * 2, this.aim);
        }
        break;
      }
      case 'dash':
        body.setVelocity(Math.cos(this.aim) * BAT.dashSpeed, Math.sin(this.aim) * BAT.dashSpeed);
        if (!this.hit && d <= this.radius + 7) {
          this.hit = true;
          player.hurt(this.stats.atk, this.x - Math.cos(this.aim) * 8, this.y - Math.sin(this.aim) * 8);
        }
        if (time >= this.stateUntil || !body.blocked.none) {
          this.halt();
          this.s = 'recover';
          this.stateUntil = time + BAT.recoverMs;
          this.attackReadyAt = time + BAT.recoverMs + BAT.cooldownMs;
        }
        break;
      case 'recover':
        body.velocity.scale(0.8);
        if (time >= this.stateUntil) this.s = 'fly';
        break;
    }
  }

  protected interrupt() {
    this.s = 'recover';
    this.stateUntil = this.scene.time.now;
  }

  protected onHurt() {
    if (this.s === 'aim') {
      this.telegraph.clear();
      this.s = 'recover';
      this.stateUntil = this.scene.time.now + BAT.recoverMs;
      this.attackReadyAt = this.scene.time.now + BAT.recoverMs + BAT.cooldownMs;
    }
  }
}

// ---------------------------------------------------------------------------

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
        this.drawLineTelegraph(this.aim, len, WOLF.lungeWidth, progress);
        this.setFlipX(Math.cos(this.aim) < 0);
        this.setScale(1 + progress * 0.08, 1 - progress * 0.15); // 몸을 낮춤
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          this.setScale(1.1, 0.95);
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
          this.setScale(1);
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
    this.setScale(1);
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

// ---------------------------------------------------------------------------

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
        if (!player.dead && Phaser.Math.Distance.Between(tx, ty, player.x, player.y) <= r + 3) player.hurt(atk, tx, ty - 4);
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

// ---------------------------------------------------------------------------

/** 황금 슬라임: 공격하지 않고 도망만 다닌다. 시간이 지나면 사라진다 */
export class GoldSlime extends Enemy {
  readonly kind = 'goldslime';
  /** 플레이어를 알아챈 뒤부터 시간이 흐른다 */
  private vanishAt = Number.POSITIVE_INFINITY;
  private nextSparkle = 0;
  private turn = Math.random() < 0.5 ? 1 : -1;
  onEscape?: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = GOLD_SLIME.stats) {
    super(scene, x, y, 'goldslime', stats, host);
    this.aggroRange = 90;
    this.showHpBar = true;
  }

  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    if (time >= this.nextSparkle) {
      this.nextSparkle = time + 160;
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-6, 6), this.y - Phaser.Math.Between(2, 12), 'px').setTint(0xfff3a0).setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - 6, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
    if (this.aggro && !Number.isFinite(this.vanishAt)) this.vanishAt = time + GOLD_SLIME.lifeMs;
    if (time >= this.vanishAt) {
      this.escape();
      return;
    }
    super.tick(time, delta, player);
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const away = Math.atan2(this.y - player.y, this.x - player.x) + Math.sin(time * 0.003) * 0.6;
    const ang = body.blocked.none ? away : away + this.turn * (Math.PI / 2);
    if (!body.blocked.none && Math.random() < 0.02) this.turn *= -1;
    body.setVelocity(Math.cos(ang) * this.stats.speed, Math.sin(ang) * this.stats.speed);
    this.setFlipX(Math.cos(ang) < 0);
    this.setScale(1, 1 + Math.sin(time * 0.03) * 0.08);
  }

  /** 도망침: 쓰러진 것으로 치지 않는다 */
  private escape() {
    this.alive = false;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.onEscape?.();
    this.scene.tweens.add({ targets: this, alpha: 0, y: this.y - 10, duration: 400, onComplete: () => this.destroy() });
  }
}

// ---------------------------------------------------------------------------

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
        if (d <= SKELETON.attackRange && time >= this.attackReadyAt) {
          this.s = 'windup';
          this.stateUntil = time + SKELETON.windupMs;
          this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this.skin?.attack(SKELETON.windupMs * 1.5, this.aim);
          this.halt();
          break;
        }
        if (d > SKELETON.attackRange - 4) {
          const ang = Math.atan2(player.y - this.y, player.x - this.x) + this.strafe * 0.3;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(Math.cos(ang) * this.stats.speed, Math.sin(ang) * this.stats.speed);
          this.setFlipX(player.x < this.x);
        } else this.halt();
        break;
      }
      case 'windup': {
        const progress = 1 - (this.stateUntil - time) / SKELETON.windupMs;
        this.drawSectorTelegraph(this.aim, SKELETON.reach, SKELETON.halfAngle, progress);
        this.setFlipX(Math.cos(this.aim) < 0);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (inSector(this, this.aim, player, SKELETON.reach, SKELETON.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
          const fx = this.scene.add
            .image(this.x + Math.cos(this.aim) * 10, this.y - 3 + Math.sin(this.aim) * 10, 'enemy-slash')
            .setRotation(this.aim)
            .setScale(0.75)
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
    this.setScale(1, 0.4);
    this.scene.tweens.add({ targets: this, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
  }

  protected interrupt() {
    if (this.s === 'down') return;
    this.s = 'chase';
  }
}

// ---------------------------------------------------------------------------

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
          this.scene.tweens.add({ targets: this, scaleY: 0.8, yoyo: true, duration: KOBOLD.plantMs / 2 });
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
    const bomb = scene.add.image(x, y, this.skin ? 'lpc-bomb' : 'bomb').setDepth(y);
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

// ---------------------------------------------------------------------------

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
        if (d <= TOAD.attackRange && time >= this.readyAt) {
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
          this.scene.tweens.add({ targets: this, scaleY: 0.8, yoyo: true, duration: 120 });
          this.scene.time.delayedCall(260, () => this.active && this.alive && this.s === 'idle' && this.halt());
        }
        break;
      case 'windup': {
        const p = 1 - (this.stateUntil - time) / TOAD.windupMs;
        this.drawCircleTelegraph(this.target.x, this.target.y, TOAD.hitRadius, p);
        this.setScale(1 + p * 0.15, 1 - p * 0.25);
        this.halt();
        if (time >= this.stateUntil) {
          this.s = 'leap';
          this.stateUntil = time + TOAD.leapMs;
          (this.body as Phaser.Physics.Arcade.Body).setVelocity(((this.target.x - this.x) * 1000) / TOAD.leapMs, ((this.target.y - this.y) * 1000) / TOAD.leapMs);
          this.setScale(0.9, 1.15);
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
        this.drawCircleTelegraph(this.target.x, this.target.y, TOAD.hitRadius, 1);
        if (time >= this.stateUntil) {
          this.halt();
          this.setOrigin(0.5, 0.8).setScale(1.2, 0.85);
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 160 });
          this.telegraph.clear();
          if (Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) <= TOAD.hitRadius + 3) player.hurt(this.stats.atk, this.x, this.y);
          this.host.poisonPool?.(this.x, this.y, TOAD.pool.radius, TOAD.pool.ms, this.stats.atk);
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
    this.setOrigin(0.5, 0.8).setScale(1);
  }
}

// ---------------------------------------------------------------------------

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
          this.scene.tweens.add({ targets: this, alpha: 0, scaleX: 0.3, duration: 240 });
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
        const dir = d < WITCH.keepDist - 10 ? -1 : d > WITCH.keepDist + 20 ? 1 : 0;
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
          this.host.poisonPool?.(this.target.x, this.target.y, WITCH.castRadius, WITCH.poolMs, this.stats.atk);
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
          const host = this.host as EnemyHost & { freeSpotNear?(x: number, y: number, min: number, max: number): { x: number; y: number } | null };
          const spot = host.freeSpotNear?.(player.x, player.y, 70, 100);
          if (spot) this.setPosition(spot.x, spot.y);
          this.scene.tweens.killTweensOf(this); // 느린 기기에서 사라지는 효과가 늦게 끝나 투명한 채로 남지 않게
          this.setAlpha(1).setScale(1);
          this.scene.tweens.add({ targets: this, scaleY: { from: 0.4, to: 1 }, duration: 200 });
          this.s = 'roam';
          this.blinkReadyAt = time + WITCH.blinkCdMs;
          this.castReadyAt = Math.min(this.castReadyAt, time + 600);
        }
        break;
    }
  }

  protected interrupt() {
    this.telegraph.clear();
    this.scene.tweens.killTweensOf(this);
    this.setAlpha(1).setScale(1);
    this.s = 'roam';
    this.castReadyAt = Math.max(this.castReadyAt, this.scene.time.now + 900);
  }
}

// ---------------------------------------------------------------------------

/** 불덩이 한 발: 직선으로 날아가 플레이어에 닿으면 피해 (벽은 무시, 사거리 끝에서 사라짐) */
export function fireball(scene: Phaser.Scene, x: number, y: number, ang: number, dist: number, speed: number, hitR: number, atk: number, player: Player, tex = 'fireball') {
  const ball = scene.add.image(x, y, tex).setRotation(ang).setDepth(9000);
  if (tex.startsWith('lpc-')) ball.setScale(0.55).setOrigin(0.7, 0.5);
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
        player.hurt(atk, ball.x, ball.y);
        ball.destroy();
      }
    },
    onComplete: () => ball.active && ball.destroy(),
  });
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
          fireball(this.scene, this.x, this.y - 6, this.aim, SPIRIT.range + 20, SPIRIT.speed, SPIRIT.hitRadius, this.stats.atk, player, this.skin ? 'lpc-fireball' : 'fireball');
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
          if (d <= DRAKE.breath.range) {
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
        this.drawSectorTelegraph(this.aim, DRAKE.breath.reach, DRAKE.breath.halfAngle, p);
        this.halt();
        if (time >= this.stateUntil) {
          this.telegraph.clear();
          if (inSector(this, this.aim, player, DRAKE.breath.reach, DRAKE.breath.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
          if (this.skin) flameFx(this.scene, this.x + Math.cos(this.aim) * 15, this.y - 9 + Math.sin(this.aim) * 6, this.aim, DRAKE.breath.reach - 12, DRAKE.breath.halfAngle, 9);
          else breathFx(this.scene, this.x, this.y - 4, this.aim, DRAKE.breath.reach, DRAKE.breath.halfAngle, 10);
          this.s = 'recover';
          this.stateUntil = time + DRAKE.recoverMs;
        }
        break;
      }
      case 'dashWind': {
        const p = 1 - (this.stateUntil - time) / DRAKE.dash.windup;
        this.drawLineTelegraph(this.aim, DRAKE.dash.length, DRAKE.dash.width, p);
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

  protected interrupt() {
    this.telegraph.clear();
    this.s = 'chase';
    this.readyAt = Math.max(this.readyAt, this.scene.time.now + 700);
  }
}

/** 새 그림의 불 뿜기: 입에서 나와 커지며 퍼지는 불꽃 */
export function flameFx(scene: Phaser.Scene, x: number, y: number, ang: number, reach: number, half: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = ang + (Math.random() * 2 - 1) * half;
    const r = reach * (0.55 + Math.random() * 0.45);
    const p = scene.add.image(x, y, `lpc-puff${i % 3}`).setScale(0.3).setRotation(a + Math.PI / 2).setDepth(9000);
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

/** 보물 고블린: 자루를 메고 도망친다. 때릴 때마다 금화가 떨어지고, 잡으면 큰 보상. 시간이 지나면 문을 열고 사라진다 */
export class TreasureGoblin extends Enemy {
  readonly kind = 'treasure';
  private vanishAt = Number.POSITIVE_INFINITY;
  private nextSparkle = 0;
  private turn = Math.random() < 0.5 ? 1 : -1;
  onEscape?: () => void;
  /** 맞을 때마다 (금화 떨어뜨리기) */
  onStruck?: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, host: EnemyHost, stats: EnemyStats = TREASURE_GOB.stats) {
    super(scene, x, y, 'treasuregob', stats, host);
    this.aggroRange = 100;
    this.setTitle('보물 고블린', '#ffd54a');
  }

  /** 남은 시간 (0~1). 알아채기 전엔 1 */
  get timeLeft() {
    if (!Number.isFinite(this.vanishAt)) return 1;
    return Phaser.Math.Clamp((this.vanishAt - this.scene.time.now) / TREASURE_GOB.lifeMs, 0, 1);
  }

  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    if (time >= this.nextSparkle) {
      this.nextSparkle = time + 140;
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-5, 5), this.y - Phaser.Math.Between(2, 12), 'px').setTint(0xffd54a).setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - 6, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
    if (this.aggro && !Number.isFinite(this.vanishAt)) this.vanishAt = time + TREASURE_GOB.lifeMs;
    if (time >= this.vanishAt) {
      this.escape();
      return;
    }
    super.tick(time, delta, player);
  }

  protected think(time: number, _delta: number, player: Player) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    // 멀어지면 숨을 고른다 (따라잡을 기회)
    const speed = this.stats.speed * (d > 120 ? 0.45 : 1);
    const away = Math.atan2(this.y - player.y, this.x - player.x) + Math.sin(time * 0.004) * 0.8;
    const ang = body.blocked.none ? away : away + this.turn * (Math.PI / 2);
    if (!body.blocked.none && Math.random() < 0.03) this.turn *= -1;
    body.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    this.setFlipX(Math.cos(ang) < 0);
  }

  protected onHurt() {
    this.onStruck?.();
  }

  private escape() {
    this.alive = false;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.onEscape?.();
    const portal = this.scene.add.ellipse(this.x, this.y + 2, 4, 2, 0xffd54a, 0.8).setDepth(1.5);
    this.scene.tweens.add({ targets: portal, width: 20, height: 9, duration: 250, yoyo: true, hold: 250, onComplete: () => portal.destroy() });
    this.scene.tweens.add({ targets: this, alpha: 0, scaleY: 0.2, duration: 400, delay: 200, onComplete: () => this.destroy() });
  }
}
