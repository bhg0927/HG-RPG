/**
 * 주력 기술: 공격 버튼을 누르고 있으면 평타 대신 나가는 기술. Player.ts 에서 마나를 낸 뒤 부른다.
 * 기술의 무적 · 룬 · 메아리 같은 「특수 기술」 효과는 붙이지 않는다 (쉬지 않고 나가므로).
 */
import type Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { MAIN_FX, MAINS, type MainBeat, type MainId } from '../../data/mains';
import { fxKey, type FxPal } from '../../fx/art';
import { fxOf } from '../../fx/fx';
import { settings } from '../../input/controls';
import { build, skillFx, stats } from '../../state/game';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { beatMult, magnet, quake, swingVisual } from './attack';
import { mainRange, type MainRuneFx, type Tint } from '../../systems/mainRunes';
import { flyAxe } from './techs';

interface Cast {
  time: number;
  beat: MainBeat;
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
}

/** 속성 룬의 색 (흰빛 효과 그림에 물들인다) */
const TINT: Record<Tint, number> = { ember: 0xff9a50, frost: 0x8adcff, shock: 0xb8a0ff, venom: 0x8ee05a };
const tintOf = (c: Cast) => (c.rx.tint ? TINT[c.rx.tint] : undefined);
/** 물들일 때는 흰빛 그림을 쓴다 */
const palOf = (c: Cast, pal: FxPal): FxPal => (c.rx.tint ? 'steel' : pal);

/** 룬 수치 */
const RUNE_FX = { bounceRange: 80, afterMs: 320, afterRadius: 26, multiAngle: 0.3, burnMs: 3000, slowMs: 1200, freezeMs: 700, freezeEvery: 4000, shockMs: 3000, venomMs: 4000, venomStacks: 5, maxFlying: 24 };
const frozenAt = new WeakMap<Enemy, number>();
/** 날아가는 중인 것 (지도를 옮기면 함께 사라지므로 살아 있는 것만 센다) */
const flyingNow = new Set<Phaser.GameObjects.Sprite>();
const tooMany = () => {
  for (const s of flyingNow) if (!s.active) flyingNow.delete(s);
  return flyingNow.size >= RUNE_FX.maxFlying;
};

/** 속성 룬: 맞은 적에게 묻힌다 */
function stain(pl: Player, c: Cast, e: Enemy) {
  const v = c.rx.tintValue;
  if (!c.rx.tint || !e.alive) return;
  if (c.rx.tint === 'ember') pl.arena.techDot(e, 'fire', v, RUNE_FX.burnMs);
  else if (c.rx.tint === 'shock') pl.arena.shock(e, v, RUNE_FX.shockMs);
  else if (c.rx.tint === 'venom') {
    // 다 쌓였을 때 이 기술이 초당 주는 피해의 v 배가 되게 (공격 속도 · 치명타까지)
    const d = MAINS[c.id];
    const total = d.beats.reduce((s, b) => s + b.mult, 0);
    const time = (d.beats.reduce((s, b) => s + b.interval, 0) * (c.ms / c.beat.interval)) / 1000;
    const st = stats();
    pl.arena.stackPoison(e, ((total / time) * c.rx.dmg * v * (1 + st.crit * (st.critDmg - 1))) / RUNE_FX.venomStacks, RUNE_FX.venomStacks, RUNE_FX.venomMs);
  } else {
    e.slow(v, RUNE_FX.slowMs);
    if (c.heavy && c.time - (frozenAt.get(e) ?? -1e9) > RUNE_FX.freezeEvery) {
      frozenAt.set(e, c.time);
      e.stun(RUNE_FX.freezeMs);
      fxOf(pl.scene).play('ice', 'ice', e.x, e.y - 5, { size: 26, depth: e.y + 3 });
    }
  }
}

/** 튕김의 룬: 맞힌 자리에서 아직 안 맞은 가까운 적에게 */
function bounce(pl: Player, c: Cast, x: number, y: number) {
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
      if (!pl.dead && pl.active && next.alive) pl.arena.playerBlast(next.x, next.y, 99, { ...spec(pl, c, 0.3), mult: c.mult * c.rx.bounce, finisher: false, heavy: false }, next);
    },
  });
}

