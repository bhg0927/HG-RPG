import { setMusicHeat } from '../audio/music';
import { VARIANTS } from '../data/variants';
import type { Enemy } from '../entities/Enemy';
import { HEAT_AT } from '../systems/cinema';
import { BossCinema } from './hud/bossCinema';
import { phaseAt } from '../systems/daytime';
import { titleName } from '../systems/titles';
import Phaser from 'phaser';
import { UI } from '../config';
import { EV, type FloatKind } from '../events';
import { controls, settings } from '../input/controls';
import { currentMain, run, stats, weaponType } from '../state/game';
import { MAINS } from '../data/mains';
import { applyDeadZone } from '../systems/combat';
import { comboExpBonus, powerOf } from '../systems/growth';
import { expToNext } from '../systems/progression';
import { giftReady } from '../systems/mainRunes';
import { pointsLeft } from '../systems/skills';
import { TECHS } from '../data/techs';
import { currentTech } from '../entities/player/moveset';
import { canRecall } from '../systems/travel';
import { currentGoal } from '../systems/journal';
import { ui } from '../ui/ui';
import { HudView, type BtnId } from '../ui/hud';
import { Minimap, openBigMap } from '../ui/minimap';
import { iconHtml, lootHtml } from '../ui/icons';
import { pixelIcon } from '../ui/pixelIcons';
import { ULT, ULT_FX, ultUnlocked } from '../data/ult';
import { auxUnlocked } from '../data/aux';
import type { WorldScene } from './WorldScene';
import { isForest } from './lpcForest';
import { isVolcano } from './lpcVolcano';
import { isSwamp } from './lpcSwamp';

/** 누르는 자리. 보이는 모양은 ui/hud.ts */
interface Button {
  id: BtnId;
  x: number;
  y: number;
  r: number;
  on: boolean;
  pointerId: number | null;
}

const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const DPR = Math.min(3, window.devicePixelRatio || 1);
const DEBUG = new URLSearchParams(location.search).has('debug');

/** CSS env(safe-area-inset-*) 값 읽기 (아이폰 노치·홈 막대) */
function safeInsets() {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const r = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  probe.remove();
  return r;
}

/**
 * 화면 위 조작 UI: 조이스틱, 버튼, 체력·경험치, 보스 체력, 지역 이름, 떠오르는 숫자.
 */
/** 보스마다의 빛. 붉은색은 체력이 낮다는 표시라 쓰지 않는다 */
const HEAT_COLOR: Partial<Record<string, number>> = { chief: 0xffb03a, bigwolf: 0x8ac0ff, golem: 0xb08aff, giant: 0x9be05a, hydra: 0x8aff6a, dragon: 0xffa020 };

/** 연출 중에 눌린 버튼이 끝나자마자 나가지 않게 (누르고 있는 이동 · 공격은 그대로) */
const resetQueued = () => Object.assign(controls, { dodgeQueued: false, skillQueued: false, auxQueued: false, ultQueued: false, potionQueued: false, recallQueued: false, interactQueued: false });

export class HudScene extends Phaser.Scene {
  private world!: WorldScene;
  private view!: HudView;
  private minimap!: Minimap;
  /** 귀환 시전 막대 */
  private castGfx!: Phaser.GameObjects.Graphics;
  private joyPointer: number | null = null;
  private joyBase = { x: 0, y: 0 };
  private joyGfx!: Phaser.GameObjects.Graphics;
  private attackBtn!: Button;
  private dodgeBtn!: Button;
  private skillBtn!: Button;
  private auxBtn!: Button;
  private ultBtn!: Button;
  private potionBtn!: Button;
  private menuBtn!: Button;
  private recallBtn!: Button;
  private buttons: Button[] = [];
  /** 맞으면 붉어지는 화면 가장자리 */
  private vignette!: Phaser.GameObjects.Image;
  private hurtGlow = 0;
  /** 보스 등장 연출 */
  private letterbox!: Phaser.GameObjects.Graphics;
  private bossIntroName!: Phaser.GameObjects.Text;
  private bossIntroSub!: Phaser.GameObjects.Text;
  private bossIntroSeen = -1;
  private cinema!: BossCinema;
  /** 보스가 달아올랐을 때의 화면 가장자리 빛 */
  private heat!: Phaser.GameObjects.Image;
  private heatOf: Enemy | null = null;
  private rivalAt = 0;
  private readonly rivalSeen = new WeakSet<Enemy>();
  private toastTop = false;
  private introP = { v: 0, lines: 0 };
  private shownPower = -1;
  private shownCombo = 0;
  private fpsText!: Phaser.GameObjects.Text;
  private mood!: Phaser.GameObjects.Image;
  private seenEntry = -1;
  private top = 10;
  private bottomInset = 0;

