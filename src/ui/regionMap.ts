/**
 * 넓은 지역의 지도 그림: 가 본 곳만 밝히고, 출구 · 명소 · 길잡이 돌을 표시한다.
 * 작은 지도, 큰 지도, 길잡이 돌 화면이 함께 쓴다. 게임이 돌고 있지 않은 지역도 그릴 수 있다.
 */
import { isFrozen, litFires } from '../data/winterMaps';
import { MAPS, type MapDef } from '../data/maps';
import { GIANTS, tellLevel } from '../data/giants';
import type { RegionId } from '../data/items';
import { run } from '../state/game';
import { chestReady, type RegionLog, SEEN_CELL } from '../systems/explore';
import { giantState } from '../systems/giants';
import { currentGoal, goalExit } from '../systems/journal';
import { peopleMarks } from '../systems/people';
import { hash, Pen } from './dots';
import { DARK, DOTS, groundOf, type IconId, iconImg, mapIcon } from './mapArt';

export { DARK, DOTS };

/** 사람 · 부탁 */
export const FOLK = '#ffa8e0';
/** 지금 따라가는 발자국 · 데려다줄 곳 (그 지도에 있는 동안만. scenes/world/people.ts 가 채운다) */
export const trace = { at: null as { map: string; x: number; y: number; label: string } | null };

