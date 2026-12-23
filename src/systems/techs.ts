/**
 * 특수 기술 변형 · 기술 룬 규칙 (순수 함수).
 */
import type { WeaponType } from '../data/items';
import { LEVEL_REWARDS, RUNE_GRADE_NAMES, RUNE_MAX_GRADE, RUNE_SLOT_LEVELS, RUNE_TYPES, RUNES, TECH_RUNES, runeMergeGold, TECHS, TECHS_OF, SIG_OF_SET, SIG_STAGE, type RuneType, type SigTechId, type TechId } from '../data/techs';
import type { EvoId } from '../data/evos';
import type { MainId } from '../data/mains';
import { sanitizeEvos, sanitizeMainRunes } from './mainRunes';
import { sanitizeMains } from './mana';
import { SET_OF_BASE } from '../data/sets';
import { clearedStage, type AwakenState } from './awaken';
import type { Rng } from './loot';

export type RuneBag = Record<string, number>;

export interface TechState {
  /** 무기별로 등록한 주력 기술 (없으면 평타) */
  main: Partial<Record<WeaponType, MainId>>;
  /** 무기별로 고른 특수 기술 */
  pick: Partial<Record<WeaponType, TechId>>;
  /** 보스 무기를 들면 고유 기술을 쓴다 */
  sig: boolean;
  /** 끼운 룬 (칸 순서) */
  runes: (string | null)[];
  /** 주력 기술마다 끼운 룬 (가방에서 빼지 않는다) */
  mainRunes: Partial<Record<MainId, (string | null)[]>>;
  /** 보스 무기를 들면 그 보스의 주력 기술을 쓴다 */
  sigMain: boolean;
  /** 주력 기술마다 고른 진화 */
  evo: Partial<Record<MainId, EvoId>>;
  /** 레벨 5의 첫 룬을 받았는가 */
  gift: boolean;
  /** 가진 룬 */
  bag: RuneBag;
}

export function newTechState(): TechState {
  return { main: {}, pick: {}, sig: false, runes: [null, null], mainRunes: {}, sigMain: false, evo: {}, gift: false, bag: {} };
}

export function techUnlocked(id: TechId, level: number): boolean {
  return level >= TECHS[id].level;
}

/** 든 무기의 고유 기술 (보스 무기가 아니면 null) */
export function sigOf(baseId: string | undefined, awaken: AwakenState): { tech: SigTechId; who: string; open: boolean } | null {
  const set = baseId ? SET_OF_BASE[baseId] : undefined;
  const d = set ? SIG_OF_SET[set] : undefined;
  if (!d) return null;
  return { tech: d.tech, who: d.who, open: clearedStage(awaken, d.boss) >= SIG_STAGE };
}

/** 지금 무기에서 쓰는 기술 (고른 게 잠겨 있으면 기본 기술) */
export function activeTech(st: TechState, weapon: WeaponType, level: number, sig: SigTechId | null = null): TechId {
  if (st.sig && sig) return sig;
  const p = st.pick[weapon];
  if (p && TECHS[p]?.weapon === weapon && techUnlocked(p, level)) return p;
  return TECHS_OF[weapon][0];
}

export function pickTech(st: TechState, id: TechId, level: number): boolean {
  if (!techUnlocked(id, level)) return false;
  const w = TECHS[id].weapon;
  if (!w) return false;
  st.pick[w] = id;
  st.sig = false;
  return true;
}

// ---- 룬 ----
export function runeKey(type: RuneType, grade: number): string {
  return `${type}${grade}`;
}

export function parseRune(key: string | null | undefined): { type: RuneType; grade: number } | null {
  if (!key) return null;
  const m = /^([a-z]+)([1-3])$/.exec(key);
  if (!m || !(RUNE_TYPES as string[]).includes(m[1])) return null;
  return { type: m[1] as RuneType, grade: Number(m[2]) };
}

export function runeName(key: string): string {
  const r = parseRune(key);
  if (!r) return '?';
  const pre = RUNE_GRADE_NAMES[r.grade];
  return `${pre ? pre + ' ' : ''}${RUNES[r.type].name}`;
}

