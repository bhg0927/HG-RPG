/**
 * 주력 기술의 진화가 더하는 동작 (수치는 data/evos.ts). 덤으로 나가는 것은 묵직한 한 방으로 치지 않는다.
 */
import { MAIN_FX } from '../../data/mains';
import { EVO_FX } from '../../data/evos';
import { fxKey } from '../../fx/art';
import { fxOf } from '../../fx/fx';
import { stats } from '../../state/game';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { fly, spec, TINT, tintOf, tooMany, type Cast } from './mainCast';

/** 덤으로 나가는 공격: 원래 한 방의 k 배 */
export const side = (pl: Player, c: Cast, k: number, extra?: (e: Enemy) => void) => ({ ...spec(pl, c, 0.2, 1, extra), mult: c.mult * k, heavy: false, finisher: false, forceCrit: false });

const later = (pl: Player, ms: number, f: () => void) => pl.scene.time.delayedCall(ms, () => void (!pl.dead && pl.active && f()));

/** 회전 베기 「칼날 폭풍」 */
export function storm(pl: Player, c: Cast) {
  const f = EVO_FX.spin_storm;
  const skip = new Set<Enemy>();
  for (let i = 0; i < f.count; i++) {
    if (tooMany()) return;
    const ang = pl.facing + (Math.PI * 2 * i) / f.count;
    const img = pl.scene.add.sprite(pl.x + Math.cos(ang) * 12, pl.y - 4 + Math.sin(ang) * 12, fxKey('crescent', c.rx.tint ? 'steel' : 'gold')).setRotation(ang).setDepth(9000).play(fxKey('crescent', c.rx.tint ? 'steel' : 'gold'));
    img.setScale((f.radius * 3 * c.rx.range) / img.frame.realHeight);
    if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
    fly(pl, img, ang, f.speed, f.range * c.rx.range, () => (pl.arena.playerBlast(img.x, img.y + 4, f.radius * c.rx.range, { ...side(pl, c, f.mult), skip }), false), () => {});
  }
}

/** 회전 베기 「피의 소용돌이」: 맞힌 만큼 회복 */
export function drink(pl: Player, hits: number) {
  const f = EVO_FX.spin_blood;
  const max = stats().maxHp;
  if (hits > 0 && !pl.dead && pl.hp < max) pl.hp = Math.min(max, pl.hp + max * f.heal * Math.min(f.healMax, hits));
}

/** 돌진 찌르기 「연속 찌르기」 */
export function flurry(pl: Player, c: Cast, reach: number) {
  const f = EVO_FX.lunge_flurry;
  const { facing } = pl;
  for (let i = 1; i <= f.hits; i++) {
    later(pl, f.gapMs * i, () => {
      pl.arena.playerStrike({ reach, halfAngle: MAIN_FX.lunge.halfAngle, angle: facing, ...side(pl, c, f.mult) });
      const a = facing + (i % 2 ? 0.16 : -0.16);
      fxOf(pl.scene).play('thrust', 'steel', pl.x + Math.cos(a) * reach * 0.6, pl.y - 4 + Math.sin(a) * reach * 0.6, { size: reach * 1.2, rot: a, ms: 140, tint: tintOf(c) });
    });
  }
}

/** 돌진 찌르기 「그림자 베기」 */
export function shade(pl: Player, c: Cast) {
  const f = EVO_FX.lunge_shade;
  const x = pl.x + Math.cos(pl.facing) * 26;
  const y = pl.y + Math.sin(pl.facing) * 26;
  later(pl, f.delayMs, () => {
    const r = f.radius * c.rx.range;
    pl.arena.playerBlast(x, y, r, side(pl, c, f.mult));
    fxOf(pl.scene).play('spin', 'steel', x, y - 4, { size: r * 2.1, tint: tintOf(c) ?? 0x9a86ff, ms: 220, alpha: 0.85 });
  });
}

