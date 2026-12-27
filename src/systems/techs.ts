/**
 * 궁극기 고르기 · 룬 규칙 (순수 함수).
 */
import type { WeaponType } from '../data/items';
import { LEGENDS, RESO_IDS, type ResoId } from '../data/runeBonds';
import { LEGEND_DROP, LEVEL_REWARDS, RUNE_LEGEND, RUNE_GRADES, RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNE_SWAP_COUNT, RUNE_THEME_SHARE, RUNE_TYPES, RUNES, TECH_RUNES, ULT_RUNE, runeMergeGold, runeSwapGold, SIG_OF_SET, SIG_STAGE, type RuneType, type SigTechId } from '../data/techs';
import { ULTS, ultUnlocked, type UltId, type WeaponUltId } from '../data/ult';
import type { EvoId } from '../data/evos';
import type { MainId } from '../data/mains';
import { sanitizeEvos, sanitizeFxPick, sanitizeMainRunes, type FxPick } from './mainRunes';
import { sanitizeMains } from './mana';
import { SET_OF_BASE } from '../data/sets';
import { clearedStage, type AwakenState } from './awaken';
import type { Rng } from './loot';

export type RuneBag = Record<string, number>;

export interface TechState {
  /** 무기별로 등록한 주력 기술 (없으면 평타) */
  main: Partial<Record<WeaponType, MainId>>;
  /** 무기별로 고른 궁극기 */
  ult: Partial<Record<WeaponType, WeaponUltId>>;
  /** 보스 무기를 들면 그 보스의 궁극기를 쓴다 */
  sigUlt: boolean;
  /** 궁극기에 끼운 룬 (칸 순서) */
  runes: (string | null)[];
  /** 주력 기술마다 끼운 룬 (가방에서 빼지 않는다) */
  mainRunes: Partial<Record<MainId, (string | null)[]>>;
  /** 보스 무기를 들면 그 보스의 주력 기술을 쓴다 */
  sigMain: boolean;
  /** 기술마다 고른 공명 · 전설 효과 (둘 이상 켤 수 있을 때) */
  fxPick: Partial<Record<MainId, FxPick>>;
  /** 켜 본 공명 */
  resoSeen: ResoId[];
  /** 주력 기술마다 고른 진화 */
  evo: Partial<Record<MainId, EvoId>>;
  /** 레벨 5의 첫 룬을 받았는가 */
  gift: boolean;
  /** 가진 룬 */
  bag: RuneBag;
}

export function newTechState(): TechState {
  return { main: {}, ult: {}, sigUlt: false, runes: [null, null], mainRunes: {}, fxPick: {}, resoSeen: [], sigMain: false, evo: {}, gift: false, bag: {} };
}

/** 든 무기의 고유 기술 (보스 무기가 아니면 null) */
export function sigOf(baseId: string | undefined, awaken: AwakenState): { tech: SigTechId; who: string; open: boolean } | null {
  const set = baseId ? SET_OF_BASE[baseId] : undefined;
  const d = set ? SIG_OF_SET[set] : undefined;
  if (!d) return null;
  return { tech: d.tech, who: d.who, open: clearedStage(awaken, d.boss) >= SIG_STAGE };
}

/** 궁극기 고르기. 보스 고유 궁극기는 sigUlt 로 따로 켠다 */
export function pickUlt(st: TechState, id: WeaponUltId, level: number): boolean {
  if (!ultUnlocked(level, id)) return false;
  st.ult[ULTS[id].weapon!] = id;
  st.sigUlt = false;
  return true;
}

// ---- 룬 ----
export function runeKey(type: RuneType, grade: number): string {
  return `${type}${grade}`;
}

export function parseRune(key: string | null | undefined): { type: RuneType; grade: number } | null {
  if (!key) return null;
  const m = /^([a-z]+)([1-4])$/.exec(key);
  if (!m || !(RUNE_TYPES as string[]).includes(m[1])) return null;
  const type = m[1] as RuneType;
  const grade = Number(m[2]);
  return grade === RUNE_LEGEND && !LEGENDS[type] ? null : { type, grade };
}