/** 1칸 = DOTS 점 그림. 밝혀진 곳만 */
export function paintRegion(c: HTMLCanvasElement, m: MapDef, seen: number[]) {
  const W = m.rows[0].length;
  const H = m.rows.length;
  c.width = W * DOTS;
  c.height = H * DOTS;
  const g = c.getContext('2d')!;
  g.fillStyle = DARK;
  g.fillRect(0, 0, c.width, c.height);
  const all = groundOf(m);
  const S = SEEN_CELL * DOTS;
  const cw = Math.ceil(W / SEEN_CELL);
  const ch = Math.ceil(H / SEEN_CELL);
  const has = new Set(seen);
  for (const cell of seen) {
    const x = (cell % cw) * S;
    const y = Math.floor(cell / cw) * S;
    g.drawImage(all, x, y, S, S, x, y, S, S);
  }
  // 안 가 본 곳과 맞닿은 가장자리는 구름처럼 둥글게
  const p = new Pen(g);
  for (const cell of seen) {
    const cx = cell % cw;
    const cy = Math.floor(cell / cw);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cw || ny >= ch || has.has(ny * cw + nx)) continue;
      for (let i = 0; i <= S; i += 6) {
        const r = 2 + Math.floor(hash(cell, i, dx * 2 + dy) * 4);
        p.disc(dx ? (cx + (dx > 0 ? 1 : 0)) * S : cx * S + i, dy ? (cy + (dy > 0 ? 1 : 0)) * S : cy * S + i, r, r, DARK);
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
  /** 큰 지도의 표시 그림 */
  icon: IconId;
}

export function marks(m: MapDef, log: RegionLog): Mark[] {
  const out: Mark[] = [];
  const s = run.save;
  const goalCh = goalExit(m.id, currentGoal(s.flags, s.deepest).id);
  for (const p of m.open!.places) if (p.kind !== 'cave' && log.places.includes(p.id)) out.push({ kind: 'place', icon: p.kind === 'camp' ? 'camp' : 'place', x: p.x, y: p.y, color: p.kind === 'camp' ? '#ff7a5a' : '#f3ead0', r: 2, label: p.name });
  for (const c of m.open!.chests) if (log.places.includes(c.id) && chestReady(log, c.id)) out.push({ kind: 'chest', icon: 'chest', x: c.x, y: c.y + 2, color: '#ffc93a', r: 1.6, label: '열 수 있는 상자' });
  for (const p of m.open!.stones) if (log.stones.includes(p.id)) out.push({ kind: 'stone', icon: 'stone', x: p.x, y: p.y, color: '#6ad0ff', r: 2.4, label: p.name });
  for (const p of peopleMarks(s.people, m.id, log.places)) out.push({ kind: 'folk', icon: 'folk', x: p.x, y: p.y, color: FOLK, r: 2.8, pin: p.pin, label: p.label });
  if (trace.at?.map === m.id) out.push({ kind: 'folk', icon: 'folk', x: trace.at.x, y: trace.at.y, color: FOLK, r: 2.8, pin: true, label: trace.at.label });
  // 거인: 깨어 있을 때만 진하게. 잡은 날에는 사라진다 (그 땅을 밟아 봤거나 깨어 있을 때만 보인다)
  const giant = GIANTS[m.id as RegionId];
  const state = giant && giantState(s.clock, s.giants[m.id as RegionId]);
  const here = giant && log.seen.includes(Math.floor(giant.y / SEEN_CELL) * Math.ceil(m.rows[0].length / SEEN_CELL) + Math.floor(giant.x / SEEN_CELL));
  if (giant && state !== 'gone' && (here || (state === 'awake' && s.level >= tellLevel(giant)))) out.push({ kind: 'giant', icon: state === 'awake' ? 'giant' : 'asleep', x: giant.x, y: giant.y + 8, color: state === 'awake' ? '#a6f04a' : '#c2cca6', r: state === 'awake' ? 3.2 : 2.2, label: `${giant.name}${state === 'awake' ? ` Lv ${giant.level}` : ' (잠듦)'}` });
  // 화톳불: 다음에 살릴 것은 화면 밖에 있어도 가리킨다
  const kept = isFrozen(m.id) ? litFires(s.winter, m.id) : [];
  const next = m.open!.fires?.find((f) => !kept.includes(f.id));
  for (const f of m.open!.fires ?? []) {
    const lit = kept.includes(f.id);
    if (lit || f === next) out.push({ kind: 'place', icon: lit ? 'fire' : 'cold', x: f.x, y: f.y, color: lit ? '#ffa040' : '#5ab4ff', r: 3.2, pin: !lit, label: lit ? f.name : `꺼진 ${f.name}` });
  }
  for (const [ch, ex] of Object.entries(m.exits)) {
    const y = m.rows.findIndex((r) => r.includes(ch));
    if (y < 0) continue;
    const goal = ch === goalCh;
    const locked = !!ex.requires && !s.flags[ex.requires];
    const known = ex.to === 'town' || (ex.to === 'deep' ? s.deepest > 0 : s.visited.includes(ex.to)) || goal;
    const name = ex.to === 'deep' ? '시련의 굴' : MAPS[ex.to].name;
    out.push({ kind: 'exit', icon: goal ? 'goal' : locked ? 'locked' : 'exit', x: m.rows[y].indexOf(ch), y, color: goal ? '#ff5fd0' : locked ? '#7d7466' : '#ffffff', r: goal ? 3 : 2.2, pin: goal, label: known ? name : '???' });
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

type Box = [number, number, number, number];
const hit = (a: Box, b: Box) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
/** 이름을 먼저 놓는 순서. 여기 없는 것(명소 · 야영지 · 상자)은 눌러야 이름이 나온다 */
const FIRST: Partial<Record<Mark['kind'], number>> = { stone: 1, giant: 2, folk: 3, exit: 4 };

/**
 * 화면에 놓인 캔버스에 지역 지도를 크게 그린다. 이름은 서로 겹치지 않는 자리에만 쓰고, 표시를 누르면 이름이 뜬다.
 * pins: 위에 단추가 따로 놓이는 지도 (돌은 그리지 않고, 단추를 피해 이름을 쓴다)
 */
export function drawRegion(c: HTMLCanvasElement, m: MapDef, log: RegionLog, me?: { x: number; y: number; facing: number } | null, pins = false) {
  const css = c.clientWidth || 320;
  const k = Math.min(3, window.devicePixelRatio || 1);
  const base = document.createElement('canvas');
  paintRegion(base, m, log.seen);
  const S = (c.width = c.height = Math.round(css * k));
  const g = c.getContext('2d')!;
  const z = S / m.rows[0].length;
  g.imageSmoothingEnabled = false;
  g.drawImage(base, 0, 0, S, S);
  const taken: Box[] = [];
  if (pins) {
    const o = c.getBoundingClientRect();
    const f = css / (o.width || css);
    for (const el of c.parentElement!.querySelectorAll('.pin i, .pin small')) {
      const r = el.getBoundingClientRect();
      taken.push([(r.left - o.left) * f * k, (r.top - o.top) * f * k, r.width * f * k, r.height * f * k]);
    }
  }
  const list = marks(m, log).filter((a) => !(pins && a.kind === 'stone')).map((a) => {
    const s = mapIcon(a.icon);
    const u = Math.max(1, Math.round((a.kind === 'place' || a.kind === 'chest' ? 1.35 : 1.7) * k));
    const [w, h] = [s.width * u, s.height * u];
    // 가장자리에서도 그림이 잘리지 않게
    const x = Math.round(Math.min(S - w, Math.max(0, (a.x + 0.5) * z - w / 2)));
    const y = Math.round(Math.min(S - h, Math.max(0, (a.y + 0.5) * z - h / 2)));
    return { a, s, box: [x, y, w, h] as Box, rank: a.color === '#ff5fd0' ? 0 : (FIRST[a.kind] ?? 9) };
  });
  // 중요한 것이 위에 오게
  for (const q of [...list].sort((a, b) => b.rank - a.rank)) if (!taken.some((t) => q.rank > 0 && hit(t, q.box) && q.a.kind === 'exit')) g.drawImage(q.s, ...q.box);
  g.font = `700 ${11 * k}px system-ui, sans-serif`;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const named = list.filter((q) => q.a.label && q.rank < 9).sort((a, b) => a.rank - b.rank);
  taken.push(...named.map((q) => q.box));
  for (const q of named) {
    const [bx, by, bw, bh] = q.box;
    const w = g.measureText(q.a.label!).width + 4 * k;
    const h = 14 * k;
    const cx = Math.min(S - w - k, Math.max(k, bx + bw / 2 - w / 2));
    const spots: [number, number][] = [[cx, by + bh], [cx, by - h], [bx + bw, by + bh / 2 - h / 2], [bx - w, by + bh / 2 - h / 2], [bx, by + bh], [bx + bw - w, by + bh], [bx, by - h], [bx + bw - w, by - h], ...[1, 2, 3].flatMap((n): [number, number][] => [[cx, by + bh + n * h], [cx, by - (n + 1) * h]])];
    const spot = spots.find(([x, y]) => x >= 0 && y >= 0 && x + w <= S && y + h <= S && !taken.some((t) => t !== q.box && hit(t, [x, y, w, h])));
    if (!spot) continue;
    taken.push([spot[0], spot[1], w, h]);
    g.lineWidth = 3 * k;
    g.strokeStyle = 'rgba(20,14,10,0.9)';
    g.strokeText(q.a.label!, spot[0] + 2 * k, spot[1] + h / 2);
    g.fillStyle = q.a.color === '#7d7466' ? '#d8ccb6' : q.a.color;
    g.fillText(q.a.label!, spot[0] + 2 * k, spot[1] + h / 2);
  }
  if (me) arrow(g, me.x * z, me.y * z, me.facing, 6 * k);
  // 표시를 누르면 이름표
  const holder = c.parentElement!;
  c.onclick = (e) => {
    holder.querySelector('.map-tip')?.remove();
    const o = c.getBoundingClientRect();
    const x = ((e.clientX - o.left) / o.width) * S;
    const y = ((e.clientY - o.top) / o.height) * S;
    const far = (q: (typeof list)[number]) => Math.hypot(q.box[0] + q.box[2] / 2 - x, q.box[1] + q.box[3] / 2 - y);
    const best = list.filter((q) => q.a.label && far(q) < 22 * k).sort((a, b) => far(a) - far(b))[0];
    if (!best) return;
    const tip = document.createElement('div');
    tip.className = 'map-tip';
    tip.textContent = best.a.label!;
    holder.append(tip);
    const cx = (best.box[0] + best.box[2] / 2) / k;
    const top = best.box[1] / k - tip.offsetHeight - 3;
    tip.style.left = `${Math.min(css - tip.offsetWidth - 2, Math.max(2, cx - tip.offsetWidth / 2))}px`;
    tip.style.top = `${top > 0 ? top : (best.box[1] + best.box[3]) / k + 3}px`;
  };
}

const KEY: [IconId, string][] = [['goal', '지금 목표'], ['exit', '길'], ['stone', '길잡이 돌'], ['folk', '사람 · 부탁'], ['giant', '거인'], ['fire', '화톳불'], ['cold', '꺼진 화톳불'], ['camp', '야영지'], ['place', '명소'], ['chest', '열 수 있는 상자']];
/** 표시 설명 */
export const mapKey = (m: MapDef) => `<div class="bigmap-key">${KEY.filter(([id]) => (id === 'giant' ? GIANTS[m.id as RegionId] : id === 'fire' || id === 'cold' ? m.open?.fires : true)).map(([id, t]) => `<span>${iconImg(id, 1.5)}${t}</span>`).join('')}</div><p class="muted small map-hint">표시를 누르면 이름</p>`;
