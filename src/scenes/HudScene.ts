import Phaser from 'phaser';
import { PLAYER, UI } from '../config';
import { controls, settings } from '../input/controls';
import { applyDeadZone } from '../systems/combat';
import { EV, type ArenaScene } from './ArenaScene';

interface Button {
  x: number;
  y: number;
  r: number;
  label: string;
  bg: Phaser.GameObjects.Arc;
  text: Phaser.GameObjects.Text;
  cd: Phaser.GameObjects.Graphics;
  pointerId: number | null;
}

const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const DPR = Math.min(3, window.devicePixelRatio || 1);

/**
 * 화면 위에 겹치는 조작 UI: 떠다니는 조이스틱, 공격·구르기·스킬 버튼, 체력바, 설정.
 * 게임 화면(ArenaScene)과 달리 확대되지 않는다.
 */
export class HudScene extends Phaser.Scene {
  private arena!: ArenaScene;
  // 조이스틱
  private joyPointer: number | null = null;
  private joyBase = { x: 0, y: 0 };
  private joyGfx!: Phaser.GameObjects.Graphics;
  // 버튼
  private attackBtn!: Button;
  private dodgeBtn!: Button;
  private skillBtn!: Button;
  // 상단 정보
  private hpGfx!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private autoBtn!: Phaser.GameObjects.Text;
  private vibBtn!: Phaser.GameObjects.Text;
  private fpsText!: Phaser.GameObjects.Text;
  private hp = PLAYER.maxHp;
  private kills = 0;
  // 게임 오버
  private overlay!: Phaser.GameObjects.Container;
  private overlayText!: Phaser.GameObjects.Text;
  private overlayShownAt = 0;

  constructor() {
    super('hud');
  }

  private txt(x: number, y: number, s: string, size: number, color = '#ffffff') {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#000000', strokeThickness: Math.max(2, size / 6) })
      .setResolution(DPR);
  }

  private makeButton(label: string, color: number): Button {
    const bg = this.add.circle(0, 0, 10, color, 0.35).setStrokeStyle(2, 0xffffff, 0.6);
    const cd = this.add.graphics();
    const text = this.txt(0, 0, label, 14).setOrigin(0.5);
    return { x: 0, y: 0, r: 10, label, bg, text, cd, pointerId: null };
  }

