/**
 * 룬 공명 · 전설 룬 가운데 맞히거나 구를 때 도는 것 (v1.3 R3). 수치는 data/runeBonds.ts.
 * 적이 죽을 때 도는 것은 scenes/world/combat.ts 의 runeKill.
 */
import { LEGEND_FX, RESO_FX } from '../../data/runeBonds';
import { fxOf } from '../../fx/fx';
import { currentMainFx } from '../../state/game';
import type { Enemy } from '../Enemy';
import type { Player } from '../Player';
import type { Cast } from './mainCast';

/** 적마다 얼마에 한 번 (효과마다 따로) */
const lastAt = { pin: new WeakMap<Enemy, number>(), jolt: new WeakMap<Enemy, number>(), bog: new WeakMap<Enemy, number>() };
function every(kind: keyof typeof lastAt, e: Enemy, now: number, ms: number): boolean {
  if (now - (lastAt[kind].get(e) ?? -1e9) < ms) return false;
  lastAt[kind].set(e, now);
  return true;
}

/** 둘레의 적을 느리게 (살얼음 · 전설 서리) */
function chillAround(pl: Player, x: number, y: number, f: { radius: number; slow: number; ms: number }) {
  for (const e of pl.arena.enemiesNear(x, y, f.radius)) if (!e.untargetable) e.slow(f.slow, f.ms);
  fxOf(pl.scene).play('shock', 'ice', x, y, { size: f.radius * 2, depth: 1.8, alpha: 0.8 });
}

/** 전설 서리: 언 적이 풀리는 순간 */
export function thawBurst(pl: Player, e: Enemy, ms: number) {
  pl.scene.time.delayedCall(ms, () => {
    if (!pl.dead && pl.active && e.active) chillAround(pl, e.x, e.y, LEGEND_FX.frost);
  });
}

/** 전설 감전: 하던 행동이 끊긴다 */
export function jolt(pl: Player, e: Enemy) {
  const f = LEGEND_FX.shock;
  if (every('jolt', e, pl.scene.time.now, f.everyMs)) e.stun(f.stunMs);
}

/** 전설 관통: 여럿을 꿰뚫었으면 마지막 적이 묶인다 */
export function pinLast(pl: Player, c: Cast) {
  if (c.rx.legend !== 'pierce' || c.hit.size < 2) return;
  const f = LEGEND_FX.pierce;
  const e = [...c.hit].pop()!;
  if (e.alive && every('pin', e, pl.scene.time.now, f.everyMs)) e.stun(f.stunMs);
}

/** 독늪: 다 쌓인 독이 둘레로 한 칸씩 */
export function bogSpread(pl: Player, from: Enemy, give: (e: Enemy) => void) {
  const f = RESO_FX.bog;
  if (!every('bog', from, pl.scene.time.now, f.everyMs)) return;
  const near = pl.arena.enemiesNear(from.x, from.y, f.range).filter((e) => e !== from && !e.untargetable).slice(0, f.targets);
  if (!near.length) return;
  for (const e of near) give(e);
  fxOf(pl.scene).play('shock', 'arcane', from.x, from.y, { size: f.range * 2, depth: 1.8, alpha: 0.7, tint: 0x8ee05a });
}

/** 빙렬: 여진에 닿은 언 적에게서 얼음 파편 */
export function icicles(pl: Player, c: Cast, frozen: Enemy[]) {
  const f = RESO_FX.icicle;
  const e = frozen[0];
  if (!e) return;
  pl.arena.playerBlast(e.x, e.y, f.radius, { mult: c.mult * f.mult, heavy: false, knock: 0.3, proc: false, skip: new Set(frozen) });
  const fx = fxOf(pl.scene);
  fx.shards(e.x, e.y - 4, f.radius * 0.7, 12);
  fx.play('ice', 'ice', e.x, e.y - 5, { size: f.radius * 1.5, depth: e.y + 3 });
}

/** 구르기를 시작한 자리 */
export function rollStart(pl: Player) {
  if (currentMainFx().reso === 'thinice') chillAround(pl, pl.x, pl.y, RESO_FX.thinice);
}

/** 구르기를 끝낸 자리 */
export function rollEnd(pl: Player, time: number) {
  const rx = currentMainFx();
  if (rx.reso === 'thinice') chillAround(pl, pl.x, pl.y, RESO_FX.thinice);
  if (rx.legend === 'light') pl.lightUntil = time + LEGEND_FX.light.ms;
  if (rx.legend === 'charge' && time >= pl.rollChargeAt) {
    pl.rollChargeAt = time + LEGEND_FX.charge.everyMs;
    pl.rollCharged = true;
  }
}
