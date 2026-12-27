/**
 * 주력 기술: 공격 버튼을 누르고 있으면 평타 대신 나가는 기술. Player.ts 에서 마나를 낸 뒤 부른다.
 * 무적 · 궁극기 룬 · 메아리 같은 궁극기 효과는 붙이지 않는다 (쉬지 않고 나가므로).
 */
import { sfx } from '../../audio/sfx';
import { EVO_FX } from '../../data/evos';
import { MAIN_FX, MAINS, type MainId } from '../../data/mains';
import { POWER_FX } from '../../data/powers';
import { LEGEND_FX, RESO_FX } from '../../data/runeBonds';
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
import { flyAxe } from './aim';
import { pinLast } from './mainBonds';
import { aimStaff, recoil, soon, staffTip, swingDir, wield } from './mainLook';

export function attackMain(pl: Player, time: number, id: MainId, target: Enemy | null, rx: MainRuneFx) {
  const def = MAINS[id];
  // 충전의 룬: 쉬었다 치면 바로 묵직한 한 방
  const full = rx.charge > 0 && pl.charged(time);
  if (full) pl.mainBeat = def.beats.findIndex((b) => b.heavy);
  const beat = def.beats[pl.mainBeat % def.beats.length];
  if (full) pl.rollCharged = false;
  // 묵직한 한 방의 범위: 전설 확장 · 마력
  if (beat.heavy) {
    const big = rx.heavyRange * (rx.legend === 'mana' && pl.manaFull ? LEGEND_FX.mana.range : 1);
    if (big !== 1) rx = { ...rx, range: rx.range * big };
    pl.manaFull = false;
  }
  if (target && id !== 'whirl') pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  const crit = pl.takeAmbush(time);
  const ms = beat.interval / (pl.aspd(time) * rx.speed);
  const c: Cast = { time, beat, at: pl.mainBeat % def.beats.length, heavy: beat.heavy, mult: beatMult(pl, time, beat, crit) * rx.dmg * (full ? 1 + rx.charge : 1) * (1 + skillFx().mainPct) * momentum(pl, time) * (pl.oathCast ? RESO_FX.oath.mult : 1), full, crit, ms, target, id, rx, hit: new Set(), touched: false, done: false };
  pl.nextAttackAt = time + ms;
  pl.attackLockUntil = time + ms * 0.65;
  pl.lastAttackAt = time;
  // 두 박자: 가벼운 공격을 절반만 하고 묵직한 한 방으로
  const n = def.beats.length;
  const { at } = c;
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

/** 검 「회전 베기」: 오른돌기 → 왼돌기 → 뛰어올라 두 바퀴 돌고 땅을 울리며 내려선다 */
function spin(pl: Player, c: Cast) {
  const f = MAIN_FX.spin;
  const reach = (c.heavy ? f.heavyReach : f.reach) * c.rx.range;
  const blood = c.rx.evo === 'spin_blood' ? EVO_FX.spin_blood : null;
  if (blood) c.mult *= pl.arena.enemiesNear(pl.x, pl.y, reach + 6).length >= blood.pack ? blood.packDmg : blood.dmg;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(pl, c, blood ? blood.knock : 0.5) });
  if (blood) drink(pl, hits);
  if (c.heavy && c.rx.evo === 'spin_storm') storm(pl, c);
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 12, pl.y + Math.sin(pl.facing) * 12);
  const fxs = fxOf(pl.scene);
  const tint = tintOf(c) ?? (blood ? 0xff8a8a : undefined);
  const cw = swingDir(c) > 0;
  const ms = Math.min(c.ms * 0.75, c.heavy ? 340 : 250);
  const ring = (k: number, o: { pal: 'steel' | 'gold'; cw: boolean; alpha?: number; rot: number; ms: number }) =>
    fxs.play('spin', palOf(c, o.pal), pl.x, pl.y - 3, { tint, size: reach * 2.15 * k, rot: o.rot, flip: !o.cw, ms: o.ms, alpha: o.alpha, follow: pl });
  pl.skin?.spin(ms, { cw, turns: c.heavy ? 2 : 1 });
  // 칼끝이 표적 쪽을 지나며 시작한다
  const start = pl.facing + (cw ? -0.5 : 0.5);
  if (!c.heavy) {
    ring(1, { pal: 'steel', cw, rot: start, ms });
    ring(0.72, { pal: 'steel', cw, rot: start - (cw ? 0.5 : -0.5), ms: ms * 0.85, alpha: 0.45 });
    pl.dust(2);
    sfx('swing');
    return;
  }
  pl.skin?.hop(11, ms);
  ring(1, { pal: 'gold', cw, rot: start, ms });
  soon(pl, ms * 0.3, () => ring(0.78, { pal: 'steel', cw, rot: start + Math.PI, ms: ms * 0.8, alpha: 0.85 }));
  soon(pl, ms, () => {
    fxs.play('shock', 'gold', pl.x, pl.y, { size: reach * 2, depth: 1.8, alpha: 0.8, tint });
    fxs.crack(pl.x, pl.y, reach * 1.1, 'earth', 450);
    pl.dust(8);
  });
  sfx('spin');
}

