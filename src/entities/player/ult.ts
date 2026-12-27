/**
 * 궁극기의 동작과 연출. 쓰는 동안은 맞지 않는다. 수치는 data/ult.ts · systems/ult.ts.
 * 타격마다 pick 으로 맞을 적을 고르고 show 로 그린다. 피해는 모두 arena.playerUlt 하나를 지난다.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { ULT_FX, ULTS, type UltDef, type UltId, ultUnlocked } from '../../data/ult';
import { POWER_FX } from '../../data/powers';
import { fxOf } from '../../fx/fx';
import { build, currentUlt, run, skillFx, ultNow } from '../../state/game';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { ULT_RUNE } from '../../data/techs';
import { runeFx } from '../../systems/techs';
import { lockFor } from './aim';
import { TINT } from './mainCast';

interface Beat {
  pl: Player;
  i: number;
  last: boolean;
  list: Enemy[];
  reach: number;
  /** 겨눈 방향 (용염 베기는 쓰는 동안 고정) */
  facing: number;
}

interface Act {
  show: (b: Beat) => void;
  /** 마지막 한 방이 묻히는 상태 */
  stain?: 'fire' | 'bleed' | 'poison' | 'shock';
}

const dist = (pl: Player, e: Enemy) => Math.hypot(e.x - pl.x, e.y - pl.y) - e.radius;

/** 집중형이 노리는 적: 가장 튼튼한 적 (같으면 가까운 적) */
function strongest(pl: Player, reach: number): Enemy | null {
  return pl.arena.ultTargets().filter((e) => dist(pl, e) <= reach).sort((a, b) => b.maxHp - a.maxHp || dist(pl, a) - dist(pl, b))[0] ?? null;
}

function pick(u: UltDef, pl: Player, i: number, reach: number, facing: number, prey: Enemy | null): Enemy[] {
  const all = pl.arena.ultTargets();
  if (u.kind === 'screen') return all;
  if (u.kind === 'duel') return prey ? [prey] : [];
  const near = all.filter((e) => dist(pl, e) <= reach).sort((a, b) => dist(pl, a) - dist(pl, b));
  if (u.id === 'sigwolf') return near.length ? [near[i % Math.min(3, near.length)]] : [];
  if (u.id === 'sighydra') return near.slice(0, 5);
  if (u.id === 'sigwyrm') return near.filter((e) => dist(pl, e) < 14 || Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(e.y - pl.y, e.x - pl.x) - facing)) < 0.95);
  return near;
}

/** 적 곁으로 옮겨 간다. 벽 속이면 자리는 그대로 */
function blink(pl: Player, t: Enemy, i: number) {
  const nx = t.x + (i % 2 ? 1 : -1) * (t.radius + 9);
  if (!pl.arena.solidAt(nx, t.y) && !pl.arena.solidAt(nx, t.y - 6)) {
    const look = pl.skin ?? pl;
    const g = pl.scene.add.image(look.x, look.y, look.texture.key, look.frame.name).setOrigin(look.originX, look.originY).setScale(look.scaleX, look.scaleY).setFlipX(look.flipX).setTint(0xc0d0ff).setAlpha(0.6).setDepth(pl.y - 1);
    pl.scene.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() });
    (pl.body as Phaser.Physics.Arcade.Body).reset(nx, t.y);
  }
  pl.facing = Math.atan2(t.y - pl.y, t.x - pl.x);
}

const shake = (pl: Player, last: boolean) => pl.scene.cameras.main.shake(last ? 380 : 110, (last ? 0.013 : 0.005) * (fxOf(pl.scene).low ? 0.5 : 1));
const screen = (w: 'sword' | 'axe' | 'staff'): Act => ({
  show: ({ pl, i, last, list }) => {
    if (w === 'axe') pl.skin?.attack(170, pl.facing);
    else pl.skin?.spin(170);
    fxOf(pl.scene).ultWave(w, pl.x, pl.y, list, i, last);
    sfx(last ? 'ultEnd' : w === 'sword' ? 'spin' : 'explode');
  },
});

