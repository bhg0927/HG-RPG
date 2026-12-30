import Phaser from 'phaser';
import { tidy, tidyKey } from '../scenes/cute';
import { sfx } from '../audio/sfx';
import { PLAYER, TILE } from '../config';
import { GIANT, type GiantAttack, type GiantDef } from '../data/giants';
import { fxOf } from '../fx/fx';
import { settings } from '../input/controls';
import { inSector } from '../systems/combat';
import { Enemy, type EnemyHost } from './Enemy';
import type { Player } from './Player';

type St = 'chase' | GiantAttack | 'run' | 'kneel' | 'recover';

export interface GiantHost extends EnemyHost {
  onBossPhase(phase: number): void;
  onGiantKneel(giant: Giant): void;
  onGiantCrash(giant: Giant): void;
}

/**
 * 거대 필드 보스. 정해진 싸움터 안에서만 움직인다. 어떤 공격을 얼마나 세게 쓰는지는 data/giants.ts 가 정한다.
 * - 다리에 피해가 쌓이면 무릎을 꿇고 가슴의 심장석이 드러난다 (방어 무시, 받는 피해 증가)
 * - 뒤에 가려지는 것이 없게 플레이어가 뒤로 가면 비쳐 보이고, 붉은 예고는 몸보다 위에 그린다
 */
export class Giant extends Enemy {
  readonly kind: GiantDef['kind'];
  /** 이 거인의 공격 수치 */
  private readonly g: typeof GIANT;
  private readonly standY: number;
  /** 자는 중 · 일어나는 중에는 건드려도 반응이 없다 */
  sleeping = true;
  private s: St = 'chase';
  private stateUntil = 0;
  private windup = 1;
  private nextAttackAt = 0;
  private crashAt = 0;
  private aim = 0;
  private spot = { x: 0, y: 0 };
  private from = { x: 0, y: 0 };
  private lines: number[] = [];
  private runLen = 0;
  private struck = false;
  private last: GiantAttack | '' = '';
  private phase = 1;
  /** 무릎을 꿇기까지 다리에 쌓인 피해 */
  private legs = 0;
  private lastHp: number;
  private core?: Phaser.GameObjects.Arc;
  private stepAt = 0;
  private readonly center: { x: number; y: number };
  private readonly rocks: { img: Phaser.GameObjects.Image; until: number; born: number; mark?: Phaser.GameObjects.Arc }[] = [];
  private readonly pools: { img: Phaser.GameObjects.Ellipse; x: number; y: number; r: number; until: number }[] = [];
  private burnAt = 0;

  constructor(scene: Phaser.Scene, readonly def: GiantDef, private readonly giantHost: GiantHost, awake: boolean) {
    const x = def.x * TILE + TILE / 2;
    const y = def.y * TILE + TILE / 2;
    super(scene, x, y, def.kind, def.stats, giantHost);
    this.kind = def.kind;
    this.standY = this.originY;
    this.g = Object.fromEntries(Object.entries(GIANT).map(([k, v]) => {
      const t = def.tune?.[k as keyof typeof GIANT];
      return [k, t === undefined ? v : typeof v === 'object' && !Array.isArray(v) ? { ...v, ...(t as object) } : t];
    })) as typeof GIANT;
    this.center = { x, y };
    this.size = this.def.look.size;
    this.setScale(this.def.look.size);
    this.staggerable = false;
    this.showHpBar = false;
    this.wanderRange = def.roam * TILE * 0.6;
    this.exposeMult = this.g.kneel.mult;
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
    this.shadowImg.setTexture('giant-shadow').setScale(def.look.shadow, Math.min(0.62, def.look.shadow)).setAlpha(1);
    // 나무나 다른 몬스터에 끼지 않는다. 대신 싸움터 밖으로는 못 나간다
    (this.body as Phaser.Physics.Arcade.Body).checkCollision.none = true;
    this.sleeping = !awake;
    this.untargetable = !awake;
    if (!awake) this.skin?.lie(1);
    this.skin?.face(Math.PI);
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
    this.land();
    this.calm();
    this.s = 'chase';
    this.setScale(this.def.look.size);
    this.skin?.cancel();
  }

