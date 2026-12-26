/**
 * 길잡이 돌: 지도를 보고 가본 곳으로 바로 이동한다.
 * 첫 화면은 지역이 이어진 모습 그대로의 세계 지도, 넓은 지역을 누르면 그 지역 지도에서 돌을 고른다.
 */
import { themeHtml } from '../runeArt';
import { findChar, MAPS, type FixedMapId, type MapId } from '../../data/maps';
import type { RegionId } from '../../data/items';
import { run } from '../../state/game';
import { regionalFound } from '../../systems/regional';
import { newRegionLog } from '../../systems/explore';
import { currentGoal, GOAL_MAP } from '../../systems/journal';
import { entryArrive, WAYPOINT_IDS } from '../../systems/travel';
import { esc, panel, show } from '../panel';
import { face } from '../parts';
import { drawRegion, mapKey, paintRegion } from '../regionMap';
import { ui } from '../ui';
import { renderDeepGate } from './deepGate';

/** 세계 지도 위의 자리 (%). 실제로 걸어서 이어진 방향에 맞춘다 */
const SPOTS: Record<MapId, [number, number]> = {
  town: [60, 88],
  field: [60, 62],
  dungeon: [52, 35],
  deep: [71, 17],
  forest: [35, 48],
  den: [30, 22],
  mine: [11, 57],
  quarry: [13, 84],
  swamp: [87, 80],
  lair: [87, 56],
  volcano: [87, 32],
  peak: [89, 9],
};
/** 그곳을 대표하는 얼굴 */
const LOCALS: Partial<Record<MapId, string>> = { town: 'elder', dungeon: 'chief', den: 'bigwolf', quarry: 'golem', lair: 'hydra', peak: 'dragon', deep: 'drake' };
const LINKS: [MapId, MapId][] = [
  ['town', 'field'], ['field', 'dungeon'], ['field', 'deep'], ['field', 'forest'], ['field', 'swamp'], ['field', 'volcano'],
  ['forest', 'den'], ['forest', 'mine'], ['mine', 'quarry'], ['swamp', 'lair'], ['volcano', 'peak'],
];

/** 세계 지도에서는 짧게 */
const SHORT: Partial<Record<MapId, string>> = { dungeon: '초소 지하', quarry: '무쇠 채굴장' };
const nameOf = (id: MapId) => (id === 'deep' ? '시련의 굴' : MAPS[id].name);
const known = (id: MapId) => id === 'town' || (id === 'deep' ? run.save.deepest > 0 : run.save.visited.includes(id));

/** 지금 보는 지역 · 고른 곳 */
let picked: MapId = 'field';

export function renderWaypoints() {
  picked = known(ui.here) && ui.here !== 'town' ? ui.here : 'field';
  world();
}

function travel(id: MapId, arrive: string) {
  ui.close();
  ui.onTravel(id as Exclude<MapId, 'deep'>, arrive);
}

/** 고른 곳의 설명과 단추 */
function card(id: MapId): string {
  const s = run.save;
  if (!known(id)) return `<div class="card lock">${face('goblin', 'unknown')}<div class="c-main"><div class="c-title">???</div><p>아직 가보지 않은 곳</p></div></div>`;
  if (id === 'deep') {
    return `<div class="card">${face('drake')}<div class="c-main"><div class="c-title">시련의 굴</div><p>${s.deep ? `지하 ${s.deep.floor}층에서 이어서 · 축복 ${s.deep.picks.length}개` : `최고 지하 ${s.deepest}층 · 5층마다 시작`}</p></div><div class="c-side"><button class="primary" data-act="deep">${s.deep ? '들어가기' : '층 고르기'}</button></div></div>`;
  }
  const m = MAPS[id];
  const log = s.explore[id];
  const about = id === 'town' ? '상점 · 대장간 · 의뢰 게시판' : m.open ? `${m.level ?? ''} · 길잡이 돌 ${log?.stones.length ?? 0} / ${m.open.stones.length} · 지역 장비 ${regionalFound(id as RegionId, s.codex.items)} / 5` : (m.level ?? '');
  const act = id === ui.here && !m.open ? '<span class="muted">지금 있는 곳</span>' : m.open ? `<button class="primary" data-act="open" data-id="${id}">지도 펼치기</button>` : `<button class="primary" data-act="go" data-id="${id}">이동</button>`;
  return `<div class="card">${face(LOCALS[id] ?? { field: 'slime', forest: 'slinger', mine: 'kobold', swamp: 'witch', volcano: 'spirit' }[id as string] ?? 'goblin')}<div class="c-main"><div class="c-title">${esc(m.name)}</div><p>${esc(about)}</p></div><div class="c-side">${act}</div></div>`;
}