const ACTS: Record<UltId, Act> = {
  blades: screen('sword'),
  quake: screen('axe'),
  meteor: screen('staff'),
  moonflash: {
    stain: 'bleed',
    show: ({ pl, i, last, list }) => {
      const t = list[0];
      if (!t) return;
      const fx = fxOf(pl.scene);
      blink(pl, t, i);
      pl.skin?.attack(100, pl.facing);
      const a = i * 2.4;
      fx.play('slash', i % 2 ? 'gold' : 'steel', t.x, t.y - 5, { size: 62, rot: a, flip: i % 2 === 1, depth: t.y + 3 });
      fx.play('thrust', 'steel', t.x, t.y - 5, { size: 74, rot: a + 0.7, depth: t.y + 2 });
      sfx(last ? 'ultEnd' : 'spin');
      if (!last) return;
      fx.play('spin', 'gold', t.x, t.y - 5, { size: 130, depth: t.y + 4 });
      fx.play('shock', 'gold', t.x, t.y, { size: 150, depth: 1.8 });
      fx.flash(t.x, t.y - 5, 0xdfe8ff, 1, 5);
      shake(pl, true);
    },
  },
  mountain: {
    show: ({ pl, i, last, list }) => {
      const t = list[0];
      if (!t) return;
      const fx = fxOf(pl.scene);
      blink(pl, t, i);
      pl.skin?.attack(280, pl.facing);
      const r = last ? 105 : 50 + i * 16;
      fx.groundHit(t.x, t.y, r, last ? 'fire' : 'earth', { crack: last ? 'fire' : 'earth', debris: 0x8a6a4a });
      if (last) {
        fx.explode(t.x, t.y, 70, 'fire', 0xffa040);
        for (let k = 0; k < (fx.low ? 2 : 6); k++) fx.crack(t.x + Math.cos(k) * 40, t.y + Math.sin(k) * 34, 46, 'fire', 1100);
      }
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'slam');
    },
  },
  thunder: {
    stain: 'shock',
    show: ({ pl, i, last, list }) => {
      const t = list[0];
      if (!t) return;
      const fx = fxOf(pl.scene);
      pl.facing = Math.atan2(t.y - pl.y, t.x - pl.x);
      pl.skin?.attack(130, pl.facing);
      for (let k = 0; k < (last ? 3 : 1); k++) fx.lightning(t.x + (k - 1) * 26 + (i % 2 ? 18 : -18), t.y - 150, t.x, t.y - 4, last ? 2.4 : 1.4);
      fx.play('impact', 'arcane', t.x, t.y - 4, { size: last ? 100 : 56, depth: t.y + 3 });
      fx.play('shock', 'arcane', t.x, t.y, { size: last ? 170 : 70, depth: 1.8 });
      if (last) fx.flash(t.x, t.y, 0xbfd8ff, 1, 6);
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'bolt');
    },
  },
  sigchief: {
    show: ({ pl, i, last, reach }) => {
      const r = (reach * (i + 1)) / 3;
      const fx = fxOf(pl.scene);
      pl.skin?.attack(220, pl.facing);
      for (let k = 0; k < (fx.low ? 3 : 6); k++) {
        const a = (Math.PI * 2 * k) / (fx.low ? 3 : 6) + i * 0.5;
        fx.groundHit(pl.x + Math.cos(a) * r * 0.75, pl.y + Math.sin(a) * r * 0.75, 26, 'gold', { crack: 'earth', debris: 0xb08a5a });
      }
      fx.play('shock', 'gold', pl.x, pl.y, { size: r * 2.1, depth: 1.8 });
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'slam');
    },
  },
  sigwolf: {
    stain: 'bleed',
    show: ({ pl, i, last, list }) => {
      const t = list[0];
      if (!t) return;
      const fx = fxOf(pl.scene);
      blink(pl, t, i);
      pl.skin?.attack(90, pl.facing);
      fx.play('slash', 'blood', t.x, t.y - 5, { size: 60, rot: pl.facing - 0.35, depth: t.y + 2 });
      fx.play('slash', 'steel', t.x, t.y - 5, { size: 52, rot: pl.facing + 0.35, flip: true, depth: t.y + 3 });
      if (last) fx.play('impact', 'blood', t.x, t.y - 5, { size: 90, depth: t.y + 4 });
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'spin');
    },
  },
  siggolem: {
    show: ({ pl, i, last, reach }) => {
      fxOf(pl.scene).groundHit(pl.x, pl.y, reach * (0.55 + 0.15 * i), i % 2 ? 'fire' : 'earth', { crack: i % 2 ? 'fire' : 'earth', debris: 0x8a7a6a });
      pl.skin?.attack(200, pl.facing);
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'slam');
    },
  },
  sighydra: {
    stain: 'poison',
    show: ({ pl, last, list }) => {
      const fx = fxOf(pl.scene);
      pl.skin?.attack(180, pl.facing);
      for (const e of list) {
        fx.explode(e.x, e.y, last ? 40 : 24, 'poison', 0x9ae04a);
        if (last) fx.play('blast', 'poison', e.x, e.y - 14, { size: 64 });
      }
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'blast');
    },
  },
  sigwyrm: {
    stain: 'fire',
    show: ({ pl, i, last, reach, facing }) => {
      const fx = fxOf(pl.scene);
      pl.facing = facing;
      pl.skin?.attack(130, facing);
      fx.play('cleave', 'fire', pl.x, pl.y - 4, { size: reach * (0.8 + i * 0.2), rot: facing, ms: 320 });
      const n = fx.low ? 3 : 7;
      for (let k = 0; k < n; k++) {
        const a = facing + ((k / (n - 1)) * 2 - 1) * 0.8;
        const d = reach * (0.25 + ((k * 3 + i) % 6) * 0.13);
        fx.play('blast', 'fire', pl.x + Math.cos(a) * d, pl.y - 6 + Math.sin(a) * d, { size: 34 + (k % 3) * 10 });
      }
      shake(pl, last);
      sfx(last ? 'ultEnd' : 'explode');
    },
  },
};

