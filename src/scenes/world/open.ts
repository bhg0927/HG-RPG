/**
 * 넓은 지도의 살림: 가까운 몬스터만 깨우기 · 다시 나오기, 구역마다 충돌과 상자,
 * 명소 · 길잡이 돌 찾기, 구역 레벨, 지도 밝히기
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { OPEN, TILE } from '../../config';
import type { OpenArea, OpenChest, OpenSpawn } from '../../data/fieldMap';
import { type FixedMapId, SOLID, tileAt } from '../../data/maps';
import { VARIANTS } from '../../data/variants';
import type { Enemy } from '../../entities/Enemy';
import { gainExp, lastEmberGain, persist, run } from '../../state/game';
import { chestReady, dayKey, regionLog, type RegionLog, reveal } from '../../systems/explore';
import { levelGap } from '../../systems/levels';
import { expToNext } from '../../systems/progression';
import { ui } from '../../ui/ui';
import { dyeSheet } from '../lpc';
import { CHUNK, type Chunk } from '../lpcOpen';
import type { WorldScene } from '../WorldScene';
import { scheduleHorde } from './horde';
import { addSolid } from './mapBuild';
import { makeElite, makeEnemy, maybeGoldSlime, maybeTreasureGoblin } from './spawns';

interface Post {
  def: OpenSpawn;
  x: number;
  y: number;
  enemy: Enemy | null;
  /** 이 시각부터 다시 나온다 */
  readyAt: number;
}

/** 이번에 켠 동안 이미 알려 준 변종 */
const hinted = new Set<string>();

export class OpenField {
  private readonly posts: Post[];
  private readonly solids = new Map<Chunk, Phaser.GameObjects.Zone[]>();
  readonly log: RegionLog;
  area: OpenArea;
  /** 지도를 새로 그려야 할 때마다 1씩 (미니맵) */
  version = 0;
  private tickAt = 0;
  private eventAt: number;
  private areaShownAt = -99999;
  /** 자동 점검용: 몬스터를 새로 두지 않는다 */
  paused = false;

  constructor(private readonly world: WorldScene) {
    const m = world.map;
    const o = m.open!;
    this.log = regionLog(run.save.explore, m.id as FixedMapId);
    this.posts = o.spawns.map((def) => ({ def, x: def.x * TILE + TILE / 2, y: def.y * TILE + TILE * 0.7, enemy: null, readyAt: 0 }));
    world.mapKinds = ['slime', 'goblin'];
    if (world.lpc) for (const [id, v] of Object.entries(VARIANTS)) dyeSheet(world, `lpc-${v.base}`, id, v.color);
    this.area = this.areaNow();
    this.eventAt = world.time.now + OPEN.eventMs;
    for (const s of o.stones) {
      world.addNpc('waypoint', s.x * TILE + TILE / 2, s.y * TILE + TILE * 0.75);
      addSolid(world, s.x * TILE + 3, s.y * TILE + 4, TILE - 6, TILE - 4);
    }
    const lpc = world.lpc?.open;
    if (lpc) {
      lpc.onLoad = (c) => this.loadChunk(c);
      lpc.onDrop = (c) => this.dropChunk(c);
      lpc.sync(world.player.x, world.player.y, true);
    } else for (const c of o.chests) this.addChest(c);
    this.populate(true);
    this.look();
  }

  private areaNow() {
    const p = this.world.player;
    return this.world.map.open!.areaAt(p.x / TILE, p.y / TILE);
  }

  // ---------- 구역 ----------

  private loadChunk(c: Chunk) {
    const { world } = this;
    const zones: Phaser.GameObjects.Zone[] = [];
    const x0 = c.cx * CHUNK;
    for (let ty = Math.max(0, c.cy * CHUNK); ty < Math.min(world.map.rows.length, (c.cy + 1) * CHUNK); ty++) {
      let start = -1;
      for (let tx = x0; tx <= x0 + CHUNK; tx++) {
        const solid = tx < x0 + CHUNK && SOLID.has(tileAt(world.map, tx, ty));
        if (solid && start < 0) start = tx;
        if (!solid && start >= 0) {
          zones.push(addSolid(world, start * TILE, ty * TILE, (tx - start) * TILE, TILE));
          start = -1;
        }
      }
    }
    this.solids.set(c, zones);
    for (const ch of world.map.open!.chests) if (Math.floor(ch.x / CHUNK) === c.cx && Math.floor(ch.y / CHUNK) === c.cy) this.addChest(ch, c, zones);
  }

  private dropChunk(c: Chunk) {
    for (const z of this.solids.get(c) ?? []) z.destroy();
    this.solids.delete(c);
    this.world.chests = this.world.chests.filter((ch) => ch.img.active && !c.objs.includes(ch.img));
  }

