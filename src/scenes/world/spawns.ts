/**
 * 몬스터 배치: 지도 표시 자리, 보스, 강화 몬스터, 황금 슬라임, 보물 고블린
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { BAT, BIGWOLF, CHAMPION, CHIEF, DEEP_BODY, DRAGON, DRAKE, ELITE, ENEMY_AI, type EnemyStats, GOBLIN, GOLD_SLIME, GOLEM, HYDRA, KOBOLD, SKELETON, SLIME, SLINGER, SPIRIT, TILE, TOAD, TREASURE_GOB, WITCH, WOLF } from '../../config';
import { GATES, NPC_CHARS, SOLID, roomIndex } from '../../data/maps';
import { BigWolf } from '../../entities/BigWolf';
import { Dragon } from '../../entities/Dragon';
import { Enemy } from '../../entities/Enemy';
import { Bat, Goblin, GoblinHorn, GoblinLancer, GoldSlime, Slime, TreasureGoblin } from '../../entities/enemies/field';
import { Drake, Spirit } from '../../entities/enemies/volcano';
import { Kobold, Skeleton } from '../../entities/enemies/mine';
import { Slinger, Wolf } from '../../entities/enemies/forest';
import { Toad, Witch } from '../../entities/enemies/swamp';
import { GoblinChief } from '../../entities/GoblinChief';
import { Golem } from '../../entities/Golem';
import { Hydra } from '../../entities/Hydra';
import { build, run } from '../../state/game';
import { AWAKEN_LEVEL, type BossId, awakenScale, awakenedBoss, riftStage } from '../../systems/awaken';
import { bossRankLabel, bossRankReward, bossRankScale, rankOf } from '../../systems/bossRank';
import { type VariantId, VARIANTS } from '../../data/variants';
import { bossStats, openScale, zoneScale } from '../../systems/levels';
import { ui } from '../../ui/ui';
import { HunterTrick } from './hunter';
import { isCute } from '../cute';
import type { WorldScene } from '../WorldScene';
import { spawnPickup } from './loot';
import { addSolid } from './mapBuild';
import { BOSS_CHARS, FOE_CHARS, type NormalKind } from '../../data/foes';

/** 몬스터마다의 기본 수치 */
export const FOE_STATS: Record<NormalKind, EnemyStats> = { slime: SLIME.stats, goblin: GOBLIN.stats, bat: BAT.stats, wolf: WOLF.stats, slinger: SLINGER.stats, skeleton: SKELETON.stats, kobold: KOBOLD.stats, toad: TOAD.stats, witch: WITCH.stats, spirit: SPIRIT.stats, drake: DRAKE.stats };

export function spawnMarkers(world: WorldScene) {
  const m = world.map;
  for (let ty = 0; ty < m.rows.length; ty++) {
    for (let tx = 0; tx < m.rows[ty].length; tx++) {
      const ch = m.rows[ty][tx];
      if (m.exits[ch]) continue; // 출구 글자가 몬스터 글자와 겹쳐도(검은 숲의 y) 출구가 먼저
      if (world.practice && !BOSS_CHARS[ch]) continue; // 연습: 우두머리만
      const x = tx * TILE + TILE / 2;
      const y = ty * TILE + TILE * 0.7;
      if (FOE_CHARS[ch]) {
        if (!world.mapKinds.includes(FOE_CHARS[ch])) world.mapKinds.push(FOE_CHARS[ch]);
        const room = world.gates.size > 0 ? roomIndex(m, ty) : -1;
        const e = makeEnemy(world, FOE_CHARS[ch], x, y, true);
        e.room = room;
        if (room >= 0) world.roomAlive[room] = (world.roomAlive[room] ?? 0) + 1;
      } else if (ch === 'G') {
        makeElite(world, x, y);
      } else if (ch === '$') {
        const img = (world.lpc ? world.add.image(x, ty * TILE + TILE, isCute(world.map) ? 'cute-props' : 'lpc-forest', 'chest').setScale(isCute(world.map) ? 0.5 : 0.55) : world.add.image(x, ty * TILE + TILE, 'chest')).setOrigin(0.5, 1).setDepth(ty * TILE + TILE);
        addSolid(world, tx * TILE + 2, ty * TILE + 6, TILE - 4, TILE - 6);
        world.chests.push({ x, y: ty * TILE + 10, img, open: false });
      } else if (BOSS_CHARS[ch]) {
        spawnBoss(world, BOSS_CHARS[ch], x, y);
      } else if (NPC_CHARS[ch]) {
        if (NPC_CHARS[ch] === 'captain' && !run.save.flags.wolfDefeated) continue; // 늑대를 잡으면 요새에 온다
        world.addNpc(NPC_CHARS[ch], x, ty * TILE + TILE * 0.75);
        addSolid(world, tx * TILE + 3, ty * TILE + 4, TILE - 6, TILE - 4);
      }
    }
  }
}

