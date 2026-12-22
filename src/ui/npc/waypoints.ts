import { esc, show } from '../panel';
import { MAPS, type MapId, type FixedMapId } from '../../data/maps';
import { run } from '../../state/game';
import { WAYPOINT_IDS, entryArrive } from '../../systems/travel';
import { ui } from '../ui';
import { face } from '../parts';
import { renderDeepGate } from './deepGate';

/** 길잡이 돌: 가본 지역으로 바로 이동 */
/** 그곳을 대표하는 몬스터 */
const LOCALS: Partial<Record<FixedMapId, { who: string; boss?: boolean }>> = {
  field: { who: 'slime' }, dungeon: { who: 'chief', boss: true }, forest: { who: 'slinger' }, den: { who: 'bigwolf', boss: true }, mine: { who: 'kobold' },
  quarry: { who: 'golem', boss: true }, swamp: { who: 'witch' }, lair: { who: 'hydra', boss: true }, volcano: { who: 'spirit' }, peak: { who: 'dragon', boss: true },
};

/** 넓은 지도 안에서 찾은 길잡이 돌 */
function stoneRow(id: FixedMapId): string {
  const stones = MAPS[id].open?.stones;
  if (!stones) return '';
  const found = run.save.explore[id]?.stones ?? [];
  return `<div class="stones">${stones
    .map((s) => (found.includes(s.id) ? `<button data-act="stone" data-id="${id}" data-at="${s.arrive}">🗿 ${esc(s.name)}</button>` : '<button disabled>🗿 ???</button>'))
    .join('')}</div>`;
}

export function renderWaypoints() {
  const s = run.save;
  const rows = WAYPOINT_IDS.map((id) => {
    const m = MAPS[id];
    const ok = s.visited.includes(id);
    const lair = !!LOCALS[id]?.boss;
    return `<div class="card ${ok ? '' : 'lock'} ${lair ? 'lair' : ''}">${face(LOCALS[id]?.who ?? 'goblin', ok ? '' : 'unknown')}<div class="c-main"><div class="c-title">${ok ? esc(m.name) : '???'}</div><p>${ok ? esc(m.level ?? '') : '아직 가보지 않은 곳'}</p></div>
      ${ok ? `<div class="c-side"><button class="primary" data-act="go" data-id="${id}">이동</button></div>` : ''}</div>${ok ? stoneRow(id) : ''}`;
  }).join('');
  const deep = s.deepest
    ? `<div class="card">${face('drake')}<div class="c-main"><div class="c-title">시련의 굴</div><p>${s.deep ? `지하 ${s.deep.floor}층에서 이어서 · 축복 ${s.deep.picks.length}개` : `최고 지하 ${s.deepest}층 · 5층마다 시작`}</p></div><div class="c-side"><button class="primary" data-act="deep">${s.deep ? '들어가기' : '층 고르기'}</button></div></div>`
    : '';
  const home = ui.here === 'town' ? '' : `<div class="card">${face('elder')}<div class="c-main"><div class="c-title">${esc(MAPS.town.name)}</div><p>상점 · 대장간 · 의뢰 게시판</p></div><div class="c-side"><button class="primary" data-act="go" data-id="town">이동</button></div></div>`;
  const ret = s.portal
    ? `<p class="note lit">귀환 문이 열려 있습니다: <b>${esc(s.portal.map === 'deep' ? `시련의 굴 지하 ${s.portal.depth}층` : MAPS[s.portal.map as Exclude<MapId, 'deep'>].name)}</b> <span class="muted">(요새의 푸른 문)</span></p>`
    : '';
  show(
    `<h3>길잡이 돌</h3>
     <p class="note">한 번 가본 곳으로 바로 이동합니다. 밖에서는 오른쪽 위 <b>귀환</b> 버튼으로 요새에 돌아올 수 있고, 돌아온 자리로 가는 푸른 문이 요새에 열립니다.</p>
     ${ret}
     <div class="ui-scroll list">${home}${deep}${rows}
     </div>`,
    {
      go: (el) => {
        const id = el.dataset.id as Exclude<MapId, 'deep'>;
        ui.close();
        ui.onTravel(id, entryArrive(id));
      },
      stone: (el) => {
        ui.close();
        ui.onTravel(el.dataset.id as FixedMapId, el.dataset.at!);
      },
      deep: () => renderDeepGate(),
    },
    { closable: true, wide: true, cls: 'keep', view: 'waypoints' },
  );
}