/** 검 「돌진 찌르기」: 위아래로 번갈아 찌르고, 마지막은 몸을 당겼다가 길게 꿰뚫는다. 적을 지나치지 않을 만큼만 파고든다 */
function lunge(pl: Player, c: Cast) {
  const f = MAIN_FX.lunge;
  const reach = (f.reach + (c.heavy ? 8 : 0)) * c.rx.range;
  const fxs = fxOf(pl.scene);
  const pal = palOf(c, c.heavy ? 'gold' : 'steel');
  const tint = tintOf(c);
  const wait = c.heavy ? Math.min(90, c.ms * 0.15) : 0;
  const { facing } = pl;
  const ux = Math.cos(facing);
  const uy = Math.sin(facing);
  const dir = swingDir(c);
  pl.skin?.attack(wait + Math.min(c.ms * 0.6, 260), facing, { hitAt: wait, cw: dir > 0 });
  if (wait > 0) {
    recoil(pl, 8, wait * 1.4);
    fxs.charge(() => ({ x: pl.x - ux * 6, y: pl.y - 6 - uy * 4 }), tint ?? 0xffe9a0, wait, 1.1);
  }
  soon(pl, wait, () => {
    pl.facing = facing;
    const x0 = pl.x;
    const y0 = pl.y - 4;
    const hits = pl.arena.playerStrike({ reach, halfAngle: f.halfAngle, angle: facing, ...spec(pl, c, 0.5) });
    landed(pl, c, hits, pl.x + ux * 20, pl.y + uy * 20);
    if (c.heavy && c.rx.evo === 'lunge_flurry') flurry(pl, c, reach);
    if (c.rx.evo === 'lunge_shade') shade(pl, c);
    const gap = c.target ? Math.hypot(c.target.x - pl.x, c.target.y - pl.y) - c.target.radius - 10 : 8;
    const v = (Math.max(0, Math.min(f.dash, gap)) * 1000) / f.dashMs;
    pl.lungeVec = { x: ux * v, y: uy * v };
    pl.lungeUntil = pl.scene.time.now + f.dashMs;
    const side = c.heavy ? 0 : dir * 4;
    const stab = (k: number, o: { pal?: typeof pal; off?: number; ms?: number; alpha?: number } = {}) =>
      fxs.play('thrust', o.pal ?? pal, x0 + ux * reach * 0.62 - uy * (o.off ?? side), y0 + uy * reach * 0.62 + ux * (o.off ?? side), { size: reach * k, rot: facing - (c.heavy ? 0 : dir * 0.09), ms: o.ms ?? 200, alpha: o.alpha, tint, depth: 9040 });
    stab(c.heavy ? 1.55 : 1.3);
    // 파고든 자리에 잔상이 남는다
    for (const at of c.heavy ? [0, 35, 70, 105] : v > 120 ? [0, 45] : []) soon(pl, at, () => pl.skin?.ghost(tint ?? (c.heavy ? 0xffe2a0 : 0xc8e2ff)));
    pl.dust(c.heavy ? 6 : 2);
    if (c.heavy) {
      stab(1.2, { pal: 'steel', off: 6, ms: 160, alpha: 0.7 });
      stab(1.2, { pal: 'steel', off: -6, ms: 160, alpha: 0.7 });
      const tx = x0 + ux * reach;
      const ty = y0 + uy * reach;
      fxs.play('impact', pal, tx, ty, { size: 46, rot: facing, tint });
      fxs.play('shock', 'gold', x0, y0 + 5, { size: 44, depth: 1.8, alpha: 0.7, tint });
    }
    sfx(c.heavy ? 'heavy' : 'thrust');
  });
}