/** 정예: 고블린은 따로, 다른 몬스터는 강화 몬스터처럼 (야영지 우두머리) */
export function makeElite(world: WorldScene, x: number, y: number, kind: NormalKind = 'goblin'): Enemy {
  if (kind !== 'goblin') {
    const e = makeEnemy(world, kind, x, y, false, { hp: ELITE.hp, atk: 1.25 });
    e.champion = '정예';
    e.size = 1.25;
    e.setScale(1.25);
    e.setBaseTint(0xff9a8a);
    e.setTitle(`정예 ${e.stats.name}`, '#ffb0a0');
    return e;
  }
  const base = scaled(world, GOBLIN.stats, { x, y });
  const st = { ...base, name: ELITE.name, hp: Math.round(base.hp * ELITE.hp), atk: Math.round(base.atk * ELITE.atk), def: base.def + ELITE.def };
  const e = new Goblin(world, x, y, world, st);
  e.elite = true;
  if (!isCute(world.map) || !e.dressAs('goblinelite')) e.setBaseTint(0xff9a8a); // 새 그림은 뿔 투구를 쓴 모습이 따로 있다
  e.setTitle(ELITE.name, '#ffb0a0');
  e.aggroRange = ENEMY_AI.dungeonAggroRange;
  world.enemies.add(e);
  return e;
}

/** 보스 만들기: 원래 모습 · 각성(엔딩 뒤 고른 단계) · 균열(층에 따라) */
export function spawnBoss(world: WorldScene, id: BossId, x: number, y: number) {
  const rift = !!world.map.rift;
  const { practice } = world;
  const lv = practice ? practice.lv : rift ? riftStage(world.map.depth!) : run.save.flags.dragonDefeated ? run.save.awaken[id].pick : 0;
  const rank = practice || rift || run.save.flags.dragonDefeated ? 0 : rankOf(run.save.bossRank, id); // 엔딩 뒤엔 각성이 대신한다
  const base = { chief: CHIEF.stats, bigwolf: BIGWOLF.stats, golem: GOLEM.stats, hydra: HYDRA.stats, dragon: DRAGON.stats }[id];
  const st = lv > 0 ? awakenedBoss(id, lv, rift ? '균열의' : '') : rankedBoss(bossStats(base, world.map.id), rank); // 보스 수치 = 1배 기준 × 지역 배율
  const Cls = { chief: GoblinChief, bigwolf: BigWolf, golem: Golem, hydra: Hydra, dragon: Dragon }[id];
  const boss = new Cls(world, x, y, world, st);
  boss.room = -1;
  boss.awaken = lv;
  boss.rank = rank;
  boss.rift = rift;
  boss.basePace = awakenScale(lv).pace;
  if (id === 'chief' && world.gates.has('3')) boss.aggroRange = practice ? 100 : 0; // 철창이 열리면 깨어난다
  if (practice) world.time.delayedCall(700, () => ui.toast(`연습: ${st.name}. 보상도 손실도 없음. 그만두려면 귀환 버튼`, 'info'));
  if (lv > 0) {
    boss.setBaseTint(0xd8b0ff);
    run.zoneLv = AWAKEN_LEVEL;
    run.elevated = true;
    const sc = awakenScale(lv);
    if (!practice) world.time.delayedCall(700, () =>
      ui.toast(rift ? `봉인의 균열! ${st.name} 출현! 쓰러뜨리면 창살 개방 (각성 ${lv}단계급)` : `${st.name} (각성 1단계 = 드래곤 급 · 지금 체력 ×${sc.hp.toFixed(1)} · 공격 ×${sc.atk.toFixed(1)}). 단계 변경은 촌장에게서`, 'warn'),
    );
  }
  world.boss = boss;
  world.enemies.add(boss);
}

