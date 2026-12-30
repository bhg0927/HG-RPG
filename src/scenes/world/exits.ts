/**
 * 길: 출구 표시, 막힌 길, 지역 이동 확인, 귀환
 */
import { tidyKey } from '../cute';
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { TILE } from '../../config';
import { GATES, MAPS, type MapId, NPC_CHARS, SOLID, tileAt } from '../../data/maps';
import { controls } from '../../input/controls';
import { run } from '../../state/game';
import { HEAD_START_FROM } from '../../systems/deepRun';
import { type BossFlag, blockedAdvice } from '../../systems/journal';
import { blockedLook, canRecall, entryArrive } from '../../systems/travel';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';

/** 귀환 주문 시간 */
export const RECALL_MS = 1500;
const entryArriveOf = (id: MapId) => (id === 'deep' ? 'a' : entryArrive(id));

/**
 * 출구를 눈에 보이게: 막힌 출구엔 장애물(가시덤불 · 잔해 · 불어난 물 · 용암),
 * 열린 바깥 출구엔 이정표 (가본 곳이면 지역 이름, 아니면 ???)
 */
export function markExits(world: WorldScene) {
  const m = world.map;
  const H = m.rows.length;
  const W = m.rows[0].length;
  const seen = new Set<string>();
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const ch = m.rows[ty][tx];
      const exit = m.exits[ch];
      if (!exit || seen.has(`${tx},${ty}`)) continue;
      // 같은 글자로 이어진 출구 칸을 한 묶음으로
      const cells: [number, number][] = [];
      const stack: [number, number][] = [[tx, ty]];
      seen.add(`${tx},${ty}`);
      while (stack.length) {
        const [x, y] = stack.pop()!;
        cells.push([x, y]);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (tileAt(m, nx, ny) !== ch || seen.has(`${nx},${ny}`)) continue;
          seen.add(`${nx},${ny}`);
          stack.push([nx, ny]);
        }
      }
      if (exit.requires && !run.save.flags[exit.requires]) blockExit(world, exit.to, exit.requires, cells);
      else if (m.floor === '.') signExit(world, exit.to, exit.depth, cells, W, H);
    }
  }
}

export function blockExit(world: WorldScene, to: MapId, requires: BossFlag, cells: [number, number][]) {
  // 자물쇠: 지나가는 길이 아니라 "나중에 올 곳"이라는 표시
  const cx = (Math.min(...cells.map((c) => c[0])) + Math.max(...cells.map((c) => c[0])) + 1) * TILE / 2;
  const top = Math.min(...cells.map((c) => c[1])) * TILE;
  const lock = world.add
    .text(cx, top - 2, '🔒', { fontFamily: 'system-ui, sans-serif', fontSize: '12px' })
    .setOrigin(0.5, 1)
    .setResolution(6)
    .setDepth(9000);
  world.tweens.add({ targets: lock, y: lock.y - 3, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
  const parts: Phaser.GameObjects.GameObject[] = [lock];
  world.blocked.push({ to, requires, parts, cells: cells.map(([x, y]) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 })), cx, top, near: false, bubble: null });
  for (const [x, y] of cells) {
    const px = x * TILE;
    const py = y * TILE;
    if (to === 'swamp' || to === 'volcano') {
      // 바닥을 덮는 물 · 용암
      const key = to === 'swamp' ? `water${(x + y) % 2}` : `lava${(x * 3 + y) % 2}`;
      const img = world.add.image(px, py, world.lpc ? tidyKey(world, to === 'swamp' ? 'lpc-water' : 'lpc-lava') : key).setOrigin(0, 0).setDepth(1.1);
      img.setDisplaySize(TILE, TILE);
      parts.push(img);
      if (world.map.tint) img.setTint(world.map.tint);
    } else {
      const img = world.add.image(px + TILE / 2, py + TILE, world.lpc ? tidyKey(world, 'lpc-boulder', true) : to === 'forest' ? 'thorns' : 'rubble').setOrigin(0.5, 1).setDepth(py + TILE);
      img.setDisplaySize(TILE, TILE);
      parts.push(img);
      if (world.map.tint) img.setTint(world.map.tint);
    }
  }
}

/** 막힌 길이 열렸다: 자물쇠와 바위를 치운다 */
export function unblock(world: WorldScene, requires: BossFlag) {
  world.blocked = world.blocked.filter((b) => {
    if (b.requires !== requires) return true;
    world.tweens.killTweensOf(b.parts);
    for (const p of b.parts) p.destroy();
    b.bubble?.destroy();
    return false;
  });
}

