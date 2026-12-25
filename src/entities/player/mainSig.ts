/**
 * 보스 무기의 주력 기술 다섯 (v0.8 S4). 수치는 data/mains.ts.
 */
import { sfx } from '../../audio/sfx';
import { MAIN_FX } from '../../data/mains';
import { fxOf } from '../../fx/fx';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { swingVisual } from './attack';
import { fly, landed, palOf, spec, TINT, tintOf, tooMany, type Cast } from './mainCast';
import { aimStaff, recoil, soon, swingDir, wield } from './mainLook';

/** 고블린 족장 「왕의 행진」: 발을 구를 때마다 땅이 앞으로 솟는다. 마지막은 뛰어올라 구르고 금빛 균열 */
export function march(pl: Player, c: Cast) {
  const f = MAIN_FX.mchief;
  const { x, y, facing } = pl;
  const r = f.radius * c.rx.range * (c.heavy ? 1.2 : 1);
  const skip = new Set<Enemy>();
  const fx = fxOf(pl.scene);
  pl.swingFlip = swingDir(c) < 0;
  swingVisual(pl, { heavy: c.heavy, hit: true, reach: c.heavy ? 26 : 20, ms: c.ms * 0.8, tint: tintOf(c), pal: palOf(c, 'gold') });
  pl.skin?.hop(c.heavy ? 10 : 4, c.heavy ? 150 : 90);
  recoil(pl, c.heavy ? -6 : -3, 160);
  if (c.heavy) fx.fissure(x + Math.cos(facing) * 6, y + Math.sin(facing) * 6, facing, f.steps[2] * c.rx.range + r * 0.6, 'earth', 800);
  f.steps.forEach((d, i) => {
    pl.scene.time.delayedCall(f.gapMs * i, () => {
      if (pl.dead || !pl.active) return;
      const bx = x + Math.cos(facing) * d * c.rx.range;
      const by = y + Math.sin(facing) * d * c.rx.range;
      const hits = pl.arena.playerBlast(bx, by, r, { ...spec(pl, c, 0.5), skip });
      if (hits > 0 || i === f.steps.length - 1) landed(pl, c, hits, bx, by);
      if (c.rx.tint) fx.play('shock', 'arcane', bx, by, { size: r * 2.2, depth: 1.9, tint: TINT[c.rx.tint] });
      else fx.play('shock', c.heavy ? 'gold' : 'earth', bx, by, { size: r * 2.2, depth: 1.8 });
      // 구른 자리에서 흙기둥이 갈수록 크게 솟는다
      fx.play('blast', 'earth', bx, by - 5 - i * 2, { size: r * (0.95 + i * 0.25) * (c.heavy ? 1.25 : 1), ms: 280, alpha: 0.9 });
      fx.debris(bx, by, r * 0.5, 0xb08a5a, 4);
      fx.crack(bx, by, r * (c.heavy ? 1.9 : 1.3), 'earth', c.heavy ? 600 : 350);
      if (c.heavy && i === f.steps.length - 1) fx.flash(bx, by, 0xffd060, 0.8, 2);
    });
  });
  if (c.heavy) pl.scene.cameras.main.shake(130, 0.006);
  sfx(c.heavy ? 'slam' : 'heavy');
}

/** 거대 늑대 「늑대의 사냥」: 좌우로 할퀴다가 마지막에 큰 이빨로 물어뜯는다 */
export function hunt(pl: Player, c: Cast) {
  const f = MAIN_FX.mwolf;
  const t = c.target && Math.hypot(c.target.x - pl.x, c.target.y - pl.y) <= f.dash + 30 ? c.target : null;
  const x = t ? t.x : pl.x + Math.cos(pl.facing) * 22;
  const y = t ? t.y : pl.y + Math.sin(pl.facing) * 22;
  const r = f.radius * c.rx.range * (c.heavy ? 1.3 : 1);
  const gap = t ? Math.max(0, Math.min(f.dash, Math.hypot(x - pl.x, y - pl.y) - t.radius - 9)) : 6;
  pl.lungeVec = { x: (Math.cos(pl.facing) * gap * 1000) / f.dashMs, y: (Math.sin(pl.facing) * gap * 1000) / f.dashMs };
  pl.lungeUntil = c.time + f.dashMs;
  const hits = pl.arena.playerBlast(x, y, r, spec(pl, c, 0.15));
  landed(pl, c, hits, x, y);
  const dir = swingDir(c);
  const fx = fxOf(pl.scene);
  const tint = tintOf(c);
  pl.skin?.attack(Math.min(220, c.ms * 0.85), pl.facing, { hitAt: 0, cw: dir > 0 });
  wield(pl, { from: pl.facing - dir * 1.5, to: pl.facing + dir * 0.9, ms: 80, hold: 60, scale: c.heavy ? 1.9 : 1.4 });
  if (gap > 14) for (const at of [0, 40]) soon(pl, at, () => pl.skin?.ghost(tint ?? 0xc8d8ff));
  // 앞으로 덮치는 몸짓 (이미 붙어 있어도)
  recoil(pl, c.heavy ? -9 : -5, 150);
  if (c.heavy) {
    pl.skin?.hop(7, 150);
    fx.play('bite', palOf(c, 'gold'), x, y - 5, { size: r * 2.7, rot: Math.cos(pl.facing) < 0 ? 0.12 : -0.12, tint });
    fx.play('impact', palOf(c, 'blood'), x, y - 5, { size: r * 2.4, tint });
    fx.burst(x, y - 5, tint ?? 0xff6a50, 8, 110);
    sfx('bite');
    return;
  }
  // 세 줄 발톱 자국
  for (let i = -1; i <= 1; i++) {
    const a = pl.facing + dir * 0.75;
    fx.play('thrust', palOf(c, i ? 'blood' : 'steel'), x - Math.sin(a) * i * 6, y - 4 + Math.cos(a) * i * 6, { size: r * (i ? 2 : 2.5), rot: a, ms: 170, tint, depth: 9040 });
  }
  sfx(c.at % 2 ? 'bite' : 'swing');
}

