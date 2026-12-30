/**
 * 넓은 지도의 살림: 가까운 몬스터만 깨우기 · 다시 나오기, 구역마다 충돌과 상자,
 * 명소 · 길잡이 돌 찾기, 구역 레벨, 지도 밝히기
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { BLAST, HORN, OPEN, PLAYER, TILE, TRAP, VENT } from '../../config';
import { FOE_CHARS, type NormalKind, castOf, variantsOf } from '../../data/foes';
import type { OpenArea, OpenChest, OpenSpawn, OpenStone } from '../../data/openKit';
import { type FixedMapId, SOLID, tileAt } from '../../data/maps';
import { iced, MELT_R } from '../../data/frozen';
import { WINTER } from '../lpcPass';
import type { RegionId } from '../../data/items';
import { dayIndex, isOutdoor, NIGHT_SHARE, nightHere } from '../../systems/daytime';
import { HUNTERS } from '../../data/hunters';
import { dyeOf, NIGHT_FOES, VARIANTS } from '../../data/variants';
import type { Enemy } from '../../entities/Enemy';
import { gainExp, lastEmberGain, persist, run } from '../../state/game';
import { chestReady, dayKey, regionLog, type RegionLog, reveal } from '../../systems/explore';
import { levelGap } from '../../systems/levels';
import { expToNext } from '../../systems/progression';
import { fxOf } from '../../fx/fx';
import { ui } from '../../ui/ui';
import { fireTex, isCute, tidyKey } from '../cute';
import { dyeSheet, sheetOf } from '../lpc';
import { CHUNK, type Chunk } from '../lpcOpen';
import type { WorldScene } from '../WorldScene';
import { placeClues } from './clues';
import { GiantLair } from './giant';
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

/** 밤의 사냥꾼이 찾아오기까지 */
const HUNTER_WAIT = 25000;

/** 동료를 부르는 소리 */
const CRY: Partial<Record<NormalKind, string>> = { wolf: '아우우-!', toad: '꾸에엑-!', witch: '모여라…!', spirit: '화르륵-!', drake: '크아앙-!', skeleton: '덜그럭-!' };

/** 이번에 켠 동안 이미 알려 준 변종 */
const hinted = new Set<string>();

export class OpenField {
  private readonly posts: Post[];
  private readonly solids = new Map<Chunk, Phaser.GameObjects.Zone[]>();
  /** 이미 동료를 부른 · 성난 변종 */
  private readonly rallied = new WeakSet<Enemy>();
  private readonly angry = new WeakSet<Enemy>();
  private readonly stood = new Set<string>();
  readonly log: RegionLog;
  area: OpenArea;
  /** 지도를 새로 그려야 할 때마다 1씩 (미니맵) */
  version = 0;
  private tickAt = 0;
  hunter: Enemy | null = null;
  readonly giants: GiantLair;
  private hunterAt = 0;
  private eventAt: number;
  private areaShownAt = -99999;
  /** 자동 점검용: 몬스터를 새로 두지 않는다 */
  paused = false;

  constructor(private readonly world: WorldScene) {
    const m = world.map;
    const o = m.open!;
    this.log = regionLog(run.save.explore, m.id as FixedMapId);
    this.posts = o.spawns.map((def) => ({ def, x: def.x * TILE + TILE / 2, y: def.y * TILE + TILE * 0.7, enemy: null, readyAt: 0 }));
    const cast = castOf(m);
    world.mapKinds = Object.values(FOE_CHARS).filter((k) => cast.has(k));
    if (world.lpc) for (const id of variantsOf(m)) if (!VARIANTS[id].look && !world.textures.exists(`lpc-${VARIANTS[id].sheet}`)) dyeSheet(world, sheetOf(world, VARIANTS[id].base), dyeOf(id), VARIANTS[id]);
    this.area = this.areaNow();
    this.eventAt = world.time.now + OPEN.eventMs;
    for (const s of o.stones) this.setStone(s);
    // 야영지의 모닥불: 무리를 비우면 쉴 수 있다
    if (isOutdoor(m.id)) for (const f of o.props) if (f.tex === 'fire' && this.campAt(f.x, f.y)) world.addNpc('campfire', f.x * TILE + TILE / 2, f.y * TILE + TILE * 0.75);
    placeClues(world);
    this.hunterAt = world.time.now + HUNTER_WAIT;
    const lpc = world.lpc?.open;
    if (lpc) {
      lpc.onLoad = (c) => this.loadChunk(c);
      lpc.onDrop = (c) => this.dropChunk(c);
      lpc.sync(world.player.x, world.player.y, true);
    } else for (const c of o.chests) this.addChest(c);
    this.giants = new GiantLair(world);
    this.populate(true);
    this.look();
  }