export function runeDesc(key: string, main = false): string {
  const r = parseRune(key);
  if (!r) return '';
  const d = (main && RUNES[r.type].main) || RUNES[r.type];
  const v = d.values[r.grade - 1];
  return d.desc.replace('{v}', String(Math.round(v * 1000) / 10));
}

/** 특수 기술에 끼울 수 있는 룬인가 */
export const isTechRune = (t: RuneType) => (TECH_RUNES as RuneType[]).includes(t);

/** 특수 기술의 열린 룬 칸 수 */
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
  return !!r && r.grade < RUNE_MAX_GRADE && (bag[key] ?? 0) >= 3 && gold >= runeMergeGold(r.grade);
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

/** 끼운 룬 효과 합 (열린 칸만) */
export interface RuneFx {
  dmgPct: number;
  rangePct: number;
  cdPct: number;
  burnPerSec: number;
  siphonPct: number;
}

export function runeFx(st: TechState, level: number): RuneFx {
  const fx: RuneFx = { dmgPct: 0, rangePct: 0, cdPct: 0, burnPerSec: 0, siphonPct: 0 };
  const n = runeSlots(level);
  for (let i = 0; i < n; i++) {
    const r = parseRune(st.runes[i]);
    if (!r) continue;
    const v = RUNES[r.type].values[r.grade - 1];
    if (r.type === 'might') fx.dmgPct += v;
    else if (r.type === 'wide') fx.rangePct += v;
    else if (r.type === 'flow') fx.cdPct += v;
    else if (r.type === 'ember') fx.burnPerSec = Math.max(fx.burnPerSec, v);
    else if (r.type === 'siphon') fx.siphonPct += v;
  }
  return fx;
}

/**
 * 룬 떨어뜨리기: 보스는 반드시 1개(높은 등급 확률 ↑), 강화 몬스터 · 정예는 가끔.
 * 25레벨 아래 지역에서는 주력 기술에 쓸 수 있는 것만 나온다 (특수 룬 칸은 30레벨에 열리므로).
 */
export function rollRune(zoneLv: number, src: 'boss' | 'champion', rng: Rng): string | null {
  if (src === 'champion' && rng() >= 0.1) return null;
  const pool = zoneLv < 25 ? RUNE_TYPES.filter((t) => t !== 'flow' && t !== 'siphon') : RUNE_TYPES;
  const type = pool[Math.floor(rng() * pool.length)];
  const g = rng();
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
  const pick = (r.pick ?? {}) as Record<string, unknown>;
  for (const w of ['sword', 'axe', 'staff'] as WeaponType[]) {
    const id = pick[w];
    if (typeof id === 'string' && id in TECHS && TECHS[id as TechId].weapon === w) out.pick[w] = id as TechId;
  }
  out.main = sanitizeMains(r.main);
  out.mainRunes = sanitizeMainRunes(r.mainRunes);
  out.sigMain = r.sigMain === true;
  out.evo = sanitizeEvos(r.evo);
  out.gift = r.gift === true;
  out.sig = r.sig === true;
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

/** 숙련 40 · 50 해금 (기술 강화) */
export interface MasteryTechFx {
  /** 기술 뒤 평타 강화 (검 40): 횟수 */
  empowerHits: number;
  empowerMult: number;
  cdPct: number;
  dmgPct: number;
  stunPct: number;
  rangePct: number;
  /** 기술로 적을 쓰러뜨리면 대기 감소 (지팡이 40) */
  killCdMs: number;
}

export function masteryTechFx(weapon: WeaponType, masteryLv: number): MasteryTechFx {
  const fx: MasteryTechFx = { empowerHits: 0, empowerMult: 0, cdPct: 0, dmgPct: 0, stunPct: 0, rangePct: 0, killCdMs: 0 };
  const m40 = masteryLv >= 40;
  const m50 = masteryLv >= 50;
  if (weapon === 'sword') {
    if (m40) {
      fx.empowerHits = 3;
      fx.empowerMult = 0.4;
    }
    if (m50) fx.cdPct = 0.2;
  } else if (weapon === 'axe') {
    if (m40) fx.stunPct = 0.5;
    if (m50) fx.dmgPct = 0.3;
  } else {
    if (m40) fx.killCdMs = 1000;
    if (m50) fx.rangePct = 0.25;
  }
  return fx;
}

export { runeMergeGold };
