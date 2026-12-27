/**
 * 주력 기술의 룬 규칙 (순수 함수, v0.8 S2).
 * - 기술마다 룬 배치를 따로 기억한다. 룬은 가지고만 있으면 여러 기술에 함께 끼울 수 있다 (빌드를 바꿔 보는 값을 받지 않는다).
 * - 같은 묶음(힘 · 모양 · 속성 · 도움)의 룬은 하나만, 기술 모양에 안 맞는 룬은 끼울 수 없다.
 */
import { EVO_FX, EVO_MASTERY, evosOf, type EvoId } from '../data/evos';
import { MAINS, type MainId } from '../data/mains';
import { groupOf, MAIN_SLOT_LEVELS, RUNE_GROUPS, RUNE_LEGEND, RUNES, type RuneType } from '../data/techs';
import { LEGEND_FX, LEGENDS, RESO_IDS, RESOS, type ResoId } from '../data/runeBonds';
import { parseRune, valueAt, type RuneBag } from './techs';

export interface RuneOwner {
  bag: RuneBag;
  runes: (string | null)[];
  mainRunes: Partial<Record<MainId, (string | null)[]>>;
  fxPick?: Partial<Record<MainId, FxPick>>;
}

/** 고른 공명 · 전설 효과 */
export interface FxPick {
  reso?: ResoId;
  legend?: RuneType;
}

export type Tint = 'ember' | 'frost' | 'shock' | 'venom' | 'bleed';
export const TINTS: readonly RuneType[] = RUNE_GROUPS.tint.types;

const FLYING: readonly MainId[] = ['wave', 'throw', 'fireball'];
/** 룬이 맞는 기술과, 안 맞을 때의 이유. 여기 없는 주력용 룬은 모두에 맞는다 */
const FITS: Partial<Record<RuneType, { to: readonly MainId[]; why: string }>> = {
  flow: { to: [], why: '대기시간이 있는 궁극기 전용' },
  siphon: { to: [], why: '궁극기 전용' },
  multi: { to: FLYING, why: '날아가는 기술에만' },
  bounce: { to: [...FLYING, 'chain'], why: '날아가는 기술과 번개에만' },
  pierce: { to: ['wave', 'fireball'], why: '적에게 막히는 기술에만' },
  field: { to: ['lunge', 'wave', 'throw', 'fireball', 'chain', 'mhydra', 'mwyrm'], why: '앞이나 먼 곳을 때리는 기술에만' },
  sniper: { to: [...FLYING, 'chain', 'frost', 'mhydra'], why: '멀리서 쓰는 기술에만' },
  focus: { to: ['spin', 'slam', 'whirl', 'fireball', 'frost', 'mchief', 'mgolem', 'mwyrm'], why: '둘레를 때리는 기술에만' },
  after: { to: ['spin', 'lunge', 'slam', 'whirl', 'frost', 'mchief', 'mwolf', 'mgolem'], why: '근접 · 장판 기술에만' },
};

/** 끼울 수 없는 이유 (맞으면 null) */
export function misfit(type: RuneType, id: MainId): string | null {
  const f = FITS[type];
  return f && !f.to.includes(id) ? f.why : null;
}

export function mainSlots(level: number): number {
  return MAIN_SLOT_LEVELS.filter((l) => level >= l).length;
}

/** 가진 룬인가 (궁극기 칸에 끼워 둔 것도 센다) */
export function ownsRune(st: RuneOwner, key: string): boolean {
  return (st.bag[key] ?? 0) > 0 || st.runes.includes(key);
}

/** 지금 듣는 룬: 열린 칸 · 가진 것 · 맞는 것 (못 쓰는 칸은 null) */
export function mainRunes(st: RuneOwner, id: MainId, level: number): (string | null)[] {
  const set = st.mainRunes[id] ?? [];
  return Array.from({ length: mainSlots(level) }, (_, i) => {
    const k = set[i];
    const r = parseRune(k);
    return k && r && ownsRune(st, k) && !misfit(r.type, id) ? k : null;
  });
}

/** 같은 묶음의 룬이 끼워진 칸 (없으면 -1) */
export function clashAt(cur: readonly (string | null)[], type: RuneType): number {
  return cur.findIndex((k) => {
    const o = parseRune(k);
    return !!o && groupOf(o.type) === groupOf(type);
  });
}

/**
 * 끼웠을 때의 배치 (못 끼우면 null).
 * 같은 묶음의 룬이 있으면 그 자리를 바꾸고, 아니면 첫 빈칸에.
 */
export function withRune(cur: (string | null)[], id: MainId, key: string): (string | null)[] | null {
  const r = parseRune(key);
  if (!r || misfit(r.type, id)) return null;
  let i = clashAt(cur, r.type);
  if (i < 0) i = cur.indexOf(null);
  if (i < 0) return null;
  const out = [...cur];
  out[i] = key;
  return out;
}

