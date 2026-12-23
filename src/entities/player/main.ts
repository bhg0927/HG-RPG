/**
 * 주력 기술: 공격 버튼을 누르고 있으면 평타 대신 나가는 기술. Player.ts 에서 마나를 낸 뒤 부른다.
 * 기술의 무적 · 룬 · 메아리 같은 「특수 기술」 효과는 붙이지 않는다 (쉬지 않고 나가므로).
 */
import { sfx } from '../../audio/sfx';
import { EVO_FX } from '../../data/evos';
import { MAIN_FX, MAINS, type MainId } from '../../data/mains';
import { POWER_FX } from '../../data/powers';
import { fxKey } from '../../fx/art';
import { fxOf } from '../../fx/fx';
import { settings } from '../../input/controls';
import { build, skillFx } from '../../state/game';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { beatMult, swingVisual } from './attack';
import { mainRange, type MainRuneFx } from '../../systems/mainRunes';
import { angles, fly, landed, palOf, spec, TINT, tintOf, tooMany, type Cast } from './mainCast';
import { side, blades, comeBack, drink, flurry, lava, meteor, orbit, rumble, scatter, shade, smite, spike, storm } from './mainEvo';
import { breath, hunt, march, pulse, spit } from './mainSig';
import { flyAxe } from './techs';

export function attackMain(pl: Player, time: number, id: MainId, target: Enemy | null, rx: MainRuneFx) {
  const def = MAINS[id];
  const beat = def.beats[pl.mainBeat % def.beats.length];
  if (target && id !== 'whirl') pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  const crit = pl.takeAmbush(time);
  const ms = beat.interval / (pl.aspd(time) * rx.speed);
  const c: Cast = { time, beat, heavy: beat.heavy, mult: beatMult(pl, time, beat, crit) * rx.dmg * (1 + skillFx().mainPct) * momentum(pl, time), crit, ms, target, id, rx, hit: new Set(), touched: false, done: false };
  pl.nextAttackAt = time + ms;
  pl.attackLockUntil = time + ms * 0.65;
  pl.lastAttackAt = time;
  // 두 박자: 가벼운 공격을 절반만 하고 묵직한 한 방으로
  const n = def.beats.length;
  const at = pl.mainBeat % n;
  const has = build().powers;
  pl.mainBeat = has.has('twobeat') && at === (n >> 1) - 1 ? n - 1 : (at + 1) % n;
  pl.mainCasts++;
  if (has.has('prism')) c.prism = (['burn', 'chill', 'shock'] as const)[pl.mainCasts % 3];
  const { mult } = c; // 기술이 진화 배율을 곱하기 전
  CASTS[id](pl, c);
  if (has.has('stride')) {
    pl.attackLockUntil = 0;
    pl.whirlUntil = Math.max(pl.whirlUntil, time + ms + 60);
  }
  const twin = POWER_FX.twincast;
  if (has.has('twincast') && pl.mainCasts % twin.every === 0) {
    pl.scene.time.delayedCall(Math.min(twin.delayMs, ms * 0.5), () => {
      if (!pl.dead && pl.active) CASTS[id](pl, { ...c, time: pl.scene.time.now, heavy: false, crit: false, mult: mult * twin.mult, hit: new Set(), touched: false, done: true });
    });
  }
}

/** 몰아치기: 이어 쓸수록 세진다 */
function momentum(pl: Player, time: number): number {
  const f = POWER_FX.momentum;
  pl.mainRun = time - pl.mainRunAt > f.resetMs ? 0 : Math.min(f.max, pl.mainRun + 1);
  pl.mainRunAt = time;
  return build().powers.has('momentum') ? 1 + f.per * pl.mainRun : 1;
}

const CASTS: Record<MainId, (pl: Player, c: Cast) => void> = { spin, lunge, wave, slam, whirl, throw: throwing, fireball, chain, frost, mchief: march, mwolf: hunt, mgolem: pulse, mhydra: spit, mwyrm: breath };

/** 검 「회전 베기」 */
function spin(pl: Player, c: Cast) {
  const f = MAIN_FX.spin;
  const reach = (c.heavy ? f.heavyReach : f.reach) * c.rx.range;
  const blood = c.rx.evo === 'spin_blood' ? EVO_FX.spin_blood : null;
  if (blood) c.mult *= pl.arena.enemiesNear(pl.x, pl.y, reach + 6).length >= blood.pack ? blood.packDmg : blood.dmg;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(pl, c, blood ? blood.knock : 0.5) });
  if (blood) drink(pl, hits);
  if (c.heavy && c.rx.evo === 'spin_storm') storm(pl, c);
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 12, pl.y + Math.sin(pl.facing) * 12);
  pl.skin?.spin(Math.min(c.ms * 0.85, 340));
  const fxs = fxOf(pl.scene);
  fxs.play('spin', palOf(c, c.heavy ? 'gold' : 'steel'), pl.x, pl.y - 3, { tint: tintOf(c) ?? (blood ? 0xff8a8a : undefined), size: reach * 2.15, rot: pl.facing + pl.mainBeat * 2, ms: Math.min(c.ms * 0.8, 300) });
  if (c.heavy) fxs.play('shock', 'gold', pl.x, pl.y, { size: reach * 2, depth: 1.8, alpha: 0.6 });
  sfx(c.heavy ? 'spin' : 'swing');
}

