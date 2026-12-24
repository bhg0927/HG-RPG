/**
 * 보스 등장: 월드를 멈춘 채 카메라가 보스를 비추고, 보스가 울부짖는다. 화면을 누르면 건너뛴다.
 * 월드가 통째로 멈춰 있으므로 (메뉴를 열었을 때와 같다) 그동안 아무도 움직이거나 다치지 않는다.
 */
import { playMusic } from '../../audio/music';
import { sfx } from '../../audio/sfx';
import { trackFor } from '../../data/music';
import type { Enemy } from '../../entities/Enemy';
import { EV } from '../../events';
import { cutscene, settings } from '../../input/controls';
import { persist, run } from '../../state/game';
import { focusAt, INTRO, type IntroPlan, introPlan } from '../../systems/cinema';
import type { WorldScene } from '../WorldScene';

export class BossCinema {
  private plan: IntroPlan = INTRO.long;
  private boss: Enemy | null = null;
  private from = 0;
  private roared = false;
  private zoom = 1;
  private start = { x: 0, y: 0 };

  constructor(private readonly world: WorldScene) {}

  get on() {
    return !!this.boss;
  }

  /** 처음 만난 보스면 길게. 돌려주는 값은 시간표 */
  play(boss: Enemy, now: number): IntroPlan {
    const s = run.save;
    const met = s.met.includes(boss.kind) || (s.codex.kills[boss.kind] ?? 0) > 0;
    if (!met) {
      s.met.push(boss.kind);
      persist();
    }
    const cam = this.world.cameras.main;
    if (this.boss) cam.setZoom(this.zoom); // 겹쳐 시작해도 확대된 채로 남지 않게
    this.plan = introPlan(met);
    this.boss = boss;
    this.from = now;
    this.roared = false;
    this.zoom = cam.zoom;
    this.start = { x: cam.scrollX, y: cam.scrollY };
    cam.stopFollow();
    cam.flashEffect.reset();
    cam.shakeEffect.reset();
    cutscene.on = true;
    this.world.game.events.emit(EV.cutscene);
    playMusic(trackFor(this.world.map.id, boss.kind));
    return this.plan;
  }

  /** 매 프레임. 방금 끝났으면 true */
  update(now: number): boolean {
    const boss = this.boss;
    if (!boss) return false;
    const ms = now - this.from;
    if (ms >= this.plan.total || !boss.active) {
      this.stop();
      return true;
    }
    const cam = this.world.cameras.main;
    const k = focusAt(this.plan, ms);
    const to = { x: boss.x - cam.width / 2, y: boss.y - boss.headRoom * 0.4 - cam.height / 2 };
    cam.setZoom(this.zoom * (1 + (this.plan.zoom - 1) * k));
    // 카메라가 다 오면 울부짖고 화면이 잠깐 떨린다 (월드가 멈춰 있어 카메라의 흔들림 기능은 쓸 수 없다)
    if (!this.roared && ms >= this.plan.go) {
      this.roared = true;
      sfx('roar');
      boss.roarPose(this.plan.total - this.plan.go - this.plan.back, this.world.time.now + ms);
    }
    const since = ms - this.plan.go;
    const shake = this.roared && since < 500 ? (settings.lowFx ? 0.5 : 2) * (1 - since / 500) : 0;
    cam.setScroll(this.start.x + (to.x - this.start.x) * k + Math.sin(ms * 0.09) * shake, this.start.y + (to.y - this.start.y) * k + Math.cos(ms * 0.11) * shake);
    boss.pose(this.world.time.now + ms);
    return false;
  }

  /** 화면을 눌렀을 때. 건너뛰었으면 true */
  skip(now: number): boolean {
    if (!this.boss || now - this.from < INTRO.skipAfter) return false;
    this.stop();
    return true;
  }

  private stop() {
    const { boss, world } = this;
    this.boss = null;
    const cam = world.cameras.main;
    cam.setZoom(this.zoom);
    if (world.player?.active) cam.startFollow(world.player, true, 0.15, 0.15);
    if (boss?.active) {
      // 월드의 시각은 연출 동안 멈춰 있었으므로 그 시각을 기준으로
      if (this.roared) boss.endPose();
      boss.holdAttack(world.time.now + INTRO.graceMs);
    }
    cutscene.on = false;
    world.game.events.emit(EV.cutscene);
  }

  /** 지도를 떠날 때: 멈춘 채로 남지 않게 */
  drop() {
    if (!this.boss) return;
    this.boss = null;
    cutscene.on = false;
  }
}
