/**
 * 밤의 사냥꾼의 특기. 바탕 몬스터의 움직임 위에 얹혀, 때가 되면 대신 움직인다 (수치는 data/hunters.ts).
 * 모든 공격은 붉은 예고가 먼저 뜬다.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { PLAYER } from '../../config';
import { HUNTERS, TRICK, type HunterDef } from '../../data/hunters';
import type { VariantId } from '../../data/variants';
import type { Enemy, EnemyTrick } from '../../entities/Enemy';
import type { Player } from '../../entities/Player';
import { fxOf } from '../../fx/fx';
import type { WorldScene } from '../WorldScene';

interface Pt { x: number; y: number }
interface Mark {
  /** 예고가 뜨는 때 · 터지는 때 */
  from: number;
  at: number;
  /** 예고가 뜰 때 자리를 정한다 */
  aim?: (p: Player) => void;
  draw: (g: Phaser.GameObjects.Graphics, k: number) => void;
  fire: (p: Player) => void;
}

const SHADE = 0xa884ff;

export class HunterTrick implements EnemyTrick {
  private readonly def: HunterDef;
  private readonly g: Phaser.GameObjects.Graphics;
  private nextAt = 0;
  private endAt = 0;
  private tiredUntil = 0;
  private marks: Mark[] = [];
  private burns: { x: number; y: number; r: number; until: number }[] = [];
  private burnAt = 0;
  private dark: Phaser.GameObjects.Image | null = null;
  /** 특기를 쓴 횟수 (자동 점검용) */
  used = 0;

  constructor(private readonly w: WorldScene, private readonly e: Enemy, id: VariantId) {
    this.def = HUNTERS[id]!;
    this.g = w.add.graphics().setDepth(2);
    e.beSteady();
  }

  get busy() {
    return this.endAt > 0;
  }

  private get late() {
    return this.e.hp <= this.e.maxHp / 2 ? 1 : 0;
  }

  /** true 면 바탕 몬스터는 이번에 움직이지 않는다 */
  tick(time: number, player: Player): boolean {
    const { e, g } = this;
    if (!this.nextAt) this.nextAt = time + TRICK.firstMs;
    g.clear();
    if (time < this.tiredUntil) {
      // 지친 동안: 발밑의 금빛 고리가 줄어든다
      const k = (this.tiredUntil - time) / TRICK.tiredMs;
      g.lineStyle(2, 0xffd27a, 0.9).strokeEllipse(e.x, e.y, 20 + 26 * k, 10 + 13 * k);
      this.burn(time, player);
      return true;
    }
    if (e.exposed) this.rested();
    if (!this.busy) {
      this.burn(time, player);
      if (time < this.nextAt || player.dead || Phaser.Math.Distance.Between(e.x, e.y, player.x, player.y) > 150) return false;
      this.begin(time);
      return true;
    }
    for (const m of [...this.marks]) {
      if (time < m.from) continue;
      if (m.aim) {
        m.aim(player);
        m.aim = undefined;
      }
      if (time < m.at) {
        m.draw(g, Phaser.Math.Clamp((time - m.from) / (m.at - m.from), 0, 1));
        continue;
      }
      this.marks.splice(this.marks.indexOf(m), 1);
      m.fire(player);
      if (!e.alive) return true;
    }
    this.burn(time, player);
    this.dark?.setPosition(player.x, player.y - 4);
    if (time >= this.endAt) this.finish(time);
    return true;
  }

  private begin(time: number) {
    const { e, w, def } = this;
    this.used++;
    e.drop();
    sfx(def.trick === 'vanish' ? 'dodge' : 'roar');
    w.floatAt(e.x, e.y - e.headRoom - 8, def.cry, '#c8b4ff', 14);
    this.endAt = this[def.trick](time) + 120;
    this.marks.sort((a, b) => a.at - b.at);
  }

  private finish(time: number) {
    this.endAt = 0;
    this.lift();
    this.show();
    this.tiredUntil = time + TRICK.tiredMs;
    this.nextAt = time + TRICK.tiredMs + TRICK.everyMs[this.late];
    this.e.exposed = true;
    this.e.exposeMult = TRICK.tiredMult;
    this.w.floatAt(this.e.x, this.e.y - this.e.headRoom - 8, '지쳤다! 지금!', '#ffd27a', 15);
  }

  private rested() {
    this.e.exposed = false;
    this.e.exposeMult = 1.6;
  }

  /** 싸움이 끊기거나 쓰러짐: 땅 위의 것을 모두 치운다 */
  stop() {
    this.marks = [];
    this.burns = [];
    this.endAt = this.tiredUntil = this.nextAt = 0;
    if (this.g.active) this.g.clear();
    this.lift();
    this.rested();
    this.show();
  }

  destroy() {
    this.marks = [];
    this.lift();
    this.g.destroy();
  }

