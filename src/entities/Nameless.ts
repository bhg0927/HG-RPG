import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { type EnemyStats, NAMELESS } from '../config';
import type { WinterMove } from '../data/names';
import { fxOf } from '../fx/fx';
import { settings } from '../input/controls';
import { nightTexture, placeThrone } from '../scenes/world/throne';
import { flicker, type Hearth, placeHearth, setHeat } from '../scenes/world/hearth';
import { inSector } from '../systems/combat';
import { Enemy } from './Enemy';
import type { ChiefHost } from './GoblinChief';
import { iceSpike } from './ice';
import type { Player } from './Player';

/** 싸움의 고비: 긴 밤이 온다 · 밤이 걷힌다 · 이름을 부른다 · 화로가 밝게 탄다 · 용의 불이 덮친다 */
export type WinterBeat = 'night' | 'dawn' | 'call' | 'ready' | 'burn';
export interface NamelessHost extends ChiefHost {
  /** 바람에 밀린다. 막힌 곳으로는 밀리지 않는다 */
  pushPlayer(dx: number, dy: number): void;
  onWinterBeat(beat: WinterBeat): void;
}

type St = 'chase' | 'claw' | 'ringWind' | 'spearWind' | 'breathWind' | 'breath' | 'gustWind' | 'gust' | 'rise' | 'night' | 'call' | 'open' | 'recover';
type Move = WinterMove | 'claw';

interface Fire extends Hearth {
  x: number;
  y: number;
  heat: number;
  lit: boolean;
}
interface FrostRing {
  x: number;
  y: number;
  r: number;
  gaps: number[];
  half: number;
  done: boolean;
}

const N = NAMELESS;
const between = Phaser.Math.Distance.Between;

/**
 * 이름 없는 겨울 (긴 겨울의 마지막 보스). 왕좌의 화로 넷이 싸움의 열쇠다.
 * - 할퀴기: 곁에 있으면 두 팔로 (부채꼴 둘)
 * - 서리 고리: 틈이 있는 고리가 퍼진다. 틈으로 지나거나 구르기
 * - 얼음 창 비: 발밑으로 잇달아 떨어진다. 계속 움직이기
 * - 겨울 숨결: 앞으로 길게 내쉰다. 옆으로 돌기
 * - 눈보라: 바람이 밀어붙이고 바람길에 얼음이 솟는다
 * - **이름 조각(known)을 찾았으면 그 공격이 약하다** (data/names.ts)
 * - **긴 밤: 체력 66% · 33% 에서 떠올라 사라지고 화로 하나만 탄다. 불은 차례로 옮겨 붙고, 불 밖은 얼어붙는다**
 * - 두 번째 밤이 끝나면 주인공이 용의 이름을 부른다. 화로 넷이 모두 살아나고, 밝게 타는 화로에 서면 용의 불이 겨울을 덮쳐 빈틈이 난다
 */
