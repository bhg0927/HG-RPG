/**
 * 화면 효과 모음: 타격 불꽃, 쓰러질 때 조각, 발밑 먼지, 지역별 공기(꽃가루·반딧불·불씨…).
 * 입자 뿜개(emitter)는 장면마다 한 번 만들어 두고 다시 쓴다 (폰 성능).
 * 설정의 "효과 줄이기"가 켜지면 입자 수를 줄이고 공기 효과는 끈다.
 */
import Phaser from 'phaser';
import type { WeaponType } from '../data/items';
import { settings } from '../input/controls';

import { fxKey, fxPal, fxMs, type FxPal, type FxShape } from './art';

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
  giant: 0x8fb860,
  moonwolf: 0xbfe0f0,
  crystalgiant: 0x9a8aff,
  mirehydra: 0x9a6ad0,
  lavagiant: 0xff7a20,
  toad: 0x6aa04a,
  witch: 0x9a6ac0,
  hydra: 0x5aa05a,
  spirit: 0xff8a3a,
  drake: 0xd0503a,
  dragon: 0x5a4060,
  stag: 0xbfe4ff,
  vice: 0x8fc0f0,
  nameless: 0xe6f6ff,
  bear: 0x8aa8cc,
  fox: 0x9ccbe8,
};

/** 지역별 발밑 먼지 색 */
const DUST_COLOR: Record<string, number> = {
  swamp: 0x7a9a6a,
  pass: 0xeaf2fc,
  antler: 0xeaf2fc,
  lake: 0xeaf6ff,
  watch: 0xeaf2fc,
  throne: 0xeaf2fc,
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
    scene.events.on('update', this.chase);
    scene.events.once('shutdown', () => scene.events.off('update', this.chase));
  }

  get low() {
    return settings.lowFx;
  }

  private n(count: number) {
    return this.low ? Math.max(1, Math.ceil(count * 0.35)) : count;
  }

  // ---------------------------------------------------------------------------
  // 여러 장짜리 그림 효과 (art.ts)
  // ---------------------------------------------------------------------------

  /** 지금 들어가는 공격의 타격 색 */
  hitPal: FxPal = 'steel';
  /** 움직이는 몸을 따라다니는 효과 (걸으며 휘두르는 기술) */
  private readonly followers = new Map<Phaser.GameObjects.Sprite, { src: { x: number; y: number }; dx: number; dy: number }>();
  private readonly chase = () => {
    for (const [sp, f] of this.followers) sp.setPosition(f.src.x + f.dx, f.src.y + f.dy);
  };
  /** 다 쓴 그림은 모아 두고 다시 쓴다 */
  private readonly pool: Phaser.GameObjects.Sprite[] = [];

  /**
   * 효과 그림 한 번 재생. size = 화면에서의 가로 크기(게임 단위), 없으면 그림 원래 크기의 절반.
   * 땅에 깔리는 효과는 depth 2 아래로: 적의 빨간 공격 예고(depth 2)를 가리지 않는다.
   */
  play(shape: FxShape, pal: FxPal, x: number, y: number, o: { size?: number; rot?: number; flip?: boolean; depth?: number; ms?: number; alpha?: number; glow?: boolean; tint?: number; follow?: { x: number; y: number } } = {}) {
    const key = fxKey(shape, fxPal(shape, pal));
    const sp = this.pool.pop() ?? this.scene.add.sprite(0, 0, key);
    sp.setTexture(key, 0).setActive(true).setVisible(true).setPosition(x, y);
    const k = o.size ? o.size / sp.frame.realWidth : 0.5;
    sp.setScale(k, o.flip ? -k : k)
      .setFlipX(false) // 앞서 쓴 곳에서 뒤집어 둔 것이 남지 않게
      .setRotation(o.rot ?? 0)
      .setAlpha(o.alpha ?? 1)
      .setDepth(o.depth ?? 9050)
      .setBlendMode(o.glow ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    if (o.tint === undefined) sp.clearTint();
    else sp.setTint(o.tint);
    sp.play({ key, duration: o.ms ?? fxMs(shape) });
    const { follow } = o;
    if (follow) this.followers.set(sp, { src: follow, dx: x - follow.x, dy: y - follow.y });
    sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.followers.delete(sp);
      sp.setActive(false).setVisible(false);
      this.pool.push(sp);
    });
    return sp;
  }

  /** 날아가는 탄 (직접 움직이고 직접 지운다) */
  orb(pal: FxPal, x: number, y: number, rot: number, size: number) {
    const sp = this.scene.add.sprite(x, y, fxKey('orb', pal)).setRotation(rot).setDepth(9000);
    return sp.setScale(size / sp.frame.realWidth).play(fxKey('orb', pal));
  }

  /** 갈라진 땅: 잠깐 남았다가 옅어진다 */
  crack(x: number, y: number, size: number, pal: 'earth' | 'fire' = 'earth', ms = 900) {
    const c = this.scene.add.image(x, y, fxKey('crack', pal), 0).setDepth(1.6).setFlipX(Math.random() < 0.5).setFlipY(Math.random() < 0.5);
    c.setScale((size / c.frame.realWidth) * 0.6);
    if (pal === 'earth') c.setTint(0x5a4030);
    this.scene.tweens.add({ targets: c, scale: size / c.frame.realWidth, duration: 90, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: c, alpha: 0, duration: ms * 0.6, delay: ms * 0.4, onComplete: () => c.destroy() });
  }

  /** 앞으로 뻗어 나가는 균열 (len = 길이) */
  fissure(x: number, y: number, rot: number, len: number, pal: 'earth' | 'fire' = 'earth', ms = 800) {
    const f = this.scene.add.image(x, y, fxKey('fissure', pal), 0).setOrigin(0, 0.5).setDepth(1.65).setRotation(rot).setFlipY(Math.random() < 0.5);
    const k = len / f.frame.realWidth;
    f.setScale(k * 0.2, k * 1.1);
    if (pal === 'earth') f.setTint(0x5a4030);
    this.scene.tweens.add({ targets: f, scaleX: k, duration: 110, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: f, alpha: 0, duration: ms * 0.6, delay: ms * 0.4, onComplete: () => f.destroy() });
  }

  /** 손끝에 힘이 모인다: 빛이 부풀며 불티가 빨려 든다. at 은 매번 다시 묻는 자리 */
  charge(at: () => { x: number; y: number }, color: number, ms: number, size = 1) {
    const g = this.scene.add.image(at().x, at().y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.12 * size).setAlpha(0.5).setDepth(9110);
    this.scene.tweens.add({ targets: g, scale: 0.55 * size, alpha: 1, duration: ms, ease: 'Quad.easeIn', onUpdate: () => g.active && g.setPosition(at().x, at().y), onComplete: () => g.destroy() });
    for (let i = 0; i < (this.low ? 0 : 6); i++) {
      const a = (Math.PI * 2 * i) / 6 + Math.random();
      const d = 12 + Math.random() * 8;
      const { x, y } = at();
      const p = this.scene.add.image(x + Math.cos(a) * d, y + Math.sin(a) * d, 'px').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(1.5).setDepth(9111);
      this.scene.tweens.add({ targets: p, x, y, scale: 0.4, duration: ms * 0.9, ease: 'Quad.easeIn', onComplete: () => p.destroy() });
    }
  }

  /** 날아가는 것의 꼬리: 지금 모습이 옅어지며 남는다 */
  trace(src: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, alpha = 0.4, ms = 160, shrink = 0.8) {
    if (this.low) return;
    const g = this.scene.add.image(src.x, src.y, src.texture.key, src.frame.name).setOrigin(src.originX, src.originY).setRotation(src.rotation).setScale(src.scaleX, src.scaleY).setAlpha(alpha).setDepth(src.depth - 1);
    if (src.isTinted) g.setTint(src.tintTopLeft);
    this.scene.tweens.add({ targets: g, alpha: 0, scaleX: src.scaleX * shrink, scaleY: src.scaleY * shrink, duration: ms, onComplete: () => g.destroy() });
  }

  /** 충격파 + 갈라진 땅 + 흙 (크기 r = 판정 반지름) */
  groundHit(x: number, y: number, r: number, pal: FxPal, o: { crack?: 'earth' | 'fire'; debris?: number } = {}) {
    if (o.crack) this.crack(x, y, r * 2.1, o.crack);
    this.play('shock', pal, x, y, { size: r * 2.2, depth: 1.8 });
    this.flash(x, y, 0xffe0b0, 0.45, Math.min(2.4, r / 20));
    if (o.debris) {
      this.debris(x, y, r * 0.7, o.debris, Math.round(r / 2.6));
      this.dust(x, y, 10);
    }
  }

  /** 폭발 (크기 r = 판정 반지름) */
  explode(x: number, y: number, r: number, pal: FxPal, light: number) {
    this.play('blast', pal, x, y - r * 0.18, { size: r * 2.3 });
    this.play('shock', pal === 'fire' || pal === 'earth' ? pal : pal === 'violet' ? 'violet' : 'arcane', x, y, { size: r * 2.1, depth: 1.8, alpha: pal === 'poison' ? 0 : 0.8 });
    this.flash(x, y, light, 0.7, Math.min(2.6, r / 16));
    this.burst(x, y, light, 12, 130);
  }

  /** 번개 줄기: 푸른 빛 → 흰 심지, 곁가지. 사라지기 전에 두 번 튀며 모양이 바뀐다 */
  lightning(x0: number, y0: number, x1: number, y1: number, width = 1, tint?: number) {
    const g = this.scene.add.graphics().setDepth(9600).setBlendMode(Phaser.BlendModes.ADD);
    const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
    const px = -(y1 - y0);
    const py = x1 - x0;
    const len = Math.hypot(px, py) || 1;
    const draw = (k: number) => {
      g.clear();
      const pts = Array.from({ length: n + 1 }, (_, i) => {
        const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 11;
        return { x: x0 + ((x1 - x0) * i) / n + (px / len) * j, y: y0 + ((y1 - y0) * i) / n + (py / len) * j };
      });
      const line = (w: number, color: number, alpha: number) => {
        g.lineStyle(w * width * k, color, alpha).beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.strokePath();
      };
      line(6, tint ?? 0x3a5ad0, 0.4);
      line(3, tint ?? 0x7ab4ff, 0.8);
      if (!this.low) {
        g.lineStyle(width * k, tint ?? 0x9fd0ff, 0.8);
        for (let i = 1; i < n; i += 2) g.lineBetween(pts[i].x, pts[i].y, pts[i].x + (Math.random() - 0.5) * 22, pts[i].y + (Math.random() - 0.5) * 22);
      }
      line(1.2, 0xffffff, 1);
    };
    draw(1);
    if (!this.low) for (const [at, k] of [[55, 0.75], [110, 0.5]]) this.scene.time.delayedCall(at, () => g.active && draw(k));
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 240, ease: 'Cubic.easeIn', onComplete: () => g.destroy() });
  }

  // ---------------------------------------------------------------------------
  // 궁극기
  // ---------------------------------------------------------------------------

  /** 힘 모으기: 땅이 어두워지고 빛이 몰려든다 */
  ultCharge(x: number, y: number, color: number, ms: number, total: number) {
    const v = this.scene.cameras.main.worldView;
    const dim = this.scene.add.rectangle(v.centerX, v.centerY, v.width * 2.5, v.height * 2.5, 0x05040c, 1).setDepth(1.55).setAlpha(0);
    this.scene.tweens.add({ targets: dim, alpha: 0.62, duration: ms * 0.6, hold: total - ms * 0.6, yoyo: true, onComplete: () => dim.destroy() });
    const glow = this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.3).setAlpha(0.9).setDepth(9000);
    this.scene.tweens.add({ targets: glow, scale: 2.4, duration: ms, ease: 'Cubic.easeIn', onComplete: () => glow.destroy() });
    const n = this.n(26);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 40 + Math.random() * 50;
      const p = this.scene.add.image(x + Math.cos(a) * d, y + Math.sin(a) * d, 'px').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(1.8).setAlpha(0).setDepth(9001);
      this.scene.tweens.add({ targets: p, x, y, alpha: 1, scale: 0.5, duration: ms * 0.6, delay: Math.random() * ms * 0.35, ease: 'Cubic.easeIn', onComplete: () => p.destroy() });
    }
  }

  /** 궁극기 한 물결. spots = 맞는 적 자리 (모자라면 화면 안 아무 데나) */
  ultWave(w: WeaponType, x: number, y: number, spots: { x: number; y: number }[], i: number, last: boolean) {
    const v = this.scene.cameras.main.worldView;
    const count = this.low ? 3 : last ? 9 : 6;
    const at = Array.from({ length: count }, (_, k) => {
      const s = k < Math.min(spots.length, count - 2) ? spots[(k + i * 3) % spots.length] : null;
      return s ? { x: s.x, y: s.y } : { x: v.x + v.width * (0.06 + Math.random() * 0.88), y: v.y + v.height * (0.1 + Math.random() * 0.7) };
    });
    const cam = this.scene.cameras.main;
    if (!this.low || last) cam.shake(last ? 420 : 130, (last ? 0.014 : 0.005) * (this.low ? 0.5 : 1));
    if (w === 'axe') {
      this.groundHit(x, y, last ? 130 : 46 + i * 18, last ? 'fire' : 'earth', { crack: last ? 'fire' : 'earth', debris: 0x8a6a4a });
      for (const p of at) {
        this.crack(p.x, p.y, 40 + Math.random() * 30, 'fire', 1100);
        this.play('blast', last ? 'fire' : 'earth', p.x, p.y - 8, { size: last ? 62 : 44 });
        this.debris(p.x, p.y, 10, 0xb08a5a, 5);
      }
      return;
    }
    const sword = w === 'sword';
    for (const p of at) {
      // 비스듬히(유성) 또는 곧게(검) 떨어져 꽂힌다. 피해는 이미 들어갔으므로 아주 빠르게
      const dx = sword ? 0 : 46;
      const dy = sword ? -90 : -84;
      const obj = sword ? this.scene.add.image(p.x, p.y + dy, fxKey('blade', 'gold'), 0).setOrigin(0.5, 0.95).setScale(last ? 0.8 : 0.55) : this.orb(Math.random() < 0.5 ? 'violet' : 'fire', p.x + dx, p.y + dy, Math.atan2(-dy, -dx), last ? 52 : 38);
      obj.setDepth(9200);
      this.scene.tweens.add({
        targets: obj,
        x: p.x,
        y: p.y,
        duration: 90 + Math.random() * 70,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (sword) {
            this.play('impact', 'gold', p.x, p.y, { size: last ? 56 : 38 });
            this.play('shock', 'gold', p.x, p.y, { size: last ? 60 : 40, depth: 1.8 });
            this.scene.tweens.add({ targets: obj, alpha: 0, duration: 260, delay: 60, onComplete: () => obj.destroy() });
          } else {
            obj.destroy();
            this.play('blast', obj.texture.key.endsWith('fire') ? 'fire' : 'violet', p.x, p.y - 6, { size: last ? 74 : 50 });
            this.crack(p.x, p.y, 34, 'fire', 700);
          }
        },
      });
    }
    if (sword) this.play('spin', 'gold', x, y - 4, { size: last ? 190 : 80 + i * 14, rot: i * 1.3, flip: i % 2 === 1 });
    if (last) {
      this.flash(x, y, sword ? 0xffe9a0 : 0xc8a8ff, 1, 6);
      if (!this.low) {
        const white = this.scene.add.rectangle(v.centerX, v.centerY, v.width * 1.5, v.height * 1.5, sword ? 0xfff0c0 : 0xe8dcff, 0.38).setDepth(9700);
        this.scene.tweens.add({ targets: white, alpha: 0, duration: 260, onComplete: () => white.destroy() });
      }
    }
  }

  /** 타격: 맞은 방향으로 불꽃이 튄다. 치명타는 더 크게 + 번쩍 */
  hit(x: number, y: number, angle: number, crit: boolean, heavy: boolean) {
    const pal = this.hitPal;
    const deg = Phaser.Math.RadToDeg(angle);
    this.spark.setEmitterAngle({ min: deg - 45, max: deg + 45 });
    this.spark.setParticleTint(crit ? 0xffe066 : 0xfff4d8);
    this.spark.explode(this.n(crit ? 12 : heavy ? 9 : 5), x, y);
    this.play('impact', crit ? 'gold' : pal, x, y, { size: crit ? 40 : heavy ? 30 : 21, rot: angle + (Math.random() - 0.5) * 0.8 });
    if (crit || heavy) this.flash(x, y, crit ? 0xffd040 : 0xffffff, crit ? 0.75 : 0.4);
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
