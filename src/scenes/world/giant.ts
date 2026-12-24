/**
 * 거인의 터: 언제 자고 일어나는지, 싸움의 시작과 끝, 보상. 규칙은 systems/giants.ts, 수치는 data/giants.ts
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { TILE } from '../../config';
import { GIANTS, type GiantDef, HEART_COST, tellLevel } from '../../data/giants';
import type { RegionId } from '../../data/items';
import type { Enemy } from '../../entities/Enemy';
import { Giant } from '../../entities/Giant';
import { fxOf } from '../../fx/fx';
import { build, persist, run } from '../../state/game';
import { dayIndex } from '../../systems/daytime';
import { type GiantState, giantReward, giantState } from '../../systems/giants';
import { eulReul } from '../../systems/travel';
import { ui } from '../../ui/ui';
import { dropSheet, loadSheet } from '../regionArt';
import type { WorldScene } from '../WorldScene';
import { spawnPickup } from './loot';

/** 이 안에 들어오면 그림을 올리고, 이만큼 멀어지면 내린다 (칸) */
const NEAR = 30;
const FAR = 40;

/** 이번에 켠 동안 깨어났다고 알린 날 */
const told: Partial<Record<RegionId, number>> = {};

export class GiantLair {
  readonly def: GiantDef | null;
  private readonly region: RegionId;
  giant: Giant | null = null;
  state: GiantState = 'asleep';
  private loading = false;
  private readonly x: number;
  private readonly y: number;
  private lean = { x: 0, y: 0 };

  constructor(private readonly world: WorldScene) {
    this.region = world.map.id as RegionId;
    this.def = GIANTS[this.region] ?? null;
    this.x = (this.def?.x ?? 0) * TILE + TILE / 2;
    this.y = (this.def?.y ?? 0) * TILE + TILE / 2;
    this.state = this.now();
  }

  private now(): GiantState {
    return giantState(run.save.clock, run.save.giants[this.region]);
  }

  get fighting() {
    return !!this.giant?.alive && this.world.boss === this.giant;
  }

  /** 깨어 있는 거인 둘레에는 다른 몬스터가 나오지 않는다 */
  blocks(x: number, y: number): boolean {
    if (!this.def || this.state !== 'awake') return false;
    return Phaser.Math.Distance.Between(x, y, this.x, this.y) < (this.def.roam + 4) * TILE;
  }

  /** 0.2초마다 */
  update() {
    const { world, def } = this;
    if (!def) return;
    if (this.giant && (!this.giant.alive || !this.giant.active)) {
      if (this.fighting) this.end();
      this.giant = null;
    }
    const was = this.state;
    this.state = this.now();
    const p = world.player;
    const d = Phaser.Math.Distance.Between(p.x, p.y, this.x, this.y) / TILE;
    const g = this.giant;
    if (!g) {
      if (this.state !== 'gone' && d < NEAR) this.appear();
      else if (d > FAR) dropSheet(world, def.kind);
    } else if (d > FAR && !g.aggro) {
      g.destroy();
      this.giant = null;
      return;
    }
    if (this.state === 'awake' && was !== 'awake') this.tell();
    if (!this.giant) return;
    const giant = this.giant;
    if (this.state === 'awake' && giant.sleeping) giant.wakeUp();
    if (this.state === 'asleep' && !giant.sleeping && !giant.aggro) giant.settle();
    if (this.state === 'awake') this.clear();
    if (giant.aggro && !giant.sleeping) {
      if (!this.fighting) this.begin(giant);
      else if (d > def.leash || p.dead) this.quit(giant);
    }
  }

  private appear() {
    if (this.loading) return;
    this.loading = true;
    loadSheet(this.world, this.def!.kind, () => {
      this.loading = false;
      const { world, def } = this;
      if (world.leaving || !world.player?.active || this.giant || world.open?.giants !== this || this.now() === 'gone') return;
      // 이미 깨어 있을 시각이면 걷고 있는 모습으로 (일어나는 장면은 그때 곁에 있어야 본다)
      this.giant = new Giant(world, def!, world, this.now() === 'awake');
      world.enemies.add(this.giant);
      (this.giant.body as Phaser.Physics.Arcade.Body).checkCollision.none = true;
    });
  }

