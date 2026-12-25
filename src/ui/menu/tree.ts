/**
 * 메뉴 「스킬 → 특성」: 한 화면에 들어오는 나무. 그림을 누르면 아래에 효과와 배우기 단추가 나온다.
 */
import { view, esc, type Actions } from '../panel';
import { sfx } from '../../audio/sfx';
import { KEYSTONE_LEVEL, SKILL_BY_ID, SKILL_COLUMNS, SKILLS, type SkillDef, type SkillId } from '../../data/skills';
import { changed, persist, run } from '../../state/game';
import { autoLearn, canLearn, keystoneOf, learn, perAt, pointsLeft, rankOf, resetCost } from '../../systems/skills';
import { STATE_IDS, STATES } from '../../systems/states';
import { iconHtml, lootHtml } from '../icons';
import { goldHtml } from '../parts';
import { ui } from '../ui';
import { renderMenu } from './index';

/** 특성마다 어울리는 그림 (장비 그림판에서 빌려 쓴다) */
const SKILL_ART: Record<SkillId, string> = {
  sharp: 'runed_sword', precision: 'fang_necklace', finisher: 'chief_greatblade',
  focus: 'blackiron_sword', deepcut: 'wolfclaw_gloves', burst: 'lavadrake_ring', exploit: 'moon_ring', harvest: 'forest_boots',
  ks_devotion: 'runed_sword', ks_chainreact: 'silverfang_ring',
  spin_power: 'ember_ring', spin_fast: 'mist_charm', spin_wide: 'moon_pendant',
  vigor: 'wyrm_heart', guard: 'guard_plate', lifesteal: 'potion',
  ks_executioner: 'alpha_cleaver', ks_tempest: 'mistsilver_sword', ks_vortex: 'hydra_eye',
  ks_flow: 'seal_charm', ks_bulwark: 'seal_plate', ks_dancer: 'alpha_mantle',
};
const COL_CLASS = ['c-atk', 'c-tech', 'c-life'];
/** 갈래 안의 자리: [가로 0 · 0.5 · 1, 세로 줄]. 가지는 실제 선행 조건을 따라 갈라진다 */
const SPOT: Partial<Record<SkillId, [number, number]>> = {
  sharp: [0.5, 0], precision: [0, 1], finisher: [0, 2], deepcut: [0, 3], focus: [1, 1],
  spin_power: [0.5, 0], spin_fast: [0, 1], spin_wide: [0, 2], burst: [1, 1], exploit: [1, 2],
  vigor: [0.5, 0], guard: [0, 1], lifesteal: [0, 2], harvest: [1, 1],
};
const ROWS = 4;

