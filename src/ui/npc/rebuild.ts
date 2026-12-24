/**
 * 요새 재건: 여섯 건물의 값 · 여는 조건 · 좋아지는 점을 한 화면에
 */
import { sfx } from '../../audio/sfx';
import { BUILDING_BY_ID, BUILDINGS, type BuildingDef, type BuildingId, STAGE_UNLOCK, STAGES } from '../../data/rebuild';
import { persist, run } from '../../state/game';
import { buildState, construct, nextCost } from '../../systems/rebuild';
import { costHtml, matsHtml } from '../items';
import { goldHtml } from '../parts';
import { esc, show, type Actions } from '../panel';
import { ui } from '../ui';

/** focus: 이 건물을 맨 위에 */
export function renderRebuild(focus?: BuildingId) {
  const s = run.save;
  const t = s.town;
  const list = focus ? [BUILDING_BY_ID[focus], ...BUILDINGS.filter((b) => b.id !== focus)] : BUILDINGS;
  const card = (b: BuildingDef) => {
    const now = t.built[b.id];
    const cost = nextCost(t, b.id);
    const st = buildState(s, b.id);
    const gains = STAGES.map((n) => {
      const cls = now >= n ? 'have' : now + 1 === n ? 'next' : '';
      return `<li class="${cls}"><b>${n}단계</b><span>${esc(b.gains[n - 1])}</span></li>`;
    }).join('');
    const foot =
      cost === null
        ? '<div class="rb-foot done">✔ 지금 지을 수 있는 데까지 다 지었습니다</div>'
        : st === 'locked'
          ? `<div class="rb-foot"><div class="cost">${costHtml(cost)}</div><p class="rb-lock">🔒 ${STAGE_UNLOCK[cost.stage].text}</p></div>`
          : `<div class="rb-foot side"><div class="cost">${costHtml(cost)}</div><button data-act="build" data-id="${b.id}" class="${st === 'ready' ? 'primary' : ''}" ${st === 'ready' ? '' : 'disabled'}>${st === 'poor' ? '재료 부족' : now ? '더 짓기' : '짓기'}</button></div>`;
    return `<div class="rb ${st}"><div class="rb-top"><img class="rb-pic" src="${ui.hooks.buildingPic(b.id, now)}" alt=""><div class="c-main"><div class="c-title">${esc(b.name)}<small>${now ? `${now}단계` : '무너짐'} · ${esc(b.where)}</small></div><ul class="rb-gains">${gains}</ul></div></div>${foot}</div>`;
  };
  const acts: Actions = {
    build: (el) => {
      const id = el.dataset.id as BuildingId;
      const stage = construct(s, id);
      if (!stage) return;
      persist();
      sfx('legend');
      ui.close();
      ui.hooks.rebuilt(id, stage);
    },
  };
  const total = BUILDINGS.reduce((n, b) => n + t.built[b.id], 0);
  show(
    `<div class="rb-head"><h3>요새 재건 <small>${total} / ${BUILDINGS.length * STAGES.length}</small></h3><div class="purse">${goldHtml(s.gold)}</div></div>
     <div class="mats">${matsHtml(s.materials)}</div>
     <p class="note">짓지 않아도 상점 · 대장간 · 용병 · 모닥불은 그대로 쓸 수 있습니다. 능력치는 오르지 않습니다.</p>
     <div class="ui-scroll list">${list.map(card).join('')}</div>`,
    acts,
    { closable: true, wide: true, cls: 'keep', view: 'rebuild' },
  );
}

/** 아직 짓지 않은 건물 앞에서 */
export function talkRuin(id: BuildingId) {
  const b = BUILDING_BY_ID[id];
  ui.dialog({
    title: `무너진 ${b.name}`,
    text: `지붕이 내려앉고 먼지만 쌓였습니다.\n\n다시 지으면: ${b.gains[0]}`,
    choices: [
      { label: '재건 보기', primary: true, action: () => renderRebuild(id) },
      { label: '그만두기', action: () => {} },
    ],
  });
}
