/**
 * 밸런스 측정 (순수 함수). 게임 안 공식을 그대로 써서
 * "이 레벨 · 이 장비로 이 지역에 가면 몇 대에 잡고, 몇 대 맞으면 쓰러지나"를 계산한다.
 * 실행: npm run balance  (scripts/balance-report.ts)
 *
 * 기준 플레이어: 모든 칸에 그 단계 장비 · 옵션과 보석은 평균값 · 스킬 포인트를 무난히 찍음 · 무기 숙련 조금.
 * 세트 · 전설 고유 효과 · 룬 · 용병 · 잔불 각인은 넣지 않는다 (있으면 그만큼 쉬워진다).
 */
import { PLAYER } from '../config';
import { GEMS } from '../data/gems';
import { affixAverage, AFFIXES, BASE_BY_ID, ITEM_BASES, RARITIES, SLOTS, type Item, type Slot, type StatKey } from '../data/items';
import { socketCount } from './gems';
import { ULT_FX, ultUnlocked } from '../data/ult';
import type { SkillId, SkillRanks } from '../data/skills';
import { SKILL_BY_ID } from '../data/skills';
import { computeDamage } from './combat';
import { computeStats, type DerivedStats } from './progression';
import { pointsTotal } from './skills';
import { levelGap } from './levels';

export interface RefPlayer {
  level: number;
  gearTier: number;
  rarity: 0 | 1 | 2 | 3;
  plus: number;
  masteryLv: number;
  codexAtkPct: number;
  /** 홈마다 박은 보석 등급 (0 = 없음). 루비 · 에메랄드 반반으로 친다 */
  gem?: number;
  /** 보스 전용 장비까지 쓰는가 (엔딩 뒤) */
  bossGear?: boolean;
  /** 비워 둔 칸 */
  empty?: readonly Slot[];
}

/** 옵션 평균: 여섯 종류가 고르게 붙는다고 보고 나눠 담는다 */
function averageAffixes(tier: number, count: number): Item['affixes'] {
  const stats = Object.keys(AFFIXES) as StatKey[];
  return stats.map((stat) => ({ stat, value: (affixAverage(stat, tier) * count) / stats.length }));
}

/** 그 단계의 기준 장비 (도끼 · 지팡이 제외, 검 기준). 옵션과 보석은 평균값 */
function refItem(slot: Slot, p: RefPlayer): Item | null {
  if (p.empty?.includes(slot)) return null;
  const pool = ITEM_BASES.filter((b) => b.slot === slot && !b.weapon && !b.sealed && (p.bossGear || !b.bossOnly) && b.tier <= p.gearTier);
  if (!pool.length) return null;
  const base = pool.reduce((a, b) => (b.tier > a.tier || (b.tier === a.tier && b.bossOnly) ? b : a));
  const item: Item = { uid: `ref-${slot}`, base: base.id, rarity: p.rarity, tier: p.gearTier, affixes: averageAffixes(p.gearTier, RARITIES[p.rarity].affixes), plus: p.plus };
  if (p.gem) {
    const half = socketCount(item) / 2;
    item.affixes.push({ stat: 'atk', value: half * GEMS.ruby.values[p.gem - 1] }, { stat: 'hp', value: half * GEMS.emerald.values[p.gem - 1] });
  }
  return item;
}

/** 스킬 포인트를 무난한 순서로 찍는다 (공격 → 생존 → 기술 반반) */
const SKILL_ORDER: SkillId[] = [
  'sharp', 'sharp', 'sharp', 'vigor', 'vigor', 'vigor', 'sharp', 'precision', 'precision', 'sharp', 'guard', 'guard',
  'spin_power', 'sharp', 'precision', 'vigor', 'sharp', 'guard', 'precision', 'sharp', 'vigor', 'spin_power',
  'sharp', 'precision', 'guard', 'vigor', 'spin_fast', 'precision', 'vigor', 'guard', 'precision', 'vigor', 'spin_power',
  'guard', 'precision', 'vigor', 'guard', 'finisher', 'finisher', 'lifesteal', 'spin_fast', 'spin_power', 'finisher',
  'spin_wide', 'guard', 'lifesteal', 'spin_power', 'finisher', 'spin_fast', 'spin_wide', 'finisher', 'lifesteal',
  'spin_fast', 'spin_wide',
];

