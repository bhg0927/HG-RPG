/**
 * 의뢰 게시판 (순수 함수): 짧은 목표 3개 + 보상.
 * 레벨이 천천히 오르는 동안에도 "다음에 할 일"이 늘 눈앞에 있게 한다.
 */
import { GEM_TYPES } from '../data/gems';
import { VARIANTS } from '../data/variants';
import { gemKey } from './gems';
import { ZONE_LEVEL } from './levels';
import type { Rng } from './loot';
import { expToNext, MAX_LEVEL } from './progression';

type Flags = Record<string, boolean>;

export type QuestKind = 'kill' | 'champion' | 'combo' | 'chest' | 'boss' | 'horde' | 'treasure';

export interface Quest {
  /** 저장·화면에서 구분용 */
  id: string;
  kind: QuestKind;
  /** kill·boss: 몬스터 종류 */
  target?: string;
  need: number;
  have: number;
  /** 보상 크기를 정하는 지역 단계 */
  tier: number;
  /** 이 지도에서 잡은 것만 센다 (다른 지역에도 있는 몬스터) */
  map?: string;
}

export interface QuestState {
  list: Quest[];
  /** 지금까지 보상을 받은 의뢰 수 */
  done: number;
  seq: number;
}

export const QUEST_SLOTS = 3;
/** 이만큼 끝낼 때마다 희귀 이상 장비 */
export const QUEST_STREAK = 5;

/** 지역마다: 열리는 조건, 단계, 나오는 몬스터 */
export const QUEST_REGIONS: { id: string; name: string; tier: number; needs: string | null; kinds: string[] }[] = [
  { id: 'field', name: '변경 초원', tier: 1, needs: null, kinds: ['slime', 'goblin'] },
  { id: 'forest', name: '검은 숲', tier: 4, needs: 'chiefDefeated', kinds: ['wolf', 'slinger'] },
  { id: 'mine', name: '버려진 광산', tier: 6, needs: 'wolfDefeated', kinds: ['skeleton', 'kobold'] },
  { id: 'swamp', name: '안개 늪', tier: 7, needs: 'golemDefeated', kinds: ['toad', 'witch'] },
  { id: 'volcano', name: '잿불 화산', tier: 8, needs: 'hydraDefeated', kinds: ['spirit', 'drake'] },
  { id: 'pass', name: '눈 덮인 고개', tier: 9, needs: 'stagDefeated', kinds: ['wolf', 'skeleton', 'slime'] },
  { id: 'lake', name: '얼어붙은 호수', tier: 9, needs: 'viceDefeated', kinds: ['fox', 'bear', 'spirit'] },
];

/** 다른 지역에도 있는 몬스터를 그 지도에서 잡은 것만 세는 곳 */
const WINTER_MAPS: readonly string[] = ['pass', 'lake'];

/** 보스: 그 보스가 사는 곳이 열렸는가 */
export const QUEST_BOSSES: { kind: string; name: string; tier: number; needs: string | null }[] = [
  { kind: 'chief', name: '고블린 족장', tier: 3, needs: null },
  { kind: 'bigwolf', name: '거대 늑대', tier: 5, needs: 'chiefDefeated' },
  { kind: 'golem', name: '광산의 골렘', tier: 6, needs: 'wolfDefeated' },
  { kind: 'hydra', name: '늪의 히드라', tier: 7, needs: 'golemDefeated' },
  { kind: 'dragon', name: '흑요 드래곤', tier: 8, needs: 'hydraDefeated' },
  { kind: 'stag', name: '서리뿔 큰사슴', tier: 9, needs: 'stagDefeated' },
  { kind: 'vice', name: '얼어붙은 부단장', tier: 9, needs: 'viceDefeated' },
  { kind: 'nameless', name: '이름 없는 겨울', tier: 9, needs: 'namelessDefeated' },
];

export const MONSTER_NAMES: Record<string, string> = {
  slime: '슬라임',
  goblin: '고블린',
  wolf: '늑대',
  slinger: '고블린 투석병',
  skeleton: '해골 병사',
  kobold: '코볼트 광부',
  toad: '독두꺼비',
  witch: '늪 마녀',
  spirit: '화염 정령',
  drake: '드레이크',
  fox: '눈여우',
  bear: '서리 곰',
};

/** 고개 · 호수의 의뢰에 적는 이름: 그곳에 사는 변종 */
const WINTER_NAMES: Record<string, Record<string, string>> = {
  pass: { wolf: VARIANTS.frostwolf.name, skeleton: VARIANTS.icebone.name, slime: VARIANTS.snowslime.name },
  lake: { spirit: VARIANTS.frostwisp.name },
};
/** 의뢰의 몬스터가 눈빛으로 물든 변종인가 (얼굴도 그 색으로) */
export const isFrosted = (q: Quest) => !!WINTER_NAMES[q.map ?? '']?.[q.target ?? ''];