/** 검 「칼바람」: 비스듬한 칼바람을 좌우로 한 번씩, 마지막은 두 겹으로 큰 초승달 */
function wave(pl: Player, c: Cast) {
  const f = MAIN_FX.wave;
  const wide = c.rx.evo === 'wave_crescent';
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range * (wide ? EVO_FX.wave_crescent.width : 1);
  if (wide) c.mult *= EVO_FX.wave_crescent.dmg;
  const pal = palOf(c, c.heavy ? 'gold' : 'steel');
  const fxs = fxOf(pl.scene);
  const dir = swingDir(c);
  pl.swingFlip = dir < 0;
  swingVisual(pl, { heavy: c.heavy, hit: false, reach: c.heavy ? 26 : 20, ms: c.ms * 0.85, pal, tint: tintOf(c) });
  recoil(pl, c.heavy ? -7 : -3, 170);
  if (c.heavy) {
    pl.dust(6);
    fxs.play('shock', 'gold', pl.x, pl.y, { size: 48, depth: 1.8, alpha: 0.7, tint: tintOf(c) });
  }
  sfx('gust');
  if (c.heavy) sfx('heavy');
  const skip = new Set<Enemy>();
  const backSkip = new Set<Enemy>();
  for (const ang of angles(c, pl.facing)) {
    if (tooMany()) return;
    const img = pl.scene.add.sprite(pl.x + Math.cos(ang) * 8, pl.y - 4 + Math.sin(ang) * 8, fxKey('crescent', pal)).setDepth(9000).play(fxKey('crescent', pal));
    // 비스듬히 눕힌 칼날 (판정은 그대로 동그라미)
    const tilt = c.heavy ? 0 : dir * 0.45;
    img.setRotation(ang + tilt).setScale((r * 3) / img.frame.realHeight);
    if (!c.heavy) img.scaleX *= 0.85;
    if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
    const size = img.scaleY;
    img.scaleY = size * 0.5;
    pl.scene.tweens.add({ targets: img, scaleY: size, duration: 90, ease: 'Back.easeOut' });
    let through = 0;
    let traceAt = 0;
    const step = () => {
      const now = pl.scene.time.now;
      if (now > traceAt) {
        traceAt = now + (c.heavy ? 38 : 55);
        fxs.trace(img, c.heavy ? 0.5 : 0.35, 170, 0.7);
      }
      const hits = pl.arena.playerBlast(img.x, img.y + 4, r, { ...spec(pl, c, 0.4), skip });
      if (hits > 0) landed(pl, c, hits, img.x, img.y + 4);
      through += hits;
      return through >= f.pierce + c.rx.pierce;
    };
    fly(pl, img, ang, f.speed, mainRange('wave', c.rx), step, () => {
      fxs.flash(img.x, img.y, tintOf(c) ?? 0xe8f0ff, 0.4, 0.8);
      fxs.play('impact', pal, img.x, img.y, { size: r * 2, rot: ang, tint: tintOf(c) });
      pinLast(pl, c);
      if (c.rx.evo === 'wave_return') comeBack(pl, c, img.x, img.y, r, backSkip);
    });
  }
}

