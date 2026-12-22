import { esc, show } from '../panel';
import { MAPS, type MapId, type FixedMapId } from '../../data/maps';
import { run } from '../../state/game';
import { isRift } from '../../systems/awaken';
import { WAYPOINT_IDS, deepWaypoints, entryArrive } from '../../systems/travel';
import { ui } from '../ui';
import { face } from '../parts';

/** 길잡이 돌: 가본 지역으로 바로 이동 */
/** 그곳을 대표하는 몬스터 */
const LOCALS: Partial<Record<FixedMapId, { who: string; boss?: boolean }>> = {
  field: { who: 'slime' }, dungeon: { who: 'chief', boss: true }, forest: { who: 'slinger' }, den: { who: 'bigwolf', boss: true }, mine: { who: 'kobold' },
  quarry: { who: 'golem', boss: true }, swamp: { who: 'witch' }, lair: { who: 'hydra', boss: true }, volcano: { who: 'spirit' }, peak: { who: 'dragon', boss: true },
};

export function renderWaypoints() {
  const s = run.save;
  const rows = WAYPOINT_IDS.map((id) => {
    const m = MAPS[id];
    const ok = s.visited.includes(id);
    const lair = !!LOCALS[id]?.boss;
    return `<div class="card ${ok ? '' : 'lock'} ${lair ? 'lair' : ''}">${face(LOCALS[id]?.who ?? 'goblin', ok ? '' : 'unknown')}<div class="c-main"><div class="c-title">${ok ? esc(m.name) : '???'}</div><p>${ok ? esc(m.level ?? '') : '아직 가보지 않은 곳'}</p></div>
      ${ok ? `<div class="c-side"><button class="primary" data-act="go" data-id="${id}">이동</button></div>` : ''}</div>`;
  }).join('');
  const deep = deepWaypoints(s.deepest)
    .map((d) => `<button data-act="deep" data-d="${d}">${d}층${isRift(d) ? '<small>균열</small>' : ''}</button>`)
    .join('');
  const ret = s.portal
    ? `<p class="note lit">귀환 문이 열려 있습니다: <b>${esc(s.portal.map === 'deep' ? `시련의 굴 지하 ${s.portal.depth}층` : MAPS[s.portal.map as Exclude<MapId, 'deep'>].name)}</b> <span class="muted">(요새의 푸른 문)</span></p>`
    : '';
  show(
    `<h3>길잡이 돌</h3>
     <p class="note">한 번 가본 곳으로 바로 이동합니다. 밖에서는 오른쪽 위 <b>귀환</b> 버튼으로 요새에 돌아올 수 있고, 돌아온 자리로 가는 푸른 문이 요새에 열립니다.</p>
     ${ret}
     <div class="ui-scroll list">${rows}
       ${deep ? `<h4 class="sect">시련의 굴 <small>최고 ${s.deepest}층, 5층마다 바로 이동</small></h4><div class="floors">${deep}</div>` : ''}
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
    { closable: true, wide: true, cls: 'keep', view: 'waypoints' },
  );
}