/** 여진의 룬: 묵직한 한 방 자리가 한 번 더 */
function aftershock(pl: Player, c: Cast, x: number, y: number) {
  pl.scene.time.delayedCall(RUNE_FX.afterMs, () => {
    if (pl.dead || !pl.active) return;
    const r = RUNE_FX.afterRadius * c.rx.range;
    pl.arena.playerBlast(x, y, r, { mult: c.mult * c.rx.after, heavy: false, knock: 0.3, proc: false, onHit: (e) => stain(pl, c, e) });
    fxOf(pl.scene).groundHit(x, y, r, 'earth', { crack: 'earth' });
  });
}

export function attackMain(pl: Player, time: number, id: MainId, target: Enemy | null, rx: MainRuneFx) {
  const def = MAINS[id];
  const beat = def.beats[pl.mainBeat % def.beats.length];
  if (target && id !== 'whirl') pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  const crit = pl.takeAmbush(time);
  const ms = beat.interval / (pl.aspd(time) * rx.speed);
  const c: Cast = { time, beat, heavy: beat.heavy, mult: beatMult(pl, time, beat, crit) * rx.dmg * (1 + skillFx().mainPct), crit, ms, target, id, rx, hit: new Set(), touched: false, done: false };
  pl.nextAttackAt = time + ms;
  pl.attackLockUntil = time + ms * 0.65;
  pl.lastAttackAt = time;
  pl.mainBeat = (pl.mainBeat + 1) % def.beats.length;
  CASTS[id](pl, c);
}

/** 맞은 뒤 함께 처리할 것: 마나 되찾기 · 룬 · 묵직한 한 방에 붙는 전설 효과. 여러 갈래여도 한 번만 */
function landed(pl: Player, c: Cast, hits: number, x: number, y: number) {
  const first = hits > 0 && !c.touched;
  if (hits > 0) {
    pl.manaHit(false, c.heavy && first);
    c.touched = true;
  }
  if (first && c.rx.bounce > 0 && c.id !== 'chain') bounce(pl, c, x, y);
  if (c.done) return;
  c.done = true;
  if (c.heavy && c.rx.after > 0) aftershock(pl, c, x, y);
  if (!c.heavy) return;
  if (build().powers.has('magnet')) magnet(pl, x, y);
  if (build().powers.has('quake')) quake(pl, { x, y });
}

const spec = (pl: Player, c: Cast, knock: number, hits = 1, extra?: (e: Enemy) => void) => ({
  mult: c.mult / hits,
  heavy: c.heavy,
  knock,
  finisher: c.heavy,
  forceCrit: c.crit,
  main: true,
  onHit: (e: Enemy) => {
    c.hit.add(e);
    extra?.(e);
    stain(pl, c, e);
  },
});

/** 갈래마다 나아갈 각도 */
const angles = (c: Cast, a: number) => (c.rx.count > 1 ? [a, a - RUNE_FX.multiAngle, a + RUNE_FX.multiAngle] : [a]);

const CASTS: Record<MainId, (pl: Player, c: Cast) => void> = { spin, lunge, wave, slam, whirl, throw: throwing, fireball, chain, frost };

/** 검 「회전 베기」 */
function spin(pl: Player, c: Cast) {
  const f = MAIN_FX.spin;
  const reach = (c.heavy ? f.heavyReach : f.reach) * c.rx.range;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(pl, c, 0.5) });
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 12, pl.y + Math.sin(pl.facing) * 12);
  pl.skin?.spin(Math.min(c.ms * 0.85, 340));
  const fxs = fxOf(pl.scene);
  fxs.play('spin', palOf(c, c.heavy ? 'gold' : 'steel'), pl.x, pl.y - 3, { tint: tintOf(c), size: reach * 2.15, rot: pl.facing + pl.mainBeat * 2, ms: Math.min(c.ms * 0.8, 300) });
  if (c.heavy) fxs.play('shock', 'gold', pl.x, pl.y, { size: reach * 2, depth: 1.8, alpha: 0.6 });
  sfx(c.heavy ? 'spin' : 'swing');
}