/** 도끼 「대지 강타」: 오른쪽 · 왼쪽으로 내려찍고, 마지막은 뛰어올라 땅을 가른다. 휘두른 뒤 조금 있다가 떨어진다 */
function slam(pl: Player, c: Cast) {
  const f = MAIN_FX.slam;
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  const delay = Math.min(200, c.ms * 0.28);
  const { facing, scene } = pl;
  // 마지막은 늘 머리 위를 지나 내려찍는다
  const dir = c.heavy ? (Math.cos(facing) < 0 ? -1 : 1) : swingDir(c);
  const fxs = fxOf(scene);
  const tint = tintOf(c);
  pl.skin?.attack(delay + Math.min(c.ms * 0.4, 260), facing, { hitAt: delay * 0.75, cw: dir > 0 });
  pl.skin?.hop(c.heavy ? 20 : 5, delay);
  wield(pl, { from: facing - dir * 2.7, to: facing + dir * 0.25, ms: delay, hold: Math.min(170, c.ms * 0.2), scale: c.heavy ? 2.1 : 1.7, ease: 'Cubic.easeIn' });
  if (c.heavy) fxs.charge(() => ({ x: pl.sword.x + Math.cos(pl.sword.rotation) * 16, y: pl.sword.y + Math.sin(pl.sword.rotation) * 16 }), tint ?? 0xff9a40, delay, 1.2);
  // 내려오는 도끼의 궤적
  soon(pl, delay * 0.55, () => fxs.play('cleave', palOf(c, c.heavy ? 'fire' : 'earth') === 'steel' ? 'gold' : c.heavy ? 'fire' : 'earth', pl.x, pl.y - 4, { size: r * (c.heavy ? 1.9 : 1.6), rot: facing, flip: dir < 0, ms: 230, depth: 9040, tint, follow: pl }));
  scene.time.delayedCall(delay, () => {
    if (pl.dead || !pl.active) return;
    const x = pl.x + Math.cos(facing) * 10;
    const y = pl.y + Math.sin(facing) * 10;
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0.6), stunMs: c.heavy ? f.stunMs : undefined });
    landed(pl, c, hits, x, y);
    fxs.groundHit(x, y, r, c.heavy ? 'fire' : 'earth', { crack: 'earth', debris: 0x8a6a4a });
    if (c.rx.tint) fxs.play('shock', 'arcane', x, y, { size: r * 2.4, depth: 1.9, tint });
    recoil(pl, -3, 120);
    if (c.heavy) {
      // 땅이 세 갈래로 갈라지고, 갈라진 끝에서 흙이 솟는다
      for (const a of [0, -0.8, 0.8]) fxs.fissure(x, y, facing + a, r * (a ? 1 : 1.25), 'fire', 900);
      for (const [i, a] of [0, -0.8, 0.8].entries()) {
        soon(pl, 50 + i * 35, () => fxs.play('blast', 'earth', x + Math.cos(facing + a) * r * 0.7, y - 6 + Math.sin(facing + a) * r * 0.6, { size: r * 0.85, alpha: 0.9 }));
      }
      soon(pl, 90, () => fxs.play('shock', 'earth', x, y, { size: r * 2.2, depth: 1.75, alpha: 0.7 }));
    }
    if (c.heavy && c.rx.evo === 'slam_quake') rumble(pl, c, facing);
    if (c.heavy && c.rx.evo === 'slam_lava') lava(pl, c, x, y, r);
    if (c.heavy) scene.cameras.main.shake(150, 0.008);
    else if (hits > 0) scene.cameras.main.shake(60, 0.003);
    sfx(c.heavy ? 'slam' : 'heavy');
  });
}

