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
import { build } from '../../state/game';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import { beatMult, magnet, quake, swingVisual } from './attack';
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
}

export function attackMain(pl: Player, time: number, id: MainId, target: Enemy | null) {
  const def = MAINS[id];
  const beat = def.beats[pl.mainBeat % def.beats.length];
  if (target && id !== 'whirl') pl.facing = Math.atan2(target.y - pl.y, target.x - pl.x);
  const crit = pl.takeAmbush(time);
  const ms = beat.interval / pl.aspd(time);
  const c: Cast = { time, beat, heavy: beat.heavy, mult: beatMult(pl, time, beat, crit), crit, ms, target };
  pl.nextAttackAt = time + ms;
  pl.attackLockUntil = time + ms * 0.65;
  pl.lastAttackAt = time;
  pl.mainBeat = (pl.mainBeat + 1) % def.beats.length;
  CASTS[id](pl, c);
}

/** 맞은 뒤 함께 처리할 것: 마나 되찾기 · 묵직한 한 방에 붙는 전설 효과 */
function landed(pl: Player, c: Cast, hits: number, x: number, y: number) {
  if (hits > 0) pl.manaHit(false, c.heavy);
  if (!c.heavy) return;
  if (build().powers.has('magnet')) magnet(pl, x, y);
  if (build().powers.has('quake')) quake(pl, { x, y });
}

const spec = (c: Cast, knock: number, hits = 1) => ({ mult: c.mult / hits, heavy: c.heavy, knock, finisher: c.heavy, forceCrit: c.crit, main: true });

const CASTS: Record<MainId, (pl: Player, c: Cast) => void> = { spin, lunge, wave, slam, whirl, throw: throwing, fireball, chain, frost };

/** 검 「회전 베기」 */
function spin(pl: Player, c: Cast) {
  const f = MAIN_FX.spin;
  const reach = c.heavy ? f.heavyReach : f.reach;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(c, 0.5) });
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 12, pl.y + Math.sin(pl.facing) * 12);
  pl.skin?.spin(Math.min(c.ms * 0.85, 340));
  const fxs = fxOf(pl.scene);
  fxs.play('spin', c.heavy ? 'gold' : 'steel', pl.x, pl.y - 3, { size: reach * 2.15, rot: pl.facing + pl.mainBeat * 2, ms: Math.min(c.ms * 0.8, 300) });
  if (c.heavy) fxs.play('shock', 'gold', pl.x, pl.y, { size: reach * 2, depth: 1.8, alpha: 0.6 });
  sfx(c.heavy ? 'spin' : 'swing');
}

/** 검 「돌진 찌르기」: 적을 지나치지 않을 만큼만 파고든다 */
function lunge(pl: Player, c: Cast) {
  const f = MAIN_FX.lunge;
  const hits = pl.arena.playerStrike({ reach: f.reach + (c.heavy ? 8 : 0), halfAngle: f.halfAngle, angle: pl.facing, ...spec(c, 0.5) });
  landed(pl, c, hits, pl.x + Math.cos(pl.facing) * 20, pl.y + Math.sin(pl.facing) * 20);
  const gap = c.target ? Math.hypot(c.target.x - pl.x, c.target.y - pl.y) - c.target.radius - 10 : 8;
  const v = (Math.max(0, Math.min(f.dash, gap)) * 1000) / f.dashMs;
  pl.lungeVec = { x: Math.cos(pl.facing) * v, y: Math.sin(pl.facing) * v };
  pl.lungeUntil = c.time + f.dashMs;
  swingVisual(pl, { heavy: c.heavy, hit: hits > 0, reach: f.reach + 6, thrust: true, ms: c.ms * 0.85, pal: c.heavy ? 'gold' : 'steel' });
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
    if (!lost) end();
    if (img.active) img.destroy();
  };
  scene.events.on('update', tick);
}

/** 검 「칼바람」 */
function wave(pl: Player, c: Cast) {
  const f = MAIN_FX.wave;
  const r = c.heavy ? f.heavyRadius : f.radius;
  const ang = pl.facing;
  const pal: FxPal = c.heavy ? 'gold' : 'steel';
  swingVisual(pl, { heavy: c.heavy, hit: false, reach: 20, ms: c.ms * 0.85, pal });
  sfx(c.heavy ? 'heavy' : 'swing');
  const img = pl.scene.add.sprite(pl.x + Math.cos(ang) * 8, pl.y - 4 + Math.sin(ang) * 8, fxKey('slash', pal), 1).setRotation(ang).setDepth(9000);
  img.setScale((r * 3) / img.frame.realWidth);
  const skip = new Set<Enemy>();
  let paid = false;
  const step = () => {
    const hits = pl.arena.playerBlast(img.x, img.y + 4, r, { ...spec(c, 0.4), skip });
    if (hits > 0 && !paid) {
      paid = true;
      landed(pl, c, hits, img.x, img.y + 4);
    }
    return skip.size >= f.pierce;
  };
  fly(pl, img, ang, f.speed, MAINS.wave.range, step, () => fxOf(pl.scene).flash(img.x, img.y, 0xe8f0ff, 0.4, 0.8));
}

/** 도끼 「대지 강타」: 휘두른 뒤 조금 있다가 떨어진다 */
function slam(pl: Player, c: Cast) {
  const f = MAIN_FX.slam;
  const r = c.heavy ? f.heavyRadius : f.radius;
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
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(c, 0.6), stunMs: c.heavy ? f.stunMs : undefined });
    landed(pl, c, hits, x, y);
    fxOf(scene).groundHit(x, y, r, c.heavy ? 'fire' : 'earth', { crack: 'earth', debris: c.heavy ? 0x8a6a4a : undefined });
    if (c.heavy) scene.cameras.main.shake(120, 0.007);
    sfx(c.heavy ? 'slam' : 'heavy');
  });
}

