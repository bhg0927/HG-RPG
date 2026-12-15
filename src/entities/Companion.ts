import Phaser from 'phaser';
import { MERCS, type MercDef, type MercId } from '../data/mercs';
import type { Enemy } from './Enemy';
import type { Player } from './Player';

export interface CompanionHost {
  /** 살아 있는 적 목록 */
  livingEnemies(): Enemy[];
  /** 용병이 적을 때림 (피해 계산은 장면이) */
  mercHit(enemy: Enemy, fromX: number, fromY: number, stunMs?: number): void;
}

/**
 * 따라다니는 용병. 맞지 않는다 (물리 몸 없음, 벽도 무시).
 * 너무 멀어지면 플레이어 옆으로 순간 이동.
 */
export class Companion extends Phaser.GameObjects.Sprite {
  readonly def: MercDef;
  private nextAttackAt = 0;
  private target: Enemy | null = null;
  private busyUntil = 0;
  private readonly label: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly id: MercId,
    private readonly host: CompanionHost,
    private readonly interval: number,
  ) {
    super(scene, x, y, `merc-${id}`);
    this.def = MERCS[id];
    scene.add.existing(this);
    this.setOrigin(0.5, 0.8);
    this.label = scene.add
      .text(x, y - 16, this.def.name.split(' ')[1] ?? this.def.name, { fontFamily: 'sans-serif', fontSize: '7px', color: '#9fd3ff', stroke: '#000', strokeThickness: 2, resolution: 3 })
      .setOrigin(0.5, 1);
    this.nextAttackAt = scene.time.now + 800;
  }

  tick(time: number, delta: number, player: Player) {
    const dt = delta / 1000;
    if (player.dead) {
      this.sync();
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
      gx = t.x + Math.cos(a) * (t.radius + 8);
      gy = t.y + Math.sin(a) * (t.radius + 6);
    } else {
      // 궁수(또는 할 일 없음): 플레이어 뒤쪽
      const side = player.flipX ? 1 : -1;
      gx = player.x + side * 18;
      gy = player.y - 6;
    }
    if (time >= this.busyUntil) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, gx, gy);
      if (d > 220) this.setPosition(gx, gy);
      else if (d > 3) {
        const sp = (this.def.ranged ? 70 : 95) * (d > 60 ? 1.6 : 1);
        const step = Math.min(d, sp * dt);
        this.x += ((gx - this.x) / d) * step;
        this.y += ((gy - this.y) / d) * step;
        this.setFlipX(gx < this.x);
        this.setAngle(Math.sin(time * 0.02) * 4);
      } else this.setAngle(0);
    }

    if (t && time >= this.nextAttackAt) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, t.x, t.y);
      if (this.def.ranged && d <= this.def.range) this.shoot(t, time);
      else if (!this.def.ranged && d <= this.def.range + t.radius + 4) this.bash(t, time);
    }
    this.sync();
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

  private shoot(t: Enemy, time: number) {
    this.nextAttackAt = time + this.interval;
    this.busyUntil = time + 200;
    this.setFlipX(t.x < this.x);
    const sx = this.x;
    const sy = this.y - 6;
    const ang = Math.atan2(t.y - 4 - sy, t.x - sx);
    const dist = Phaser.Math.Distance.Between(sx, sy, t.x, t.y - 4);
    const arrow = this.scene.add.image(sx, sy, 'arrow').setRotation(ang).setDepth(9000);
    this.scene.tweens.add({
      targets: arrow,
      x: t.x,
      y: t.y - 4,
      duration: Math.max(80, dist * 3),
      onComplete: () => {
        arrow.destroy();
        if (t.alive && !t.downed) this.host.mercHit(t, sx, sy);
      },
    });
  }

  private bash(t: Enemy, time: number) {
    this.nextAttackAt = time + this.interval;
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
    this.host.mercHit(t, this.x, this.y, this.def.stunMs);
  }

  private sync() {
    this.setDepth(this.y);
    this.label.setPosition(this.x, this.y - 14).setDepth(this.y + 1);
  }

  destroy(fromScene?: boolean) {
    this.label?.destroy();
    super.destroy(fromScene);
  }
}
