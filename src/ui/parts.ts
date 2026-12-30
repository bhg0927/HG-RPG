/**
 * 화면들이 함께 쓰는 조각: 초상화, 사람 머리말, 작은 갈래 단추, 막대, 켜고 끄기 단추, 골드.
 */
import type { NpcId } from '../data/maps';
import type { MercId } from '../data/mercs';
import type { Mood } from '../data/chapters';
import { HAS_CUTE, urlOf } from '../scenes/cute';
import { run } from '../state/game';
import { DYES, dyedCanvas } from './dye';
import { esc } from './panel';
import { pixelIcon } from './pixelIcons';

/** 초상화 그림판(portraits.png)에 놓인 순서: 64×64 칸, 한 줄에 9개. 원본 그림의 출처는 assets/lpc/CREDITS.md */
const FACES = [
  'slime', 'goblin', 'bat', 'elite', 'goldslime', 'treasure', 'wolf', 'slinger', 'skeleton',
  'kobold', 'toad', 'witch', 'spirit', 'drake', 'chief', 'bigwolf', 'golem', 'hydra',
  'dragon', 'archer', 'warden', 'healer', 'mage', 'merchant', 'smith', 'elder', 'captain',
  'giant', 'moonwolf', 'crystalgiant', 'mirehydra', 'lavagiant', 'farmer', 'hunter', 'dog', 'charcoal',
  'miner', 'fisher', 'monk', 'artisan', 'peddler', 'apprentice', 'archivist',
] as const;
const FACE_COLS = 9;
/** 그림판에 없고 파일이 따로 있는 얼굴 (긴 겨울) */
const LONE_FACES = ['stag', 'vice', 'nameless', 'bear', 'fox', 'lancer'];
/** 새 그림에서 큰 얼굴이 따로 있는 사람들 (busts.png 의 순서) */
const BUSTS = [
  'merchant', 'smith', 'elder', 'captain', 'archer', 'warden',
  'healer', 'mage', 'farmer', 'hunter', 'charcoal', 'peddler',
  'miner', 'apprentice', 'fisher', 'monk', 'artisan', 'archivist',
  'hero',
];
const BUST_COLS = 6;
/** 표정 하나가 네 줄. 보통 표정이 맨 위이고 그 아래로 이 순서 */
const BUST_ROWS = 4;
const MOODS: Mood[] = ['happy', 'sad', 'shock'];
if (typeof Image !== 'undefined') for (const src of HAS_CUTE ? [urlOf('portraits'), urlOf('busts')] : ['assets/lpc/portraits.png']) if (src) new Image().src = src;

/** 새 그림이 있으면 얼굴도 새 그림판으로 (칸의 순서는 같다) */
let facesSet = false;
function syncFaces() {
  if (!HAS_CUTE || facesSet) return;
  facesSet = true;
  const { style } = document.documentElement;
  for (const [key, name] of [['--faces', 'portraits'], ['--busts', 'busts']]) {
    style.setProperty(key, `url("${new URL(urlOf(name), document.baseURI).href}")`);
  }
}

/** 옷 색을 바꾼 사람의 얼굴 (표정마다 하나). 그림을 다 받기 전에는 빈 채로 두지 않고 본뜬 얼굴을 쓴다 */
const dyed = new Map<string, string>();
let sheet: HTMLImageElement | null = null;
/** 어느 얼굴이든 처음 그릴 때 받아 두어, 물들인 얼굴이 나올 때는 이미 와 있게 */
function dyeSheet(): HTMLImageElement {
  if (!sheet) {
    sheet = new Image();
    sheet.src = HAS_CUTE ? new URL(urlOf('busts'), document.baseURI).href : 'assets/lpc/portraits.png';
  }
  return sheet;
}
function dyedFace(id: string, mood?: Mood): string | null {
  const sheet = dyeSheet();
  const key = `${id}-${(HAS_CUTE && mood) || ''}`;
  if (dyed.has(key)) return dyed.get(key)!;
  if (!sheet.complete || !sheet.naturalWidth) return null;
  const d = DYES[id];
  const cols = HAS_CUTE ? BUST_COLS : FACE_COLS;
  const i = HAS_CUTE ? BUSTS.indexOf(d.base) : FACES.indexOf(d.base as (typeof FACES)[number]);
  const S = sheet.naturalWidth / cols;
  const row = Math.floor(i / cols) + (HAS_CUTE && mood ? BUST_ROWS * (MOODS.indexOf(mood) + 1) : 0);
  const url = dyedCanvas(sheet, (i % cols) * S, row * S, S, S, d).toDataURL();
  dyed.set(key, url);
  return url;
}

