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

/** 고블린 족장 「왕의 행진」 */
export function march(pl: Player, c: Cast) {
  const f = MAIN_FX.mchief;
  const { x, y, facing } = pl;
  const r = f.radius * c.rx.range * (c.heavy ? 1.2 : 1);
  const skip = new Set<Enemy>();
  swingVisual(pl, { heavy: c.heavy, hit: true, reach: 20, ms: c.ms * 0.8, tint: tintOf(c), pal: palOf(c, 'gold') });
  f.steps.forEach((d, i) => {
    pl.scene.time.delayedCall(f.gapMs * i, () => {
      if (pl.dead || !pl.active) return;
      const bx = x + Math.cos(facing) * d * c.rx.range;
      const by = y + Math.sin(facing) * d * c.rx.range;
      const hits = pl.arena.playerBlast(bx, by, r, { ...spec(pl, c, 0.5), skip });
      if (hits > 0 || i === f.steps.length - 1) landed(pl, c, hits, bx, by);
      const fx = fxOf(pl.scene);
      if (c.rx.tint) fx.play('shock', 'arcane', bx, by, { size: r * 2.2, depth: 1.9, tint: TINT[c.rx.tint] });
      else fx.play('shock', c.heavy ? 'gold' : 'earth', bx, by, { size: r * 2.2, depth: 1.8 });
      if (c.heavy) fx.crack(bx, by, r * 1.8, 'earth', 500);
    });
  });
  if (c.heavy) pl.scene.cameras.main.shake(100, 0.005);
  sfx(c.heavy ? 'slam' : 'heavy');
}

/** 거대 늑대 「늑대의 사냥」 */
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
  pl.skin?.attack(Math.min(200, c.ms * 0.8), pl.facing);
  if (gap > 14) pl.skin?.ghost(0xc8d8ff);
  const side = pl.mainBeat % 2 ? 0.7 : -0.7;
  fxOf(pl.scene).play('slash', palOf(c, c.heavy ? 'gold' : 'blood'), x, y - 4, { size: r * (c.heavy ? 2.8 : 2.3), rot: pl.facing + side, flip: side < 0, ms: 150, tint: tintOf(c) });
  sfx(c.heavy ? 'heavy' : 'swing');
}

/** 골렘 「심장석 고동」 */
export function pulse(pl: Player, c: Cast) {
  const f = MAIN_FX.mgolem;
  const { x, y } = pl;
  pl.skin?.attack(Math.min(c.ms * 0.6, 340), pl.facing);
  f.radii.forEach((r0, i) => {
    pl.scene.time.delayedCall(80 + f.gapMs * i, () => {
      if (pl.dead || !pl.active) return;
      const r = r0 * c.rx.range;
      const hits = pl.arena.playerBlast(x, y, r, { ...spec(pl, c, i ? 0.6 : 0), mult: c.mult * f.split[i], finisher: c.heavy && i === 0 });
      if (i === 0) landed(pl, c, hits, x, y);
      const fx = fxOf(pl.scene);
      if (c.rx.tint) fx.play('shock', 'arcane', x, y, { size: r * 2.2, depth: 1.9, tint: TINT[c.rx.tint] });
      else fx.play('shock', i ? 'violet' : 'arcane', x, y, { size: r * 2.2, depth: 1.8, tint: 0x7ae0ff });
      if (c.heavy && !i) fx.crack(x, y, r * 1.8, 'earth', 600);
    });
  });
  if (c.heavy) pl.scene.cameras.main.shake(120, 0.006);
  sfx(c.heavy ? 'slam' : 'heavy');
}

/** 히드라 「세 머리의 독침」: 가까운 적 셋을 하나씩 쫓는다 */
export function spit(pl: Player, c: Cast) {
  const f = MAIN_FX.mhydra;
  const list = pl.arena.enemiesNear(pl.x, pl.y, 125).filter((e) => !e.untargetable).slice(0, f.darts);
  const r = f.radius * c.rx.range;
  pl.skin?.attack(Math.min(c.ms * 0.6, 260), pl.facing);
  sfx('bolt');
  for (let i = 0; i < f.darts; i++) {
    if (tooMany()) return;
    const foe: Enemy | undefined = list[i % Math.max(1, list.length)];
    let ang = (foe ? Math.atan2(foe.y - pl.y, foe.x - pl.x) : pl.facing) + (i - 1) * 0.45;
    const img = fxOf(pl.scene).orb('arcane', pl.x + Math.cos(ang) * 6, pl.y - 6 + Math.sin(ang) * 6, ang, c.heavy ? 34 : 24);
    img.setTint(tintOf(c) ?? 0x8ee05a);
    const boom = () => {
      const hits = pl.arena.playerBlast(img.x, img.y + 4, r, spec(pl, c, 0.2, f.darts, (e) => void (e.alive && pl.arena.techDot(e, 'poison', f.poisonPerSec, f.poisonMs))));
      landed(pl, c, hits, img.x, img.y + 4);
      fxOf(pl.scene).play('blast', c.rx.tint ? 'arcane' : 'poison', img.x, img.y - 2, { size: r * 2.1, tint: tintOf(c) });
    };
    fly(pl, img, () => ang, f.speed, 170, () => {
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

/** 드래곤 「용의 숨결」 */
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
  for (let i = 0; i < (c.heavy ? 5 : 3); i++) {
    const a = facing + (Math.random() - 0.5) * f.halfAngle * 1.7;
    const d = reach * (0.3 + 0.24 * i);
    pl.scene.time.delayedCall(i * 28, () => fx.play('blast', tint ? 'arcane' : 'fire', pl.x + Math.cos(a) * Math.min(d, reach), pl.y - 5 + Math.sin(a) * Math.min(d, reach), { size: 20 + i * 9, tint, ms: 260, alpha: 0.9 }));
  }
  if (c.heavy || pl.mainBeat % 3 === 0) sfx(c.heavy ? 'blast' : 'bolt');
}
