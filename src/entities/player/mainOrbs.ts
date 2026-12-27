/**
 * 눈에 보이는 룬 (v1.3 R2): 몸을 도는 구슬(위성), 바닥에 남는 장판, 충전 빛, 수호 고리.
 * 덤으로 나가는 것은 묵직한 한 방으로 치지 않는다.
 */
import type Phaser from 'phaser';
import { fxOf } from '../../fx/fx';
import { currentMainFx } from '../../state/game';
import { RESO_FX } from '../../data/runeBonds';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { CHARGE, FIELD, ORBS, WARD } from '../../systems/mainRunes';
import { fly, spec, stain, TINT, tintOf, tooMany, type Cast } from './mainCast';

/** 장판의 색 (속성 룬이 없을 때) */
const PLAIN = 0xf0d890;
const GUARD = 0x8fd0ff;

/** 몸에 붙어 다니는 그림들. 룬을 빼면 사라진다 */
export class RuneAura {
  private orbs: Phaser.GameObjects.Sprite[] = [];
  private readonly ring: Phaser.GameObjects.Arc;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly halo: Phaser.GameObjects.Ellipse;
  /** 구슬이 다시 생기는 시각 */
  backAt = 0;
  private wasCharged = true;

  constructor(private readonly pl: Player) {
    this.ring = pl.scene.add.circle(pl.x, pl.y, 12).setStrokeStyle(2, GUARD, 0.95).setFillStyle(GUARD, 0.14).setVisible(false);
    this.glow = pl.scene.add.image(pl.x, pl.y, 'glow').setBlendMode('ADD').setTint(0xffd060).setVisible(false);
    this.halo = pl.scene.add.ellipse(pl.x, pl.y, 24, 13).setStrokeStyle(2, 0xffd060, 1).setFillStyle(0xffd060, 0.25).setVisible(false);
  }

  update(time: number) {
    const { pl } = this;
    const rx = currentMainFx();
    const on = !pl.dead && pl.active;
    // 위성
    const want = on && rx.orbs > 0 ? ORBS.count : 0;
    while (this.orbs.length > want) this.orbs.pop()!.destroy();
    while (this.orbs.length < want) this.orbs.push(fxOf(pl.scene).orb('arcane', pl.x, pl.y, 0, 13));
    const back = Math.min(1, Math.max(0, (time - this.backAt) / 200));
    this.orbs.forEach((o, i) => {
      const { x, y } = this.spot(i, time);
      // 꼬리가 도는 길을 따라오게, 뒤로 돌 때는 몸 뒤로
      const next = this.spot(i, time + 16);
      o.setPosition(x, y).setRotation(Math.atan2(next.y - y, next.x - x)).setDepth(y < pl.y - 6 ? pl.y - 0.2 : pl.y + 1).setAlpha(back);
      if (rx.tint) o.setTint(TINT[rx.tint]);
      else o.clearTint();
    });
    // 수호
    const left = Math.max(pl.runeGuardUntil, pl.ultGuardUntil) - time;
    this.ring.setVisible(on && left > 0);
    if (left > 0) this.ring.setPosition(pl.x, pl.y - 5).setDepth(pl.y + 0.8).setAlpha(left < 500 ? 0.4 + 0.6 * Math.abs(Math.sin(time * 0.03)) : 1);
    // 충전: 다 차는 순간 번쩍, 그 뒤로 은은하게
    const full = on && rx.charge > 0 && pl.charged(time);
    if (full && !this.wasCharged) fxOf(pl.scene).flash(pl.x, pl.y - 5, 0xffd060, 0.7, 1.4);
    this.wasCharged = full;
    this.glow.setVisible(full);
    this.halo.setVisible(full);
    if (full) this.halo.setPosition(pl.x, pl.y + 1).setDepth(1.7).setScale(1 + 0.08 * Math.sin(time * 0.008));
    if (full) this.glow.setPosition(pl.x, pl.y - 5).setDepth(pl.y - 0.1).setScale(0.6 + 0.06 * Math.sin(time * 0.008)).setAlpha(0.9);
  }

  spot(i: number, time: number) {
    const a = time * 0.004 + (Math.PI * 2 * i) / ORBS.count;
    return { x: this.pl.x + Math.cos(a) * 17, y: this.pl.y - 6 + Math.sin(a) * 9 };
  }

  destroy() {
    for (const o of this.orbs) o.destroy();
    this.orbs = [];
    this.ring.destroy();
    this.glow.destroy();
    this.halo.destroy();
  }
}

const extra = (pl: Player, c: Cast, k: number) => ({ ...spec(pl, c, 0.15), mult: c.mult * k, heavy: false, finisher: false, forceCrit: false });

