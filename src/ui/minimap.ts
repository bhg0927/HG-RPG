/**
 * 넓은 지역의 작은 지도(왼쪽 위)와, 누르면 열리는 큰 지도.
 * 가 본 곳만 보이고, 출구와 지금 목표는 처음부터 표시한다.
 */
import { themeHtml } from './runeArt';
import { TILE } from '../config';
import type { MapDef } from '../data/maps';
import { VARIANTS } from '../data/variants';
import type { WorldScene } from '../scenes/WorldScene';
import type { RegionId } from '../data/items';
import { run } from '../state/game';
import { GIANTS } from '../data/giants';
import { REGIONAL, regionalFound } from '../systems/regional';
import { iconHtml } from './icons';
import { chestReady } from '../systems/explore';
import { currentGoal } from '../systems/journal';
import { esc, panel, show } from './panel';
import { arrow, DARK, dot, drawRegion, FOLK, mapKey, marks, paintRegion } from './regionMap';

/** 작은 지도에 담는 너비 (칸) */
const SPAN = 46;
const SIZE = 84;

const base = document.createElement('canvas');
let baseOf: MapDef | null = null;
let shownVersion = -1;

/** 새로 밝힌 곳이 있을 때만 다시 그린다 */
function paint(world: WorldScene): HTMLCanvasElement {
  const o = world.open!;
  if (baseOf !== world.map || shownVersion !== o.version) paintRegion(base, world.map, o.log.seen);
  baseOf = world.map;
  shownVersion = o.version;
  return base;
}

export class Minimap {
  private readonly el: HTMLElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly k = Math.min(3, window.devicePixelRatio || 1);
  private x = 0;
  private y = 0;
  private nextAt = 0;
  private on: boolean | null = null;

  constructor(private readonly root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud-map off';
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(SIZE * this.k);
    this.g = c.getContext('2d')!;
    this.el.append(c);
    root.append(this.el);
  }

  place(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
  }

  hit(px: number, py: number) {
    return Math.hypot(px - this.x - SIZE / 2, py - this.y - SIZE / 2) <= SIZE / 2 + 4;
  }

  update(world: WorldScene, now: number) {
    const on = !!world.open && !!world.player;
    if (on !== this.on) {
      this.on = on;
      this.el.classList.toggle('off', !on);
      this.root.parentElement?.classList.toggle('has-map', on);
    }
    if (!on || now < this.nextAt) return;
    this.nextAt = now + 120;
    const { g } = this;
    const S = g.canvas.width;
    const z = S / SPAN;
    const p = world.player;
    const px = p.x / TILE;
    const py = p.y / TILE;
    const img = paint(world);
    g.imageSmoothingEnabled = false;
    g.fillStyle = DARK;
    g.fillRect(0, 0, S, S);
    g.drawImage(img, S / 2 - px * z, S / 2 - py * z, img.width * z, img.height * z);
    const u = S / SIZE;
    for (const e of world.livingEnemies()) {
      if (!e.aggro && !(e.variant && (VARIANTS[e.variant].king || VARIANTS[e.variant].hunter))) continue;
      g.fillStyle = e.variant && VARIANTS[e.variant].hunter ? '#c08aff' : '#ff3b2f';
      g.fillRect(S / 2 + (e.x / TILE - px) * z - u, S / 2 + (e.y / TILE - py) * z - u, 2 * u, 2 * u);
    }
    for (const m of marks(world.map, world.open!.log)) {
      let dx = (m.x + 0.5 - px) * z;
      let dy = (m.y + 0.5 - py) * z;
      const d = Math.hypot(dx, dy);
      const max = S / 2 - 6 * u;
      if (d > max) {
        if (!m.pin) continue;
        dx *= max / d;
        dy *= max / d;
      }
      dot(g, S / 2 + dx, S / 2 + dy, m.r * 1.25 * u, m.color);
    }
    arrow(g, S / 2, S / 2, p.facing, 4.4 * u);
  }
}

/** 큰 지도 */
export function openBigMap(world: WorldScene) {
  const m = world.map;
  const o = world.open;
  if (!o || !m.open) return;
  const goal = currentGoal(run.save.flags, run.save.deepest);
  const left = m.open.chests.filter((c) => chestReady(o.log, c.id)).length;
  const region = m.id as RegionId;
  const has = (id: string) => run.save.codex.items.includes(id);
  const gear = `<div class="mapgear"><b>지역 한정 장비 ${regionalFound(region, run.save.codex.items)} / ${REGIONAL[region].length}</b><div>${REGIONAL[region].map((b) => `<span class="gem-box ${has(b.id) ? '' : 'none'}">${iconHtml(b.id)}</span>`).join('')}</div><small>상자 · 야영지 · 강적에게서 획득 (자세히: 메뉴 → 도감 → 장비)</small></div>`;
  show(
    `<h3>${esc(m.name)}</h3>
     <p class="note">찾은 곳 <b>${o.log.places.length} / ${m.open.places.length}</b> · 길잡이 돌 <b>${o.log.stones.length} / ${m.open.stones.length}</b> · 오늘 남은 상자 <b>${left} / ${m.open.chests.length}</b></p>
     <div class="bigmap"><canvas></canvas></div>
     ${mapKey([['#ff5fd0', '지금 목표'], ['#ffffff', '길'], ['#6ad0ff', '길잡이 돌'], ['#ff7a5a', '야영지'], ['#f3ead0', '명소'], ['#ffc93a', '열 수 있는 상자'], [FOLK, '사람 · 부탁'], ...(GIANTS[region] ? [['#a6f04a', '거인'] as [string, string]] : [])])}
     ${gear}${themeHtml(m.id)}
     <p class="muted small">목표: ${esc(goal.title)}</p>`,
    {},
    { closable: true, view: 'bigmap' },
  );
  const p = world.player;
  drawRegion(panel.querySelector<HTMLCanvasElement>('.bigmap canvas')!, m, o.log, { x: p.x / TILE, y: p.y / TILE, facing: p.facing });
}
