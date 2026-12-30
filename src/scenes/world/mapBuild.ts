/**
 * 지도 그리기: 바닥 · 벽 · 집 · 장식
 */
import { trapTex } from './hazards';
import Phaser from 'phaser';
import { TILE, TRAP, VENT } from '../../config';
import { findChar, GATES, SOLID, tileAt } from '../../data/maps';
import { settings } from '../../input/controls';
import { fireTex, tidy } from '../cute';
import { DARKNESS } from '../fx';
import { LpcWorld, lpcReady } from '../lpc';
import { seededRng } from '../../systems/loot';
import { run } from '../../state/game';
import { townLook } from '../../systems/services';
import type { Gate, WorldScene } from '../WorldScene';

/** 바닥을 한 장의 그림(RenderTexture)으로 굽고, 막힌 칸에 충돌 상자를 만든다. 도착 위치를 돌려준다 */
export function buildMap(world: WorldScene): { x: number; y: number } {
  const m = world.map;
  const H = m.rows.length;
  const W = m.rows[0].length;
  world.physics.world.setBounds(0, 0, W * TILE, H * TILE);
  if (m.open && m.art === 'lpc' && lpcReady(world)) {
    // 넓은 지도: 바닥 · 나무 · 충돌은 구역마다 (lpcOpen.ts, world/open.ts)
    world.lpc = new LpcWorld(world, m);
    const at = findChar(m, world.startInfo.arrive) ?? findChar(m, 'a')!;
    return { x: at.tx * TILE + TILE / 2, y: at.ty * TILE + TILE * 0.7 };
  }
  const rt = world.add.renderTexture(0, 0, W * TILE, H * TILE).setOrigin(0, 0).setDepth(0);
  const rnd = seededRng(m.id.length * 977 + H * 31 + W);
  const floorKey = () => (m.floor === 'w' ? (rnd() < 0.3 ? 'stone1' : 'stone0') : rnd() < 0.08 ? 'flowers' : `grass${Math.floor(rnd() * 3)}`);
  let arrival = { x: (W * TILE) / 2, y: (H * TILE) / 2 };

  rt.beginDraw();
  // 1단계: 바닥
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const ch = m.rows[ty][tx];
      const px = tx * TILE;
      const py = ty * TILE;
      let key: string;
      if (ch === ',') key = 'flowers';
      else if (ch === ':') key = rnd() < 0.15 ? 'dirt2' : 'dirt';
      else if (ch === '=') key = 'bridge';
      else if (ch === '~') key = `water${(tx + ty) % 2}`;
      else if (ch === '&') key = `lava${(tx * 3 + ty) % 2}`;
      else if (ch === '#') key = 'wall';
      else if (ch === 'X') key = tileAt(m, tx, ty + 1) === 'X' ? 'dwall-top' : 'dwall-face';
      else if (ch === 'H') key = houseKey(world, tx, ty);
      else if (ch === 'O' || ch === 'Q') key = 'cave';
      else if (ch === '>') key = 'stairs-down';
      else if (ch === 'Z') key = floorKey();
      else if (m.exits[ch]) key = m.floor === 'w' ? 'stairs' : 'dirt';
      else key = floorKey();
      rt.batchDrawFrame(key, undefined, px, py);
      if (ch === world.startInfo.arrive) arrival = { x: px + TILE / 2, y: py + TILE * 0.7 };
    }
  }
  // 2단계: 바닥 위 물건
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const ch = m.rows[ty][tx];
      const px = tx * TILE;
      const py = ty * TILE;
      if (ch === 'R') rt.batchDrawFrame('rock', undefined, px, py);
      else if (ch === 'B') rt.batchDrawFrame('bush', undefined, px, py);
      else if (ch === 'F') rt.batchDrawFrame('fence', undefined, px, py);
      else if (ch === 'P') rt.batchDrawFrame('pillar', undefined, px, py);
      else if (ch === 'W') rt.batchDrawFrame('well', undefined, px, py);
      else if (ch === 'r') rt.batchDrawFrame('rail-v', undefined, px, py);
      else if (ch === 'h') rt.batchDrawFrame('rail-h', undefined, px, py);
      else if (ch === '%') rt.batchDrawFrame('poison', undefined, px, py);
    }
  }
  // 3단계: 바닥 장식 (풀포기·자갈·금 간 돌…) + 벽 아래 그늘 → 같은 타일이 반복돼 보이지 않게
  const decor = decorKeys(world);
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const ch = m.rows[ty][tx];
      if (SOLID.has(ch) || ch === '~' || ch === '&' || ch === '=' || ch === '%' || m.exits[ch]) continue;
      const px = tx * TILE;
      const py = ty * TILE;
      if (rnd() < 0.13) {
        const d = decor[Math.floor(rnd() * decor.length)];
        rt.batchDrawFrame(d.key, undefined, px, py, d.alpha);
      }
      const up = tileAt(m, tx, ty - 1);
      if (up && SOLID.has(up) && up !== '~' && up !== '&') rt.batchDrawFrame('ao-top', undefined, px, py);
      const left = tileAt(m, tx - 1, ty);
      if (left && (left === '#' || left === 'X' || left === 'H')) rt.batchDrawFrame('ao-left', undefined, px, py);
      const right = tileAt(m, tx + 1, ty);
      if (right && (right === '#' || right === 'X' || right === 'H')) rt.batchDrawFrame('ao-right', undefined, px + TILE - 4, py);
    }
  }
  rt.endDraw();
  if (m.tint) rt.setTint(m.tint);
  if (m.art === 'lpc' && lpcReady(world)) {
    rt.setVisible(false);
    world.lpc = new LpcWorld(world, m, m.id === 'town' ? townLook(run.save.flags) : null);
  }

  // 가시 함정 (칸마다 박자를 조금씩 어긋나게)
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const tc = m.rows[ty][tx];
      if (tc !== 'x' && tc !== '*') continue;
      const vent = tc === '*';
      const cyc = vent ? VENT.cycleMs : TRAP.cycleMs;
      const img = world.add.image(tx * TILE, ty * TILE, vent && world.lpc ? fireTex(world, 'vent-down') : trapTex(world, `${world.lpc ? 'lpc-' : ''}${vent ? 'vent' : 'spike'}`, 'down')).setOrigin(0, 0).setDepth(1.2);
      if (world.lpc) img.setScale(0.5);
      world.traps.push({ img, vent, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, phase: ((tx * 5 + ty * 3) % 4) * (cyc / 4), hitCycle: -1 });
    }
  }

  // 요새로 가는 푸른 문
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (m.rows[ty][tx] !== 'Z') continue;
      const gfx = world.add.ellipse(tx * TILE + 8, ty * TILE + 10, 14, 7, 0x5ab0ff, 0.75).setDepth(1.5);
      world.tweens.add({ targets: gfx, alpha: 0.4, scaleX: 1.15, yoyo: true, repeat: -1, duration: 700 });
    }
  }

  // 빛: 푸른 문 · 용암 · 분화구 · 던전 벽 횃불 (어두운 지역에서 어둠을 지운다)
  const dark = !world.lpc && !settings.lowFx && !!DARKNESS[m.id];
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const ch = m.rows[ty][tx];
      const cx = tx * TILE + TILE / 2;
      const cy = ty * TILE + TILE / 2;
      if (ch === 'Z') world.staticLights.push({ x: cx, y: cy, r: 26 });
      else if (ch === '&' && (tx + ty) % 2 === 0) world.staticLights.push({ x: cx, y: cy, r: 22, flicker: true });
      else if (ch === '*') world.staticLights.push({ x: cx, y: cy, r: 18, flicker: true });
      else if (dark && ch === 'X' && tileAt(m, tx, ty + 1) !== 'X' && tileAt(m, tx, ty + 1) !== undefined && (tx * 7 + ty * 3) % 5 === 0) {
        // 벽 앞면에 횃불
        const below = tileAt(m, tx, ty + 1)!;
        if (SOLID.has(below)) continue;
        const torch = world.add.image(cx, ty * TILE + 9, 'torch').setDepth(ty * TILE + TILE + 0.5);
        world.time.addEvent({ delay: 160 + ((tx * 13) % 7) * 20, loop: true, callback: () => torch.setTexture(torch.texture.key === 'torch' ? 'torch-w' : 'torch') });
        const glow = world.add.image(cx, ty * TILE + 6, 'glow').setTint(0xff9a40).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setScale(1.1).setDepth(ty * TILE + TILE + 0.6);
        world.tweens.add({ targets: glow, alpha: 0.3, scale: 0.95, yoyo: true, repeat: -1, duration: 260 + (tx % 5) * 40 });
        world.staticLights.push({ x: cx, y: ty * TILE + 12, r: 46, flicker: true });
      }
    }
  }

  // 나무: 위로 솟아 있어서 따로 (플레이어가 뒤로 가려질 수 있게)
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (world.lpc || m.rows[ty][tx] !== 'T') continue;
      const bottom = ty * TILE + TILE;
      const key = (tx * 7 + ty * 13) % 5 === 0 ? 'tree2' : 'tree';
      const tree = world.add.image(tx * TILE + TILE / 2, bottom, key).setOrigin(0.5, 1).setDepth(bottom);
      if (m.tint) tree.setTint(m.tint);
      // 바깥쪽 나무에만 그림자 (숲 안쪽은 겹쳐서 지저분해진다)
      const ring = ['T', '#'].includes(tileAt(m, tx, ty + 1) ?? '#');
      if (!ring) world.add.image(tx * TILE + TILE / 2 + 2, bottom - 1, 'shadow').setScale(1.5, 1.3).setDepth(1);
    }
  }

  // 충돌: 막힌 칸을 가로로 이어 붙여 상자 수를 줄인다
  for (let ty = 0; ty < H; ty++) {
    let start = -1;
    for (let tx = 0; tx <= W; tx++) {
      const solid = tx < W && SOLID.has(m.rows[ty][tx]);
      if (solid && start < 0) start = tx;
      if (!solid && start >= 0) {
        addSolid(world, start * TILE, ty * TILE, (tx - start) * TILE, TILE);
        start = -1;
      }
    }
  }

  // 철창
  for (const g of GATES) {
    const gate: Gate = { zones: [], images: [], open: false };
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        if (m.rows[ty][tx] !== g) continue;
        gate.zones.push(addSolid(world, tx * TILE, ty * TILE, TILE, TILE));
        const bars = world.lpc ? world.add.image(tx * TILE, (ty + 1) * TILE, 'lpc-dungeon', 'bars').setOrigin(0, 1).setScale(0.5) : world.add.image(tx * TILE, ty * TILE, 'gate').setOrigin(0, 0);
        gate.images.push(tidy(bars, false).setDepth(ty * TILE + TILE));
      }
    }
    if (gate.zones.length) world.gates.set(g, gate);
  }
  return arrival;
}