/** 골렘 「심장석 고동」: 가슴에 빛을 모아 땅을 치면 파동이 두 겹 퍼진다 */
export function pulse(pl: Player, c: Cast) {
  const f = MAIN_FX.mgolem;
  const { x, y } = pl;
  const fx = fxOf(pl.scene);
  const dir = swingDir(c);
  const glow = tintOf(c) ?? 0x7ae0ff;
  pl.skin?.attack(80 + Math.min(c.ms * 0.5, 300), pl.facing, { hitAt: 70, cw: dir > 0 });
  pl.skin?.hop(c.heavy ? 14 : 5, 80);
  wield(pl, { from: pl.facing - dir * 2.4, to: pl.facing + dir * 0.3, ms: 80, hold: 140, scale: c.heavy ? 2 : 1.6, ease: 'Quad.easeIn' });
  fx.charge(() => ({ x: pl.x, y: pl.y - 8 + (pl.skin?.shift.y ?? 0) }), glow, 80, c.heavy ? 2 : 1.3);
  f.radii.forEach((r0, i) => {
    pl.scene.time.delayedCall(80 + f.gapMs * i, () => {
      if (pl.dead || !pl.active) return;
      const r = r0 * c.rx.range;
      const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, i ? 0.6 : 0), mult: c.mult * f.split[i], finisher: c.heavy && i === 0 });
      if (i === 0) landed(pl, c, hits, x, y);
      if (c.rx.tint) fx.play('shock', 'arcane', x, y, { size: r * 2.2, depth: 1.9, tint: TINT[c.rx.tint] });
      else fx.play('shock', i ? 'violet' : 'arcane', x, y, { size: r * 2.2, depth: 1.8, tint: 0x7ae0ff });
      fx.flash(x, y - 6, glow, i ? 0.4 : 0.7, i ? 2.4 : 1.6);
      // 파동이 지나간 둘레에서 돌조각이 튄다
      fx.ringBurst(x, y, r * 0.8, glow, c.heavy ? 12 : 7);
      if (!i) {
        fx.crack(x, y, r * (c.heavy ? 1.9 : 1.3), 'earth', c.heavy ? 700 : 400);
        fx.debris(x, y, r * 0.8, 0x8a7a6a, c.heavy ? 12 : 5);
      } else if (c.heavy) {
        for (let k = 0; k < (fx.low ? 0 : 5); k++) {
          const a = (Math.PI * 2 * k) / 5 + 0.3;
          fx.play('blast', 'arcane', x + Math.cos(a) * r * 0.75, y - 5 + Math.sin(a) * r * 0.6, { size: 26, tint: glow, ms: 260 });
        }
      }
    });
  });
  soon(pl, 80, () => {
    if (c.heavy) pl.scene.cameras.main.shake(150, 0.007);
    sfx(c.heavy ? 'slam' : 'heavy');
  });
}

