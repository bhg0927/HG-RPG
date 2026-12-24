/**
 * 넓은 지역의 지도 그림: 가 본 곳만 밝히고, 출구 · 명소 · 길잡이 돌을 표시한다.
 * 작은 지도, 큰 지도, 길잡이 돌 화면이 함께 쓴다. 게임이 돌고 있지 않은 지역도 그릴 수 있다.
 */
import { MAPS, type MapDef } from '../data/maps';
import { GIANTS, tellLevel } from '../data/giants';
import type { RegionId } from '../data/items';
import { run } from '../state/game';
import { chestReady, type RegionLog, SEEN_CELL } from '../systems/explore';
import { giantState } from '../systems/giants';
import { currentGoal, goalExit } from '../systems/journal';
import { peopleMarks } from '../systems/people';

export const DARK = '#1b211c';
/** 사람 · 부탁 */
export const FOLK = '#ffa8e0';
/** 지금 따라가는 발자국 · 데려다줄 곳 (그 지도에 있는 동안만. scenes/world/people.ts 가 채운다) */
export const trace = { at: null as { map: string; x: number; y: number; label: string } | null };
type Palette = Record<string, string>;
/** 지역마다의 색. '.' 은 나머지 바닥 */
const WOODS: Palette = { T: '#2c5a34', '~': '#3f7fc0', '=': '#8a5f38', ':': '#c39a62', R: '#8d8f8c', Y: '#6e5138', ',': '#93b85c', '.': '#7fac50' };
const COLORS: Partial<Record<string, Palette>> = {
  forest: { ...WOODS, T: '#1b3b33', '~': '#3a6c94', ':': '#a38f6c', ',': '#6f9a6c', '.': '#4a7a58', B: '#2c5a44' },
  swamp: { ...WOODS, T: '#3a4a2c', '~': '#2d4a42', '=': '#a37a48', ':': '#8a734e', '%': '#b4e645', '.': '#6f8a4a', B: '#4b6236' },
  volcano: { X: '#2b1f25', '&': '#ff6a24', '=': '#b8a4a8', P: '#4a3a5a', R: '#57474f', Y: '#4a3a30', '*': '#ffc04a', '.': '#8a7078' },
  mine: { X: '#1d1614', r: '#7a5c3c', h: '#7a5c3c', x: '#7a5c3c', P: '#ffc46a', Y: '#5c4632', '.': '#a08c74' },
};