/** 몬스터 · 용병 · 주민 얼굴. cls 에 'unknown' 을 주면 검은 그림자로 */
export function face(id: string | MercId | NpcId, cls = '', mood?: Mood): string {
  syncFaces();
  dyeSheet();
  if (id in DYES) {
    const url = dyedFace(id, mood);
    if (url) return `<span class="face ${HAS_CUTE ? 'bust' : ''} ${cls}"><i style="background:url(${url}) center/100% no-repeat"></i></span>`;
    id = DYES[id].base;
  }
  const b = HAS_CUTE ? BUSTS.indexOf(id) : -1;
  if (b >= 0) return `<span class="face bust ${cls}"><i style="--c:${b % BUST_COLS};--r:${Math.floor(b / BUST_COLS) + BUST_ROWS * (mood ? MOODS.indexOf(mood) + 1 : 0)}"></i></span>`;
  if (id === 'hero') return ''; // 예전 그림에는 주인공 얼굴이 없다
  if (LONE_FACES.includes(id)) return `<span class="face ${cls}"><i style="background:url(assets/lpc/${id}-face.png) center/100% no-repeat"></i></span>`;
  const i = FACES.indexOf(id as (typeof FACES)[number]);
  if (i < 0) return `<span class="face ${cls}"></span>`;
  return `<span class="face ${cls}"><i style="--c:${i % FACE_COLS};--r:${Math.floor(i / FACE_COLS)}"></i></span>`;
}

/** 전투 버튼과 같은 기술 그림 */
export function techIcon(key: string, color: 'violet' | 'green' | 'fire', cls = ''): string {
  return `<span class="tico ${color} ${cls}"><img src="${pixelIcon(key)}" alt=""></span>`;
}

export const goldHtml = (n: number) => `${n.toLocaleString('ko-KR')} G`;

/** 사람 앞 화면의 머리말: 얼굴 · 이름 · 한마디 · 가진 골드 */
export function npcHead(id: NpcId, name: string, line: string): string {
  return `<div class="npc-head">${face(id)}<div class="npc-who"><b>${esc(name)}</b><small>${line}</small></div><div class="purse">${goldHtml(run.save.gold)}</div></div>`;
}

/** 탭 안의 작은 갈래 단추 줄 (동작 이름: sub) */
export function subTabs<T extends string>(now: T, items: { id: T; label: string; badge?: number | string }[]): string {
  return `<div class="chips subs">${items.map((t) => `<button class="chip ${now === t.id ? 'on' : ''}" data-act="sub" data-id="${t.id}">${esc(t.label)}${t.badge ? `<span class="badge">${t.badge}</span>` : ''}</button>`).join('')}</div>`;
}

/** 채워지는 막대. color 는 CSS 색 */
export function meter(ratio: number, color: string, text = ''): string {
  return `<div class="bar meter"><i class="fill" style="width:${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%;--c:${color}"></i>${text ? `<span>${text}</span>` : ''}</div>`;
}

/** 켜고 끄는 단추가 있는 설정 한 줄 */
export function switchRow(act: string, on: boolean, title: string, note = ''): string {
  return `<div class="opt"><span>${esc(title)}${note ? `<small>${esc(note)}</small>` : ''}</span><button class="switch ${on ? 'on' : ''}" data-act="${act}" role="switch" aria-checked="${on}" aria-label="${esc(title)}"><i></i></button></div>`;
}
