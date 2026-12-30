/**
 * 넓은 지역에서 사람을 구하는 일과 그들의 부탁: 둘러싼 몬스터 · 발자국 · 데려다주기 · 찾기 · 지키기.
 * 데려오는 사람은 맞지 않는다. 싸움이 나면 멈춰 서고, 뒤처지면 알아서 따라붙는다.
 * 도중에 그만두거나 쓰러져도 잃는 것은 없다 (그 자리에서 다시 시작).
 */
import { tidy } from '../cute';
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { TILE } from '../../config';
import type { NormalKind } from '../../data/foes';
import type { MapId } from '../../data/maps';
import { PEOPLE, type PersonDef, type PersonId } from '../../data/people';
import type { Enemy } from '../../entities/Enemy';
import { Folk } from '../../entities/Folk';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
import { errandsIn, STEP } from '../../systems/people';
import { eulReul } from '../../systems/travel';
import { trace } from '../../ui/regionMap';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';
import { makeEnemy } from './spawns';

const at = (x: number, y: number) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
const dist = Phaser.Math.Distance.Between;
/** 말소리가 들리는 거리 · 무리가 나타나는 거리 · 이만큼 멀어지면 무리가 흩어진다 */
const HEAR = 210;
const START = 105;
const GIVE_UP = 380;
/** 데려오기: 따라오는 간격 · 이보다 뒤처지면 곁으로 온다 · 다 왔다고 보는 거리 */
const GAP = 22;
const LOST = 200;
const ARRIVE = 46;
/** 발자국 자리를 지났다고 보는 거리 */
const TRACK_NEAR = 34;

/** 데려오는 사람과 함께 요새로 돌아갔다 (요새 쪽이 읽고 지운다) */
export const cameHome: PersonId[] = [];

/** 차례로 나타나는 무리 */
class Waves {
  private i = -1;
  private alive: Enemy[] = [];
  done = false;

  constructor(private readonly world: WorldScene, private readonly waves: NormalKind[][], private readonly x: number, private readonly y: number, private readonly say: (i: number, n: number) => void) {}

  update() {
    const { world } = this;
    if (this.done || world.open?.paused) return;
    const d = dist(world.player.x, world.player.y, this.x, this.y);
    if (this.i < 0) {
      if (d < START && !world.open?.giants.fighting) this.next();
      return;
    }
    if (d > GIVE_UP) {
      for (const e of this.alive) if (e.alive) (e.destroy(), (e.alive = false));
      this.alive = [];
      this.i = -1;
      return;
    }
    if (this.alive.some((e) => e.alive)) return;
    if (this.i + 1 < this.waves.length) this.next();
    else this.done = true;
  }

  private next() {
    const { world } = this;
    this.i++;
    this.alive = this.waves[this.i].map((kind) => {
      const s = world.openSpotNear(this.x, this.y, 26, 58) ?? { x: this.x, y: this.y };
      const e = makeEnemy(world, kind, s.x, s.y);
      e.notice();
      return e;
    });
    this.say(this.i, this.waves.length);
  }
}

export class FieldPeople {
  private readonly waiting: { p: PersonDef; folk: Folk; ring: Waves | null; open: boolean; cryAt: number }[] = [];
  private readonly errands: { p: PersonDef; folk: Folk | null; waves: Waves | null; open: boolean; mark: Phaser.GameObjects.GameObject[]; sprite: Phaser.GameObjects.Sprite }[] = [];
  private follow: { p: PersonDef; folk: Folk; stopped: boolean; asked: boolean } | null = null;
  /** 떠나는 뒷모습 */
  private leaving: { folk: Folk; x: number; y: number }[] = [];
  /** 발자국에서 다음에 지날 자리 */
  private track: { p: PersonDef; i: number; glow: Phaser.GameObjects.Image } | null = null;

  constructor(private readonly world: WorldScene) {
    const st = run.save.people;
    trace.at = null;
    for (const p of PEOPLE) if (p.map === world.map.id && st[p.id].at === STEP.away) this.wait(p);
    for (const p of errandsIn(st, world.map.id)) this.place(p);
    ui.hooks.folk = (id, what) => this.act(id, what);
  }

  private wait(p: PersonDef) {
    const { world } = this;
    const { x, y } = at(p.x, p.y);
    const ring = p.ring ? new Waves(world, [p.ring], x, y, () => ui.toast(`${p.name}: 몬스터에게 포위된 상태. 모두 쓰러뜨리면 구조`, 'warn')) : null;
    this.waiting.push({ p, folk: new Folk(world, p.id, x, y, p.name), ring, open: false, cryAt: 0 });
    if (p.trail && !this.track) this.lay(p, p.trail);
  }

