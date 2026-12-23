import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { PLAYER, TILE } from '../config';
import { GIANT, type GiantDef } from '../data/giants';
import { fxOf } from '../fx/fx';
import { settings } from '../input/controls';
import { inSector } from '../systems/combat';
import { Enemy, type EnemyHost } from './Enemy';
import type { Player } from './Player';

type St = 'chase' | 'stomp' | 'sweep' | 'rock' | 'crack' | 'crash' | 'kneel' | 'recover' | 'back';
type Attack = 'stomp' | 'sweep' | 'rock' | 'crack' | 'crash';

/** 내려치기 그림 7장 가운데 5번째에서 땅을 친다: 예고 시간 × 이 값 = 동작 전체 */
const SMASH = 7 / 4;
/** 몸집: 플레이어 키의 여섯 배쯤 */
const SIZE = 1.5;
/** 쓰러지는 그림 6장: 2 = 무릎을 꿇은 모습, 5 = 바위 더미 (잠든 모습) */
const KNEEL_POSE = 2;

export interface GiantHost extends EnemyHost {
  onBossPhase(phase: number): void;
  onGiantKneel(giant: Giant): void;
  onGiantCrash(giant: Giant): void;
}

/**
 * 거대 필드 보스. 크고 느리다. 정해진 싸움터 안에서만 걷는다.
 * - 다리에 피해가 쌓이면 무릎을 꿇고 가슴의 심장석이 드러난다 (방어 무시, 받는 피해 증가)
 * - 뒤에 가려지는 것이 없게 플레이어가 뒤로 가면 비쳐 보이고, 붉은 예고는 몸보다 위에 그린다
 */
export class Giant extends Enemy {
  readonly kind = 'giant';
  /** 자는 중 · 일어나는 중에는 건드려도 반응이 없다 */
  sleeping = true;
  private s: St = 'chase';
  private stateUntil = 0;
  private windup = 1;
  private nextAttackAt = 0;
  private crashAt = 0;
  private aim = 0;
  private spot = { x: 0, y: 0 };
  private last: Attack | '' = '';
  private phase = 1;
  /** 무릎을 꿇기까지 다리에 쌓인 피해 */
  private legs = 0;
  private lastHp: number;
  private core?: Phaser.GameObjects.Arc;
  private stepAt = 0;
  private readonly center: { x: number; y: number };
  private readonly rocks: { img: Phaser.GameObjects.Image; until: number }[] = [];

  constructor(scene: Phaser.Scene, readonly def: GiantDef, private readonly giantHost: GiantHost, awake: boolean) {
    const x = def.x * TILE + TILE / 2;
    const y = def.y * TILE + TILE / 2;
    super(scene, x, y, 'giant', def.stats, giantHost);
    this.center = { x, y };
    this.size = SIZE;
    this.setScale(SIZE);
    this.staggerable = false;
    this.showHpBar = false;
    this.wanderRange = def.roam * TILE * 0.6;
    this.exposeMult = GIANT.kneel.mult;
    this.lastHp = this.hp;
    this.aggroRange = 78;
    if (!scene.textures.exists('giant-shadow')) {
      const t = scene.textures.createCanvas('giant-shadow', 192, 64)!;
      const g = t.getContext();
      const grad = g.createRadialGradient(32, 32, 8, 32, 32, 32);
      grad.addColorStop(0, 'rgba(0,0,0,0.42)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.34)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.scale(3, 1);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      t.refresh();
    }
    this.shadowImg.setTexture('giant-shadow').setScale(0.55).setAlpha(1);
    // 나무나 다른 몬스터에 끼지 않는다. 대신 싸움터 밖으로는 못 나간다
    (this.body as Phaser.Physics.Arcade.Body).checkCollision.none = true;
    this.sleeping = !awake;
    this.untargetable = !awake;
    if (!awake) this.skin?.lie(1);
  }

  /** 바위 더미에서 일어난다 */
  wakeUp(ms = 2200) {
    if (!this.sleeping || !this.alive) return;
    this.skin?.lie(ms, true);
    sfx('roar');
    this.scene.cameras.main.shake(ms * 0.8, 0.004);
    for (let i = 0; i < 4; i++) this.scene.time.delayedCall(i * 380, () => this.alive && this.active && this.dust(this.x, this.y, 10, 46));
    this.scene.time.delayedCall(ms, () => {
      if (!this.alive || !this.active) return;
      this.sleeping = false;
      this.untargetable = false;
      this.nextAttackAt = this.scene.time.now + 900;
    });
  }

  /** 밤이 되면 그 자리에 웅크린다 */
  settle(ms = 1800) {
    if (this.sleeping || !this.alive) return;
    this.stopFight();
    this.sleeping = true;
    this.untargetable = true;
    this.halt();
    this.skin?.lie(ms);
    this.dust(this.x, this.y, 10, 40);
  }

  /** 싸움을 그만두고 체력을 되찾는다 */
  giveUp() {
    this.stopFight();
    this.hp = this.lastHp = this.maxHp;
    this.legs = 0;
    this.phase = 1;
    this.home = { ...this.center };
  }

  private stopFight() {
    this.unkneel();
    this.calm();
    this.s = 'chase';
    this.setScale(SIZE);
    this.skin?.cancel();
  }

  private get pace() {
    return this.phase === 2 ? GIANT.phase2.pace : 1;
  }

  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    this.dropRocks(time);
    if (this.sleeping) {
      this.setDepth(this.y);
      this.shadowImg.setPosition(this.x, this.y + 1);
      this.skin?.sync(time, false, null);
      return;
    }
    super.tick(time, delta, player);
    // 싸움터 안에서만 (피할 수 없는 구석으로 몰지 않게)
    const dx = this.x - this.center.x;
    const dy = this.y - this.center.y;
    const far = Math.hypot(dx, dy);
    const max = this.def.roam * TILE;
    if (far > max) this.setPosition(this.center.x + (dx / far) * max, this.center.y + (dy / far) * max);
    // 뒤에 있는 플레이어가 보이게
    const behind = !player.dead && player.y < this.y - 2 && player.y > this.y - this.headRoom && Math.abs(player.x - this.x) < 46;
    this.setAlpha(Phaser.Math.Linear(this.alpha, behind ? 0.5 : 1, 0.15));
    this.telegraph.setDepth(this.y + 0.6);
    // 발걸음마다 땅이 울린다
    const v = (this.body as Phaser.Physics.Arcade.Body).velocity;
    if (v.lengthSq() > 40 && time >= this.stepAt) {
      this.stepAt = time + 430;
      this.dust(this.x + Phaser.Math.Between(-14, 14), this.y, 3, 12);
      if (this.aggro) this.scene.cameras.main.shake(90, 0.0018);
    }
  }