/** 도끼 「휩쓸기」: 멈추지 않고 돌면서 걷는다. 돌수록 바람이 거세지다가 마지막에 터져 나간다 */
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
  const fxs = fxOf(scene);
  const tint = tintOf(c);
  const power = c.at / (MAINS.whirl.beats.length - 1);
  pl.skin?.spin(c.ms + 40, { turns: 1 });
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.6 + power * 0.7);
  const from = pl.sword.rotation;
  scene.tweens.add({ targets: pl.sword, rotation: from + Math.PI * 2, duration: c.ms, completeDelay: 70, onComplete: () => pl.sword.setVisible(false) });
  // 도끼날에서 뻗은 바람: 바깥 고리는 도끼를 따라가고, 거세지면 안쪽에 한 겹 더
  const ring = (k: number, rot: number, alpha: number, pal: 'earth' | 'fire' | 'steel') => fxs.play('spin', palOf(c, pal), pl.x, pl.y - 3, { tint, size: reach * 2.15 * k, rot, ms: c.ms + 80, alpha, follow: pl });
  ring(1, from + Math.PI, 0.65 + power * 0.35, c.heavy ? 'fire' : 'earth');
  if (power > 0.3) ring(0.66, from, 0.35 + power * 0.4, c.heavy ? 'fire' : 'steel');
  if (c.at % 2 === 1) pl.dust(3);
  if (c.heavy) {
    fxs.play('shock', 'fire', pl.x, pl.y, { size: reach * 2.2, depth: 1.8, tint });
    fxs.ringBurst(pl.x, pl.y - 2, reach * 0.8, tint ?? 0xffb060, 10);
    fxs.debris(pl.x, pl.y, reach * 0.7, 0x8a6a4a, 6);
    pl.skin?.hop(6, Math.min(200, c.ms));
  }
  if (c.heavy || c.at % 2 === 0) sfx(c.heavy ? 'heavy' : 'swing');
}

/** 도끼 「투척 도끼」: 오른손 · 왼손으로 번갈아 던지고, 마지막은 뛰어올라 큰 도끼를 던진다. 돌아온 도끼는 받아 낸다 */
function throwing(pl: Player, c: Cast) {
  const f = MAIN_FX.throw;
  const dir = swingDir(c);
  const fxs = fxOf(pl.scene);
  pl.skin?.attack(Math.min(c.ms * 0.55, 280), pl.facing, { hitAt: 0, cw: dir > 0 });
  recoil(pl, c.heavy ? -8 : -4, 190);
  if (c.heavy) pl.skin?.hop(9, Math.min(220, c.ms * 0.35));
  pl.dust(c.heavy ? 6 : 2);
  fxs.play(c.heavy ? 'cleave' : 'slash', c.heavy ? 'fire' : 'steel', pl.x, pl.y - 4, { size: c.heavy ? 58 : 42, rot: pl.facing, flip: dir < 0, depth: 9040, ms: 190, tint: tintOf(c) });
  // 갈래끼리는 같은 적을 갈 때 한 번 · 올 때 한 번만 맞힌다
  const count = new Map<Enemy, number>();
  const { facing } = pl;
  const twin = c.rx.evo === 'throw_twin' ? EVO_FX.throw_twin : null;
  if (twin) c.mult *= twin.mult;
  const most = MAINS.throw.hits * (twin ? 2 : 1);
  for (const ang of angles(c, facing).flatMap((a) => (twin ? [a - twin.angle, a + twin.angle] : [a]))) {
    const main = ang === facing || (!!twin && c.rx.count === 1);
    flyAxe(pl, ang, mainRange('throw', c.rx), f.speed, (c.heavy ? 2.1 : 1.5) * Math.min(1.3, c.rx.range) * (twin ? 1.1 : 1), (x, y, skip) => {
      for (const [e, n] of count) if (n >= most) skip.add(e);
      const hits = pl.arena.playerBlast(x, y, (f.radius + (c.heavy ? 4 : 0)) * c.rx.range * (twin?.radius ?? 1), {
        ...spec(pl, c, 0.3, MAINS.throw.hits, (e) => {
          if (!count.size && c.rx.evo === 'throw_orbit') orbit(pl, c, e);
          count.set(e, (count.get(e) ?? 0) + 1);
        }),
        skip,
      });
      if (hits > 0) landed(pl, c, hits, x, y);
    }, { tint: tintOf(c), trail: main, heavy: c.heavy, cw: dir > 0 });
  }
  sfx(c.heavy ? 'heavy' : 'swing');
}