/** 보스 수치: 다시 도전 단계만큼 세진다. 이름에 ★단계 */
export function rankedBoss(base: EnemyStats, rank: number): EnemyStats {
  const k = bossRankScale(rank);
  return { ...base, name: rank > 0 ? `${base.name} ${bossRankLabel(rank)}` : base.name, hp: Math.round(base.hp * k.hp), atk: Math.round(base.atk * k.atk) };
}

/** 보스 지도에 들어오면 지금 단계를 알려 준다 */
export function announceBossRank(world: WorldScene) {
  if (!world.boss) return;
  const rank = world.boss.rank;
  if (rank <= 0) return;
  const k = bossRankScale(rank);
  const rw = bossRankReward(rank);
  world.time.delayedCall(1800, () =>
    ui.toast(
      `다시 도전 ${bossRankLabel(rank)} · 체력 +${Math.round((k.hp - 1) * 100)}% · 공격 +${Math.round((k.atk - 1) * 100)}% · 보상 +${Math.round((rw.exp - 1) * 100)}%${rw.bonusItem === 3 ? ' · 전설 확정' : rw.bonusItem === 2 ? ' · 희귀 장비 덤' : ''}`,
      'warn',
      '#ffd27a',
    ),
  );
}

/** 지금 지도의 몬스터 배율 (지역 레벨 기준, systems/levels.ts) */
export function tierScale(world: WorldScene, at: { x: number; y: number } | undefined = world.player) {
  const m = world.map;
  // 넓은 지도는 서 있는 곳마다 레벨이 다르다
  if (m.open && at) return openScale(m.open.areaAt(at.x / TILE, at.y / TILE).level, m.id);
  return zoneScale(world.map.id, world.map.depth ?? 0);
}

export function scaled(world: WorldScene, base: EnemyStats, at?: { x: number; y: number }): EnemyStats {
  const sc = tierScale(world, at);
  return { ...base, hp: Math.round(base.hp * sc.hp), atk: Math.round(base.atk * sc.atk) };
}

/** 보통 몬스터. canChampion 이면 낮은 확률로 강화 몬스터가 된다 */
export function makeEnemy(world: WorldScene, kind: NormalKind, x: number, y: number, canChampion = false, boost?: { hp: number; atk: number }, variant?: VariantId): Enemy {
  // 새 그림에만 있는 모습(닭 · 돼지)은 예전 그림에서는 보통 몬스터로
  if (variant && VARIANTS[variant].look && !isCute(world.map)) variant = undefined;
  const body = world.map.depth || world.map.body ? DEEP_BODY[kind] : undefined;
  const base = FOE_STATS[kind];
  // 시련의 굴: 어느 지역 몬스터든 층에 맞는 몸집으로
  let st = scaled(world, body ? { ...base, hp: body.hp, atk: body.atk, def: Math.min(4, base.def) } : base, { x, y });
  const v = variant ? VARIANTS[variant] : null;
  if (v) st = { ...st, name: v.name, hp: Math.round(st.hp * v.hp), atk: Math.round(st.atk * v.atk), speed: Math.round(st.speed * v.speed), knockbackTaken: v.king ? 0.1 : st.knockbackTaken };
  if (boost) st = { ...st, hp: Math.round(st.hp * boost.hp), atk: Math.round(st.atk * boost.atk) };
  const trait = canChampion && !v && Math.random() < championChance(world) ? CHAMPION.traits[Math.floor(Math.random() * CHAMPION.traits.length)] : null;
  if (trait) {
    st = {
      ...st,
      name: `${trait.name} ${st.name}`,
      hp: Math.round(st.hp * trait.hp),
      atk: Math.round(st.atk * trait.atk),
      speed: Math.round(st.speed * trait.speed),
      knockbackTaken: st.knockbackTaken * 0.6,
    };
  }
  const Cls = { slime: Slime, goblin: Goblin, bat: Bat, wolf: Wolf, slinger: Slinger, skeleton: Skeleton, kobold: Kobold, toad: Toad, witch: Witch, spirit: Spirit, drake: Drake }[kind];
  const e = new (variant === 'lancer' ? GoblinLancer : variant === 'horn' ? GoblinHorn : Cls)(world, x, y, world, st);
  if (v && variant) {
    e.setVariant(variant, v);
    if (v.title) e.setTitle(v.name, v.title);
    if (v.hunter) e.trick = new HunterTrick(world, e, variant);
    if (v.king) e.champion = '왕'; // 전리품은 강화 몬스터처럼
  }
  if (world.map.floor === 'w') e.aggroRange = ENEMY_AI.dungeonAggroRange;
  if (trait) {
    e.champion = trait.name;
    e.setBaseTint(trait.tint);
    e.setTitle(st.name, '#ffd27a');
    e.size = 1.15;
    e.setScale(1.15);
  }
  world.enemies.add(e);
  return e;
}

