import Phaser from 'phaser';
import { MERCS, type MercDef, type MercId } from '../data/mercs';
import { LpcSkin } from '../scenes/lpc';
import type { Enemy } from './Enemy';
import type { Player } from './Player';

export interface CompanionHost {
  /** 살아 있는 적 목록 */
  livingEnemies(): Enemy[];
  /** 용병이 적 하나를 때림 (피해 계산은 장면이). mult = 용병 피해 배율 */
  mercHit(id: MercId, enemy: Enemy, fromX: number, fromY: number, stunMs?: number, mult?: number): void;
  /** 용병이 (x, y) 둘레를 때림 */
  /** 용병이 (x, y) 에서 angle 쪽으로 곧게 length 만큼 꿰뚫음 */
  mercLine(id: MercId, x: number, y: number, angle: number, length: number, width: number, mult: number, stunMs?: number): number;
  mercBlast(id: MercId, x: number, y: number, radius: number, mult: number, stunMs?: number): number;
  /** 치유의 빛 (실제로 회복한 양) */
  healPlayer(id: MercId): number;
}

/** 새 그림에서 공격 동작을 미리 시작하는 시간(ms)과, 동작 중 실제로 맞히는 시점(0~1) */
const WINDUP: Record<MercId, { lead: number; at: number }> = {
  archer: { lead: 330, at: 0.6 },
  warden: { lead: 190, at: 0.62 },
  healer: { lead: 230, at: 0.5 },
  mage: { lead: 230, at: 0.5 },
  lancer: { lead: 260, at: 0.55 },
};

export interface CompanionOpts {
  interval: number;
  /** 고유 기술 대기 (0 = 아직 안 열림) */
  skillCd: number;
  /** 고유 기술의 위력 배율 */
  power: number;
  /** 동행 자리 (0 = 왼쪽, 1 = 오른쪽) */
  slot: number;
}

/**
 * 따라다니는 용병. 맞지 않는다 (물리 몸 없음, 벽도 무시).
 * 너무 멀어지면 플레이어 옆으로 순간 이동.
 */