  constructor() {
    super('hud');
  }

  private txt(x: number, y: number, s: string, size: number, color = '#ffffff') {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#000000', strokeThickness: Math.max(2, size / 6) })
      .setResolution(DPR);
  }

  private makeButton(id: BtnId): Button {
    const b: Button = { id, x: 0, y: 0, r: 10, on: true, pointerId: null };
    this.buttons.push(b);
    return b;
  }

  /** 16px 도트 그림을 다듬어 버튼에 넣는다 */
  private icon(id: BtnId, key: string) {
    this.view.icon(id, key, () => `<img src="${pixelIcon(key)}" alt="">`);
  }

  private toggle(b: Button, on: boolean) {
    b.on = on;
    this.view.show(b.id, on);
  }

  create() {
    this.world = this.scene.get('world') as WorldScene;
    this.input.addPointer(3);
    this.buttons = [];

    // 화면 가장자리를 살짝 어둡게, 왼쪽 위에서 햇볕 (새 그림 지도에서만)
    this.mood = this.add.image(0, 0, 'hud-mood').setOrigin(0, 0).setDepth(-10).setVisible(false);
    // 화면 가장자리 붉은 기운 (버튼보다 아래)
    if (!this.textures.exists('vignette')) {
      const tex = this.textures.createCanvas('vignette', 256, 256)!;
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(128, 128, 70, 128, 128, 182);
      grad.addColorStop(0, 'rgba(255,40,30,0)');
      grad.addColorStop(0.7, 'rgba(200,20,20,0.55)');
      grad.addColorStop(1, 'rgba(150,0,0,0.95)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      tex.refresh();
    }
    this.vignette = this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0);
    if (!this.textures.exists('heat')) {
      const tex = this.textures.createCanvas('heat', 128, 128)!;
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(64, 64, 40, 64, 64, 91);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      tex.refresh();
    }
    this.heat = this.add.image(0, 0, 'heat').setOrigin(0).setAlpha(0).setVisible(false).setDepth(-9);
    this.cinema = new BossCinema(this.world);
    const drop = () => {
      this.cinema.drop();
      this.view.cinema(false);
    };
    this.world.events.on('shutdown', drop);
    this.events.once('shutdown', () => this.world.events.off('shutdown', drop));
    this.input.keyboard?.on('keydown', () => this.cinema.skip(this.time.now) && this.endIntro(true));
    this.letterbox = this.add.graphics();
    this.bossIntroName = this.txt(0, 0, '', 24, '#ffd0c0').setOrigin(0.5).setAlpha(0);
    this.bossIntroSub = this.txt(0, 0, '', 12, '#ff8a70').setOrigin(0.5).setAlpha(0);

    this.joyGfx = this.add.graphics();
    this.castGfx = this.add.graphics();
    this.view = new HudView();
    this.minimap = new Minimap(this.view.root);
    this.attackBtn = this.makeButton('attack');
    this.dodgeBtn = this.makeButton('dodge');
    this.skillBtn = this.makeButton('skill');
    this.auxBtn = this.makeButton('aux');
    this.ultBtn = this.makeButton('ult');
    this.potionBtn = this.makeButton('potion');
    this.menuBtn = this.makeButton('menu');
    this.recallBtn = this.makeButton('recall');
    this.icon('dodge', 'ico-dodge');
    this.icon('menu', 'ico-menu');
    this.icon('recall', 'ico-recall');
    this.view.icon('potion', 'potion', () => lootHtml('potion'));
    this.view.badge('recall', '귀환');

    this.fpsText = this.txt(0, 0, '', 10, '#9fb0a0').setOrigin(1, 0).setVisible(DEBUG);

    this.layout();
    this.scale.on('resize', this.layout, this);

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    const ge = this.game.events;
    ge.on(EV.float, this.showFloat, this);
    ge.on(EV.hurt, (ratio: number) => {
      this.hurtGlow = Math.min(1, Math.max(this.hurtGlow, 0.45 + ratio * 3));
    });
    const ult = (name: string, color: number) => {
      this.view.hideZone();
      this.view.ult(name, color);
    };
    ge.on(EV.ult, ult);
    this.events.once('shutdown', () => {
      ge.off(EV.ult, ult);
      ge.off(EV.float, this.showFloat, this);
    });
    ge.on(EV.modal, () => this.releaseAll());
  }