/** 검 「돌진 찌르기」: 적을 지나치지 않을 만큼만 파고든다 */
function lunge(pl: Player, c: Cast) {
  const f = MAIN_FX.lunge;
  const reach = (f.reach + (c.heavy ? 8 : 0)) * c.rx.range;
  const hits = pl.arena.playerStrike({ reach, halfAngle: f.halfAngle, angle: pl.facing, ...spec(pl, c, 0.5) });
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 20, pl.y + Math.sin(pl.facing) * 20);
  const gap = c.target ? Math.hypot(c.target.x - pl.x, c.target.y - pl.y) - c.target.radius - 10 : 8;
  const v = (Math.max(0, Math.min(f.dash, gap)) * 1000) / f.dashMs;
  pl.lungeVec = { x: Math.cos(pl.facing) * v, y: Math.sin(pl.facing) * v };
  pl.lungeUntil = c.time + f.dashMs;
  swingVisual(pl, { heavy: c.heavy, hit: hits > 0, reach: reach + 4, thrust: true, ms: c.ms * 0.85, pal: palOf(c, c.heavy ? 'gold' : 'steel'), tint: tintOf(c) });
  if (v > 120) pl.skin?.ghost(0xc8e2ff);
  sfx(c.heavy ? 'heavy' : 'swing');
}

/** 날아가는 것: step 이 true 를 돌려주거나 벽 · 사거리 끝에 닿으면 end */
function fly(pl: Player, img: Phaser.GameObjects.Sprite, ang: number, speed: number, range: number, step: () => boolean, end: () => void) {
  const scene = pl.scene;
  let gone = 0;
  const tick = (_t: number, delta: number) => {
    const lost = !img.active || pl.dead || !pl.active;
    if (!lost) {
      const d = (speed * delta) / 1000;
      img.x += Math.cos(ang) * d;
      img.y += Math.sin(ang) * d;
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

/** 검 「칼바람」 */
function wave(pl: Player, c: Cast) {
  const f = MAIN_FX.wave;
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  const pal = palOf(c, c.heavy ? 'gold' : 'steel');
  swingVisual(pl, { heavy: c.heavy, hit: false, reach: 20, ms: c.ms * 0.85, pal, tint: tintOf(c) });
  sfx(c.heavy ? 'heavy' : 'swing');
  const skip = new Set<Enemy>();
  for (const ang of angles(c, pl.facing)) {
    if (tooMany()) return;
    const img = pl.scene.add.sprite(pl.x + Math.cos(ang) * 8, pl.y - 4 + Math.sin(ang) * 8, fxKey('slash', pal), 1).setRotation(ang).setDepth(9000);
    img.setScale((r * 3) / img.frame.realWidth);
    if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
    let through = 0;
    const step = () => {
      const hits = pl.arena.playerBlast(img.x, img.y + 4, r, { ...spec(pl, c, 0.4), skip });
      if (hits > 0) landed(pl, c, hits, img.x, img.y + 4);
      through += hits;
      return through >= f.pierce + c.rx.pierce;
    };
    fly(pl, img, ang, f.speed, mainRange('wave', c.rx), step, () => fxOf(pl.scene).flash(img.x, img.y, tintOf(c) ?? 0xe8f0ff, 0.4, 0.8));
  }
}

/** 도끼 「대지 강타」: 휘두른 뒤 조금 있다가 떨어진다 */
function slam(pl: Player, c: Cast) {
  const f = MAIN_FX.slam;
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  const delay = Math.min(200, c.ms * 0.28);
  const { facing } = pl;
  const left = Math.cos(facing) < 0;
  const scene = pl.scene;
  pl.skin?.attack(Math.min(c.ms * 0.8, 420), pl.facing);
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.4).setRotation(-Math.PI / 2 + (left ? -0.6 : 0.6));
  scene.tweens.add({ targets: pl.sword, rotation: left ? Math.PI * 0.9 : Math.PI * 0.1, duration: delay, ease: 'Cubic.easeIn', onComplete: () => pl.sword.setVisible(false) });
  scene.time.delayedCall(delay, () => {
    if (pl.dead || !pl.active) return;
    const x = pl.x + Math.cos(facing) * 10;
    const y = pl.y + Math.sin(facing) * 10;
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0.6), stunMs: c.heavy ? f.stunMs : undefined });
    landed(pl, c, hits, x, y);
    fxOf(scene).groundHit(x, y, r, c.heavy ? 'fire' : 'earth', { crack: 'earth', debris: c.heavy ? 0x8a6a4a : undefined });
    if (c.rx.tint) fxOf(scene).play('shock', 'arcane', x, y, { size: r * 2.4, depth: 1.9, tint: TINT[c.rx.tint] });
    if (c.heavy) scene.cameras.main.shake(120, 0.007);
    sfx(c.heavy ? 'slam' : 'heavy');
  });
}

