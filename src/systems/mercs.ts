/**
 * 용병 계산 (순수 함수).
 */
import type { Materials } from '../data/crafting';
import { BASE_BY_ID, type Item, type WeaponType } from '../data/items';
import { itemStats } from './items';
import {
  MERC_COMBOS, MERC_PARTY2_LEVEL, MERC_PARTY2_MULT, MERC_SKILL_CD_LEVEL, MERC_SKILL_POWER, MERC_SKILL_POWER_LEVEL, MERC_SKILL_TRAIN, MERC_TRAIN_MAX, MERCS,
  type ComboId, type MercId,
} from '../data/mercs';

export interface MercState {
  owned: MercId[];
  /** 데려가는 용병 (레벨 30 전엔 1명, 그 뒤 2명까지) */
  party: MercId[];
  train: Partial<Record<MercId, number>>;
  /** 맡긴 장신구 */
  gear: Partial<Record<MercId, Item>>;
}

export function newMercState(): MercState {
  return { owned: [], party: [], train: {}, gear: {} };
}

/** 데려갈 수 있는 인원 */
export function partyMax(level: number): number {
  return level >= MERC_PARTY2_LEVEL ? 2 : 1;
}

/** 동행 넣고 빼기. 자리가 없으면 가장 먼저 넣은 용병과 바꾼다 */
export function toggleParty(m: MercState, id: MercId, level: number): void {
  if (!m.owned.includes(id)) return;
  if (m.party.includes(id)) {
    m.party = m.party.filter((x) => x !== id);
    return;
  }
  m.party = [...m.party, id].slice(-partyMax(level));
}

/** 레벨이 낮아 자리를 넘는 동행은 뒤에서부터 뺀다 (저장 불러올 때) */
export function fitParty(m: MercState, level: number): void {
  m.party = m.party.filter((id) => m.owned.includes(id)).slice(0, partyMax(level));
}

/** 훈련 비용 (현재 단계 → 다음 단계) */
export function trainCost(level: number): { gold: number; materials: Materials } {
  return { gold: 80 + 60 * level, materials: { bone: 1 + Math.floor(level / 2) } };
}

/** 맡긴 장신구에서 오는 용병 능력: 공격력 ×3 → 피해에 더함, 치명타 → 용병 치명타, 체력 → 치유량 */
export function gearBonus(item: Item | undefined): { atk: number; crit: number; hp: number } {
  if (!item || !BASE_BY_ID[item.base]) return { atk: 0, crit: 0, hp: 0 };
  const st = itemStats(item);
  return { atk: Math.round((st.atk ?? 0) * 3), crit: Math.min(50, st.crit ?? 0) / 100, hp: Math.round(st.hp ?? 0) };
}

export interface MercDmgOpts {
  /** 동행 인원 (2명이면 한 명 피해 ×0.5) */
  partySize?: number;
  gear?: Item;
  /** 조합 「전열과 후열」 */
  vanguard?: boolean;
}

/** 훈련 1단계마다 피해 +8% */
export function mercDamage(playerAtk: number, id: MercId, trainLv: number, o: MercDmgOpts = {}): number {
  const lv = Math.max(0, Math.min(MERC_TRAIN_MAX, trainLv));
  const g = gearBonus(o.gear);
  const party = (o.partySize ?? 1) >= 2 ? MERC_PARTY2_MULT : 1;
  const raw = (playerAtk * MERCS[id].power + g.atk) * (1 + 0.08 * lv) * party * (o.vanguard ? 1.1 : 1);
  return Math.max(1, Math.round(raw));
}

/** 훈련할수록 조금씩 빨라진다 (최대 30%) */
export function mercInterval(id: MercId, trainLv: number): number {
  return Math.round(MERCS[id].interval * (1 - Math.min(0.3, 0.015 * trainLv)));
}

export function mercSkillReady(trainLv: number): boolean {
  return trainLv >= MERC_SKILL_TRAIN;
}

export function mercSkillCooldown(id: MercId, playerLevel: number): number {
  return Math.round(MERCS[id].skill.cooldown * (playerLevel >= MERC_SKILL_CD_LEVEL ? 0.7 : 1));
}

export const mercSkillPower = (playerLevel: number) => (playerLevel >= MERC_SKILL_POWER_LEVEL ? MERC_SKILL_POWER : 1);

/** 치유의 빛: 최대 체력 대비 치료 비율 + 장신구 체력 */
export function healAmount(maxHp: number, trainLv: number, gear?: Item): number {
  const lv = Math.max(0, Math.min(MERC_TRAIN_MAX, trainLv));
  return Math.round(maxHp * (0.2 + 0.01 * lv) + gearBonus(gear).hp);
}

/** 지금 켜진 조합 */
export function activeCombos(party: MercId[], weapon: WeaponType): ComboId[] {
  return MERC_COMBOS.filter((c) => c.mercs.every((m) => party.includes(m)) && (!c.weapon || c.weapon === weapon)).map((c) => c.id);
}

/**
 * 화면 속 용병 피해 비중 (밸런스 확인용): 용병 초당 피해 / (내 초당 피해 + 용병 초당 피해).
 * 내 초당 피해 = 공격력 × 약 5 (검 연타 + 기술 + 치명타를 어림한 값, 추정).
 */
export function mercShare(party: MercId[], trainLv: number): number {
  const atk = 100;
  const me = atk * 5;
  let merc = 0;
  for (const id of party) {
    merc += (mercDamage(atk, id, trainLv, { partySize: party.length, vanguard: activeCombos(party, 'sword').includes('vanguard') }) * 1000) / mercInterval(id, trainLv);
  }
  return merc / (me + merc);
}

export function sanitizeMercs(raw: unknown, sanitizeItem?: (x: unknown) => Item | null): MercState {
  const out = newMercState();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.owned)) out.owned = [...new Set(r.owned.filter((m): m is MercId => typeof m === 'string' && m in MERCS))];
  // 예전 저장: active 한 명
  const party = Array.isArray(r.party) ? r.party : typeof r.active === 'string' ? [r.active] : [];
  out.party = [...new Set(party.filter((m): m is MercId => typeof m === 'string' && out.owned.includes(m as MercId)))].slice(0, 2);
  const t = (r.train ?? {}) as Record<string, unknown>;
  for (const id of out.owned) {
    const v = t[id];
    if (typeof v === 'number' && Number.isFinite(v)) out.train[id] = Math.max(0, Math.min(MERC_TRAIN_MAX, Math.floor(v)));
  }
  const g = (r.gear ?? {}) as Record<string, unknown>;
  if (sanitizeItem) {
    for (const id of out.owned) {
      const it = sanitizeItem(g[id]);
      if (it && BASE_BY_ID[it.base]?.slot === 'accessory') out.gear[id] = it;
    }
  }
  return out;
}