export function signExit(world: WorldScene, to: MapId, depth: number | undefined, cells: [number, number][], W: number, H: number) {
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const side = x0 === 0 ? 'left' : x1 === W - 1 ? 'right' : y0 === 0 ? 'top' : y1 === H - 1 ? 'bottom' : null;
  if (!side) return; // 동굴 · 계단은 그림만으로도 보인다
  const tries: [number, number][] =
    side === 'left' ? [[x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x1 + 1, y0]]
      : side === 'right' ? [[x0 - 1, y0 - 1], [x0 - 1, y1 + 1], [x0 - 1, y0]]
        : side === 'top' ? [[x0 - 1, y1 + 1], [x1 + 1, y1 + 1], [x0, y1 + 1]]
          : [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x0, y0 - 1]];
  const free = (cx: number, cy: number) => {
    const c = tileAt(world.map, cx, cy);
    return !SOLID.has(c) && !world.map.exits[c] && !GATES.includes(c) && !NPC_CHARS[c];
  };
  const spot = tries.find(([cx, cy]) => free(cx, cy));
  if (!spot) return;
  const known = to === 'town' || (to !== 'deep' && run.save.visited.includes(to));
  const name = to === 'deep' ? `시련의 굴 ${depth ?? 1}층` : known ? MAPS[to].name : '???';
  const arrow = { left: '←', right: '→', top: '↑', bottom: '↓' }[side];
  const sx = spot[0] * TILE + TILE / 2;
  const sy = spot[1] * TILE + TILE;
  world.add.image(sx, sy, world.lpc ? tidyKey(world, 'lpc-sign', true) : 'signpost').setOrigin(0.5, 1).setDepth(sy).setScale(world.lpc ? 0.5 : 1);
  world.add
    .text(sx, sy - 16, `${arrow} ${name}`, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: known ? '#ffe9b0' : '#c9b48a', stroke: '#000000', strokeThickness: 2 })
    .setOrigin(0.5, 1)
    .setResolution(6)
    .setDepth(9000);
}

/** 막힌 출구 가까이 가면: 무엇이 막았나 → 무엇을 잡아야 열리나 → 그럼 지금은 무엇부터 */
export function updateBlocked(world: WorldScene) {
  const p = world.player;
  for (const b of world.blocked) {
    const d = Math.min(...b.cells.map((c) => Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y)));
    if (!b.near && d < 64) {
      b.near = true;
      const adv = blockedAdvice(b.requires, run.save.flags, run.save.deepest);
      const t = world.add
        .text(b.cx, b.top - 12, `${blockedLook(b.to)}.\n${adv.later}\n${adv.next}\n(메뉴 → 수첩)`, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '6px',
          color: adv.isNow ? '#c8ffb0' : '#ffe9b0',
          backgroundColor: adv.isNow ? 'rgba(18,36,16,0.9)' : 'rgba(24,16,10,0.9)',
          padding: { x: 4, y: 3 },
          lineSpacing: 1,
          wordWrap: { width: 120, useAdvancedWrap: true },
        })
        .setOrigin(0.5, 1)
        .setResolution(6)
        .setDepth(9200)
        .setAlpha(0);
      // 지도 밖으로 나가지 않게
      const W = world.map.rows[0].length * TILE;
      t.x = Phaser.Math.Clamp(b.cx, t.width / 2 + 2, W - t.width / 2 - 2);
      if (t.y - t.height < 2) t.setOrigin(0.5, 0).setY(b.top + TILE + 4);
      world.tweens.add({ targets: t, alpha: 1, duration: 200 });
      b.bubble = t;
    } else if (b.near && d > 90) {
      b.near = false;
      const t = b.bubble;
      b.bubble = null;
      if (t) world.tweens.add({ targets: t, alpha: 0, duration: 250, onComplete: () => t.destroy() });
    }
  }
}