/** 위성의 룬: 돌던 구슬 셋이 가까운 적에게 하나씩 (모자라면 겹쳐서) */
export function launchOrbs(pl: Player, c: Cast) {
  const foes = pl.arena.enemiesNear(pl.x, pl.y, ORBS.range).filter((e) => !e.untargetable);
  if (!foes.length) return;
  const fx = fxOf(pl.scene);
  const now = pl.scene.time.now;
  pl.runeAura.backAt = now + ORBS.backMs;
  for (let i = 0; i < ORBS.count; i++) {
    if (tooMany()) return;
    const e: Enemy = foes[i % foes.length];
    const { x, y } = pl.runeAura.spot(i, now);
    const img = fx.orb('arcane', x, y, 0, 16);
    if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
    const ang = () => (img.rotation = Math.atan2(e.y - 4 - img.y, e.x - img.x));
    let hit = false;
    let px = x;
    let py = y;
    fly(pl, img, ang, ORBS.speed, ORBS.range * 1.6, () => {
      if (!e.active || !e.alive) return true;
      // 느린 화면에서 한 번에 지나쳐도 맞게, 지나온 길로 잰다
      const dx = img.x - px;
      const dy = img.y - py;
      const k = Math.min(1, Math.max(0, ((e.x - px) * dx + (e.y - 4 - py) * dy) / (dx * dx + dy * dy || 1)));
      hit = Math.hypot(e.x - px - dx * k, e.y - 4 - py - dy * k) < e.radius + 6;
      px = img.x;
      py = img.y;
      return hit;
    }, () => {
      if (!hit) return;
      pl.arena.playerBlast(e.x, e.y, 99, extra(pl, c, c.rx.orbs), e);
      fx.play('impact', 'arcane', e.x, e.y - 4, { size: 24, tint: tintOf(c) });
      if (c.rx.reso === 'thunder') {
        const t = RESO_FX.thunder;
        fx.lightning(e.x, e.y - 42, e.x, e.y - 4, 0.7, TINT.shock);
        pl.arena.playerBlast(e.x, e.y, t.radius, { mult: c.mult * c.rx.orbs * t.mult, heavy: false, knock: 0, proc: false });
      }
    });
  }
}

interface Patch { img: Phaser.GameObjects.Ellipse; timer: Phaser.Time.TimerEvent; c: Cast; x: number; y: number; r: number; /** 들불로 번진 것 */ small: boolean }
let patches: Patch[] = [];
const wipe = (p: Patch) => {
  p.timer.remove();
  patches = patches.filter((o) => o !== p);
  if (p.img.active) p.img.scene.tweens.add({ targets: p.img, alpha: 0, duration: 180, onComplete: () => p.img.destroy() });
};

/** 장판의 룬: 묵직한 한 방 자리에 2초 동안. 동시에 둘까지라 셋째를 깔면 가장 오래된 것이 사라진다 */
export function layField(pl: Player, c: Cast, x: number, y: number, small = false) {
  const { scene } = pl;
  // 지도를 옮기며 함께 사라진 것은 센 것에서 뺀다
  patches = patches.filter((p) => p.img.active && p.img.scene === scene);
  // 들불로 번진 것은 따로 둘까지
  const same = patches.filter((p) => p.small === small);
  if (same.length >= FIELD.max) wipe(same[0]);
  const r = FIELD.radius * c.rx.range * (small ? RESO_FX.wildfire.size : 1);
  const ticks = small ? RESO_FX.wildfire.ticks : FIELD.ticks;
  const color = tintOf(c) ?? PLAIN;
  const img = scene.add.ellipse(x, y, r, r * 0.6, color, 0.3).setStrokeStyle(1.5, color, 0.85).setDepth(1.65);
  scene.tweens.add({ targets: img, width: r * 2, height: r * 1.5, duration: 140, ease: 'Cubic.easeOut' });
  let n = 0;
  const patch: Patch = {
    img,
    c,
    x,
    y,
    r,
    small,
    timer: scene.time.addEvent({
      delay: FIELD.tickMs,
      repeat: ticks - 1,
      callback: () => {
        if (pl.dead || !pl.active) return wipe(patch);
        pl.arena.playerBlast(x, y, r, { mult: c.mult * c.rx.field, heavy: false, knock: 0, proc: false, far: c.rx.far, onHit: (e) => stain(pl, c, e) });
        fxOf(scene).play('shock', 'arcane', x, y, { size: r * 2, depth: 1.7, tint: color, alpha: 0.55 });
        if (++n >= ticks) wipe(patch);
      },
    }),
  };
  patches.push(patch);
}

const on = (p: Patch, x: number, y: number) => p.img.active && Math.hypot(x - p.x, y - p.y) <= p.r + 5;

/** 들불: 장판 위에서 적이 죽으면 작은 장판 하나 (번진 것에서 또 번지지는 않는다) */
export function spreadField(pl: Player, x: number, y: number) {
  const from = patches.find((p) => !p.small && p.img.scene === pl.scene && on(p, x, y));
  if (from) layField(pl, from.c, x, y, true);
}

/** 내 장판 위에 서 있나 (전설 장판) */
export const onField = (pl: Player) => patches.some((p) => p.img.scene === pl.scene && on(p, pl.x, pl.y));

/** 수호의 룬 */
export function raiseGuard(pl: Player, cut: number) {
  const now = pl.scene.time.now;
  if (now < pl.runeGuardReadyAt) return;
  pl.runeGuardReadyAt = now + WARD.everyMs;
  pl.runeGuardUntil = now + WARD.ms;
  pl.runeGuardCut = cut;
  fxOf(pl.scene).play('shock', 'ice', pl.x, pl.y, { size: 40, depth: 1.8, tint: GUARD });
}

/** 충전의 룬: 이만큼 공격을 쉬었나 */
export const restedEnough = (time: number, nextAttackAt: number) => time - nextAttackAt >= CHARGE.restMs;