/** 세계 지도 */
function world() {
  const s = run.save;
  const goal = GOAL_MAP[currentGoal(s.flags, s.deepest).id];
  const lines = LINKS.map(([a, b]) => {
    const [x0, y0] = SPOTS[a];
    const [x1, y1] = SPOTS[b];
    return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="${known(a) && known(b) ? 'on' : ''}"/>`;
  }).join('');
  const nodes = (['town', ...WAYPOINT_IDS, 'deep'] as MapId[])
    .map((id) => {
      const ok = known(id);
      const open = id !== 'deep' && !!MAPS[id].open;
      const pic = !ok ? '<b class="q">?</b>' : open ? `<canvas data-map="${id}"></canvas>` : face(LOCALS[id] ?? 'goblin');
      const tag = id === ui.here ? '<em class="me">여기</em>' : id === goal ? '<em class="goal">목표</em>' : '';
      return `<button class="wnode ${open ? 'wide' : ''} ${ok ? '' : 'lock'} ${id === picked ? 'on' : ''}" style="left:${SPOTS[id][0]}%;top:${SPOTS[id][1]}%" data-act="pick" data-id="${id}"><span>${pic}</span>${tag}<small>${ok ? esc(SHORT[id] ?? nameOf(id)) : '???'}</small></button>`;
    })
    .join('');
  const ret = s.portal ? `<p class="note lit">열려 있는 귀환 문: <b>${esc(s.portal.map === 'deep' ? `시련의 굴 지하 ${s.portal.depth}층` : nameOf(s.portal.map))}</b> <span class="muted">(요새의 푸른 문)</span></p>` : '';
  show(
    `<h3>길잡이 돌</h3>
     <p class="note">가 본 곳을 누르면 이동. 큰 그림은 <b>넓은 지역</b>, 지도를 펼쳐 돌 선택 가능.</p>
     <div class="worldmap"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
     ${card(picked)}${ret}`,
    {
      pick: (el) => {
        const id = el.dataset.id as MapId;
        const again = picked === id;
        picked = id;
        // 넓은 지역은 바로 지도를 펼친다
        if (known(id) && id !== 'deep' && MAPS[id].open) region(id as FixedMapId);
        else if (!again) world();
      },
      open: (el) => region(el.dataset.id as FixedMapId),
      go: (el) => travel(el.dataset.id as MapId, el.dataset.id === 'town' ? 'a' : entryArrive(el.dataset.id as FixedMapId)),
      deep: () => renderDeepGate(),
    },
    { closable: true, wide: true, cls: 'keep', view: 'waypoints' },
  );
  for (const c of panel.querySelectorAll<HTMLCanvasElement>('.worldmap canvas')) {
    const id = c.dataset.map as FixedMapId;
    paintRegion(c, MAPS[id], s.explore[id]?.seen ?? []);
  }
}

/** 넓은 지역 하나: 지도 위의 돌을 눌러 이동 */
function region(id: FixedMapId) {
  const m = MAPS[id];
  const o = m.open!;
  const log = run.save.explore[id] ?? newRegionLog();
  const N = m.rows.length;
  const from = entryArrive(id);
  const door = findChar(m, from) ?? findChar(m, 'a')!;
  const pins = [
    { name: '입구', x: door.tx, y: door.ty, at: from, icon: '🚪' },
    ...o.stones.filter((s) => log.stones.includes(s.id)).map((s) => ({ name: s.name, x: s.x, y: s.y, at: s.arrive, icon: '🗿' })),
  ];
  const near = (p: { x: number; y: number }) => ui.here === id && !!ui.hereAt && Math.hypot(ui.hereAt.x - p.x, ui.hereAt.y - p.y) < 6;
  const btn = pins.map((p) => {
    // 가장자리에서는 이름을 안쪽으로
    const side = p.x < N * 0.2 ? 'l' : p.x > N * 0.8 ? 'r' : '';
    return `<button class="pin ${side} ${p.y > N * 0.85 ? 'up' : ''} ${near(p) ? 'me' : ''}" style="left:${((p.x + 0.5) / N) * 100}%;top:${((p.y + 0.5) / N) * 100}%" data-act="stone" data-at="${p.at}" ${near(p) ? 'disabled' : ''}><i>${p.icon}</i><small>${near(p) ? '지금 여기' : esc(p.name)}</small></button>`;
  });
  const left = o.stones.length - pins.length + 1;
  show(
    `<h3>${esc(m.name)}</h3>
     <p class="note">가고 싶은 곳의 <b>🗿 돌</b>을 누르면 바로 이동.${left ? ` 아직 못 찾은 돌 <b>${left}개</b>` : ''}</p>
     <div class="bigmap pins"><canvas></canvas>${btn.join('')}</div>
     ${mapKey([['#ff5fd0', '지금 목표'], ['#ffffff', '길'], ['#ff7a5a', '야영지'], ['#f3ead0', '명소'], ['#ffc93a', '열 수 있는 상자']])}${themeHtml(id)}
     <div class="map-back"><button data-act="back">← 세계 지도</button></div>`,
    {
      stone: (el) => travel(id, el.dataset.at!),
      back: () => world(),
    },
    { closable: true, wide: true, view: 'waypoints-region' },
  );
  drawRegion(panel.querySelector<HTMLCanvasElement>('.bigmap canvas')!, m, log, ui.here === id && ui.hereAt ? { ...ui.hereAt, facing: -Math.PI / 2 } : null, ['stone'], { x: door.tx, y: door.ty });
}
