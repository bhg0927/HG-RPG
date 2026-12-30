/**
 * 밸런스 표 출력: npm run balance
 * 지역마다 "권장 레벨로 막 들어갔을 때"와 "3레벨 더 올리고 지역 장비를 맞췄을 때"를 비교한다.
 */
import { BIGWOLF, CHIEF, DRAGON, GOLEM, HYDRA, SLIME, GOBLIN, BAT, WOLF, SLINGER, SKELETON, KOBOLD, TOAD, WITCH, SPIRIT, DRAKE, type EnemyStats } from '../src/config';
import { BLESSINGS } from '../src/data/blessings';
import { seededRng } from '../src/systems/loot';
import { bestPowers, blessGain, buildGain, fight, gauge, mainGain, mainRatio, modernGain, powerGain, refStats, linkShare, type RefPlayer } from '../src/systems/balance';
import { bossStats, isBossRoom, zoneScale, ZONE_LEVEL, type ZoneId } from '../src/systems/levels';
import { AWAKEN_LEVEL, awakenedBoss, BOSSES, isRift, riftStage } from '../src/systems/awaken';
import { type Slot, SLOTS } from '../src/data/items';
import { MAINS } from '../src/data/mains';
import { RUNE_TYPES, RUNES } from '../src/data/techs';
import { mainRuneFx, misfit, NO_RUNES, withRune } from '../src/systems/mainRunes';
import { parseRune } from '../src/systems/techs';
import { MANA } from '../src/systems/mana';
import { computeStats } from '../src/systems/progression';
import { POWER_BY_ID } from '../src/data/powers';
import type { SkillRanks } from '../src/data/skills';
import { skillEffects } from '../src/systems/skills';
import { STATE_IDS, STATES, type StateId } from '../src/systems/states';
import { deepLevel, hpPush } from '../src/systems/levels';

interface Row { zone: ZoneId; name: string; mobs: EnemyStats[]; gear: number; prevGear: number; boss?: EnemyStats }
const ROWS: Row[] = [
  { zone: 'field', name: '변경 초원', mobs: [SLIME.stats, GOBLIN.stats], gear: 1, prevGear: 0 },
  { zone: 'dungeon', name: '초소 지하 · 족장', mobs: [GOBLIN.stats, BAT.stats], gear: 2, prevGear: 1, boss: CHIEF.stats },
  { zone: 'forest', name: '검은 숲', mobs: [WOLF.stats, SLINGER.stats], gear: 4, prevGear: 3 },
  { zone: 'den', name: '늑대 굴 · 거대 늑대', mobs: [WOLF.stats], gear: 5, prevGear: 4, boss: BIGWOLF.stats },
  { zone: 'mine', name: '버려진 광산', mobs: [SKELETON.stats, KOBOLD.stats], gear: 6, prevGear: 5 },
  { zone: 'quarry', name: '채굴장 · 골렘', mobs: [SKELETON.stats, KOBOLD.stats], gear: 6, prevGear: 5, boss: GOLEM.stats },
  { zone: 'swamp', name: '안개 늪', mobs: [TOAD.stats, WITCH.stats], gear: 7, prevGear: 6 },
  { zone: 'lair', name: '히드라 둥지', mobs: [TOAD.stats], gear: 7, prevGear: 6, boss: HYDRA.stats },
  { zone: 'volcano', name: '잿불 화산', mobs: [SPIRIT.stats, DRAKE.stats], gear: 8, prevGear: 7 },
  { zone: 'peak', name: '용의 둥지 · 드래곤', mobs: [DRAKE.stats], gear: 8, prevGear: 7, boss: DRAGON.stats },
];

const f1 = (n: number | undefined) => (n === undefined ? '-' : n.toFixed(1));
const pct = (n: number | undefined) => (n === undefined ? '-' : `${Math.round(n * 100)}%`);

function avgMob(r: Row, lv: number) {
  const sc = zoneScale(r.zone);
  const n = r.mobs.length;
  return {
    hp: r.mobs.reduce((s, m) => s + m.hp, 0) / n * sc.hp,
    atk: r.mobs.reduce((s, m) => s + m.atk, 0) / n * sc.atk,
    def: r.mobs.reduce((s, m) => s + m.def, 0) / n,
  };
}

