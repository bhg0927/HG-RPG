/**
 * 바닥 위험: 독 웅덩이, 함정
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { POISON, TILE, TRAP, VENT } from '../../config';
import { tileAt } from '../../data/maps';
import { fireTex, tidyKey } from '../cute';
import type { WorldScene } from '../WorldScene';
import { tierScale } from './spawns';

export function updatePoison(world: WorldScene, time: number) {
  // 사라질 웅덩이 정리
  if (world.pools.length) {
    world.pools = world.pools.filter((pl) => {
      if (time < pl.until) return true;
      world.tweens.add({ targets: pl.gfx, alpha: 0, duration: 300, onComplete: () => pl.gfx.destroy() });
      return false;
    });
  }
  if (time < world.poisonTickAt) return;
  world.poisonTickAt = time + POISON.tickMs;
  const p = world.player;
  if (p.dead) return;
  const pool = world.pools.find((pl) => Phaser.Math.Distance.Between(pl.x, pl.y, p.x, p.y) <= pl.r);
  if (pool) {
    p.hurtTrap(pool.atk, p.x, p.y);
    return;
  }
  if (tileAt(world.map, Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === '%') {
    p.hurtTrap(Math.round(POISON.tileAtk * tierScale(world).atk), p.x, p.y);
  }
}

/** 가시는 새 그림 지도에서 다듬은 것으로 (불구멍은 fireTex 가 이미 고른다) */
export const trapTex = (world: WorldScene, art: string, to: 'down' | 'up') => (art === 'lpc-spike' ? tidyKey(world, `${art}-${to}`) : `${art}-${to}`);

export function updateTraps(world: WorldScene, time: number) {
  if (!world.traps.length) return;
  const p = world.player;
  for (const t of world.traps) {
    const cfg = t.vent ? VENT : TRAP;
    const art = t.vent && world.lpc ? fireTex(world, 'vent') : `${world.lpc ? 'lpc-' : ''}${t.vent ? 'vent' : 'spike'}`;
    const down = trapTex(world, art, 'down');
    const upKey = trapTex(world, art, 'up');
    const up0 = cfg.cycleMs - cfg.upMs;
    const warn0 = up0 - cfg.warnMs;
    const local = (time + t.phase) % cfg.cycleMs;
    const cycle = Math.floor((time + t.phase) / cfg.cycleMs);
    if (local >= up0) {
      if (t.img.texture.key !== upKey) {
        t.img.setTexture(upKey).clearTint();
        if (t.vent) t.img.setOrigin(0, 0.5).setDepth(t.y + 8);
        if (Phaser.Math.Distance.Between(t.x, t.y, p.x, p.y) < 70) {
          world.cameras.main.shake(40, 0.0015);
          if (t.vent) sfx('vent');
        }
      }
      // 불기둥은 한 칸 반 크기
      const reach = t.vent ? 10 : 8;
      if (t.hitCycle !== cycle && !p.dead && Math.abs(p.x - t.x) < reach && Math.abs(p.y - t.y) < reach) {
        t.hitCycle = cycle;
        p.hurtTrap(Math.round(cfg.atk * tierScale(world).atk), t.x, t.y - 6);
      }
    } else if (local >= warn0) {
      if (t.img.texture.key !== down) t.img.setTexture(down).setOrigin(0, 0).setDepth(1.2);
      t.img.setTint(Math.floor(local / 110) % 2 ? 0xff5040 : 0xffffff);
    } else if (t.img.texture.key !== down || t.img.isTinted) {
      t.img.setTexture(down).setOrigin(0, 0).setDepth(1.2).clearTint();
    }
  }
}
