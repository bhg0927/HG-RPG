/**
 * 시련의 굴: 시작 층 고르기 · 축복 고르기 · 지금 가진 축복.
 */
import { BLESSING_BY_ID, type BlessingId } from '../../data/blessings';
import { changed, persist, run } from '../../state/game';
import { isRift } from '../../systems/awaken';
import { blessingOffer, floorsToNextPick, HEAD_START_FROM, HEAD_START_PICKS, PICK_EVERY, PICK_MAX, pickBlessing, picksDue, recommendedFloor } from '../../systems/deepRun';
import { deepLevel } from '../../systems/levels';
import { deepWaypoints } from '../../systems/travel';
import { iconHtml } from '../icons';
import { esc, show, view } from '../panel';
import { ui } from '../ui';

const text = (id: BlessingId) => `${esc(BLESSING_BY_ID[id].desc)}${BLESSING_BY_ID[id].cost ? `<br><span class="lack">대신 ${esc(BLESSING_BY_ID[id].cost!)}</span>` : ''}`;

/** 가진 축복 목록 (능력 화면에서도 쓴다) */
export function blessingList(): string {
  const r = run.save.deep;
  if (!r) return '';
  const next = floorsToNextPick(r);
  const rows = r.picks.map((id) => `<div class="card">${iconHtml(BLESSING_BY_ID[id].art)}<div class="c-main"><div class="c-title">${esc(BLESSING_BY_ID[id].name)}${id === 'rebirth' && r.reborn ? ' <small class="muted">(씀)</small>' : ''}</div><p>${text(id)}</p></div></div>`).join('');
  return `<h4 class="sect">시련의 굴 축복 <small>${r.picks.length} / ${PICK_MAX}${next ? ` · ${next}층 더 내려가면 하나 더` : ''}</small></h4>${rows || '<p class="note">아직 고른 축복이 없습니다.</p>'}`;
}

/** 굴 입구 · 길잡이 돌: 이어하기 또는 시작 층 고르기 */
export function renderDeepGate(): void {
  const s = run.save;
  const r = s.deep;
  const floors = deepWaypoints(Math.max(1, s.deepest));
  const best = recommendedFloor(s.level, s.deepest);
  const go = (depth: number, fresh: boolean) => {
    if (fresh) {
      s.deep = null;
      if (s.portal?.map === 'deep') s.portal = null;
    }
    ui.close();
    ui.onTravel('deep', 'a', depth);
  };
  const btn = (d: number) => {
    const armed = view.confirm === `deep${d}`;
    return `<button class="${armed ? 'danger' : d === best ? 'primary' : ''}" data-act="start" data-d="${d}">${armed ? '새로 시작?' : `${d}층`}<small>${armed ? '한 번 더' : d === best ? '추천' : isRift(d) ? '균열' : `Lv ${deepLevel(d)}`}</small></button>`;
  };
  show(
    `<h3>시련의 굴</h3>
     <p class="note">${PICK_EVERY}층 내려갈 때마다 축복을 하나 고릅니다 (최대 ${PICK_MAX}개). <b>${HEAD_START_FROM}층 이상에서 시작하면 ${HEAD_START_PICKS}개를 먼저 고르고 출발</b>합니다. 요새에 다녀와도 이어지고, 굴에서 쓰러지면 축복이 사라집니다.</p>
     <div class="ui-scroll list">
       ${r ? `<div class="btns col"><button class="primary big" data-act="resume">이어서 하기 <small>지하 ${r.floor}층 · 축복 ${r.picks.length}개</small></button></div>` : ''}
       <h4 class="sect">${r ? '새로 시작 <small>지금 축복은 사라집니다</small>' : `시작 층 <small>최고 ${s.deepest}층</small>`}</h4>
       <div class="floors">${floors.map(btn).join('')}</div>
       ${r ? blessingList() : ''}
     </div>`,
    {
      resume: () => r && go(r.floor, false),
      start: (el) => {
        const d = Number(el.dataset.d);
        if (r && view.confirm !== `deep${d}`) {
          view.confirm = `deep${d}`;
          return renderDeepGate();
        }
        go(d, true);
      },
    },
    { closable: true, wide: true, cls: 'keep', view: 'deepgate' },
  );
}

/** 축복 셋 중 하나 고르기. 남은 만큼 이어서 고른다 */
export function renderBlessingPick(onDone: () => void): void {
  const r = run.save.deep;
  if (!r || picksDue(r) <= 0) return onDone();
  const due = picksDue(r);
  const cards = blessingOffer(r)
    .map((id) => `<button class="bless-card ${BLESSING_BY_ID[id].cost ? 'trade' : ''}" data-act="pick" data-id="${id}">${iconHtml(BLESSING_BY_ID[id].art)}<span class="b-main"><b>${esc(BLESSING_BY_ID[id].name)}</b><span>${text(id)}</span></span></button>`)
    .join('');
  show(
    `<h3>축복을 하나 고르세요</h3>
     <p class="note">지금 ${r.picks.length}개 · 이번에 고를 것 ${due}개${r.picks.length ? `<br>${r.picks.map((id) => esc(BLESSING_BY_ID[id].name)).join(' · ')}` : ''}</p>
     <div class="ui-scroll list">${cards}</div>`,
    {
      pick: (el) => {
        if (!pickBlessing(r, el.dataset.id!)) return;
        changed();
        persist();
        if (picksDue(r) > 0) return renderBlessingPick(onDone);
        ui.close();
        onDone();
      },
    },
    { cls: 'bless', view: `bless${r.picks.length}` },
  );
}