/** 지팡이 「화염구」: 좌우로 한 발씩, 마지막은 머리 위에 모은 큰 불덩이. 관통의 룬: 닿은 적마다 터지며 지나간다 */
function fireball(pl: Player, c: Cast) {
  const f = MAIN_FX.fireball;
  const scene = pl.scene;
  const fxs = fxOf(scene);
  const r0 = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  const wait = c.heavy ? Math.min(130, c.ms * 0.17) : 0;
  const skip = new Set<Enemy>();
  const tint = c.rx.tint === 'ember' ? undefined : tintOf(c);
  const { facing } = pl;
  aimStaff(pl, c, tint ?? 0xff9a40, wait);
  const falling = c.heavy && c.rx.evo === 'fireball_meteor' ? EVO_FX.fireball_meteor : null;
  if (falling) c.mult *= falling.mult;
  let sparks = c.rx.evo === 'fireball_scatter';
  const boom = (x: number, y: number, r = r0) => {
    // 불길 룬이 화상을 맡으면 기본 화상은 세기만 견준다 (둘 중 센 쪽)
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, 0.5, 1, (e) => void (e.alive && pl.arena.techDot(e, 'fire', f.burnPerSec, f.burnMs))), skip });
    landed(pl, c, hits, x, y);
    if (c.heavy && !tint && c.rx.count === 1) {
      fxs.explode(x, y, r, 'fire', 0xffa040);
      fxs.crack(x, y, r * 1.8, 'fire', 1000);
      // 큰 폭발 뒤에 작은 불길이 둘레에서 이어 터진다
      for (let i = 0; i < (fxs.low ? 0 : 4); i++) {
        const a = (Math.PI * 2 * i) / 4 + 0.6;
        soon(pl, 70 + i * 40, () => fxs.play('blast', 'fire', x + Math.cos(a) * r * 0.7, y - 5 + Math.sin(a) * r * 0.55, { size: r * 0.95, alpha: 0.9 }));
      }
    } else {
      fxs.play('blast', tint ? 'arcane' : 'fire', x, y - 3, { size: r * 2.2, tint, alpha: c.rx.count > 1 ? 0.75 : 1 });
      fxs.play('shock', tint ? 'arcane' : 'fire', x, y, { size: r * 2, depth: 1.8, tint, alpha: 0.6 });
      fxs.burst(x, y - 3, tint ?? 0xffa040, 6, 90);
    }
    if (c.heavy) scene.cameras.main.shake(100, 0.004);
    sfx('blast');
    if (sparks && hits > 0) {
      sparks = false;
      scatter(pl, c, x, y);
    }
  };
  if (falling) {
    const far = c.target ? Math.min(MAINS.fireball.range, Math.hypot(c.target.x - pl.x, c.target.y - pl.y)) : 60;
    for (const ang of angles(c, facing)) {
      const x = pl.x + Math.cos(ang) * far;
      const y = pl.y + Math.sin(ang) * far;
      meteor(pl, c, x, y, () => boom(x, y, r0 * falling.radius));
    }
    sfx('cast');
    return;
  }
  soon(pl, wait, () => {
    sfx('cast');
    for (const ang of angles(c, facing)) {
      if (tooMany()) return;
      const img = fxs.orb(tint ? 'arcane' : 'fire', pl.x + Math.cos(ang) * 6, pl.y - 6 + Math.sin(ang) * 6, ang, c.heavy ? 56 : 34);
      if (tint) img.setTint(tint);
      let left = c.rx.pierce;
      let puffAt = 0;
      const step = () => {
        const now = scene.time.now;
        if (!settings.lowFx && now > puffAt) {
          // 지나간 자리에 불티와 연기
          puffAt = now + 45;
          fxs.play('blast', tint ? 'arcane' : 'fire', img.x - Math.cos(ang) * 8, img.y - Math.sin(ang) * 8, { size: c.heavy ? 20 : 12, tint, ms: 240, alpha: 0.6, depth: 8999 });
        }
        const near = pl.arena.enemiesNear(img.x, img.y + 4, 13).some((e) => !e.untargetable && !skip.has(e));
        if (!near) return false;
        if (left-- <= 0) return true;
        boom(img.x, img.y + 4);
        return false;
      };
      fly(pl, img, ang, f.speed, MAINS.fireball.range, step, () => {
        boom(img.x, img.y + 4);
        pinLast(pl, c);
      });
    }
  });
}

