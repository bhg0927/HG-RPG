/**
 * 창 하나를 띄우는 바탕: HTML 을 그리고 data-act 단추를 동작에 잇는다. 화면들이 함께 쓰는 상태도 여기 둔다.
 */
import type { SkillId } from '../data/skills';
import { sfx } from '../audio/sfx';
import type { MaterialId } from '../data/crafting';
import type { Slot, WeaponType } from '../data/items';
import type { BossId } from '../systems/awaken';
import { ui } from './ui';

/** 글자를 HTML 에 안전하게 넣는다 */
export const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const nl = (s: string) => esc(s).replace(/\n/g, '<br>');

export let root: HTMLDivElement;
let modal: HTMLDivElement;
export let panel: HTMLDivElement;
export let toasts: HTMLDivElement;
let actions: Actions = {};
let backdropCloses = false;
let open = false;
export const isOpen = () => open;

export type Actions = Record<string, (el: HTMLElement) => void>;
export type MenuTab = 'bag' | 'skills' | 'journal' | 'stats' | 'codex' | 'settings';

/** 화면들이 함께 쓰는 상태 (다시 그려도 남아 있어야 하는 것) */
export const view = {
  tab: 'bag' as MenuTab,
  /** 지금 펼친 장비 */
  selected: null as string | null,
  bagFilter: 'all' as 'all' | Slot,
  /** 한 번 더 눌러야 실행되는 단추 */
  confirm: null as string | null,
  /** 보석을 고르는 중인 홈 */
  sock: null as { uid: string; i: number } | null,
  shopTab: 'buy' as 'buy' | 'sell' | 'back' | 'fine',
  /** 재련에서 잠근 줄 (장비 하나) */
  rerollLock: null as { uid: string; i: number } | null,
  smithTab: 'enhance' as 'enhance' | 'craft' | 'reroll' | 'gem' | 'giant' | 'mat',
  /** 「재료」 탭의 갈래 · 바꿀 때 내놓을 재료 */
  matSub: 'break' as 'break' | 'swap',
  swapFrom: null as MaterialId | null,
  /** 훈련장: 우두머리마다 고른 단계 */
  practice: {} as Partial<Record<BossId, number>>,
  hallSub: 'story' as 'story' | 'giant',
  /** 탭 안의 작은 갈래 */
  skillsSub: 'tech' as 'tech' | 'rune' | 'tree' | 'ember',
  /** 스킬 화면에서 고른 칸 */
  skillSlot: 'main' as 'main' | 'buff' | 'ult',
  /** 그 칸에서 들여다보는 기술 (null = 쓰고 있는 것, '' = 평타) */
  skillPick: null as string | null,
  /** 룬 화면: 끼울 곳과 들여다보는 룬 */
  runeFor: 'main' as 'main' | 'ult',
  runePick: null as string | null,
  /** 특성 화면에서 들여다보는 특성 */
  treePick: 'sharp' as SkillId,
  codexSub: 'mon' as 'mon' | 'item',
  /** 도감에서 설명을 보는 몬스터 · 장비 */
  codexMon: null as string | null,
  codexItem: null as string | null,
  settingsSub: 'game' as 'game' | 'save' | 'info',
  statsSub: 'me' as 'me' | 'grow' | 'title' | 'log',
  /** 능력 화면에서 설명을 보는 능력치 · 무기 */
  statPick: 'atk',
  masteryPick: null as WeaponType | null,
  /** 고른 장비의 자세한 창이 떠 있나 */
  itemMore: false,
  /** 불러오기 확인 중인 저장 코드 */
  importDraft: '',
  importPreview: '',
};

export function init() {
  if (root) return;
  root = document.createElement('div');
  root.id = 'ui';
  root.innerHTML = '<div class="ui-toasts"></div><div class="ui-banners"></div><div class="ui-modal hidden"><div class="ui-panel"></div></div>';
  document.body.appendChild(root);
  toasts = root.querySelector('.ui-toasts')!;
  modal = root.querySelector('.ui-modal')!;
  panel = root.querySelector('.ui-panel')!;
  panel.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || el.hasAttribute('disabled')) return;
    if (el.tagName === 'BUTTON') sfx('click');
    actions[el.dataset.act!]?.(el);
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal && backdropCloses) ui.close();
  });
}

/** 지금 그려진 화면 (같은 화면을 다시 그릴 때만 스크롤 위치를 유지) */
let viewKey = '';

export function show(html: string, acts: Actions, opts: { closable?: boolean; wide?: boolean; cls?: string; view?: string } = {}) {
  init();
  panel.className = `ui-panel${opts.wide ? ' wide' : ''}${opts.cls ? ' ' + opts.cls : ''}`;
  const closeBtn = opts.closable ? '<button class="ui-x" data-act="close" aria-label="닫기">✕</button>' : '';
  const keepScroll = panel.querySelector('.ui-scroll')?.scrollTop ?? 0;
  panel.innerHTML = closeBtn + html;
  const sc = panel.querySelector('.ui-scroll');
  const view = opts.view ?? '';
  if (sc && opts.cls === 'keep' && open && view === viewKey) sc.scrollTop = keepScroll;
  viewKey = view;
  actions = { close: () => ui.close(), ...acts };
  backdropCloses = !!opts.closable;
  modal.classList.remove('hidden');
  if (!open) {
    open = true;
    ui.onModalChange(true);
  }
}

/** 창을 닫는다. 열려 있었으면 true */
export function hide(): boolean {
  if (!open) return false;
  modal.classList.add('hidden');
  panel.innerHTML = '';
  actions = {};
  open = false;
  view.confirm = null;
  view.importDraft = '';
  return true;
}

export function fmtTime(ms: number) {
  const m = Math.floor(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`;
}

/** 제목 화면: 뒤 풍경이 비치게 어두운 막을 걷는다 */
export function onTitle(on: boolean) {
  modal.classList.toggle('on-title', on);
}