export function useUlt(pl: Player, time: number): boolean {
  if (!ultUnlocked(run.save.level) || run.save.ultCd > 0) return false;
  const id = currentUlt();
  const u = ULTS[id];
  const act = ACTS[id];
  const n = ultNow();
  const reach = u.reach * n.range;
  let prey = u.kind === 'duel' ? strongest(pl, reach) : null;
  const aim = prey ?? pl.arena.nearestEnemy(pl.x, pl.y, reach || 60);
  if (aim) pl.facing = Math.atan2(aim.y - pl.y, aim.x - pl.x);
  const facing = pl.facing;
  // 닿는 적이 없으면 쓰지 않은 것으로 친다 (30초를 허공에 버리지 않게)
  if (u.kind !== 'screen' && !pick(u, pl, 0, reach, facing, prey).length) {
    pl.arena.floatText(pl.x, pl.y - 18, '닿는 적 없음', '#ffd9a0', 11);
    return false;
  }
  const scene = pl.scene;
  run.save.ultCd = n.cooldownMs;
  const total = ULT_FX.windupMs + u.gapMs * u.beats.length;
  lockFor(pl, total);
  pl.invulnUntil = Math.max(pl.invulnUntil, time + total + 350);
  pl.onUlt(time + total);
  sfx('ultCharge');
  pl.arena.onUltStart(u.name, u.color, total);
  fxOf(scene).ultCharge(pl.x, pl.y - 6, u.color, ULT_FX.windupMs, total);
  pl.skin?.attack(ULT_FX.windupMs, facing);

  const pull = skillFx().pull;
  const stain = (e: Enemy) => {
    if (!e.alive || !act.stain) return;
    if (act.stain === 'shock') pl.arena.shock(e, ULT_FX.dot.shock, ULT_FX.dot.ms);
    else pl.arena.techDot(e, act.stain, ULT_FX.dot.perSec, ULT_FX.dot.ms);
  };
  const touched = new Set<Enemy>();
  /** 끝난 뒤 맞은 적 모두에게: 서리 · 감전 · 맹독의 룬 (제 타격이 덕을 보지 않게 마지막 한 방 뒤에) */
  const settle = () => {
    const rf = runeFx(run.save.techs, run.save.level);
    const fx = fxOf(scene);
    let drawn = 0;
    for (const e of touched) {
      if (!e.alive || !e.active) continue;
      const show = drawn++ < (fx.low ? 4 : 10);
      if (rf.freezeMs > 0) {
        if (e.stunnable) e.stun(rf.freezeMs);
        else e.slow(ULT_RUNE.frost.bossSlow, ULT_RUNE.frost.bossMs);
        if (show) fx.play('ice', 'ice', e.x, e.y - 5, { size: 30, depth: e.y + 3 });
      }
      if (rf.shock > 0) {
        pl.arena.shock(e, rf.shock, ULT_RUNE.shockMs);
        if (show) fx.lightning(e.x, e.y - 46, e.x, e.y - 4, 0.8, TINT.shock);
      }
      if (rf.venomPerSec > 0) {
        pl.arena.passPoison(e, rf.venomPerSec, ULT_RUNE.venom.ms, ULT_RUNE.venom.range);
        if (show) fx.play('blast', 'poison', e.x, e.y - 8, { size: 34 });
      }
    }
    if (rf.ward > 0) {
      pl.ultGuardCut = rf.ward;
      pl.ultGuardUntil = scene.time.now + ULT_RUNE.wardMs;
      fx.play('shock', 'ice', pl.x, pl.y, { size: 56, depth: 1.8, tint: 0x8fd0ff });
    }
  };
  const beat = (i: number, share: number) => {
    if (pl.dead || !pl.active) return;
    const last = i === u.beats.length - 1;
    if (u.kind === 'duel' && !(prey?.alive && prey.active && !prey.untargetable)) prey = strongest(pl, reach);
    const list = pick(u, pl, i, reach, facing, prey);
    const o = { last, cap: n.cap * share, stunMs: last ? u.stunMs : undefined, knock: pull ? -0.9 : u.kind === 'duel' && !last ? 0 : undefined, onHit: (e: Enemy) => { touched.add(e); if (last || id === 'sigwolf') stain(e); pl.ultHit(e); } };
    pl.arena.playerUlt(list, u.mult * n.dmg * share, o);
    if (u.splash && list[0]) {
      const c = list[0];
      const near = pl.arena.ultTargets().filter((e) => e !== c && Math.hypot(e.x - c.x, e.y - c.y) <= u.splash!.range * n.range + e.radius);
      if (id === 'thunder') for (const e of near.slice(0, 4)) fxOf(scene).lightning(c.x, c.y - 4, e.x, e.y - 4);
      if (near.length) pl.arena.playerUlt(near, u.mult * n.dmg * share * u.splash.share, { ...o, cap: o.cap * u.splash.share });
    }
    act.show({ pl, i, last, list, reach, facing });
    if (last) settle();
  };
  u.beats.forEach((share, i) => scene.time.delayedCall(ULT_FX.windupMs + i * u.gapMs, () => beat(i, share)));
  if (build().powers.has('echo')) scene.time.delayedCall(total + POWER_FX.echo.delayMs, () => beat(u.beats.length - 1, POWER_FX.echo.mult));
  return true;
}
