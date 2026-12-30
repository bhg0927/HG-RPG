/**
 * 칭호 (순수 함수). 저장 기록에서 바로 계산한다. 능력치에는 영향이 없다.
 */
import { NIGHT_FOES } from '../data/variants';
import { GIANT_DEFS } from '../data/giants';
import { NAMES } from '../data/names';
import { PEOPLE } from '../data/people';
import type { PeopleState } from './people';
import { clearedStage, CORE_IDS, WINTER_IDS, type AwakenState, type BossId } from './awaken';

export interface TitleInput {
  awaken: AwakenState;
  deepest: number;
  level?: number;
  flags: { dragonDefeated: boolean; stagDefeated?: boolean; viceDefeated?: boolean; namelessDefeated?: boolean };
  winter?: { names: readonly string[]; hard?: boolean };
  codex?: { kills: Record<string, number> };
  hunted?: Partial<Record<string, number>>;
  people?: PeopleState;
}

export interface TitleDef {
  id: string;
  name: string;
  how: string;
  ok: (s: TitleInput) => boolean;
}

const boss = (id: BossId, stage: number, name: string, who: string): TitleDef => ({
  id: `${id}${stage}`,
  name,
  how: `각성 ${stage}단계 ${who} 처치`,
  ok: (s) => clearedStage(s.awaken, id) >= stage,
});

export const TITLES: TitleDef[] = [
  { id: 'knight', name: '변경의 기사', how: '흑요 드래곤 처치', ok: (s) => s.flags.dragonDefeated },
  { id: 'stag', name: '고개를 연 자', how: '서리뿔 큰사슴 처치', ok: (s) => !!s.flags.stagDefeated },
  { id: 'vice', name: '마지막 교대', how: '얼어붙은 부단장 처치', ok: (s) => !!s.flags.viceDefeated },
  { id: 'nameless', name: '긴 밤을 끝낸 자', how: '이름 없는 겨울 처치', ok: (s) => !!s.flags.namelessDefeated },
  { id: 'caller', name: '이름을 부르는 자', how: '겨울의 이름 조각 넷 모두 찾기', ok: (s) => (s.winter?.names.length ?? 0) >= NAMES.length },
  { id: 'lv80', name: '겨울을 건넌 자', how: '레벨 80 도달', ok: (s) => (s.level ?? 0) >= 80 },
  ...GIANT_DEFS.map((d) => ({ id: d.kind === 'giant' ? 'giant1' : d.kind, name: d.title, how: `${d.name} 처치`, ok: (s: TitleInput) => (s.codex?.kills[d.kind] ?? 0) > 0 })),
  { id: 'giants', name: '거인들의 왕', how: '거인 다섯 모두 처치', ok: (s) => GIANT_DEFS.every((d) => (s.codex?.kills[d.kind] ?? 0) > 0) },
  { id: 'hunters', name: '밤을 사냥한 자', how: '네 지역의 밤의 사냥꾼을 모두 처치', ok: (s) => Object.keys(NIGHT_FOES).every((r) => s.hunted?.[r] !== undefined) },
  boss('chief', 5, '고블린 왕의 천적', '고블린 족장'),
  boss('bigwolf', 5, '잿빛 숲의 주인', '거대 늑대'),
  boss('golem', 5, '무쇠를 부순 자', '골렘'),
  boss('hydra', 5, '세 머리를 벤 자', '히드라'),
  boss('dragon', 5, '용 사냥꾼', '드래곤'),
  boss('dragon', 10, '용을 재운 자', '드래곤'),
  { id: 'all5', name: '다섯 봉인의 수호자', how: '보스 다섯 모두 각성 5단계 처치', ok: (s) => CORE_IDS.every((b) => clearedStage(s.awaken, b) >= 5) },
  { id: 'all10', name: '잔불의 전설', how: '보스 다섯 모두 각성 10단계 처치', ok: (s) => CORE_IDS.every((b) => clearedStage(s.awaken, b) >= 10) },
  { id: 'winter5', name: '겨울의 벗', how: '긴 겨울의 보스 셋 모두 각성 5단계 처치', ok: (s) => WINTER_IDS.every((b) => clearedStage(s.awaken, b) >= 5) },
  { id: 'winter10', name: '하얀 고요', how: '긴 겨울의 보스 셋 모두 각성 10단계 처치', ok: (s) => WINTER_IDS.every((b) => clearedStage(s.awaken, b) >= 10) },
  { id: 'deep31', name: '균열을 넘은 자', how: '시련의 굴 31층 도달', ok: (s) => s.deepest >= 31 },
  { id: 'deep41', name: '심연의 순례자', how: '시련의 굴 41층 도달', ok: (s) => s.deepest >= 41 },
  { id: 'deep51', name: '끝을 본 자', how: '시련의 굴 51층 도달', ok: (s) => s.deepest >= 51 },
  { id: 'meadow', name: '초원의 벗', how: '초원에서 구한 두 사람의 부탁 들어주기', ok: (s) => PEOPLE.filter((p) => p.map === 'field').every((p) => s.people?.[p.id].at === 4) },
  { id: 'north', name: '북쪽의 벗', how: '호수에서 구한 네 사람의 부탁 모두 들어주기', ok: (s) => PEOPLE.filter((p) => p.map === 'lake').every((p) => s.people?.[p.id].at === 4) },
  { id: 'neighbor', name: '모두의 이웃', how: '구해 온 열 사람의 부탁 모두 들어주기', ok: (s) => PEOPLE.filter((p) => p.map !== 'lake').every((p) => s.people?.[p.id].at === 4) },
];

export function earnedTitles(s: TitleInput): string[] {
  return TITLES.filter((t) => t.ok(s)).map((t) => t.id);
}

export function titleName(id: string): string {
  return TITLES.find((t) => t.id === id)?.name ?? '';
}

/** 저장된 칭호가 정말 얻은 것인지 확인 */
export function sanitizeTitle(raw: unknown, s: TitleInput): string {
  return typeof raw === 'string' && earnedTitles(s).includes(raw) ? raw : '';
}
