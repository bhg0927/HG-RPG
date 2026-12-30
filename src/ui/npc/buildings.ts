/**
 * 건물 안: 여관 · 파수탑 · 기사단 회관
 */
import { GIANT_DEFS, GIANTS } from '../../data/giants';
import { HUNTERS } from '../../data/hunters';
import type { RegionId } from '../../data/items';
import { MAPS } from '../../data/maps';
import { type Chapter, CHAPTERS, type ClueId, CLUES, ECHOES } from '../../data/chapters';
import { type Scene, SCENES } from '../../data/story';
import { NIGHT_FOES, VARIANTS } from '../../data/variants';
import { run } from '../../state/game';
import { dayIndex, isNight, phaseAt, restTo } from '../../systems/daytime';
import { GIANT_REGIONS, giantGear, giantState } from '../../systems/giants';
import { restPrice } from '../../systems/services';
import { iconHtml } from '../icons';
import { face, goldHtml, subTabs } from '../parts';
import { type Actions, esc, show, view } from '../panel';
import { ui } from '../ui';
import { playChapter, readClue } from './story';

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60000));
const head = (name: string, line: string) => `<div class="rb-head"><div class="npc-who"><b>${name}</b><small>${line}</small></div><div class="purse">${goldHtml(run.save.gold)}</div></div>`;
// ---------------------------------------------------------------------------
// 여관
// ---------------------------------------------------------------------------

export function renderInn() {
  const s = run.save;
  const rest = restPrice(s.level);
  const to = restTo(s.clock).to === 'night' ? '밤' : '아침';
  show(
    `${head('여관', `${to}까지 깊은 휴식`)}
     <div class="ui-scroll list">
       <div class="card"><div class="c-main"><div class="c-title">${to}까지 쉬기</div><p>10분 대기 없이 휴식 가능. 체력 완전 회복.</p></div><div class="c-side"><button class="price" data-act="rest" ${s.gold < rest ? 'disabled' : ''}>쉬기<small>${goldHtml(rest)}</small></button></div></div>
     </div>`,
    {
      rest: () => {
        ui.close();
        ui.hooks.rest(rest);
      },
    },
    { closable: true, wide: true, cls: 'keep', view: 'inn' },
  );
}

// ---------------------------------------------------------------------------
// 파수탑
// ---------------------------------------------------------------------------

export function renderTower() {
  const s = run.save;
  const { phase, left } = phaseAt(s.clock);
  const known = (r: RegionId) => s.visited.includes(r);
  const row = (r: RegionId, art: string, name: string, state: string, cls: string, note: string) =>
    known(r)
      ? `<div class="card ${cls === 'up' ? 'on' : ''}">${face(art)}<div class="c-main"><div class="c-title">${esc(MAPS[r].name)}<small>${esc(name)}</small></div><p><b class="${cls}">${state}</b><br>${esc(note)}</p></div></div>`
      : `<div class="card lock">${face(art, 'unknown')}<div class="c-main"><div class="c-title">???</div><p>아직 가 보지 않은 지역</p></div></div>`;
  const giants = GIANT_REGIONS.map((r) => {
    const g = GIANTS[r]!;
    const st = giantState(s.clock, s.giants[r]);
    const [state, cls, note] =
      st === 'awake'
        ? (['깨어나 배회 중', 'up', '노을이 질 때까지 출현'] as const)
        : st === 'gone'
          ? (['오늘은 이미 처치', 'muted', '다음 날 다시 기상'] as const)
          : (['잠든 상태', 'muted', phase === 'day' ? '곧 기상' : '아침이 되고 조금 뒤 기상'] as const);
    return row(r, g.kind, g.name, state, cls, `권장 Lv ${g.level} · ${note}`);
  }).join('');
  const night = isNight(s.clock);
  const hunters = (Object.keys(NIGHT_FOES) as RegionId[])
    .map((r) => {
      const id = NIGHT_FOES[r]![1];
      const done = s.hunted[r] === dayIndex(s.clock);
      const state = done ? '오늘 밤 몫은 이미 처치' : night ? '지금 배회 중' : phase === 'dawn' ? '날이 밝아 물러감' : '오늘 밤 출현';
      return row(r, VARIANTS[id].base, VARIANTS[id].name, state, done || phase === 'dawn' ? 'muted' : 'up', HUNTERS[id]!.tell);
    })
    .join('');
  const when = { day: `낮. ${minutes(left)}분쯤 뒤 해 질 녘`, dusk: `노을. ${minutes(left)}분쯤 뒤 밤`, night: `밤. ${minutes(left)}분쯤 뒤 동틀 녘`, dawn: `새벽. ${minutes(left)}분쯤 뒤 아침` }[phase];
  show(
    `${head('파수탑', when)}
     <div class="ui-scroll list"><h4 class="sect">거인</h4>${giants}<h4 class="sect">밤의 사냥꾼</h4>${hunters}</div>`,
    {},
    { closable: true, wide: true, cls: 'keep', view: 'tower' },
  );
}

// ---------------------------------------------------------------------------
// 기사단 회관
// ---------------------------------------------------------------------------

const CHAPTER_NOTE = '요새에서';