  // ---------- 특기 ----------

  /** 그림자 고블린: 사라졌다가 곁에서 내려친다 */
  private vanish(time: number) {
    const c = TRICK.vanish;
    const n = c.n[this.late];
    this.hide();
    for (let i = 0; i < n; i++) {
      const from = time + c.hideMs + i * (c.windup + 450);
      let at: Pt = this.e;
      this.marks.push({
        from,
        at: from + c.windup,
        aim: (p) => {
          at = this.near(p, 18, 30);
          this.appear(at);
          this.e.swing(c.windup * 1.25, Math.atan2(p.y - at.y, p.x - at.x));
        },
        draw: (g, k) => this.circle(g, at.x, at.y, c.radius, k),
        fire: (p) => {
          this.boom(at, c.radius);
          this.hitCircle(p, at, c.radius, c.mult);
          if (i < n - 1) this.hide();
        },
      });
    }
    return time + c.hideMs + n * c.windup + (n - 1) * 450;
  }

  /** 달그림자 늑대: 그림자들이 차례로 가로지르고, 마지막에 본모습이 선다 */
  private phantoms(time: number) {
    const c = TRICK.phantoms;
    const n = c.n[this.late];
    const frame = { key: this.e.texture.key, name: this.e.frame.name };
    this.hide();
    let turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const from = time + c.hideMs + i * c.gapMs;
      let a: Pt = this.e;
      let b: Pt = this.e;
      this.marks.push({
        from,
        at: from + c.windup,
        aim: (p) => {
          turn += Phaser.Math.DegToRad(100 + Math.random() * 40);
          const c1 = Math.cos(turn) * c.reach;
          const s1 = Math.sin(turn) * c.reach;
          a = { x: p.x - c1, y: p.y - s1 };
          b = { x: p.x + c1, y: p.y + s1 };
        },
        draw: (g, k) => this.line(g, a, b, c.width, k),
        fire: (p) => {
          sfx('dodge');
          const ghost = this.w.add.image(a.x, a.y, frame.key, frame.name).setOrigin(this.e.originX, this.e.originY).setScale(this.e.size).setTint(SHADE).setAlpha(0.75).setFlipX(b.x < a.x).setDepth(a.y);
          this.w.tweens.add({ targets: ghost, x: b.x, y: b.y, alpha: 0.15, duration: 210, onComplete: () => ghost.destroy() });
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len;
          const off = Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / len;
          if (t > 0 && t < len && off < c.width / 2 + PLAYER.radius) this.hurt(p, c.mult, a);
          if (i === n - 1) this.appear(this.near(p, 34, 56));
        },
      });
    }
    return time + c.hideMs + (n - 1) * c.gapMs + c.windup;
  }

  /** 밤안개 마녀: 어둠을 내리고 서 있는 자리마다 저주를 떨어뜨린다. 마녀는 그대로 있어서 때릴 수 있다 */
  private curtain(time: number) {
    const c = TRICK.curtain;
    const n = c.n[this.late];
    this.dark = this.w.add.image(this.w.player.x, this.w.player.y, 'fog').setDepth(9490).setScale(7).setTint(0x9078c0).setAlpha(0);
    this.w.tweens.add({ targets: this.dark, alpha: 0.85, duration: c.fadeMs });
    this.e.swing(c.fadeMs * 2, Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const from = time + c.fadeMs + i * c.gapMs;
      let at: Pt = this.e;
      this.marks.push({
        from,
        at: from + c.windup,
        aim: (p) => {
          at = { x: p.x, y: p.y };
        },
        draw: (g, k) => this.circle(g, at.x, at.y, c.radius, k),
        fire: (p) => {
          this.boom(at, c.radius);
          this.hitCircle(p, at, c.radius, c.mult);
        },
      });
    }
    return time + c.fadeMs + (n - 1) * c.gapMs + c.windup;
  }

  /** 밤불 드레이크: 끊긴 데가 있는 불 고리로 둘러싼 뒤 가운데를 터뜨린다 */
  private nightfire(time: number) {
    const c = TRICK.nightfire;
    const n = c.n[this.late];
    const step = (Math.PI * 2) / c.count;
    for (let i = 0; i < n; i++) {
      const from = time + 250 + i * (c.blastMs + 250);
      let mid: Pt = this.e;
      let dots: Pt[] = [];
      this.marks.push({
        from,
        at: from + c.windup,
        aim: (p) => {
          mid = { x: p.x, y: p.y };
          // 끊긴 쪽은 걸어 나갈 수 있는 땅으로
          const out = this.w.openSpotNear(p.x, p.y, c.ring - 4, c.ring + 8);
          const open = out ? Math.atan2(out.y - p.y, out.x - p.x) : Math.random() * Math.PI * 2;
          dots = Array.from({ length: c.count - c.gap }, (_, k) => open + ((c.gap + 1) / 2 + k) * step).map((a) => ({ x: p.x + Math.cos(a) * c.ring, y: p.y + Math.sin(a) * c.ring }));
          this.e.swing(c.windup * 1.7, Math.atan2(p.y - this.e.y, p.x - this.e.x));
        },
        draw: (g, k) => {
          for (const d of dots) this.circle(g, d.x, d.y, c.dot, k);
        },
        fire: (p) => {
          sfx('explode');
          for (const d of dots) {
            if (Math.hypot(p.x - d.x, p.y - d.y) < c.dot + PLAYER.radius) this.hurt(p, c.burnMult, d);
            this.burns.push({ ...d, r: c.dot, until: this.w.time.now + c.burnMs });
          }
        },
      });
      this.marks.push({
        from: from + c.windup * 0.6,
        at: from + c.blastMs,
        draw: (g, k) => this.circle(g, mid.x, mid.y, c.blast, k),
        fire: (p) => {
          sfx('explode');
          fxOf(this.w).explode(mid.x, mid.y - 2, c.blast, 'fire', 0x40e0c8);
          this.hitCircle(p, mid, c.blast, c.mult);
        },
      });
    }
    return time + 250 + n * c.blastMs + (n - 1) * 250;
  }

  // ---------- 도우미 ----------

  private burn(time: number, p: Player) {
    this.burns = this.burns.filter((b) => time < b.until);
    for (const b of this.burns) {
      const f = 0.75 + 0.25 * Math.sin(time * 0.02 + b.x);
      this.g.fillStyle(0x1fa890, 0.4).fillCircle(b.x, b.y, b.r);
      this.g.fillStyle(0x7affea, 0.75).fillTriangle(b.x - 7, b.y + 3, b.x + 7, b.y + 3, b.x + Math.sin(time * 0.011 + b.y) * 3, b.y - 17 * f);
      this.g.fillStyle(0xeafffa, 0.85).fillTriangle(b.x - 3, b.y + 3, b.x + 3, b.y + 3, b.x, b.y - 8 * f);
      if (time >= this.burnAt && Math.hypot(p.x - b.x, p.y - b.y) < b.r) {
        this.burnAt = time + 700;
        if (!p.dead) p.hurtTrap(Math.round(this.e.stats.atk * TRICK.nightfire.burnMult), b.x, b.y);
      }
    }
  }

  private near(p: Pt, min: number, max: number): Pt {
    return this.w.openSpotNear(p.x, p.y, min, max) ?? { x: p.x, y: p.y };
  }

  private hurt(p: Player, mult: number, from: Pt) {
    if (!p.dead) p.hurt(Math.round(this.e.stats.atk * mult), from.x, from.y);
  }

  private hitCircle(p: Player, at: Pt, r: number, mult: number) {
    if (Math.hypot(p.x - at.x, p.y - at.y) <= r + PLAYER.radius) this.hurt(p, mult, at);
  }

  private boom(at: Pt, r: number) {
    sfx('slam');
    fxOf(this.w).play('shock', 'violet', at.x, at.y, { size: r * 2.1, depth: 1.8 });
  }

  private circle(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, k: number) {
    g.fillStyle(0xff3030, 0.2).fillCircle(x, y, r);
    g.fillStyle(0xff3030, 0.35).fillCircle(x, y, r * k);
    g.lineStyle(1, 0xff5050, 1).strokeCircle(x, y, r);
  }

  private line(g: Phaser.GameObjects.Graphics, a: Pt, b: Pt, width: number, k: number) {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / len) * (width / 2);
    const ny = ((b.x - a.x) / len) * (width / 2);
    const quad = (t: number) => {
      const e = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      return [{ x: a.x + nx, y: a.y + ny }, { x: a.x - nx, y: a.y - ny }, { x: e.x - nx, y: e.y - ny }, { x: e.x + nx, y: e.y + ny }];
    };
    g.fillStyle(0xff3030, 0.2).fillPoints(quad(1), true);
    g.fillStyle(0xff3030, 0.35).fillPoints(quad(k), true);
    g.lineStyle(1, 0xff5050, 1).strokePoints(quad(1), true);
  }

  private puff() {
    fxOf(this.w).dust(this.e.x, this.e.y, 6);
  }

  private hide() {
    this.puff();
    this.e.veil(true);
  }

  private appear(at: Pt) {
    this.e.setPosition(at.x, at.y);
    this.show();
    this.puff();
  }

  private show() {
    if (this.e.alive && this.e.active) this.e.veil(false);
  }

  private lift() {
    const d = this.dark;
    this.dark = null;
    if (d) this.w.tweens.add({ targets: d, alpha: 0, duration: 350, onComplete: () => d.destroy() });
  }
}
