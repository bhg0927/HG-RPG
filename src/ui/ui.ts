/**
 * 화면 위에 겹치는 HTML 화면들의 입구. 메뉴는 menu/, 마을 사람은 npc/, 창 바탕은 panel.ts 에 있다.
 * 게임 그림(Phaser)과 따로 움직이며, 창이 열리면 onModalChange 로 알린다.
 */
import { view, esc, nl, root, panel, toasts, show, hide, init, isOpen, onTitle, fmtTime, type Actions, type MenuTab } from './panel';
import './theme.css';
import './ui.css';
import './menus.css';
import type { MapId, NpcId } from '../data/maps';
import type { BuildingId, MealId, Stage } from '../data/rebuild';
import { renderHall, renderInn, renderTower } from './npc/buildings';
import { broughtHome, lookErrand, talkPerson } from './npc/people';
import { renderRebuild } from './npc/rebuild';
import { PEOPLE, PERSON_BY_ID, type PersonId } from '../data/people';
import { lookClue, playChapter } from './npc/story';
import type { Chapter, ClueId } from '../data/chapters';
import { hasSave, loadGame, run, startNewGame } from '../state/game';
import { SAVE_KEY, parseSave } from '../state/save';
import type { BossId } from '../systems/awaken';
import { codexBonus } from '../systems/codex';
import { nextCost, openStage } from '../systems/rebuild';
import { STORY } from '../data/story';
import { renderMenu } from './menu/index';
import { renderPractice } from './npc/practice';
import { renderBoard } from './npc/board';
import { renderCaptain } from './npc/captain';
import { talkElder } from './npc/elder';
import { renderShop } from './npc/shop';
import { renderSmith } from './npc/smith';
import { renderBlessingPick, renderDeepGate } from './npc/deepGate';
import { talkCampfire } from './npc/campfire';
import { renderWaypoints } from './npc/waypoints';
import { clearToasts, pushToast } from './toast';
import { face } from './parts';

export interface StartInfo {
  map: MapId;
  arrive: string;
  intro?: boolean;
}

interface Choice {
  label: string;
  action: () => void;
  primary?: boolean;
}

/** 말하는 사람 이름 → 얼굴 */
export const SPEAKER_FACE: Record<string, NpcId> = { '상인 브람': 'merchant', '대장장이 고른': 'smith', '용병대장 하르크': 'captain', '촌장 에드릭': 'elder', ...Object.fromEntries(PEOPLE.map((p) => [p.name, p.id])) };
const isPerson = (id: NpcId): id is PersonId => id in PERSON_BY_ID;

/** 아직 더 지을 단계가 있으면 재건 화면으로 가는 선택지 */
const rebuildChoice = (id: BuildingId, label: string): Choice[] => (nextCost(run.save.town, id) && openStage(run.save.flags) > run.save.town.built[id] ? [{ label, action: () => renderRebuild(id) }] : []);

