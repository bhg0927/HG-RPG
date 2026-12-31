/**
 * 화면 위에 겹치는 HTML 화면들의 입구. 메뉴는 menu/, 마을 사람은 npc/, 창 바탕은 panel.ts 에 있다.
 * 게임 그림(Phaser)과 따로 움직이며, 창이 열리면 onModalChange 로 알린다.
 */
import { view, esc, nl, root, panel, toasts, show, hide, init, isOpen, onTitle, fmtTime, type Actions, type MenuTab } from './panel';
import './theme.css';
import './ui.css';
import './menus.css';
import type { MapId, NpcId } from '../data/maps';
import { renderHall, renderInn, renderTower } from './npc/buildings';
import { broughtHome, lookErrand, talkPerson } from './npc/people';
import { PEOPLE, PERSON_BY_ID, type PersonId } from '../data/people';
import { lookClue, playChapter } from './npc/story';
import { type Chapter, type ClueId, ME } from '../data/chapters';
import { loadGame, run, savedGame, startNewGame } from '../state/game';
import type { BossId } from '../systems/awaken';
import { codexBonus } from '../systems/codex';
import { LEADER } from '../data/chapters';
import { NAMES, type WinterMove } from '../data/names';
import { STORY } from '../data/story';
import { nameSoFar } from '../systems/names';
import { renderMenu } from './menu/index';
import { renderPractice } from './npc/practice';
import { practiceList } from '../systems/practice';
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
import { titleBackdrop } from './titleArt';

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
export const SPEAKER_FACE: Record<string, NpcId | 'hero' | 'leader'> = { [ME]: 'hero', '상인 브람': 'merchant', '대장장이 고른': 'smith', '용병대장 하르크': 'captain', '촌장 에드릭': 'elder', [LEADER]: 'leader', ...Object.fromEntries(PEOPLE.map((p) => [p.name, p.id])) };
const isPerson = (id: NpcId): id is PersonId => id in PERSON_BY_ID;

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
    /** 쉬기. 여관에 낼 값 */
    rest: (_price = 0) => {},
    /** 훈련장에서 우두머리와 연습 시작 (WorldScene 이 채운다) */
    practice: (_id: BossId, _lv: number) => {},
    /** 단서를 처음 읽었다 (표시를 거둔다) */
    clueFound: (_id: ClueId) => {},
    /** 이름 조각을 처음 읽었다 */
    nameFound: (_id: WinterMove) => {},
    /** 화톳불 앞에서 (눈 덮인 고개) */
    beacon: () => {},
    /** 사람을 따라오게 했다 · 구했다 · 부탁한 것을 찾았다 (넓은 지역) */
    folk: (_id: PersonId, _what: 'follow' | 'saved' | 'found') => {},
    /** 요새의 사람 · 밭 · 사냥개를 다시 놓는다 · 쓰다듬기 */
    folkHome: () => {},
    petDog: () => {},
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
    // 말이 길어 글이 잘리면 얼굴을 줄여 자리를 내준다
    const text = root.querySelector('.ui-panel .ui-scroll.text');
    if (text && text.scrollHeight > text.clientHeight + 1) root.querySelector('.npc-head.talk')?.classList.add('small');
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
    } else if (npc === 'beacon') {
      ui.hooks.beacon();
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
          ...(practiceList(run.save).length ? [{ label: '우두머리와 연습', action: () => renderPractice() }] : []),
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
        `<h3>이그나르드, 끝</h3>
         <div class="ui-scroll"><div class="trail">${['chief', 'bigwolf', 'golem', 'hydra', 'dragon'].map((b) => `<div class="done">${face(b)}</div>`).join('')}</div><table class="stats">${rows}</table>
         <p class="muted small">여기까지 함께한 여정에 감사를.<br>계속되는 모험: 「시련의 굴」을 더 깊이, 도감을 끝까지, 전설 장비를 모두.</p></div>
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

  /** 긴 겨울의 결말: 이야기 몇 장 → 기록 → onDone */
  winterEnding(onDone: () => void) {
    const s = run.save;
    const { pages } = STORY.winter;
    const n = s.winter.names.length;
    const credits = () => {
      const rows = [
        ['레벨', s.level],
        ['플레이 시간', fmtTime(s.stats.playMs)],
        ['겨울의 이름', `${nameSoFar(s.winter.names)} (${n} / ${NAMES.length})`],
        ['살린 화톳불', `${s.winter.fires.length + s.winter.lake.length}곳`],
        ['세기', s.winter.hard ? '혹한' : '보통'],
        ['쓰러진 횟수', s.stats.deaths],
      ].map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
      show(
        `<h3>긴 겨울, 끝</h3>
         <div class="ui-scroll"><div class="trail">${['stag', 'vice', 'nameless'].map((b) => `<div class="done">${face(b)}</div>`).join('')}</div><table class="stats">${rows}</table>
         <p class="muted small">겨울을 함께 건너 주어 고맙습니다.<br>계속되는 모험: 긴 겨울의 우두머리 셋이 각성했습니다. 단계는 촌장에게서 고르세요.</p></div>
         <div class="btns col"><button class="primary big" data-act="done">요새로 돌아가기</button></div>`,
        { done: () => { ui.close(); onDone(); } },
        { cls: 'dialog' },
      );
    };
    // 이름을 다 모았으면 그 이름을 불러 주는 장이 하나 더 있다
    const list = pages.filter((p) => !p.named || n === NAMES.length);
    const step = (i: number) => {
      if (i >= list.length) return credits();
      ui.dialog({ title: list[i].title, text: list[i].text, choices: [{ label: i < list.length - 1 ? '다음' : '기록 보기', action: () => step(i + 1), primary: true }] });
    };
    step(0);
  },

  /** 이야기 한 장 */
  chapter(c: Chapter, onDone: () => void) {
    playChapter(c, onDone);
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
    const { save: saved, lost } = savedGame();
    const trouble = !lost ? '' : saved ? `마지막 저장을 읽지 못해 직전 저장(${new Date(saved.savedAt).toLocaleString('ko-KR')})으로 이어집니다.` : '저장을 읽지 못했습니다. 따로 보관한 저장 코드가 있으면 새로 시작한 뒤 메뉴 → 설정 → 저장에서 불러오세요.';
    const bg = titleBackdrop(root, saved?.settings.lowFx ?? false);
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
        `<div class="title-logo">이그나르드</div>
         <div class="title-sub">IGNARD · 용의 잔불</div>
         ${trouble ? `<p class="small lack">${esc(trouble)}</p>` : ''}
         <div class="btns col">${cont}
           <button class="${saved ? (armed ? 'danger' : '') : 'primary big'}" data-act="new">${armed ? '기존 저장을 지우고 새로 시작' : '새로 시작'}</button>
         </div>
         ${ios ? '<p class="muted small">팁: Safari 공유 버튼 → “홈 화면에 추가”로 실행하면 전체 화면, 저장도 더 오래 유지.</p>' : ''}
         ${ios ? '' : '<p class="muted small">한 손 세로 화면 · 효과음 크기는 메뉴 → 설정</p>'}`,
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