  private addChest(def: OpenChest, c?: Chunk, zones?: Phaser.GameObjects.Zone[]) {
    const { world } = this;
    const x = def.x * TILE + TILE / 2;
    const bottom = (def.y + 1) * TILE;
    const open = !chestReady(this.log, def.id);
    const img = (world.lpc ? world.add.image(x, bottom, 'lpc-forest', open ? 'chest-open' : 'chest').setScale(0.55) : world.add.image(x, bottom, open ? 'chest-open' : 'chest')).setOrigin(0.5, 1).setDepth(bottom);
    c?.objs.push(img);
    const z = addSolid(world, def.x * TILE + 2, def.y * TILE + 6, TILE - 4, TILE - 6);
    zones?.push(z);
    world.chests.push({ x, y: def.y * TILE + 10, img, open, def });
  }

  /** 상자를 열어도 되나. 야영지 상자는 그곳을 비워야 한다 */
  tryChest(def: OpenChest): boolean {
    if (def.camp && this.campLeft(def.camp) > 0) {
      if (this.world.time.now > this.world.lockWarnedAt + 2500) {
        this.world.lockWarnedAt = this.world.time.now;
        ui.toast(`상자가 잠겨 있습니다. 야영지의 고블린을 모두 쓰러뜨리세요 (남은 ${this.campLeft(def.camp)}마리)`, 'warn');
      }
      return false;
    }
    this.log.chests[def.id] = dayKey();
    this.version++;
    return true;
  }

  private campLeft(id: string) {
    return this.posts.filter((p) => p.def.camp === id && p.enemy?.alive).length;
  }

  // ---------- 몬스터 ----------