export const ui = {
  /** 창이 열리고 닫힐 때 (main.ts 에서 게임을 멈추고 다시 움직이는 데 쓴다) */
  onModalChange: (_open: boolean) => {},
  /** 지금 있는 지도 (WorldScene 이 채운다) */
  here: 'town' as MapId,
  /** 지금 선 칸 (길잡이 돌에 말을 걸 때 WorldScene 이 채운다) */
  hereAt: null as { x: number; y: number } | null,
  /** 다른 지도로 이동 (WorldScene 이 채운다) */
  onTravel: (_to: MapId, _arrive: string, _depth?: number) => {},
  hooks: {
    restartWorld: (_start: StartInfo) => {},
    /** 모닥불에서 쉴 수 없는 까닭 (쉴 수 있으면 null) · 쉬기 (WorldScene 이 채운다) */
    restBlock: (): string | null => null,
    /** 쉬기. 먹은 식사와 여관에 낼 값 */
    rest: (_meal: MealId | '' = '', _price = 0) => {},
    /** 건물을 지은 뒤 요새 모습을 다시 그린다 · 건물 그림 (WorldScene 이 채운다) */
    rebuilt: (_id: BuildingId, _stage: number) => {},
    /** 훈련장에서 우두머리와 연습 시작 (WorldScene 이 채운다) */
    practice: (_id: BossId, _lv: number) => {},
    /** 단서를 처음 읽었다 (표시를 거둔다) */
    clueFound: (_id: ClueId) => {},
    /** 사람을 따라오게 했다 · 구했다 · 부탁한 것을 찾았다 (넓은 지역) */
    folk: (_id: PersonId, _what: 'follow' | 'saved' | 'found') => {},
    /** 요새의 사람 · 밭 · 사냥개를 다시 놓는다 · 쓰다듬기 */
    folkHome: () => {},
    petDog: () => {},
    buildingPic: (_id: BuildingId, _stage: Stage): string => '',
  },

  isOpen() {
    return isOpen();
  },

  close() {
    if (hide()) ui.onModalChange(false);
  },

  /** 알림을 화면 위쪽에 띄울지 (캐릭터가 화면 아래쪽에 있으면 위로 피한다) */
  /** 화면 요소를 얹는 바탕 (전투 화면 표시가 쓴다) */
  root(): HTMLElement {
    init();
    return root;
  },

  toastSide(top: boolean) {
    init();
    toasts.classList.toggle('top', top);
  },

  /** 지역을 옮길 때: 기다리던 알림은 버린다 (지난 지역 안내가 남지 않게) */
  clearToasts() {
    clearToasts();
  },

  /**
   * 짧은 알림. 한 번에 하나씩 차례로 띄워 화면을 덮지 않는다.
   * 위험(danger)은 줄 앞으로, 같은 문장은 한 번만, 밀리면 짧게 보여 준다.
   */
  toast(text: string, kind: 'info' | 'good' | 'warn' | 'danger' | 'item' = 'info', color?: string) {
    init();
    pushToast(text, kind, color);
  },

  /** 큰 성장 순간 알림 (화면 가운데 위, 잠깐) */
  banner(title: string, sub: string, color = '#ffb43a') {
    init();
    const box = root.querySelector('.ui-banners')!;
    const el = document.createElement('div');
    el.className = 'ui-banner';
    el.style.setProperty('--c', color);
    el.innerHTML = `<div class="b-title">${esc(title)}</div><div class="b-sub">${esc(sub)}</div>`;
    box.appendChild(el);
    while (box.children.length > 2) box.firstElementChild?.remove();
    setTimeout(() => el.classList.add('out'), 3600);
    setTimeout(() => el.remove(), 4200);
  },

  dialog(d: { title?: string; speaker?: string; text: string; choices: Choice[] }) {
    const choices = d.choices
      .map((c, i) => `<button class="${c.primary || i === 0 ? 'primary' : ''}" data-act="c${i}">${esc(c.label)}</button>`)
      .join('');
    const acts: Actions = {};
    d.choices.forEach((c, i) => {
      acts[`c${i}`] = () => {
        ui.close();
        c.action();
      };
    });
    show(
      `${d.title ? `<h3>${esc(d.title)}</h3>` : ''}${d.speaker ? `<div class="npc-head talk">${SPEAKER_FACE[d.speaker] ? face(SPEAKER_FACE[d.speaker]) : ''}<div class="npc-who"><b>${esc(d.speaker)}</b></div></div>` : ''}
       <div class="ui-scroll text">${nl(d.text)}</div><div class="btns col">${choices}</div>`,
      acts,
      { cls: 'dialog' },
    );
  },

  /** 데려오던 사람과 다 왔다 */
  brought(id: PersonId) {
    broughtHome(id);
  },

  talk(npc: NpcId) {
    if (npc === 'board') {
      renderBoard();
    } else if (npc === 'campfire') {
      talkCampfire();
    } else if (npc === 'inn') {
      renderInn();
    } else if (npc === 'clue') {
      lookClue();
    } else if (npc === 'errand') {
      lookErrand();
    } else if (npc === 'dog') {
      ui.hooks.petDog();
    } else if (isPerson(npc)) {
      talkPerson(npc);
    } else if (npc === 'tower') {
      renderTower();
    } else if (npc === 'hall') {
      renderHall();
    } else if (npc === 'waypoint') {
      renderWaypoints();
    } else if (npc === 'elder') {
      talkElder();
    } else if (npc === 'captain') {
      ui.dialog({
        speaker: '용병대장 하르크',
        text: '늑대 우두머리를 잡았다는 그 견습 기사로군. 내 사람들이 일거리를 찾고 있네.\n\n돈만 내면 사냥터까지 따라가 주지. 뼛조각을 가져오면 훈련도 시켜 주고. 맞아도 죽지는 않는 질긴 놈들이니 걱정 말게.',
        choices: [
          { label: '용병 보기', action: () => renderCaptain(), primary: true },
          ...(run.save.town.built.yard >= 3 ? [{ label: '우두머리와 연습', action: () => renderPractice() }] : []),
          ...rebuildChoice('yard', '훈련장 고치기'),
          { label: '그만두기', action: () => {} },
        ],
      });
    } else if (npc === 'merchant') {
      ui.dialog({
        speaker: '상인 브람',
        text: '어서 오게! 요즘 길이 험해서 물건 구하기가 하늘의 별 따기야. 그래도 자네한텐 싸게 주지.',
        choices: [
          {
            label: '물건 보기',
            action: () => {
              view.shopTab = 'buy';
              renderShop();
            },
          },
          ...rebuildChoice('shop', '노점 고치기'),
          { label: '그만두기', action: () => {} },
        ],
      });
    } else if (!run.save.flags.chiefDefeated) {
      ui.dialog({
        speaker: '대장장이 고른',
        text: '화덕이 식은 지 오래야. 고블린 놈들이 광석 길을 막아서 쇠를 구할 수가 없거든.\n\n족장 놈을 처리하면 자네 장비를 제대로 손봐 주지.',
        choices: [{ label: '알겠습니다', action: () => {} }],
      });
    } else {
      ui.dialog({
        speaker: '대장장이 고른',
        text: '족장을 잡았다며? 덕분에 화덕에 다시 불이 붙었네. 뭘 손봐 줄까?',
        choices: [
          {
            label: '대장간 열기',
            action: () => {
              view.smithTab = 'enhance';
              renderSmith();
            },
          },
          ...rebuildChoice('smith', '대장간 고치기'),
          { label: '그만두기', action: () => {} },
        ],
      });
    }
  },

  /** 엔딩: 이야기 몇 장 → 기록 화면 → onDone */
  ending(onDone: () => void) {
    const s = run.save;
    const { pages } = STORY.ending;
    const credits = () => {
      const cb = codexBonus(s.codex);
      const rows = [
        ['레벨', s.level],
        ['플레이 시간', fmtTime(s.stats.playMs)],
        ['처치한 몬스터', s.stats.kills.toLocaleString('ko-KR')],
        ['최고 연속 처치', s.stats.bestCombo],
        ['주운 전설 장비', s.stats.legendaries],
        ['쓰러진 횟수', s.stats.deaths],
        ['도감', `몬스터 ${cb.monsters}/${cb.monstersTotal} · 장비 ${cb.items}/${cb.itemsTotal}`],
      ]
        .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
        .join('');
      show(
        `<h3>용의 잔불, 끝</h3>
         <div class="ui-scroll"><div class="trail">${['chief', 'bigwolf', 'golem', 'hydra', 'dragon'].map((b) => `<div class="done">${face(b)}</div>`).join('')}</div><table class="stats">${rows}</table>
         <p class="muted small">여기까지 함께해 주셔서 고맙습니다.<br>모험은 계속됩니다: 「시련의 굴」을 더 깊이, 도감을 끝까지, 전설 장비를 모두.</p></div>
         <div class="btns col"><button class="primary big" data-act="done">요새로 돌아가기</button></div>`,
        { done: () => { ui.close(); onDone(); } },
        { cls: 'dialog' },
      );
    };
    const step = (i: number) => {
      if (i >= pages.length) return credits();
      ui.dialog({ title: pages[i].title, text: pages[i].text, choices: [{ label: i < pages.length - 1 ? '다음' : '기록 보기', action: () => step(i + 1), primary: true }] });
    };
    step(0);
  },

  /** 이야기 한 장 */
  chapter(c: Chapter, onDone: () => void) {
    playChapter(c, onDone);
  },

  /** 요새 재건 화면 */
  rebuild(focus?: BuildingId) {
    renderRebuild(focus);
  },

  /** 시련의 굴 입구: 이어하기 · 시작 층 고르기 */
  deepGate() {
    renderDeepGate();
  },

  /** 축복 고르기 (남은 만큼) */
  pickBlessings(onDone: () => void) {
    renderBlessingPick(onDone);
  },

  openMenu(tab?: MenuTab) {
    if (isOpen() && !panel.classList.contains('keep')) return; // 대화 중엔 열지 않음
    if (tab) view.tab = tab;
    view.selected = null;
    view.itemMore = false;
    view.confirm = null;
    renderMenu();
  },

  showTitle(onStart: (start: StartInfo) => void) {
    init();
    const saved = hasSave() ? parseSave(localStorageGet()) : null;
    const bg = titleBackdrop(saved?.settings.lowFx ?? false);
    const go = (start: StartInfo) => {
      bg.classList.add('out');
      onTitle(false);
      setTimeout(() => bg.remove(), 600);
      onStart(start);
    };
    onTitle(true);
    let armed = false;
    const render = () => {
      const cont = saved
        ? `<button class="primary big" data-act="cont">이어하기 <small>Lv ${saved.level} · ${saved.gold} G${saved.flags.chiefDefeated ? ' · 족장 처치' : ''}</small></button>`
        : '';
      const ios = /iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone;
      show(
        `<div class="title-logo">용의 잔불</div>
         <div class="title-sub">Embers of the Wyrm · 가제</div>
         <div class="btns col">${cont}
           <button class="${saved ? (armed ? 'danger' : '') : 'primary big'}" data-act="new">${armed ? '기존 저장을 지우고 새로 시작' : '새로 시작'}</button>
         </div>
         ${ios ? '<p class="muted small">팁: Safari 공유 버튼 → “홈 화면에 추가”로 실행하면 전체 화면이 되고 저장도 더 오래 유지됩니다.</p>' : ''}
         <p class="muted small">한 손 세로 화면 · 효과음 크기는 메뉴 → 설정</p>`,
        {
          cont: () => {
            loadGame();
            ui.close();
            go({ map: 'town', arrive: 'a', intro: !run.save.flags.introSeen });
          },
          new: () => {
            if (saved && !armed) {
              armed = true;
              render();
              return;
            }
            startNewGame();
            ui.close();
            go({ map: 'town', arrive: 'a', intro: true });
          },
        },
        { cls: 'title' },
      );
    };
    render();
  },
};