/** 도끼 「휩쓸기」: 멈추지 않고 돌면서 걷는다 */
function whirl(pl: Player, c: Cast) {
  const reach = (MAIN_FX.whirl.reach + (c.heavy ? 5 : 0)) * c.rx.range;
  // 한 박자가 끝나도 이어서 돌 수 있게 조금 넉넉히
  pl.whirlUntil = c.time + c.ms + 60;
  pl.attackLockUntil = 0;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(pl, c, 0.15) });
  landed(pl, c, hits, pl.x, pl.y);
  const scene = pl.scene;
  pl.skin?.spin(c.ms);
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.4);
  const from = pl.sword.rotation;
  scene.tweens.add({ targets: pl.sword, rotation: from + Math.PI * 2, duration: c.ms, onComplete: () => pl.sword.setVisible(false) });
  fxOf(scene).play('spin', palOf(c, c.heavy ? 'fire' : 'earth'), pl.x, pl.y - 3, { tint: tintOf(c), size: reach * 2.15, rot: pl.mainBeat * 1.9, ms: c.ms + 60, alpha: c.heavy ? 1 : 0.8 });
  if (c.heavy || pl.mainBeat % 2 === 0) sfx(c.heavy ? 'heavy' : 'swing');
  if (pl.mainBeat % 3 === 0) pl.dust(2);
}

/** 도끼 「투척 도끼」 */
function throwing(pl: Player, c: Cast) {
  const f = MAIN_FX.throw;
  pl.skin?.attack(Math.min(c.ms * 0.6, 260), pl.facing);
  // 갈래끼리는 같은 적을 갈 때 한 번 · 올 때 한 번만 맞힌다
  const count = new Map<Enemy, number>();
  const { facing } = pl;
  for (const ang of angles(c, facing)) {
    pl.facing = ang;
    flyAxe(pl, mainRange('throw', c.rx), f.speed, (c.heavy ? 1.4 : 1) * Math.min(1.3, c.rx.range), (x, y, skip) => {
      for (const [e, n] of count) if (n >= MAINS.throw.hits) skip.add(e);
      const hits = pl.arena.playerBlast(x, y, (f.radius + (c.heavy ? 4 : 0)) * c.rx.range, {
        ...spec(pl, c, 0.3, MAINS.throw.hits, (e) => {
          count.set(e, (count.get(e) ?? 0) + 1);
        }),
        skip,
      });
      if (hits > 0) landed(pl, c, hits, x, y);
    }, { tint: tintOf(c), trail: ang === facing });
  }
  pl.facing = facing;
  sfx(c.heavy ? 'heavy' : 'swing');
}

/** 지팡이 들기 */
function raise(pl: Player, c: Cast) {
  pl.skin?.attack(Math.min(c.ms * 0.6, 260), pl.facing);
  pl.scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1).setRotation(pl.facing - 0.5);
  pl.scene.tweens.add({ targets: pl.sword, rotation: pl.facing, duration: 120, onComplete: () => pl.sword.setVisible(false) });
}

/** 지팡이 「화염구」. 관통의 룬: 닿은 적마다 터지며 지나간다 */
function fireball(pl: Player, c: Cast) {
  const f = MAIN_FX.fireball;
  const scene = pl.scene;
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  raise(pl, c);
  sfx('bolt');
  const skip = new Set<Enemy>();
  const tint = c.rx.tint === 'ember' ? undefined : tintOf(c);
  const boom = (x: number, y: number) => {
    // 불길 룬이 화상을 맡으면 기본 화상은 세기만 견준다 (둘 중 센 쪽)
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0.5, 1, (e) => void (e.alive && pl.arena.techDot(e, 'fire', f.burnPerSec, f.burnMs))), skip });
    landed(pl, c, hits, x, y);
    if (c.heavy && !tint && c.rx.count === 1) fxOf(scene).explode(x, y, r, 'fire', 0xffa040);
    else fxOf(scene).play('blast', tint ? 'arcane' : 'fire', x, y - 3, { size: r * 2.2, tint, alpha: c.rx.count > 1 ? 0.75 : 1 });
    if (c.heavy) sfx('blast');
  };
  for (const ang of angles(c, pl.facing)) {
    if (tooMany()) return;
    const img = fxOf(scene).orb(tint ? 'arcane' : 'fire', pl.x + Math.cos(ang) * 6, pl.y - 6 + Math.sin(ang) * 6, ang, c.heavy ? 44 : 30);
    if (tint) img.setTint(tint);
    let left = c.rx.pierce;
    const step = () => {
      if (!settings.lowFx && Math.random() < 0.5) {
        const p = scene.add.image(img.x, img.y, 'px').setTint(tint ?? 0xffb050).setDepth(8999);
        scene.tweens.add({ targets: p, alpha: 0, y: p.y - 4, duration: 200, onComplete: () => p.destroy() });
      }
      const near = pl.arena.enemiesNear(img.x, img.y + 4, 13).some((e) => !e.untargetable && !skip.has(e));
      if (!near) return false;
      if (left-- <= 0) return true;
      boom(img.x, img.y + 4);
      return false;
    };
    fly(pl, img, ang, f.speed, MAINS.fireball.range, step, () => boom(img.x, img.y + 4));
  }
}

