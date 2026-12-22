import Phaser from 'phaser';
import { UI } from '../config';
import { EV } from '../events';
import { controls } from '../input/controls';
import { run, stats, weaponType } from '../state/game';
import { applyDeadZone } from '../systems/combat';
import { comboExpBonus, powerOf } from '../systems/growth';
import { expToNext } from '../systems/progression';
import { pointsLeft } from '../systems/skills';
import { canRecall } from '../systems/travel';
import { currentGoal } from '../systems/journal';
import { ui } from '../ui/ui';
import type { WorldScene } from './WorldScene';

interface Button {
  x: number;
  y: number;
  r: number;
  bg: Phaser.GameObjects.Arc;
  icon: Phaser.GameObjects.Image;
  /** 작은 숫자·표시 (물약 개수, 메뉴 별) */
  text: Phaser.GameObjects.Text;
  cd: Phaser.GameObjects.Graphics;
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
export class HudScene extends Phaser.Scene {
  private world!: WorldScene;
  private joyPointer: number | null = null;
  private joyBase = { x: 0, y: 0 };
  private joyGfx!: Phaser.GameObjects.Graphics;
  private attackBtn!: Button;
  private dodgeBtn!: Button;
  private skillBtn!: Button;
  private potionBtn!: Button;
  private menuBtn!: Button;
  private recallBtn!: Button;
  private buttons: Button[] = [];
  private barGfx!: Phaser.GameObjects.Graphics;
  private lvText!: Phaser.GameObjects.Text;
  private hpText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private bossText!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private powerText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private comboSub!: Phaser.GameObjects.Text;
  private shownPower = -1;
  private shownCombo = 0;
  private skillLabel = '';
  private fpsText!: Phaser.GameObjects.Text;
  /** 귀환 버튼 아래 이름표 */
  private recallLabel!: Phaser.GameObjects.Text;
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

  private makeButton(icon: string, color: number): Button {
    const bg = this.add.circle(0, 0, 10, color, 0.35).setStrokeStyle(2, 0xffffff, 0.6);
    const ico = this.add.image(0, 0, icon);
    const cd = this.add.graphics();
    const text = this.txt(0, 0, '', 14, '#ffe9b0').setOrigin(0.5);
    const b = { x: 0, y: 0, r: 10, bg, icon: ico, text, cd, pointerId: null };
    this.buttons.push(b);
    return b;
  }

