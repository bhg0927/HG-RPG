/**
 * 밸런스 측정 (순수 함수). 게임 안 공식을 그대로 써서
 * "이 레벨 · 이 장비로 이 지역에 가면 몇 대에 잡고, 몇 대 맞으면 쓰러지나"를 계산한다.
 * 실행: npm run balance  (scripts/balance-report.ts)
 *
 * 기준 플레이어: 모든 칸에 그 단계 장비 · 옵션과 보석은 평균값 · 스킬 포인트를 무난히 찍음 · 무기 숙련 조금.
 * 세트 · 전설 고유 효과 · 룬 · 용병 · 잔불 각인은 넣지 않는다 (있으면 그만큼 쉬워진다).
 */
import { ASPD_CAP, AXE, PLAYER, STAFF, type ComboStep } from '../config';
import { GEMS } from '../data/gems';
import { affixAverage, affixWeight, OWN_RARITY, SLOT_AFFIXES, slotPool, type WeaponType, BASE_BY_ID, ITEM_BASES, RARITIES, SLOTS, type Item, type Slot } from '../data/items';
import { socketCount } from './gems';
import { BLESS_FX, type BlessingId } from '../data/blessings';
import { BUFF_FX, BUFFS } from '../data/buffs';
import { POWER_FX, POWERS, type PowerId } from '../data/powers';
import { groupOf, RUNE_TYPES, type RuneType } from '../data/techs';
import { MAINS, type MainId } from '../data/mains';
import { EVO_MASTERY, evoDef, evosOf } from '../data/evos';
import { LEGEND_FX, RESO_FX, type ResoId } from '../data/runeBonds';
import { FIELD, mainRuneFx, ORBS, mainSlots, misfit, TINTS, type MainRuneFx, type Tint } from './mainRunes';
import { manaFlow, resumeMana } from './mana';
import { ULT_FX, ULT_LEVEL2, ULTS, ultUnlocked } from '../data/ult';
import type { SkillId, SkillRanks } from '../data/skills';
import { SKILL_BY_ID } from '../data/skills';
import { computeDamage } from './combat';
import { computeStats, type DerivedStats } from './progression';
import { pointsTotal, skillEffects, type SkillEffects } from './skills';
import { BURST, burstMult, type StateId } from './states';
import { levelGap } from './levels';
import { optWorth } from './growth';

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

/** 옵션 평균: 종류마다 뽑힐 가중치만큼 나눠 담는다 */
function averageAffixes(slot: Slot, tier: number, rarity: RefPlayer['rarity']): Item['affixes'] {
  const count = RARITIES[rarity].affixes;
  const own = SLOT_AFFIXES[slot].own;
  const stats = slotPool(slot);
  const total = stats.reduce((s, k) => s + affixWeight(k), 0);
  return [
    ...stats.map((stat) => ({ stat, value: (affixAverage(stat, tier) * count * affixWeight(stat)) / total })),
    ...(rarity >= OWN_RARITY ? own.map((stat) => ({ stat, value: affixAverage(stat, tier) / own.length })) : []),
  ];
}