  private get roomPx() {
    return this.def.roam * TILE;
  }

  /** 싸움터 안으로 당긴 자리 */
  private inRoom(x: number, y: number) {
    const d = Math.hypot(x - this.center.x, y - this.center.y);
    const k = d > this.roomPx ? this.roomPx / d : 1;
    return { x: this.center.x + (x - this.center.x) * k, y: this.center.y + (y - this.center.y) * k };
  }

  private get pace() {
    return this.phase === 2 ? this.g.phase2.pace : 1;
  }

  tick(time: number, delta: number, player: Player) {
    if (!this.alive) return;
    this.dropRocks(time, player);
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
    if (far > this.roomPx && far > 0) this.setPosition(this.center.x + (dx / far) * this.roomPx, this.center.y + (dy / far) * this.roomPx);
    // 뒤에 있는 플레이어가 보이게
    const behind = !player.dead && player.y < this.y - 2 && player.y > this.y - this.headRoom && Math.abs(player.x - this.x) < 90 * this.def.look.shadow;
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
    if (this.phase === 1 && this.hp <= this.maxHp * this.g.phase2.below) {
      this.phase = 2;
      this.crashAt = time + 2500;
      this.giantHost.onBossPhase(2);
    }
    if (this.legs >= this.maxHp * this.g.kneel.at && (this.s === 'chase' || this.s === 'recover')) this.kneel(time);
    // 새 그림의 늑대는 납작 엎드리므로 심장석도 더 낮다
    const low = this.leaper && this.skin?.texture.key.startsWith('cute-') ? 0.5 : 1;
    if (this.core) this.core.setPosition(this.x, this.y - this.headRoom * this.def.look.core * low).setRadius(5 + Math.sin(time * 0.015) * 1.6).setDepth(this.y + 0.7);

    const progress = Phaser.Math.Clamp(1 - (this.stateUntil - time) / this.windup, 0, 1);
    const done = time >= this.stateUntil;
    if (this.s !== 'chase' && this.s !== 'run') this.halt();
    switch (this.s) {
      case 'chase':
        if (player.dead) return this.halt();
        if (time >= this.nextAttackAt) return this.choose(time, d, player);
        if (d > 46 && this.def.roam > 0) this.moveToward(player.x, player.y, this.stats.speed * this.pace);
        else this.halt();
        return;
      case 'stomp': {
        const r = this.g.stomp.radius;
        this.drawCircleTelegraph(this.x, this.y, r, progress);
        if (!done) return;
        this.slam(this.x, this.y, r);
        this.hitCircle(player, this.x, this.y, r, this.g.stomp.mult);
        return this.rest(time);
      }
      case 'sweep': {
        const { reach, halfAngle, mult } = this.g.sweep;
        this.drawSectorTelegraph(this.aim, reach, halfAngle, progress);
        if (!done) return;
        this.telegraph.clear();
        sfx('slam');
        this.scene.cameras.main.shake(180, 0.007);
        const fx = this.scene.add.image(this.x + Math.cos(this.aim) * 44, this.y - 6 + Math.sin(this.aim) * 44, 'enemy-slash').setRotation(this.aim).setScale(3, 2.4).setTint(this.def.look.slash).setDepth(this.y + 1);
        this.scene.tweens.add({ targets: fx, alpha: 0, duration: 260, onComplete: () => fx.destroy() });
        this.dust(this.x + Math.cos(this.aim) * 60, this.y + Math.sin(this.aim) * 60, 10, 30);
        if (inSector(this, this.aim, player, reach, halfAngle, PLAYER.radius)) player.hurt(this.stats.atk * mult, this.x, this.y);
        return this.rest(time);
      }
      case 'crack': {
        const { length, width, mult } = this.g.crack;
        const lines = this.lines;
        this.telegraph.clear();
        for (const a of lines) this.lineMark(a, length, width, progress);
        if (!done) return;
        this.telegraph.clear();
        for (const a of lines) this.split(a, length);
        if (lines.some((a) => this.onLine(player, a, length, width))) player.hurt(this.stats.atk * mult, this.x, this.y);
        return this.rest(time);
      }
      case 'pounce': {
        const { radius, mult, leapMs } = this.g.pounce;
        this.drawCircleTelegraph(this.spot.x, this.spot.y, radius, progress);
        this.leapTo(1 - (this.stateUntil - time) / leapMs);
        if (!done) return;
        this.land();
        this.slam(this.spot.x, this.spot.y, radius);
        this.hitCircle(player, this.spot.x, this.spot.y, radius, mult);
        return this.rest(time);
      }
      case 'dash': {
        const { width, runMs } = this.g.dash;
        this.telegraph.clear();
        this.lineMark(this.aim, this.runLen, width, progress);
        if (!done) return;
        this.telegraph.clear();
        sfx('roar');
        this.struck = false;
        this.from = { x: this.x, y: this.y };
        this.enter('run', time, runMs);
        return;
      }
      case 'run': {
        const { width, mult } = this.g.dash;
        this.setPosition(this.from.x + Math.cos(this.aim) * this.runLen * progress, this.from.y + Math.sin(this.aim) * this.runLen * progress);
        this.skin?.ghost(this.def.look.glow);
        if (!this.struck && Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) < width / 2 + PLAYER.radius + 4) {
          this.struck = true;
          player.hurt(this.stats.atk * mult, this.x, this.y);
        }
        if (!done) return;
        this.dust(this.x, this.y, 12, 34);
        return this.rest(time, (this.g.recoverMs * 1.5) / this.pace);
      }
      case 'flood': {
        const { inner, radius, mult, restMs, everyMs } = this.g.flood;
        this.ringMark(inner, radius, progress);
        if (!done) return;
        this.telegraph.clear();
        sfx('explode');
        this.scene.cameras.main.shake(420, 0.013);
        for (let i = 0; i < 3; i++) {
          const ring = this.scene.add.circle(this.x, this.y, inner).setStrokeStyle(7 - i * 2, this.def.look.pool || this.def.look.glow, 0.9).setDepth(2);
          this.scene.tweens.add({ targets: ring, radius: radius + 8, alpha: 0, delay: i * 110, duration: 520, onComplete: () => ring.destroy() });
        }
        this.dust(this.x, this.y, 30, radius);
        if (d > inner && d <= radius + PLAYER.radius - 2) player.hurt(this.stats.atk * mult, this.x, this.y);
        if (this.skin) this.skin.slump = this.def.look.tired;
        this.crashAt = time + everyMs;
        return this.rest(time, restMs);
      }
      case 'crash': {
        const { radius, mult, restMs } = this.g.crash;
        this.drawCircleTelegraph(this.spot.x, this.spot.y, radius, progress);
        if (this.leaper) this.leapTo(1 - (this.stateUntil - time) / 900, 90);
        if (!done) return;
        if (this.leaper) this.land();
        this.slam(this.spot.x, this.spot.y, radius, true);
        this.hitCircle(player, this.spot.x, this.spot.y, radius, mult);
        // 넘어진 채 한참 못 일어난다
        if (this.skin) this.skin.slump = this.def.look.tired;
        this.crashAt = time + this.g.crash.everyMs;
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
        this.nextAttackAt = time + Phaser.Math.Between(...this.g.gapMs) / this.pace;
        this.enter('chase', time, 0);
    }
  }