  private tell() {
    const { world, def } = this;
    const today = dayIndex(run.save.clock);
    const near = Phaser.Math.Distance.Between(world.player.x, world.player.y, this.x, this.y) < NEAR * TILE;
    if (told[this.region] === today || (!near && run.save.level < tellLevel(def!))) return;
    told[this.region] = today;
    if (!near) sfx('roar');
    world.cameras.main.shake(600, near ? 0.005 : 0.002);
    ui.toast(`${def!.say.wake} (권장 Lv ${def!.level} · 지도의 연두색 점)`, 'danger');
  }

  /** 거인이 일어나면 둘레의 몬스터는 달아난다 */
  private clear() {
    const { world } = this;
    for (const e of [...world.enemies.getChildren()] as Enemy[]) {
      if (e === this.giant || !e.alive || e.horde || (e.aggro && !this.fighting) || !this.blocks(e.x, e.y)) continue;
      fxOf(world).dust(e.x, e.y, 6);
      e.destroy();
      e.alive = false;
    }
  }

  private begin(giant: Giant) {
    const { world, def } = this;
    world.boss = giant;
    run.zoneLv = def!.level;
    run.bossRoom = true;
    world.hordeAt = 0;
    world.openFog(true);
    if (run.save.level < def!.level - 2) world.time.delayedCall(1200, () => this.fighting && ui.toast('아직 버거운 상대입니다! 거인은 느리니 멀리 달아나면 쫓아오지 않습니다', 'danger'));
    else if (!run.save.codex.kills[def!.kind]) world.time.delayedCall(1200, () => this.fighting && ui.toast(def!.say.tip, 'warn'));
  }

  private quit(giant: Giant) {
    giant.giveUp();
    this.end();
    if (!this.world.player.dead) ui.toast(this.def!.say.quit, 'info');
  }

  /** 싸움이 끝나 구역 레벨 · 카메라를 되돌린다 */
  private end() {
    const { world } = this;
    world.boss = null;
    world.openFog(false);
    run.bossRoom = false;
    run.zoneLv = world.open?.area.level ?? run.zoneLv;
  }

  /** 매 프레임: 싸우는 동안 화면을 거인 쪽으로 조금 당긴다 */
  camera() {
    if (!this.def) return;
    const { world, lean } = this;
    const p = world.player;
    const on = this.fighting && !p.dead;
    const g = this.giant;
    const tx = on ? Phaser.Math.Clamp((p.x - g!.x) * 0.3, -26, 26) : 0;
    const ty = on ? Phaser.Math.Clamp((p.y - g!.y) * 0.4 + 34, -30, 62) : 0;
    if (!on && Math.abs(lean.x) + Math.abs(lean.y) < 0.5) {
      if (lean.x || lean.y) world.cameras.main.setFollowOffset((lean.x = 0), (lean.y = 0));
      return;
    }
    lean.x = Phaser.Math.Linear(lean.x, tx, 0.05);
    lean.y = Phaser.Math.Linear(lean.y, ty, 0.05);
    world.cameras.main.setFollowOffset(lean.x, lean.y);
  }

  /** 거인이 쓰러졌다 */
  onKilled(e: Enemy) {
    if (e !== this.giant) return;
    const { world, def, region } = this;
    const s = run.save;
    const first = s.codex.kills[def!.kind] === 1;
    this.end();
    this.state = 'gone';
    this.giant = null;
    s.giants[region] = dayIndex(s.clock);
    const found = [...s.codex.items, ...s.inventory.map((i) => i.base)];
    const { hearts, item } = giantReward(region, found, first, Math.random, build().fortune);
    s.hearts += hearts;
    if (item) {
      const drop = { item, x: e.x, y: e.y };
      world.owed.push(drop);
      world.time.delayedCall(1300, () => {
        if (world.leaving) return; // 떠날 때 이미 챙겼다
        world.owed = world.owed.filter((o) => o !== drop);
        spawnPickup(world, 'item', drop.x, drop.y, 1, item);
      });
    }
    persist();
    world.bigMoment(def!.look.glow);
    ui.banner(`${eulReul(def!.name)} 쓰러뜨렸다!`, `거인의 심장석 +${hearts} (가진 것 ${s.hearts}개 · 대장간에서 ${HEART_COST}개로 거인 장비를 만듭니다). 내일 다시 일어납니다`, '#b8f08a');
  }
}