/** 그 단계의 기준 장비 (도끼 · 지팡이 제외, 검 기준). 옵션과 보석은 평균값 */
export function refItem(slot: Slot, p: RefPlayer): Item | null {
  if (p.empty?.includes(slot)) return null;
  const pool = ITEM_BASES.filter((b) => b.slot === slot && !b.weapon && !b.sealed && !b.region && (p.bossGear || !b.bossOnly) && b.tier <= p.gearTier);
  if (!pool.length) return null;
  const base = pool.reduce((a, b) => (b.tier > a.tier || (b.tier === a.tier && b.bossOnly) ? b : a));
  const item: Item = { uid: `ref-${slot}`, base: base.id, rarity: p.rarity, tier: p.gearTier, affixes: averageAffixes(slot, p.gearTier, p.rarity), plus: p.plus };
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
/** 무기별 평타: 초당 공격력 배율 · 초당 횟수 (공격 속도 1배) */
const COMBO: Record<WeaponType, ComboStep[]> = { sword: PLAYER.combo, axe: AXE.combo, staff: STAFF.combo };
const perSec = (steps: { interval: number }[], total: number) => (total * 1000) / steps.reduce((s, c) => s + c.interval, 0);
const byWeapon = (f: (c: ComboStep[]) => number) => ({ sword: f(COMBO.sword), axe: f(COMBO.axe), staff: f(COMBO.staff) });
export const BASIC_MULT_PER_SEC: Record<WeaponType, number> = byWeapon((c) => perSec(c, c.reduce((s, x) => s + x.mult, 0)));
export const BASIC_PER_SEC: Record<WeaponType, number> = byWeapon((c) => perSec(c, c.length));

/** 주력 기술을 마나 걱정 없이 쓸 때, 한 적에게 주는 피해가 그 무기 평타의 몇 배인가 */
export function mainRatio(id: MainId): number {
  const d = MAINS[id];
  return perSec(d.beats, d.beats.reduce((s, b) => s + b.mult, 0)) / BASIC_MULT_PER_SEC[d.weapon];
}

/** 룬까지 낀 주력 기술의 피해가 룬 없을 때의 몇 배인가 (마나 무한, 무리 = 넷) */
export function runeRatio(id: MainId, fx: MainRuneFx, targets: 1 | 4): number {
  const d = MAINS[id];
  const mps = mainRatio(id) * BASIC_MULT_PER_SEC[d.weapon];
  // 닿는 적 수: 범위 · 갈래 · 관통으로 늘되 무리 크기를 넘지 않는다
  const reach = (n: number) => Math.min(targets, 1 + (n - 1) * fx.range ** 1.3 + (fx.count > 3 ? 1.6 : fx.count > 1 ? 1.2 : 0) + (fx.pierce ? 0.8 : 0) + (fx.bounce && id === 'chain' ? 1.5 * fx.bounce : 0));
  const base = Math.min(targets, d.cleave);
  const n = reach(base);
  const heavy = d.beats.filter((b) => b.heavy).reduce((s, b) => s + b.mult, 0) / d.beats.reduce((s, b) => s + b.mult, 0);
  let per = fx.dmg * n;
  if (fx.bounce && id !== 'chain' && targets > 1) per += fx.dmg * fx.bounce * Math.min(1, targets - n + 0.4);
  if (fx.after) per += fx.dmg * heavy * fx.after * Math.min(targets, 3);
  if (fx.field) per += fx.dmg * heavy * fx.field * FIELD.ticks * Math.min(targets, 3) * 0.85;
  if (fx.orbs) per += fx.dmg * heavy * fx.orbs * ORBS.count;
  // 싸우는 동안 쉬었다 치는 것은 셋에 하나쯤
  if (fx.charge) per *= 1 + heavy * fx.charge * 0.35;
  per *= fx.speed;
  // 늘 가장 먼 거리에서 때리지는 못한다
  if (fx.far) per *= 1 + fx.far * 0.8;
  if (fx.tint === 'shock') per *= 1 + fx.tintValue;
  if (fx.tint === 'ember' || fx.tint === 'bleed') per += (fx.tintValue / mps) * n;
  if (fx.tint === 'venom') per += per * (fx.tintValue / 0.8) * 0.8;
  const x = extraShare(id, fx, targets);
  return (per * (1 + x.reso + x.legend)) / base;
}

/**
 * 공명 · 전설 효과가 더하는 피해의 몫 (어림값). 마나에 듣는 것은 buildGain 이, 갈래 수는 reach 가 셈한다.
 * 피해가 아닌 것(느려짐 · 회복 · 막기)은 0
 */
export function extraShare(id: MainId, fx: MainRuneFx, targets: 1 | 4): { reso: number; legend: number } {
  const d = MAINS[id];
  const heavy = d.beats.filter((b) => b.heavy).reduce((s, b) => s + b.mult, 0) / d.beats.reduce((s, b) => s + b.mult, 0);
  const pack = targets > 1 ? 1 : 0;
  // 닿는 적이 늘어나는 몫: 이미 다 맞으면 0
  const n = Math.min(targets, 1 + (Math.min(targets, d.cleave) - 1) * fx.range ** 1.3);
  const wider = (k: number) => (Math.min(targets, 1 + (n - 1) * k ** 1.3) - n) / n;
  const reso: Partial<Record<ResoId, number>> = {
    wildfire: pack * heavy * fx.field * RESO_FX.wildfire.ticks * 0.8,
    // 터뜨리는 피해가 앞당겨지는 몫
    wick: heavy * 0.06,
    icicle: pack * heavy * RESO_FX.icicle.mult * 0.5,
    arc: pack * fx.bounce * RESO_FX.arc.mult * 0.15,
    thunder: heavy * fx.orbs * ORBS.count * RESO_FX.thunder.mult * (pack ? 1.5 : 1),
    miasma: pack * 0.04,
    bog: pack * 0.05,
  };
  const legend: Partial<Record<RuneType, number>> = {
    // 방어력 40쯤인 적 기준
    might: heavy * 0.12,
    focus: pack * wider(LEGEND_FX.focus.rim) * LEGEND_FX.focus.mult,
    mana: pack * heavy * wider(LEGEND_FX.mana.range) * 0.2,
    charge: heavy * fx.charge * 0.1,
    bounce: pack * fx.bounce * LEGEND_FX.bounce.mult * 0.2,
    after: pack * 0.03,
    ember: pack * 0.03,
    wide: heavy * wider(LEGEND_FX.wide.range),
  };
  return { reso: (fx.reso && reso[fx.reso]) ?? 0, legend: (fx.legend && legend[fx.legend]) ?? 0 };
}

/** 마나 · 룬까지 셈한 실제 배수: 평타만 칠 때(한 적)의 몇 배인가 */
export function buildGain(id: MainId, fx: MainRuneFx, st: DerivedStats, targets: 1 | 4): { uptime: number; gain: number } {
  const w = MAINS[id].weapon;
  const cost = fx.legend === 'haste' ? fx.cost * (1 - 1 / LEGEND_FX.haste.every) : fx.cost;
  const flow = manaFlow(id, st, st.attackSpeed, BASIC_PER_SEC[w], { speed: fx.speed, cost });
  let { uptime } = flow;
  // 마나가 바닥난 뒤 이어서 나가는 횟수 (피의 맹세 · 전설 절약)
  const more = (fx.reso === 'oath' ? RESO_FX.oath.casts * RESO_FX.oath.mult : 0) + (fx.legend === 'thrift' ? (MAINS[id].beats.length - 1) / 2 : 0);
  if (more > 0 && uptime < 1) {
    const resume = resumeMana(MAINS[id].cost * cost, st.maxMana);
    const on = resume / (flow.drain - flow.mainGain) + (more * MAINS[id].cost * cost) / flow.drain;
    uptime = on / (on + resume / flow.basicGain);
  }
  const main = mainRatio(id) * Math.min(targets, MAINS[id].cleave) * runeRatio(id, fx, targets);
  const evo = fx.evo ? evoDef(fx.evo).gain[targets > 1 ? 1 : 0] : 1;
  return { uptime, gain: uptime * main * evo + (1 - uptime) * (targets > 1 ? 1.5 : 1) };
}

/** 가득 찬 적 무리를 한꺼번에 터뜨렸을 때 상태 폭발 배율의 합 (세기 1) */
export function burstTotal(states: readonly StateId[], fx: SkillEffects, targets: 1 | 4): number {
  const near = targets - 1;
  const k = (1 + fx.burstPct) * fx.techMult;
  return states.reduce((sum, s) => sum + burstMult(s, 3, fx) + (s === 'burn' ? BURST.burnSplash * near * k : s === 'shock' ? BURST.shockArc * Math.min(near, BURST.spread) * k : 0), 0) * targets;
}

/** 버프가 켜져 있는 시간의 몫 */
export const buffUptime = (fx: SkillEffects) => (BUFFS.cry.ms + fx.buffMs) / (BUFFS.cry.cooldown - fx.buffCdMs);

/** 적 하나가 초마다 터지는 세기: 묵직한 한 방(4초에 한 번 + 다시 차는 1초)과 궁극기 */
export function burstsPerSec(fx: SkillEffects, ult = true): number {
  const up = buffUptime(fx);
  return (BURST.buffPower * up + BURST.heavyPower * (1 - up)) / (BURST.againMs / 1000 + 1) + (ult ? 1000 / (ULT_FX.cooldownMs - fx.ultCdMs) : 0);
}

/** 궁극기가 초마다 주는 배율 (한 적에게는 집중형, 무리에게는 화면 전체형) */
export function ultPerSec(level: number, fx: SkillEffects, targets: 1 | 4): number {
  if (!ultUnlocked(level)) return 0;
  const u = targets === 1 && level >= ULT_LEVEL2 ? ULTS.moonflash : ULTS.blades;
  return (u.mult * targets * (1 + fx.ultPct) * fx.techMult * 1000) / (ULT_FX.cooldownMs - fx.ultCdMs);
}

/** 전체 피해에서 궁극기 · 상태 폭발의 몫 (주력은 마나 걱정 없이, 전투 함성 포함) */
export function linkShare(id: MainId, level: number, st: DerivedStats, fx: SkillEffects, states: readonly StateId[], targets: 1 | 4): { share: number; total: number } {
  const d = MAINS[id];
  const main = mainRatio(id) * BASIC_MULT_PER_SEC[d.weapon] * Math.min(targets, d.cleave) * st.attackSpeed * (1 + fx.mainPct);
  const link = ultPerSec(level, fx, targets) + burstTotal(states, fx, targets) * burstsPerSec(fx, ultUnlocked(level));
  const buff = 1 + (BUFF_FX.cry.dmg + fx.buffDmg) * buffUptime(fx);
  return { share: link / (main + link), total: (main + link) * buff };
}

/** 마나까지 셈한 실제 배수: 마나가 있을 때는 주력, 없을 때는 평타 */
export function mainGain(id: MainId, st: DerivedStats): { uptime: number; gain: number } {
  const w = MAINS[id].weapon;
  const { uptime } = manaFlow(id, st, st.attackSpeed, BASIC_PER_SEC[w]);
  return { uptime, gain: uptime * mainRatio(id) + 1 - uptime };
}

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
export function critAvg(st: DerivedStats): number {
  return 1 + st.crit * (st.critDmg - 1);
}

function avgHit(st: DerivedStats, def: number, dealt: number): number {
  return computeDamage(st.atk, SWORD_AVG_MULT * dealt * critAvg(st), def, false, 0.5);
}

/** 보스 예상 시간: 궁극기는 준비될 때마다 (시작할 때 한 번, 그 뒤 대기시간마다) */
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
  bossRoom = false,
): FightResult {
  const g = levelGap(playerLv, zoneLv, bossRoom);
  const o = st.opt;
  const kept = 1 - o.guard / 100;
  const hit = avgHit(st, enemy.def, g.dealt * (1 + o.mainDmg / 100));
  const taken = Math.max(1, computeDamage(enemy.atk, 1, st.def, false, 0.5) * g.taken * kept);
  const out: FightResult = { hitsToKill: enemy.hp / hit, hitsToDie: st.maxHp / taken };
  if (boss) {
    const per = computeDamage(st.atk, g.dealt * critAvg(st), boss.def, false, 0.5);
    const dps = per * (1 + (o.mainDmg + o.bossDmg) / 100) * SWORD_MULT_PER_SEC * st.attackSpeed * BOSS_UPTIME;
    out.bossSec = bossSeconds(boss.hp, dps, ultUnlocked(playerLv) ? (playerLv >= ULT_LEVEL2 ? Math.min(per * ULTS.moonflash.mult * (1 + (o.ultDmg + o.bossDmg) / 100), boss.hp * ULTS.moonflash.cap) : Math.min(per * ULTS.blades.mult, boss.hp * ULTS.blades.cap)) : 0);
    out.bossHitPct = (computeDamage(boss.atk, 1, st.def, false, 0.5) * g.taken * kept) / st.maxHp;
  }
  return out;
}