/** 타이틀 뒤 풍경: 밤하늘, 산맥과 붉게 빛나는 화산, 날아가는 용 그림자, 솟아오르는 불씨 */
function titleBackdrop(low: boolean): HTMLDivElement {
  root.querySelector('.title-bg')?.remove();
  const bg = document.createElement('div');
  bg.className = 'title-bg';
  const embers = Array.from({ length: low ? 8 : 26 }, () => {
    const left = Math.random() * 100;
    const dur = 5 + Math.random() * 6;
    const delay = -Math.random() * dur;
    const size = 2 + Math.random() * 3;
    const drift = (Math.random() - 0.5) * 60;
    return `<i style="left:${left.toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;animation-duration:${dur.toFixed(1)}s;animation-delay:${delay.toFixed(1)}s;--dx:${drift.toFixed(0)}px"></i>`;
  }).join('');
  bg.innerHTML = `
    <div class="tb-glow"></div>
    <svg class="tb-wyrm" viewBox="0 0 120 50" aria-hidden="true"><path d="M60 26 C52 14 40 6 22 4 C30 10 34 14 36 20 C28 16 16 16 4 20 C18 22 30 26 40 30 C46 31 52 31 56 30 L50 40 L58 34 L62 44 L64 32 C70 33 78 33 84 30 C94 26 106 22 116 20 C104 16 92 16 84 20 C86 14 90 10 98 4 C80 6 68 14 60 26 Z"/></svg>
    <svg class="tb-hills" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
      <path class="far" d="M0 110 L40 80 L70 95 L110 60 L150 90 L190 70 L230 96 L270 64 L310 88 L350 72 L400 92 L400 160 L0 160 Z"/>
      <path class="volcano" d="M150 160 L205 52 L218 48 L232 54 L290 160 Z"/>
      <path class="lava" d="M210 50 L216 70 L212 92 L220 120 L224 160 L218 160 L214 122 L206 94 L211 70 Z"/>
      <path class="near" d="M0 130 L50 112 L90 126 L140 108 L180 130 L240 118 L300 134 L350 116 L400 128 L400 160 L0 160 Z"/>
    </svg>
    <div class="tb-embers">${embers}</div>`;
  root.prepend(bg);
  return bg;
}

function localStorageGet(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

