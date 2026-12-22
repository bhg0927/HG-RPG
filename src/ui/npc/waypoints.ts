import { esc, show } from '../panel';
import { MAPS, type MapId } from '../../data/maps';
import { run } from '../../state/game';
import { isRift } from '../../systems/awaken';
import { WAYPOINT_IDS, deepWaypoints, entryArrive } from '../../systems/travel';
import { ui } from '../ui';

/** 길잡이 돌: 가본 지역으로 바로 이동 */
export function renderWaypoints() {
  const s = run.save;
  const rows = WAYPOINT_IDS.map((id) => {
    const m = MAPS[id];
    const ok = s.visited.includes(id);
    return ok
      ? `<div class="row static"><span>${esc(m.name)} <small class="muted">${esc(m.level ?? '')}</small></span><button class="primary" data-act="go" data-id="${id}">이동</button></div>`
      : `<div class="row static"><span class="muted">??? <small>아직 가보지 않은 곳</small></span></div>`;
  }).join('');
  const deep = deepWaypoints(s.deepest)
    .map((d) => `<button data-act="deep" data-d="${d}">지하 ${d}층${isRift(d) ? ' ✦균열' : ''}</button>`)
    .join('');
  const ret = s.portal
    ? `<p class="small">↩ 귀환 문이 열려 있습니다: <b>${esc(s.portal.map === 'deep' ? `시련의 굴 지하 ${s.portal.depth}층` : MAPS[s.portal.map as Exclude<MapId, 'deep'>].name)}</b> <span class="muted">(요새의 푸른 문)</span></p>`
    : '';
  show(
    `<h3>🗿 길잡이 돌</h3>
     <p class="muted small">한 번 가본 곳으로 바로 이동합니다. 밖에서는 오른쪽 위 <b>귀환</b> 버튼으로 요새에 돌아올 수 있고, 돌아온 자리로 가는 푸른 문이 요새에 열립니다.</p>
     ${ret}
     <div class="ui-scroll list">${rows}
       ${deep ? `<h4>시련의 굴 <small class="muted">· 최고 ${s.deepest}층, 5층마다 바로 이동</small></h4><div class="btns">${deep}</div>` : ''}
     </div>`,
    {
      go: (el) => {
        const id = el.dataset.id as Exclude<MapId, 'deep'>;
        ui.close();
        ui.onTravel(id, entryArrive(id));
      },
      deep: (el) => {
        ui.close();
        ui.onTravel('deep', 'a', Number(el.dataset.d));
      },
    },
    { closable: true, wide: true },
  );
}