  private areaNow() {
    const p = this.world.player;
    return this.world.map.open!.areaAt(p.x / TILE, p.y / TILE);
  }

  private setStone(s: OpenStone) {
    this.world.addNpc('waypoint', s.x * TILE + TILE / 2, s.y * TILE + TILE * 0.75);
    addSolid(this.world, s.x * TILE + 3, s.y * TILE + 4, TILE - 6, TILE - 4);
    this.stood.add(s.id);
  }

  /** 화톳불이 살아났다: 녹은 땅을 새로 그리고, 눈 밑에 있던 돌을 세운다 */
  thaw(x: number, y: number) {
    const { world } = this;
    world.lpc?.open?.remake(x, y, MELT_R + 2, world.player.x, world.player.y);
    for (const s of world.map.open!.stones) if (!this.stood.has(s.id)) this.setStone(s);
    this.version++;
    this.look();
  }

  // ---------- 구역 ----------

  private loadChunk(c: Chunk) {
    const { world } = this;
    const zones: Phaser.GameObjects.Zone[] = [];
    const x0 = c.cx * CHUNK;
    for (let ty = Math.max(0, c.cy * CHUNK); ty < Math.min(world.map.rows.length, (c.cy + 1) * CHUNK); ty++) {
      let start = -1;
      for (let tx = x0; tx <= x0 + CHUNK; tx++) {
        const tile = tx < x0 + CHUNK ? tileAt(world.map, tx, ty) : '';
        if (tile === 'x' || tile === '*') this.addTrap(c, tx, ty, tile === '*');
        const solid = !!tile && SOLID.has(tile);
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
    this.world.traps = this.world.traps.filter((t) => !c.objs.includes(t.img));
    this.world.chests = this.world.chests.filter((ch) => ch.img.active && !c.objs.includes(ch.img));
  }

  /** 가시 함정 · 분화구 (칸마다 박자를 조금씩 어긋나게) */
  private addTrap(c: Chunk, tx: number, ty: number, vent: boolean) {
    const { world } = this;
    const img = world.add.image(tx * TILE, ty * TILE, vent ? fireTex(world, 'vent-down') : tidyKey(world, 'lpc-spike-down')).setOrigin(0, 0).setDepth(1.2).setScale(0.5);
    c.objs.push(img);
    world.traps.push({ img, vent, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, phase: ((tx * 5 + ty * 3) % 4) * ((vent ? VENT : TRAP).cycleMs / 4), hitCycle: -1 });
  }

  private addChest(def: OpenChest, c?: Chunk, zones?: Phaser.GameObjects.Zone[]) {
    const { world } = this;
    const x = def.x * TILE + TILE / 2;
    const bottom = (def.y + 1) * TILE;
    const open = !chestReady(this.log, def.id);
    const img = (world.lpc ? world.add.image(x, bottom, isCute(world.map) ? 'cute-props' : 'lpc-forest', open ? 'chest-open' : 'chest').setScale(isCute(world.map) ? 0.5 : 0.55) : world.add.image(x, bottom, open ? 'chest-open' : 'chest')).setOrigin(0.5, 1).setDepth(bottom);
    // 얼음이 녹으면 이 자리를 다시 그리므로 (thaw) 그때 여느 상자로 바뀐다
    if (world.lpc && iced(world.map.rows, def)) img.setTexture(WINTER, 'chest-frozen').setScale(0.5);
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
        ui.toast(`잠긴 상자. 둘레의 무리를 모두 쓰러뜨리면 열림 (남은 ${this.campLeft(def.camp)}마리)`, 'warn');
      }
      return false;
    }
    this.log.chests[def.id] = dayKey();
    this.version++;
    return true;
  }

  /** 그 칸이 든 야영지 */
  private campAt(x: number, y: number): string | null {
    return this.world.map.open!.places.find((p) => p.kind === 'camp' && Math.hypot(p.x - x, p.y - y) <= p.r)?.id ?? null;
  }

