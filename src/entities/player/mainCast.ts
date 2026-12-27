/**
 * 주력 기술의 공통 부품: 한 번 쓰기(Cast), 룬이 붙는 자리, 날아가는 것.
 */
import type Phaser from 'phaser';
import { MAINS, type MainBeat, type MainId } from '../../data/mains';
import { POWER_FX } from '../../data/powers';
import type { FxPal } from '../../fx/art';
import { fxOf } from '../../fx/fx';
import { build, stats } from '../../state/game';
import type { MainRuneFx, Tint } from '../../systems/mainRunes';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { magnet, quake } from './attack';
import { LEGEND_FX, RESO_FX } from '../../data/runeBonds';
import { bogSpread, icicles, jolt, thawBurst } from './mainBonds';
import { launchOrbs, layField, raiseGuard } from './mainOrbs';

export interface Cast {
  time: number;
  beat: MainBeat;
  /** 몇 번째 박자인가 (0부터) */
  at: number;
  heavy: boolean;
  /** 특성까지 셈한 배율 (여러 번 맞히는 기술은 나눠 쓴다) */
  mult: number;
  crit: boolean;
  /** 다음 공격까지 (공격 속도 반영) */
  ms: number;
  target: Enemy | null;
  id: MainId;
  /** 끼운 룬의 효과 */
  rx: MainRuneFx;
  /** 이번에 맞힌 적 */
  hit: Set<Enemy>;
  /** 맞힌 적이 있나 · 묵직한 한 방의 덤을 냈나 */
  touched: boolean;
  done: boolean;
  /** 무지개 고리: 이번에 묻힐 상태 */
  prism?: 'burn' | 'chill' | 'shock';
  /** 충전한 한 방인가 */
  full?: boolean;
}

/** 속성 룬의 색 (흰빛 효과 그림에 물들인다) */
export const TINT: Record<Tint, number> = { ember: 0xff9a50, frost: 0x8adcff, shock: 0xb8a0ff, venom: 0x8ee05a, bleed: 0xff6070 };
export const tintOf = (c: Cast) => (c.rx.tint ? TINT[c.rx.tint] : undefined);
/** 물들일 때는 흰빛 그림을 쓴다 */
export const palOf = (c: Cast, pal: FxPal): FxPal => (c.rx.tint ? 'steel' : pal);

/** 룬 수치 */
export const RUNE_FX = { bounceRange: 80, afterMs: 320, afterRadius: 26, multiAngle: 0.3, burnMs: 3000, slowMs: 1200, freezeMs: 700, freezeEvery: 4000, shockMs: 3000, venomMs: 4000, venomStacks: 5, maxFlying: 24 };
const frozenAt = new WeakMap<Enemy, number>();
/** 날아가는 중인 것 (지도를 옮기면 함께 사라지므로 살아 있는 것만 센다) */
const flyingNow = new Set<Phaser.GameObjects.Sprite>();
export const tooMany = () => {
  for (const s of flyingNow) if (!s.active) flyingNow.delete(s);
  return flyingNow.size >= RUNE_FX.maxFlying;
};

/** 속성 룬: 맞은 적에게 묻힌다 */
export function stain(pl: Player, c: Cast, e: Enemy) {
  const v = c.rx.tintValue;
  if (!e.alive) return;
  if (c.prism) {
    const f = POWER_FX.prism;
    if (c.prism === 'burn') pl.arena.techDot(e, 'fire', f.burnPerSec, f.burnMs);
    else if (c.prism === 'chill') e.slow(f.slow, f.slowMs);
    else pl.arena.shock(e, f.shock, f.shockMs);
  }
  if (!c.rx.tint) return;
  if (c.rx.tint === 'ember') pl.arena.techDot(e, 'fire', v, RUNE_FX.burnMs);
  else if (c.rx.tint === 'bleed') pl.arena.techDot(e, 'bleed', v, RUNE_FX.burnMs);
  else if (c.rx.tint === 'shock') {
    pl.arena.shock(e, v, RUNE_FX.shockMs);
    if (c.rx.legend === 'shock') jolt(pl, e);
  }
  else if (c.rx.tint === 'venom') {
    // 다 쌓였을 때 이 기술이 초당 주는 피해의 v 배가 되게 (공격 속도 · 치명타까지)
    const d = MAINS[c.id];
    const total = d.beats.reduce((s, b) => s + b.mult, 0);
    const time = (d.beats.reduce((s, b) => s + b.interval, 0) * (c.ms / c.beat.interval)) / 1000;
    const st = stats();
    const per = ((total / time) * c.rx.dmg * v * (1 + st.crit * (st.critDmg - 1))) / RUNE_FX.venomStacks;
    const give = (t: Enemy) => pl.arena.stackPoison(t, per, RUNE_FX.venomStacks, RUNE_FX.venomMs);
    if (give(e) >= RUNE_FX.venomStacks && c.rx.reso === 'bog') bogSpread(pl, e, give);
  } else {
    e.slow(v, RUNE_FX.slowMs);
    if (c.heavy && c.time - (frozenAt.get(e) ?? -1e9) > RUNE_FX.freezeEvery) {
      frozenAt.set(e, c.time);
      e.stun(RUNE_FX.freezeMs);
      if (c.rx.legend === 'frost') thawBurst(pl, e, RUNE_FX.freezeMs);
      fxOf(pl.scene).play('ice', 'ice', e.x, e.y - 5, { size: 26, depth: e.y + 3 });
    }
  }
}

