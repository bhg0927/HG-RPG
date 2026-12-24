/**
 * 다시 세운 건물 안: 여관 · 파수탑 · 기사단 회관
 */
import { GIANT_DEFS, GIANTS } from '../../data/giants';
import { HUNTERS } from '../../data/hunters';
import type { RegionId } from '../../data/items';
import { MAPS } from '../../data/maps';
import { MEAL_BY_ID, MEALS, type MealId } from '../../data/rebuild';
import { type Chapter, CHAPTERS, type ClueId, CLUES, ECHOES } from '../../data/chapters';
import { type Scene, SCENES } from '../../data/story';
import { NIGHT_FOES, VARIANTS } from '../../data/variants';
import { persist, run } from '../../state/game';
import { dayIndex, isNight, phaseAt, restTo } from '../../systems/daytime';
import { GIANT_REGIONS, giantGear, giantState } from '../../systems/giants';
import { eatMeal, mealPrice, mealUntil, openStage, restPrice } from '../../systems/rebuild';
import { forecast, WEATHER_NAME } from '../../systems/weather';
import { earnedTitles, TITLES } from '../../systems/titles';
import { iconHtml, lootHtml } from '../icons';
import { face, goldHtml, subTabs } from '../parts';
import { type Actions, esc, show, view } from '../panel';
import { ui } from '../ui';
import { renderRebuild, talkRuin } from './rebuild';
import { playChapter, readClue } from './story';

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60000));
const head = (name: string, line: string) => `<div class="rb-head"><div class="npc-who"><b>${name}</b><small>${line}</small></div><div class="purse">${goldHtml(run.save.gold)}</div></div>`;
/** 다음 단계 알림. 3단계는 열린 뒤에만 */
const upgrade = (stage: number, ...text: [string, string]) =>
  stage < Math.max(2, openStage(run.save.flags)) ? `<div class="btns"><button class="wide-btn" data-act="up">${stage + 1}단계로 더 짓기 <small>${text[stage - 1]}</small></button></div>` : '';

// ---------------------------------------------------------------------------
// 여관
// ---------------------------------------------------------------------------

export function renderInn() {
  const s = run.save;
  const stage = s.town.built.inn;
  if (!stage) return talkRuin('inn');
  const rest = restPrice(s.level);
  const meal = mealPrice(s.level);
  const to = restTo(s.clock).to === 'night' ? '밤' : '아침';
  const now = s.town.meal ? MEAL_BY_ID[s.town.meal] : null;
  const price = (n: number, label: string) => `${label}<small>${goldHtml(n)}</small>`;
  const rows = MEALS.map(
    (m) => `<div class="card ${now?.id === m.id ? 'on' : ''}"><span class="gem-box">${lootHtml(m.art)}</span><div class="c-main"><div class="c-title">${m.name}${now?.id === m.id ? '<small>지금 듣는 중</small>' : ''}</div><p>${m.desc}</p></div>
      <div class="c-side"><button class="price" data-act="restMeal" data-id="${m.id}" ${s.gold < rest + meal ? 'disabled' : ''}>${price(rest + meal, '먹고 쉬기')}</button><button class="price" data-act="eat" data-id="${m.id}" ${s.gold < meal || (now?.id === m.id && (stage < 3 || s.town.mealMore)) ? 'disabled' : ''}>${price(meal, '먹기만')}</button></div></div>`,
  ).join('');
  show(
    `${head('여관', `${to}까지 푹 쉬어 가세요`)}
     <div class="ui-scroll list">
       <div class="card"><div class="c-main"><div class="c-title">${to}까지 쉬기</div><p>10분을 기다리지 않아도 됩니다. 체력이 가득 찹니다.${now ? (s.town.mealMore ? `<br><b class="up">쉬어도 「${now.name}」 효과가 한 번 더 이어집니다.</b>` : `<br><b class="lack">쉬면 「${now.name}」 효과가 끝납니다.</b>`) : ''}</p></div><div class="c-side"><button class="price" data-act="rest" ${s.gold < rest ? 'disabled' : ''}>${price(rest, '쉬기')}</button></div></div>
       ${stage >= 2 ? `<h4 class="sect">식사 <small>한 번에 하나, ${stage >= 3 ? '두 번' : '다음에'} 쉴 때까지</small></h4>${rows}` : ''}
     </div>
     ${upgrade(stage, '식사 고르기', '식사가 한 번 더 이어짐')}`,
    {
      rest: () => {
        ui.close();
        ui.hooks.rest('', rest);
      },
      restMeal: (el) => {
        ui.close();
        ui.hooks.rest(el.dataset.id as MealId, rest + meal);
      },
      eat: (el) => {
        if (s.gold < meal) return;
        s.gold -= meal;
        eatMeal(s.town, el.dataset.id as MealId);
        persist();
        const m = MEAL_BY_ID[el.dataset.id as MealId];
        ui.toast(`${m.name}: ${m.desc} (${mealUntil(s.town)})`, 'good');
        renderInn();
      },
      up: () => renderRebuild('inn'),
    },
    { closable: true, wide: true, cls: 'keep', view: 'inn' },
  );
}

