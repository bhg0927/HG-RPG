/**
 * 전리품: 떨어뜨리기, 줍기, 전설 연출
 */
import Phaser from 'phaser';
import { NIGHT_BONUS, nightHere } from '../../systems/daytime';
import { sfx } from '../../audio/sfx';
import { DROPS } from '../../config';
import { MATERIALS, MATERIAL_IDS, type MaterialId } from '../../data/crafting';
import { BASE_BY_ID, type Item, RARITIES } from '../../data/items';
import { POWER_BY_ID } from '../../data/powers';
import { SET_BY_ID, SET_OF_BASE, type SetId } from '../../data/sets';
import { vibrate } from '../../input/controls';
import { INVENTORY_MAX, POTION_MAX, addItem, build, persist, run, weaponType } from '../../state/game';
import { addMaterials } from '../../systems/crafting';
import { gemColor, gemName } from '../../systems/gems';
import { itemName } from '../../systems/items';
import { mealDrop } from '../../systems/rebuild';
import { type Drop, PITY_MAX, makeItem, rollDrop } from '../../systems/loot';
import { REGIONAL, type RegionalSource, regionalFound, regionTag, rollRegional } from '../../systems/regional';
import { LOOT_ORDER, itemFrame } from '../../ui/icons';
import { ui } from '../../ui/ui';
import type { Pickup, WorldScene } from '../WorldScene';
import { tierScale } from './spawns';

export function spawnPickup(world: WorldScene, kind: Pickup['kind'], x: number, y: number, amount: number, item?: Item, mat?: MaterialId, gem?: string) {
  const key = kind === 'gold' ? 'coin' : kind === 'potion' ? 'potion' : kind === 'mat' ? `mat-${mat}` : kind === 'gem' ? 'gem' : 'bag';
  // 새 그림이 있으면 화면 아이콘과 같은 그림으로 (못 불러왔으면 예전 그림 + 색 입히기)
  const art = world.textures.exists('items') && world.textures.exists('loot');
  const img = art
    ? item
      ? world.add.image(x, y, 'items', itemFrame(item.base)).setScale(0.5)
      : world.add.image(x, y, 'loot', LOOT_ORDER.indexOf(gem ?? mat ?? (kind === 'potion' ? 'potion' : 'coin'))).setScale(kind === 'gold' ? 0.3 : 0.4)
    : world.add.image(x, y, key);
  img.setDepth(y);
  let glow: Phaser.GameObjects.Image | undefined;
  if (gem) {
    const color = Phaser.Display.Color.HexStringToColor(gemColor(gem)).color;
    if (!art) img.setTint(color);
    glow = world.add.image(x, y, 'glow').setTint(color).setAlpha(0.6).setScale(0.6).setDepth(y - 0.1).setBlendMode(Phaser.BlendModes.ADD);
    world.tweens.add({ targets: glow, alpha: 0.2, yoyo: true, repeat: -1, duration: 500 });
  }
  if (item) {
    const color = Phaser.Display.Color.HexStringToColor(RARITIES[item.rarity].color).color;
    if (!art) img.setTint(color);
    if (item.rarity >= 1) {
      glow = world.add.image(x, y, 'glow').setTint(color).setAlpha(0.7).setDepth(y - 0.1).setBlendMode(Phaser.BlendModes.ADD);
      world.tweens.add({ targets: glow, alpha: 0.3, yoyo: true, repeat: -1, duration: 600 });
    }
  }
  const ang = Math.random() * Math.PI * 2;
  const dist = 6 + Math.random() * 12;
  const tx = x + Math.cos(ang) * dist;
  const ty = y + Math.sin(ang) * dist * 0.6;
  world.tweens.add({ targets: [img, glow].filter(Boolean), x: tx, duration: 380, ease: 'Linear' });
  world.tweens.add({ targets: [img, glow].filter(Boolean), y: { from: y, to: ty }, duration: 380, ease: 'Bounce.easeOut' });
  let beam: Phaser.GameObjects.Image | undefined;
  if (item && item.rarity >= 2) {
    // 희귀 = 파란 빛기둥, 전설 = 주황 빛기둥 + 화면 번쩍
    const color = Phaser.Display.Color.HexStringToColor(RARITIES[item.rarity].color).color;
    beam = world.add.image(tx, ty + 2, 'beam').setOrigin(0.5, 1).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(9500).setScale(item.rarity >= 3 ? 1.6 : 1.1, 0);
    world.tweens.add({ targets: beam, scaleY: item.rarity >= 3 ? 1.4 : 1, duration: 420, ease: 'Back.easeOut' });
    world.tweens.add({ targets: beam, alpha: 0.55, yoyo: true, repeat: -1, duration: 500, delay: 420 });
    if (item.rarity >= 3) {
      legendaryMoment(world, tx, ty, color);
      sfx('legend');
    } else {
      vibrate(25);
      sfx('rare');
    }
  }
  world.pickups.push({ img, glow, kind, amount, item, mat, gem, readyAt: world.time.now + 450, beam });
}