/** 장면을 처음부터 끝까지 다시 보고 회관으로 돌아온다 */
function replay(sc: Scene, i = 0) {
  const last = i >= sc.pages.length - 1;
  ui.dialog({ ...sc.pages[i], choices: [{ label: last ? '회관으로' : '다음', primary: true, action: () => (last ? renderHall() : replay(sc, i + 1)) }] });
}

export function renderHall() {
  const s = run.save;
  const acts: Actions = {
    sub: (el) => {
      view.hallSub = el.dataset.id as typeof view.hallSub;
      renderHall();
    },
    replay: (el) => {
      const sc = SCENES.find((x) => x.id === el.dataset.id);
      if (sc) replay(sc);
    },
    chapter: (el) => {
      const c = CHAPTERS.find((x) => x.id === el.dataset.id);
      if (c) playChapter(c, renderHall);
    },
    clue: (el) => readClue(el.dataset.id as ClueId, renderHall),
  };
  let body: string;
  if (view.hallSub === 'story') {
    const scene = (sc: Scene) =>
      sc.seen(s.flags)
        ? `<div class="card">${face(sc.face ?? '')}<div class="c-main"><div class="c-title">${esc(sc.name)}</div><p>${esc(sc.pages[0].title)}</p></div><div class="c-side"><button data-act="replay" data-id="${sc.id}">다시 보기</button></div></div>`
        : `<div class="card lock">${face(sc.face ?? '', 'unknown')}<div class="c-main"><div class="c-title">???</div><p>아직 보지 못한 이야기</p></div></div>`;
    const chapter = (c: Chapter) =>
      s.story.seen.includes(c.id)
        ? `<div class="card">${face(c.face)}<div class="c-main"><div class="c-title">${esc(c.name)}</div><p>${esc(CHAPTER_NOTE)}</p></div><div class="c-side"><button data-act="chapter" data-id="${c.id}">다시 보기</button></div></div>`
        : `<div class="card lock">${face(c.face, 'unknown')}<div class="c-main"><div class="c-title">???</div><p>${esc(c.hint ?? '아직 보지 못한 이야기')}</p></div></div>`;
    // 우두머리를 쓰러뜨린 장면 바로 뒤에 그다음 요새 장면
    body = SCENES.map((sc, i) => scene(sc) + (i ? chapter(CHAPTERS[i - 1]) : '')).join('');
    // 뒷이야기는 엔딩을 본 뒤에만 자리가 보인다
    if (s.flags.dragonDefeated) body += `<h4 class="sect">뒷이야기</h4>${CHAPTERS.filter((c) => c.when).map(chapter).join('')}`;
    const found = CLUES.filter((c) => s.story.clues.includes(c.id));
    body += `<h4 class="sect">옛 기사단의 단서 <small>${found.length} / ${CLUES.length}</small></h4>${found
      .map((c) => `<div class="card"><div class="c-main"><div class="c-title">${esc(c.name)}</div><p>${esc(MAPS[c.map].name)} · ${esc(MAPS[c.map].open!.places.find((p) => p.id === c.place)!.name)}</p></div><div class="c-side"><button data-act="clue" data-id="${c.id}">읽기</button></div></div>`)
      .join('')}${found.length < CLUES.length ? '<p class="note">넓은 지역의 명소에서 반짝이는 자리 조사. 가 본 지역의 소문은 메뉴 → 수첩.</p>' : ''}`;
    body += ECHOES.filter((c) => s.story.clues.includes(c.id))
      .map((c) => `<div class="card"><div class="c-main"><div class="c-title">${esc(c.name)}</div><p>시련의 굴 · 봉인의 균열</p></div><div class="c-side"><button data-act="clue" data-id="${c.id}">읽기</button></div></div>`)
      .join('');
  } else {
    body = GIANT_DEFS.map((g) => {
      const n = s.codex.kills[g.kind] ?? 0;
      const region = GIANT_REGIONS.find((r) => GIANTS[r] === g)!;
      if (!n) return `<div class="card lock">${face(g.kind, 'unknown')}<div class="c-main"><div class="c-title">???</div><p>빈 받침대. ${s.visited.includes(region) ? `${esc(MAPS[region].name)}의 거인` : '아직 모르는 거인'}</p></div></div>`;
      const gear = giantGear(region);
      const have = gear.filter((b) => s.codex.items.includes(b.id));
      return `<div class="card">${face(g.kind)}<div class="c-main"><div class="c-title">${esc(g.name)}<small>${n}번 처치</small></div><p>${esc(MAPS[region].name)} · 장비 ${have.length}/${gear.length}</p><div class="hall-gear">${gear.map((b) => (have.includes(b) ? iconHtml(b.id) : '<span class="ico none">?</span>')).join('')}</div></div></div>`;
    }).join('');
  }
  const tabs = subTabs(view.hallSub, [
    { id: 'story', label: '지난 이야기' },
    { id: 'giant', label: `거인 전리품 ${GIANT_DEFS.filter((g) => s.codex.kills[g.kind]).length}/${GIANT_DEFS.length}` },
  ]);
  show(`${head('기사단 회관', s.flags.dragonDefeated ? '벽에 걸린 금빛 깃발' : '벽에 걸린 낡은 깃발')}${tabs}<div class="ui-scroll list">${body}</div>`, acts, { closable: true, wide: true, cls: 'keep', view: `hall:${view.hallSub}` });
}