/** 지팡이 「번개 사슬」 */
function chain(pl: Player, c: Cast) {
  const f = MAIN_FX.chain;
  const scene = pl.scene;
  raise(pl, c);
  sfx('bolt');
  const first = c.target && Math.hypot(c.target.x - pl.x, c.target.y - pl.y) <= MAINS.chain.range + c.target.radius ? c.target : null;
  if (!first) {
    // 닿는 적이 없으면 앞쪽 허공에 짧은 번개
    fxOf(scene).lightning(pl.x, pl.y - 8, pl.x + Math.cos(pl.facing) * 40, pl.y - 6 + Math.sin(pl.facing) * 40, 0.7);
    return;
  }
  const done = new Set<Enemy>();
  let px = pl.x;
  let py = pl.y - 8;
  const jump = (e: Enemy, left: number) => {
    if (pl.dead || !pl.active) return;
    done.add(e);
    const { x, y } = e;
    fxOf(scene).lightning(px, py, x, y - 4, c.heavy ? 1.2 : 0.8);
    // 튕김의 룬으로 더 튄 둘은 그만큼 약하다
    const base = c.heavy ? f.heavyJumps : f.jumps;
    const hits = pl.arena.playerBlast(x, y, 99, { ...spec(pl, c, 0.2), mult: c.mult * (done.size > base ? c.rx.bounce : 1) }, e);
    if (done.size === 1) landed(pl, c, hits, x, y);
    px = x;
    py = y - 4;
    if (left <= 1) return;
    const next = pl.arena.enemiesNear(x, y, f.range * c.rx.range).find((n) => !done.has(n) && !n.untargetable);
    if (next) scene.time.delayedCall(50, () => next.alive && jump(next, left - 1));
  };
  jump(first, (c.heavy ? f.heavyJumps : f.jumps) + (c.rx.bounce > 0 ? 2 : 0));
}

/** 지팡이 「서리 장판」 */
function frost(pl: Player, c: Cast) {
  const f = MAIN_FX.frost;
  const scene = pl.scene;
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  raise(pl, c);
  sfx('frost');
  const near = c.target && Math.hypot(c.target.x - pl.x, c.target.y - pl.y) <= MAINS.frost.range + c.target.radius ? c.target : null;
  const x = near ? near.x : pl.x + Math.cos(pl.facing) * 40;
  const y = near ? near.y : pl.y + Math.sin(pl.facing) * 40;
  const field = scene.add.image(x, y, 'frost').setDepth(1.7).setAlpha(0).setScale((r * 2) / 64 * 0.6);
  scene.tweens.add({ targets: field, alpha: 0.7, scale: (r * 2) / 64, duration: 140, ease: 'Back.easeOut' });
  let n = 0;
  const tick = () => {
    if (pl.dead || !pl.active) return;
    n++;
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0, f.ticks, (e) => e.slow(f.slow, f.slowMs)), heavy: c.heavy && n === 1 });
    if (n === 1) landed(pl, c, hits, x, y);
    else if (hits > 0) pl.manaHit(false, false);
    fxOf(scene).play('ice', 'ice', x, y - 5, { tint: tintOf(c), size: r * (n === 1 ? 1.9 : 1.5), depth: y + 3, alpha: n === 1 ? 1 : 0.7 });
  };
  tick();
  scene.time.addEvent({ delay: f.tickMs, repeat: f.ticks - 2, callback: tick });
  scene.tweens.add({ targets: field, alpha: 0, duration: 220, delay: f.tickMs * (f.ticks - 1) + 140, onComplete: () => field.destroy() });
}