/** 초당 피해 · 버티는 힘 (규칙을 바꾸기 전과 견줄 때) */
export function gauge(st: DerivedStats): { dps: number; ehp: number } {
  return { dps: st.atk * critAvg(st) * st.attackSpeed * optWorth(st.opt), ehp: (st.maxHp * (1 + st.def / 100)) / (1 - st.opt.guard / 100) };
}

export { BASE_BY_ID };

/**
 * 전설 효과를 켰을 때 초당 피해가 몇 배가 되나 (추정. 검 평타 · 천검난무 · 전투 함성 기준).
 * 싸우는 모습 가정: 4초마다 구르고, 6초마다 한 대 맞고, 무리(4마리)와 싸우면 3초마다 하나씩 쓰러뜨린다.
 * 배수진은 체력이 낮을 때만 켜지므로 danger 일 때만 센다.
 */
export function powerGain(st: DerivedStats, powers: Iterable<PowerId>, o: { targets: number; danger?: boolean }): number {
  const base = powerDps(st, new Set(), o);
  return powerDps(st, new Set(powers), o) / base;
}

/** 시련의 굴 축복을 켰을 때 초당 피해가 몇 배가 되나 (추정. 전설 효과를 낀 상태에서 견준다) */
export function blessGain(st: DerivedStats, picks: Iterable<BlessingId>, o: { targets: number; powers?: Iterable<PowerId> }): number {
  const powers = new Set(o.powers ?? []);
  return powerDps(st, powers, o, new Set(picks)) / powerDps(st, powers, o);
}