  /** 여기 모닥불에서 쉴 수 없는 까닭 */
  restBlock(): string | null {
    const p = this.world.player;
    const camp = this.campAt(p.x / TILE, p.y / TILE);
    const left = camp ? this.campLeft(camp) : 0;
    return left > 0 ? `야영지를 먼저 비워야 휴식 가능 (남은 ${left}마리).` : null;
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
        s.readyAt = now + (s.def.variant && VARIANTS[s.def.variant].king ? OPEN.kingRespawnMs : s.def.camp ? OPEN.campRespawnMs : OPEN.respawnMs);
      } else if (!inside(s.def.camp ? campFar : far, e.x, e.y)) {
        // 멀어지면 자리만 기억하고 지운다
        s.enemy = null;
        this.remove(e);
      } else if (e.aggro && Phaser.Math.Distance.Between(e.x, e.y, p.x, p.y) > OPEN.leash) e.calm();
    }
    // 갈라져 나온 슬라임 · 습격 무리 · 귀한 손님도 너무 멀어지면 지운다
    for (const o of [...world.enemies.getChildren()] as Enemy[]) if (o.alive && !o.horde && !inside(campFar, o.x, o.y)) this.remove(o);
    // 동이 트면 밤 몬스터는 물러간다 (싸우던 것은 놓칠 때까지)
    if (!this.night)
      for (const o of [...world.enemies.getChildren()] as Enemy[]) {
        if (!o.alive || o.aggro || !o.variant || !VARIANTS[o.variant].night) continue;
        const post = posts.find((s) => s.enemy === o);
        if (post) post.enemy = null;
        fxOf(world).dust(o.x, o.y, 6);
        this.remove(o);
      }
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
      if (s.enemy || now < s.readyAt || !inside(near, s.x, s.y) || (!first && inside(see, s.x, s.y)) || (lpc && !lpc.has(s.x, s.y)) || this.giants.blocks(s.x, s.y) || world.winter?.calm(s.x, s.y)) continue;
      this.wake(s);
      awake++;
    }
  }

  /** 지금 이 지역이 밤인가 */
  private get night() {
    return nightHere(this.world.map.id, run.save.clock);
  }

  private wake(s: Post) {
    // 밤에는 보통 몬스터 자리의 일부에 밤 몬스터가 선다 (자리마다 정해져 있다)
    const foe = NIGHT_FOES[this.world.map.id]?.[0];
    if (foe && this.night && !s.def.camp && !s.def.variant && !s.def.elite && ((s.def.x * 37 + s.def.y * 91) % 100) / 100 < NIGHT_SHARE) {
      s.enemy = makeEnemy(this.world, VARIANTS[foe].base, s.x, s.y, false, undefined, foe);
      return;
    }
    s.enemy = s.def.elite ? makeElite(this.world, s.x, s.y, s.def.kind) : makeEnemy(this.world, s.def.kind, s.x, s.y, !s.def.camp, undefined, s.def.variant);
  }

  private remove(e: Enemy) {
    e.destroy();
    e.alive = false; // 노리던 용병 · 지속 피해가 놓아주게
  }

  /** 밤의 사냥꾼: 밤마다 지역에 하나. 멀리 달아나면 잠시 뒤 다시 찾아온다 */
  private hunt(time: number) {
    const { world } = this;
    const id = NIGHT_FOES[world.map.id]?.[1];
    if (!id || this.paused) return;
    if (this.hunter && !this.hunter.alive) {
      this.hunter = null;
      this.hunterAt = time + HUNTER_WAIT;
    }
    if (this.hunter || !this.night || time < this.hunterAt || world.horde || world.player.dead || this.giants.fighting) return;
    if (run.save.hunted[world.map.id as RegionId] === dayIndex(run.save.clock)) return;
    const spot = world.freeSpotNear(world.player.x, world.player.y, 170, 230);
    if (!spot || (world.lpc?.open && !world.lpc.open.has(spot.x, spot.y))) return;
    const e = makeEnemy(world, VARIANTS[id].base, spot.x, spot.y, false, undefined, id);
    e.champion = '밤';
    e.aggroRange = 130;
    this.hunter = e;
    sfx('roar');
    ui.toast(`🌙 가까이에 밤의 사냥꾼 (지도의 보랏빛 점). ${HUNTERS[id]!.tell}`, 'danger');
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

  /** 동료를 부르는 변종 · 체력이 줄면 성나는 변종 */
  private behave() {
    const { world } = this;
    for (const e of world.livingEnemies()) {
      const v = e.variant ? VARIANTS[e.variant] : null;
      if (!v || !e.aggro) continue;
      if (v.rally && !this.rallied.has(e)) {
        this.rallied.add(e);
        world.time.delayedCall(HORN.windupMs, () => {
          if (!e.alive || !e.active || !e.aggro) return;
          const ring = world.add.circle(e.x, e.y - 6, 8).setStrokeStyle(2, 0xffe06a, 0.9).setDepth(e.y + 3);
          world.tweens.add({ targets: ring, radius: HORN.range, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
          world.rally(e.x, e.y, HORN.range, CRY[v.base]);
        });
      }
      if (v.frenzy && e.hp <= e.maxHp / 2 && !this.angry.has(e)) {
        this.angry.add(e);
        e.hasten(v.frenzy);
        world.floatAt(e.x, e.y - 24, '성났다!', '#ff8a6a', 15);
      }
    }
  }

  /** 쓰러진 자리가 붉은 원 뒤에 터진다 */
  private blast(x: number, y: number, atk: number) {
    const { world } = this;
    const { radius: r, fuseMs } = BLAST;
    const area = world.add.circle(x, y, r, 0xff3030, 0.16).setStrokeStyle(1, 0xff5050, 0.9).setDepth(1.6);
    const fill = world.add.circle(x, y, 2, 0xff3030, 0.35).setDepth(1.61);
    const grow = world.tweens.add({ targets: fill, radius: r, duration: fuseMs });
    world.time.delayedCall(fuseMs, () => {
      // 애니메이션을 먼저 멈춘다. 지워진 원의 크기를 바꾸려 하면 게임이 멈춘다
      grow.remove();
      area.destroy();
      fill.destroy();
      if (world.leaving) return;
      sfx('explode');
      fxOf(world).explode(x, y - 2, r, 'fire', 0xff7a2a);
      const p = world.player;
      if (!p.dead && Phaser.Math.Distance.Between(x, y, p.x, p.y) <= r + PLAYER.radius) p.hurt(Math.round(atk * BLAST.atk), x, y);
    });
  }

  /** 변종이 쓰러진 뒤 */
  onKilled(e: Enemy) {
    this.giants.onKilled(e);
    const { world } = this;
    const v = e.variant ? VARIANTS[e.variant] : null;
    if (v?.death === 'pool') world.poisonPool(e.x, e.y, 15, 5000, e.stats.atk);
    if (v?.death === 'blast') this.blast(e.x, e.y, e.stats.atk);
    const [n, child] = v?.split ?? [0, 'mini' as const];
    for (let i = 0; i < n; i++) {
      const spot = world.freeSpotNear(e.x, e.y, 4, 16) ?? { x: e.x, y: e.y };
      world.time.delayedCall(180, () => {
        if (world.leaving || world.player.dead) return;
        makeEnemy(world, VARIANTS[child].base, spot.x, spot.y, false, undefined, child).notice();
      });
    }
    if (v?.king) ui.banner(`${v.name} 격파!`, '10분쯤 뒤 다시 출현', v.title ?? '#ffb0c8');
    if (v?.hunter) {
      run.save.hunted[world.map.id as RegionId] = dayIndex(run.save.clock);
      persist();
      ui.banner('밤의 사냥꾼 격파!', '다음 밤에 다시 출현', '#c8b4ff');
    }
    const post = this.posts.find((s) => s.enemy === e);
    const camp = post?.def.camp;
    if (camp && this.campLeft(camp) === 0) {
      const chest = world.map.open!.chests.find((c) => c.camp === camp);
      const ready = !!chest && chestReady(this.log, chest.id);
      sfx('success');
      ui.banner(`${world.map.open!.places.find((p) => p.id === camp)?.name ?? '야영지'} 소탕!`, ready ? '잠겨 있던 상자 개방' : '오늘 상자는 이미 개봉', '#ffd27a');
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
      ui.toast(`🗿 길잡이 돌 「${s.name}」 발견. 이제 요새나 다른 돌에서 바로 이동 가능`, 'good');
      persist();
    }
    for (const pl of o.places) {
      if (log.places.includes(pl.id) || Math.hypot(pl.x + 0.5 - tx, pl.y + 0.5 - ty) > pl.r) continue;
      log.places.push(pl.id);
      this.version++;
      const exp = Math.max(4, Math.round(expToNext(Math.min(run.save.level, Math.max(6, this.area.level + 1))) * 0.05 * levelGap(run.save.level, this.area.level).exp));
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
    if (this.giants.fighting) return; // 싸우는 동안에는 거인의 레벨로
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
    this.behave();
    this.hunt(time);
    if (!this.paused) this.giants.update();
    if (time >= this.eventAt && !this.paused && !this.giants.fighting) {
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
