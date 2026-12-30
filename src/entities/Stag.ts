import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { type EnemyStats, STAG } from '../config';
import { fxOf } from '../fx/fx';
import { iceTexture } from '../scenes/lpcPass';
import { inSector } from '../systems/combat';
import { Enemy } from './Enemy';
import type { ChiefHost } from './GoblinChief';
import type { Player } from './Player';

type St = 'chase' | 'gore' | 'chargeWind' | 'charging' | 'stunned' | 'stompWind' | 'howl' | 'recover';

interface Pillar {
  x: number;
  y: number;
  img: Phaser.GameObjects.Image;
  zone: Phaser.GameObjects.Zone;
}

/**
 * 서리뿔 큰사슴 (긴 겨울 1막 보스)
 * - 뿔 휘두르기: 부채꼴 예고 → 들이받기 (2단계 두 번)
 * - 긴 돌진: 직선 예고 → 끝까지 내달린다. **얼음 기둥에 부딪히면 기둥이 깨지고 2.2초 동안 멍해진다 (빈틈 ×1.5)**
 * - 발구르기: 제자리 원형 + 플레이어를 따라 솟는 얼음 가시
 * - 체력 70% · 35% 에서 서리 늑대를 부르고, 50% 에서 눈보라와 함께 기둥이 새로 솟고 돌진이 두 번이 된다
 */