export class Nameless extends Enemy {
  readonly kind = 'nameless';
  private s: St = 'chase';
  private stateUntil = 0;
  private nextAttackAt = 0;
  private aim = 0;
  private cut = 0;
  private lastMove: Move | '' = '';
  private nights = 0;
  /** 용의 이름을 부른 뒤 */
  private called = false;
  private readonly known: ReadonlySet<WinterMove>;
  private readonly fires: Fire[];
  private readonly ringGfx: Phaser.GameObjects.Graphics;
  /** 긴 밤의 어둠. 켜진 불 둘레만 밝다 */
  private readonly dark: Phaser.GameObjects.Image;
  private gloom = 0;
  private readonly guide: Phaser.GameObjects.Graphics;
  private readonly rings: FrostRing[] = [];
  private ringAt: number[] = [];
  private spears = { left: 0, at: 0 };
  private tickAt = 0;
  private hop = 0;
  private hopAt = 0;
  private warm = 0;
  private nextWarm = 0;
  private coldAt = 0;
  /** 밝게 타는 화로 (-1 = 없음) */
  private bright = -1;
  private brightAt = Infinity;
  private brightUntil = 0;
  private readonly seat: { x: number; y: number };

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly winterHost: NamelessHost, stats: EnemyStats = N.stats, known: Iterable<WinterMove> = []) {
    super(scene, x, y, 'nameless', stats, winterHost);
    this.known = new Set(known);
    this.staggerable = false;
    this.enrageEnabled = true;
    this.showHpBar = false;
    this.aggroRange = 130;
    this.exposeMult = N.exposeMult;
    this.nextAttackAt = scene.time.now + 1300;
    this.seat = { x, y };
    this.ringGfx = scene.add.graphics().setDepth(1.7);
    this.dark = scene.add.image(x, y, nightTexture(scene, N.night.safe)).setScale(2).setDepth(8800).setVisible(false);
    this.guide = scene.add.graphics().setDepth(1.8);
    placeThrone(scene, x, y);
    this.fires = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const fx = x + sx * 58;
      const fy = y + 10 + sy * 82;
      const f: Fire = { ...placeHearth(scene, fx, fy + 6), x: fx, y: fy, heat: 0, lit: false };
      setHeat(f, 0);
      return f;
    });
  }

  /** 밤이거나 용의 이름을 부르기 전의 눈보라 (하늘이 읽는다) */
  get raging() {
    return this.alive && (this.s === 'night' || this.s === 'rise' || this.s === 'gust' || (this.nights > 0 && !this.called));
  }
  /** 긴 밤에 서야 할 불 (시험 · 봇) */
  get haven(): { x: number; y: number } | null {
    return this.s === 'night' ? this.fires[this.warm] : null;
  }
  /** 용의 불을 부를 수 있는 화로 */
  get beacon(): { x: number; y: number } | null {
    return this.bright >= 0 ? this.fires[this.bright] : null;
  }
  private get pace() {
    return (this.nights > 0 ? 1.12 : 1) * this.ragePace;
  }
  private get far() {
    return this.nights > 0;
  }
  private body2() {
    return this.body as Phaser.Physics.Arcade.Body;
  }
  private get floor() {
    return this.nights < N.night.at.length ? Math.ceil(this.maxHp * (N.night.at[this.nights] - 0.03)) : 0;
  }

  protected think(time: number, delta: number, player: Player) {
    const calm = this.s === 'chase' || this.s === 'recover';
    if (calm && !player.dead && this.nights < N.night.at.length && this.hp / this.maxHp <= N.night.at[this.nights]) this.startNight(time);
    this.tend(time, delta, player);
    this.shade(delta);
    this.tickRings(time, delta, player);
    this.tickSpears(time, player);
    const d = between(this.x, this.y, player.x, player.y);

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
        if (d > N.claw.range - 10) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        break;

      case 'claw': {
        const total = (this.cut ? N.claw.next : N.claw.windup) / this.pace;
        this.drawSectorTelegraph(this.aim, N.claw.reach, N.claw.halfAngle, 1 - (this.stateUntil - time) / total);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        sfx('heavy');
        if (inSector(this, this.aim, player, N.claw.reach, N.claw.halfAngle, 5)) player.hurt(this.stats.atk * N.claw.mult, this.x, this.y);
        fxOf(this.scene).play('spin', 'ice', this.x + Math.cos(this.aim) * 28, this.y - 8 + Math.sin(this.aim) * 28, { size: N.claw.reach * 1.4, rot: this.aim });
        if (this.cut) this.enter('recover', time, N.recover / this.pace);
        else {
          this.cut = 1;
          this.turn(player);
          this.enter('claw', time, N.claw.next / this.pace);
          this.skin?.attack((N.claw.next / this.pace) * 1.4, this.aim);
        }
        break;
      }

      case 'ringWind': {
        const p = 1 - (this.stateUntil - time) / (N.ring.windup / this.pace);
        this.telegraph.clear();
        this.telegraph.lineStyle(3, 0x9fe0ff, 0.3 + 0.6 * p).strokeCircle(this.x, this.y, 46 - 30 * p);
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        const n = this.far && !this.known.has('ring') ? 2 : 1;
        this.ringAt = Array.from({ length: n }, (_, i) => time + (i * N.ring.everyMs) / this.pace);
        this.enter('recover', time, ((n - 1) * N.ring.everyMs + N.recover) / this.pace);
        break;
      }

      case 'spearWind':
        this.halt();
        if (time < this.stateUntil) break;
        this.spears = { left: Math.ceil((this.far ? N.spear.countP2 : N.spear.count) * (this.known.has('spear') ? 0.5 : 1)), at: time };
        // 창이 떨어지는 동안에도 겨울은 다가온다
        this.enter('recover', time, N.recover / this.pace);
        break;

      case 'breathWind': {
        const half = this.known.has('breath') ? N.breath.weak.half : N.breath.half;
        this.drawSectorTelegraph(this.aim, N.breath.reach, half, 1 - (this.stateUntil - time) / (N.breath.windup / this.pace));
        this.halt();
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        sfx('gust');
        this.tickAt = time;
        this.enter('breath', time, this.known.has('breath') ? N.breath.weak.ms : N.breath.ms);
        break;
      }

      case 'breath': {
        const half = this.known.has('breath') ? N.breath.weak.half : N.breath.half;
        this.halt();
        this.blow(half);
        this.telegraph.clear();
        this.telegraph.fillStyle(0xd8f2ff, 0.42 + 0.1 * Math.sin(time * 0.03)).slice(this.x, this.y, N.breath.reach, this.aim - half, this.aim + half).fillPath();
        this.telegraph.lineStyle(2, 0xffffff, 0.9).slice(this.x, this.y, N.breath.reach, this.aim - half, this.aim + half).strokePath();
        if (time >= this.tickAt) {
          this.tickAt = time + N.breath.tickMs;
          if (inSector(this, this.aim, player, N.breath.reach, half, 4)) player.hurt(this.stats.atk * N.breath.mult, this.x, this.y);
        }
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.enter('recover', time, (N.recover + 150) / this.pace);
        break;
      }

      case 'gustWind':
        this.halt();
        this.windLines(time, 0.35);
        if (time < this.stateUntil) break;
        sfx('gust');
        this.tickAt = time + 250;
        this.enter('gust', time, N.gust.ms);
        break;

      case 'gust': {
        this.halt();
        this.windLines(time, 1);
        const push = ((this.known.has('gust') ? N.gust.weakPush : N.gust.push) * delta) / 1000;
        if (!player.dead) this.winterHost.pushPlayer(Math.cos(this.aim) * push, Math.sin(this.aim) * push);
        if (time >= this.tickAt && time < this.stateUntil - 200) {
          this.tickAt = time + N.gust.everyMs / this.pace;
          // 바람이 데려갈 자리에서 솟는다: 가만히 있으면 밀려 들어간다
          for (const k of [-1, 0, 1]) {
            const a = this.aim + k * 0.75;
            this.spike(player, player.x + Math.cos(a) * 44, player.y + Math.sin(a) * 44, N.gust.radius, N.gust.delayMs, N.gust.mult);
          }
        }
        if (time < this.stateUntil) break;
        this.telegraph.clear();
        this.enter('recover', time, N.recover / this.pace);
        break;
      }

      case 'rise':
        this.body2().setVelocity((this.seat.x - this.x) * 2.4, (this.seat.y - this.y) * 2.4);
        this.setAlpha(Math.max(0.3, this.alpha - delta / 1200));
        if (time < this.stateUntil) break;
        this.halt();
        this.winterHost.summonMinions(this.x, this.y);
        this.hop = 0;
        this.hopAt = time;
        this.coldAt = time + N.night.graceMs;
        this.warm = this.nearest(player);
        this.nextWarm = this.pickFire();
        this.enter('night', time, N.night.hops * N.night.hopMs);
        break;

      case 'night':
        this.halt();
        this.night(time, player);
        break;

      case 'call':
        this.halt();
        if (time < this.stateUntil) break;
        this.setAlpha(1);
        this.untargetable = false;
        for (const f of this.fires) f.lit = true;
        this.burn(time, N.dragon.openMs);
        this.brightAt = time + N.dragon.openMs + 5000;
        break;

      case 'open':
        this.halt();
        if (time < this.stateUntil) break;
        this.exposed = false;
        this.setBaseTint(null);
        this.enter('chase', time, 0);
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
    if (s === 'chase' && !Number.isFinite(this.nextAttackAt)) this.nextAttackAt = time + Phaser.Math.Between(200, 550) / this.pace;
  }

  private turn(player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    this.setFlipX(Math.cos(this.aim) < 0);
    this.skin?.face(this.aim);
  }

  private choose(time: number, d: number, player: Player) {
    const pool: Move[] = d < N.claw.range + 10 ? ['claw', 'claw', 'ring', 'breath', 'gust'] : ['ring', 'spear', 'breath', 'gust', 'spear'];
    const list = pool.filter((m) => m !== this.lastMove);
    const pick = list[Math.floor(Math.random() * list.length)];
    this.lastMove = pick;
    this.halt();
    this.nextAttackAt = Number.POSITIVE_INFINITY;
    this.turn(player);
    const wind = (s: St, ms: number) => {
      this.enter(s, time, ms / this.pace);
      this.skin?.attack((ms / this.pace) * 1.5, this.aim);
    };
    if (pick === 'claw') {
      this.cut = 0;
      wind('claw', N.claw.windup);
    } else if (pick === 'ring') wind('ringWind', N.ring.windup);
    else if (pick === 'spear') {
      sfx('cast');
      wind('spearWind', N.spear.windup);
    } else if (pick === 'breath') wind('breathWind', N.breath.windup);
    else wind('gustWind', N.gust.windup);
  }

  // ---- 공격 ----

  private spike(player: Player, x: number, y: number, radius: number, delayMs: number, mult: number) {
    iceSpike(this.scene, x, y, {
      radius,
      delayMs,
      still: () => this.alive && this.active,
      onRise: (sx, sy) => {
        if (between(sx, sy, player.x, player.y) <= radius + 3) player.hurt(this.stats.atk * mult, sx, sy);
      },
    });
  }

  private tickSpears(time: number, player: Player) {
    const q = this.spears;
    if (q.left <= 0 || time < q.at) return;
    q.at = time + N.spear.everyMs / this.pace;
    q.left--;
    // 둘에 하나는 발밑, 나머지는 둘레
    const away = q.left % 2 ? 0 : 26 + Math.random() * 34;
    const a = Math.random() * Math.PI * 2;
    this.spike(player, player.x + Math.cos(a) * away, player.y + Math.sin(a) * away, N.spear.radius, N.spear.delayMs, N.spear.mult);
  }

  private tickRings(time: number, delta: number, player: Player) {
    while (this.ringAt.length && time >= this.ringAt[0]) {
      this.ringAt.shift();
      const weak = this.known.has('ring');
      const n = weak ? N.ring.weak.gaps : N.ring.gaps;
      const from = Math.atan2(player.y - this.y, player.x - this.x) + 0.7 + Math.random() * 1.2;
      this.rings.push({ x: this.x, y: this.y, r: 14, gaps: Array.from({ length: n }, (_, i) => from + (i * Math.PI * 2) / n), half: weak ? N.ring.weak.half : N.ring.half, done: false });
      sfx('frost');
      this.scene.cameras.main.shake(140, 0.005);
    }
    const g = this.ringGfx.clear();
    for (const o of this.rings) {
      const was = o.r;
      o.r += (N.ring.speed * this.pace * delta) / 1000;
      const fade = Math.min(1, (N.ring.max - o.r) / 50);
      const cuts = o.gaps.map((a) => Phaser.Math.Angle.Normalize(a)).sort((a, b) => a - b);
      cuts.forEach((a, i) => {
        const to = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + Math.PI * 2;
        for (const [w, c, al] of [[N.ring.band * 1.6, 0x1c3f86, 0.6], [N.ring.band * 0.8, 0xf4fcff, 1]] as const) {
          g.lineStyle(w, c, al * fade).beginPath();
          g.arc(o.x, o.y, o.r, a + o.half, to - o.half).strokePath();
        }
      });
      if (o.done || player.dead) continue;
      const d = between(o.x, o.y, player.x, player.y);
      if (d < was - N.ring.band || d > o.r + N.ring.band) continue;
      const at = Math.atan2(player.y - o.y, player.x - o.x);
      if (o.gaps.some((a) => Math.abs(Phaser.Math.Angle.Wrap(a - at)) < o.half)) continue;
      // 구르는 중이면 그대로 지나간다 (hurt 가 거짓)
      player.hurt(this.stats.atk * N.ring.mult, o.x, o.y);
      o.done = true;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) if (this.rings[i].r >= N.ring.max) this.rings.splice(i, 1);
  }

  /** 숨결에 섞인 눈 */
  private blow(half: number) {
    if (Math.random() > (settings.lowFx ? 0.25 : 0.9)) return;
    const a = this.aim + (Math.random() * 2 - 1) * half;
    const p = this.scene.add.image(this.x + Math.cos(a) * 16, this.y - 10 + Math.sin(a) * 16, 'px').setTint(0xf2fbff).setScale(1 + Math.random() * 1.5).setDepth(this.y + 3);
    this.scene.tweens.add({ targets: p, x: this.x + Math.cos(a) * N.breath.reach, y: this.y + Math.sin(a) * N.breath.reach, alpha: 0, duration: 420, onComplete: () => p.destroy() });
  }

  /** 바람이 부는 쪽으로 흐르는 줄 */
  private windLines(time: number, k: number) {
    const g = this.telegraph.clear();
    const { worldView: v } = this.scene.cameras.main;
    const [cx, cy] = [Math.cos(this.aim), Math.sin(this.aim)];
    const R = Math.hypot(v.width, v.height) / 2;
    g.lineStyle(1.2, 0xeefaff, 0.55 * k);
    for (let i = 0; i < (settings.lowFx ? 10 : 24); i++) {
      const side = (((i * 0.618) % 1) * 2 - 1) * R;
      const t = ((time * 0.0011 + i * 0.37) % 1) * 2 * R - R;
      const [x, y] = [v.centerX + cx * t - cy * side, v.centerY + cy * t + cx * side];
      g.lineBetween(x, y, x + cx * 22, y + cy * 22);
    }
  }

  // ---- 긴 밤 ----

  /** 불똥이 다음 화로로 흘러간다: 화면 밖의 불도 찾아갈 수 있게 */
  private embers(g: Phaser.GameObjects.Graphics, from: { x: number; y: number }, to: { x: number; y: number }, time: number) {
    const n = Math.max(3, Math.floor(between(from.x, from.y, to.x, to.y) / 14));
    for (let i = 0; i < n; i++) {
      const k = (i + ((time * 0.004) % 1)) / n;
      g.fillStyle(i % 2 ? 0xffd070 : 0xff8a30, 0.9).fillCircle(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, 1.8);
    }
  }

  private nearest(p: { x: number; y: number }) {
    return this.fires.reduce((a, f, i) => (between(p.x, p.y, f.x, f.y) < between(p.x, p.y, this.fires[a].x, this.fires[a].y) ? i : a), 0);
  }

  /** 다음 불은 이웃한 화로 (대각선은 너무 멀다) */
  private pickFire() {
    return (this.warm + (Math.random() < 0.5 ? 1 : 3)) % 4;
  }

  private startNight(time: number) {
    this.nights++;
    this.untargetable = true;
    this.exposed = false;
    this.rings.length = 0;
    this.ringAt = [];
    this.spears.left = 0;
    this.telegraph.clear();
    this.skin?.attack(1500, Math.PI / 2);
    sfx('phase');
    this.scene.cameras.main.shake(500, 0.007);
    this.winterHost.onWinterBeat('night');
    this.enter('rise', time, 1300);
  }

  private night(time: number, player: Player) {
    const left = this.hopAt + N.night.hopMs - time;
    const last = this.hop === N.night.hops - 1;
    this.fires.forEach((f, i) => (f.lit = i === this.warm || (!last && i === this.nextWarm && left < N.night.tellMs)));
    const g = this.telegraph.clear();
    const here = this.fires[this.warm];
    g.fillStyle(0xffa850, 0.2).fillCircle(here.x, here.y, N.night.safe);
    g.lineStyle(2, 0xff9a3a, left < N.night.tellMs && time % 260 < 130 ? 0.25 : 0.9).strokeCircle(here.x, here.y, N.night.safe);
    if (!last && left < N.night.tellMs) {
      const to = this.fires[this.nextWarm];
      g.lineStyle(1.5, 0xff9a3a, 0.9).strokeCircle(to.x, to.y, N.night.safe * (1 - Math.max(0, left / N.night.tellMs) * 0.6));
      this.embers(g, here, to, time);
    }
    if (time >= this.coldAt) {
      this.coldAt = time + N.night.coldMs;
      const safe = this.fires.some((f) => f.lit && between(f.x, f.y, player.x, player.y) <= N.night.safe + 4);
      // 구르는 동안과 맞은 직후에는 얼지 않는다
      if (!safe && !player.dead && !player.invulnerable) player.hurt(this.stats.atk * N.night.cold, this.x, this.y);
    }
    if (left > 0) return;
    if (!last) {
      this.hop++;
      this.hopAt = time;
      this.warm = this.nextWarm;
      this.nextWarm = this.pickFire();
      return;
    }
    this.telegraph.clear();
    if (this.nights >= N.night.at.length && !this.called) {
      // 두 번째 밤의 끝: 용의 이름을 부른다
      this.called = true;
      this.winterHost.onWinterBeat('call');
      this.enter('call', time, 1500);
      return;
    }
    for (const f of this.fires) f.lit = false;
    this.setAlpha(1);
    this.untargetable = false;
    this.winterHost.onWinterBeat('dawn');
    this.show(time, N.night.openMs);
  }

  /** 빈틈 */
  private show(time: number, ms: number) {
    this.exposed = true;
    this.setBaseTint(0xffe0a0);
    this.nextAttackAt = Number.POSITIVE_INFINITY;
    this.enter('open', time, ms);
  }

  // ---- 용의 불 ----

  /** 용의 불이 겨울을 덮친다 */
  private burn(time: number, ms: number) {
    this.telegraph.clear();
    this.rings.length = 0;
    this.ringAt = [];
    this.spears.left = 0;
    sfx('explode');
    this.scene.cameras.main.shake(420, 0.011);
    fxOf(this.scene).explode(this.x, this.y - 10, 70, 'fire', 0xffa040);
    this.winterHost.onWinterBeat('burn');
    this.show(time, ms);
  }

  /** 밤의 어둠: 불에서 멀수록 짙다 */
  private shade(delta: number) {
    const to = this.s === 'night' || this.s === 'rise' || this.s === 'call' ? 1 : 0;
    const was = this.gloom;
    this.gloom = to > was ? Math.min(1, was + delta / 1100) : Math.max(0, was - delta / 500);
    if (!this.gloom && !was) return;
    const { worldView: v } = this.scene.cameras.main;
    const at = this.s === 'rise' ? this.fires[this.nearest({ x: v.centerX, y: v.centerY })] : this.fires[this.warm];
    this.dark.setPosition(at.x, at.y).setAlpha(this.gloom).setVisible(this.gloom > 0);
  }

  /** 화로를 돌본다: 불길의 크기, 밝게 타는 화로 */
  private tend(time: number, delta: number, player: Player) {
    this.fires.forEach((f, i) => {
      const to = f.lit ? (i === this.bright ? 1.7 : 1) : 0;
      if (f.heat !== to) {
        f.heat = to > f.heat ? Math.min(to, f.heat + delta / 350) : Math.max(to, f.heat - delta / 350);
        setHeat(f, f.heat);
      }
      flicker(f, time);
    });
    if (!this.called || this.s === 'call' || player.dead) return;
    if (this.bright < 0) {
      if (time < this.brightAt || this.s === 'open') return;
      // 지금 선 자리에서 바로 켜지지 않게 이웃한 화로로
      this.bright = (this.nearest(player) + (Math.random() < 0.5 ? 1 : 3)) % 4;
      this.brightUntil = time + N.dragon.callMs;
      this.winterHost.onWinterBeat('ready');
      return;
    }
    const f = this.fires[this.bright];
    this.guide.clear();
    this.embers(this.guide, player, f, time);
    if (time >= this.brightUntil) this.dim(time);
    else if (between(f.x, f.y, player.x, player.y) <= N.dragon.near) {
      const fire = this.scene.add.image(f.x, f.y - 14, 'glow').setTint(0xff9030).setBlendMode(Phaser.BlendModes.ADD).setDepth(9001).setScale(1.3);
      this.scene.tweens.add({ targets: fire, x: this.x, y: this.y - 12, duration: 260, ease: 'Quad.easeIn', onComplete: () => fire.destroy() });
      this.dim(time);
      this.burn(time, N.dragon.exposeMs);
    }
  }

  private dim(time: number) {
    this.guide.clear();
    this.bright = -1;
    this.brightAt = time + N.dragon.everyMs;
  }

  // ---- 맞기 · 쓰러지기 ----

  /** 긴 밤을 건너뛰고 쓰러지지 않는다: 밤이 오기 전에는 그 언저리까지만 깎인다 */
  private hold(amount: number) {
    return this.hp > this.floor ? Math.min(amount, Math.max(1, this.hp - this.floor)) : this.floor > 0 && this.hp > 1 ? 1 : amount;
  }
  override takeHit(amount: number, crit: boolean, fromAngle: number, heavy: boolean) {
    super.takeHit(this.hold(amount), crit, fromAngle, heavy);
  }
  override takeDot(amount: number, color: string) {
    super.takeDot(this.hold(amount), color);
  }

  protected override die() {
    this.exposed = false;
    this.untargetable = false;
    this.ringGfx.destroy();
    this.guide.destroy();
    this.dark.destroy();
    for (const f of this.fires) {
      f.lit = true;
      setHeat(f, 1);
    }
    super.die();
  }
}
