import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { type EnemyStats, VICE } from '../config';
import { fxOf } from '../fx/fx';
import { inSector } from '../systems/combat';
import { Enemy } from './Enemy';
import type { ChiefHost } from './GoblinChief';
import { iceSpike } from './ice';
import type { Player } from './Player';

type St = 'chase' | 'combo' | 'thrustWind' | 'thrust' | 'guardIn' | 'guard' | 'counter' | 'waveWind' | 'roll' | 'call' | 'open' | 'recover';
type Move = 'combo' | 'thrust' | 'guard' | 'wave';
/** 멈춰 있는 자세: 베기 다섯 장 가운데 1 = 칼을 치켜듦, 3 = 칼을 앞으로 뻗음 */
const POSE: Partial<Record<St, number>> = { thrustWind: 1, thrust: 3, guardIn: 1, guard: 1, call: 1 };
/** 베기 그림에서 칼을 든 마지막 장이 지나가는 시간 */
const LIFT = 45;

/**
 * 얼어붙은 부단장 (긴 겨울 2막 보스). 사람의 검술로 싸운다.
 * - 세 번 베기: 한 걸음씩 다가오며 부채꼴 셋. 마지막이 가장 넓다
 * - 찌르기: 긴 직선 예고 → 단숨에 (2단계 두 번)
 * - 얼음 물결: 앞으로 뻗어 나가는 얼음 가시 줄
 * - **받아치기: 푸른 고리가 뜬 동안 때리면 크게 되갚는다. 손을 멈추고 기다리면 자세가 풀리며 빈틈 (×1.5)**
 * - 구르기: 곁에 오래 붙어 있으면 굴러서 빠져나간다
 * - 체력 70% · 35% 에서 가라앉은 파수꾼을 부르고, 50% 에서 망루에 눈보라가 친다
 */