const open = (needs: string | null, f: Flags) => !needs || !!f[needs];

export function newQuestState(): QuestState {
  return { list: [], done: 0, seq: 0 };
}

/** 새 의뢰 하나. 가장 앞선 지역을 자주, 지난 지역도 가끔 */
export function makeQuest(f: Flags, rng: Rng, seq: number, avoid: QuestKind[] = []): Quest {
  const regions = QUEST_REGIONS.filter((r) => open(r.needs, f));
  const top = regions[regions.length - 1];
  const region = rng() < 0.65 ? top : regions[Math.floor(rng() * regions.length)];
  const bosses = QUEST_BOSSES.filter((b) => open(b.needs, f));
  const id = `q${seq}`;
  // 가중치: 처치가 기본, 나머지는 가끔
  const pool: [QuestKind, number][] = [
    ['kill', 5],
    ['champion', 1.5],
    ['combo', 1.2],
    ['horde', 1.2],
    ['treasure', f.chiefDefeated ? 0.6 : 0],
    ['boss', 1],
    ['chest', f.chiefDefeated ? 0.8 : 0],
  ];
  const usable = pool.filter(([k, w]) => w > 0 && !avoid.includes(k));
  const total = usable.reduce((s, [, w]) => s + w, 0);
  let pick = rng() * total;
  let kind: QuestKind = 'kill';
  for (const [k, w] of usable) {
    pick -= w;
    if (pick <= 0) {
      kind = k;
      break;
    }
  }
  const t = region.tier;
  switch (kind) {
    case 'champion':
      return { id, kind, need: 3, have: 0, tier: t };
    case 'combo':
      return { id, kind, need: [15, 20, 30][Math.floor(rng() * 3)], have: 0, tier: t };
    case 'horde':
      return { id, kind, need: 1, have: 0, tier: t };
    case 'treasure':
      return { id, kind, need: 1, have: 0, tier: t };
    case 'chest':
      return { id, kind, need: 2, have: 0, tier: Math.max(2, t) };
    case 'boss': {
      const b = rng() < 0.6 ? bosses[bosses.length - 1] : bosses[Math.floor(rng() * bosses.length)];
      return { id, kind, target: b.kind, need: 1, have: 0, tier: b.tier };
    }
    default: {
      const target = region.kinds[Math.floor(rng() * region.kinds.length)];
      return { id, kind: 'kill', target, need: 20 + Math.floor(rng() * 4) * 5, have: 0, tier: t, ...(WINTER_MAPS.includes(region.id) ? { map: region.id } : {}) };
    }
  }
}

/** 빈 자리를 채운다 (같은 종류가 겹치지 않게) */
export function fillQuests(st: QuestState, f: Flags, rng: Rng): void {
  while (st.list.length < QUEST_SLOTS) {
    const avoid = st.list.map((q) => q.kind).filter((k) => k !== 'kill');
    const q = makeQuest(f, rng, ++st.seq, avoid);
    // 같은 몬스터 처치 의뢰는 하나만
    if (q.kind === 'kill' && st.list.some((o) => o.kind === 'kill' && o.target === q.target)) continue;
    st.list.push(q);
  }
}

export function questTitle(q: Quest): string {
  switch (q.kind) {
    case 'kill':
      return `${q.map === 'pass' ? '고개의 ' : q.map === 'lake' ? '호수의 ' : ''}${WINTER_NAMES[q.map ?? '']?.[q.target ?? ''] ?? MONSTER_NAMES[q.target ?? ''] ?? '몬스터'} ${q.need}마리 처치`;
    case 'champion':
      return `강화 몬스터 ${q.need}마리 처치`;
    case 'combo':
      return `${q.need} 연속 처치 달성`;
    case 'chest':
      return `보물 상자 ${q.need}개 열기`;
    case 'horde':
      return '몬스터 무리 습격 막아내기';
    case 'treasure':
      return '보물 고블린 잡기';
    case 'boss':
      return `${QUEST_BOSSES.find((b) => b.kind === q.target)?.name ?? '보스'} 처치`;
  }
}

export function questHint(q: Quest): string {
  switch (q.kind) {
    case 'kill': {
      const r = QUEST_REGIONS.find((x) => (q.map ? x.id === q.map : true) && x.kinds.includes(q.target ?? ''));
      return r ? `${r.name}에 다수 출몰` : '';
    }
    case 'champion':
      return '이름표가 붙은 큰 몬스터 (단단한·흉포한·날쌘)';
    case 'combo':
      return '처치 사이가 끊기지 않게 몰아서';
    case 'chest':
      return '초소 지하 · 시련의 굴 곳곳에';
    case 'horde':
      return '사냥터에 오래 머물면 가끔 습격';
    case 'treasure':
      return '자루를 멘 고블린. 사냥터에 가끔 나타나 도주';
    case 'boss':
      return '이미 잡은 보스도 가능';
  }
}