export class Stag extends Enemy {
  readonly kind = 'stag';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private from = { x: 0, y: 0 };
  private phase = 1;
  private howls = 0;
  private hitsLeft = 0;
  private chargesLeft = 0;
  private reach = 0;
  private struck = false;
  private last = '';
  private pillars: Pillar[] = [];
  private regrowAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly bossHost: ChiefHost, stats: EnemyStats = STAG.stats) {
    super(scene, x, y, 'stag', stats, bossHost);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 120;
    this.exposeMult = STAG.charge.exposeMult;
    this.nextAttackAt = scene.time.now + 1200;
    this.grow(STAG.pillars.count);
  }

  /** 눈보라를 부른 뒤인가 (하늘이 읽는다) */
  get raging() {
    return this.alive && this.phase === 2;
  }
  private get pace() {
    return (this.phase === 2 ? 1.2 : 1) * this.ragePace;
  }
  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  protected think(time: number, _delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    const calm = this.s === 'chase' || this.s === 'recover';
    if (this.phase === 1 && ratio <= STAG.phase2 && calm) {
      this.phase = 2;
      this.setBaseTint(0xbfe4ff);
      this.bossHost.onBossPhase(2);
      this.grow(STAG.pillars.countP2);
    }
    if (calm && this.howls < STAG.howlAt.length && ratio <= STAG.howlAt[this.howls]) {
      this.howls++;
      this.halt();
      this.enter('howl', time, 900);
      this.skin?.howl(900, this.flipX ? Math.PI : 0);
      this.scene.cameras.main.shake(400, 0.007);
    }
    // 기둥이 다 깨지면 얼마 뒤 다시 솟는다 (빈틈을 만들 길이 끊기지 않게)
    if (this.pillars.length < 2) {
      if (!this.regrowAt) this.regrowAt = time + STAG.pillars.regrowMs;
      else if (time >= this.regrowAt && calm) this.grow(STAG.pillars.count);
    }

    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    switch (this.s) {
      case 'chase':
        if (player.dead) {
          this.halt();
          break;
        }
        if (time >= this.nextAttackAt) {
          this.choose(time, d, player);
          break;
        }
        if (d > STAG.gore.range - 6) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'gore': {
        const total = STAG.gore.windup / this.pace;
        this.drawSectorTelegraph(this.aim, STAG.gore.reach, STAG.gore.halfAngle, 1 - (this.stateUntil - time) / total);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        if (inSector(this, this.aim, player, STAG.gore.reach, STAG.gore.halfAngle, 5)) player.hurt(this.stats.atk, this.x, this.y);
        fxOf(this.scene).play('spin', 'ice', this.x + Math.cos(this.aim) * 22, this.y - 6 + Math.sin(this.aim) * 22, { size: 56, rot: this.aim });
        this.body2().setVelocity(Math.cos(this.aim) * 90, Math.sin(this.aim) * 90);
        if (--this.hitsLeft > 0) {
          this.turn(player);
          this.enter('gore', time, total * 0.8);
          this.skin?.attack(total, this.aim);
        } else this.enter('recover', time, STAG.recover / this.pace);
        break;
      }

      case 'chargeWind': {
        const total = STAG.charge.windup / this.pace;
        this.drawLineTelegraph(this.aim, this.reach, STAG.charge.width, 1 - (this.stateUntil - time) / total);
        this.halt();
        this.x += Math.sin(time * 0.09) * 0.4;
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.from = { x: this.x, y: this.y };
        this.struck = false;
        sfx('dodge');
        this.enter('charging', time, (this.reach / STAG.charge.speed) * 1000 + 80);
        break;
      }

      case 'charging': {
        const body = this.body2();
        body.setVelocity(Math.cos(this.aim) * STAG.charge.speed, Math.sin(this.aim) * STAG.charge.speed);
        if (!this.struck && d <= this.radius + 9) {
          this.struck = true;
          player.hurt(this.stats.atk * STAG.charge.mult, this.x - Math.cos(this.aim) * 10, this.y - Math.sin(this.aim) * 10);
        }
        this.skin?.ghost(0x9fd8ff);
        const hit = this.pillars.find((p) => Phaser.Math.Distance.Between(this.x, this.y, p.x, p.y) <= STAG.pillars.hit);
        if (hit) {
          this.crash(time, hit);
          break;
        }
        const gone = Phaser.Math.Distance.Between(this.from.x, this.from.y, this.x, this.y);
        if (!body.blocked.none || gone >= this.reach || time >= this.stateUntil) {
          this.halt();
          if (--this.chargesLeft > 0 && !player.dead) this.charge(time, player);
          else this.enter('recover', time, (STAG.recover + 350) / this.pace);
        }
        break;
      }

      case 'stunned':
        this.halt();
        if (time >= this.stateUntil) {
          this.exposed = false;
          this.setBaseTint(this.phase === 2 ? 0xbfe4ff : null);
          this.enter('chase', time, 0);
        }
        break;

      case 'stompWind': {
        this.drawCircleTelegraph(this.x, this.y, STAG.stomp.radius, 1 - (this.stateUntil - time) / (STAG.stomp.windup / this.pace));
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.scene.cameras.main.shake(180, 0.008);
        sfx('phase');
        if (d <= STAG.stomp.radius + 4) player.hurt(this.stats.atk * STAG.stomp.mult, this.x, this.y);
        fxOf(this.scene).play('shock', 'ice', this.x, this.y, { size: STAG.stomp.radius * 2.2, depth: 1.8 });
        this.spikes(player, this.phase === 2 ? STAG.spike.countP2 : STAG.spike.count);
        this.enter('recover', time, STAG.recover / this.pace);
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

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.stateUntil = time + ms;
    if (this.skin) this.skin.running = s === 'charging';
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) this.nextAttackAt = time + Phaser.Math.Between(350, 750) / this.pace;
  }

  private turn(player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    this.skin?.face(this.aim);
  }

  private choose(time: number, d: number, player: Player) {
    let pick = d <= STAG.gore.range + 4 ? (Math.random() < 0.6 ? 'gore' : 'stomp') : d > 70 && Math.random() < 0.65 ? 'charge' : Math.random() < 0.5 ? 'stomp' : 'charge';
    if (pick === this.last && pick !== 'gore') pick = pick === 'charge' ? 'stomp' : 'charge';
    this.last = pick;
    this.halt();
    this.nextAttackAt = Number.POSITIVE_INFINITY;
    this.turn(player);
    if (pick === 'gore') {
      this.hitsLeft = this.phase === 2 ? 2 : 1;
      this.skin?.attack((STAG.gore.windup / this.pace) * 1.3, this.aim);
      this.enter('gore', time, STAG.gore.windup / this.pace);
    } else if (pick === 'stomp') {
      this.skin?.attack((STAG.stomp.windup / this.pace) * 1.2, this.aim);
      this.enter('stompWind', time, STAG.stomp.windup / this.pace);
    } else {
      this.chargesLeft = this.phase === 2 ? 2 : 1;
      this.charge(time, player);
    }
  }

  private charge(time: number, player: Player) {
    this.turn(player);
    // 늘 플레이어를 지나쳐 달린다. 기둥 뒤에 서면 기둥을 들이받는다
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    this.reach = Phaser.Math.Clamp(d + 70, STAG.charge.min, STAG.charge.max);
    this.enter('chargeWind', time, STAG.charge.windup / this.pace);
  }

  /** 얼음 기둥을 들이받았다: 빈틈 */
  private crash(time: number, p: Pillar) {
    this.halt();
    this.shatter(p);
    this.chargesLeft = 0;
    this.exposed = true;
    this.setBaseTint(0xffe0a0);
    this.skin?.cancel();
    this.scene.cameras.main.shake(300, 0.012);
    this.bossHost.onBossPhase(-1);
    this.enter('stunned', time, STAG.charge.stunMs);
  }

  // ---------- 얼음 기둥 ----------

  private shatter(p: Pillar) {
    this.pillars = this.pillars.filter((o) => o !== p);
    p.zone.destroy();
    this.scene.tweens.killTweensOf(p.img);
    p.img.destroy();
    this.regrowAt = 0;
    sfx('phase');
    fxOf(this.scene).play('shock', 'ice', p.x, p.y, { size: 60, depth: 1.8 });
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const s = this.scene.add.image(p.x, p.y - 8, 'px').setTint(i % 2 ? 0x8fd0ee : 0xeefaff).setScale(2).setDepth(p.y + 6);
      this.scene.tweens.add({ targets: s, x: p.x + Math.cos(a) * 30, y: p.y - 4 + Math.sin(a) * 20, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
    }
  }

  /** 기둥을 n 개까지 채운다. 플레이어와 큰사슴 바로 옆은 피한다 */
  private grow(n: number) {
    const { scene } = this;
    this.regrowAt = 0;
    const w = scene as unknown as { solids?: Phaser.Physics.Arcade.StaticGroup; player?: Player };
    const turn = Math.random() * Math.PI;
    for (let i = 0; i < 12 && this.pillars.length < n; i++) {
      const a = turn + (Math.PI * 2 * i) / 6 + (i >= 6 ? 0.5 : 0);
      const x = this.home.x + Math.cos(a) * STAG.pillars.ring[0];
      const y = this.home.y + STAG.pillars.down + Math.sin(a) * STAG.pillars.ring[1];
      const near = (o: { x: number; y: number } | undefined, r: number) => !!o && Phaser.Math.Distance.Between(o.x, o.y, x, y) < r;
      if (near(this, 34) || near(w.player, 30) || this.pillars.some((p) => near(p, 50))) continue;
      const img = scene.add.image(x, y + 5, iceTexture(scene, i % 3)).setOrigin(0.5, 1).setScale(0.6, 0).setDepth(y + 4);
      scene.tweens.add({ targets: img, scaleY: 0.9, duration: 420, ease: 'Back.easeOut' });
      const zone = scene.add.zone(x, y, 14, 10);
      scene.physics.add.existing(zone, true);
      w.solids?.add(zone);
      this.pillars.push({ x, y, img, zone });
    }
  }

  /** 얼음 가시: 플레이어가 선 자리와 그 둘레에 차례로 솟는다 */
  private spikes(player: Player, n: number) {
    const { scene } = this;
    for (let i = 0; i < n; i++) {
      scene.time.delayedCall((i * STAG.spike.gapMs) / this.pace, () => {
        if (!this.alive || player.dead || !this.active) return;
        const x = player.x;
        const y = player.y;
        const r = STAG.spike.radius;
        const ring = scene.add.circle(x, y, r, 0x8fd8ff, 0.2).setStrokeStyle(1.5, 0xff5040, 0.9).setDepth(1.6);
        const fill = scene.add.circle(x, y, 1, 0xff5040, 0.3).setDepth(1.6);
        scene.tweens.add({ targets: fill, radius: r, duration: STAG.spike.delayMs });
        scene.time.delayedCall(STAG.spike.delayMs, () => {
          scene.tweens.killTweensOf(fill);
          ring.destroy();
          fill.destroy();
          if (!this.alive || !this.active) return;
          const ice = scene.add.image(x, y + 5, iceTexture(scene, i % 3)).setOrigin(0.5, 1).setScale(0.5, 0).setDepth(y + 3);
          scene.tweens.add({ targets: ice, scaleY: 0.75, duration: 90, yoyo: true, hold: 260, onComplete: () => ice.destroy() });
          if (Phaser.Math.Distance.Between(x, y, player.x, player.y) <= r + 3) player.hurt(this.stats.atk * STAG.spike.mult, x, y);
        });
      });
    }
  }

  protected override die() {
    this.exposed = false;
    for (const p of [...this.pillars]) this.shatter(p);
    super.die();
  }
}