/** 집 칸: 맨 윗줄 지붕 / 가운데 지붕 / 앞벽(가운데는 문, 사이사이 창문) */
export function houseKey(world: WorldScene, tx: number, ty: number): string {
  const m = world.map;
  let l = tx;
  let r = tx;
  while (tileAt(m, l - 1, ty) === 'H') l--;
  while (tileAt(m, r + 1, ty) === 'H') r++;
  const pos = tx === l ? 'l' : tx === r ? 'r' : 'm';
  if (tileAt(m, tx, ty + 1) !== 'H') {
    if (tx === Math.floor((l + r) / 2)) return 'house-door';
    if (pos === 'm') return 'house-window';
    return `hwall-${pos}`;
  }
  return tileAt(m, tx, ty - 1) === 'H' ? `roof2-${pos}` : `roof-${pos}`;
}

/** 지역에 맞는 바닥 장식 */
export function decorKeys(world: WorldScene): { key: string; alpha: number }[] {
  const id = world.map.id;
  if (world.map.floor === 'w') {
    const base = [
      { key: 'dec-crack', alpha: 0.35 },
      { key: 'dec-pebbles', alpha: 0.9 },
    ];
    if (id === 'mine' || id === 'quarry' || id === 'deep' || id === 'den') base.push({ key: 'dec-bones', alpha: 0.85 });
    if (id === 'lair') base.push({ key: 'dec-moss', alpha: 0.9 });
    return base;
  }
  if (id === 'forest') return [{ key: 'dec-leaves', alpha: 0.9 }, { key: 'dec-tuft', alpha: 0.9 }, { key: 'dec-pebbles', alpha: 0.8 }];
  if (id === 'swamp' || id === 'lair') return [{ key: 'dec-moss', alpha: 0.9 }, { key: 'dec-tuft', alpha: 0.8 }];
  if (id === 'volcano' || id === 'peak') return [{ key: 'dec-crack', alpha: 0.45 }, { key: 'dec-pebbles', alpha: 0.9 }];
  return [{ key: 'dec-tuft', alpha: 0.95 }, { key: 'dec-tuft', alpha: 0.95 }, { key: 'dec-pebbles', alpha: 0.85 }];
}

export function addSolid(world: WorldScene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone {
  const z = world.add.zone(x + w / 2, y + h / 2, w, h);
  world.physics.add.existing(z, true);
  world.solids.add(z);
  return z;
}