function powerDps(st: DerivedStats, has: ReadonlySet<PowerId>, o: { targets: number; danger?: boolean }, bl: ReadonlySet<BlessingId> = new Set()): number {
  const F = POWER_FX;
  const B = BLESS_FX;
  const n = o.targets;
  const crit = critAvg(st);
  const roll = 4;
  const comboSec = PLAYER.combo.reduce((s, c) => s + c.interval, 0) / 1000;
  let aspd = st.attackSpeed;
  if (has.has('frenzy') && n > 1) aspd += F.frenzy.aspd;
  if (has.has('laststand') && o.danger) aspd += F.laststand.aspd;
  if (has.has('afterglow')) aspd += (F.afterglow.aspd * F.afterglow.ms) / ULT_FX.cooldownMs;
  aspd = Math.min(aspd, ASPD_CAP.total);
  const finishers = aspd / comboSec;
  // 매 초 적 하나에게 들어가는 배율 (모든 항은 치명타 평균을 곱한다)
  const basic = comboMult * finishers;
  // 조건이 붙은 축복: 무리와 싸울 때 열기는 평균 6번 쌓이고, 첫 일격은 다섯 대 중 한 대
  const cond = (bl.has('heat') && n > 1 ? B.heat.per * 6 : 0) + (bl.has('opening') && n > 1 ? B.opening.dmg / 5 : 0);
  const heavyShare = PLAYER.combo.reduce((s, c) => s + (c.heavy ? c.mult : 0), 0) / comboMult;
  let hits = basic * (1 + cond + (bl.has('crusher') ? B.crusher.dmg * heavyShare : 0) + (bl.has('overload') ? B.overload.basic : 0));
  if (has.has('weakspot')) hits *= 1 + ((F.weakspot.mult * st.critDmg) / crit - 1) / F.weakspot.every;
  const ultCd = Math.max(ULT_FX.minMs, ULT_FX.cooldownMs * (1 - (bl.has('overload') ? B.overload.cd : 0)) - (has.has('resonant') && n >= F.resonant.targets ? F.resonant.refundMs : 0));
  let sum = hits + ((ULTS.blades.mult * 1000) / ultCd) * (1 + cond + (bl.has('overload') ? B.overload.tech : 0)) * (has.has('echo') ? 1 + F.echo.mult : 1);
  if (has.has('ambush')) sum += (SWORD_AVG_MULT * ((F.ambush.mult * st.critDmg) / crit - 1)) / roll;
  if (has.has('quake')) sum += F.quake.mult * finishers;
  if (has.has('magnet')) sum += F.magnet.mult * finishers;
  if (has.has('chain') && n > 1) sum += (F.chain.mult * st.crit * 3 * finishers * Math.min(F.chain.count, n - 1)) / n;
  if (has.has('thorns')) sum += F.thorns.mult / 6;
  if (has.has('corpseblast') && n > 1) sum += (F.corpseblast.mult * (n - 1)) / n / 3;
  if (bl.has('orbit')) sum += (B.orbit.mult * 1000) / B.orbit.everyMs;
  if (bl.has('storm')) sum += (B.storm.mult * Math.min(B.storm.count, n)) / n / roll;
  if (bl.has('meteor')) sum += (B.meteor.mult * 1000) / B.meteor.everyMs;
  // 전투 함성이 켜져 있는 시간만큼
  const cry = BUFFS.cry.ms / (BUFFS.cry.cooldown * (has.has('quickaux') ? 1 - F.quickaux.cdPct : 1));
  let out = sum * crit * (1 + BUFF_FX.cry.dmg * cry) * (1 + (bl.has('glass') ? B.glass.dmg : 0) + (bl.has('greed') ? B.greed.dmg : 0));
  // 지속 피해는 치명타가 없다
  if (has.has('ignite')) out += F.ignite.perSec;
  if (has.has('flametrail')) out += (F.flametrail.mult * F.flametrail.lifeMs) / F.flametrail.tickMs / 2 / roll;
  if (has.has('laststand') && o.danger) out *= F.laststand.dmg;
  if (has.has('execute')) out /= 1 - F.execute.below + F.execute.below / F.execute.mult;
  if (has.has('firstsnow')) out /= F.firstsnow.above + (1 - F.firstsnow.above) / F.firstsnow.mult;
  // 보스전 100초의 평균 (무리와 싸울 때는 쌓이지 않는다)
  if (has.has('longnight') && n === 1) out *= 1 + F.longnight.per * F.longnight.max * (1 - (F.longnight.everyMs * (F.longnight.max + 1)) / 2 / 100000);
  return out;
}