/** 등급 값의 자리 (전설은 희귀와 같다) */
export const valueAt = (grade: number) => Math.min(grade, 3) - 1;

export function runeName(key: string): string {
  const r = parseRune(key);
  if (!r) return '?';
  return `${RUNE_GRADES[r.grade].name} ${RUNES[r.type].name}`;
}

export function runeDesc(key: string, main = false): string {
  const r = parseRune(key);
  if (!r) return '';
  const d = (main && RUNES[r.type].main) || RUNES[r.type];
  const v = d.values[valueAt(r.grade)];
  return d.desc.replace('{v}', String(Math.round(v * 1000) / 10)).replace('{s}', String(v));
}

/** 이 종류의 룬을 (등급과 상관없이) 가졌나 */
export const hasRuneType = (st: Pick<TechState, 'bag' | 'runes'>, t: RuneType) => [1, 2, 3, 4].some((g) => (st.bag[`${t}${g}`] ?? 0) > 0 || st.runes.includes(`${t}${g}`));

/** 궁극기에 끼울 수 있는 룬인가 */
export const isTechRune = (t: RuneType) => (TECH_RUNES as RuneType[]).includes(t);

/** 궁극기의 열린 룬 칸 수 */
export function runeSlots(level: number): number {
  return RUNE_SLOT_LEVELS.filter((l) => level >= l).length;
}

/** 끼우기: 가방에서 빼서 칸에 넣는다 (원래 있던 룬은 가방으로) */
export function equipRune(st: TechState, slot: number, key: string, level: number): boolean {
  if (slot < 0 || slot >= runeSlots(level)) return false;
  const rune = parseRune(key);
  if (!rune || !isTechRune(rune.type) || (st.bag[key] ?? 0) <= 0) return false;
  // 같은 종류는 한 칸에만
  const type = parseRune(key)!.type;
  if (st.runes.some((k, i) => i !== slot && parseRune(k)?.type === type)) return false;
  unequipRune(st, slot);
  st.bag[key]--;
  if (st.bag[key] <= 0) delete st.bag[key];
  st.runes[slot] = key;
  return true;
}

export function unequipRune(st: TechState, slot: number): void {
  const cur = st.runes[slot];
  if (cur) st.bag[cur] = (st.bag[cur] ?? 0) + 1;
  st.runes[slot] = null;
}

export function canMergeRune(bag: RuneBag, key: string, gold: number): boolean {
  const r = parseRune(key);
  return !!r && r.grade < RUNE_MAX_GRADE && !!parseRune(runeKey(r.type, r.grade + 1)) && (bag[key] ?? 0) >= 3 && gold >= runeMergeGold(r.grade);
}

/** 같은 룬 3개 → 한 등급 위. 든 골드를 돌려준다 (못 하면 0) */
export function mergeRune(bag: RuneBag, key: string, gold: number): number {
  if (!canMergeRune(bag, key, gold)) return 0;
  const r = parseRune(key)!;
  bag[key] -= 3;
  if (bag[key] <= 0) delete bag[key];
  const up = runeKey(r.type, r.grade + 1);
  bag[up] = (bag[up] ?? 0) + 1;
  return runeMergeGold(r.grade);
}

/**
 * 바꾸기에 쓸 남는 룬 (없으면 null). 종류마다 하나는 남기고, 많이 겹친 것부터 쓴다.
 * 주공격 룬은 하나만 있어도 여러 기술에 쓰므로 끼운 것이 빠지는 일은 없다.
 */
export function swapPlan(bag: RuneBag, to: string): Record<string, number> | null {
  const r = parseRune(to);
  if (!r || r.grade >= RUNE_LEGEND) return null;
  const left = RUNE_TYPES.map((t) => runeKey(t, r.grade))
    .filter((k) => k !== to && (bag[k] ?? 0) > 1)
    .map((k) => ({ k, n: bag[k] - 1 }));
  if (left.reduce((s, x) => s + x.n, 0) < RUNE_SWAP_COUNT) return null;
  const use: Record<string, number> = {};
  for (let i = 0; i < RUNE_SWAP_COUNT; i++) {
    const top = left.reduce((a, b) => (b.n > a.n ? b : a));
    top.n--;
    use[top.k] = (use[top.k] ?? 0) + 1;
  }
  return use;
}

