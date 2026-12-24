/**
 * 구해 온 사람과 부탁의 진행 (순수 함수). 능력치에는 영향이 없다.
 */
import { MATERIALS } from '../data/crafting';
import { MAPS } from '../data/maps';
import { type Errand, PEOPLE, PERSON_IDS, type PersonDef, type PersonId, type Reward } from '../data/people';
import { addMaterials, type Wallet } from './crafting';
import { gemName } from './gems';

/** 0 = 아직 못 구함, 1 = 요새에 있음, 2 = 부탁을 맡음, 3 = 찾아서 돌아가는 길, 4 = 끝 */
export type Step = 0 | 1 | 2 | 3 | 4;
export const STEP = { away: 0, home: 1, asked: 2, found: 3, done: 4 } as const;
export interface PersonState {
  at: Step;
  /** 부탁 끝에 고른 것 */
  pick: string;
}
export type PeopleState = Record<PersonId, PersonState>;

export const newPeople = (): PeopleState => Object.fromEntries(PERSON_IDS.map((id) => [id, { at: 0, pick: '' }])) as PeopleState;

export const saved = (s: PeopleState) => PEOPLE.filter((p) => s[p.id].at > 0);

/** 할 말이 있어 머리 위에 ! 를 띄운다 */
export const hasWord = (st: PersonState) => st.at === STEP.home || st.at === STEP.found;

/** 구해 냈다. 처음이면 참 */
export function rescue(s: PeopleState, id: PersonId): boolean {
  if (s[id].at !== STEP.away) return false;
  s[id].at = STEP.home;
  return true;
}

export function accept(s: PeopleState, id: PersonId): boolean {
  if (s[id].at !== STEP.home) return false;
  s[id].at = STEP.asked;
  return true;
}

export function findErrand(s: PeopleState, id: PersonId): boolean {
  if (s[id].at !== STEP.asked) return false;
  s[id].at = STEP.found;
  return true;
}

/** 부탁의 끝에서 고른다. 처음 고를 때만 참 (보상은 한 번). 나중에 다시 고를 수 있다 */
export function choose(s: PeopleState, p: PersonDef, pick: string): boolean {
  const st = s[p.id];
  if (st.at < STEP.found || !p.errand.picks.some((o) => o.id === pick)) return false;
  const first = st.at === STEP.found;
  st.at = STEP.done;
  st.pick = pick;
  return first;
}

/** 지금 이 지도에서 할 부탁 */
export const errandsIn = (s: PeopleState, map: string): PersonDef[] => PEOPLE.filter((p) => s[p.id].at === STEP.asked && p.errand.map === map);

/** 살펴본 자리에서 가장 가까운 부탁 */
export function errandAt(s: PeopleState, map: string, x: number, y: number): PersonDef | null {
  const d = (e: Errand) => Math.hypot(e.x + 0.5 - x, e.y + 0.5 - y);
  return errandsIn(s, map).filter((p) => d(p.errand) < 6).sort((a, b) => d(a.errand) - d(b.errand))[0] ?? null;
}

export function giveReward(w: Wallet & { gems: Partial<Record<string, number>> }, r: Reward) {
  addMaterials(w, r.materials ?? {});
  for (const g of r.gems ?? []) w.gems[g] = (w.gems[g] ?? 0) + 1;
}

const placeName = (map: string, id: string) => MAPS[map as keyof typeof MAPS].open!.places.find((p) => p.id === id)!.name;

/** 수첩의 소문: 맡은 부탁, 돌아가 알릴 일, 가 본 지역의 아직 못 구한 사람 */
export function peopleNotes(s: { visited: string[]; people: PeopleState }): string[] {
  const out: string[] = [];
  const rumors: string[] = [];
  for (const p of PEOPLE) {
    const { at } = s.people[p.id];
    const e = p.errand;
    if (at === STEP.asked) out.push(`${p.name}의 부탁: ${MAPS[e.map].name} 「${placeName(e.map, e.place)}」에서 ${e.name} 찾기.`);
    else if (at === STEP.found) out.push(`${p.name}의 부탁을 마쳤다. 요새로 돌아가 이야기하자.`);
    else if (at === STEP.home) out.push(`요새의 ${p.name}에게 부탁이 있는 듯하다.`);
    else if (at === STEP.away && s.visited.includes(p.map)) rumors.push(p.rumor);
  }
  return [...out, ...rumors];
}

export interface PeopleMark {
  x: number;
  y: number;
  label: string;
  /** 화면 밖이면 작은 지도의 가장자리에 */
  pin: boolean;
}

/** 지도에 표시할 곳: 맡은 부탁의 자리, 명소를 찾은 뒤에는 그곳의 사람 */
export function peopleMarks(s: PeopleState, map: string, places: string[]): PeopleMark[] {
  return PEOPLE.flatMap((p): PeopleMark[] => {
    if (s[p.id].at === STEP.asked && p.errand.map === map) return [{ x: p.errand.x, y: p.errand.y, label: p.errand.name, pin: true }];
    if (s[p.id].at === STEP.away && p.map === map && places.includes(p.place)) return [{ x: p.x, y: p.y, label: p.name, pin: false }];
    return [];
  });
}

export function rewardText(r: Reward): string {
  const mats = Object.entries(r.materials ?? {}).map(([m, n]) => `${MATERIALS[m as keyof typeof MATERIALS].name} ${n}`);
  return [...mats, ...(r.gems ?? []).map(gemName)].join(' · ');
}

export function sanitizePeople(raw: unknown): PeopleState {
  const out = newPeople();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const p of PEOPLE) {
    const v = r[p.id] as Partial<PersonState> | null | undefined;
    if (!v || typeof v !== 'object') continue;
    const at = Number.isInteger(v.at) && v.at! >= 0 && v.at! <= 4 ? v.at! : 0;
    const pick = p.errand.picks.some((o) => o.id === v.pick) ? v.pick! : '';
    // 다 끝났다면서 고른 것이 없으면 고르는 자리로 되돌린다
    out[p.id] = at === STEP.done && !pick ? { at: STEP.found, pick: '' } : { at, pick: at === STEP.done ? pick : '' };
  }
  return out;
}