const lines: string[] = [];
lines.push('| 지역 | 지역Lv | 상황 | 내 Lv | 공격 | 체력 | 몹 처치 타수 | 몹에게 버티는 타수 | 보스 시간(초) | 보스 한 방 |');
lines.push('|---|---|---|---|---|---|---|---|---|---|');
for (const r of ROWS) {
  const zl = ZONE_LEVEL[r.zone];
  const mob = avgMob(r, zl);
  const need: string[] = [];
  const boss = r.boss ? bossStats(r.boss, r.zone) : undefined;
  const cases = [
    { label: '막 진입', lv: zl, gear: r.prevGear, rarity: 1 as const, plus: 2, gem: 0 },
    { label: '+3Lv·지역 장비', lv: zl + 3, gear: r.gear, rarity: 2 as const, plus: 4, gem: r.gear >= 7 ? 3 : r.gear >= 4 ? 2 : 1 },
    { label: '−3Lv 무리', lv: zl - 3, gear: r.prevGear, rarity: 1 as const, plus: 2, gem: 0 },
  ];
  for (const c of cases) {
    const st = refStats({ level: Math.max(1, c.lv), gearTier: c.gear, rarity: c.rarity, plus: c.plus, gem: c.gem, masteryLv: Math.floor(c.lv / 3), codexAtkPct: Math.min(14, c.lv / 3) * 0.005 });
    const res = fight(st, c.lv, zl, mob, boss, isBossRoom(r.zone));
    if (boss && c.label === '막 진입' && process.env.NEED) {
      const tgt = { dungeon: [60, 0.15], den: [90, 0.2], quarry: [100, 0.22], lair: [110, 0.25], peak: [120, 0.3] }[r.zone as 'den']!;
      const zs = zoneScale(r.zone);
      const hpBase = (r.boss!.hp * tgt[0]) / res.bossSec! / zs.hp;
      const atkBase = (r.boss!.atk * tgt[1]) / res.bossHitPct! / zs.atk;
      need.push(`  → ${r.boss!.name}: 기본 체력 ${Math.round(hpBase * zs.hp / zs.hp)} (지역 배율 후 ${Math.round(hpBase * zs.hp)}), 기본 공격 ${atkBase.toFixed(1)}`);
    }
    lines.push(`| ${r.name} | ${zl} | ${c.label} | ${c.lv} | ${st.atk} | ${st.maxHp} | ${f1(res.hitsToKill)} | ${f1(res.hitsToDie)} | ${boss ? Math.round(res.bossSec!) : '-'} | ${pct(res.bossHitPct)} |`);
  }
  if (need.length) lines.push(...need);
}
// 엔드게임: 60레벨 · 최종 장비
const END: RefPlayer = { level: 60, gearTier: 8, rarity: 3, plus: 8, masteryLv: 30, codexAtkPct: 0.07, gem: 4, bossGear: true };
const MAXED: RefPlayer = { ...END, plus: 10, gem: 5, masteryLv: 50 };
const endSt = refStats(END);
const maxSt = refStats(MAXED);
for (const [name, st] of [['전설 +8 · 4등급 보석', endSt], ['전설 +10 · 5등급 보석', maxSt]] as const) {
  const g = gauge(st);
  lines.push('', `Lv60 ${name}: 공격 ${st.atk} · 체력 ${st.maxHp} · 방어 ${Math.round(st.def)} · 치명타 ${pct(st.crit)} · 공속 ${pct(st.attackSpeed)} → 초당 피해 ${Math.round(g.dps)} · 버티는 힘 ${Math.round(g.ehp)}`);
}
const mob44 = avgMob(ROWS[ROWS.length - 1], 44);
lines.push('', `| 각성 보스 (Lv60 · 공격 ${endSt.atk} · 체력 ${endSt.maxHp}) | ${BOSSES.map((b) => b.short).join(' | ')} |`, `|---|${BOSSES.map(() => '---').join('|')}|`);
for (const aw of [1, 3, 5, 8, 12]) {
  lines.push(`| 각성 ${aw}단계: 시간(초) / 한 방 | ${BOSSES.map((b) => {
    const r = fight(endSt, 60, ZONE_LEVEL.peak, mob44, awakenedBoss(b.id, aw));
    return `${Math.round(r.bossSec!)} / ${pct(r.bossHitPct)}`;
  }).join(' | ')} |`);
}
lines.push('', '| 시련의 굴 | 몹 Lv | 몹 처치 타수 | 버티는 타수 | 경험치/타 | 균열 |', '|---|---|---|---|---|---|');
for (const d of [20, 25, 28, 30, 35, 40, 45, 50, 60]) {
  const z = zoneScale('deep', d);
  const m = { hp: ((GOBLIN.stats.hp + BAT.stats.hp) / 2) * z.hp, atk: ((GOBLIN.stats.atk + BAT.stats.atk) / 2) * z.atk, def: 2 };
  const r = fight(endSt, 60, deepLevel(d), m);
  lines.push(`| ${d}층 | ${z.level} | ${f1(r.hitsToKill)} | ${f1(r.hitsToDie)} | ${f1(z.exp / r.hitsToKill)} | ${isRift(d) ? `각성 ${riftStage(d)}단계급` : '-'} |`);
}
// 긴 겨울 뒤: 80레벨 · 9단계 장비로 같은 굴과 각성을
const END80 = refStats({ ...END, level: 80, gearTier: 9 });
lines.push('', `Lv80 9단계 전설 +8: 공격 ${END80.atk} · 체력 ${END80.maxHp}`, '', '| 시련의 굴 (Lv80) | 몹 Lv | 몹 처치 타수 | 버티는 타수 |', '|---|---|---|---|');
for (const d of [20, 30, 40, 50, 60, 70, 80]) {
  const z = zoneScale('deep', d);
  const r = fight(END80, 80, deepLevel(d), { hp: ((GOBLIN.stats.hp + BAT.stats.hp) / 2) * z.hp, atk: ((GOBLIN.stats.atk + BAT.stats.atk) / 2) * z.atk, def: 2 });
  lines.push(`| ${d}층 | ${z.level} | ${f1(r.hitsToKill)} | ${f1(r.hitsToDie)} |`);
}
lines.push('', '| 각성 보스 (Lv80) 시간(초) / 한 방 | ' + BOSSES.map((b) => b.short).join(' | ') + ' |', `|---|${BOSSES.map(() => '---').join('|')}|`);
for (const aw of [1, 8, 12, 16, 20]) lines.push(`| ${aw}단계 | ${BOSSES.map((b) => { const r = fight(END80, 80, AWAKEN_LEVEL, mob44, awakenedBoss(b.id, aw)); return `${Math.round(r.bossSec!)} / ${pct(r.bossHitPct)}`; }).join(' | ')} |`);
const OLD: Slot[] = ['weapon', 'armor', 'accessory'];
lines.push('', '| 전설 효과 최고 조합 (초당 피해 추정) | 예전 세 칸 | 일곱 칸 | 일곱 칸 조합 |', '|---|---|---|---|');
for (const [name, o] of [['보스 하나', { targets: 1 }], ['무리 넷', { targets: 4 }], ['보스 하나 · 체력 35% 이하(배수진)', { targets: 1, danger: true }]] as const) {
  const all = bestPowers(maxSt, SLOTS, o);
  lines.push(`| ${name} | ×${bestPowers(maxSt, OLD, o).gain.toFixed(2)} | ×${all.gain.toFixed(2)} | ${all.powers.filter((p) => powerGain(maxSt, [p], o) > 1.001).map((p) => POWER_BY_ID[p].name).join(' · ')} |`);
}
const legend = bestPowers(maxSt, SLOTS, { targets: 4 }).powers;
lines.push('', '| 시련의 굴 축복 | 초당 피해 (무리 넷, 전설 효과를 낀 상태에서) |', '|---|---|');
for (const b of BLESSINGS) lines.push(`| ${b.name} | ×${blessGain(maxSt, [b.id], { targets: 4, powers: legend }).toFixed(2)} |`);
const sample = (n: number) => {
  const rng = seededRng(7);
  const g = Array.from({ length: 3000 }, () => blessGain(maxSt, BLESSINGS.map((b) => ({ id: b.id, k: rng() })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.id), { targets: 4, powers: legend })).sort((a, b) => a - b);
  return `평균 ×${(g.reduce((a, b) => a + b, 0) / g.length).toFixed(2)} · 최고 ×${g[g.length - 1].toFixed(2)}`;
};
lines.push(`| 아무거나 3개 | ${sample(3)} |`, `| 아무거나 8개 | ${sample(8)} |`);
// 주력 기술: 마나 장비에 따라 얼마나 오래 쓰고, 평타만 칠 때보다 한 적 · 무리에게 얼마나 센가
const manaGear = [
  ['마나 장비 없음 (Lv20)', { ...computeStats(20, []), attackSpeed: 1 }],
  ['반지 + 옵션 1개', { ...computeStats(20, []), attackSpeed: 1, manaRegen: MANA.regen + 2, manaHit: 1 }],
  ['Lv60 옵션 3~4개', { ...computeStats(60, []), attackSpeed: 1.3, manaRegen: MANA.regen + 5, manaHit: 3 }],
  ['Lv60 마나에 몰아 줌', { ...computeStats(60, []), attackSpeed: 1.3, manaRegen: MANA.regen + 8, manaHit: 5 }],
] as const;
lines.push('', `| 주력 기술 (쓰는 비율 / 한 적 피해) | 마나 무한일 때 | ${manaGear.map(([n]) => n).join(' | ')} |`, `|---|---|${manaGear.map(() => '---').join('|')}|`);
for (const d of Object.values(MAINS)) {
  lines.push(`| ${d.name} | ×${mainRatio(d.id).toFixed(2)} (무리 넷 ×${(mainRatio(d.id) * d.cleave).toFixed(1)}) | ${manaGear.map(([, st]) => { const g = mainGain(d.id, st); return `${pct(g.uptime)} / ×${g.gain.toFixed(2)}`; }).join(' | ')} |`);
}
// 주력 룬: 셋을 끼웠을 때 가장 센 · 가운데 조합 (룬 없을 때 대비)
const rich = { ...computeStats(60, []), attackSpeed: 1.3, manaRegen: MANA.regen + 8, manaHit: 5 };
const lean = { ...computeStats(20, []), attackSpeed: 1, manaRegen: MANA.regen + 2, manaHit: 1 };
lines.push('', '| 주력 룬 3개 (룬 없을 때 대비) | 1등급 · 한 적 | 1등급 · 무리 넷 | 3등급 · 한 적 | 3등급 · 무리 넷 |', '|---|---|---|---|---|');
for (const d of Object.values(MAINS)) {
  const fit = RUNE_TYPES.filter((t) => !misfit(t, d.id));
  const cell = (st: typeof rich, g: number, n: 1 | 4) => {
    const base = buildGain(d.id, NO_RUNES, st, n).gain;
    const all: { r: number; k: (string | null)[] }[] = [];
    for (let a = 0; a < fit.length; a++) for (let b = a + 1; b < fit.length; b++) for (let c = b + 1; c < fit.length; c++) {
      const k = [fit[a], fit[b], fit[c]].reduce<(string | null)[]>((s, t) => withRune(s, d.id, `${t}${g}`) ?? s, [null, null, null]);
      if (!k.includes(null)) all.push({ r: buildGain(d.id, mainRuneFx(k), st, n).gain / base, k });
    }
    all.sort((x, y) => y.r - x.r);
    return `최고 ×${all[0].r.toFixed(2)} (${all[0].k.map((k) => RUNES[parseRune(k)!.type].name.replace('의 룬', '')).join('·')}) · 가운데 ×${all[all.length >> 1].r.toFixed(2)}`;
  };
  lines.push(`| ${d.name} | ${cell(lean, 1, 1)} | ${cell(lean, 1, 4)} | ${cell(rich, 3, 1)} | ${cell(rich, 3, 4)} |`);
}
const TREES: [string, SkillRanks][] = [
  ['특성 없음', {}],
  ['버프 · 궁극 특성', { spin_power: 5, spin_fast: 4, burst: 5 }],
  ['주력 특성 + 한 우물', { focus: 5, ks_devotion: 1 }],
];
lines.push('', `| 칼바람: 궁극기 · 상태 폭발의 몫, Lv30 (한 적 / 무리 넷) | 상태 없음 | ${STATE_IDS.map((k) => STATES[k].name).join(' | ')} |`, `|---|---|${STATE_IDS.map(() => '---').join('|')}|`);
for (const [name, ranks] of TREES) {
  const cell = (s: readonly StateId[]) => ([1, 4] as const).map((n) => pct(linkShare('wave', 30, lean, skillEffects(ranks), s, n).share)).join(' / ');
  lines.push(`| ${name} | ${cell([])} | ${STATE_IDS.map((k) => cell([k])).join(' | ')} |`);
}
lines.push('', '| 화력 (평타만 칠 때의 몇 배, 주력 9종 낮은 값 / 가운데 / 높은 값) | 한 적 | 무리 넷 | 몬스터 체력 보정 | 보스 체력 보정 |', '|---|---|---|---|---|');
for (const [lv, gear] of [[3, 0], [7, 1], [12, 3], [20, 5], [29, 6], [39, 7], [44, 7], [60, 8]] as const) {
  const st = lv === 60 ? endSt : refStats({ level: lv, gearTier: gear, rarity: 1, plus: 2, gem: 0, masteryLv: Math.floor(lv / 3), codexAtkPct: 0.03 });
  const cell = (n: 1 | 4) => { const a = Object.values(MAINS).filter((d) => d.mastery).map((d) => modernGain(d.id, lv, st, n)).sort((x, y) => x - y); return `×${a[0].toFixed(2)} / ${a[4].toFixed(2)} / ${a[8].toFixed(2)}`; };
  lines.push(`| Lv${lv} | ${cell(1)} | ${cell(4)} | ×${hpPush(lv).toFixed(2)} | ×${hpPush(lv, true).toFixed(2)} |`);
}
console.log(lines.join('\n'));