/** 1칸 = 1점 그림. 밝혀진 곳만 */
export function paintRegion(c: HTMLCanvasElement, m: MapDef, seen: number[]) {
  const W = m.rows[0].length;
  const H = m.rows.length;
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const colors = COLORS[m.id] ?? WOODS;
  const g = c.getContext('2d')!;
  g.fillStyle = DARK;
  g.fillRect(0, 0, W, H);
  const cw = Math.ceil(W / SEEN_CELL);
  for (const cell of seen) {
    const x0 = (cell % cw) * SEEN_CELL;
    const y0 = Math.floor(cell / cw) * SEEN_CELL;
    for (let y = y0; y < Math.min(H, y0 + SEEN_CELL); y++) {
      for (let x = x0; x < Math.min(W, x0 + SEEN_CELL); x++) {
        const ch = m.rows[y][x];
        g.fillStyle = m.exits[ch] ? '#e8d8a8' : (colors[ch] ?? colors['.']);
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}

export interface Mark {
  x: number;
  y: number;
  color: string;
  r: number;
  /** 화면 밖이면 가장자리에 붙인다 */
  pin?: boolean;
  label?: string;
  kind: 'place' | 'chest' | 'stone' | 'exit' | 'giant' | 'folk';
}

export function marks(m: MapDef, log: RegionLog): Mark[] {
  const out: Mark[] = [];
  const s = run.save;
  const goalCh = goalExit(m.id, currentGoal(s.flags, s.deepest).id);
  for (const p of m.open!.places) if (p.kind !== 'cave' && log.places.includes(p.id)) out.push({ kind: 'place', x: p.x, y: p.y, color: p.kind === 'camp' ? '#ff7a5a' : '#f3ead0', r: 2, label: p.name });
  for (const c of m.open!.chests) if (log.places.includes(c.id) && chestReady(log, c.id)) out.push({ kind: 'chest', x: c.x, y: c.y + 2, color: '#ffc93a', r: 1.6 });
  for (const p of m.open!.stones) if (log.stones.includes(p.id)) out.push({ kind: 'stone', x: p.x, y: p.y, color: '#6ad0ff', r: 2.4, label: p.name });
  for (const p of peopleMarks(s.people, m.id, log.places)) out.push({ kind: 'folk', x: p.x, y: p.y, color: FOLK, r: 2.8, pin: p.pin, label: p.label });
  if (trace.at?.map === m.id) out.push({ kind: 'folk', x: trace.at.x, y: trace.at.y, color: FOLK, r: 2.8, pin: true, label: trace.at.label });
  // 거인: 깨어 있을 때만 진하게. 잡은 날에는 사라진다 (그 땅을 밟아 봤거나 깨어 있을 때만 보인다)
  const giant = GIANTS[m.id as RegionId];
  const state = giant && giantState(s.clock, s.giants[m.id as RegionId]);
  const here = giant && log.seen.includes(Math.floor(giant.y / SEEN_CELL) * Math.ceil(m.rows[0].length / SEEN_CELL) + Math.floor(giant.x / SEEN_CELL));
  if (giant && state !== 'gone' && (here || (state === 'awake' && s.level >= tellLevel(giant)))) out.push({ kind: 'giant', x: giant.x, y: giant.y + 8, color: state === 'awake' ? '#a6f04a' : '#7d8a68', r: state === 'awake' ? 3.2 : 2.2, label: `${giant.name}${state === 'awake' ? ` Lv ${giant.level}` : ' (잠듦)'}` });
  for (const [ch, ex] of Object.entries(m.exits)) {
    const y = m.rows.findIndex((r) => r.includes(ch));
    if (y < 0) continue;
    const goal = ch === goalCh;
    const locked = !!ex.requires && !s.flags[ex.requires];
    const known = ex.to === 'town' || (ex.to === 'deep' ? s.deepest > 0 : s.visited.includes(ex.to)) || goal;
    const name = ex.to === 'deep' ? '시련의 굴' : MAPS[ex.to].name;
    out.push({ kind: 'exit', x: m.rows[y].indexOf(ch), y, color: goal ? '#ff5fd0' : locked ? '#7d7466' : '#ffffff', r: goal ? 3 : 2.2, pin: goal, label: `${locked ? '🔒 ' : ''}${known ? name : '???'}` });
  }
  return out;
}

export function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = Math.max(1, r * 0.35);
  g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.stroke();
}

/** 플레이어: 바라보는 쪽 화살촉 */
export function arrow(g: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) {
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

/** 화면에 놓인 캔버스에 지역 지도를 크게 그린다. skip 한 표시와 clear 둘레의 표시는 부르는 쪽이 따로 그린다 */
export function drawRegion(c: HTMLCanvasElement, m: MapDef, log: RegionLog, me?: { x: number; y: number; facing: number } | null, skip: Mark['kind'][] = [], clear?: { x: number; y: number }) {
  const css = c.clientWidth || 320;
  const k = Math.min(3, window.devicePixelRatio || 1);
  const S = (c.width = c.height = Math.round(css * k));
  const g = c.getContext('2d')!;
  const z = S / m.rows[0].length;
  const base = document.createElement('canvas');
  paintRegion(base, m, log.seen);
  g.imageSmoothingEnabled = false;
  g.drawImage(base, 0, 0, S, S);
  const list = marks(m, log).filter((a) => !skip.includes(a.kind) && !(clear && Math.hypot(a.x - clear.x, a.y - clear.y) < 9));
  for (const a of list) dot(g, (a.x + 0.5) * z, (a.y + 0.5) * z, a.r * 1.7 * k, a.color);
  g.font = `700 ${11 * k}px system-ui, sans-serif`;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const a of list) {
    // 돌을 고르는 지도에서는 명소 이름을 빼서 돌이 묻히지 않게 한다
    if (!a.label || (a.kind === 'place' && skip.includes('stone'))) continue;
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
  if (me) arrow(g, me.x * z, me.y * z, me.facing, 6 * k);
}

export const mapKey = (list: [string, string][]) => `<div class="bigmap-key">${list.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;