/** 히드라 「세 머리의 독침」: 가까운 적 셋을 하나씩 쫓는다. 터진 자리에 독이 고인다 */
export function spit(pl: Player, c: Cast) {
  const f = MAIN_FX.mhydra;
  const list = pl.arena.enemiesNear(pl.x, pl.y, 125).filter((e) => !e.untargetable).slice(0, f.darts);
  const r = f.radius * c.rx.range;
  const fx = fxOf(pl.scene);
  const tint = tintOf(c);
  aimStaff(pl, c, tint ?? 0x9ae04a);
  sfx('bolt');
  if (c.heavy) sfx('cast');
  for (let i = 0; i < f.darts; i++) {
    if (tooMany()) return;
    const foe: Enemy | undefined = list[i % Math.max(1, list.length)];
    // 뱀 머리처럼 벌어져 나갔다가 휘어 든다 (박자마다 벌어지는 순서가 반대)
    let ang = (foe ? Math.atan2(foe.y - pl.y, foe.x - pl.x) : pl.facing) + (i - 1) * 0.45 * swingDir(c);
    const img = fx.orb(tint ? 'arcane' : 'poison', pl.x + Math.cos(ang) * 6, pl.y - 6 + Math.sin(ang) * 6, ang, c.heavy ? 42 : 28);
    if (tint) img.setTint(tint);
    const boom = () => {
      const hits = pl.arena.playerBlast(img.x, img.y + 4, r, spec(pl, c, 0.2, f.darts, (e) => void (e.alive && pl.arena.techDot(e, 'poison', f.poisonPerSec, f.poisonMs))));
      landed(pl, c, hits, img.x, img.y + 4);
      const { x } = img;
      const y = img.y + 4;
      fx.play('blast', tint ? 'arcane' : 'poison', x, y - 6, { size: r * (c.heavy ? 2.6 : 2.1), tint });
      fx.burst(x, y - 4, tint ?? 0xb8f060, c.heavy ? 8 : 4, 80);
      if (fx.low) return;
      const pool = pl.scene.add.ellipse(x, y, 8, 4, tint ?? 0x6ab03a, 0.5).setDepth(1.6);
      pl.scene.tweens.add({ targets: pool, width: r * 1.7, height: r * 0.95, duration: 120, ease: 'Cubic.easeOut' });
      pl.scene.tweens.add({ targets: pool, alpha: 0, duration: 420, delay: 260, onComplete: () => pool.destroy() });
    };
    let traceAt = 0;
    fly(pl, img, () => ang, f.speed, 170, () => {
      const { now } = pl.scene.time;
      if (now > traceAt) {
        traceAt = now + 45;
        fx.trace(img, 0.4, 170, 0.5);
      }
      if (foe?.active && foe.alive) {
        // 벌어져 나갔다가 표적으로 휘어 든다
        const want = Math.atan2(foe.y - 4 - img.y, foe.x - img.x);
        const off = Math.atan2(Math.sin(want - ang), Math.cos(want - ang));
        ang += off * 0.35;
        img.rotation = ang;
        // 앞을 막은 다른 적은 지나쳐 제 표적까지 간다
        return Math.hypot(foe.x - img.x, foe.y - 4 - img.y) < foe.radius + 6;
      }
      return pl.arena.enemiesNear(img.x, img.y + 4, 12).some((e) => !e.untargetable);
    }, boom);
  }
}

/** 드래곤 「용의 숨결」: 앞으로 불길을 뿜으며 걷는다. 갈수록 거세지다가 마지막에 크게 토해 낸다 */
export function breath(pl: Player, c: Cast) {
  const f = MAIN_FX.mwyrm;
  const reach = f.reach * c.rx.range * (c.heavy ? 1.1 : 1);
  pl.whirlUntil = c.time + c.ms + 60;
  pl.attackLockUntil = 0;
  const { facing } = pl;
  const hits = pl.arena.playerStrike({ reach, halfAngle: f.halfAngle, angle: facing, ...spec(pl, c, 0.1, 1, (e) => void (e.alive && pl.arena.techDot(e, 'fire', f.burnPerSec, f.burnMs))) });
  landed(pl, c, hits, pl.x + Math.cos(facing) * 24, pl.y + Math.sin(facing) * 24);
  const fx = fxOf(pl.scene);
  const tint = c.rx.tint === 'ember' ? undefined : tintOf(c);
  const power = 0.7 + 0.3 * Math.min(1, c.at / 4);
  // 칼을 앞으로 내민 채 버틴다
  pl.skin?.attack(c.ms + 60, facing, { hitAt: 0, cw: true });
  recoil(pl, c.heavy ? 6 : 2, c.heavy ? 200 : 120);
  // 불길은 몸을 따라다닌다. 두 겹이 엇갈려 끊기지 않게
  const jet = (k: number, a: number, alpha: number, flip: boolean, ms: number) => {
    const long = reach * k;
    fx.play('jet', tint ? 'steel' : 'fire', pl.x + Math.cos(facing + a) * (long / 2 + 5), pl.y - 5 + Math.sin(facing + a) * (long / 2 + 5), { size: long, rot: facing + a, flip, ms, alpha, tint, follow: pl, depth: 9040 });
  };
  const flip = c.at % 2 === 1;
  jet(c.heavy ? 1.08 : power, 0, 1, flip, c.ms + (c.heavy ? 160 : 90));
  if (!fx.low) soon(pl, c.ms * 0.45, () => jet((c.heavy ? 0.9 : power) * 0.8, flip ? 0.12 : -0.12, 0.8, !flip, c.ms + 60));
  if (c.heavy) {
    fx.play('shock', 'fire', pl.x, pl.y, { size: 56, depth: 1.8, tint });
    fx.flash(pl.x + Math.cos(facing) * 14, pl.y - 5 + Math.sin(facing) * 14, tint ?? 0xffa040, 0.8, 2.2);
    for (let i = 0; i < (fx.low ? 1 : 4); i++) {
      const a = facing + (i / 3 - 0.5) * f.halfAngle * 1.5;
      soon(pl, 60 + i * 25, () => fx.play('blast', tint ? 'arcane' : 'fire', pl.x + Math.cos(a) * reach * 0.85, pl.y - 5 + Math.sin(a) * reach * 0.85, { size: 34, tint, ms: 280 }));
    }
    pl.scene.cameras.main.shake(90, 0.004);
  }
  sfx(c.heavy ? 'blast' : 'flame');
}
