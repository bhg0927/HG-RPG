/**
 * 훈련장: 연습할 우두머리와 단계 고르기
 */
import { run } from '../../state/game';
import { AWAKEN_MAX, awakenedBoss, BOSS_INFO, type BossId } from '../../systems/awaken';
import { bossStats } from '../../systems/levels';
import { arenaOf, practiceList } from '../../systems/practice';
import { face } from '../parts';
import { esc, show, view } from '../panel';
import { ui } from '../ui';

export function renderPractice() {
  const num = (n: number) => n.toLocaleString('ko-KR');
  const list = practiceList(run.save);
  const lvOf = (id: BossId, max: number) => Math.min(max, view.practice[id] ?? run.save.awaken[id].pick);
  const rows = list
    .map(({ id, max }) => {
      const b = BOSS_INFO[id];
      const lv = lvOf(id, max);
      const st = lv > 0 ? awakenedBoss(id, lv) : bossStats(b.base, arenaOf(id).map);
      return `<div class="awk ${lv > 0 ? 'up2' : ''}"><div class="awk-top">${face(id)}<div class="c-main"><div class="c-title">${esc(b.short)}</div><p>${lv > 0 ? `각성 ${lv}단계` : '이야기에서 만난 모습'}</p></div>
        <div class="stepper"><button data-act="step" data-id="${id}" data-d="-1" aria-label="낮추기" ${lv <= 0 ? 'disabled' : ''}>−</button><b>${lv}</b><button data-act="step" data-id="${id}" data-d="1" aria-label="올리기" ${lv >= max ? 'disabled' : ''}>+</button></div></div>
        <div class="awk-info"><span>체력 <b>${num(st.hp)}</b></span><span>공격 <b>${num(st.atk)}</b></span><span>열린 단계 <b>${max}/${AWAKEN_MAX}</b></span></div>
        <div class="btns"><button class="wide-btn primary" data-act="go" data-id="${id}">연습 시작</button></div></div>`;
    })
    .join('');
  show(
    `<h3>우두머리와 연습</h3>
     <p class="note">경험치 · 골드 · 전리품은 없고, 쓰러져도 잃는 것이 없습니다. 쓴 물약과 필살기도 끝나면 되돌아옵니다. 그만두려면 귀환 버튼을 누르세요.</p>
     <div class="ui-scroll list">${rows}</div>`,
    {
      step: (el) => {
        const { id, max } = list.find((x) => x.id === el.dataset.id)!;
        view.practice[id] = Math.max(0, Math.min(max, lvOf(id, max) + Number(el.dataset.d)));
        renderPractice();
      },
      go: (el) => {
        const { id, max } = list.find((x) => x.id === el.dataset.id)!;
        ui.close();
        ui.hooks.practice(id, lvOf(id, max));
      },
    },
    { closable: true, wide: true, cls: 'keep', view: 'practice' },
  );
}