const art = (id: SkillId) => (SKILL_ART[id] === 'potion' ? lootHtml('potion') : iconHtml(SKILL_ART[id]));
export function treePart(acts: Actions): string {
  const s = run.save;
  const pts = pointsLeft(s.level, s.skills);
  const pick = SKILL_BY_ID[view.treePick];

  const node = (k: SkillDef) => {
    const [x, y] = SPOT[k.id]!;
    const r = rankOf(s.skills, k.id);
    const can = canLearn(s.level, s.skills, k.id);
    const locked = r === 0 && !can.ok && can.reason !== '포인트 부족';
    return `<button class="tn ${r > 0 ? 'has' : ''} ${r >= k.max ? 'full' : ''} ${can.ok ? 'can' : ''} ${locked ? 'locked' : ''} ${k === pick ? 'look' : ''}" style="--x:${x};--y:${y}" data-act="node" data-id="${k.id}"><span>${art(k.id)}<em>${r}/${k.max}</em></span><b>${esc(k.name)}</b></button>`;
  };
  const cols = SKILL_COLUMNS.map((title, c) => {
    const ks = SKILLS.filter((k) => k.col === c && !k.keystone);
    // 가로 0~1 을 칸 폭의 1/4 ~ 3/4 로, 세로는 줄의 그림 가운데로
    const px = (id: SkillId) => 25 + SPOT[id]![0] * 50;
    const py = (id: SkillId) => SPOT[id]![1] * 100 + 32;
    const lines = ks.filter((k) => k.requires).map((k) => {
      const from = k.requires!.id;
      const lit = rankOf(s.skills, from) >= k.requires!.rank;
      return `<path class="${lit ? 'lit' : ''}" d="M${px(from)} ${py(from)}${px(from) === px(k.id) ? '' : `H${px(k.id)}`}V${py(k.id)}"/>`;
    }).join('');
    return `<div class="tcol ${COL_CLASS[c]}"><h4>${title}</h4><div class="tbox"><svg viewBox="0 0 100 ${ROWS * 100}" preserveAspectRatio="none">${lines}</svg>${ks.map(node).join('')}</div></div>`;
  }).join('');
  const stones = SKILL_COLUMNS.map((title, c) => {
    const id = keystoneOf(s.skills, c);
    const list = SKILLS.filter((k) => k.col === c && k.keystone);
    const can = list.some((k) => canLearn(s.level, s.skills, k.id).ok);
    return `<button class="kslot ${COL_CLASS[c]} ${id ? 'has' : can ? 'can' : 'locked'} ${pick.keystone && pick.col === c ? 'look' : ''}" data-act="node" data-id="${id ?? list[0].id}" aria-label="${title} 핵심 특성">${id ? art(id) : `<i>${can ? '＋' : '🔒'}</i>`}<b>${id ? esc(SKILL_BY_ID[id].name) : can ? '고르기' : '아직 없음'}</b></button>`;
  }).join('');

  acts.node = (el) => {
    view.treePick = el.dataset.id as SkillId;
    renderMenu();
  };
  acts.learn = (el) => {
    const id = el.dataset.id as SkillId;
    s.skills = learn(s.level, s.skills, id);
    changed();
    persist();
    const def = SKILL_BY_ID[id];
    if (def.keystone && keystoneOf(s.skills, def.col) === id) {
      sfx('legend');
      ui.banner(`핵심 특성 「${def.name}」`, def.per, '#ffd27a');
    }
    renderMenu();
  };
  acts.skauto = () => {
    s.skills = autoLearn(s.level, s.skills);
    changed();
    persist();
    sfx('legend');
    renderMenu();
  };
  const cost = s.freeReset ? 0 : resetCost(s.level);
  const armed = view.confirm === 'skreset';
  acts.skreset = () => {
    if (view.confirm !== 'skreset') {
      view.confirm = 'skreset';
    } else if (s.gold >= cost) {
      s.gold -= cost;
      s.skills = {};
      s.freeReset = false;
      changed();
      persist();
      view.confirm = null;
      ui.toast('스킬 포인트를 돌려받았습니다', 'good');
    }
    renderMenu();
  };

  const r = rankOf(s.skills, pick.id);
  const can = canLearn(s.level, s.skills, pick.id);
  const sibs = pick.keystone
    ? `<div class="ks-tabs">${SKILLS.filter((k) => k.keystone && k.col === pick.col).map((k) => `<button class="${k === pick ? 'on' : ''}" data-act="node" data-id="${k.id}">${rankOf(s.skills, k.id) ? '✓ ' : ''}${esc(k.name)}</button>`).join('')}</div>`
    : '';
  const effect = pick.keystone
    ? `<p>${esc(pick.per)}</p>`
    : r === 0
      ? `<p>${esc(pick.per)}</p>`
      : `<p><small>지금</small>${esc(perAt(pick.per, r))}</p>${r < pick.max ? `<p class="next"><small>다음</small>${esc(perAt(pick.per, r + 1))}</p>` : ''}`;
  const button = can.ok
    ? `<button class="primary" data-act="learn" data-id="${pick.id}">${pick.keystone ? '고르기' : '배우기'}</button>`
    : `<div class="d-state ${r >= pick.max ? '' : 'off'}">${r >= pick.max ? (pick.keystone ? '✓ 고름' : '✓ 완성') : esc(can.reason)}</div>`;
  const advice = autoLearn(s.level, s.skills) !== s.skills;
  const spent = Object.keys(s.skills).length > 0;
  return `<div class="points ${pts ? 'have' : ''}"><b>${pts}</b><span>남은 포인트</span>
      ${advice ? '<button data-act="skauto">추천대로 찍기</button>' : ''}${spent ? `<button class="${armed ? 'danger' : ''}" data-act="skreset" ${s.gold < cost ? 'disabled' : ''}>${armed ? `정말? ${cost ? goldHtml(cost) : '무료'}` : '초기화'}</button>` : ''}</div>
    <div class="ui-scroll"><div class="tree2">${cols}</div>
      <h4 class="sect">핵심 특성 <small>레벨 ${KEYSTONE_LEVEL}부터 갈래마다 하나씩</small></h4><div class="kslots">${stones}</div>
      <details class="states"><summary>상태 연계란?</summary><p>상태가 묻은 적을 주공격 · 평타로 때리면 머리 위 칸이 셋까지 찹니다. 셋이 다 찬 적은 묵직한 한 방에 터집니다: 평소 40%, 버프가 켜져 있으면 100% (적마다 4초에 한 번). 궁극기는 맞은 적을 모두, 찬 칸만큼(40 · 70 · 100%) 터뜨립니다.</p>${STATE_IDS.map((k) => `<div><i style="background:#${STATES[k].color.toString(16).padStart(6, '0')}"></i><b>${STATES[k].name}</b><span>${STATES[k].desc}</span></div>`).join('')}<p>속성 룬 · 특성 「깊은 상처」 · 버프 「원소 부여」 · 일부 궁극기 · 전설 효과로 묻힙니다.</p></details></div>
    <div class="dock ${COL_CLASS[pick.col]}">${sibs}<div class="d-row"><span class="gem-box">${art(pick.id)}</span><div class="d-main"><div class="d-head"><b>${esc(pick.name)}</b>${pick.keystone ? '' : `<small>${r} / ${pick.max}단계</small>`}</div>${effect}</div><div class="d-side">${button}</div></div></div>`;
}