/** 남는 룬 다섯 → 원하는 룬 하나. 든 골드를 돌려준다 (못 하면 0) */
export function swapRune(bag: RuneBag, to: string, gold: number): number {
  const use = swapPlan(bag, to);
  if (!use) return 0;
  const cost = runeSwapGold(parseRune(to)!.grade);
  if (gold < cost) return 0;
  for (const [k, n] of Object.entries(use)) bag[k] -= n;
  bag[to] = (bag[to] ?? 0) + 1;
  return cost;
}

/** 끼운 룬 효과 합 (열린 칸만) */
export interface RuneFx {
  dmgPct: number;
  rangePct: number;
  cdPct: number;
  burnPerSec: number;
  siphonPct: number;
  /** 마지막 타격 뒤에 거는 것: 빙결(ms) · 감전 · 중독(초당) · 수호 */
  freezeMs: number;
  shock: number;
  venomPerSec: number;
  ward: number;
  /** 전설 순환: 쓰러뜨릴 때마다 줄어드는 대기 · 전설 흡수: 마나도 회복 */
  killCdMs: number;
  siphonMana: boolean;
}

export function runeFx(st: TechState, level: number): RuneFx {
  const fx: RuneFx = { dmgPct: 0, rangePct: 0, cdPct: 0, burnPerSec: 0, siphonPct: 0, freezeMs: 0, shock: 0, venomPerSec: 0, ward: 0, killCdMs: 0, siphonMana: false };
  const n = runeSlots(level);
  for (let i = 0; i < n; i++) {
    const r = parseRune(st.runes[i]);
    if (!r) continue;
    const v = RUNES[r.type].values[valueAt(r.grade)];
    if (r.type === 'might') fx.dmgPct += v;
    else if (r.type === 'wide') fx.rangePct += v;
    else if (r.type === 'flow') fx.cdPct += v;
    else if (r.type === 'ember') fx.burnPerSec = Math.max(fx.burnPerSec, v);
    else if (r.type === 'siphon') fx.siphonPct += v;
    else if (r.type === 'frost') fx.freezeMs = v * 1000;
    else if (r.type === 'shock') fx.shock = v;
    else if (r.type === 'venom') fx.venomPerSec = v;
    else if (r.type === 'ward') fx.ward = v;
    if (r.grade === RUNE_LEGEND && r.type === 'flow') fx.killCdMs = ULT_RUNE.flowKillMs;
    if (r.grade === RUNE_LEGEND && r.type === 'siphon') fx.siphonMana = true;
  }
  return fx;
}

/**
 * 룬 떨어뜨리기: 보스는 반드시 1개(높은 등급 확률 ↑), 강화 몬스터 · 정예는 가끔.
 * 아직 쓸 수 없는 것은 나오지 않는다 (궁극기 전용은 25레벨 지역부터, 기세는 궁극기가 열릴 무렵부터).
 * theme = 그 지역에서 잘 나오는 룬, has = 이미 가진 종류인가 (보스는 절반쯤 처음 보는 룬을 준다)
 */
export function rollRune(zoneLv: number, src: 'boss' | 'champion', rng: Rng, o: { theme?: readonly RuneType[] | null; has?: (t: RuneType) => boolean; /** 전설이 나올 수 있는 보스인가 */ legend?: boolean } = {}): string | null {
  if (src === 'champion' && rng() >= 0.1) return null;
  let pool = RUNE_TYPES.filter((t) => (t !== 'flow' && t !== 'siphon' ? t !== 'surge' || zoneLv >= 12 : zoneLv >= 25));
  const narrow = (f: (t: RuneType) => boolean) => {
    const some = pool.filter(f);
    if (some.length) pool = some;
  };
  if (o.theme && rng() < RUNE_THEME_SHARE) narrow((t) => o.theme!.includes(t));
  if (o.has && src === 'boss' && rng() < 0.5) narrow((t) => !o.has!(t));
  const type = pool[Math.floor(rng() * pool.length)];
  const g = rng();
  if (o.legend && src === 'boss' && LEGENDS[type] && rng() < LEGEND_DROP.chance) return runeKey(type, RUNE_LEGEND);
  const grade = src === 'boss' ? (g < 0.15 + Math.max(0, zoneLv - 40) * 0.01 ? 2 : 1) : 1;
  return runeKey(type, grade);
}