/** 부위마다 하나씩 골라 가장 센 조합 (slots 에 있는 부위만) */
export function bestPowers(st: DerivedStats, slots: readonly Slot[], o: { targets: number; danger?: boolean }): { powers: PowerId[]; gain: number } {
  let best: { powers: PowerId[]; gain: number } = { powers: [], gain: 1 };
  // 피해와 상관없는 효과(방어 · 이동)는 혼자 있어도, 다른 효과가 다 있어도 값이 그대로다. 부위마다 하나만 남겨 조합 수를 줄인다
  const every = POWERS.map((p) => p.id);
  const all = powerGain(st, every, o);
  const inert = (id: PowerId) => powerGain(st, [id], o) === 1 && powerGain(st, every.filter((p) => p !== id), o) === all;
  const pool = slots.map((slot) => {
    const list = POWERS.filter((p) => p.slot === slot).map((p) => p.id);
    const live = list.filter((id) => !inert(id));
    return live.length < list.length ? [...live, list.find((id) => !live.includes(id))!] : live;
  });
  const walk = (i: number, picked: PowerId[]) => {
    if (i === slots.length) {
      const gain = powerGain(st, picked, o);
      if (gain > best.gain) best = { powers: picked, gain };
      return;
    }
    for (const id of pool[i]) walk(i + 1, [...picked, id]);
  };
  walk(0, []);
  return best;
}

