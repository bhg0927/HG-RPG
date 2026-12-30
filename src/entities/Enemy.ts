import { dyeOf } from '../data/variants';
import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import type { GiantKind } from '../data/giants';
import { ENEMY_AI, FEEL, PLAYER, RAGE, type EnemyStats } from '../config';
import { LpcSkin } from '../scenes/lpc';
import { fxOf, KIND_COLOR } from '../fx/fx';
import type { Variant, VariantId } from '../data/variants';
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
  /** 둘레의 동료를 깨운다 (고블린 나팔수) */
  rally?(x: number, y: number, range: number): void;
}

/**
 * 적 공통: 체력, 맞았을 때 반응(번쩍임·밀려남), 바닥 예고 그리기, 죽는 연출.
 * 행동은 Slime / Goblin 이 think()에서 정한다.
 */
export type EnemyKind = 'slime' | 'goblin' | 'bat' | 'wolf' | 'slinger' | 'skeleton' | 'kobold' | 'toad' | 'witch' | 'spirit' | 'drake' | 'goldslime' | 'treasure' | 'chief' | 'bigwolf' | 'golem' | 'hydra' | 'dragon' | 'stag' | 'vice' | 'nameless' | 'fox' | 'bear' | GiantKind;

/** 바탕 움직임 위에 얹는 특기 (밤의 사냥꾼) */
export interface EnemyTrick {
  /** true 면 이번에는 바탕 움직임을 쉰다 */
  tick(time: number, player: Player): boolean;
  stop(): void;
  destroy(): void;
}