// ---------------------------------------------------------------------------
// 파수탑
// ---------------------------------------------------------------------------

export function renderTower() {
  const s = run.save;
  const stage = s.town.built.tower;
  if (!stage) return talkRuin('tower');
  const { phase, left } = phaseAt(s.clock);
  const known = (r: RegionId) => s.visited.includes(r);
  const row = (r: RegionId, art: string, name: string, state: string, cls: string, note: string) =>
    known(r)
      ? `<div class="card ${cls === 'up' ? 'on' : ''}">${face(art)}<div class="c-main"><div class="c-title">${esc(MAPS[r].name)}<small>${esc(name)}</small></div><p><b class="${cls}">${state}</b><br>${esc(note)}</p></div></div>`
      : `<div class="card lock">${face(art, 'unknown')}<div class="c-main"><div class="c-title">???</div><p>아직 가 보지 않은 지역입니다</p></div></div>`;
  const giants = GIANT_REGIONS.map((r) => {
    const g = GIANTS[r]!;
    const st = giantState(s.clock, s.giants[r]);
    const [state, cls, note] =
      st === 'awake'
        ? (['깨어나 걸어 다닙니다', 'up', '노을이 질 때까지 만날 수 있습니다'] as const)
        : st === 'gone'
          ? (['오늘은 이미 잡았습니다', 'muted', '다음 날 다시 깨어납니다'] as const)
          : (['잠들어 있습니다', 'muted', phase === 'day' ? '곧 일어납니다' : '아침이 되고 조금 뒤에 일어납니다'] as const);
    return row(r, g.kind, g.name, state, cls, `권장 Lv ${g.level} · ${note}`);
  }).join('');
  const night = isNight(s.clock);
  const hunters = (Object.keys(NIGHT_FOES) as RegionId[])
    .map((r) => {
      const id = NIGHT_FOES[r]![1];
      const done = s.hunted[r] === dayIndex(s.clock);
      const state = done ? '오늘 밤 몫은 이미 잡았습니다' : night ? '지금 돌아다닙니다' : phase === 'dawn' ? '날이 밝아 물러갔습니다' : '오늘 밤 나타납니다';
      return row(r, VARIANTS[id].base, VARIANTS[id].name, state, done || phase === 'dawn' ? 'muted' : 'up', HUNTERS[id]!.tell);
    })
    .join('');
  const sky = (['field', 'forest', 'swamp', 'volcano'] as const)
    .filter(known)
    .map((r) => {
      const { now, next, left } = forecast(s.clock, r);
      return `<div class="card"><div class="c-main"><div class="c-title">${esc(MAPS[r].name)}<small>지금 ${WEATHER_NAME[now]}</small></div><p>${now === next ? `${minutes(left)}분 뒤에도 ${WEATHER_NAME[next]}` : `<b class="up">${minutes(left)}분쯤 뒤 ${WEATHER_NAME[next]}</b>`}</p></div></div>`;
    })
    .join('');
  const when = { day: `낮입니다. ${minutes(left)}분쯤 뒤에 해가 기웁니다`, dusk: `노을입니다. ${minutes(left)}분쯤 뒤에 밤이 됩니다`, night: `밤입니다. ${minutes(left)}분쯤 뒤에 동이 틉니다`, dawn: `새벽입니다. ${minutes(left)}분쯤 뒤에 아침이 옵니다` }[phase];
  show(
    `${head('파수탑', when)}
     <div class="ui-scroll list"><h4 class="sect">거인</h4>${giants}${stage >= 2 ? `<h4 class="sect">밤의 사냥꾼</h4>${hunters}` : ''}${stage >= 3 ? `<h4 class="sect">하늘 <small>날씨는 풍경만 바꿉니다</small></h4>${sky}` : ''}</div>
     ${upgrade(stage, '사냥꾼이 나올 지역', '지역마다 다음 날씨')}`,
    { up: () => renderRebuild('tower') },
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
  const stage = s.town.built.hall;
  if (!stage) return talkRuin('hall');
  if (stage < 2) view.hallSub = 'story';
  const acts: Actions = {
    sub: (el) => {
      view.hallSub = el.dataset.id as typeof view.hallSub;
      renderHall();
    },
    up: () => renderRebuild('hall'),
    replay: (el) => {
      const sc = SCENES.find((x) => x.id === el.dataset.id);
      if (sc) replay(sc);
    },
    chapter: (el) => {
      const c = CHAPTERS.find((x) => x.id === el.dataset.id);
      if (c) playChapter(c, renderHall);
    },
    clue: (el) => readClue(el.dataset.id as ClueId, renderHall),
    title: (el) => {
      s.title = s.title === el.dataset.id ? '' : el.dataset.id!;
      persist();
      renderHall();
    },
  };
  const got = earnedTitles(s);
  let body: string;
  if (view.hallSub === 'story') {
    const scene = (sc: Scene) =>
      sc.seen(s.flags)
        ? `<div class="card">${face(sc.face ?? '')}<div class="c-main"><div class="c-title">${esc(sc.name)}</div><p>${esc(sc.pages[0].title)}</p></div><div class="c-side"><button data-act="replay" data-id="${sc.id}">다시 보기</button></div></div>`
        : `<div class="card lock">${face(sc.face ?? '', 'unknown')}<div class="c-main"><div class="c-title">???</div><p>아직 보지 못한 이야기입니다</p></div></div>`;
    const chapter = (c: Chapter) =>
      s.story.seen.includes(c.id)
        ? `<div class="card">${face(c.face)}<div class="c-main"><div class="c-title">${esc(c.name)}</div><p>${esc(CHAPTER_NOTE)}</p></div><div class="c-side"><button data-act="chapter" data-id="${c.id}">다시 보기</button></div></div>`
        : `<div class="card lock">${face(c.face, 'unknown')}<div class="c-main"><div class="c-title">???</div><p>${esc(c.hint ?? '아직 보지 못한 이야기입니다')}</p></div></div>`;
    // 우두머리를 쓰러뜨린 장면 바로 뒤에 그다음 요새 장면
    body = SCENES.map((sc, i) => scene(sc) + (i ? chapter(CHAPTERS[i - 1]) : '')).join('');
    // 뒷이야기는 엔딩을 본 뒤에만 자리가 보인다
    if (s.flags.dragonDefeated) body += `<h4 class="sect">뒷이야기</h4>${CHAPTERS.filter((c) => c.when).map(chapter).join('')}`;
    const found = CLUES.filter((c) => s.story.clues.includes(c.id));
    body += `<h4 class="sect">옛 기사단의 단서 <small>${found.length} / ${CLUES.length}</small></h4>${found
      .map((c) => `<div class="card"><div class="c-main"><div class="c-title">${esc(c.name)}</div><p>${esc(MAPS[c.map].name)} · ${esc(MAPS[c.map].open!.places.find((p) => p.id === c.place)!.name)}</p></div><div class="c-side"><button data-act="clue" data-id="${c.id}">읽기</button></div></div>`)
      .join('')}${found.length < CLUES.length ? '<p class="note">넓은 지역의 명소에서 반짝이는 자리를 살펴보세요. 가 본 지역의 소문은 메뉴 → 수첩에 있습니다.</p>' : ''}`;
    body += ECHOES.filter((c) => s.story.clues.includes(c.id))
      .map((c) => `<div class="card"><div class="c-main"><div class="c-title">${esc(c.name)}</div><p>시련의 굴 · 봉인의 균열</p></div><div class="c-side"><button data-act="clue" data-id="${c.id}">읽기</button></div></div>`)
      .join('');
  } else if (view.hallSub === 'title') {
    body =
      TITLES.filter((t) => got.includes(t.id))
        .map((t) => `<div class="card ${s.title === t.id ? 'on' : ''}"><div class="c-main"><div class="c-title gold-t">${esc(t.name)}</div><p>${esc(t.how)}</p></div><div class="c-side"><button data-act="title" data-id="${t.id}">${s.title === t.id ? '떼기' : '달기'}</button></div></div>`)
        .join('') || '<div class="empty-note">아직 얻은 칭호가 없습니다.<br><small>거인이나 드래곤을 쓰러뜨리면 이곳에 걸립니다.</small></div>';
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
  const tabs =
    stage >= 2
      ? subTabs(view.hallSub, [
          { id: 'story', label: '지난 이야기' },
          { id: 'title', label: `칭호 ${got.length}/${TITLES.length}` },
          { id: 'giant', label: `거인 전리품 ${GIANT_DEFS.filter((g) => s.codex.kills[g.kind]).length}/${GIANT_DEFS.length}` },
        ])
      : '';
  show(`${head('기사단 회관', stage >= 3 ? '벽에 금빛 깃발이 걸려 있습니다' : '벽에 낡은 깃발이 걸려 있습니다')}${tabs}<div class="ui-scroll list">${body}</div>${upgrade(stage, '칭호 · 거인 전리품', '금빛 깃발')}`, acts, { closable: true, wide: true, cls: 'keep', view: `hall:${view.hallSub}` });
}