export function championChance(world: WorldScene) {
  if (world.map.depth) return Math.min(0.25, 0.04 + 0.01 * world.map.depth);
  return CHAMPION.chanceByTier[world.map.tier] ?? 0;
}

/** 황금 슬라임: 지도에 들어올 때 낮은 확률로 어딘가에 나타난다 */
export function maybeGoldSlime(world: WorldScene) {
  const chance = GOLD_SLIME.chance[world.map.id] ?? 0;
  if (world.map.safe || world.practice || Math.random() >= chance) return;
  const m = world.map;
  const spots: { x: number; y: number }[] = [];
  for (let ty = 1; ty < m.rows.length - 1; ty++) {
    for (let tx = 1; tx < m.rows[0].length - 1; tx++) {
      const ch = m.rows[ty][tx];
      if (SOLID.has(ch) || m.exits[ch] || GATES.includes(ch)) continue;
      const x = tx * TILE + TILE / 2;
      const y = ty * TILE + TILE * 0.7;
      if (Phaser.Math.Distance.Between(x, y, world.player.x, world.player.y) > 140) spots.push({ x, y });
    }
  }
  if (!spots.length) return;
  const p = world.map.open ? world.freeSpotNear(world.player.x, world.player.y, 150, 240) : spots[Math.floor(Math.random() * spots.length)];
  if (!p) return;
  const st = scaled(world, GOLD_SLIME.stats);
  const g = new GoldSlime(world, p.x, p.y, world, st);
  g.onEscape = () => ui.toast('땅속으로 도망친 황금 슬라임…', 'warn');
  world.enemies.add(g);
  world.time.delayedCall(1200, () => {
    sfx('goldslime');
    ui.toast('✨ 어디선가 짤랑거리는 소리가… 황금 슬라임 출현!', 'item', '#ffd54a');
  });
}

/** 플레이어에게서 minDist 넘게 떨어진 빈 땅 하나 */
export function farSpot(world: WorldScene, minDist: number): { x: number; y: number } | null {
  const m = world.map;
  const spots: { x: number; y: number }[] = [];
  for (let ty = 1; ty < m.rows.length - 1; ty++) {
    for (let tx = 1; tx < m.rows[0].length - 1; tx++) {
      const ch = m.rows[ty][tx];
      if (SOLID.has(ch) || m.exits[ch] || GATES.includes(ch) || ch === '%' || ch === 'x' || ch === '*') continue;
      const x = tx * TILE + TILE / 2;
      const y = ty * TILE + TILE * 0.7;
      if (Phaser.Math.Distance.Between(x, y, world.player.x, world.player.y) > minDist) spots.push({ x, y });
    }
  }
  return spots.length ? spots[Math.floor(Math.random() * spots.length)] : null;
}

/** 보물 고블린: 지도에 들어올 때 낮은 확률로. 때릴 때마다 금화, 잡으면 큰 보상 */
export function maybeTreasureGoblin(world: WorldScene) {
  const chance = TREASURE_GOB.chance[world.map.id] ?? 0;
  if (world.map.safe || world.boss || Math.random() >= chance) return;
  const p = world.map.open ? world.freeSpotNear(world.player.x, world.player.y, 140, 240) : farSpot(world, 130);
  if (!p) return;
  const g = new TreasureGoblin(world, p.x, p.y, world, scaled(world, TREASURE_GOB.stats));
  let coinAt = 0;
  g.onStruck = () => {
    if (world.time.now < coinAt || !g.alive) return;
    coinAt = world.time.now + 160;
    const amount = Math.max(1, Math.round(TREASURE_GOB.coinPerHit * tierScale(world).gold * build().goldMult));
    spawnPickup(world, 'gold', g.x, g.y - 2, amount);
  };
  g.onEscape = () => ui.toast('금빛 문으로 사라진 보물 고블린…', 'warn');
  world.enemies.add(g);
  world.time.delayedCall(1400, () => {
    sfx('goldslime');
    ui.toast('💰 짤랑짤랑… 자루를 멘 보물 고블린 출현! 놓치기 전에 처치', 'item', '#ffd54a');
  });
}