export class Companion extends Phaser.GameObjects.Sprite {
  readonly def: MercDef;
  private nextAttackAt = 0;
  private skillReadyAt = 0;
  private target: Enemy | null = null;
  private busyUntil = 0;
  private readonly label: Phaser.GameObjects.Text;
  private readonly skin: LpcSkin | null;
  private readonly shadow: Phaser.GameObjects.Image | null = null;
  /** 이번 공격의 준비 동작을 이미 시작했다 */
  private primed = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly id: MercId,
    private readonly host: CompanionHost,
    private readonly o: CompanionOpts,
  ) {
    super(scene, x, y, `merc-${id}`);
    this.def = MERCS[id];
    scene.add.existing(this);
    this.setOrigin(0.5, 0.8);
    this.skin = LpcSkin.for(this, `merc-${id}`);
    if (this.skin) this.shadow = scene.add.image(x, y, 'lpc-shadow').setScale(this.skin.shadowScale * 0.5).setDepth(1);
    this.label = scene.add
      .text(x, y - 16, this.def.name.split(' ')[1] ?? this.def.name, { fontFamily: 'sans-serif', fontSize: '7px', color: '#9fd3ff', stroke: '#000', strokeThickness: 2, resolution: 3 })
      .setOrigin(0.5, 1);
    this.nextAttackAt = scene.time.now + 800;
    this.skillReadyAt = scene.time.now + 3000;
  }

  tick(time: number, delta: number, player: Player) {
    const dt = delta / 1000;
    let walk: number | null = null;
    if (player.dead) {
      this.sync(time, null);
      return;
    }
    // 목표 고르기: 플레이어 근처의 적만 (용병이 혼자 멀리 가지 않게)
    const leash = this.def.ranged ? this.def.range : 90;
    if (!this.target || !this.target.alive || this.target.downed || Phaser.Math.Distance.Between(this.target.x, this.target.y, player.x, player.y) > leash + 20) {
      this.target = this.pick(player, leash);
    }

    let gx: number;
    let gy: number;
    const t = this.target;
    if (t && !this.def.ranged) {
      // 방패병: 적에게 붙는다
      const a = Math.atan2(this.y - t.y, this.x - t.x);
      const gap = this.def.pierce ? 22 : 8; // 창은 조금 떨어져서
      gx = t.x + Math.cos(a) * (t.radius + gap);
      gy = t.y + Math.sin(a) * (t.radius + gap - 2);
    } else {
      // 원거리(또는 할 일 없음): 플레이어 뒤쪽. 두 번째 자리는 반대편
      const side = (player.flipX ? 1 : -1) * (this.o.slot === 1 ? -1 : 1);
      gx = player.x + side * 18;
      gy = player.y - 6 + (this.o.slot === 1 ? 8 : 0);
    }
    if (time >= this.busyUntil) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, gx, gy);
      if (d > 220) this.setPosition(gx, gy);
      else if (d > 3) {
        const sp = (this.def.ranged ? 70 : 95) * (d > 60 ? 1.6 : 1);
        const step = Math.min(d, sp * dt);
        walk = Math.atan2(gy - this.y, gx - this.x);
        this.x += ((gx - this.x) / d) * step;
        this.y += ((gy - this.y) / d) * step;
        this.setFlipX(gx < this.x);
        this.setAngle(Math.sin(time * 0.02) * 4);
      } else this.setAngle(0);
    }

    // 고유 기술
    if (this.o.skillCd > 0 && time >= this.skillReadyAt && time >= this.busyUntil) this.trySkill(time, player);

    this.windUp(t, time);
    if (t && time >= this.nextAttackAt) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, t.x, t.y);
      if (this.def.ranged && d <= this.def.range) this.shoot(t, time);
      else if (!this.def.ranged && d <= this.def.range + t.radius + 4) this.bash(t, time);
    }
    // 적이 닿는 거리면 자리를 고쳐 잡는 동안에도 적을 본다
    if (this.skin && t && Phaser.Math.Distance.Between(this.x, this.y, t.x, t.y) <= this.def.range + (this.def.ranged ? 0 : t.radius + 8)) {
      const look = Math.atan2(t.y - this.y, t.x - this.x);
      if (walk === null) this.skin.face(look);
      else if (!this.def.ranged) walk = look;
    }
    this.sync(time, walk);
  }

  /** 활을 당기고 무기를 드는 동작을 공격보다 조금 먼저 시작한다 (공격 시점은 그대로) */
  private windUp(t: Enemy | null, time: number) {
    const w = WINDUP[this.id];
    if (!this.skin || !t || this.primed || time < this.nextAttackAt - w.lead) return;
    const reach = this.def.range + (this.def.ranged ? 0 : t.radius + 4);
    if (Phaser.Math.Distance.Between(this.x, this.y, t.x, t.y) > reach) return;
    this.primed = true;
    const ms = Math.max(280, (this.nextAttackAt - time) / w.at);
    this.skin.attack(ms, Math.atan2(t.y - this.y, t.x - this.x));
  }

  /** 머리 위 높이 (이름 · 기술 이름 자리) */
  private get top() {
    return this.skin ? this.skin.headRoom : 14;
  }

  /** 엄호 사격: 다음 화살을 바로 */
  coverShot() {
    if (this.id === 'archer') this.nextAttackAt = 0;
  }

  private pick(player: Player, leash: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.host.livingEnemies()) {
      if (e.downed) continue;
      const dp = Phaser.Math.Distance.Between(e.x, e.y, player.x, player.y);
      if (dp > leash) continue;
      const d = Phaser.Math.Distance.Between(e.x, e.y, this.x, this.y);
      if (d < bestD) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  /** 적이 가장 많이 모인 곳 (range 안, 반경 r) */
  private cluster(player: Player, range: number, r: number): { x: number; y: number; n: number } | null {
    const es = this.host.livingEnemies().filter((e) => !e.downed && Phaser.Math.Distance.Between(e.x, e.y, player.x, player.y) <= range);
    let best: { x: number; y: number; n: number } | null = null;
    for (const e of es) {
      const n = es.filter((o) => Phaser.Math.Distance.Between(o.x, o.y, e.x, e.y) <= r).length;
      if (!best || n > best.n) best = { x: e.x, y: e.y, n };
    }
    return best;
  }

  private trySkill(time: number, player: Player) {
    const scene = this.scene;
    if (this.id === 'healer') {
      const got = this.host.healPlayer(this.id);
      if (got <= 0) return;
      this.useSkill(time, '치유의 빛!', '#9effb0');
      const ring = scene.add.circle(player.x, player.y - 4, 4).setStrokeStyle(3, 0x9effb0, 1).setDepth(player.y + 5);
      scene.tweens.add({ targets: ring, radius: 22, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
      for (let i = 0; i < 8; i++) {
        const p = scene.add.image(player.x + Phaser.Math.Between(-8, 8), player.y - Phaser.Math.Between(0, 10), 'px').setTint(0xcfffd8).setDepth(player.y + 6);
        scene.tweens.add({ targets: p, y: p.y - 14, alpha: 0, duration: 600, delay: i * 40, onComplete: () => p.destroy() });
      }
      return;
    }
    if (this.id === 'warden') {
      const near = this.host.livingEnemies().filter((e) => !e.downed && Phaser.Math.Distance.Between(e.x, e.y, this.x, this.y) <= 30);
      if (near.length === 0) return;
      this.useSkill(time, '방패 강타!', '#9fd3ff');
      this.host.mercBlast(this.id, this.x, this.y, 30, 2 * this.o.power, 1200);
      scene.cameras.main.shake(120, 0.006);
      const ring = scene.add.circle(this.x, this.y, 5).setStrokeStyle(3, 0x9fd3ff, 1).setDepth(this.y + 1);
      scene.tweens.add({ targets: ring, radius: 30, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
      return;
    }
    if (this.id === 'lancer') {
      const t = this.target;
      if (!t || Phaser.Math.Distance.Between(this.x, this.y, t.x, t.y) > 100) return;
      this.useSkill(time, '꿰뚫는 돌격!', '#ffe0a0');
      const a = Math.atan2(t.y - this.y, t.x - this.x);
      const len = 120;
      this.setFlipX(Math.cos(a) < 0);
      const beam = scene.add.rectangle(this.x, this.y - 6, len, 5, 0xfff0c0, 0.75).setOrigin(0, 0.5).setRotation(a).setDepth(this.y + 1);
      scene.tweens.add({ targets: beam, alpha: 0, scaleY: 0.2, duration: 320, onComplete: () => beam.destroy() });
      this.host.mercLine(this.id, this.x, this.y, a, len, 14, 2.6 * this.o.power, 600);
      scene.tweens.add({ targets: this, x: this.x + Math.cos(a) * len * 0.7, y: this.y + Math.sin(a) * len * 0.7, duration: 200, ease: 'Cubic.easeOut' });
      return;
    }
    const c = this.cluster(player, this.def.range, this.id === 'archer' ? 36 : 40);
    if (!c) return;
    if (this.id === 'archer') {
      this.useSkill(time, '화살비!', '#ffe0a0');
      for (let i = 0; i < 5; i++) {
        scene.time.delayedCall(i * 200, () => {
          if (!this.active) return;
          for (let k = 0; k < 4; k++) {
            const ax = c.x + Phaser.Math.Between(-30, 30);
            const ay = c.y + Phaser.Math.Between(-24, 24);
            const ar = scene.add.image(ax, ay - 40, 'arrow').setRotation(Math.PI / 2).setDepth(9000);
            scene.tweens.add({ targets: ar, y: ay, duration: 150, onComplete: () => ar.destroy() });
          }
          this.host.mercBlast(this.id, c.x, c.y, 36, 0.8 * this.o.power);
        });
      }
    } else {
      this.useSkill(time, '얼음 고리!', '#bfe6ff');
      const ring = scene.add.circle(c.x, c.y, 6, 0xbfe6ff, 0.35).setStrokeStyle(4, 0xe6f6ff, 1).setDepth(1.8);
      scene.tweens.add({ targets: ring, radius: 40, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
      this.host.mercBlast(this.id, c.x, c.y, 40, 2.5 * this.o.power, 900);
    }
  }

  private useSkill(time: number, text: string, color: string) {
    this.skillReadyAt = time + this.o.skillCd;
    this.busyUntil = time + 300;
    const t0 = this.target;
    this.skin?.attack(420, t0 ? Math.atan2(t0.y - this.y, t0.x - this.x) : Math.PI / 2);
    const t = this.scene.add
      .text(this.x, this.y - this.top - 8, text, { fontFamily: 'sans-serif', fontSize: '8px', color, stroke: '#000', strokeThickness: 2, resolution: 3 })
      .setOrigin(0.5, 1)
      .setDepth(9500);
    this.scene.tweens.add({ targets: t, y: t.y - 10, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  private shoot(t: Enemy, time: number) {
    this.nextAttackAt = time + this.o.interval;
    this.primed = false;
    this.busyUntil = time + 200;
    this.setFlipX(t.x < this.x);
    const sx = this.x;
    const sy = this.y - (this.skin ? 11 : 6);
    const ang = Math.atan2(t.y - 4 - sy, t.x - sx);
    const dist = Phaser.Math.Distance.Between(sx, sy, t.x, t.y - 4);
    const proj =
      this.id === 'archer'
        ? this.scene.add.image(sx, sy, 'arrow').setRotation(ang)
        : this.scene.add.circle(sx, sy, 3, this.id === 'mage' ? 0xff8a3a : 0xfff0a0, 1).setStrokeStyle(1, 0xffffff, 0.8);
    proj.setDepth(9000);
    this.scene.tweens.add({
      targets: proj,
      x: t.x,
      y: t.y - 4,
      duration: Math.max(80, dist * (this.id === 'archer' ? 3 : 4.5)),
      onComplete: () => {
        proj.destroy();
        if (this.def.splash) {
          this.host.mercBlast(this.id, t.x, t.y, this.def.splash, 1);
          const ring = this.scene.add.circle(t.x, t.y - 2, 3).setStrokeStyle(2, 0xffb050, 1).setDepth(9001);
          this.scene.tweens.add({ targets: ring, radius: this.def.splash, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
        } else if (t.alive && !t.downed) this.host.mercHit(this.id, t, sx, sy);
      },
    });
  }

  private bash(t: Enemy, time: number) {
    this.nextAttackAt = time + this.o.interval;
    this.primed = false;
    this.busyUntil = time + 180;
    const ang = Math.atan2(t.y - this.y, t.x - this.x);
    this.setFlipX(Math.cos(ang) < 0);
    this.scene.tweens.add({ targets: this, x: this.x + Math.cos(ang) * 4, y: this.y + Math.sin(ang) * 4, yoyo: true, duration: 80 });
    const fx = this.scene.add
      .image(this.x + Math.cos(ang) * 9, this.y - 4 + Math.sin(ang) * 9, 'enemy-slash')
      .setRotation(ang)
      .setScale(0.6)
      .setTint(0x9fd3ff)
      .setDepth(this.y + 1);
    this.scene.tweens.add({ targets: fx, alpha: 0, duration: 160, onComplete: () => fx.destroy() });
    if (this.def.pierce) this.host.mercLine(this.id, this.x, this.y, ang, this.def.pierce, 9, 1);
    else this.host.mercHit(this.id, t, this.x, this.y, this.def.stunMs);
  }

  private sync(time: number, walk: number | null) {
    this.setDepth(this.y);
    this.skin?.sync(time, walk !== null, walk);
    this.shadow?.setPosition(this.x, this.y + 1);
    this.label.setPosition(this.x, this.y - this.top).setDepth(this.y + 1);
  }

  destroy(fromScene?: boolean) {
    this.label?.destroy();
    this.skin?.destroy();
    this.shadow?.destroy();
    super.destroy(fromScene);
  }
}