/** 검 「돌진 찌르기」: 적을 지나치지 않을 만큼만 파고든다 */
function lunge(pl: Player, c: Cast) {
  const f = MAIN_FX.lunge;
  const reach = (f.reach + (c.heavy ? 8 : 0)) * c.rx.range;
  const hits = pl.arena.playerStrike({ reach, halfAngle: f.halfAngle, angle: pl.facing, ...spec(pl, c, 0.5) });
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 20, pl.y + Math.sin(pl.facing) * 20);
  if (c.heavy && c.rx.evo === 'lunge_flurry') flurry(pl, c, reach);
  if (c.rx.evo === 'lunge_shade') shade(pl, c);
  const gap = c.target ? Math.hypot(c.target.x - pl.x, c.target.y - pl.y) - c.target.radius - 10 : 8;
  const v = (Math.max(0, Math.min(f.dash, gap)) * 1000) / f.dashMs;
  pl.lungeVec = { x: Math.cos(pl.facing) * v, y: Math.sin(pl.facing) * v };
  pl.lungeUntil = c.time + f.dashMs;
  swingVisual(pl, { heavy: c.heavy, hit: hits > 0, reach: reach + 4, thrust: true, ms: c.ms * 0.85, pal: palOf(c, c.heavy ? 'gold' : 'steel'), tint: tintOf(c) });
  if (v > 120) pl.skin?.ghost(0xc8e2ff);
  sfx(c.heavy ? 'heavy' : 'swing');
}

/** 검 「칼바람」 */
function wave(pl: Player, c: Cast) {
  const f = MAIN_FX.wave;
  const wide = c.rx.evo === 'wave_crescent';
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range * (wide ? EVO_FX.wave_crescent.width : 1);
  if (wide) c.mult *= EVO_FX.wave_crescent.dmg;
  const pal = palOf(c, c.heavy ? 'gold' : 'steel');
  swingVisual(pl, { heavy: c.heavy, hit: false, reach: 20, ms: c.ms * 0.85, pal, tint: tintOf(c) });
  sfx(c.heavy ? 'heavy' : 'swing');
  const skip = new Set<Enemy>();
  const backSkip = new Set<Enemy>();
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
    fly(pl, img, ang, f.speed, mainRange('wave', c.rx), step, () => {
      fxOf(pl.scene).flash(img.x, img.y, tintOf(c) ?? 0xe8f0ff, 0.4, 0.8);
      if (c.rx.evo === 'wave_return') comeBack(pl, c, img.x, img.y, r, backSkip);
    });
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
    if (c.heavy && c.rx.evo === 'slam_quake') rumble(pl, c, facing);
    if (c.heavy && c.rx.evo === 'slam_lava') lava(pl, c, x, y, r);
    if (c.heavy) scene.cameras.main.shake(120, 0.007);
    sfx(c.heavy ? 'slam' : 'heavy');
  });
}