  create() {
    this.world = this.scene.get('world') as WorldScene;
    this.input.addPointer(3);
    this.buttons = [];

    // 화면 가장자리를 살짝 어둡게, 왼쪽 위에서 햇볕 (새 그림 지도에서만)
    this.mood = this.add.image(0, 0, 'hud-mood').setOrigin(0, 0).setDepth(-10).setVisible(false);
    this.joyGfx = this.add.graphics();
    this.attackBtn = this.makeButton('ico-sword', 0xe67e22);
    this.dodgeBtn = this.makeButton('ico-dodge', 0x3498db);
    this.skillBtn = this.makeButton('ico-spin', 0x9b59b6);
    this.potionBtn = this.makeButton('ico-potion', 0xc0392b);
    this.menuBtn = this.makeButton('ico-menu', 0x5a4630);
    this.recallBtn = this.makeButton('ico-recall', 0x1e4a7a);
    this.recallLabel = this.txt(0, 0, '귀환', 10, '#bfe2ff').setOrigin(0.5, 0);

    this.barGfx = this.add.graphics();
    this.lvText = this.txt(0, 0, '', 13, '#ffe9b0');
    this.hpText = this.txt(0, 0, '', 11);
    this.goldText = this.txt(0, 0, '', 12, '#ffd54a');
    this.bossText = this.txt(0, 0, '', 13, '#ffd0c8').setOrigin(0.5, 1);
    this.bannerText = this.txt(0, 0, '', 22, '#ffe9b0').setOrigin(0.5).setAlpha(0);
    this.bannerSub = this.txt(0, 0, '', 13, '#d8cfb5').setOrigin(0.5).setAlpha(0);
    this.powerText = this.txt(0, 0, '', 12, '#ffb070');
    this.comboText = this.txt(0, 0, '', 24, '#ffe680').setOrigin(1, 0.5).setAlpha(0);
    this.comboSub = this.txt(0, 0, '', 11, '#d8cfb5').setOrigin(1, 0.5).setAlpha(0);
    this.fpsText = this.txt(0, 0, '', 10, '#9fb0a0').setOrigin(1, 0).setVisible(DEBUG);

    this.layout();
    this.scale.on('resize', this.layout, this);

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    const ge = this.game.events;
    ge.on(EV.float, this.showFloat, this);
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

    const place = (b: Button, x: number, y: number, r: number, font: number) => {
      Object.assign(b, { x, y, r });
      b.bg.setPosition(x, y).setRadius(r);
      // 아이콘은 16px 그림을 정수 배로 키워 또렷하게
      const k = Math.max(1, Math.round((r * 1.15) / 16));
      b.icon.setPosition(Math.round(x), Math.round(y)).setScale(k);
      b.text.setPosition(x + r * 0.62, y + r * 0.6).setFontSize(Math.max(11, Math.round(font * 0.9)));
    };
    const ar = 46 * s;
    place(this.attackBtn, right - ar, bottom - ar - 20 * s, ar, ar * 0.42);
    place(this.dodgeBtn, this.attackBtn.x - ar - 46 * s, bottom - 26 * s, 31 * s, 31 * s * 0.36);
    place(this.skillBtn, this.attackBtn.x - 12 * s, this.attackBtn.y - ar - 50 * s, 31 * s, 31 * s * 0.34);
    place(this.potionBtn, this.dodgeBtn.x - 14 * s, this.dodgeBtn.y - 31 * s - 44 * s, 25 * s, 25 * s * 0.42);
    place(this.menuBtn, w - 30, this.top + 20, 21, 12);
    place(this.recallBtn, w - 30, this.top + 68, 19, 11);
    this.recallLabel.setPosition(this.recallBtn.x, this.recallBtn.y + this.recallBtn.r + 2);

    this.mood.setDisplaySize(w, h);
    this.lvText.setOrigin(0.5).setPosition(33, this.top + 17);
    this.bossText.setPosition(w / 2, this.top + 62);
    this.bannerText.setPosition(w / 2, h * 0.3);
    this.bannerSub.setPosition(w / 2, h * 0.3 + 22);
    // 알림창(화면 위쪽)에 가리지 않게 화면 가운데 오른쪽
    this.comboText.setPosition(w - 16, h * 0.42);
    this.comboSub.setPosition(w - 16, h * 0.42 + 20);
    this.fpsText.setPosition(w - 60, this.top + 6);
  }