export class Vice extends Enemy {
  readonly kind = 'vice';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private phase = 1;
  private calls = 0;
  private cut = 0;
  private thrusts = 0;
  private reach = 0;
  private from = { x: 0, y: 0 };
  private struck = false;
  private last: Move | '' = '';
  private guardAt = 0;
  private rollAt = 0;
  private provoked = false;
  private closeMs = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly bossHost: ChiefHost, stats: EnemyStats = VICE.stats) {
    super(scene, x, y, 'vice', stats, bossHost);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 120;
    this.exposeMult = VICE.guard.exposeMult;
    this.nextAttackAt = scene.time.now + 1200;
    this.guardAt = scene.time.now + 5000;
    this.rollAt = scene.time.now + 4000;
  }

  /** 눈보라를 부른 뒤인가 (하늘이 읽는다) */
  get raging() {
    return this.alive && this.phase === 2;
  }
  /** 받아치기 자세인가 (시험 · 안내) */
  get guarding() {
    return this.alive && this.s === 'guard';
  }
  private get pace() {
    return (this.phase === 2 ? 1.15 : 1) * this.ragePace;
  }
  private get coat() {
    return this.phase === 2 ? 0xc4e4ff : null;
  }
  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  protected think(time: number, delta: number, player: Player) {
    const ratio = this.hp / this.maxHp;
    const calm = this.s === 'chase' || this.s === 'recover';
    if (this.phase === 1 && ratio <= VICE.phase2 && calm) {
      this.phase = 2;
      this.setBaseTint(this.coat);
      this.bossHost.onBossPhase(2);
    }
    if (calm && this.calls < VICE.callAt.length && ratio <= VICE.callAt[this.calls]) {
      this.calls++;
      this.enter('call', time, 950);
      this.skin?.face(Math.PI / 2);
      this.scene.cameras.main.shake(350, 0.006);
      sfx('phase');
    }
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    this.closeMs = d < VICE.roll.range ? this.closeMs + delta : 0;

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
        if (this.closeMs > 900 && time >= this.rollAt) {
          this.roll(time, player);
          break;
        }
        if (d > VICE.combo.range - 8) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'combo': {
        const last = this.cut === 2;
        const [reach, half] = last ? [VICE.combo.lastReach, VICE.combo.lastAngle] : [VICE.combo.reach, VICE.combo.halfAngle];
        const total = (this.cut ? VICE.combo.next * (last ? 1.35 : 1) : VICE.combo.windup) / this.pace;
        this.drawSectorTelegraph(this.aim, reach, half, 1 - (this.stateUntil - time) / total);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        sfx('dodge');
        if (inSector(this, this.aim, player, reach, half, 5)) player.hurt(this.stats.atk * (last ? VICE.combo.lastMult : 1), this.x, this.y);
        fxOf(this.scene).play('spin', 'ice', this.x + Math.cos(this.aim) * reach * 0.5, this.y - 6 + Math.sin(this.aim) * reach * 0.5, { size: reach * 1.3, rot: this.aim });
        if (last) this.enter('recover', time, VICE.recover / this.pace);
        else {
          this.cut++;
          this.turn(player);
          this.body2().setVelocity(Math.cos(this.aim) * VICE.combo.step, Math.sin(this.aim) * VICE.combo.step);
          const ms = (VICE.combo.next * (this.cut === 2 ? 1.35 : 1)) / this.pace;
          this.enter('combo', time, ms);
          this.skin?.attack(ms * 1.3, this.aim, { hitAt: ms - LIFT });
          this.scene.time.delayedCall(90, () => this.alive && this.s === 'combo' && this.halt());
        }
        break;
      }

      case 'thrustWind': {
        const total = VICE.thrust.windup / this.pace;
        this.drawLineTelegraph(this.aim, this.reach, VICE.thrust.width, 1 - (this.stateUntil - time) / total);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.from = { x: this.x, y: this.y };
        this.struck = false;
        sfx('dodge');
        this.enter('thrust', time, (this.reach / VICE.thrust.speed) * 1000 + 60);
        break;
      }

      case 'thrust': {
        const body = this.body2();
        body.setVelocity(Math.cos(this.aim) * VICE.thrust.speed, Math.sin(this.aim) * VICE.thrust.speed);
        this.skin?.ghost(0x9fd8ff);
        if (!this.struck && d <= this.radius + 9) {
          this.struck = true;
          player.hurt(this.stats.atk * VICE.thrust.mult, this.x - Math.cos(this.aim) * 10, this.y - Math.sin(this.aim) * 10);
        }
        const gone = Phaser.Math.Distance.Between(this.from.x, this.from.y, this.x, this.y);
        if (body.blocked.none && gone < this.reach && time < this.stateUntil) break;
        this.halt();
        if (--this.thrusts > 0 && !player.dead) this.thrust(time, player);
        else this.enter('recover', time, (VICE.recover + 200) / this.pace);
        break;
      }

      case 'guardIn':
        this.halt();
        this.ring(1 - (this.stateUntil - time) / VICE.guard.tellMs, 0xbfe8ff);
        if (time < this.stateUntil) break;
        this.provoked = false;
        this.enter('guard', time, VICE.guard.ms);
        break;

      case 'guard':
        this.halt();
        this.ring(1, 0x5ac8ff);
        if (this.provoked) {
          this.telegraph.clear();
          this.setBaseTint(this.coat);
          this.turn(player);
          this.enter('counter', time, VICE.guard.delayMs);
          this.skin?.spin(VICE.guard.delayMs + 260);
          sfx('roar');
        } else if (time >= this.stateUntil) {
          // 참고 기다렸다: 자세가 무너진다
          this.telegraph.clear();
          this.exposed = true;
          this.setBaseTint(0xffe0a0);
          this.bossHost.onBossPhase(-1);
          this.enter('open', time, VICE.guard.exposeMs);
        }
        break;

      case 'counter': {
        this.halt();
        this.drawCircleTelegraph(this.x, this.y, VICE.guard.radius, 1 - (this.stateUntil - time) / VICE.guard.delayMs);
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        sfx('slam');
        this.scene.cameras.main.shake(180, 0.008);
        fxOf(this.scene).play('shock', 'ice', this.x, this.y, { size: VICE.guard.radius * 2.1, depth: 1.8 });
        if (d <= VICE.guard.radius + 3) player.hurt(this.stats.atk * VICE.guard.mult, this.x, this.y);
        this.enter('recover', time, VICE.recover / this.pace);
        break;
      }

      case 'open':
        this.halt();
        if (time < this.stateUntil) break;
        this.exposed = false;
        this.setBaseTint(this.coat);
        this.enter('chase', time, 0);
        break;

      case 'waveWind': {
        const { lines, linesP2, steps, gap, spread, width } = { ...VICE.wave, width: VICE.wave.radius * 2 };
        const n = this.phase === 2 ? linesP2 : lines;
        const total = VICE.wave.windup / this.pace;
        const p = 1 - (this.stateUntil - time) / total;
        this.telegraph.clear();
        this.telegraph.lineStyle(width * 0.5, 0x8fd8ff, 0.12 + 0.2 * p);
        for (let i = 0; i < n; i++) {
          const a = this.aim + (i - (n - 1) / 2) * spread;
          this.telegraph.lineBetween(this.x, this.y, this.x + Math.cos(a) * steps * gap, this.y + Math.sin(a) * steps * gap);
        }
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.scene.cameras.main.shake(160, 0.006);
        sfx('phase');
        this.iceWave(player, n);
        this.enter('recover', time, (VICE.recover + 250) / this.pace);
        break;
      }

      case 'roll':
        this.body2().setVelocity(Math.cos(this.aim) * VICE.roll.speed, Math.sin(this.aim) * VICE.roll.speed);
        this.skin?.ghost(0xbfe4ff);
        if (time < this.stateUntil && this.body2().blocked.none) break;
        this.halt();
        this.untargetable = false;
        this.turn(player);
        this.enter('chase', time, 0);
        this.nextAttackAt = time + 350;
        break;

      case 'call':
        this.halt();
        if (time < this.stateUntil) break;
        this.bossHost.summonMinions(this.x, this.y);
        this.enter('chase', time, 0);
        this.nextAttackAt = time + 700;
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
    if (this.skin) {
      this.skin.pose = POSE[s] ?? null;
      this.skin.slump = s === 'open' ? 2 : null; // 칼을 짚고 무릎을 꿇는다
    }
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) this.nextAttackAt = time + Phaser.Math.Between(350, 750) / this.pace;
  }

  private turn(player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    this.skin?.face(this.aim);
  }

  /** 받아치기 자세의 푸른 고리 */
  private ring(p: number, color: number) {
    const r = 14 + 12 * (2 - p);
    this.telegraph.clear();
    this.telegraph.fillStyle(color, 0.16 * p).fillCircle(this.x, this.y - 6, r);
    this.telegraph.lineStyle(2, color, 0.4 + 0.6 * p).strokeCircle(this.x, this.y - 6, r);
  }

  private choose(time: number, d: number, player: Player) {
    const near = d <= VICE.combo.range + 8;
    const pool: Move[] = near ? ['combo', 'combo', 'wave'] : ['thrust', 'wave', 'thrust'];
    if (time >= this.guardAt && d < 90) pool.push('guard', 'guard', 'guard');
    const list = pool.filter((m) => m !== this.last || m === 'combo');
    const pick = list[Math.floor(Math.random() * list.length)];
    this.last = pick;
    this.halt();
    this.nextAttackAt = Number.POSITIVE_INFINITY;
    this.turn(player);
    if (pick === 'combo') {
      this.cut = 0;
      this.enter('combo', time, VICE.combo.windup / this.pace);
      this.skin?.attack((VICE.combo.windup / this.pace) * 1.3, this.aim, { hitAt: VICE.combo.windup / this.pace - LIFT });
    } else if (pick === 'thrust') {
      this.thrusts = this.phase === 2 ? 2 : 1;
      this.thrust(time, player);
    } else if (pick === 'guard') {
      this.guardAt = time + VICE.guard.everyMs;
      this.enter('guardIn', time, VICE.guard.tellMs);
      this.scene.time.delayedCall(0, () => this.alive && this.setBaseTint(0x8fd8ff));
      this.bossHost.onBossPhase(-2);
    } else {
      this.enter('waveWind', time, VICE.wave.windup / this.pace);
      this.skin?.attack((VICE.wave.windup / this.pace) * 1.2, this.aim, { hitAt: VICE.wave.windup / this.pace - LIFT });
    }
  }

  private thrust(time: number, player: Player) {
    this.turn(player);
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    this.reach = Phaser.Math.Clamp(d + 45, VICE.thrust.min, VICE.thrust.max);
    this.enter('thrustWind', time, VICE.thrust.windup / this.pace);
  }

  private roll(time: number, player: Player) {
    this.rollAt = time + VICE.roll.everyMs;
    this.closeMs = 0;
    // 등 뒤나 옆으로 빠진다
    this.aim = Math.atan2(this.y - player.y, this.x - player.x) + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.8);
    this.untargetable = true;
    sfx('dodge');
    this.enter('roll', time, VICE.roll.ms);
    this.skin?.howl(VICE.roll.ms + 40, this.aim);
  }

  /** 앞으로 뻗는 얼음 가시 줄. 한 번의 물결에는 한 번만 맞는다 */
  private iceWave(player: Player, n: number) {
    const { scene, x: ox, y: oy, aim } = this;
    const w = VICE.wave;
    const once = { hit: false };
    for (let i = 0; i < n; i++) {
      const a = aim + (i - (n - 1) / 2) * w.spread;
      for (let k = 1; k <= w.steps; k++) {
        scene.time.delayedCall(k * w.stepMs, () => {
          if (!this.alive || !this.active) return;
          iceSpike(scene, ox + Math.cos(a) * k * w.gap, oy + Math.sin(a) * k * w.gap, {
            radius: w.radius,
            delayMs: w.delayMs,
            still: () => this.alive && this.active,
            onRise: (x, y) => {
              if (once.hit || Phaser.Math.Distance.Between(x, y, player.x, player.y) > w.radius + 3) return;
              once.hit = player.hurt(this.stats.atk * w.mult, x, y) !== false;
            },
          });
        });
      }
    }
  }

  override takeHit(amount: number, crit: boolean, fromAngle: number, heavy: boolean) {
    if (this.s === 'guard') {
      // 플레이어가 친 것만 되갚는다 (용병 · 지속 피해에는 넘어가지 않는다)
      const p = (this.scene as unknown as { player?: Player }).player;
      if (p && this.scene.time.now - p.lastAttackAt < 450) this.provoked = true;
      amount = Math.max(1, Math.round(amount * VICE.guard.cut));
    }
    super.takeHit(amount, crit, fromAngle, heavy);
  }

  protected override die() {
    this.exposed = false;
    this.untargetable = false;
    super.die();
  }
}
