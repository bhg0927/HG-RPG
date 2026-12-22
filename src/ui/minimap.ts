/**
 * 넓은 지역의 작은 지도(왼쪽 위)와, 누르면 열리는 큰 지도.
 * 가 본 곳만 보이고, 출구와 지금 목표는 처음부터 표시한다.
 */
import { TILE } from '../config';
import type { MapDef } from '../data/maps';
import type { WorldScene } from '../scenes/WorldScene';
import { run } from '../state/game';
import { chestReady, SEEN_CELL } from '../systems/explore';
import { currentGoal, GOAL_EXIT } from '../systems/journal';
import { esc, panel, show } from './panel';

/** 작은 지도에 담는 너비 (칸) */
const SPAN = 46;
const SIZE = 84;
const COLOR: Record<string, string> = { T: '#2c5a34', '~': '#3f7fc0', '=': '#8a5f38', ':': '#c39a62', R: '#8d8f8c', Y: '#6e5138', ',': '#93b85c' };
const GRASS = '#7fac50';
const DARK = '#1b211c';

let baseOf: MapDef | null = null;
let base: HTMLCanvasElement;
let shownVersion = -1;

/** 1칸 = 1점 그림. 밝혀진 곳만 */
function paint(world: WorldScene): HTMLCanvasElement {
  const m = world.map;
  const o = world.open!;
  if (baseOf === m && shownVersion === o.version) return base;
  const W = m.rows[0].length;
  const H = m.rows.length;
  if (baseOf !== m) {
    base = document.createElement('canvas');
    base.width = W;
    base.height = H;
  }
  baseOf = m;
  shownVersion = o.version;
  const g = base.getContext('2d')!;
  g.fillStyle = DARK;
  g.fillRect(0, 0, W, H);
  const cw = Math.ceil(W / SEEN_CELL);
  for (const c of o.log.seen) {
    const x0 = (c % cw) * SEEN_CELL;
    const y0 = Math.floor(c / cw) * SEEN_CELL;
    for (let y = y0; y < Math.min(H, y0 + SEEN_CELL); y++) {
      for (let x = x0; x < Math.min(W, x0 + SEEN_CELL); x++) {
        const ch = m.rows[y][x];
        g.fillStyle = m.exits[ch] ? '#e8d8a8' : (COLOR[ch] ?? GRASS);
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  return base;
}

interface Mark {
  x: number;
  y: number;
  color: string;
  r: number;
  /** 화면 밖이면 가장자리에 붙인다 */
  pin?: boolean;
  label?: string;
}

export const exitNames = { v: '요새', O: '무너진 초소', Q: '시련의 굴', '<': '검은 숲', J: '안개 늪', U: '잿불 화산' } as Record<string, string>;

function marks(world: WorldScene): Mark[] {
  const m = world.map;
  const o = world.open!;
  const out: Mark[] = [];
  const goalExit = GOAL_EXIT[currentGoal(run.save.flags, run.save.deepest).id];
  for (const p of m.open!.places) if (p.kind !== 'cave' && o.log.places.includes(p.id)) out.push({ x: p.x, y: p.y, color: p.kind === 'camp' ? '#ff7a5a' : '#f3ead0', r: 2, label: p.name });
  for (const c of m.open!.chests) if (o.log.places.includes(c.id) && chestReady(o.log, c.id)) out.push({ x: c.x, y: c.y + 2, color: '#ffc93a', r: 1.6 });
  for (const s of m.open!.stones) if (o.log.stones.includes(s.id)) out.push({ x: s.x, y: s.y, color: '#6ad0ff', r: 2.4, label: s.name });
  for (const [ch, ex] of Object.entries(m.exits)) {
    const y = m.rows.findIndex((r) => r.includes(ch));
    if (y < 0) continue;
    const x = m.rows[y].indexOf(ch);
    const goal = ch === goalExit;
    const locked = !!ex.requires && !run.save.flags[ex.requires];
    const known = ex.to === 'town' || (ex.to === 'deep' ? run.save.deepest > 0 : run.save.visited.includes(ex.to)) || goal;
    out.push({ x, y, color: goal ? '#ff5fd0' : locked ? '#7d7466' : '#ffffff', r: goal ? 3 : 2.2, pin: goal, label: `${locked ? '🔒 ' : ''}${known ? exitNames[ch] : '???'}` });
  }
  return out;
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = Math.max(1, r * 0.35);
  g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.stroke();
}

/** 플레이어: 바라보는 쪽 화살촉 */
function arrow(g: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(r * 1.3, 0);
  g.lineTo(-r, r * 0.9);
  g.lineTo(-r * 0.5, 0);
  g.lineTo(-r, -r * 0.9);
  g.closePath();
  g.fillStyle = '#fff';
  g.strokeStyle = '#20140a';
  g.lineWidth = Math.max(1, r * 0.35);
  g.stroke();
  g.fill();
  g.restore();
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
      if (!e.aggro && e.variant !== 'king') continue;
      g.fillStyle = '#ff3b2f';
      g.fillRect(S / 2 + (e.x / TILE - px) * z - u, S / 2 + (e.y / TILE - py) * z - u, 2 * u, 2 * u);
    }
    for (const m of marks(world)) {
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
  const key = (c: string, t: string) => `<span><i style="background:${c}"></i>${t}</span>`;
  show(
    `<h3>${esc(m.name)}</h3>
     <p class="note">찾은 곳 <b>${o.log.places.length} / ${m.open.places.length}</b> · 길잡이 돌 <b>${o.log.stones.length} / ${m.open.stones.length}</b> · 오늘 남은 상자 <b>${left} / ${m.open.chests.length}</b></p>
     <div class="bigmap"><canvas></canvas></div>
     <div class="bigmap-key">${key('#ff5fd0', '지금 목표')}${key('#ffffff', '길')}${key('#6ad0ff', '길잡이 돌')}${key('#ff7a5a', '야영지')}${key('#f3ead0', '명소')}${key('#ffc93a', '열 수 있는 상자')}</div>
     <p class="muted small">목표: ${esc(goal.title)}</p>`,
    {},
    { closable: true, view: 'bigmap' },
  );
  const c = panel.querySelector<HTMLCanvasElement>('.bigmap canvas')!;
  const css = c.clientWidth || 320;
  const k = Math.min(3, window.devicePixelRatio || 1);
  const S = (c.width = c.height = Math.round(css * k));
  const g = c.getContext('2d')!;
  const z = S / m.rows[0].length;
  g.imageSmoothingEnabled = false;
  g.drawImage(paint(world), 0, 0, S, S);
  const list = marks(world);
  for (const a of list) dot(g, (a.x + 0.5) * z, (a.y + 0.5) * z, a.r * 1.7 * k, a.color);
  g.font = `700 ${11 * k}px system-ui, sans-serif`;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const a of list) {
    if (!a.label) continue;
    const w = g.measureText(a.label).width;
    // 가장자리에서는 안쪽으로 붙인다
    const x = Math.min(S - w - 3 * k, Math.max(3 * k, (a.x + 0.5) * z - w / 2));
    const y = (a.y + 0.5) * z + ((a.y + 0.5) * z > S - 24 * k ? -11 : 11) * k;
    g.lineWidth = 3 * k;
    g.strokeStyle = 'rgba(10,14,10,0.85)';
    g.strokeText(a.label, x, y);
    g.fillStyle = a.color === '#7d7466' ? '#c9bfae' : a.color;
    g.fillText(a.label, x, y);
  }
  const p = world.player;
  arrow(g, (p.x / TILE) * z, (p.y / TILE) * z, p.facing, 6 * k);
}