export function updatePickups(world: WorldScene, time: number, delta: number) {
  if (world.player.dead) return;
  const p = world.player;
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const pk = world.pickups[i];
    if (time < pk.readyAt) continue;
    const full =
      (pk.kind === 'item' && run.save.inventory.length >= INVENTORY_MAX) || (pk.kind === 'potion' && run.save.potions >= POTION_MAX);
    const d = Phaser.Math.Distance.Between(pk.img.x, pk.img.y, p.x, p.y - 3);
    if (full) {
      if (d < 12 && !pk.warned) {
        pk.warned = true;
        ui.toast(pk.kind === 'item' ? '가방이 가득 찼습니다 (메뉴에서 정리)' : '물약을 더 들 수 없습니다', 'warn');
      }
      if (d > 30) pk.warned = false;
      continue;
    }
    if (d < 7) {
      collect(world, pk);
      pk.img.destroy();
      pk.glow?.destroy();
      pk.beam?.destroy();
      world.pickups.splice(i, 1);
    } else if (d < 36) {
      const step = Math.min(d, (170 * delta) / 1000);
      const ang = Math.atan2(p.y - 3 - pk.img.y, p.x - pk.img.x);
      pk.img.x += Math.cos(ang) * step;
      pk.img.y += Math.sin(ang) * step;
      pk.glow?.setPosition(pk.img.x, pk.img.y);
      pk.beam?.setPosition(pk.img.x, pk.img.y + 2);
    }
  }
}

export function collect(world: WorldScene, pk: Pickup) {
  const p = world.player;
  if (pk.kind === 'gold') {
    run.save.gold += pk.amount;
    sfx('coin');
    world.floatAt(p.x, p.y - 16, `+${pk.amount} G`, '#ffd54a', 13);
  } else if (pk.kind === 'mat' && pk.mat) {
    addMaterials(run.save, { [pk.mat]: pk.amount });
    sfx('item');
    world.floatAt(p.x, p.y - 16, `${MATERIALS[pk.mat].name} +${pk.amount}`, MATERIALS[pk.mat].color, 12);
  } else if (pk.kind === 'gem' && pk.gem) {
    run.save.gems[pk.gem] = (run.save.gems[pk.gem] ?? 0) + 1;
    sfx('rare');
    world.floatAt(p.x, p.y - 16, `${gemName(pk.gem)} +1`, gemColor(pk.gem), 13);
  } else if (pk.kind === 'potion') {
    run.save.potions++;
    sfx('item');
    world.floatAt(p.x, p.y - 16, '물약 +1', '#ff8a8a', 13);
  } else if (pk.item && addItem(pk.item)) {
    const r = RARITIES[pk.item.rarity];
    sfx(pk.item.rarity >= 2 ? 'rare' : 'item');
    if (pk.item.rarity >= 3) run.save.stats.legendaries++;
    const setId = SET_OF_BASE[pk.item.base];
    ui.toast(`[${r.name}] ${itemName(pk.item)} 획득${setId ? ` · 세트 「${SET_BY_ID[setId].name}」 조각` : ''}`, 'item', setId ? '#6fffd2' : r.color);
    const region = BASE_BY_ID[pk.item.base].region;
    if (region) ui.banner(`◆ ${itemName(pk.item)}`, `${regionTag(pk.item.base)}${BASE_BY_ID[pk.item.base].giant ? '' : ` (${regionalFound(region, run.save.codex.items)} / ${REGIONAL[region].length})`} · 「${POWER_BY_ID[pk.item.power!].name}」 — ${POWER_BY_ID[pk.item.power!].desc}`, '#8fd8ff');
    else if (pk.item.power) ui.banner(`★ ${itemName(pk.item)}`, `고유 효과 「${POWER_BY_ID[pk.item.power].name}」 — ${POWER_BY_ID[pk.item.power].desc}`, '#ffb43a');
    persist();
  }
}

/** 세트 조각 하나 (아직 없는 부위를 먼저) */
export function setPiece(setId: SetId, tier: number, luck: number): Item {
  const set = SET_BY_ID[setId];
  const slots = (Object.keys(set.pieces) as (keyof typeof set.pieces)[]).filter((sl) => set.pieces[sl]?.length);
  const owned = new Set([...run.save.inventory, ...Object.values(run.save.equip)].map((it) => it?.base));
  const missing = slots.filter((sl) => !set.pieces[sl]!.some((id) => owned.has(id)));
  const pool = missing.length ? missing : slots;
  const ids = set.pieces[pool[Math.floor(Math.random() * pool.length)]]!;
  // 봉인 무기는 지금 쓰는 무기 종류로
  const mine = ids.filter((id) => (BASE_BY_ID[id].weapon ?? 'sword') === weaponType());
  const from = setId === 'sealed' && ids.length > 1 && mine.length ? mine : ids;
  return makeItem(tier, Math.random, { baseId: from[Math.floor(Math.random() * from.length)], minRarity: 2, luck });
}