/** 그 레벨에서 흔히 낄 법한 주력 룬: 칸 수는 레벨대로, 등급은 30부터 2 · 60에 3 */
export function refRunes(id: MainId, level: number): MainRuneFx[] {
  const grade = level >= 60 ? 3 : level >= 30 ? 2 : 1;
  const n = mainSlots(level);
  // 숙련은 레벨의 1/3쯤으로 본다: 진화는 레벨 36 무렵
  const evos = Math.floor(level / 3) >= EVO_MASTERY && evosOf(id).length ? evosOf(id).map((e) => e.id) : [null];
  const fit = RUNE_TYPES.filter((t) => !misfit(t, id));
  const out: MainRuneFx[] = [];
  const walk = (from: number, picked: RuneType[]) => {
    if (picked.length === n) {
      if (picked.filter((t) => TINTS.includes(t)).length === (n > 0 ? 1 : 0)) for (const evo of evos) out.push(mainRuneFx(picked.map((t) => `${t}${grade}`), evo));
      return;
    }
    for (let i = from; i < fit.length; i++) if (!picked.some((t) => groupOf(t) === groupOf(fit[i]))) walk(i + 1, [...picked, fit[i]]);
  };
  walk(0, []);
  return out;
}

const TINT_STATE: Record<Tint, StateId> = { ember: 'burn', frost: 'chill', shock: 'shock', venom: 'poison', bleed: 'bleed' };

/** 룬 조합 하나의 화력: 주력 · 상태 폭발 · 궁극기를 다 더해 평타 초당 배율과 같은 단위로 */
export function comboPower(id: MainId, r: MainRuneFx, level: number, st: DerivedStats, targets: 1 | 4): number {
  const fx = skillEffects(refSkills(level));
  const basic = BASIC_MULT_PER_SEC[MAINS[id].weapon] * st.attackSpeed;
  return basic * buildGain(id, r, st, targets).gain + ultPerSec(level, fx, targets) + (r.tint ? burstTotal([TINT_STATE[r.tint]], fx, targets) * burstsPerSec(fx, ultUnlocked(level)) : 0);
}

/**
 * 주력 · 룬 · 상태 · 궁극기를 다 쓰면 평타만 칠 때의 몇 배로 때리나.
 * 룬 조합의 가운데 값, 마나까지 셈한다. 몬스터 체력을 정하는 근거.
 */
export function modernGain(id: MainId, level: number, st: DerivedStats, targets: 1 | 4): number {
  const basic = BASIC_MULT_PER_SEC[MAINS[id].weapon] * st.attackSpeed;
  // 평타는 앞쪽 부채꼴이라 무리에게 1.5명쯤 닿는다
  const old = basic * (targets > 1 ? 1.5 : 1);
  const all = refRunes(id, level)
    .map((r) => comboPower(id, r, level, st, targets) / old)
    .sort((a, b) => a - b);
  return all[all.length >> 1];
}