export function checkExits(world: WorldScene) {
  const p = world.player;
  const g = world.returnGate;
  if (g && Phaser.Math.Distance.Between(p.x, p.y, g.x, g.y) < 10) {
    const d = g.dest;
    world.returnGate = null;
    world.travel(d.map, d.map === 'deep' ? 'a' : entryArriveOf(d.map), d.depth, d.map === 'deep' ? undefined : { x: d.x, y: d.y });
    return;
  }
  if (world.portal && Phaser.Math.Distance.Between(p.x, p.y, world.portal.x, world.portal.y) < 10) {
    world.travel('town', 'a');
    return;
  }
  const ch = tileAt(world.map, Math.floor(p.x / TILE), Math.floor(p.y / TILE));
  const exit = world.map.exits[ch];
  if (!exit) {
    world.deepAsked = false;
    return;
  }
  if (exit.requires && !run.save.flags[exit.requires]) {
    // 보스를 잡기 전엔 막혀 있다: 왔던 쪽으로 밀어낸다
    const cx = Math.floor(p.x / TILE) * TILE + TILE / 2;
    const cy = Math.floor(p.y / TILE) * TILE + TILE / 2;
    const W = world.map.rows[0].length * TILE;
    if (cx < TILE * 2) p.x += 6;
    else if (cx > W - TILE * 2) p.x -= 6;
    else p.y += cy < TILE * 3 || world.map.open ? 6 : -6; // 넓은 지도의 굴은 위쪽으로 뚫려 있다
    if (world.time.now - world.lockWarnedAt > 2500) {
      world.lockWarnedAt = world.time.now;
      const adv = blockedAdvice(exit.requires, run.save.flags, run.save.deepest);
      ui.toast(`${blockedLook(exit.to)}. ${adv.later.replace('🔒 ', '')} ${adv.next}`, 'warn');
    }
    return;
  }
  // 굴 입구: 고를 것이 있으면 묻는다 (닫으면 입구에서 벗어났다 다시 들어올 때까지 안 묻는다)
  if (exit.to === 'deep' && !world.map.depth && (run.save.deep || run.save.deepest >= HEAD_START_FROM)) {
    if (!world.deepAsked) {
      world.deepAsked = true;
      controls.moveX = controls.moveY = 0;
      ui.deepGate();
    }
    return;
  }
  world.travel(exit.to, exit.arrive, exit.depth);
}

export function updateRecall(world: WorldScene, time: number) {
  if (controls.recallQueued) {
    controls.recallQueued = false;
    if (!canRecall(world.map.id, world.map.safe)) {
      ui.toast('이미 요새 안');
    } else if (!world.recall) {
      const p = world.player;
      const fx = world.add.ellipse(p.x, p.y + 2, 10, 5, 0x5ab0ff, 0.55).setDepth(p.y + 50).setStrokeStyle(1, 0xbfe2ff, 0.9);
      world.tweens.add({ targets: fx, width: 30, height: 15, duration: RECALL_MS, ease: 'Sine.easeIn' });
      p.setTint(0xbfe2ff);
      world.recall = { until: time + RECALL_MS, hp: run.hp, fx };
      sfx('recall');
      ui.toast(world.practice ? '연습 중단 중… (움직이거나 맞으면 끊김)' : '귀환 주문 영창… (움직이거나 맞으면 끊김)');
    }
  }
  const r = world.recall;
  if (!r) return;
  const p = world.player;
  r.fx.setPosition(p.x, p.y + 2);
  const moving = Math.hypot(controls.moveX, controls.moveY) > 0.2;
  if (moving || run.hp < r.hp) {
    r.fx.destroy();
    p.restoreTint();
    world.recall = null;
    ui.toast('귀환 중단', 'warn');
    return;
  }
  if (time < r.until) return;
  r.fx.destroy();
  world.recall = null;
  if (world.practice) return world.travel('town', 'a');
  run.save.portal = { map: world.map.id, depth: world.map.depth, x: Math.round(p.x), y: Math.round(p.y) };
  if (!world.map.depth) delete run.save.portal.depth;
  if (world.map.open) run.save.portal.rev = world.map.open.rev;
  world.cameras.main.flash(200, 120, 180, 255);
  world.travel('town', 'a');
}

/** 요새: 귀환한 적이 있으면 떠났던 자리로 가는 푸른 문 */
export function spawnReturnGate(world: WorldScene) {
  const dest = run.save.portal;
  if (!dest) return;
  const a = world.player;
  const x = a.x - TILE * 1.5;
  const y = a.y + TILE * 2;
  const gfx = world.add.ellipse(x, y, 20, 10, 0x5ab0ff, 0.75).setDepth(1.5);
  world.tweens.add({ targets: gfx, alpha: 0.4, scaleX: 1.15, yoyo: true, repeat: -1, duration: 700 });
  const name = dest.map === 'deep' ? `시련의 굴 지하 ${dest.depth}층` : MAPS[dest.map].name;
  world.add
    .text(x, y - 10, `↩ ${name}`, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#bfe2ff', stroke: '#000000', strokeThickness: 2 })
    .setOrigin(0.5, 1)
    .setResolution(6)
    .setDepth(9000);
  world.returnGate = { x, y, dest };
}