  private populate(first = false) {
    const { world, posts } = this;
    const now = world.time.now;
    const p = world.player;
    const lpc = world.lpc?.open;
    const view = lpc ?? null;
    const box = (pad: number) => view?.view(p.x, p.y, pad) ?? { x0: p.x - 130 - pad, x1: p.x + 130 + pad, y0: p.y - 220 - pad, y1: p.y + 220 + pad };
    const inside = (r: { x0: number; x1: number; y0: number; y1: number }, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
    const see = box(16);
    const near = box(110);
    const far = box(250);
    const campFar = box(400);
    for (const s of posts) {
      const e = s.enemy;
      if (!e) continue;
      if (!e.alive) {
        s.enemy = null;
        s.readyAt = now + (s.def.variant === 'king' ? OPEN.kingRespawnMs : s.def.camp ? OPEN.campRespawnMs : OPEN.respawnMs);
      } else if (!inside(s.def.camp ? campFar : far, e.x, e.y)) {
        // 멀어지면 자리만 기억하고 지운다
        s.enemy = null;
        this.remove(e);
      } else if (e.aggro && Phaser.Math.Distance.Between(e.x, e.y, p.x, p.y) > OPEN.leash) e.calm();
    }
    // 갈라져 나온 슬라임 · 습격 무리 · 귀한 손님도 너무 멀어지면 지운다
    for (const o of [...world.enemies.getChildren()] as Enemy[]) if (o.alive && !o.horde && !inside(campFar, o.x, o.y)) this.remove(o);
    if (this.paused) return;
    // 야영지 무리는 한꺼번에 나온다 (일부만 나오면 상자를 열 수 없다). 이미 보이는 곳에는 나오지 않는다
    for (const camp of new Set(posts.map((s) => s.def.camp))) {
      if (!camp) continue;
      const crew = posts.filter((s) => s.def.camp === camp);
      if (!crew.some((s) => inside(near, s.x, s.y)) || (!first && crew.some((s) => inside(see, s.x, s.y)))) continue;
      for (const s of crew) if (!s.enemy && now >= s.readyAt) this.wake(s);
    }
    let awake = world.enemies.getLength();
    for (const s of posts) {
      if (s.def.camp) continue;
      if (awake >= OPEN.maxAwake) break;
      if (s.enemy || now < s.readyAt || !inside(near, s.x, s.y) || (!first && inside(see, s.x, s.y)) || (lpc && !lpc.has(s.x, s.y))) continue;
      this.wake(s);
      awake++;
    }
  }

  private wake(s: Post) {
    s.enemy = s.def.elite ? makeElite(this.world, s.x, s.y) : makeEnemy(this.world, s.def.kind, s.x, s.y, !s.def.camp, undefined, s.def.variant);
  }

  private remove(e: Enemy) {
    e.destroy();
    e.alive = false; // 노리던 용병 · 지속 피해가 놓아주게
  }

  /** 변종을 처음 만나면 무엇을 조심할지 알려 준다 */
  private hint() {
    const p = this.world.player;
    for (const e of this.world.livingEnemies()) {
      if (!e.variant || !e.aggro || hinted.has(e.variant) || Phaser.Math.Distance.Between(e.x, e.y, p.x, p.y) > 110) continue;
      hinted.add(e.variant);
      const text = VARIANTS[e.variant].hint;
      if (text) ui.toast(text, 'warn');
      return;
    }
  }

  /** 변종이 쓰러진 뒤 */
  onKilled(e: Enemy) {
    const { world } = this;
    if (e.variant === 'poison') world.poisonPool(e.x, e.y, 15, 5000, e.stats.atk);
    const [n, child] = e.variant === 'king' ? ([4, 'split'] as const) : e.variant === 'split' ? ([2, 'mini'] as const) : ([0, 'mini'] as const);
    for (let i = 0; i < n; i++) {
      const spot = world.freeSpotNear(e.x, e.y, 4, 16) ?? { x: e.x, y: e.y };
      world.time.delayedCall(180, () => {
        if (world.leaving || world.player.dead) return;
        makeEnemy(world, 'slime', spot.x, spot.y, false, undefined, child).notice();
      });
    }
    if (e.variant === 'king') ui.banner('왕슬라임을 쓰러뜨렸다!', '10분쯤 뒤에 다시 나타납니다', '#ffb0c8');
    const post = this.posts.find((s) => s.enemy === e);
    const camp = post?.def.camp;
    if (camp && this.campLeft(camp) === 0) {
      const chest = world.map.open!.chests.find((c) => c.camp === camp);
      const ready = !!chest && chestReady(this.log, chest.id);
      sfx('success');
      ui.banner('야영지를 비웠다!', ready ? '잠겨 있던 상자가 열립니다' : '오늘 상자는 이미 열었습니다', '#ffd27a');
    }
  }

  // ---------- 탐험 ----------

  /** 둘러본 곳 · 명소 · 길잡이 돌 */
  private look() {
    const { world, log } = this;
    const o = world.map.open!;
    const p = world.player;
    const tx = p.x / TILE;
    const ty = p.y / TILE;
    if (reveal(log, tx, ty, world.map.rows[0].length, world.map.rows.length)) this.version++;
    for (const s of o.stones) {
      if (log.stones.includes(s.id) || Math.hypot(s.x + 0.5 - tx, s.y + 0.5 - ty) > 4) continue;
      log.stones.push(s.id);
      this.version++;
      sfx('success');
      ui.toast(`🗿 길잡이 돌 「${s.name}」을 찾았습니다. 이제 요새나 다른 돌에서 바로 올 수 있습니다`, 'good');
      persist();
    }
    for (const pl of o.places) {
      if (log.places.includes(pl.id) || Math.hypot(pl.x + 0.5 - tx, pl.y + 0.5 - ty) > pl.r) continue;
      log.places.push(pl.id);
      this.version++;
      const exp = Math.max(4, Math.round(expToNext(Math.min(run.save.level, 6)) * 0.05 * levelGap(run.save.level, this.area.level).exp));
      sfx('success');
      ui.toast(`📍 ${pl.name} 발견 (${log.places.length} / ${o.places.length}) · 경험치 +${exp}`, 'good', '#ffe9b8');
      const before = run.save.level;
      if (gainExp(exp) > 0) world.levelUp(before);
      if (lastEmberGain > 0) world.emberPoint();
      persist();
      break;
    }
  }

  private checkArea() {
    const a = this.areaNow();
    if (a.id === this.area.id) return;
    this.area = a;
    run.zoneLv = a.level;
    if (this.world.time.now - this.areaShownAt < 20000) return;
    this.areaShownAt = this.world.time.now;
    this.world.entryCount++; // 화면에 구역 이름을 띄운다
  }

  /** 둘레에 싸울 적이 없으면 빨리 걷는다 */
  roaming(lastFightAt: number) {
    const p = this.world.player;
    if (this.world.time.now - lastFightAt < 2000) return false;
    return !this.world.livingEnemies().some((e) => e.aggro && Phaser.Math.Distance.Between(e.x, e.y, p.x, p.y) < 130);
  }

  update(time: number) {
    if (time < this.tickAt) return;
    this.tickAt = time + 200;
    this.populate();
    this.checkArea();
    this.look();
    this.hint();
    if (time >= this.eventAt && !this.paused) {
      this.eventAt = time + OPEN.eventMs;
      const guest = this.world.livingEnemies().some((e) => e.kind === 'goldslime' || e.kind === 'treasure');
      if (!guest) {
        maybeGoldSlime(this.world);
        maybeTreasureGoblin(this.world);
      }
      if (!this.world.horde && !this.world.hordeAt) scheduleHorde(this.world);
    }
  }
}