/** 지팡이 「번개 사슬」: 튈 때마다 적이 번쩍이고, 마지막은 두 줄기가 겹쳐 땅까지 울린다 */
function chain(pl: Player, c: Cast) {
  const f = MAIN_FX.chain;
  const scene = pl.scene;
  const fxs = fxOf(scene);
  const tint = tintOf(c);
  aimStaff(pl, c, tint ?? 0x9fd0ff);
  sfx('zap');
  const tip = staffTip(pl);
  const first = c.target && Math.hypot(c.target.x - pl.x, c.target.y - pl.y) <= MAINS.chain.range + c.target.radius ? c.target : null;
  if (!first) {
    // 닿는 적이 없으면 앞쪽 허공에 짧은 번개
    fxs.lightning(tip.x, tip.y, pl.x + Math.cos(pl.facing) * 48, pl.y - 6 + Math.sin(pl.facing) * 48, 0.7, tint);
    return;
  }
  const done = new Set<Enemy>();
  let px = tip.x;
  let py = tip.y;
  const jump = (e: Enemy, left: number) => {
    if (pl.dead || !pl.active) return;
    done.add(e);
    const { x, y } = e;
    fxs.lightning(px, py, x, y - 4, c.heavy ? 1.3 : 0.9, tint);
    if (c.heavy && !fxs.low) fxs.lightning(px, py, x, y - 4, 0.7, tint);
    fxs.play('impact', palOf(c, 'arcane'), x, y - 5, { size: c.heavy ? 44 : 30, rot: Math.random() * 6, tint, depth: y + 3 });
    if (c.heavy) {
      fxs.play('shock', 'arcane', x, y, { size: 42, depth: 1.8, tint });
      if (done.size > 1) sfx('zap');
    }
    // 튕김의 룬으로 더 튄 둘은 그만큼 약하다
    const base = c.heavy ? f.heavyJumps : f.jumps;
    const beyond = done.size - base;
    const hits = pl.arena.playerBlast(x, y, 99, { ...spec(pl, c, 0.2), mult: c.mult * (beyond > 2 ? c.rx.bounce * RESO_FX.arc.mult : beyond > 0 ? c.rx.bounce : 1) }, e);
    if (done.size === 1) {
      landed(pl, c, hits, x, y);
      if (c.heavy) {
        fxs.flash(x, y - 4, tint ?? 0x9fd0ff, 0.8, 2.2);
        scene.cameras.main.shake(80, 0.004);
      }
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
        for (let i = 0; i < Math.min(3, left - 1); i++) fxs.lightning(e.x + (i - 1) * 14, e.y - 34, e.x, e.y - 4, 0.7, tint);
      });
    }
  };
  jump(first, (c.heavy ? f.heavyJumps : f.jumps) + (c.rx.bounce > 0 ? 2 + (c.rx.legend === 'bounce' ? 1 : 0) + (c.rx.reso === 'arc' ? 1 : 0) : 0));
}