/** 도끼 「휩쓸기」: 멈추지 않고 돌면서 걷는다 */
function whirl(pl: Player, c: Cast) {
  const storming = c.rx.evo === 'whirl_typhoon' ? EVO_FX.whirl_typhoon : null;
  const reach = (MAIN_FX.whirl.reach + (c.heavy ? 5 : 0)) * c.rx.range * (storming?.range ?? 1);
  if (storming) c.mult *= storming.dmg;
  // 한 박자가 끝나도 이어서 돌 수 있게 조금 넉넉히
  pl.whirlUntil = c.time + c.ms + 60;
  pl.attackLockUntil = 0;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(pl, c, storming?.knock ?? 0.15) });
  landed(pl, c, hits, pl.x, pl.y);
  if (c.heavy && c.rx.evo === 'whirl_blades') blades(pl, c);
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
  const twin = c.rx.evo === 'throw_twin' ? EVO_FX.throw_twin : null;
  if (twin) c.mult *= twin.mult;
  const most = MAINS.throw.hits * (twin ? 2 : 1);
  for (const ang of angles(c, facing).flatMap((a) => (twin ? [a - twin.angle, a + twin.angle] : [a]))) {
    pl.facing = ang;
    flyAxe(pl, mainRange('throw', c.rx), f.speed, (c.heavy ? 1.4 : 1) * Math.min(1.3, c.rx.range) * (twin ? 1.15 : 1), (x, y, skip) => {
      for (const [e, n] of count) if (n >= most) skip.add(e);
      const hits = pl.arena.playerBlast(x, y, (f.radius + (c.heavy ? 4 : 0)) * c.rx.range * (twin?.radius ?? 1), {
        ...spec(pl, c, 0.3, MAINS.throw.hits, (e) => {
          if (!count.size && c.rx.evo === 'throw_orbit') orbit(pl, c, e);
          count.set(e, (count.get(e) ?? 0) + 1);
        }),
        skip,
      });
      if (hits > 0) landed(pl, c, hits, x, y);
    }, { tint: tintOf(c), trail: ang === facing || (!!twin && c.rx.count === 1) });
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
  const r0 = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  raise(pl, c);
  sfx('bolt');
  const skip = new Set<Enemy>();
  const tint = c.rx.tint === 'ember' ? undefined : tintOf(c);
  const falling = c.heavy && c.rx.evo === 'fireball_meteor' ? EVO_FX.fireball_meteor : null;
  if (falling) c.mult *= falling.mult;
  let sparks = c.rx.evo === 'fireball_scatter';
  const boom = (x: number, y: number, r = r0) => {
    // 불길 룬이 화상을 맡으면 기본 화상은 세기만 견준다 (둘 중 센 쪽)
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0.5, 1, (e) => void (e.alive && pl.arena.techDot(e, 'fire', f.burnPerSec, f.burnMs))), skip });
    landed(pl, c, hits, x, y);
    if (c.heavy && !tint && c.rx.count === 1) fxOf(scene).explode(x, y, r, 'fire', 0xffa040);
    else fxOf(scene).play('blast', tint ? 'arcane' : 'fire', x, y - 3, { size: r * 2.2, tint, alpha: c.rx.count > 1 ? 0.75 : 1 });
    if (c.heavy) sfx('blast');
    if (sparks && hits > 0) {
      sparks = false;
      scatter(pl, c, x, y);
    }
  };
  if (falling) {
    const far = c.target ? Math.min(MAINS.fireball.range, Math.hypot(c.target.x - pl.x, c.target.y - pl.y)) : 60;
    for (const ang of angles(c, pl.facing)) {
      const x = pl.x + Math.cos(ang) * far;
      const y = pl.y + Math.sin(ang) * far;
      meteor(pl, c, x, y, () => {
        boom(x, y, r0 * falling.radius);
        scene.cameras.main.shake(110, 0.005);
      });
    }
    return;
  }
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
    if (done.size === 1) {
      landed(pl, c, hits, x, y);
      if (c.heavy && c.rx.evo === 'chain_smite') smite(pl, c, x, y);
    }
    px = x;
    py = y - 4;
    if (left <= 1) return;
    const next = pl.arena.enemiesNear(x, y, f.range * c.rx.range).find((n) => !done.has(n) && !n.untargetable);
    if (next) scene.time.delayedCall(50, () => next.alive && jump(next, left - 1));
    else if (c.rx.evo === 'chain_overload' && e.alive) {
      scene.time.delayedCall(70, () => {
        if (pl.dead || !pl.active || !e.active || !e.alive) return;
        pl.arena.playerBlast(e.x, e.y, 99, side(pl, c, EVO_FX.chain_overload.mult * (left - 1)), e);
        for (let i = 0; i < Math.min(3, left - 1); i++) fxOf(scene).lightning(e.x + (i - 1) * 14, e.y - 34, e.x, e.y - 4, 0.7);
      });
    }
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
  const ticks = c.rx.evo === 'frost_blizzard' ? EVO_FX.frost_blizzard.ticks : f.ticks;
  if (ticks > f.ticks) c.mult *= EVO_FX.frost_blizzard.dmg;
  let n = 0;
  const tick = () => {
    if (pl.dead || !pl.active) return;
    n++;
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0, f.ticks, (e) => e.slow(f.slow, f.slowMs)), heavy: c.heavy && n === 1 });
    if (n === 1) landed(pl, c, hits, x, y);
    else if (hits > 0) pl.manaHit(false, false);
    fxOf(scene).play('ice', 'ice', x, y - 5, { tint: tintOf(c), size: r * (n === 1 ? 1.9 : 1.5), depth: y + 3, alpha: n === 1 ? 1 : 0.7 });
    if (n === ticks && c.heavy && c.rx.evo === 'frost_spike') spike(pl, c, x, y, r);
  };
  tick();
  scene.time.addEvent({ delay: f.tickMs, repeat: ticks - 2, callback: tick });
  scene.tweens.add({ targets: field, alpha: 0, duration: 220, delay: f.tickMs * (ticks - 1) + 140, onComplete: () => field.destroy() });
}