  /** 발자국: 처음 자리부터 그 사람 앞까지 바닥에 찍어 둔다. 다음에 지날 자리만 반짝인다 */
  private lay(p: PersonDef, trail: NonNullable<PersonDef['trail']>) {
    const { world } = this;
    const pts = [...trail, [p.x, p.y] as const].map(([x, y]) => at(x, y));
    let n = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const len = dist(a.x, a.y, b.x, b.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      for (let d = 0; d < len - 6; d += 13, n++) {
        const side = n % 2 ? 2.6 : -2.6;
        const x = a.x + Math.cos(ang) * d - Math.sin(ang) * side;
        const y = a.y + Math.sin(ang) * d + Math.cos(ang) * side;
        world.add.ellipse(x, y, 6, 3.4, 0x2e1a0c, n % 2 ? 0.78 : 0.6).setRotation(ang).setDepth(1.1);
      }
    }
    const glow = world.add.image(pts[0].x, pts[0].y, 'glow').setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45).setScale(0.6).setDepth(9000);
    if (!settings.lowFx) world.tweens.add({ targets: glow, alpha: 0.9, scale: 0.85, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    this.track = { p, i: 0, glow };
  }

  private updateTrack() {
    const t = this.track;
    if (!t) return;
    const pts = t.p.trail!;
    const { x, y } = this.world.player;
    // 앞쪽 자리를 건너뛰어도 이어진다
    for (let k = pts.length - 1; k >= t.i; k--) {
      const q = at(...(pts[k] as [number, number]));
      if (dist(x, y, q.x, q.y) > TRACK_NEAR) continue;
      if (t.i === 0) ui.toast(`👣 ${t.p.told ?? '발자국 발견'}. 작은 지도의 분홍 점을 따라 추적`, 'good');
      sfx('coin');
      t.i = k + 1;
      const next = pts[t.i] ?? [t.p.x, t.p.y];
      const n = at(next[0], next[1]);
      t.glow.setPosition(n.x, n.y).setVisible(t.i < pts.length);
      trace.at = { map: this.world.map.id, x: next[0], y: next[1], label: '발자국' };
      return;
    }
  }

  private endTrack(p: PersonDef) {
    if (this.track?.p !== p) return;
    this.world.tweens.killTweensOf(this.track.glow);
    this.track.glow.destroy();
    this.track = null;
  }

  /** 부탁의 자리 */
  private place(p: PersonDef) {
    const { world } = this;
    const e = p.errand;
    const { x, y } = at(e.x, e.y);
    const folk = e.thing === 'dog' ? new Folk(world, 'dog', x, y, e.name) : null;
    const piece = e.thing && e.thing !== 'dog' && world.textures.exists(e.thing.tex) ? e.thing : null;
    const img = piece ? tidy(world.add.image(x, y + 5, piece.tex, piece.frame)).setOrigin(0.5, 1).setScale(0.5).setTint(piece.tint ?? 0xffffff).setDepth(y) : null;
    const waves = e.waves ? new Waves(world, e.waves, x, y, (i, n) => ui.toast(`${eulReul(e.name)} 노리는 무리 접근 (${i + 1} / ${n})`, 'warn')) : null;
    const mark: Phaser.GameObjects.GameObject[] = [];
    if (!folk) {
      const glow = world.add.image(x, y, 'glow').setTint(0xffa8e0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setScale(0.7).setDepth(img ? y - 0.5 : 9000);
      mark.push(glow, world.add.text(x, y - 18, e.name, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffe9b0', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9001));
      if (img) mark.push(img);
      if (!settings.lowFx) world.tweens.add({ targets: glow, alpha: 0.95, scale: 0.95, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    }
    const sprite = folk?.sprite ?? world.add.sprite(x, y, 'px').setVisible(false);
    if (!waves) world.npcs.push({ id: 'errand', sprite });
    this.errands.push({ p, folk, waves, open: !waves, mark, sprite });
  }

  private drop(sprite: Phaser.GameObjects.Sprite) {
    this.world.npcs = this.world.npcs.filter((n) => n.sprite !== sprite);
  }

  /** 대화가 끝난 뒤 (ui/npc/people.ts 가 부른다) */
  private act(id: PersonId, what: 'follow' | 'saved' | 'found') {
    const { world } = this;
    if (what === 'found') {
      const i = this.errands.findIndex((e) => e.p.id === id);
      if (i < 0) return;
      const [e] = this.errands.splice(i, 1);
      for (const o of e.mark) {
        world.tweens.killTweensOf(o);
        o.destroy();
      }
      this.drop(e.sprite);
      if (e.folk) this.goHome(e.folk);
      return;
    }
    const i = this.waiting.findIndex((w) => w.p.id === id);
    if (what === 'follow') {
      if (i < 0) return;
      const [w] = this.waiting.splice(i, 1);
      this.drop(w.folk.sprite);
      this.endTrack(w.p);
      this.follow = { p: w.p, folk: w.folk, stopped: false, asked: false };
      const b = w.p.bring!;
      trace.at = { map: world.map.id, x: b.x, y: b.y, label: b.name };
      ui.toast(`「${b.name}」까지 동행 (작은 지도의 분홍 점). 요새로 바로 귀환해도 무방`, 'good');
      return;
    }
    trace.at = null;
    const folk = i >= 0 ? this.waiting.splice(i, 1)[0].folk : this.follow?.folk;
    this.follow = null;
    if (!folk) return;
    this.drop(folk.sprite);
    this.goHome(folk);
  }

  /** 요새 쪽(남쪽)으로 걸어가다 사라진다 */
  private goHome(folk: Folk) {
    this.leaving.push({ folk, x: folk.x + 10, y: folk.y + 60 });
    this.world.time.delayedCall(900, () => folk.leave(700));
  }

  /** 지도를 떠난다. 데려오던 사람과 요새로 가면 구한 것으로 친다 (쓰러져 돌아갈 때는 아니다) */
  depart(to: MapId) {
    if (to === 'town' && this.follow && !this.world.player.dead) cameHome.push(this.follow.p.id);
    trace.at = null;
  }

  update(time: number, delta: number) {
    const { world } = this;
    const { x: px, y: py } = world.player;
    const calm = !world.livingEnemies().some((e) => e.aggro && dist(e.x, e.y, px, py) < 150);
    this.updateTrack();
    for (const w of this.waiting) {
      const d = dist(px, py, w.folk.x, w.folk.y);
      w.ring?.update();
      if (!w.open && (!w.ring || w.ring.done)) {
        w.open = true;
        world.npcs.push({ id: w.p.id, sprite: w.folk.sprite });
        if (w.ring) ui.toast(`${w.p.name}에게 말 걸기`, 'good');
      }
      if (d < HEAR && d > 60 && (!w.ring || !w.open) && time > w.cryAt) {
        w.cryAt = time + 5000;
        world.floatAt(w.folk.x, w.folk.y - 32, w.p.cry, '#ffe9b0', 13);
      }
      if (d < 90) w.folk.face(px, py);
      w.folk.stand(time);
    }
    for (const e of this.errands) {
      e.waves?.update();
      if (!e.open && e.waves?.done) {
        e.open = true;
        world.npcs.push({ id: 'errand', sprite: e.sprite });
        ui.toast(`모두 격퇴. ${e.p.errand.name} 곁으로 이동`, 'good');
      }
      if (!e.folk) continue;
      e.folk.face(px, py);
      e.folk.stand(time);
    }
    this.leaving = this.leaving.filter((l) => l.folk.sprite.active);
    for (const l of this.leaving) l.folk.walk(time, delta, l.x, l.y, 60);
    this.lead(time, delta, calm);
  }

  private lead(time: number, delta: number, calm: boolean) {
    const f = this.follow;
    if (!f) return;
    const { world } = this;
    const { x: px, y: py } = world.player;
    if (!calm) {
      if (!f.stopped) world.floatAt(f.folk.x, f.folk.y - 32, f.p.hide ?? '…!', '#ffe9b0', 12);
      f.stopped = true;
      f.folk.stand(time);
      return;
    }
    f.stopped = false;
    const d = dist(px, py, f.folk.x, f.folk.y);
    if (d > LOST) {
      const s = world.openSpotNear(px, py, 16, 34) ?? { x: px, y: py };
      f.folk.moveTo(s.x, s.y);
    } else if (d > GAP) f.folk.walk(time, delta, px, py, d > 60 ? 130 : 92);
    else f.folk.stand(time);
    const b = at(f.p.bring!.x, f.p.bring!.y);
    if (!f.asked && dist(px, py, b.x, b.y) < ARRIVE && d < 80) {
      f.asked = true;
      ui.brought(f.p.id);
    }
  }
}