  create() {
    this.arena = this.scene.get('arena') as ArenaScene;
    this.input.addPointer(3); // 멀티터치: 조이스틱 + 버튼 동시에

    this.joyGfx = this.add.graphics();
    this.attackBtn = this.makeButton('공격', 0xe67e22);
    this.dodgeBtn = this.makeButton('구르기', 0x3498db);
    this.skillBtn = this.makeButton(PLAYER.skill.name, 0x9b59b6);

    this.hpGfx = this.add.graphics();
    this.hpText = this.txt(0, 0, '', 13);
    this.infoText = this.txt(0, 0, '', 13, '#f5e6c8');
    this.autoBtn = this.txt(0, 0, '', 13).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    this.vibBtn = this.txt(0, 0, '', 13).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    this.fpsText = this.txt(0, 0, '', 10, '#9fb0a0').setOrigin(1, 0);
    this.autoBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      settings.autoAttack = !settings.autoAttack;
      this.refreshToggles();
    });
    this.vibBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      settings.vibrate = !settings.vibrate;
      this.refreshToggles();
    });
    this.refreshToggles();

    // 게임 오버 화면
    const shade = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.65).setOrigin(0, 0);
    this.overlayText = this.txt(0, 0, '', 20).setOrigin(0.5).setAlign('center').setLineSpacing(8);
    this.overlay = this.add.container(0, 0, [shade, this.overlayText]).setVisible(false).setDepth(100);

    this.layout();
    this.scale.on('resize', this.layout, this);

    // 터치 처리
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    // 게임 장면 이벤트
    const ge = this.game.events;
    ge.on(EV.hp, (hp: number) => (this.hp = hp));
    ge.on(EV.kills, (k: number) => (this.kills = k));
    ge.on(EV.damage, this.showDamage, this);
    ge.on(EV.dead, this.showGameOver, this);
    ge.on(EV.restart, this.resetUi, this);
  }

  private refreshToggles() {
    this.autoBtn.setText(`자동공격 ${settings.autoAttack ? 'ON' : 'OFF'}`).setColor(settings.autoAttack ? '#7dff9a' : '#ffffff');
    this.vibBtn.setText(`진동 ${settings.vibrate ? 'ON' : 'OFF'}`).setColor(settings.vibrate ? '#7dff9a' : '#ffffff');
  }

  /** 화면 크기에 맞춰 배치 */
  private layout() {
    const w = this.scale.width;
    const h = this.scale.height;
    const s = Phaser.Math.Clamp(Math.min(w, h * 0.6) / 390, 0.8, 1.4);
    const bottom = h - 28 * s;
    const right = w - 22 * s;

    const place = (b: Button, x: number, y: number, r: number) => {
      Object.assign(b, { x, y, r });
      b.bg.setPosition(x, y).setRadius(r);
      b.text.setPosition(x, y).setFontSize(Math.round(r * (b === this.attackBtn ? 0.42 : 0.34)));
    };
    const ar = 46 * s;
    place(this.attackBtn, right - ar, bottom - ar - 20 * s, ar);
    place(this.dodgeBtn, this.attackBtn.x - ar - 46 * s, bottom - 30 * s, 32 * s);
    place(this.skillBtn, this.attackBtn.x - 12 * s, this.attackBtn.y - ar - 52 * s, 32 * s);

    this.hpText.setPosition(16, 12 + 18);
    this.infoText.setPosition(16, 12 + 38);
    this.autoBtn.setPosition(w - 14, 10);
    this.vibBtn.setPosition(w - 14, 32);
    this.fpsText.setPosition(w - 14, 56);

    const [shade, text] = this.overlay.list as [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Text];
    shade.setSize(w, h);
    text.setPosition(w / 2, h / 2);
  }

  // ---------- 터치 ----------
  private hitButton(p: Phaser.Input.Pointer): Button | null {
    for (const b of [this.attackBtn, this.dodgeBtn, this.skillBtn]) {
      // 손가락은 버튼보다 조금 넓게 인정
      if (Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y) <= b.r * 1.25) return b;
    }
    return null;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.overlay.visible) {
      if (this.time.now - this.overlayShownAt > 600) this.arena.scene.restart();
      return;
    }
    const btn = this.hitButton(p);
    if (btn) {
      btn.pointerId = p.id;
      btn.bg.setFillStyle(btn.bg.fillColor, 0.65);
      if (btn === this.attackBtn) controls.attackHeld = true;
      if (btn === this.dodgeBtn) controls.dodgeQueued = true;
      if (btn === this.skillBtn) controls.skillQueued = true;
      return;
    }
    // 화면 왼쪽 60% 아무 데나: 조이스틱 시작
    if (this.joyPointer === null && p.x < this.scale.width * 0.6 && p.y > 70) {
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
    for (const b of [this.attackBtn, this.dodgeBtn, this.skillBtn]) {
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
    // 손가락이 원 밖으로 멀리 나가면 받침도 따라온다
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

  // ---------- 표시 ----------
  private showDamage(x: number, y: number, amount: number, crit: boolean) {
    const t = this.txt(x, y, crit ? `${amount}!` : String(amount), crit ? 22 : 16, crit ? '#ffd54a' : '#ffffff').setOrigin(0.5);
    this.tweens.add({
      targets: t,
      y: y - 28,
      alpha: 0,
      scale: crit ? 1.2 : 1,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  private showGameOver(info: { kills: number; seconds: number }) {
    const m = Math.floor(info.seconds / 60);
    const s = String(info.seconds % 60).padStart(2, '0');
    this.overlayText.setText(`쓰러졌습니다\n\n처치 ${info.kills}  ·  생존 ${m}:${s}\n\n화면을 눌러 다시 시작`);
    this.overlay.setVisible(true);
    this.overlayShownAt = this.time.now;
    this.releaseAll();
  }

  private resetUi() {
    this.overlay.setVisible(false);
    this.releaseAll();
  }

  private releaseAll() {
    this.joyPointer = null;
    this.joyGfx.clear();
    for (const b of [this.attackBtn, this.dodgeBtn, this.skillBtn]) {
      b.pointerId = null;
      b.bg.setFillStyle(b.bg.fillColor, 0.35);
    }
    Object.assign(controls, { moveX: 0, moveY: 0, attackHeld: false, dodgeQueued: false, skillQueued: false });
  }

  update() {
    const player = this.arena.player;
    // 체력바
    const w = Math.min(180, this.scale.width * 0.42);
    const g = this.hpGfx;
    g.clear();
    g.fillStyle(0x000000, 0.55).fillRoundedRect(14, 12, w + 4, 14, 4);
    g.fillStyle(this.hp > 30 ? 0x2ecc71 : 0xe74c3c, 1).fillRoundedRect(16, 14, Math.max(0, (w * this.hp) / PLAYER.maxHp), 10, 3);
    this.hpText.setText(`HP ${this.hp} / ${PLAYER.maxHp}`);
    this.infoText.setText(`M0 조작감 시험장 · 처치 ${this.kills}`);
    this.fpsText.setText(`${Math.round(this.game.loop.actualFps)} fps`);

    // 쿨타임 표시
    if (player) {
      this.drawCooldown(this.dodgeBtn, player.dodgeCooldownRatio);
      this.drawCooldown(this.skillBtn, player.skillCooldownRatio);
    }
  }

  private drawCooldown(b: Button, ratio: number) {
    b.cd.clear();
    if (ratio <= 0) {
      b.text.setAlpha(1);
      return;
    }
    b.text.setAlpha(0.5);
    b.cd.fillStyle(0x000000, 0.5);
    b.cd.slice(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
    b.cd.fillPath();
  }
}