  private enter(s: St, time: number, ms: number) {
    this.s = s;
    this.windup = Math.max(1, ms);
    this.stateUntil = time + ms;
  }

  private rest(time: number, ms = this.g.recoverMs / this.pace) {
    this.enter('recover', time, ms);
  }

  /** 뛰어오르는 거인인가 (늑대) */
  private get leaper() {
    return this.def.moves.near.includes('pounce');
  }

  private choose(time: number, d: number, player: Player) {
    this.aim = Math.atan2(player.y - this.y, player.x - this.x);
    const { moves, look } = this.def;
    let pick: GiantAttack;
    if (this.phase === 2 && time >= this.crashAt && d < 150) pick = moves.big;
    else {
      const list = d > 100 ? moves.far : d > this.g.stomp.radius ? moves.mid : moves.near;
      const fresh = list.filter((a) => a !== this.last);
      pick = fresh[Math.floor(Math.random() * fresh.length)];
    }
    this.last = pick;
    this.halt();
    const big = pick === moves.big;
    const ms = this.g[pick].windup / (big ? 1 : this.pace);
    this.skin?.attack(ms * look.smash, this.aim);
    this.from = { x: this.x, y: this.y };
    if (big) {
      const ahead = this.g.crash.ahead;
      this.spot = this.leaper ? this.inRoom(player.x, player.y) : { x: this.x + Math.cos(this.aim) * ahead, y: this.y + Math.sin(this.aim) * ahead };
      sfx('roar');
      this.giantHost.onGiantCrash(this);
    }
    if (pick === 'pounce') this.spot = this.inRoom(player.x, player.y);
    if (pick === 'dash') {
      // 싸움터 가장자리에서 멈춘다
      const end = this.inRoom(this.x + Math.cos(this.aim) * this.g.dash.length, this.y + Math.sin(this.aim) * this.g.dash.length);
      this.runLen = Math.max(56, Phaser.Math.Distance.Between(this.x, this.y, end.x, end.y));
    }
    if (pick === 'crack') {
      const { lines, fan } = this.g.crack;
      this.lines = Array.from({ length: lines }, (_, i) => this.aim + (i - (lines - 1) / 2) * fan);
    }
    if (pick === 'rock') {
      if (this.leaper) this.skin?.howl(ms * 1.4, this.aim);
      this.throwRocks(player, ms);
      this.enter('rock', time, ms * 0.7);
      return;
    }
    this.enter(pick, time, ms);
  }