  private layout() {
    const w = this.scale.width;
    const h = this.scale.height;
    const inset = safeInsets();
    this.top = Math.max(10, inset.top + 6);
    this.bottomInset = inset.bottom;
    const s = Phaser.Math.Clamp(Math.min(w, h * 0.6) / 390, 0.8, 1.4);
    const bottom = h - 26 * s - this.bottomInset;
    const right = w - 22 * s;

    const place = (b: Button, x: number, y: number, r: number) => {
      Object.assign(b, { x, y, r });
      this.view.place(b.id, x, y, r);
    };
    // 엄지가 닿는 부채꼴: 공격을 가운데 두고 자주 쓰는 것부터 가까이
    const ar = 46 * s;
    place(this.attackBtn, right - ar, bottom - ar - 12 * s, ar);
    const around = (b: Button, deg: number, dist: number, r: number) => place(b, this.attackBtn.x + Math.cos((deg * Math.PI) / 180) * dist * s, this.attackBtn.y + Math.sin((deg * Math.PI) / 180) * dist * s, r * s);
    around(this.dodgeBtn, 166, 88, 31);
    around(this.auxBtn, 215, 86, 27);
    around(this.skillBtn, 266, 88, 31);
    around(this.potionBtn, 188, 146, 23);
    around(this.ultBtn, 278, 164, 33);
    this.view.setTop(this.top);
    this.minimap.place(11, this.top + 96);
    place(this.menuBtn, w - 32, this.top + 21, 22);
    place(this.recallBtn, w - 32, this.top + 74, 20);
    this.view.placeClock(w - 32, this.top + 124);

    this.mood.setDisplaySize(w, h);
    this.vignette.setDisplaySize(w, h);
    this.heat.setDisplaySize(w, h);
    this.bossIntroName.setPosition(w / 2, h * 0.79);
    this.bossIntroSub.setPosition(w / 2, h * 0.79 - 24);
    this.fpsText.setPosition(w - 60, this.top + 6);
  }