/** 튕김의 룬: 맞힌 자리에서 아직 안 맞은 가까운 적에게. 전설 · 연쇄 방전은 한 번씩 더 */
function bounce(pl: Player, c: Cast, x: number, y: number, k = c.rx.bounce, nth = 1) {
  const next = pl.arena.enemiesNear(x, y, RUNE_FX.bounceRange).find((e) => !c.hit.has(e) && !e.untargetable);
  if (!next) return;
  const scene = pl.scene;
  const img = fxOf(scene).orb('arcane', x, y - 4, Math.atan2(next.y - y, next.x - x), 20);
  if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
  scene.tweens.add({
    targets: img,
    x: next.x,
    y: next.y - 4,
    duration: 60 + Math.hypot(next.x - x, next.y - y) * 2,
    onComplete: () => {
      img.destroy();
      if (pl.dead || !pl.active || !next.alive) return;
      const shocked = c.rx.reso === 'arc' && pl.arena.statesOf(next).includes('shock');
      pl.arena.playerBlast(next.x, next.y, 99, { ...spec(pl, c, 0.3), mult: c.mult * k, finisher: false, heavy: false }, next);
      const legend = c.rx.legend === 'bounce';
      if (legend && nth === 1) bounce(pl, c, next.x, next.y, k * LEGEND_FX.bounce.mult, 2);
      else if (shocked && nth === (legend ? 2 : 1)) bounce(pl, c, next.x, next.y, k * RESO_FX.arc.mult, 3);
    },
  });
}

/** 여진의 룬: 묵직한 한 방 자리가 한 번 더 */
function aftershock(pl: Player, c: Cast, x: number, y: number) {
  pl.scene.time.delayedCall(RUNE_FX.afterMs, () => {
    if (pl.dead || !pl.active) return;
    const r = RUNE_FX.afterRadius * c.rx.range;
    const now = pl.scene.time.now;
    const frozen = c.rx.reso === 'icicle' ? pl.arena.enemiesNear(x, y, r + 8).filter((e) => e.stunned && now - (frozenAt.get(e) ?? -1e9) < RUNE_FX.freezeMs + 100) : [];
    pl.arena.playerBlast(x, y, r, { mult: c.mult * c.rx.after, heavy: false, knock: c.rx.legend === 'after' ? LEGEND_FX.after.knock : 0.3, proc: false, onHit: (e) => stain(pl, c, e) });
    fxOf(pl.scene).groundHit(x, y, r, 'earth', { crack: 'earth' });
    if (frozen.length) icicles(pl, c, frozen);
  });
}

/** 맞은 뒤 함께 처리할 것: 마나 되찾기 · 룬 · 묵직한 한 방에 붙는 전설 효과. 여러 갈래여도 한 번만 */
export function landed(pl: Player, c: Cast, hits: number, x: number, y: number) {
  const first = hits > 0 && !c.touched;
  if (hits > 0) {
    pl.manaHit(false, c.heavy && first);
    c.touched = true;
  }
  if (first && c.heavy) {
    if (c.rx.rollMs) pl.cutRoll(c.rx.rollMs);
    if (c.rx.ultMs) pl.cutUlt(c.rx.ultMs);
    if (c.rx.ward) raiseGuard(pl, c.rx.ward);
  }
  if (first && c.rx.bounce > 0 && c.id !== 'chain') bounce(pl, c, x, y);
  if (c.done) return;
  c.done = true;
  if (c.heavy && c.rx.after > 0) aftershock(pl, c, x, y);
  if (c.heavy && c.rx.orbs > 0) launchOrbs(pl, c);
  if (c.heavy && c.rx.field > 0) layField(pl, c, x, y);
  if (!c.heavy) return;
  if (build().powers.has('magnet')) magnet(pl, x, y);
  if (build().powers.has('quake')) quake(pl, { x, y });
}

export const spec = (pl: Player, c: Cast, knock: number, hits = 1, extra?: (e: Enemy) => void) => ({
  mult: c.mult / hits,
  heavy: c.heavy,
  knock,
  finisher: c.heavy,
  forceCrit: c.crit,
  main: true,
  far: c.rx.far,
  rim: c.rx.legend === 'focus',
  defCut: c.heavy && c.rx.legend === 'might' ? LEGEND_FX.might.defCut : 0,
  push: c.heavy && c.rx.legend === 'sniper',
  onHit: (e: Enemy) => {
    c.hit.add(e);
    extra?.(e);
    stain(pl, c, e);
    if (c.full && c.rx.reso === 'wick') pl.arena.ripen(e);
  },
});

/** 갈래마다 나아갈 각도 */
export const angles = (c: Cast, a: number) => [0, -1, 1, -2, 2].slice(0, c.rx.count).map((i) => a + i * RUNE_FX.multiAngle);

/** 날아가는 것: step 이 true 를 돌려주거나 벽 · 사거리 끝에 닿으면 end */
export function fly(pl: Player, img: Phaser.GameObjects.Sprite, ang: number | (() => number), speed: number, range: number, step: () => boolean, end: () => void) {
  const scene = pl.scene;
  let gone = 0;
  const tick = (_t: number, delta: number) => {
    const lost = !img.active || pl.dead || !pl.active;
    if (!lost) {
      const d = (speed * delta) / 1000;
      const a = typeof ang === 'number' ? ang : ang();
      img.x += Math.cos(a) * d;
      img.y += Math.sin(a) * d;
      gone += d;
      if (!step() && gone < range && !pl.arena.solidAt(img.x, img.y + 4)) return;
    }
    scene.events.off('update', tick);
    flyingNow.delete(img);
    if (!lost) end();
    if (img.active) img.destroy();
  };
  flyingNow.add(img);
  scene.events.on('update', tick);
}