/** 방금 오른 레벨들 사이에서 열린 구간 보상 */
export function rewardsBetween(fromLv: number, toLv: number): string[] {
  return LEVEL_REWARDS.filter((r) => r.level > fromLv && r.level <= toLv).map((r) => `Lv ${r.level}: ${r.text}`);
}

export function nextReward(level: number): { level: number; text: string } | null {
  return LEVEL_REWARDS.find((r) => r.level > level) ?? null;
}

export function sanitizeTechs(raw: unknown): TechState {
  const out = newTechState();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const ult = (r.ult ?? {}) as Record<string, unknown>;
  for (const w of ['sword', 'axe', 'staff'] as WeaponType[]) {
    const id = ult[w];
    if (typeof id === 'string' && Object.hasOwn(ULTS, id) && ULTS[id as UltId].weapon === w) out.ult[w] = id as WeaponUltId;
  }
  out.main = sanitizeMains(r.main);
  out.mainRunes = sanitizeMainRunes(r.mainRunes);
  out.fxPick = sanitizeFxPick(r.fxPick);
  out.resoSeen = Array.isArray(r.resoSeen) ? RESO_IDS.filter((id) => (r.resoSeen as unknown[]).includes(id)) : [];
  out.sigMain = r.sigMain === true;
  out.evo = sanitizeEvos(r.evo);
  out.gift = r.gift === true;
  // 14판 앞에서는 보스 고유 기술이 특수 기술(sig)이었다
  out.sigUlt = r.sigUlt === true || (r.sigUlt === undefined && r.sig === true);
  const bag = (r.bag ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(bag)) {
    if (parseRune(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) out.bag[k] = Math.min(999, Math.floor(v));
  }
  if (Array.isArray(r.runes)) {
    const seen = new Set<string>();
    out.runes = [0, 1].map((i) => {
      const k = r.runes ? (r.runes as unknown[])[i] : null;
      const p = typeof k === 'string' ? parseRune(k) : null;
      if (!p || !isTechRune(p.type) || seen.has(p.type)) return null;
      seen.add(p.type);
      return k as string;
    });
  }
  return out;
}

/** 숙련 40 · 50 해금 */
export interface MasteryTechFx {
  /** 버프 뒤 공격 강화 (검 40): 횟수 */
  empowerHits: number;
  empowerMult: number;
  /** 버프 · 궁극기 대기 감소 (검 50) */
  cdPct: number;
  /** 궁극기 · 상태 폭발 피해 (도끼 · 지팡이 50) */
  linkPct: number;
  /** 거는 기절 시간 (도끼 40) */
  stunPct: number;
  /** 궁극기로 적을 쓰러뜨리면 대기 감소 (지팡이 40) */
  killCdMs: number;
}

export function masteryTechFx(weapon: WeaponType, masteryLv: number): MasteryTechFx {
  const fx: MasteryTechFx = { empowerHits: 0, empowerMult: 0, cdPct: 0, linkPct: 0, stunPct: 0, killCdMs: 0 };
  const m40 = masteryLv >= 40;
  const m50 = masteryLv >= 50;
  if (weapon === 'sword') {
    if (m40) {
      fx.empowerHits = 3;
      fx.empowerMult = 0.4;
    }
    if (m50) fx.cdPct = 0.1;
  } else {
    if (m40 && weapon === 'axe') fx.stunPct = 0.5;
    if (m40 && weapon === 'staff') fx.killCdMs = 1000;
    if (m50) fx.linkPct = 0.25;
  }
  return fx;
}

export { runeMergeGold };
