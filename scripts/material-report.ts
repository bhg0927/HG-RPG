/**
 * 재료가 얼마나 모이는지 재기: npm run materials
 * 지역에 실제로 놓인 몬스터를 골라 잡으며 다음 지역 레벨까지 올릴 때 모이는 골드 · 재료를 잰다 (재건 값을 정하는 근거).
 * 보스는 한 번씩만 넣고, 상자 · 의뢰 · 거인 · 밤 보너스는 뺐다 → 실제로는 이보다 더 모인다.
 */
import { DROPS, type DropKind } from '../src/config';
import { MATERIAL_IDS, MATERIALS, type MaterialId } from '../src/data/crafting';
import type { OpenSpawn } from '../src/data/openKit';
import { MAPS, type FixedMapId } from '../src/data/maps';
import { REBUILD_COST, STAGES } from '../src/data/rebuild';
import { VARIANTS } from '../src/data/variants';
import { levelGap, openScale, rewardScale, ZONE_LEVEL } from '../src/systems/levels';
import { rollDrop, seededRng } from '../src/systems/loot';
import { addExp } from '../src/systems/progression';

interface Leg { map: FixedMapId; to: number; boss: DropKind; bossLv: number }
const LEGS: Leg[] = [
  { map: 'field', to: ZONE_LEVEL.forest, boss: 'chief', bossLv: ZONE_LEVEL.dungeon },
  { map: 'forest', to: ZONE_LEVEL.mine, boss: 'bigwolf', bossLv: ZONE_LEVEL.den },
  { map: 'mine', to: ZONE_LEVEL.swamp, boss: 'golem', bossLv: ZONE_LEVEL.quarry },
  { map: 'swamp', to: ZONE_LEVEL.volcano, boss: 'hydra', bossLv: ZONE_LEVEL.lair },
  { map: 'volcano', to: ZONE_LEVEL.peak + 5, boss: 'dragon', bossLv: ZONE_LEVEL.peak }, // 다음 지역이 없으므로 앞 지역들처럼 보스보다 다섯 레벨 위까지
];
const RUNS = 300;
type Bag = Record<string, number>;

/** 한 지역에서 다음 지역 레벨까지. 내 레벨에 맞는 구역의 몬스터를 고른다 */
function play(leg: Leg, from: number, rng: () => number): Bag {
  const open = MAPS[leg.map].open!;
  const got: Bag = { gold: 0, kills: 0 };
  let me = { level: from, exp: 0 };
  let bossDone = false;
  const lvOf = (s: OpenSpawn) => open.areaAt(s.x, s.y).level;
  const take = (kind: DropKind, exp: number, gold: number, lv: number) => {
    const d = rollDrop(DROPS[kind], 1, rng);
    got.gold += Math.round(d.gold * gold);
    for (const m of MATERIAL_IDS) if (d.materials[m]) got[m] = (got[m] ?? 0) + d.materials[m]!;
    me = addExp(me.level, me.exp, Math.round(d.exp * exp * levelGap(me.level, lv).exp));
    got.kills++;
  };
  while (me.level < leg.to) {
    if (!bossDone && me.level >= leg.bossLv) {
      bossDone = true;
      const r = rewardScale(leg.bossLv);
      take(leg.boss, r.exp, 1, leg.bossLv); // 골드는 줄여서 어림 (보스 골드는 배율 없음)
      continue;
    }
    const near = Math.min(...open.spawns.map((s) => Math.abs(lvOf(s) - me.level)));
    const pool = open.spawns.filter((s) => Math.abs(lvOf(s) - me.level) <= near + 1 && !(s.variant && VARIANTS[s.variant].king));
    const s = pool[Math.floor(rng() * pool.length)];
    const sc = openScale(lvOf(s), leg.map);
    const k = s.variant ? VARIANTS[s.variant].reward : 1;
    // 다음 지역 레벨까지 여기에 머무는 것으로 본다. 정예는 고블린만 정예 표를 쓴다
    take(s.elite && s.kind === 'goblin' ? 'elite' : s.kind, sc.exp * k, k, lvOf(s));
  }
  return got;
}

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const low = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.1)];
const show = (runs: Bag[], k: string) => {
  const v = runs.map((r) => r[k] ?? 0);
  return avg(v) < 0.5 ? '-' : `${Math.round(avg(v))} (${low(v)})`;
};
const rng = seededRng(9);
const legs = LEGS.map((leg, i) => {
  const from = i ? LEGS[i - 1].to : 1;
  return { leg, from, runs: Array.from({ length: RUNS }, () => play(leg, from, rng)) };
});
const sum = (a: Bag, b: Bag): Bag => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, (a[k] ?? 0) + (b[k] ?? 0)]));
const spans = [
  { name: '1단계 구간 (초원 + 숲)', runs: legs[0].runs.map((r, i) => sum(r, legs[1].runs[i])) },
  { name: '2단계 구간 (광산 + 늪)', runs: legs[2].runs.map((r, i) => sum(r, legs[3].runs[i])) },
  { name: '3단계 구간 (화산)', runs: legs[4].runs },
];
const cols: MaterialId[] = ['jelly', 'fang', 'pelt', 'bone', 'venom', 'scale', 'ore'];
const out = [`평균 (운 나쁜 열에 하나), ${RUNS}번`, '', `| 구간 | 잡은 수 | ${cols.map((m) => MATERIALS[m].name).join(' | ')} |`, `|---|---|${cols.map(() => '---').join('|')}|`];
for (const l of [...legs.map((x) => ({ name: `${MAPS[x.leg.map].name} Lv${x.from}→${x.leg.to}`, runs: x.runs })), ...spans]) out.push(`| ${l.name} | ${show(l.runs, 'kills')} | ${cols.map((m) => show(l.runs, m)).join(' | ')} |`);
out.push('', '| 재건 여섯 채에 드는 재료 | 드는 개수 | 그 구간에 모이는 평균 | 비율 | 운이 나쁠 때 비율 |', '|---|---|---|---|---|');
for (const st of STAGES) {
  const need: Bag = {};
  for (const c of Object.values(REBUILD_COST)) for (const [m, n] of Object.entries(c[st - 1] ?? {})) need[m] = (need[m] ?? 0) + (n ?? 0);
  for (const [m, n] of Object.entries(need)) {
    const v = spans[st - 1].runs.map((r) => r[m] ?? 0);
    out.push(`| ${st}단계 ${MATERIALS[m as MaterialId].name} | ${n} | ${Math.round(avg(v))} | ${Math.round((n / avg(v)) * 100)}% | ${Math.round((n / low(v)) * 100)}% |`);
  }
}
console.log(out.join('\n'));