/** 넓은 지역에서만 나오는 장비를 전리품에 더한다. 전설 확정 카운트에는 넣지 않는다 */
export function dropRegional(world: WorldScene, drop: Drop, source: RegionalSource, fortune: number) {
  // 바닥에 있거나 가방에 있는 것도 가진 것으로 친다
  const found = [...run.save.codex.items, ...world.pickups.flatMap((p) => (p.item ? [p.item.base] : []))];
  const item = rollRegional(world.map.id, source, found, Math.random, fortune, nightHere(world.map.id, run.save.clock) ? NIGHT_BONUS.regional : 1);
  if (item) drop.items.push(item);
}

/** 전설 확정 카운트: 전설이 나오면 0, 아니면 장비 수만큼 + */
export function trackPity(drop: Drop) {
  for (const it of drop.items) {
    if (it.rarity >= 3) run.save.pity = 0;
    else run.save.pity = Math.min(PITY_MAX, run.save.pity + 1);
  }
}

/** 전설 아이템이 떨어지는 순간: 잠깐 멈춤 + 번쩍 + 흔들림 */
export function legendaryMoment(world: WorldScene, x: number, y: number, color: number) {
  world.combat.hitStop(260);
  const c = Phaser.Display.Color.IntegerToColor(color);
  world.cameras.main.flash(300, c.red, c.green, c.blue);
  world.cameras.main.shake(260, 0.008);
  world.floatAt(x, y - 20, '★ 전설 ★', '#ffb43a', 26);
  for (let i = 0; i < 18; i++) {
    const a = (Math.PI * 2 * i) / 18;
    const p = world.add.image(x, y, 'px').setTint(color).setDepth(9600).setScale(1.5);
    world.tweens.add({ targets: p, x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 22, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
  }
  vibrate(120);
}

/** 골드·물약·아이템·재료를 바닥에 흩뿌린다 (여관 식사의 덤도 여기서 붙는다) */
export function spawnDrop(world: WorldScene, found: Drop, x: number, y: number, maxCoins = 3) {
  const drop = mealDrop(found, run.save.town.meal, Math.random);
  let gold = drop.gold;
  if (gold > 0) {
    const coins = Math.min(maxCoins, Math.max(1, Math.ceil(gold / 5)));
    for (let i = 0; i < coins; i++) {
      const part = i === coins - 1 ? gold : Math.floor(drop.gold / coins);
      gold -= part;
      spawnPickup(world, 'gold', x, y, part);
    }
  }
  for (let i = 0; i < drop.potions; i++) spawnPickup(world, 'potion', x, y, 1);
  for (const item of drop.items) spawnPickup(world, 'item', x, y, 1, item);
  for (const m of MATERIAL_IDS) {
    const n = drop.materials[m] ?? 0;
    if (n > 0) spawnPickup(world, 'mat', x, y, n, undefined, m);
  }
}

export function updateChests(world: WorldScene) {
  const p = world.player;
  for (const c of world.chests) {
    if (c.open || Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y) > 16) continue;
    if (c.def && !world.open?.tryChest(c.def)) continue;
    c.open = true;
    if (world.lpc) c.img.setFrame('chest-open');
    else c.img.setTexture('chest-open');
    world.tweens.add({ targets: c.img, scaleY: c.img.scaleY * 1.15, yoyo: true, duration: 120 });
    vibrate(20);
    const b = build();
    const drop = rollDrop(c.def?.camp ? { ...DROPS.chest, itemChance: 1, gold: [30, 55] } : DROPS.chest, Math.max(2, world.map.tier), Math.random, { luck: b.fortune * (b.powers.has('hunter') ? 2 : 1), pity: run.save.pity });
    trackPity(drop);
    if (c.def) dropRegional(world, drop, c.def.camp ? 'camp' : 'chest', b.fortune);
    drop.gold = Math.round(drop.gold * tierScale(world).gold * b.goldMult);
    spawnDrop(world, drop, c.x, c.y + 6);
    ui.toast(c.def ? '보물 상자를 열었습니다! 내일 다시 채워집니다' : '보물 상자를 열었습니다!', 'good');
    sfx('chest');
    world.questEvent({ type: 'chest' });
  }
}
