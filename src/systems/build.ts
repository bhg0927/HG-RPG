/**
 * 빌드 효과 모으기 (순수 함수): 전설 고유 효과 + 세트 + 잔불 각인.
 * 능력치로 바뀌는 부분은 statBonus 로, 전투 중 특수 효과는 BuildFx 로 돌려준다.
 */
import { BASE_BY_ID, type Item } from '../data/items';
import type { PowerId } from '../data/powers';
import { SET_BY_ID, SET_OF_BASE, SETS, type SetBonus, type SetId } from '../data/sets';
import { emberBonus, type EmberState } from './ember';
import type { StatBonus } from './progression';

/** 끼고 있는 장비의 세트 조각 수 */
export function setCounts(equipped: Item[]): Partial<Record<SetId, number>> {
  const out: Partial<Record<SetId, number>> = {};
  for (const it of equipped) {
    const id = SET_OF_BASE[it.base];
    if (id) out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/** 켜진 세트 효과 합계 */
export function setBonus(equipped: Item[]): SetBonus {
  const counts = setCounts(equipped);
  const out: SetBonus = {};
  for (const s of SETS) {
    const n = counts[s.id] ?? 0;
    const parts = [n >= 2 ? s.two.fx : null, n >= 3 ? s.three.fx : null];
    for (const fx of parts) {
      if (!fx) continue;
      for (const [k, v] of Object.entries(fx) as [keyof SetBonus, number | boolean][]) {
        if (typeof v === 'boolean') (out as Record<string, unknown>)[k] = v || (out as Record<string, unknown>)[k];
        else (out as Record<string, number>)[k] = ((out as Record<string, number>)[k] ?? 0) + v;
      }
    }
  }
  return out;
}

export interface BuildFx {
  powers: ReadonlySet<PowerId>;
  /** 주는 피해 배율 (1 = 기본) */
  dmgMult: number;
  /** 받는 피해 배율 (1 = 기본) */
  takenMult: number;
  goldMult: number;
  /** 장비 확률·희귀 가중치 배율 */
  fortune: number;
  hunt: boolean;
  poison: boolean;
  blast: boolean;
  techPct: number;
  sealWave: boolean;
  riposte: boolean;
  kindle: boolean;
}

export function buildFx(equipped: Item[], ember: EmberState, skillTaken = 0): BuildFx {
  const powers = new Set<PowerId>();
  for (const it of equipped) if (it.power && (it.rarity >= 3 || BASE_BY_ID[it.base]?.power === it.power)) powers.add(it.power);
  const sb = setBonus(equipped);
  const eb = emberBonus(ember);
  return {
    powers,
    dmgMult: 1 + (sb.dmgPct ?? 0) + eb.dmgPct,
    takenMult: Math.max(0.5, (1 - (sb.dmgTaken ?? 0)) * (1 - skillTaken)),
    goldMult: 1 + (sb.goldPct ?? 0) + eb.fortune + (powers.has('midas') ? 0.5 : 0),
    fortune: 1 + eb.fortune,
    hunt: !!sb.hunt,
    poison: !!sb.poison,
    blast: !!sb.blast,
    techPct: sb.techPct ?? 0,
    sealWave: !!sb.sealWave,
    riposte: !!sb.riposte,
    kindle: !!sb.kindle,
  };
}

/** 능력치 보너스 모으기: 도감 + 세트 + 각인 */
export function statBonus(codex: { atkPct: number; hpPct: number }, equipped: Item[], ember: EmberState): StatBonus {
  const sb = setBonus(equipped);
  const eb = emberBonus(ember);
  return {
    atkPct: codex.atkPct + (sb.atkPct ?? 0) + eb.atkPct,
    hpPct: codex.hpPct + (sb.hpPct ?? 0) + eb.hpPct,
    defAdd: (sb.defAdd ?? 0) + eb.defAdd,
    critAdd: (sb.critAdd ?? 0) + eb.critAdd,
    movePct: sb.movePct ?? 0,
  };
}

/** 세트 표시용: (이름, 가진 수, 효과 줄) */
export function setInfo(id: SetId, equipped: Item[]) {
  const s = SET_BY_ID[id];
  const n = setCounts(equipped)[id] ?? 0;
  return { name: s.name, count: n, lines: [{ need: 2, desc: s.two.desc, on: n >= 2 }, { need: 3, desc: s.three.desc, on: n >= 3 }] };
}
