/**
 * 화면 효과 모음: 타격 불꽃, 쓰러질 때 조각, 발밑 먼지, 지역별 공기(꽃가루·반딧불·불씨…).
 * 입자 뿜개(emitter)는 장면마다 한 번 만들어 두고 다시 쓴다 (폰 성능).
 * 설정의 "효과 줄이기"가 켜지면 입자 수를 줄이고 공기 효과는 끈다.
 */
import Phaser from 'phaser';
import { settings } from '../input/controls';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

/** 몬스터가 쓰러질 때 흩어지는 조각 색 */
export const KIND_COLOR: Record<string, number> = {
  slime: 0x6fdc6f,
  goldslime: 0xffd54a,
  goblin: 0x86b84e,
  slinger: 0x86b84e,
  chief: 0x86b84e,
  bat: 0x8a6aa8,
  wolf: 0x9a9aa4,
  bigwolf: 0x8a8a94,
  skeleton: 0xe8e2cc,
  kobold: 0xc08a5a,
  golem: 0xa89a90,
  toad: 0x6aa04a,
  witch: 0x9a6ac0,
  hydra: 0x5aa05a,
  spirit: 0xff8a3a,
  drake: 0xd0503a,
  dragon: 0x5a4060,
};

/** 지역별 발밑 먼지 색 */
const DUST_COLOR: Record<string, number> = {
  swamp: 0x7a9a6a,
  lair: 0x7a9a6a,
  volcano: 0x6a5048,
  peak: 0x6a5048,
  mine: 0x8a8278,
  quarry: 0x8a8278,
  dungeon: 0x9a9080,
  deep: 0x9a9080,
};

export class Fx {
  private readonly spark: Emitter;
  private readonly chunk: Emitter;
  private readonly puff: Emitter;
  private ambientEm: Emitter[] = [];
  private ambientZone = new Phaser.Geom.Rectangle(0, 0, 1, 1);
  dustColor = 0xd8cfb5;