  // ---------- 터치 ----------
  private hitButton(p: Phaser.Input.Pointer): Button | null {
    for (const b of this.buttons) {
      if (!b.bg.visible) continue;
      if (Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y) <= b.r * 1.25) return b;
    }
    return null;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (ui.isOpen() || !this.world.player) return;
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
      btn.bg.setFillStyle(btn.bg.fillColor, 0.65);
      if (btn === this.attackBtn) {
        if (controls.interact) controls.interactQueued = true;
        else controls.attackHeld = true;
      }
      if (btn === this.dodgeBtn) controls.dodgeQueued = true;
      if (btn === this.skillBtn) controls.skillQueued = true;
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
        b.bg.setFillStyle(b.bg.fillColor, 0.35);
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
      b.bg.setFillStyle(b.bg.fillColor, 0.35);
    }
    controls.moveX = 0;
    controls.moveY = 0;
    controls.attackHeld = false;
  }

  // ---------- 표시 ----------
  private showFloat(x: number, y: number, text: string, color: string, size: number) {
    const t = this.txt(x, y, text, size, color).setOrigin(0.5);
    this.tweens.add({
      targets: t,
      y: y - 30,
      alpha: 0,
      duration: 750,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  update() {
    const world = this.world;
    const player = world.player;
    const s = run.save;
    const st = stats();

    // 스킬 포인트가 남으면 메뉴 버튼에 별
    // 수첩에 새 목표가 생기면 !
    const star = pointsLeft(s.level, s.skills) > 0 ? '★' : s.journalSeen !== currentGoal(s.flags, s.deepest).id ? '!' : '';
    if (this.menuBtn.text.text !== star) this.menuBtn.text.setText(star).setColor('#ffe08a');

    // 귀환 버튼은 요새 밖에서만
    const showRecall = !!world.map && canRecall(world.map.id, world.map.safe);
    if (this.recallBtn.bg.visible !== showRecall) {
      this.recallBtn.bg.setVisible(showRecall);
      this.recallBtn.icon.setVisible(showRecall);
      this.recallLabel.setVisible(showRecall);
    }

    const rp = world.recallProgress?.() ?? 0;
    const rb = this.recallBtn;
    rb.cd.clear();
    if (showRecall && rp > 0) {
      rb.cd.lineStyle(4, 0xbfe2ff, 1);
      rb.cd.beginPath();
      rb.cd.arc(rb.x, rb.y, rb.r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rp, false);
      rb.cd.strokePath();
    }

    // 지역 이름
    if (world.entryCount !== this.seenEntry && world.map) {
      this.seenEntry = world.entryCount;
      this.bannerText.setText(world.map.name).setAlpha(0);
      this.bannerSub.setText(world.map.level ?? '').setAlpha(0);
      this.tweens.killTweensOf([this.bannerText, this.bannerSub]);
      this.tweens.add({ targets: [this.bannerText, this.bannerSub], alpha: 1, duration: 400, yoyo: true, hold: 1300 });
    }

    // 체력·경험치
    const w = Math.min(170, this.scale.width * 0.42);
    const x0 = 58;
    const y0 = this.top;
    const g = this.barGfx;
    g.clear();
    this.mood.setVisible(world.map?.art === 'lpc');
    // 상태창: 어두운 판 + 금테 + 레벨 문장
    g.fillStyle(0x000000, 0.28).fillRoundedRect(10, y0 - 3, w + 60, 57, 10);
    g.fillStyle(0x1c1511, 0.82).fillRoundedRect(8, y0 - 6, w + 60, 57, 10);
    g.lineStyle(1.5, 0xb98a45, 0.95).strokeRoundedRect(8, y0 - 6, w + 60, 57, 10);
    g.fillStyle(0x3a2817, 1).fillCircle(33, y0 + 17, 18);
    g.lineStyle(2, 0xe0b264, 1).strokeCircle(33, y0 + 17, 18);
    // 레벨 문장 둘레를 따라 차오르는 경험치
    const expRatio = Phaser.Math.Clamp(s.exp / expToNext(s.level), 0, 1);
    if (expRatio > 0) {
      g.lineStyle(3, 0xb79bff, 1).beginPath();
      g.arc(33, y0 + 17, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * expRatio, false);
      g.strokePath();
    }
    const hpRatio = Phaser.Math.Clamp(run.hp / st.maxHp, 0, 1);
    const hpW = Math.max(0, w * hpRatio);
    const [hi, lo] = hpRatio > 0.3 ? [0x59d977, 0x23994c] : [0xff7a62, 0xb52a22];
    g.fillStyle(0x0b0806, 1).fillRoundedRect(x0 - 2, y0, w + 4, 16, 5);
    if (hpW > 6) {
      g.fillStyle(lo, 1).fillRoundedRect(x0, y0 + 2, hpW, 12, 4);
      g.fillStyle(hi, 1).fillRoundedRect(x0, y0 + 2, hpW, 7, 3);
      g.fillStyle(0xffffff, 0.35).fillRect(x0 + 3, y0 + 3, hpW - 6, 1);
    }
    g.fillStyle(0x0b0806, 1).fillRect(x0 - 2, y0 + 19, w + 4, 6);
    g.fillStyle(0x9b7dff, 1).fillRect(x0, y0 + 20, w * expRatio, 4);
    this.lvText.setText(String(s.level)).setFontSize(17);
    this.hpText.setOrigin(0.5, 0.5).setPosition(x0 + w / 2, y0 + 8).setText(`${run.hp} / ${st.maxHp}`);
    this.goldText.setPosition(x0, y0 + 29).setText(`${s.gold} G`);

    // 전투력: 오르면 바로 보이게
    const power = powerOf(st);
    if (power !== this.shownPower) {
      const diff = power - this.shownPower;
      if (this.shownPower >= 0 && diff !== 0) this.powerPopup(diff);
      this.shownPower = power;
      this.powerText.setText(`전투력 ${power.toLocaleString('ko-KR')}`);
    }
    this.powerText.setOrigin(1, 0).setPosition(x0 + w, this.top + 29);

    // 연속 처치
    const combo = world.combo;
    if (combo !== this.shownCombo) {
      if (combo >= 3) {
        this.comboText.setText(`${combo} 연속!`).setAlpha(1).setScale(1.35);
        this.tweens.killTweensOf(this.comboText);
        this.tweens.add({ targets: this.comboText, scale: 1, duration: 180, ease: 'Back.easeOut' });
        this.comboText.setColor(combo >= 50 ? '#ff8a5a' : combo >= 25 ? '#ffb43a' : combo >= 10 ? '#ffd54a' : '#ffe9b0');
        this.comboSub.setText(`경험치 +${Math.round(comboExpBonus(combo) * 100)}%`).setAlpha(1);
      } else if (combo === 0 && this.shownCombo >= 3) {
        this.tweens.killTweensOf(this.comboText);
        this.tweens.add({ targets: [this.comboText, this.comboSub], alpha: 0, duration: 400 });
      }
      this.shownCombo = combo;
    }
    if (combo >= 3) {
      // 남은 시간이 줄어들면 깜빡
      const left = world.comboUntil - world.time.now;
      this.comboSub.setAlpha(left < 1200 ? 0.4 + 0.6 * Math.abs(Math.sin(world.time.now * 0.012)) : 1);
    }

    // 무기에 따라 공격·기술 아이콘
    const wt = weaponType();
    const skillIcon = wt === 'staff' ? 'ico-frost' : wt === 'axe' ? 'ico-slam' : 'ico-spin';
    if (skillIcon !== this.skillLabel) {
      this.skillLabel = skillIcon;
      this.skillBtn.icon.setTexture(skillIcon);
    }

    // 보스 체력
    const boss = world.boss;
    if (boss && boss.alive && boss.aggro) {
      const bw = Math.min(300, this.scale.width * 0.8);
      const bx = this.scale.width / 2 - bw / 2;
      const by = this.top + 66;
      g.fillStyle(0x000000, 0.65).fillRoundedRect(bx - 3, by - 3, bw + 6, 14, 4);
      g.fillStyle(0x8a1c14, 1).fillRect(bx, by, bw, 8);
      g.fillStyle(0xe74c3c, 1).fillRect(bx, by, bw * Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1), 8);
      this.bossText.setText(boss.stats.name).setVisible(true);
    } else {
      this.bossText.setVisible(false);
    }

    // 버튼 글자·쿨타임
    const attackIcon = controls.interact ? 'ico-talk' : `ico-${wt}`;
    if (this.attackBtn.icon.texture.key !== attackIcon) this.attackBtn.icon.setTexture(attackIcon);
    this.potionBtn.text.setText(String(s.potions));
    if (player && !player.dead) {
      this.drawCooldown(this.dodgeBtn, player.dodgeCooldownRatio);
      this.drawCooldown(this.skillBtn, player.skillCooldownRatio);
      this.potionBtn.icon.setAlpha(s.potions > 0 ? 1 : 0.4);
    }
    this.fpsText.setText(`${Math.round(this.game.loop.actualFps)} fps`);
  }

  private powerPopup(diff: number) {
    const up = diff > 0;
    const t = this.txt(this.powerText.x + this.powerText.width + 6, this.powerText.y, `${up ? '▲' : '▼'}${Math.abs(diff)}`, 12, up ? '#7dff9a' : '#ff8a7a');
    this.tweens.add({ targets: t, y: t.y - 10, alpha: 0, duration: 1400, delay: 400, onComplete: () => t.destroy() });
    if (up) {
      this.powerText.setScale(1.2);
      this.tweens.add({ targets: this.powerText, scale: 1, duration: 300, ease: 'Back.easeOut' });
    }
  }

  private drawCooldown(b: Button, ratio: number) {
    b.cd.clear();
    if (ratio <= 0) {
      b.icon.setAlpha(1);
      return;
    }
    b.icon.setAlpha(0.5);
    b.cd.fillStyle(0x000000, 0.5);
    b.cd.slice(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
    b.cd.fillPath();
  }
}