  // ---------- 터치 ----------
  private hitButton(p: Phaser.Input.Pointer): Button | null {
    for (const b of this.buttons) {
      if (!b.on) continue;
      if (Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y) <= b.r * 1.25) return b;
    }
    return null;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (ui.isOpen() || !this.world.ready || !this.world.player) return;
    if (this.cinema.on) {
      if (this.cinema.skip(this.time.now)) this.endIntro(true);
      return;
    }
    if (this.world.open && this.minimap.hit(p.x, p.y)) {
      openBigMap(this.world);
      return;
    }
    const btn = this.hitButton(p);
    if (btn) {
      if (btn === this.menuBtn) {
        ui.openMenu();
        return;
      }
      if (btn === this.recallBtn) {
        controls.recallQueued = true;
        return;
      }
      btn.pointerId = p.id;
      this.view.press(btn.id, true);
      if (btn === this.attackBtn) {
        if (controls.interact) controls.interactQueued = true;
        else controls.attackHeld = true;
      }
      if (btn === this.dodgeBtn) controls.dodgeQueued = true;
      if (btn === this.skillBtn) controls.skillQueued = true;
      if (btn === this.auxBtn) controls.auxQueued = true;
      if (btn === this.ultBtn) controls.ultQueued = true;
      if (btn === this.potionBtn) controls.potionQueued = true;
      return;
    }
    if (this.joyPointer === null && p.x < this.scale.width * 0.6 && p.y > this.top + 60) {
      this.joyPointer = p.id;
      this.joyBase = { x: p.x, y: p.y };
      this.updateJoy(p);
    }
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (p.id === this.joyPointer) this.updateJoy(p);
  }

  private onUp(p: Phaser.Input.Pointer) {
    if (p.id === this.joyPointer) {
      this.joyPointer = null;
      controls.moveX = 0;
      controls.moveY = 0;
      this.joyGfx.clear();
    }
    for (const b of this.buttons) {
      if (b.pointerId === p.id) {
        b.pointerId = null;
        this.view.press(b.id, false);
        if (b === this.attackBtn) controls.attackHeld = false;
      }
    }
  }

  private updateJoy(p: Phaser.Input.Pointer) {
    const R = UI.joystickRadius;
    let dx = p.x - this.joyBase.x;
    let dy = p.y - this.joyBase.y;
    const len = Math.hypot(dx, dy);
    if (len > R * 1.4) {
      const k = (len - R * 1.4) / len;
      this.joyBase.x += dx * k;
      this.joyBase.y += dy * k;
      dx = p.x - this.joyBase.x;
      dy = p.y - this.joyBase.y;
    }
    const v = applyDeadZone(dx / R, dy / R, UI.joystickDeadZone);
    controls.moveX = v.x;
    controls.moveY = v.y;

    const kl = Math.min(R, Math.hypot(dx, dy));
    const ka = Math.atan2(dy, dx);
    const g = this.joyGfx;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillCircle(this.joyBase.x, this.joyBase.y, R);
    g.lineStyle(2, 0xffffff, 0.45).strokeCircle(this.joyBase.x, this.joyBase.y, R);
    g.fillStyle(0xffffff, 0.6).fillCircle(this.joyBase.x + Math.cos(ka) * kl, this.joyBase.y + Math.sin(ka) * kl, R * 0.42);
  }

  private releaseAll() {
    this.joyPointer = null;
    this.joyGfx?.clear();
    for (const b of this.buttons) {
      b.pointerId = null;
      this.view.press(b.id, false);
    }
    controls.moveX = 0;
    controls.moveY = 0;
    controls.attackHeld = false;
  }

  // ---------- 표시 ----------
  private showFloat(x: number, y: number, text: string, color: string, size: number, kind: FloatKind = 'text') {
    const t = this.txt(x, y, text, size, color).setOrigin(0.5);
    if (kind === 'crit') {
      // 치명타: 크게 튀어나와 흔들리고, 잠깐 머물다 떠오른다
      t.setScale(2.2).setAngle(Phaser.Math.Between(-12, 12)).setStroke('#5a1a00', Math.max(3, size / 5));
      this.tweens.add({ targets: t, scale: 1, angle: 0, duration: 160, ease: 'Back.easeOut' });
      this.tweens.add({ targets: t, x: x + Phaser.Math.Between(-3, 3), duration: 40, yoyo: true, repeat: 2, delay: 160 });
      this.tweens.add({ targets: t, y: y - 34, alpha: 0, duration: 520, delay: 380, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
    } else if (kind === 'dmg' || kind === 'hurt') {
      // 피해 숫자: 톡 튀어나와 옆으로 살짝 날아간다
      const dx = Phaser.Math.Between(-14, 14);
      t.setScale(1.5);
      this.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Quad.easeOut' });
      this.tweens.add({ targets: t, x: x + dx, y: y - (kind === 'hurt' ? 22 : 26), duration: 650, ease: 'Cubic.easeOut' });
      this.tweens.add({ targets: t, alpha: 0, duration: 250, delay: 420, onComplete: () => t.destroy() });
    } else {
      this.tweens.add({
        targets: t,
        y: y - 30,
        alpha: 0,
        duration: 750,
        ease: 'Cubic.easeOut',
        onComplete: () => t.destroy(),
      });
    }
  }

  /** 보스 등장: 위아래 검은 띠 + 큰 이름 */
  private bossIntro(boss: Enemy) {
    const plan = this.cinema.play(boss, this.time.now);
    const { name } = boss.stats;
    const hold = plan.total - 800;
    const [main, sub] = name.includes('「') ? [name.slice(name.indexOf('「')), name.slice(0, name.indexOf('「')).trim()] : [name, ''];
    this.view.cinema(true);
    // 지역 이름과 겹치지 않게 먼저 치운다
    this.view.hideZone();
    this.bossIntroName.setText(main);
    this.bossIntroSub.setText(sub ? `— ${sub} —` : '— 보스 —');
    this.tweens.killTweensOf([this.introP, this.bossIntroName, this.bossIntroSub]);
    this.introP.v = 0;
    this.tweens.add({ targets: this.introP, v: 1, duration: 350, ease: 'Cubic.easeOut', yoyo: true, hold: plan.total - 700 });
    this.bossIntroName.setAlpha(0).setScale(1.4);
    this.bossIntroSub.setAlpha(0);
    this.tweens.add({ targets: this.bossIntroName, alpha: 1, scale: 1, duration: 260, delay: 100, ease: 'Back.easeOut', yoyo: true, hold: Math.max(200, hold) });
    this.tweens.add({ targets: this.bossIntroSub, alpha: 1, duration: 200, delay: 160, yoyo: true, hold: Math.max(200, hold) });
  }

  /** 연출이 끝나거나 건너뛰면 띠와 이름을 걷는다 */
  private endIntro(skipped: boolean) {
    this.view.cinema(false);
    resetQueued();
    if (!skipped) return;
    this.tweens.killTweensOf([this.introP, this.bossIntroName, this.bossIntroSub]);
    this.tweens.add({ targets: this.introP, v: 0, duration: 160 });
    this.tweens.add({ targets: [this.bossIntroName, this.bossIntroSub], alpha: 0, duration: 300, delay: 350 });
  }

  /** 보스 체력이 절반 아래: 음악이 거세지고 화면 가장자리가 보스의 빛으로 물든다 */
  private bossHeat(boss: Enemy | null) {
    const hot = !!boss && boss.alive && boss.aggro && boss.hp <= boss.maxHp * HEAT_AT;
    setMusicHeat(hot);
    if (hot && this.heatOf !== boss) {
      this.heatOf = boss;
      const c = Phaser.Display.Color.IntegerToColor(HEAT_COLOR[boss.kind] ?? 0xffb050);
      this.heat.setTint(c.color);
      if (!settings.lowFx) this.world.cameras.main.flash(320, c.red * 0.6, c.green * 0.6, c.blue * 0.6);
    } else if (!hot && boss && this.heatOf !== boss) this.heat.setAlpha(0); // 새로 만난 보스에 지난 빛이 남지 않게
    const to = hot ? (settings.lowFx ? 0.3 : 0.38 + 0.1 * Math.sin(this.time.now * 0.004)) : 0;
    this.heat.setAlpha(Phaser.Math.Linear(this.heat.alpha, to, 0.08)).setVisible(this.heat.alpha > 0.01 || hot);
  }

  /** 넓은 지역의 강적과 밤의 사냥꾼: 이름 자막만 (한 마리에 한 번) */
  private rivals(world: WorldScene) {
    if (!world.open || this.time.now < this.rivalAt) return;
    this.rivalAt = this.time.now + 250;
    for (const e of world.livingEnemies()) {
      const v = e.aggro && e.variant ? VARIANTS[e.variant] : null;
      if (!v || !(v.king || v.hunter) || this.rivalSeen.has(e)) continue;
      this.rivalSeen.add(e);
      this.view.zone(v.name, v.king ? '— 지역의 강적 —' : '— 밤의 강적 —');
    }
  }

  private drawOverlays() {
    const w = this.scale.width;
    const h = this.scale.height;
    // 맞은 직후 붉게 → 빠르게 사라짐. 체력이 낮으면 은은하게 맥박
    this.hurtGlow = Math.max(0, this.hurtGlow - this.game.loop.delta / 450);
    const low = run.hp > 0 && run.hp <= stats().maxHp * 0.3 ? 0.18 + 0.12 * Math.sin(this.time.now * 0.008) : 0;
    this.vignette.setAlpha(Math.min(0.85, Math.max(this.hurtGlow * (settings.lowFx ? 0.6 : 1), low)));
    // 보스 등장 띠
    const g = this.letterbox;
    g.clear();
    const bar = h * 0.09 * this.introP.v;
    if (bar > 0.5) {
      g.fillStyle(0x000000, 0.85).fillRect(0, 0, w, bar).fillRect(0, h - bar, w, bar);
      const lw = (w * 0.36) * this.introP.v;
      g.lineStyle(1, 0xff6a50, 0.9 * this.introP.v);
      g.lineBetween(w / 2 - 20 - lw, h * 0.79, w / 2 - this.bossIntroName.width / 2 - 8, h * 0.79);
      g.lineBetween(w / 2 + this.bossIntroName.width / 2 + 8, h * 0.79, w / 2 + 20 + lw, h * 0.79);
    }
  }

  update() {
    const world = this.world;
    if (!world.ready) return; // 다음 지도의 그림을 올리는 중
    const player = world.player;
    const s = run.save;
    const st = stats();

    // 스킬 포인트가 남으면 메뉴 버튼에 별
    // 수첩에 새 목표가 생기면 !
    const star = pointsLeft(s.level, s.skills) > 0 || giftReady(s.techs, s.level) ? '★' : s.journalSeen !== currentGoal(s.flags, s.deepest).id ? '!' : '';
    this.view.badge('menu', star);

    // 귀환 버튼은 요새 밖에서만
    const showRecall = !!world.map && canRecall(world.map.id, world.map.safe);
    this.toggle(this.recallBtn, showRecall);

    const rp = world.recallProgress?.() ?? 0;
    const rb = this.recallBtn;
    this.castGfx.clear();
    if (showRecall && rp > 0) {
      this.castGfx.lineStyle(4, 0xbfe2ff, 1);
      this.castGfx.beginPath();
      this.castGfx.arc(rb.x, rb.y, rb.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rp, false);
      this.castGfx.strokePath();
    }

    // 지역 이름
    if (world.entryCount !== this.seenEntry && world.map) {
      this.seenEntry = world.entryCount;
      const zone = world.open?.area.name ?? world.map.name;
      this.view.zone(run.zoneLv > 0 && !run.elevated ? `${zone} · Lv ${run.zoneLv}` : zone, world.map.level ?? '');
    }
    // 보스가 처음 깨어날 때 등장 연출 (지도에 들어올 때마다 한 번)
    const wakeBoss = world.boss;
    // 들어서자마자 깨어나는 보스는 화면이 다 밝아진 뒤에 (월드를 멈추면 밝아지는 것도 멈춘다)
    if (wakeBoss && wakeBoss.alive && wakeBoss.aggro && !world.cameras.main.fadeEffect.isRunning && this.bossIntroSeen !== world.entryCount) {
      this.bossIntroSeen = world.entryCount;
      this.bossIntro(wakeBoss);
    }
    if (this.cinema.on && ui.isOpen()) {
      if (this.cinema.skip(Infinity)) this.endIntro(true);
    } else if (this.cinema.update(this.time.now)) this.endIntro(false);
    this.bossHeat(world.boss);
    this.rivals(world);
    this.minimap.update(world, this.time.now);
    this.drawOverlays();
    // 알림이 캐릭터를 가리지 않게: 캐릭터가 화면 아래쪽이면 알림을 위로 (오락가락하지 않게 여유를 둔다)
    if (player && world.map) {
      const cam = world.cameras.main;
      const sy = (player.y - cam.worldView.y) * cam.zoom / this.scale.height;
      if (sy > 0.56 && !this.toastTop) ui.toastSide((this.toastTop = true));
      else if (sy < 0.46 && this.toastTop) ui.toastSide((this.toastTop = false));
    }

    this.mood.setVisible(world.map?.art === 'lpc');
    this.mood.setAlpha(1 - 0.75 * Math.max(world.daylight?.dark ?? 0, world.sky?.gloom ?? 0));
    this.view.clock(phaseAt(s.clock));
    const mood = world.map && isVolcano(world.map) ? 'hud-mood-volcano' : world.map?.floor === 'w' ? 'hud-mood-dark' : world.map && isForest(world.map) ? 'hud-mood-forest' : world.map && isSwamp(world.map) ? 'hud-mood-swamp' : 'hud-mood';
    if (this.mood.visible && this.mood.texture.key !== mood) this.mood.setTexture(mood).setDisplaySize(this.scale.width, this.scale.height);
    const power = powerOf(st);
    // 상태창 (전투력이 바뀌면 얼마나 바뀌었는지도)
    if (power !== this.shownPower) {
      if (this.shownPower >= 0) this.view.powerChange(power - this.shownPower);
      this.shownPower = power;
    }
    this.view.status({ level: s.level, hp: run.hp, maxHp: st.maxHp, mana: run.mana, maxMana: st.maxMana, exp: Phaser.Math.Clamp(s.exp / expToNext(s.level), 0, 1), gold: s.gold, power, title: titleName(s.title) });

    // 연속 처치
    const combo = world.combo;
    if (combo !== this.shownCombo) {
      this.view.combo(combo, `경험치 +${Math.round(comboExpBonus(combo) * 100)}%`);
      this.shownCombo = combo;
    }
    this.view.comboFading(combo >= 3 && world.comboUntil - world.time.now < 1200);

    // 무기에 따라 공격·기술 아이콘
    const wt = weaponType();
    this.icon('skill', TECHS[currentTech()].icon);

    // 보조 기술: 고른 기술 그림, 아직 못 쓰면 숨김
    const auxOn = auxUnlocked(s.aux, s.level);
    this.toggle(this.auxBtn, auxOn);
    if (auxOn) this.icon('aux', `ico-${s.aux}`);
    // 필살기: 무기마다 다르다
    const ultOn = ultUnlocked(s.level);
    this.toggle(this.ultBtn, ultOn);
    if (ultOn) this.icon('ult', ULT[wt].icon);

    // 보스 체력
    const boss = world.boss;
    this.view.boss(boss && boss.alive && boss.aggro ? { name: boss.enraged ? `${boss.stats.name} · 광폭` : boss.stats.name, ratio: Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1), enraged: boss.enraged } : null);

    // 버튼 글자·쿨타임
    const main = currentMain();
    const dry = !!main && !!player?.manaDry;
    this.view.manaRing(main && !controls.interact ? run.mana / st.maxMana : null, dry && !controls.interact);
    if (controls.interact) this.icon('attack', 'ico-talk');
    else if (main && !dry) this.icon('attack', MAINS[main].icon);
    else if (s.equip.weapon) {
      const base = s.equip.weapon.base;
      this.view.icon('attack', base, () => iconHtml(base));
    } else this.icon('attack', `ico-${wt}`);
    this.view.badge('potion', String(s.potions));
    if (player && !player.dead) {
      const cd = player.cooldowns();
      this.view.cooldown('dodge', cd.dodge.ratio, 0);
      this.view.cooldown('skill', cd.skill.ratio, cd.skill.left);
      this.view.prime('skill', cd.skill.ratio <= 0 && world.combat.primed);
      this.view.cooldown('aux', cd.aux.ratio, cd.aux.left);
      this.view.cooldown('ult', s.ultCd / ULT_FX.cooldownMs, s.ultCd);
      this.view.dim('potion', s.potions <= 0);
    }
    this.fpsText.setText(`${Math.round(this.game.loop.actualFps)} fps`);
  }
}