  constructor(private readonly scene: Phaser.Scene) {
    // 타격 불꽃: 빠르고 짧게, 빛나게
    this.spark = scene.add
      .particles(0, 0, 'px', {
        emitting: false,
        speed: { min: 50, max: 140 },
        lifespan: { min: 160, max: 300 },
        scale: { start: 1.2, end: 0 },
        alpha: { start: 1, end: 0.2 },
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(9100);
    // 조각: 튀어 올랐다가 떨어진다
    this.chunk = scene.add
      .particles(0, 0, 'px', {
        emitting: false,
        speed: { min: 30, max: 95 },
        angle: { min: 200, max: 340 },
        gravityY: 220,
        lifespan: { min: 380, max: 650 },
        scale: { start: 1.6, end: 0.6 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
      })
      .setDepth(9090);
    // 먼지·연기: 느리게 퍼지며 사라진다
    this.puff = scene.add
      .particles(0, 0, 'px', {
        emitting: false,
        speed: { min: 6, max: 26 },
        angle: { min: 180, max: 360 },
        lifespan: { min: 280, max: 480 },
        scale: { start: 1.3, end: 0.4 },
        alpha: { start: 0.75, end: 0 },
      })
      .setDepth(9080);
  }

  get low() {
    return settings.lowFx;
  }

  private n(count: number) {
    return this.low ? Math.max(1, Math.ceil(count * 0.35)) : count;
  }

  /** 타격: 맞은 방향으로 불꽃이 튄다. 치명타는 더 크게 + 번쩍 */
  hit(x: number, y: number, angle: number, crit: boolean, heavy: boolean) {
    const deg = Phaser.Math.RadToDeg(angle);
    this.spark.setEmitterAngle({ min: deg - 45, max: deg + 45 });
    this.spark.setParticleTint(crit ? 0xffe066 : 0xfff4d8);
    this.spark.explode(this.n(crit ? 12 : heavy ? 9 : 5), x, y);
    if (crit || heavy) this.flash(x, y, crit ? 0xffd040 : 0xffffff, crit ? 0.75 : 0.45);
    if (crit && !this.low) this.ring(x, y, 14, 0xffe680, 180, 2);
  }

  /** 쓰러짐: 몬스터 색 조각 + 연기. big = 보스 */
  death(x: number, y: number, color: number, big = false) {
    this.chunk.setParticleTint(color);
    this.chunk.explode(this.n(big ? 40 : 10), x, y);
    this.puff.setParticleTint(0xbdbdbd);
    this.puff.explode(this.n(big ? 30 : 8), x, y + 2);
    if (big) {
      this.flash(x, y, 0xffffff, 1, 3);
      this.ring(x, y, 60, color, 600, 4);
      this.ring(x, y, 36, 0xffffff, 400, 2);
      this.burst(x, y, 0xffe0a0, 30, 160);
    }
  }

  /** 사방으로 퍼지는 불꽃 */
  burst(x: number, y: number, color: number, count: number, speed = 110) {
    this.spark.setEmitterAngle({ min: 0, max: 360 });
    this.spark.setParticleTint(color);
    this.spark.setParticleSpeed(speed * 0.4, speed);
    this.spark.explode(this.n(count), x, y);
    this.spark.setParticleSpeed(50, 140);
  }

  /** 원 둘레에서 바깥으로 튀는 불꽃 (회전 베기·충격파) */
  ringBurst(x: number, y: number, r: number, color: number, count: number) {
    const k = this.n(count);
    this.spark.setParticleTint(color);
    for (let i = 0; i < k; i++) {
      const a = (Math.PI * 2 * i) / k + Math.random() * 0.3;
      const d = Phaser.Math.RadToDeg(a);
      this.spark.setEmitterAngle({ min: d - 8, max: d + 8 });
      this.spark.explode(1, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8);
    }
  }

  /** 흙·돌 조각이 튀어 오른다 (대지 강타) */
  debris(x: number, y: number, r: number, color: number, count: number) {
    this.chunk.setParticleTint(color);
    const k = this.n(count);
    for (let i = 0; i < k; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * r;
      this.chunk.explode(1, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7);
    }
  }

  /** 발밑 먼지 */
  dust(x: number, y: number, count = 2, color = this.dustColor) {
    this.puff.setParticleTint(color);
    this.puff.explode(this.n(count), x, y);
  }

  /** 얼음 조각 (서리 장판) */
  shards(x: number, y: number, r: number, count: number) {
    this.chunk.setParticleTint(Math.random() < 0.5 ? 0xe6f6ff : 0x9fd8ff);
    const k = this.n(count);
    for (let i = 0; i < k; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * r;
      this.chunk.explode(1, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7);
    }
  }

  /** 번쩍이는 빛 */
  flash(x: number, y: number, color: number, alpha: number, scale = 1) {
    const g = this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha).setScale(0.3 * scale).setDepth(9110);
    this.scene.tweens.add({ targets: g, scale: 0.9 * scale, alpha: 0, duration: 160 + scale * 40, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  }

  /** 퍼지는 고리 */
  ring(x: number, y: number, r: number, color: number, ms: number, width: number) {
    const c = this.scene.add.circle(x, y, 2).setStrokeStyle(width, color, 1).setDepth(9105);
    this.scene.tweens.add({ targets: c, radius: r, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => c.destroy() });
  }

  /** 잔상: 스프라이트 모습을 잠깐 남긴다 (구르기) */
  ghost(src: Phaser.GameObjects.Sprite, color: number) {
    if (this.low) return;
    const g = this.scene.add
      .image(src.x, src.y, src.texture.key, src.frame.name)
      .setOrigin(src.originX, src.originY)
      .setFlipX(src.flipX)
      .setAngle(src.angle)
      .setScale(src.scaleX, src.scaleY)
      .setTintFill(color)
      .setAlpha(0.45)
      .setDepth(src.depth - 0.2);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  }

  // ---------------------------------------------------------------------------
  // 지역별 공기
  // ---------------------------------------------------------------------------

  /** 지도에 들어올 때 한 번 */
  ambient(mapId: string) {
    this.dustColor = DUST_COLOR[mapId] ?? 0xd8cfb5;
    for (const e of this.ambientEm) e.destroy();
    this.ambientEm = [];
    if (this.low) return;
    const zone = { type: 'random' as const, source: this.ambientZone, quantity: 1 };
    const add = (cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = 9400) => {
      const e = this.scene.add.particles(0, 0, 'px', { ...cfg, emitZone: zone }).setDepth(depth);
      this.ambientEm.push(e);
    };
    // 깜빡임: 생기다 커지고 사라진다
    const twinkle = (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI);
    switch (mapId) {
      case 'town':
      case 'field':
        // 꽃가루·꽃잎이 바람에 날린다
        add({ frequency: 320, lifespan: 5200, speedX: { min: 6, max: 16 }, speedY: { min: 2, max: 8 }, scale: { min: 0.7, max: 1.3 }, alpha: { onUpdate: twinkle }, tint: [0xfff3b0, 0xffd0e0, 0xffffff] });
        break;
      case 'forest':
      case 'den':
        // 반딧불
        add({ frequency: 260, lifespan: 4200, speedX: { min: -8, max: 8 }, speedY: { min: -6, max: 4 }, scale: { min: 0.9, max: 1.5 }, alpha: { onUpdate: twinkle }, tint: [0xd8ff7a, 0xfff0a0], blendMode: Phaser.BlendModes.ADD });
        // 떨어지는 잎
        add({ frequency: 900, lifespan: 4800, speedX: { min: -6, max: 10 }, speedY: { min: 8, max: 14 }, scale: 1.2, alpha: { start: 0.8, end: 0 }, tint: [0x4a7a3a, 0x7a9a3a], rotate: { min: 0, max: 360 } });
        break;
      case 'mine':
      case 'quarry':
        // 천장에서 떨어지는 흙먼지
        add({ frequency: 380, lifespan: 3600, speedX: { min: -3, max: 3 }, speedY: { min: 6, max: 14 }, scale: { min: 0.4, max: 0.8 }, alpha: { onUpdate: twinkle }, tint: [0xb0a490, 0x8a8278] });
        break;
      case 'swamp':
      case 'lair':
        // 떠오르는 거품과 포자
        add({ frequency: 300, lifespan: 2600, speedX: { min: -3, max: 3 }, speedY: { min: -12, max: -5 }, scale: { start: 0.5, end: 1.2 }, alpha: { onUpdate: twinkle }, tint: [0xa8e08a, 0xc8f0b0] });
        add({ frequency: 700, lifespan: 5000, speedX: { min: -5, max: 5 }, speedY: { min: -4, max: 2 }, scale: 0.7, alpha: { onUpdate: twinkle }, tint: 0xd0ff9a, blendMode: Phaser.BlendModes.ADD });
        break;
      case 'volcano':
      case 'peak':
        // 솟아오르는 불씨
        add({ frequency: 110, lifespan: 2800, speedX: { min: -6, max: 6 }, speedY: { min: -28, max: -12 }, scale: { start: 1.6, end: 0.3 }, alpha: { start: 1, end: 0 }, tint: [0xff7a2a, 0xffb040, 0xff4a20], blendMode: Phaser.BlendModes.ADD });
        // 떨어지는 재
        add({ frequency: 420, lifespan: 4200, speedX: { min: 2, max: 9 }, speedY: { min: 6, max: 12 }, scale: { min: 0.5, max: 1 }, alpha: { onUpdate: twinkle }, tint: [0x5a5050, 0x8a8080] });
        break;
      case 'dungeon':
      case 'deep':
        // 어둠 속 먼지
        add({ frequency: 500, lifespan: 4000, speedX: { min: -4, max: 4 }, speedY: { min: -3, max: 3 }, scale: 0.6, alpha: { onUpdate: (p, k, t) => 0.5 * twinkle(p, k, t) }, tint: 0xd8cfb5 });
        break;
    }
  }

  /** 매 프레임: 공기 입자가 화면 안(조금 바깥까지)에 생기도록 */
  follow(cam: Phaser.Cameras.Scene2D.Camera) {
    if (!this.ambientEm.length) return;
    const v = cam.worldView;
    this.ambientZone.setTo(v.x - 20, v.y - 20, v.width + 40, v.height + 40);
  }
}

/** 장면별 효과 (장면을 다시 시작하면 새로 만든다) */
const byScene = new WeakMap<Phaser.Scene, Fx>();

export function newFx(scene: Phaser.Scene): Fx {
  const fx = new Fx(scene);
  byScene.set(scene, fx);
  return fx;
}

export function fxOf(scene: Phaser.Scene): Fx {
  return byScene.get(scene) ?? newFx(scene);
}