/** 칼바람 「되돌아오는 칼바람」 */
export function comeBack(pl: Player, c: Cast, x: number, y: number, r: number, skip: Set<Enemy>) {
  if (tooMany()) return;
  const back = Math.atan2(pl.y - 4 - y, pl.x - x);
  const img = pl.scene.add.sprite(x, y, fxKey('crescent', 'steel')).setRotation(back).setDepth(9000).setAlpha(0.8).play(fxKey('crescent', 'steel'));
  img.setScale((r * 2.6) / img.frame.realHeight);
  if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
  fly(pl, img, back, MAIN_FX.wave.speed * 1.15, Math.hypot(pl.x - x, pl.y - y) + 8, () => (pl.arena.playerBlast(img.x, img.y + 4, r, { ...side(pl, c, EVO_FX.wave_return.mult), skip }), false), () => {});
}

/** 앞으로 번지는 충격파 (지진) */
export function rumble(pl: Player, c: Cast, facing: number) {
  const f = EVO_FX.slam_quake;
  const { x, y } = pl;
  const skip = new Set<Enemy>();
  f.steps.forEach((d, i) =>
    later(pl, f.gapMs * (i + 1), () => {
      const r = f.radius * c.rx.range;
      const bx = x + Math.cos(facing) * d * c.rx.range;
      const by = y + Math.sin(facing) * d * c.rx.range;
      pl.arena.playerBlast(bx, by, r, { ...side(pl, c, f.mult), skip });
      fxOf(pl.scene).groundHit(bx, by, r, 'earth', { crack: 'earth' });
      if (c.rx.tint) fxOf(pl.scene).play('shock', 'arcane', bx, by, { size: r * 2.2, depth: 1.9, tint: TINT[c.rx.tint] });
    }),
  );
}

/** 대지 강타 「용암 균열」 */
export function lava(pl: Player, c: Cast, x: number, y: number, r: number) {
  const f = EVO_FX.slam_lava;
  fxOf(pl.scene).crack(x, y, r * 2.4, 'fire', f.ticks * f.tickMs + 200);
  for (let i = 1; i <= f.ticks; i++) {
    later(pl, f.tickMs * i, () => {
      pl.arena.playerBlast(x, y, r, { ...side(pl, c, f.mult), knock: 0, proc: false });
      const a = i * 2.4;
      fxOf(pl.scene).play('blast', 'fire', x + Math.cos(a) * r * 0.4, y - 5 + Math.sin(a) * r * 0.3, { size: r * 1.1, alpha: 0.85 });
    });
  }
}

/** 휩쓸기 「칼날 흩뿌리기」 */
export function blades(pl: Player, c: Cast) {
  const f = EVO_FX.whirl_blades;
  // 하나는 가장 가까운 적에게, 나머지는 고르게 벌려서
  const near = pl.arena.nearestEnemy(pl.x, pl.y, f.range * c.rx.range);
  const first = near ? Math.atan2(near.y - pl.y, near.x - pl.x) : pl.facing;
  for (let i = 0; i < f.count; i++) {
    if (tooMany()) return;
    const ang = first + (Math.PI * 2 * i) / f.count;
    const img = pl.scene.add.sprite(pl.x, pl.y - 4, 'axe').setDepth(9000);
    if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
    const skip = new Set<Enemy>();
    fly(pl, img, ang, f.speed, f.range * c.rx.range, () => {
      img.rotation += 0.6;
      pl.arena.playerBlast(img.x, img.y + 4, f.radius * c.rx.range, { ...side(pl, c, f.mult), skip });
      return false;
    }, () => {});
  }
}

/** 투척 도끼 「맴도는 도끼」: 처음 맞힌 적을 따라 돈다 */
export function orbit(pl: Player, c: Cast, e: Enemy) {
  const f = EVO_FX.throw_orbit;
  const r = f.radius * c.rx.range;
  let { x, y } = e;
  for (let i = 1; i <= f.ticks; i++) {
    later(pl, f.tickMs * i, () => {
      if (e.active && e.alive) ({ x, y } = e);
      pl.arena.playerBlast(x, y, r, { ...side(pl, c, f.mult), knock: 0 });
      fxOf(pl.scene).play('spin', c.rx.tint ? 'steel' : 'earth', x, y - 4, { size: r * 2.2, rot: i * 2, ms: f.tickMs + 40, tint: tintOf(c) });
    });
  }
}