export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  abstract readonly kind: EnemyKind;
  hp: number;
  /** 플레이어를 알아챘는가. 알아채기 전엔 근처를 어슬렁거린다 */
  aggro = false;
  /** 싸움이 시작된 때 */
  fightFrom = 0;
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
  title?: Phaser.GameObjects.Text;
  trick: EnemyTrick | null = null;
  /** 맞아도 밀려나거나 하던 일이 끊기지 않는다 */
  private steady = false;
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
  /** 느려짐 (서리 발자국 · 찰나): 이 시각까지 걸음이 느리다 */
  private slowUntil = 0;
  private slowPct = 0;
  /** 머리 위 상태 표시: 묻은 상태의 색과 깊이 (전투 판정이 채운다). depth 는 Phaser 의 그리기 순서라 이름을 따로 쓴다 */
  marks: readonly number[] = [];
  markDepth = 0;
  home: { x: number; y: number };
  /** 맞으면 밀려나며 행동이 끊기는가 (보스는 false) */
  protected staggerable = true;
  /** 기절 · 빙결이 걸리나 (보스는 안 걸림) */
  get stunnable() {
    return this.staggerable;
  }
  protected showHpBar = true;
  /** 어슬렁거리다 집으로 돌아가는 거리 */
  protected wanderRange = 36;
  private wanderUntil = 0;
  private wanderVec = { x: 0, y: 0 };
  /** 변종 (색 · 행동이 다른 몬스터) */
  variant: VariantId | null = null;
  /** 몸집 배율 */
  size = 1;
  /** 경험치 · 골드 배율 */
  rewardMult = 1;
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
    return this.stats.radius * this.size;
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
    } else {
      const { x: vx, y: vy } = body.velocity;
      if (!this.aggro) {
        this.wander(time);
      } else {
        if (this.trick?.tick(time, player)) this.halt();
        else if (this.alive) this.think(time, delta, player);
        if (this.enrageEnabled && this.alive) this.updateRage(time, player);
      }
      // 이번에 새로 정한 속도만 줄인다 (한 번 정하고 쭉 가는 돌진이 매번 줄어 멈추지 않게)
      if (time < this.slowUntil && this.alive && (body.velocity.x !== vx || body.velocity.y !== vy)) body.velocity.scale(1 - this.slowPct);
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

  /** 등장 연출: 울부짖는 동작 */
  roarPose(ms: number, from: number) {
    this.skin?.howl(ms, this.flipX ? Math.PI : 0, from);
  }

  /** 울부짖던 동작을 그친다 */
  endPose() {
    this.skin?.cancel();
  }

  /** 월드가 멈춘 동안 동작만 이어 그린다 (time 은 멈춘 시각 + 흐른 만큼) */
  pose(time: number) {
    this.skin?.sync(time, false, null);
  }

  /** 보스: 이 시각까지는 새 공격을 시작하지 않는다 */
  holdAttack(until: number) {
    const b = this as unknown as { nextAttackAt?: number };
    if (typeof b.nextAttackAt === 'number') b.nextAttackAt = Math.max(b.nextAttackAt, until);
  }

  /** 기본 색 (정예·강화 몬스터 표시). 맞고 번쩍인 뒤 이 색으로 돌아간다 */
  setBaseTint(color: number | null) {
    this.baseTint = color;
    if (color === null) this.clearTint();
    else this.setTint(color);
  }

  /** 새 그림에만 있는 다른 모습으로 갈아입는다. 그림이 없으면 거짓 */
  dressAs(look: string): boolean {
    if (!this.skin) return false;
    this.skin.dress(look);
    return true;
  }

  /** 변종의 색 · 몸집 */
  setVariant(id: VariantId, v: Variant) {
    this.variant = id;
    this.size = v.scale;
    this.rewardMult = v.reward;
    this.setScale(v.scale);
    if (this.skin && v.look) {
      this.skin.dress(v.look);
      this.shadowImg.setScale(this.skin.shadowScale * 0.5 * v.scale);
    } else if (this.skin) {
      if (!v.sheet || !this.skin.wear(v.sheet)) this.skin.recolor(dyeOf(id), v);
    }
    else this.setBaseTint(v.tint);
  }

  /** 밤의 사냥꾼: 보스처럼 밀려나거나 기절하지 않는다 */
  beSteady() {
    this.steady = true;
    this.staggerable = false;
  }

  /** 하던 공격을 내려놓는다 */
  drop() {
    this.interrupt();
    this.telegraph.clear();
    this.setAngle(0);
    this.halt();
  }

  /** 공격 동작 */
  swing(ms: number, angle: number) {
    this.skin?.attack(ms, angle);
    this.setFlipX(Math.cos(angle) < 0);
  }

  /** 모습을 감춘다 · 드러낸다 */
  veil(on: boolean) {
    this.untargetable = on;
    this.setAlpha(on ? 0 : 1);
    this.shadowImg.setVisible(!on);
    this.title?.setVisible(!on);
  }

  /** 성난 변종: 걸음과 달려드는 간격이 빨라진다 */
  hasten(k: number) {
    (this.stats as { speed: number }).speed = Math.round(this.stats.speed * k);
    this.setBaseTint(0xff9a80);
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

  /** 느려짐: 걸음만 느려지고 공격 예고는 그대로다. 보스는 절반만 */
  slow(pct: number, ms: number) {
    if (!this.alive) return;
    const now = this.scene.time.now;
    const p = this.staggerable ? pct : pct / 2;
    this.slowPct = now < this.slowUntil ? Math.max(this.slowPct, p) : p;
    this.slowUntil = Math.max(this.slowUntil, now + ms);
  }

  get chilled() {
    return this.scene.time.now < this.slowUntil;
  }

  /** 느려짐을 푼다 (한기가 깨질 때) */
  thaw() {
    this.slowUntil = 0;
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
    this.fightFrom = this.scene.time.now;
    const mark = this.scene.add
      .text(this.x, this.y - (this.skin ? this.headRoom : this.displayHeight) - 2, '!', { fontFamily: 'monospace', fontSize: '10px', color: '#ffdd55', stroke: '#000', strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setResolution(4)
      .setDepth(9999);
    this.scene.tweens.add({ targets: mark, y: mark.y - 6, alpha: 0, duration: 600, delay: 200, onComplete: () => mark.destroy() });
  }

  /** 쫓기를 그만두고 그 자리에서 다시 어슬렁거린다 */
  calm() {
    if (!this.alive || !this.aggro) return;
    this.aggro = false;
    this.trick?.stop();
    this.interrupt();
    this.telegraph.clear();
    this.setAngle(0);
    this.halt();
    this.home = { x: this.x, y: this.y };
  }

  private wander(time: number) {
    if (time >= this.wanderUntil) {
      const dHome = Phaser.Math.Distance.Between(this.x, this.y, this.home.x, this.home.y);
      if (Math.random() < 0.45) {
        this.wanderVec = { x: 0, y: 0 };
      } else {
        // 집에서 멀어졌으면 돌아가는 쪽으로
        const ang = dHome > this.wanderRange ? Math.atan2(this.home.y - this.y, this.home.x - this.x) : Math.random() * Math.PI * 2;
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
    if (!this.steady) this.onHurt();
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
    this.trick?.destroy();
    this.trick = null;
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

  /** 상태 깊이 세 칸. 가득 차면 흰 테두리가 깜빡인다 = 묵직한 한 방 · 궁극기로 터뜨릴 때 */
  private drawMarks(time: number) {
    const x = this.x - 8;
    const y = this.y - this.headRoom - 10;
    const g = this.hpBar.setDepth(this.y + 2);
    if (this.markDepth >= 3 && time % 400 < 240) g.fillStyle(0xffffff, 1).fillRect(x - 2, y - 2, 20, 7);
    g.fillStyle(0x000000, 0.75).fillRect(x - 1, y - 1, 18, 5);
    for (let i = 0; i < this.markDepth; i++) g.fillStyle(this.marks[i % this.marks.length], 1).fillRect(x + i * 5.5, y, 5, 3);
  }

  private drawHpBar(time: number) {
    this.hpBar.clear();
    if (this.marks.length && this.alive) this.drawMarks(time);
    if (!this.showHpBar || (time > this.hpBarUntil && !(this.steady && this.aggro)) || this.untargetable || this.hp >= this.maxHp) return;
    const w = this.steady ? 32 : 14;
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
    this.trick?.destroy();
    this.trick = null;
    this.telegraph?.destroy();
    this.shadowImg?.destroy();
    if (this.skin && this.alive) this.skin.destroy();
    this.hpBar?.destroy();
    this.title?.destroy();
    this.stunStars?.destroy();
    super.destroy(fromScene);
  }
}