/** 지팡이 「서리 장판」: 발밑에서 적까지 얼음이 달려가 솟는다. 마지막은 둘레까지 솟았다가 산산조각 난다 */
function frost(pl: Player, c: Cast) {
  const f = MAIN_FX.frost;
  const scene = pl.scene;
  const fxs = fxOf(scene);
  const r = (c.heavy ? f.heavyRadius : f.radius) * c.rx.range;
  const tint = tintOf(c);
  aimStaff(pl, c, tint ?? 0xaee6ff);
  sfx('frost');
  const near = c.target && Math.hypot(c.target.x - pl.x, c.target.y - pl.y) <= MAINS.frost.range + c.target.radius ? c.target : null;
  const x = near ? near.x : pl.x + Math.cos(pl.facing) * 40;
  const y = near ? near.y : pl.y + Math.sin(pl.facing) * 40;
  // 땅을 타고 달려가는 얼음 줄기
  const far = Math.hypot(x - pl.x, y - pl.y);
  const steps = fxs.low ? 1 : Math.min(5, Math.floor((far - r * 0.5) / 14));
  for (let i = 1; i <= steps; i++) {
    const k = (i / (steps + 1)) * Math.max(0, 1 - (r * 0.4) / Math.max(1, far));
    const zig = (i % 2 ? 1 : -1) * swingDir(c) * 3;
    const sx = pl.x + (x - pl.x) * k - ((y - pl.y) / Math.max(1, far)) * zig;
    const sy = pl.y + (y - pl.y) * k + ((x - pl.x) / Math.max(1, far)) * zig;
    soon(pl, i * 14, () => fxs.play('ice', 'ice', sx, sy - 3, { tint, size: 15 + i * 2, depth: sy + 1, ms: 300, alpha: 0.9 }));
  }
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
    const pop = (dx: number, dy: number, size: number, o: { ms?: number; alpha?: number } = {}) => fxs.play('ice', 'ice', x + dx, y - 5 + dy, { tint, size, depth: y + dy + 3, ...o }).setFlipX((c.at + n) % 2 === 1);
    // 박자마다 좌우로 뒤집힌 얼음, 뒤로 갈수록 작은 얼음이 자리를 옮겨 솟는다
    if (n === 1) {
      pop(0, 0, r * (c.heavy ? 2.1 : 1.9));
      fxs.play('shock', 'ice', x, y, { size: r * 2.1, depth: 1.8, tint, alpha: c.heavy ? 1 : 0.6 });
      fxs.shards(x, y, r * 0.6, c.heavy ? 8 : 4);
      if (c.heavy) {
        fxs.flash(x, y - 4, tint ?? 0xc8f0ff, 0.7, 2);
        for (let i = 0; i < (fxs.low ? 0 : 4); i++) {
          const a = (Math.PI * i) / 2 + Math.PI / 4;
          soon(pl, 60 + i * 30, () => pop(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.5, r * 0.9, { ms: 380 }));
        }
      }
    } else {
      const a = n * 2.3 + c.at;
      pop(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.18, r * 1.4, { alpha: 0.85 });
    }
    if (n === ticks) soon(pl, 150, () => fxs.shards(x, y - 4, r * 0.8, c.heavy ? 12 : 5));
    if (n === ticks && c.heavy && c.rx.evo === 'frost_spike') spike(pl, c, x, y, r);
  };
  tick();
  scene.time.addEvent({ delay: f.tickMs, repeat: ticks - 2, callback: tick });
  scene.tweens.add({ targets: field, alpha: 0, duration: 220, delay: f.tickMs * (ticks - 1) + 140, onComplete: () => field.destroy() });
}