export function refSkills(level: number): SkillRanks {
  const ranks: SkillRanks = {};
  let pts = pointsTotal(level);
  for (const id of SKILL_ORDER) {
    if (pts <= 0) break;
    const cur = ranks[id] ?? 0;
    if (cur >= SKILL_BY_ID[id].max) continue;
    ranks[id] = cur + 1;
    pts--;
  }
  return ranks;
}

export function refStats(p: RefPlayer): DerivedStats {
  const eq = SLOTS.map((s) => refItem(s, p)).filter((i): i is Item => !!i);
  return computeStats(p.level, eq, refSkills(p.level), p.masteryLv, { atkPct: p.codexAtkPct });
}

/** 검 3연타 평균 배율과 초당 배율 (config 값을 그대로 쓴다) */
const comboMult = PLAYER.combo.reduce((s, c) => s + c.mult, 0);
const SWORD_AVG_MULT = comboMult / PLAYER.combo.length;
const SWORD_MULT_PER_SEC = comboMult / (PLAYER.combo.reduce((s, c) => s + c.interval, 0) / 1000);
/** 보스전에서 실제로 때리는 시간 비율 (피하고 · 다가가고) */
export const BOSS_UPTIME = 0.5;

export interface FightResult {
  /** 일반 몬스터를 평균 몇 대에 잡나 */
  hitsToKill: number;
  /** 몇 대 맞으면 쓰러지나 */
  hitsToDie: number;
  /** 보스 예상 시간 (초) */
  bossSec?: number;
  /** 보스 한 방에 내 체력의 몇 % */
  bossHitPct?: number;
}

/** 치명타까지 친 평균 배율 */
function critAvg(st: DerivedStats): number {
  return 1 + st.crit * (st.critDmg - 1);
}

function avgHit(st: DerivedStats, def: number, dealt: number): number {
  return computeDamage(st.atk, SWORD_AVG_MULT * dealt * critAvg(st), def, false, 0.5);
}

/** 보스 예상 시간: 필살기는 준비될 때마다 (시작할 때 한 번, 그 뒤 대기시간마다) */
function bossSeconds(hp: number, dps: number, ult: number): number {
  const cd = ULT_FX.cooldownMs / 1000;
  let left = hp;
  for (let t = 0; ; t += cd) {
    left -= ult;
    if (left <= dps * cd) return t + Math.max(0, left) / dps;
    left -= dps * cd;
  }
}

export function fight(
  st: DerivedStats,
  playerLv: number,
  zoneLv: number,
  enemy: { hp: number; atk: number; def: number },
  boss?: { hp: number; atk: number; def: number },
): FightResult {
  const g = levelGap(playerLv, zoneLv);
  const hit = avgHit(st, enemy.def, g.dealt);
  const taken = Math.max(1, computeDamage(enemy.atk, 1, st.def, false, 0.5) * g.taken);
  const out: FightResult = { hitsToKill: enemy.hp / hit, hitsToDie: st.maxHp / taken };
  if (boss) {
    const per = computeDamage(st.atk, g.dealt * critAvg(st), boss.def, false, 0.5);
    const dps = per * SWORD_MULT_PER_SEC * st.attackSpeed * BOSS_UPTIME;
    out.bossSec = bossSeconds(boss.hp, dps, ultUnlocked(playerLv) ? Math.min(per * ULT_FX.mult, boss.hp * ULT_FX.bossCap) : 0);
    out.bossHitPct = (computeDamage(boss.atk, 1, st.def, false, 0.5) * g.taken) / st.maxHp;
  }
  return out;
}

/** 초당 피해 · 버티는 힘 (규칙을 바꾸기 전과 견줄 때) */
export function gauge(st: DerivedStats): { dps: number; ehp: number } {
  return { dps: st.atk * critAvg(st) * st.attackSpeed, ehp: st.maxHp * (1 + st.def / 100) };
}

export { BASE_BY_ID };