  protected onHurt() {
    // 다리에 쌓인 피해. 심장석이 드러난 동안 맞은 것은 치지 않는다
    if (!this.exposed) this.legs += Math.max(0, this.lastHp - this.hp);
    this.lastHp = this.hp;
  }

  takeDot(amount: number, color: string) {
    super.takeDot(amount, color);
    this.onHurt();
  }

  /** 멀리 떨어진 거인은 스스로 걸어 돌아간다 */
  protected think(time: number, _delta: number, player: Player) {
    const d = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    if (this.phase === 1 && this.hp <= this.maxHp * GIANT.phase2.below) {
      this.phase = 2;
      this.crashAt = time + 2500;
      this.giantHost.onBossPhase(2);
    }
    if (this.legs >= this.maxHp * GIANT.kneel.at && (this.s === 'chase' || this.s === 'recover')) this.kneel(time);
    if (this.core) this.core.setPosition(this.x, this.y - this.headRoom * 0.27).setRadius(5 + Math.sin(time * 0.015) * 1.6).setDepth(this.y + 0.7);

    const progress = Phaser.Math.Clamp(1 - (this.stateUntil - time) / this.windup, 0, 1);
    const done = time >= this.stateUntil;
    if (this.s !== 'chase') this.halt();
    switch (this.s) {
      case 'chase':
        if (player.dead) return this.halt();
        if (time >= this.nextAttackAt) return this.choose(time, d, player);
        if (d > 46) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        return;
      case 'stomp': {
        const r = GIANT.stomp.radius;
        this.drawCircleTelegraph(this.x, this.y, r, progress);
        if (!done) return;
        this.slam(this.x, this.y, r);
        this.hitCircle(player, this.x, this.y, r, GIANT.stomp.mult);
        return this.rest(time);
      }
      case 'sweep': {
        const { reach, halfAngle, mult } = GIANT.sweep;
        this.drawSectorTelegraph(this.aim, reach, halfAngle, progress);
        if (!done) return;
        this.telegraph.clear();
        sfx('slam');
        this.scene.cameras.main.shake(180, 0.007);
        const fx = this.scene.add.image(this.x + Math.cos(this.aim) * 44, this.y - 6 + Math.sin(this.aim) * 44, 'enemy-slash').setRotation(this.aim).setScale(3, 2.4).setTint(0xd6e8b0).setDepth(this.y + 1);
        this.scene.tweens.add({ targets: fx, alpha: 0, duration: 260, onComplete: () => fx.destroy() });
        this.dust(this.x + Math.cos(this.aim) * 60, this.y + Math.sin(this.aim) * 60, 10, 30);
        if (inSector(this, this.aim, player, reach, halfAngle, PLAYER.radius)) player.hurt(this.stats.atk * mult, this.x, this.y);
        return this.rest(time);
      }
      case 'crack': {
        const { length, width, mult } = GIANT.crack;
        this.drawLineTelegraph(this.aim, length, width, progress);
        if (!done) return;
        this.telegraph.clear();
        this.split(length);
        const c = Math.cos(this.aim);
        const s = Math.sin(this.aim);
        const along = (player.x - this.x) * c + (player.y - this.y) * s;
        const off = Math.abs(-(player.x - this.x) * s + (player.y - this.y) * c);
        if (along > -8 && along < length + PLAYER.radius && off < width / 2 + PLAYER.radius) player.hurt(this.stats.atk * mult, this.x, this.y);
        return this.rest(time);
      }
      case 'crash': {
        const { radius, mult, restMs } = GIANT.crash;
        this.drawCircleTelegraph(this.spot.x, this.spot.y, radius, progress);
        if (!done) return;
        this.slam(this.spot.x, this.spot.y, radius, true);
        this.hitCircle(player, this.spot.x, this.spot.y, radius, mult);
        // 넘어진 채 한참 못 일어난다
        if (this.skin) this.skin.slump = 3;
        this.crashAt = time + GIANT.crash.everyMs;
        return this.rest(time, restMs);
      }
      case 'kneel':
        if (done) {
          this.unkneel();
          this.nextAttackAt = time + 700;
          this.enter('chase', time, 0);
        }
        return;
      default:
        if (!done) return;
        if (this.skin) this.skin.slump = null;
        this.nextAttackAt = time + Phaser.Math.Between(...GIANT.gapMs) / this.pace;
        this.enter('chase', time, 0);
    }
  }

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.windup = Math.max(1, ms);
    this.stateUntil = time + ms;
  }

  private rest(time: number, ms = GIANT.recoverMs / this.pace) {
    this.enter('recover', time, ms);
  }

  private choose(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    let pick: Attack;
    if (this.phase === 2 && time >= this.crashAt && d < 150) pick = 'crash';
    else {
      const list: Attack[] = d > 100 ? ['rock', 'crack'] : d > GIANT.stomp.radius ? ['sweep', 'crack', 'rock'] : ['stomp', 'sweep', 'stomp', 'sweep', 'crack'];
      const fresh = list.filter((a) => a !== this.last);
      pick = fresh[Math.floor(Math.random() * fresh.length)];
    }
    this.last = pick;
    this.halt();
    const ms = GIANT[pick].windup / (pick === 'crash' ? 1 : this.pace);
    this.skin?.attack(ms * SMASH, this.aim);
    if (pick === 'crash') {
      const { ahead } = GIANT.crash;
      this.spot = { x: this.x + Math.cos(this.aim) * ahead, y: this.y + Math.sin(this.aim) * ahead };
      sfx('roar');
      this.giantHost.onGiantCrash(this);
    }
    if (pick === 'rock') {
      this.throwRocks(player, ms);
      this.enter('rock', time, ms * 0.7);
      return;
    }
    this.enter(pick, time, ms);
  }

  private hitCircle(player: Player, x: number, y: number, r: number, mult: number) {
    if (Phaser.Math.Distance.Between(x, y, player.x, player.y) <= r + PLAYER.radius - 2) player.hurt(this.stats.atk * mult, x, y);
  }

  /** 땅을 내려친 자리: 고리와 흙먼지 */
  private slam(x: number, y: number, r: number, big = false) {
    this.telegraph.clear();
    sfx(big ? 'explode' : 'slam');
    this.scene.cameras.main.shake(big ? 420 : 240, big ? 0.014 : 0.009);
    const ring = this.scene.add.circle(x, y, r * 0.3).setStrokeStyle(4, 0xd9c79a, 1).setDepth(2);
    this.scene.tweens.add({ targets: ring, radius: r + 6, alpha: 0, duration: 360, onComplete: () => ring.destroy() });
    this.dust(x, y, big ? 26 : 16, r);
  }

  /** 땅이 앞으로 갈라진다 */
  private split(length: number) {
    sfx('slam');
    this.scene.cameras.main.shake(260, 0.009);
    const g = this.scene.add.graphics().setDepth(1.55);
    const c = Math.cos(this.aim);
    const s = Math.sin(this.aim);
    const pts = Array.from({ length: 13 }, (_, i) => {
      const t = (i / 12) * length;
      const w = i === 0 || i === 12 ? 0 : Phaser.Math.Between(-7, 7);
      return new Phaser.Math.Vector2(this.x + c * t - s * w, this.y + s * t + c * w);
    });
    g.lineStyle(9, 0x2a1e12, 0.85).strokePoints(pts);
    g.lineStyle(4, 0x0e0905, 0.95).strokePoints(pts);
    this.scene.tweens.add({ targets: g, alpha: 0, delay: 900, duration: 900, onComplete: () => g.destroy() });
    for (let i = 1; i < 6; i++) this.dust(this.x + c * length * (i / 6), this.y + s * length * (i / 6), 4, 16);
  }

  private throwRocks(player: Player, ms: number) {
    const { radius: r, more, spread, mult } = GIANT.rock;
    const n = this.phase === 2 ? 1 + more : 1;
    const { scene } = this;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const x = player.x + (i ? Math.cos(a) * spread : 0);
      const y = player.y + (i ? Math.sin(a) * spread : 0);
      const at = ms + i * 170;
      const mark = scene.add.circle(x, y, r, 0xff3030, 0.18).setStrokeStyle(1, 0xff5050, 0.9).setDepth(2);
      const fill = scene.add.circle(x, y, 2, 0xff3030, 0.35).setDepth(2);
      const grow = scene.tweens.add({ targets: fill, radius: r, duration: at });
      const fly = 520;
      const from = { x: this.x, y: this.y - this.headRoom * 0.9 };
      scene.time.delayedCall(at - fly, () => {
        if (!this.active || !this.alive) return;
        const rock = this.boulder(from.x, from.y).setDepth(9000);
        scene.tweens.add({ targets: rock, x, duration: fly, ease: 'Linear' });
        scene.tweens.add({ targets: rock, y: { from: from.y, to: y + 4 }, angle: 200, duration: fly, ease: 'Quad.easeIn', onComplete: () => rock.destroy() });
      });
      scene.time.delayedCall(at, () => {
        grow.remove();
        mark.destroy();
        fill.destroy();
        if (!this.active || !this.alive || !this.aggro) return;
        sfx('slam');
        scene.cameras.main.shake(130, 0.006);
        this.dust(x, y, 8, r);
        this.hitCircle(player, x, y, r, mult);
        this.rocks.push({ img: this.boulder(x, y + 4).setDepth(y), until: scene.time.now + GIANT.rock.stayMs });
      });
    }
  }

  private boulder(x: number, y: number) {
    const img = this.scene.add.image(x, y, this.scene.textures.exists('lpc-rock') ? 'lpc-rock' : 'boulder').setOrigin(0.5, 0.85);
    return img.setScale(26 / img.width).setTint(0xb4b894);
  }

  /** 떨어진 바위가 부서져 사라진다 */
  private dropRocks(time: number) {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      if (time < this.rocks[i].until && this.aggro) continue;
      const { img } = this.rocks.splice(i, 1)[0];
      this.dust(img.x, img.y, 5, 14);
      img.destroy();
    }
  }

  private kneel(time: number) {
    this.legs = 0;
    this.telegraph.clear();
    this.skin?.cancel();
    if (this.skin) this.skin.slump = KNEEL_POSE;
    this.exposed = true;
    this.enter('kneel', time, GIANT.kneel.ms);
    this.scene.cameras.main.shake(300, 0.009);
    this.dust(this.x, this.y, 16, 44);
    this.core?.destroy();
    this.core = this.scene.add.circle(this.x, this.y, 5, 0xff7a30, 1).setStrokeStyle(2, 0xffe0a0, 1);
    this.giantHost.onGiantKneel(this);
  }

  private unkneel() {
    this.exposed = false;
    if (this.skin) this.skin.slump = null;
    this.core?.destroy();
    this.core = undefined;
  }

  private dust(x: number, y: number, n: number, spread: number) {
    if (!this.scene) return;
    const k = settings.lowFx ? Math.ceil(n / 3) : n;
    for (let i = 0; i < k; i++) {
      const a = (Math.PI * 2 * i) / k + Math.random() * 0.5;
      const p = this.scene.add.image(x + Math.cos(a) * spread * 0.4, y + Math.sin(a) * spread * 0.25, 'px').setTint([0x8a7a58, 0x5c5040, 0x7a9a4a][i % 3]).setScale(2).setDepth(y + 2);
      this.scene.tweens.add({ targets: p, x: x + Math.cos(a) * spread, y: y + Math.sin(a) * spread * 0.6 - 6, alpha: 0, duration: 460, onComplete: () => p.destroy() });
    }
  }

  protected die() {
    this.unkneel();
    this.setAlpha(1);
    this.setScale(SIZE);
    this.scene.cameras.main.shake(900, 0.01);
    for (let i = 0; i < 3; i++) {
      const { scene, x, y } = this;
      scene.time.delayedCall(i * 300, () => fxOf(scene).dust(x + Phaser.Math.Between(-24, 24), y, 10));
    }
    super.die();
  }

  destroy(fromScene?: boolean) {
    for (const r of this.rocks.splice(0)) r.img.destroy();
    this.core?.destroy();
    super.destroy(fromScene);
  }
}