/** 도끼 「휩쓸기」: 멈추지 않고 돌면서 걷는다 */
function whirl(pl: Player, c: Cast) {
  const reach = MAIN_FX.whirl.reach + (c.heavy ? 5 : 0);
  // 한 박자가 끝나도 이어서 돌 수 있게 조금 넉넉히
  pl.whirlUntil = c.time + c.ms + 60;
  pl.attackLockUntil = 0;
  const hits = pl.arena.playerStrike({ reach, halfAngle: Math.PI, angle: pl.facing, ...spec(c, 0.15) });
  landed(pl, c, hits, pl.x, pl.y);
  const scene = pl.scene;
  pl.skin?.spin(c.ms);
  scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1.4);
  const from = pl.sword.rotation;
  scene.tweens.add({ targets: pl.sword, rotation: from + Math.PI * 2, duration: c.ms, onComplete: () => pl.sword.setVisible(false) });
  fxOf(scene).play('spin', c.heavy ? 'fire' : 'earth', pl.x, pl.y - 3, { size: reach * 2.15, rot: pl.mainBeat * 1.9, ms: c.ms + 60, alpha: c.heavy ? 1 : 0.8 });
  if (c.heavy || pl.mainBeat % 2 === 0) sfx(c.heavy ? 'heavy' : 'swing');
  if (pl.mainBeat % 3 === 0) pl.dust(2);
}

/** 도끼 「투척 도끼」 */
function throwing(pl: Player, c: Cast) {
  const f = MAIN_FX.throw;
  pl.skin?.attack(Math.min(c.ms * 0.6, 260), pl.facing);
  let paid = false;
  flyAxe(pl, MAINS.throw.range, f.speed, c.heavy ? 1.4 : 1, (x, y, skip) => {
    const hits = pl.arena.playerBlast(x, y, f.radius + (c.heavy ? 4 : 0), { ...spec(c, 0.3, MAINS.throw.hits), skip });
    if (hits <= 0) return;
    if (!paid) landed(pl, c, hits, x, y);
    else pl.manaHit(false, false);
    paid = true;
  });
  sfx(c.heavy ? 'heavy' : 'swing');
}

/** 지팡이 들기 */
function raise(pl: Player, c: Cast) {
  pl.skin?.attack(Math.min(c.ms * 0.6, 260), pl.facing);
  pl.scene.tweens.killTweensOf(pl.sword);
  pl.sword.setVisible(true).setScale(1).setRotation(pl.facing - 0.5);
  pl.scene.tweens.add({ targets: pl.sword, rotation: pl.facing, duration: 120, onComplete: () => pl.sword.setVisible(false) });
}

/** 지팡이 「화염구」 */
function fireball(pl: Player, c: Cast) {
  const f = MAIN_FX.fireball;
  const ang = pl.facing;
  const scene = pl.scene;
  raise(pl, c);
  sfx('bolt');
  const img = fxOf(scene).orb('fire', pl.x + Math.cos(ang) * 6, pl.y - 6 + Math.sin(ang) * 6, ang, c.heavy ? 44 : 30);
  const step = () => {
    if (!settings.lowFx && Math.random() < 0.5) {
      const p = scene.add.image(img.x, img.y, 'px').setTint(0xffb050).setDepth(8999);
      scene.tweens.add({ targets: p, alpha: 0, y: p.y - 4, duration: 200, onComplete: () => p.destroy() });
    }
    return !!pl.arena.nearestEnemy(img.x, img.y + 4, 13);
  };
  fly(pl, img, ang, f.speed, MAINS.fireball.range, step, () => {
    const r = c.heavy ? f.heavyRadius : f.radius;
    const x = img.x;
    const y = img.y + 4;
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(c, 0.5), onHit: (e) => e.alive && pl.arena.techDot(e, 'fire', f.burnPerSec, f.burnMs) });
    landed(pl, c, hits, x, y);
    if (c.heavy) fxOf(scene).explode(x, y, r, 'fire', 0xffa040);
    else fxOf(scene).play('blast', 'fire', x, y - 3, { size: r * 2.2 });
    if (c.heavy) sfx('blast');
  });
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
    const hits = pl.arena.playerBlast(x, y, 99, spec(c, 0.2), e);
    if (done.size === 1) landed(pl, c, hits, x, y);
    px = x;
    py = y - 4;
    if (left <= 1) return;
    const next = pl.arena.enemiesNear(x, y, f.range).find((n) => !done.has(n) && !n.untargetable);
    if (next) scene.time.delayedCall(50, () => next.alive && jump(next, left - 1));
  };
  jump(first, c.heavy ? f.heavyJumps : f.jumps);
}

/** 지팡이 「서리 장판」 */
function frost(pl: Player, c: Cast) {
  const f = MAIN_FX.frost;
  const scene = pl.scene;
  const r = c.heavy ? f.heavyRadius : f.radius;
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
    const hits = pl.arena.playerBlast(x, y, r, { ...spec(c, 0, f.ticks), heavy: c.heavy && n === 1, onHit: (e) => e.slow(f.slow, f.slowMs) });
    if (n === 1) landed(pl, c, hits, x, y);
    else if (hits > 0) pl.manaHit(false, false);
    fxOf(scene).play('ice', 'ice', x, y - 5, { size: r * (n === 1 ? 1.9 : 1.5), depth: y + 3, alpha: n === 1 ? 1 : 0.7 });
  };
  tick();
  scene.time.addEvent({ delay: f.tickMs, repeat: f.ticks - 2, callback: tick });
  scene.tweens.add({ targets: field, alpha: 0, duration: 220, delay: f.tickMs * (f.ticks - 1) + 140, onComplete: () => field.destroy() });
}