export function equipMainRune(st: RuneOwner, id: MainId, key: string, level: number): boolean {
  if (!ownsRune(st, key)) return false;
  const next = withRune(mainRunes(st, id, level), id, key);
  if (!next) return false;
  st.mainRunes[id] = next;
  // 방금 끼운 룬의 전설 효과 · 공명을 고른 것으로 친다
  const t = parseRune(key)!.type;
  const pick: FxPick = { ...st.fxPick?.[id] };
  if (legendsOf(next).includes(t)) pick.legend = t;
  const reso = resosOf(next).find((r) => RESOS[r].pair.includes(t));
  if (reso) pick.reso = reso;
  if (st.fxPick && (pick.legend || pick.reso)) st.fxPick[id] = pick;
  return true;
}

export function unequipMainRune(st: RuneOwner, id: MainId, slot: number, level: number): void {
  const cur = mainRunes(st, id, level);
  cur[slot] = null;
  st.mainRunes[id] = cur;
}

/** 합쳐서 없어진 룬을 쓰던 자리는 새 등급으로 바꿔 끼운다 */
export function upgradeMainRunes(st: RuneOwner, from: string, to: string): void {
  if (ownsRune(st, from)) return;
  for (const set of Object.values(st.mainRunes)) set.forEach((k, i) => k === from && (set[i] = to));
}

/** 끼운 룬으로 켤 수 있는 공명 */
export function resosOf(keys: readonly (string | null)[]): ResoId[] {
  const has = new Set(keys.map((k) => parseRune(k)?.type));
  return RESO_IDS.filter((id) => RESOS[id].pair.every((t) => has.has(t)));
}

/** 끼운 룬 가운데 전설 */
export function legendsOf(keys: readonly (string | null)[]): RuneType[] {
  return keys.map(parseRune).flatMap((r) => (r?.grade === RUNE_LEGEND ? [r.type] : []));
}

export interface MainRuneFx {
  /** 한 번의 피해 배율 */
  dmg: number;
  speed: number;
  cost: number;
  range: number;
  /** 갈래 수 (1 · 3, 전설은 5) */
  count: number;
  /** 튄 공격의 피해 비율 (0 = 안 튐) */
  bounce: number;
  /** 더 뚫는 적 수 */
  pierce: number;
  /** 여진의 피해 비율 */
  after: number;
  tint: Tint | null;
  tintValue: number;
  /** 멀리 있는 적에게 더 주는 피해 (최대) */
  far: number;
  /** 묵직한 한 방을 맞히면 줄어드는 구르기 · 궁극기 대기 (ms) */
  rollMs: number;
  ultMs: number;
  /** 쉬었다 치는 묵직한 한 방의 덤 */
  charge: number;
  /** 구슬 하나 · 장판 한 번의 피해 비율 (묵직한 한 방 기준) */
  orbs: number;
  field: number;
  /** 묵직한 한 방을 맞힌 뒤 덜 받는 피해 */
  ward: number;
  /** 묵직한 한 방의 범위 배율 (전설 확장) */
  heavyRange: number;
  /** 듣는 전설 효과 · 공명 (하나씩) */
  legend: RuneType | null;
  reso: ResoId | null;
  /** 고른 진화 */
  evo: EvoId | null;
}

export const NO_RUNES: MainRuneFx = { dmg: 1, speed: 1, cost: 1, range: 1, count: 1, bounce: 0, pierce: 0, after: 0, tint: null, tintValue: 0, far: 0, rollMs: 0, ultMs: 0, charge: 0, orbs: 0, field: 0, ward: 0, heavyRange: 1, legend: null, reso: null, evo: null };

export function runeValue(type: RuneType, grade: number): number {
  return (RUNES[type].main?.values ?? RUNES[type].values)[valueAt(grade)];
}

export function mainRuneFx(keys: readonly (string | null)[], evo: EvoId | null = null, pick: FxPick = {}): MainRuneFx {
  const legends = legendsOf(keys);
  const resos = resosOf(keys);
  const fx: MainRuneFx = {
    ...NO_RUNES,
    evo,
    legend: legends.find((t) => t === pick.legend) ?? legends[0] ?? null,
    reso: resos.find((r) => r === pick.reso) ?? resos[0] ?? null,
  };
  for (const k of keys) {
    const r = parseRune(k);
    if (!r) continue;
    const v = runeValue(r.type, r.grade);
    if (r.type === 'might') fx.dmg *= 1 + v;
    else if (r.type === 'wide') fx.range *= 1 + v;
    else if (r.type === 'haste') {
      fx.speed *= 1 + v;
      fx.dmg *= 0.88;
    } else if (r.type === 'thrift') fx.cost *= 1 - v;
    else if (r.type === 'focus') {
      fx.dmg *= 1 + v;
      fx.range *= 0.75;
    } else if (r.type === 'mana') {
      fx.dmg *= 1 + v;
      fx.cost *= 1.4;
    } else if (r.type === 'sniper') fx.far = v;
    else if (r.type === 'light') fx.rollMs = v * 1000;
    else if (r.type === 'surge') fx.ultMs = v * 1000;
    else if (r.type === 'charge') fx.charge = v;
    else if (r.type === 'orbit') fx.orbs = v;
    else if (r.type === 'field') fx.field = v;
    else if (r.type === 'ward') fx.ward = v;
    else if (r.type === 'multi') {
      fx.count = 3;
      fx.dmg *= v;
    } else if (r.type === 'bounce') {
      fx.bounce = v;
      fx.dmg *= 0.92;
    } else if (r.type === 'pierce') {
      fx.pierce = 2;
      fx.dmg *= v;
    } else if (r.type === 'after') {
      fx.after = v;
      fx.speed *= 0.92;
    } else if (r.type === 'ember' || r.type === 'frost' || r.type === 'shock' || r.type === 'venom' || r.type === 'bleed') {
      fx.tint = r.type;
      fx.tintValue = v;
      if (r.type === 'venom') fx.dmg *= 0.8;
    }
  }
  if (fx.legend === 'multi') {
    fx.count = LEGEND_FX.multi.count;
    fx.dmg *= LEGEND_FX.multi.dmg;
  } else if (fx.legend === 'wide') fx.heavyRange = LEGEND_FX.wide.range;
  return fx;
}