/** 화염구 「흩어지는 불씨」 */
export function scatter(pl: Player, c: Cast, x: number, y: number) {
  const f = EVO_FX.fireball_scatter;
  const near = pl.arena.enemiesNear(x, y, f.range).filter((e) => !e.untargetable);
  const others = near.filter((e) => !c.hit.has(e)).slice(0, f.count);
  // 새로 튈 적이 모자라면 이미 맞은 적 가운데 둘째부터
  for (const e of near) if (others.length < f.count && !others.includes(e) && near.length > 1) others.push(e);
  const list = others.length ? others : near.slice(0, 1);
  const k = near.length > 1 ? f.mult : f.alone;
  for (const e of list) {
    const img = fxOf(pl.scene).orb(c.rx.tint ? 'arcane' : 'fire', x, y - 4, Math.atan2(e.y - y, e.x - x), 18);
    if (c.rx.tint) img.setTint(TINT[c.rx.tint]);
    const mx = (x + e.x) / 2 + (e.y - y) * 0.3;
    const my = Math.min(y, e.y) - 24;
    const p = { t: 0 };
    pl.scene.tweens.add({
      targets: p,
      t: 1,
      duration: 260,
      onUpdate: () => {
        const { t } = p;
        const u = 1 - t;
        img.setPosition(u * u * x + 2 * u * t * mx + t * t * e.x, u * u * (y - 4) + 2 * u * t * my + t * t * (e.y - 4));
      },
      onComplete: () => {
        img.destroy();
        if (!pl.dead && pl.active && e.active && e.alive) {
          pl.arena.playerBlast(e.x, e.y, 99, side(pl, c, k), e);
          fxOf(pl.scene).play('impact', c.rx.tint ? 'steel' : 'fire', e.x, e.y - 4, { size: 30, tint: tintOf(c) });
        }
      },
    });
  }
}

/** 하늘에서 떨어지는 유성. 떨어지면 boom */
export function meteor(pl: Player, c: Cast, x: number, y: number, boom: () => void) {
  const img = fxOf(pl.scene).orb(c.rx.tint && c.rx.tint !== 'ember' ? 'arcane' : 'fire', x - 46, y - 120, Math.atan2(120, 46), 64);
  if (c.rx.tint && c.rx.tint !== 'ember') img.setTint(TINT[c.rx.tint]);
  const mark = pl.scene.add.ellipse(x, y, 10, 5, 0xff7a30, 0.35).setDepth(1.6);
  pl.scene.tweens.add({ targets: mark, width: 60, height: 30, duration: EVO_FX.fireball_meteor.delayMs });
  pl.scene.tweens.add({
    targets: img,
    x,
    y: y - 4,
    duration: EVO_FX.fireball_meteor.delayMs,
    ease: 'Quad.easeIn',
    onComplete: () => {
      img.destroy();
      mark.destroy();
      if (!pl.dead && pl.active) boom();
    },
  });
}

/** 번개 사슬 「낙뢰」 */
export function smite(pl: Player, c: Cast, x: number, y: number) {
  const f = EVO_FX.chain_smite;
  later(pl, 160, () => {
    const r = f.radius * c.rx.range;
    fxOf(pl.scene).lightning(x + 10, y - 130, x, y - 2, 2);
    fxOf(pl.scene).play('shock', 'violet', x, y, { size: r * 2.3, depth: 1.8, tint: tintOf(c) });
    fxOf(pl.scene).flash(x, y, 0xd8c8ff, 0.6, 2);
    pl.arena.playerBlast(x, y, r, side(pl, c, f.mult));
  });
}

/** 서리 장판 「얼음 기둥」 */
export function spike(pl: Player, c: Cast, x: number, y: number, r: number) {
  const f = EVO_FX.frost_spike;
  pl.arena.playerBlast(x, y, r * f.radius, { ...side(pl, c, f.mult), knock: 0.8 });
  const fx = fxOf(pl.scene);
  fx.play('ice', 'ice', x, y - 12, { size: r * 3, depth: y + 4, tint: tintOf(c) });
  fx.play('shock', 'ice', x, y, { size: r * 2.6, depth: 1.8 });
  fx.shards(x, y, r, 5);
}