  /** k: 0 이하면 아직 땅에, 1 이면 내려앉음 */
  private leapTo(k: number, height = 46) {
    if (k <= 0) return;
    const t = Math.min(1, k);
    this.setPosition(Phaser.Math.Linear(this.from.x, this.spot.x, t), Phaser.Math.Linear(this.from.y, this.spot.y, t));
    this.setOrigin(0.5, this.standY + (Math.sin(Math.PI * t) * height) / this.height);
  }

  private land() {
    this.setOrigin(0.5, this.standY);
  }

  private lineMark(angle: number, length: number, width: number, progress: number) {
    const g = this.telegraph;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const hw = width / 2;
    const quad = (len: number) => [
      { x: this.x - s * hw, y: this.y + c * hw },
      { x: this.x + s * hw, y: this.y - c * hw },
      { x: this.x + s * hw + c * len, y: this.y - c * hw + s * len },
      { x: this.x - s * hw + c * len, y: this.y + c * hw + s * len },
    ];
    g.fillStyle(0xff3030, 0.18).fillPoints(quad(length), true);
    g.fillStyle(0xff3030, 0.35).fillPoints(quad(length * progress), true);
    g.lineStyle(1, 0xff5050, 0.9).strokePoints(quad(length), true);
  }

  private onLine(player: Player, angle: number, length: number, width: number) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const along = (player.x - this.x) * c + (player.y - this.y) * s;
    const off = Math.abs(-(player.x - this.x) * s + (player.y - this.y) * c);
    return along > -8 && along < length + PLAYER.radius && off < width / 2 + PLAYER.radius;
  }

  /** 가운데만 안전한 고리 예고. 안쪽은 초록 테두리로 알린다 */
  private ringMark(inner: number, outer: number, progress: number) {
    const g = this.telegraph;
    // 굵은 선으로 그으면 줄무늬가 생겨서 조각으로 채운다
    const n = 40;
    const at = (i: number, r: number) => ({ x: this.x + Math.cos((i / n) * Math.PI * 2) * r, y: this.y + Math.sin((i / n) * Math.PI * 2) * r });
    const band = (r: number, alpha: number) => {
      g.fillStyle(0xff3030, alpha);
      for (let i = 0; i < n; i++) g.fillPoints([at(i, inner), at(i, r), at(i + 1, r), at(i + 1, inner)], true);
    };
    g.clear();
    band(outer, 0.18);
    band(inner + (outer - inner) * progress, 0.3);
    g.lineStyle(1, 0xff5050, 0.9).strokeCircle(this.x, this.y, outer);
    g.lineStyle(2, 0x9dff8a, 0.95).strokeCircle(this.x, this.y, inner);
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
  private split(angle: number, length: number) {
    sfx('slam');
    this.scene.cameras.main.shake(260, 0.009);
    const g = this.scene.add.graphics().setDepth(1.55);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const pts = Array.from({ length: 13 }, (_, i) => {
      const t = (i / 12) * length;
      const w = i === 0 || i === 12 ? 0 : Phaser.Math.Between(-7, 7);
      return new Phaser.Math.Vector2(this.x + c * t - s * w, this.y + s * t + c * w);
    });
    g.lineStyle(9, 0x2a1e12, 0.85).strokePoints(pts);
    g.lineStyle(4, 0x0e0905, 0.95).strokePoints(pts);
    this.scene.tweens.add({ targets: g, alpha: 0, delay: 900, duration: 900, onComplete: () => g.destroy() });
    for (let i = 1; i < 6; i++) this.dust(this.x + c * length * (i / 6), this.y + s * length * (i / 6), 4, 16);
    const { burnMs } = this.g.crack;
    if (burnMs) for (let t = 30; t < length; t += 24) this.addPool(this.x + c * t, this.y + s * t, 14, burnMs);
    if (this.kind === 'crystalgiant') for (let t = 26; t < length; t += 26) this.spike(this.x + c * t, this.y + s * t, t);
  }

  /** 땅에서 솟았다 사라지는 수정 가시 */
  private spike(x: number, y: number, t: number) {
    const h = 15 + Math.random() * 11;
    const p = this.scene.add.triangle(x, y, 0, h, 5, 0, 10, h, [0xb8a8ff, 0x8ae0ff, 0x7a6af0][Math.floor(t / 26) % 3]).setStrokeStyle(1, 0x241c50).setOrigin(0.5, 1).setDepth(y).setScale(1, 0);
    this.scene.tweens.add({ targets: p, scaleY: 1, delay: t * 0.5, duration: 90, hold: 420, yoyo: true, onComplete: () => p.destroy() });
  }

  /** 밟으면 아픈 자리 (독 · 용암) */
  private addPool(x: number, y: number, r: number, ms: number) {
    const c = this.def.look.pool;
    const img = this.scene.add.ellipse(x, y, r * 2, r * 1.5, c, 0.5).setStrokeStyle(2, Phaser.Display.Color.IntegerToColor(c).lighten(35).color, 0.9).setDepth(1.55);
    this.scene.tweens.add({ targets: img, scale: { from: 0.4, to: 1 }, duration: 180 });
    this.pools.push({ img, x, y, r, until: this.scene.time.now + ms });
  }

  private throwRocks(player: Player, ms: number) {
    const { radius: r, n: count, spread, mult, after, stayMs } = this.g.rock;
    const n = count[this.phase === 2 ? 1 : 0];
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
      // 달빛은 하늘에서 곧게, 나머지는 거인의 손에서
      const from = after === 'none' ? { x, y: y - 190 } : { x: this.x, y: this.y - this.headRoom * 0.9 };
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
        if (after === 'pool') this.addPool(x, y, this.g.pool.radius, this.g.pool.ms);
        else if (after === 'none') this.moonlight(x, y, r);
        else this.rocks.push({ img: this.boulder(x, y + 4).setDepth(y), until: scene.time.now + stayMs, born: scene.time.now, mark: after === 'burst' ? scene.add.circle(x, y, r * 1.35, 0xff3030, 0.2).setStrokeStyle(1, 0xff5050, 0.9).setDepth(2) : undefined });
      });
    }
  }

  private moonlight(x: number, y: number, r: number) {
    const beam = this.scene.add.rectangle(x, y, r * 1.3, 190, 0xd8f4ff, 0.55).setOrigin(0.5, 1).setDepth(y + 1).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: beam, alpha: 0, scaleX: 0.2, duration: 380, onComplete: () => beam.destroy() });
  }

  /** 던지는 것: 바위 · 수정 조각 · 독 덩이 · 불덩이 */
  private boulder(x: number, y: number) {
    const { rock } = this.def.look;
    const { after } = this.g.rock;
    const orb = after === 'pool' || after === 'none';
    const crystal = after === 'burst' && this.scene.textures.exists('lpc-mine') && this.scene.textures.get('lpc-mine').has('crystal2');
    const img = crystal
      ? tidy(this.scene.add.image(x, y, 'lpc-mine', 'crystal2')).setOrigin(0.5, 0.85)
      : this.scene.add.image(x, y, !orb && this.scene.textures.exists('lpc-rock') ? tidyKey(this.scene, 'lpc-rock', true) : 'boulder').setOrigin(0.5, 0.85);
    return img.setScale((orb ? 15 : 26) / img.width).setTint(rock);
  }

  /** 떨어진 바위가 부서져 사라진다. 수정이면 터지고, 웅덩이는 밟고 있으면 아프다 */
  private dropRocks(time: number, player: Player) {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const k = this.rocks[i];
      if (k.mark) k.mark.setFillStyle(0xff3030, 0.12 + 0.35 * Phaser.Math.Clamp((time - k.born) / Math.max(1, k.until - k.born), 0, 1));
      if (time < k.until && this.aggro) continue;
      this.rocks.splice(i, 1);
      if (k.mark && this.aggro) {
        const r = k.mark.radius;
        sfx('slam');
        fxOf(this.scene).play('shock', 'violet', k.mark.x, k.mark.y, { size: r * 2.1, depth: 2.2 });
        this.hitCircle(player, k.mark.x, k.mark.y, r, this.g.rock.mult);
      }
      k.mark?.destroy();
      this.dust(k.img.x, k.img.y, 7, 18);
      k.img.destroy();
    }
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const q = this.pools[i];
      if (time >= q.until || !this.aggro) {
        this.pools.splice(i, 1);
        this.scene.tweens.add({ targets: q.img, alpha: 0, duration: 250, onComplete: () => q.img.destroy() });
      } else if (time >= this.burnAt && !player.dead && Math.hypot(player.x - q.x, (player.y - q.y) * 1.33) < q.r) {
        this.burnAt = time + this.g.pool.tickMs;
        player.hurtTrap(this.stats.atk * this.g.pool.mult, q.x, q.y);
      }
    }
  }

  private kneel(time: number) {
    this.legs = 0;
    this.telegraph.clear();
    this.skin?.cancel();
    if (this.skin) this.skin.slump = this.def.look.kneel;
    this.exposed = true;
    this.enter('kneel', time, this.g.kneel.ms);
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
      const p = this.scene.add.image(x + Math.cos(a) * spread * 0.4, y + Math.sin(a) * spread * 0.25, 'px').setTint(this.def.look.dust[i % 3]).setScale(2).setDepth(y + 2);
      this.scene.tweens.add({ targets: p, x: x + Math.cos(a) * spread, y: y + Math.sin(a) * spread * 0.6 - 6, alpha: 0, duration: 460, onComplete: () => p.destroy() });
    }
  }

  protected die() {
    this.unkneel();
    this.land();
    this.aggro = false;
    this.clearGround();
    this.setAlpha(1);
    this.setScale(this.def.look.size);
    this.scene.cameras.main.shake(900, 0.01);
    for (let i = 0; i < 3; i++) {
      const { scene, x, y } = this;
      scene.time.delayedCall(i * 300, () => fxOf(scene).dust(x + Phaser.Math.Between(-24, 24), y, 10));
    }
    super.die();
  }

  private clearGround() {
    for (const r of this.rocks.splice(0)) {
      r.mark?.destroy();
      r.img.destroy();
    }
    for (const q of this.pools.splice(0)) q.img.destroy();
  }

  destroy(fromScene?: boolean) {
    this.clearGround();
    this.core?.destroy();
    super.destroy(fromScene);
  }
}