export function sanitizeFxPick(raw: unknown): Partial<Record<MainId, FxPick>> {
  const out: Partial<Record<MainId, FxPick>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(MAINS) as MainId[]) {
    const p = (raw as Record<string, { reso?: unknown; legend?: unknown } | undefined>)[id];
    if (!p || typeof p !== 'object') continue;
    const reso = RESO_IDS.find((r) => r === p.reso);
    const legend = (Object.keys(LEGENDS) as RuneType[]).find((t) => t === p.legend);
    if (reso || legend) out[id] = { ...(reso && { reso }), ...(legend && { legend }) };
  }
  return out;
}

/** 보이는 룬의 수치 (비율은 등급별 값이 정한다) */
export const CHARGE = { restMs: 900 };
export const ORBS = { count: 3, range: 100, speed: 260, backMs: 450 };
export const FIELD = { ticks: 4, tickMs: 500, radius: 24, max: 2 };
export const WARD = { ms: 2500, everyMs: 6000 };

/** 저격의 룬: near 안쪽은 0, far 부터 최대 */
export const SNIPE = { near: 30, far: 75 };
export const farBonus = (max: number, dist: number) => max * Math.min(1, Math.max(0, (dist - SNIPE.near) / (SNIPE.far - SNIPE.near)));

/** 자동 조준 거리: 몸 둘레를 때리는 기술은 범위를 따라가고, 날아가는 것은 넓힐 때만 늘어난다 */
export function mainRange(id: MainId, fx: MainRuneFx): number {
  const d = MAINS[id];
  const melee = id === 'spin' || id === 'whirl' || id === 'slam' || id === 'lunge' || id === 'mchief' || id === 'mgolem' || id === 'mwyrm';
  const evo = fx.evo === 'wave_crescent' ? EVO_FX.wave_crescent.range : fx.evo === 'whirl_typhoon' ? EVO_FX.whirl_typhoon.range : 1;
  return d.range * evo * (melee || id === 'wave' || id === 'throw' ? fx.range : 1);
}

/** 지금 듣는 진화 (숙련이 모자라면 없음) */
export function activeEvo(evo: Partial<Record<MainId, EvoId>>, id: MainId, masteryLv: number): EvoId | null {
  const e = evo[id];
  return e && masteryLv >= EVO_MASTERY && evosOf(id).some((d) => d.id === e) ? e : null;
}

export function sanitizeEvos(raw: unknown): Partial<Record<MainId, EvoId>> {
  const out: Partial<Record<MainId, EvoId>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(MAINS) as MainId[]) {
    const d = evosOf(id).find((x) => x.id === (raw as Record<string, unknown>)[id]);
    if (d) out[id] = d.id;
  }
  return out;
}

/** 첫 룬 (레벨 5): 넷 중 하나를 골라 받는다 */
export const GIFT_RUNES: Record<'sword' | 'axe' | 'staff', RuneType[]> = {
  sword: ['haste', 'after', 'frost', 'thrift'],
  axe: ['haste', 'after', 'frost', 'thrift'],
  staff: ['multi', 'haste', 'shock', 'thrift'],
};

export function giftReady(st: { gift: boolean }, level: number): boolean {
  return !st.gift && level >= MAIN_SLOT_LEVELS[0];
}

export function sanitizeMainRunes(raw: unknown): RuneOwner['mainRunes'] {
  const out: RuneOwner['mainRunes'] = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(MAINS) as MainId[]) {
    const list = (raw as Record<string, unknown>)[id];
    if (!Array.isArray(list)) continue;
    let set: (string | null)[] = [null, null, null];
    for (const k of list.slice(0, 3)) {
      const r = typeof k === 'string' ? parseRune(k) : null;
      // 같은 묶음이 둘이면 앞 칸만 남긴다 (룬은 가방에 그대로 있다)
      if (r && clashAt(set, r.type) < 0) set = withRune(set, id, k as string) ?? set;
    }
    if (set.some(Boolean)) out[id] = set;
  }
  return out;
}