/** 지역 단계 → 대략의 권장 레벨 */
const Z = ZONE_LEVEL;
const TIER_LEVEL: Record<number, number> = { 1: Z.field, 2: Z.dungeon, 3: Z.dungeon, 4: Z.forest, 5: Z.den, 6: Z.mine, 7: Z.swamp, 8: Z.volcano, 9: 59 };

export interface QuestReward {
  gold: number;
  exp: number;
  gem: string | null;
  potions: number;
}

/** 보상: 지금 레벨에서 한 레벨의 일부 + 지역 단계에 따른 골드 */
export function questReward(q: Quest, level: number, rng: Rng): QuestReward {
  const weight = q.kind === 'boss' ? 1.4 : q.kind === 'kill' ? 1 : q.kind === 'horde' ? 1.1 : q.kind === 'treasure' ? 0.9 : 0.8;
  // 지난 지역의 쉬운 의뢰로 높은 레벨을 쉽게 올리지 못하게: 지역 권장 레벨 + 3 까지만 쳐 준다
  const lv = Math.min(level, (TIER_LEVEL[q.tier] ?? 30) + 3);
  const lvNeed = level >= MAX_LEVEL && lv >= MAX_LEVEL ? 5000 : expToNext(Math.min(lv, MAX_LEVEL - 1));
  const exp = Math.round(lvNeed * 0.3 * weight);
  const gold = Math.round((40 + 30 * q.tier * q.tier) * weight);
  const grade = Math.min(4, 1 + Math.floor(q.tier / 3));
  const gem = rng() < (q.kind === 'boss' ? 1 : 0.4) ? gemKey(GEM_TYPES[Math.floor(rng() * GEM_TYPES.length)], grade) : null;
  return { gold, exp, gem, potions: q.kind === 'horde' || q.kind === 'boss' ? 2 : 1 };
}

export type QuestEvent =
  | { type: 'kill'; kind: string; champion: boolean; map?: string }
  | { type: 'combo'; n: number }
  | { type: 'chest' }
  | { type: 'horde' }
  | { type: 'treasure' };

/** 진행. 이번에 막 끝난 의뢰들을 돌려준다 */
export function questProgress(st: QuestState, ev: QuestEvent): Quest[] {
  const finished: Quest[] = [];
  for (const q of st.list) {
    if (q.have >= q.need) continue;
    const before = q.have;
    if (ev.type === 'kill') {
      if ((q.kind === 'kill' || q.kind === 'boss') && q.target === ev.kind && (!q.map || q.map === ev.map)) q.have++;
      if (q.kind === 'champion' && ev.champion) q.have++;
    } else if (ev.type === 'combo' && q.kind === 'combo') {
      q.have = Math.max(q.have, Math.min(q.need, ev.n));
    } else if (ev.type === q.kind) {
      q.have++;
    }
    if (q.have >= q.need && before < q.need) finished.push(q);
  }
  return finished;
}

export function isDone(q: Quest) {
  return q.have >= q.need;
}

/** 다른 의뢰로 바꾸는 값 */
export function rerollCost(level: number) {
  return 20 + level * 10;
}

export function sanitizeQuests(raw: unknown): QuestState {
  const st = newQuestState();
  if (!raw || typeof raw !== 'object') return st;
  const r = raw as Record<string, unknown>;
  const kinds: QuestKind[] = ['kill', 'champion', 'combo', 'chest', 'boss', 'horde', 'treasure'];
  const int = (v: unknown, min: number, max: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.floor(v))) : d);
  st.done = int(r.done, 0, 1e6, 0);
  st.seq = int(r.seq, 0, 1e9, 0);
  if (Array.isArray(r.list)) {
    for (const x of r.list.slice(0, QUEST_SLOTS)) {
      if (!x || typeof x !== 'object') continue;
      const q = x as Record<string, unknown>;
      if (!kinds.includes(q.kind as QuestKind)) continue;
      const target = typeof q.target === 'string' && /^[a-z]{1,16}$/.test(q.target) ? q.target : undefined;
      if ((q.kind === 'kill' || q.kind === 'boss') && !target) continue;
      const need = int(q.need, 1, 999, 1);
      st.list.push({
        id: typeof q.id === 'string' && /^q\d{1,10}$/.test(q.id) ? q.id : `q${++st.seq}`,
        kind: q.kind as QuestKind,
        target,
        need,
        have: int(q.have, 0, need, 0),
        tier: int(q.tier, 1, 10, 1),
        ...(typeof q.map === 'string' && WINTER_MAPS.includes(q.map) ? { map: q.map } : {}),
      });
    }
  }
  return st;
}
