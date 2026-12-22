import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { AXE, FEEL, PLAYER, POTION, STAFF, type ComboStep } from '../config';
import { POWER_FX } from '../data/powers';
import { SEAL_FX } from '../data/sets';
import { AUX, AUX_FX, auxUnlocked } from '../data/aux';
import { BASE_BY_ID } from '../data/items';
import { controls, settings, vibrate } from '../input/controls';
import { build, currentMasteryLevel, emberBreaksNow, perks, run, setCountsOf, skillFx, stats, weaponType } from '../state/game';
import { TECH_FX, TECHS, type TechId } from '../data/techs';
import { activeTech, masteryTechFx, runeFx, sigOf } from '../systems/techs';
import { computeDamage } from '../systems/combat';
import { LpcSkin } from '../scenes/lpc';
import { levelGap } from '../systems/levels';
import type { ComboId } from '../data/mercs';
import type { Enemy } from './Enemy';
import { fxOf } from '../fx/fx';

export interface StrikeSpec {
  reach: number;
  halfAngle: number;
  mult: number;
  angle: number;
  heavy: boolean;
  /** 밀쳐내기 배율 */
  knock?: number;
  /** 맞은 적 기절 시간 */
  stunMs?: number;
  /** 고유 효과(번개·불씨·흡혈)를 일으키는가 (기본 true) */
  proc?: boolean;
  /** 연속 공격의 막타 */
  finisher?: boolean;
  /** 기술로 맞힘 (룬 · 숙련 효과) */
  tech?: boolean;
  /** 맞힌 직후 (적, 피해) */
  onHit?: (e: Enemy, dmg: number) => void;
  /** 반드시 치명타 */
  forceCrit?: boolean;
}

/** 범위 공격 (마법탄 폭발·서리 장판) */
export interface BlastSpec {
  mult: number;
  heavy: boolean;
  knock?: number;
  stunMs?: number;
  proc?: boolean;
  finisher?: boolean;
  forceCrit?: boolean;
  /** 이미 맞은 적 (구르기 공격처럼 한 번만 맞히기) */
  skip?: Set<Enemy>;
  tech?: boolean;
  onHit?: (e: Enemy, dmg: number) => void;
}

/** 숙련 해금에 따른 연속 공격 */
function comboFor(base: ComboStep[], extra: ComboStep, on: boolean): ComboStep[] {
  return on ? [...base, extra] : base;
}

/** 무기 종류별 싸우는 방식 */
function moveset() {
  const pk = perks();
  if (weaponType() === 'staff') return { combo: STAFF.combo, resetMs: STAFF.comboResetMs, skill: STAFF.skill, knock: 0.5, tex: 'staff' };
  if (weaponType() === 'axe') return { combo: comboFor(AXE.combo, AXE.spin, pk.combo), resetMs: AXE.comboResetMs, skill: AXE.skill, knock: AXE.knockback, tex: 'axe' };
  return { combo: comboFor(PLAYER.combo, PLAYER.thrust, pk.combo), resetMs: PLAYER.comboResetMs, skill: PLAYER.skill, knock: 1, tex: 'sword' };
}

/** 지금 쓰는 기술 (무기 · 고른 변형 · 레벨) */
export function currentTech(): TechId {
  const sig = sigOf(run.save.equip.weapon?.base, run.save.awaken);
  return activeTech(run.save.techs, weaponType(), run.save.level, sig?.open ? sig.tech : null);
}

/** HUD 기술 버튼 이름 */
export function currentSkillName() {
  return TECHS[currentTech()].name;
}

/** 플레이어가 지도 장면(WorldScene)에 요청하는 것들 */
export interface ArenaApi {
  nearestEnemy(x: number, y: number, range: number): Enemy | null;
  playerStrike(spec: StrikeSpec): number;
  /** (x, y) 둘레 radius 안의 적에게 피해. only 가 있으면 그 적만 */
  playerBlast(x: number, y: number, radius: number, spec: BlastSpec, only?: Enemy): number;
  solidAt(x: number, y: number): boolean;
  onPlayerHurt(amount: number): void;
  onPlayerDead(): void;
  onPlayerHealed(amount: number): void;
  /** 불꽃 발자국 */
  spawnFire(x: number, y: number): void;
  /** 화면 알림 글자 */
  floatText(x: number, y: number, text: string, color: string, size: number): void;
  /** 살아 있는 적 (가까운 순) */
  enemiesNear(x: number, y: number, range: number): Enemy[];
  /** 지속 피해: 초당 공격력 × perSec */
  techDot(e: Enemy, kind: 'fire' | 'bleed' | 'poison', perSec: number, ms: number): void;
  /** 지금 켜진 용병 조합 */
  mercCombo(id: ComboId): boolean;
  /** 내가 무기 기술을 썼다 (엄호 사격) */
  onTechUsed(): void;
}

type PlayerState = 'normal' | 'dodge' | 'dash' | 'knock' | 'dead';

export class Player extends Phaser.Physics.Arcade.Sprite {
  facing = 0;
  private potionReadyAt = 0;
  private pstate: PlayerState = 'normal';
  private comboIndex = 0;
  private nextAttackAt = 0;
  private lastAttackAt = -99999;
  private attackLockUntil = 0;
  private lungeUntil = 0;
  private lungeVec = { x: 0, y: 0 };
  private dodgeUntil = 0;
  private dodgeReadyAt = 0;
  private dodgeDir = { x: 1, y: 0 };
  private skillReadyAt = 0;
  /** 반격 자세: 이 시각까지 맞으면 반격 */
  private parryUntil = 0;
  /** 검 숙련 40: 기술 뒤 강해진 평타 */
  private empowerLeft = 0;
  private empowerUntil = 0;
  /** 흡수의 룬: 한 번 쓸 때 회복 남은 횟수 */
  private siphonLeft = 0;
  private skillCooldown: number = PLAYER.skill.cooldown;
  private invulnUntil = 0;
  private knockUntil = 0;
  private knockVec = { x: 0, y: 0 };
  private swingFlip = false;
  private readonly sword: Phaser.GameObjects.Image;
  private readonly shadowImg: Phaser.GameObjects.Image;
  private readonly aura: Phaser.GameObjects.Image;
  private readonly shield: Phaser.GameObjects.Arc;
  /** 새 그림 지도에서의 겉모습 (없으면 예전 그림) */
  private readonly skin: LpcSkin | null;
  private bobPhase = 0;
  private stepAt = 0;
  private ghostAt = 0;
  // 고유 효과·세트·특성 상태
  private frenzyUntil = 0;
  private huntUntil = 0;
  private ambushUntil = 0;
  private aegisReadyAt = 0;
  private undyingReadyAt = 0;
  private dodgeHits = new Set<Enemy>();
  private lastFireAt = 0;
  private lookVersion = -1;
  private bodyTint = 0xffffff;
  private weaponTint: number | null = null;
  private emberAt = 0;
  // 보조 기술
  private auxReadyAt = 0;
  private auxCooldown = 1;
  private guardUntil = 0;
  private cryUntil = 0;
  private dashUntil = 0;
  private dashDir = { x: 1, y: 0 };
  private dashHits = new Set<Enemy>();
  private guardRing!: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly arena: ArenaApi) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(PLAYER.radius, 8 - PLAYER.radius, 14 - PLAYER.radius * 2);
    body.setCollideWorldBounds(true);
    this.setOrigin(0.5, 0.75);

    this.shadowImg = scene.add.image(x, y, 'shadow').setDepth(1);
    this.aura = scene.add.image(x, y, 'glow').setDepth(1.5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.shield = scene.add.circle(x, y, 10).setStrokeStyle(1, 0x9fe0ff, 0.8).setFillStyle(0x9fe0ff, 0.08).setVisible(false);
    this.sword = scene.add.image(x, y, 'sword').setOrigin(0.1, 0.5).setVisible(false);
    this.skin = LpcSkin.for(this, 'knight');
    if (this.skin) this.shadowImg.setTexture('lpc-shadow').setScale(this.skin.shadowScale * 0.5);
    this.guardRing = scene.add.circle(x, y, 11).setStrokeStyle(2, 0xffd86a, 0.95).setFillStyle(0xffd86a, 0.12).setVisible(false);
  }

  /** 전투 함성 중 주는 피해 배율 */
  dmgBuff(): number {
    return this.scene.time.now < this.cryUntil ? 1 + AUX_FX.cry.dmg : 1;
  }

  /** HUD: 보조 기술 대기 (0 = 사용 가능) */
  get auxCooldownRatio() {
    return Phaser.Math.Clamp((this.auxReadyAt - this.scene.time.now) / this.auxCooldown, 0, 1);
  }

  /** 장비에 따라 모습 바꾸기: 갑옷 색, 전설·세트 빛, 잔불 불씨 */
  private refreshLook() {
    this.lookVersion = run.version;
    const eq = run.save.equip;
    const armorTier = eq.armor ? BASE_BY_ID[eq.armor.base].tier : 0;
    this.bodyTint = armorTier >= 8 ? 0xffd2c4 : armorTier >= 7 ? 0xd2f2dc : armorTier >= 5 ? 0xdcd6ff : armorTier >= 3 ? 0xe6ecff : 0xffffff;
    if (this.pstate !== 'dead') this.setTint(this.bodyTint);
    this.weaponTint = eq.weapon && eq.weapon.rarity >= 3 ? 0xffd27a : eq.weapon && eq.weapon.rarity === 2 ? 0xc8e2ff : null;
    if (this.weaponTint === null) this.sword.clearTint();
    else this.sword.setTint(this.weaponTint);
    const items = [eq.weapon, eq.armor, eq.accessory].filter(Boolean);
    const legends = items.filter((i) => i!.rarity >= 3).length;
    const setFull = Object.values(setCountsOf()).some((n) => (n ?? 0) >= 3);
    this.scene.tweens.killTweensOf(this.aura);
    if (setFull || legends > 0) {
      const color = setFull ? 0x6fffd2 : 0xffa040;
      this.aura.setVisible(true).setTint(color).setScale(0.9 + legends * 0.15, 0.5 + legends * 0.08).setAlpha(0.55);
      this.scene.tweens.add({ targets: this.aura, alpha: 0.2, yoyo: true, repeat: -1, duration: 900 });
    } else {
      this.aura.setVisible(false);
    }
  }

  /** 지금 공격 속도 (광란·사냥 본능·배수진 포함) */
  private aspd(time: number): number {
    let m = stats().attackSpeed;
    const b = build();
    if (time < this.frenzyUntil) m *= 1 + POWER_FX.frenzy.aspd;
    if (time < this.huntUntil) m *= 1.3;
    if (time < this.cryUntil) m *= 1 + AUX_FX.cry.aspd;
    if (b.powers.has('laststand') && run.hp < stats().maxHp * POWER_FX.laststand.below) m *= 1 + POWER_FX.laststand.aspd;
    return m;
  }

  /** 적을 쓰러뜨림: 광란·사냥 본능·기술 순환 */
  onKill(time: number) {
    const b = build();
    if (b.powers.has('frenzy')) this.frenzyUntil = time + POWER_FX.frenzy.ms;
    if (b.hunt) this.huntUntil = time + 3000;
    const cd = skillFx().killCdMs;
    if (cd > 0) this.skillReadyAt = Math.max(time, this.skillReadyAt - cd);
  }

  /** 기습: 구른 직후 첫 공격이면 소모하고 true */
  private takeAmbush(time: number): boolean {
    if (time < this.ambushUntil) {
      this.ambushUntil = 0;
      return true;
    }
    return false;
  }

  /** 수호의 막이 준비됐는가 (HUD 표시용) */
  get aegisReady() {
    return build().powers.has('aegis') && this.scene.time.now >= this.aegisReadyAt;
  }

  /** 체력은 게임 상태(run.hp)에 둔다: 지도를 옮겨도 유지 */
  get hp() {
    return run.hp;
  }
  set hp(v: number) {
    run.hp = Math.max(0, Math.min(stats().maxHp, Math.round(v)));
  }

  get dead() {
    return this.pstate === 'dead';
  }
  get invulnerable() {
    return this.pstate === 'dodge' || this.pstate === 'dash' || this.scene.time.now < this.invulnUntil;
  }
  /** HUD 쿨타임 표시용 (0 = 사용 가능, 1 = 방금 씀) */
  get dodgeCooldownRatio() {
    const total = PLAYER.dodge.duration + PLAYER.dodge.cooldown;
    return Phaser.Math.Clamp((this.dodgeReadyAt - this.scene.time.now) / total, 0, 1);
  }
  get skillCooldownRatio() {
    return Phaser.Math.Clamp((this.skillReadyAt - this.scene.time.now) / this.skillCooldown, 0, 1);
  }

  tick(time: number, delta: number) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.pstate === 'dead') {
      body.setVelocity(0, 0);
      return;
    }

    // ---- 버튼 입력 ----
    if (controls.dodgeQueued) {
      controls.dodgeQueued = false;
      if (time >= this.dodgeReadyAt && this.pstate === 'normal') this.startDodge(time);
    }
    if (controls.skillQueued) {
      controls.skillQueued = false;
      if (time >= this.skillReadyAt && this.pstate === 'normal') this.useSkill(time);
    }
    if (controls.auxQueued) {
      controls.auxQueued = false;
      if (time >= this.auxReadyAt && this.pstate === 'normal') this.useAux(time);
    }
    if (controls.potionQueued) {
      controls.potionQueued = false;
      this.drinkPotion(time);
    }

    const mx = controls.moveX;
    const my = controls.moveY;
    const moving = mx !== 0 || my !== 0;

    if (this.lookVersion !== run.version) this.refreshLook();
    if (this.pstate === 'dash') {
      const d = AUX_FX.dash;
      body.setVelocity(this.dashDir.x * d.speed, this.dashDir.y * d.speed);
      this.arena.playerBlast(this.x, this.y, d.radius, { mult: d.mult, heavy: true, knock: 1.3, skip: this.dashHits });
      if (time >= this.dashUntil) {
        this.pstate = 'normal';
        this.setAlpha(1);
      }
    } else if (this.pstate === 'dodge') {
      body.setVelocity(this.dodgeDir.x * PLAYER.dodge.speed, this.dodgeDir.y * PLAYER.dodge.speed);
      this.dodgeEffects(time);
      if (time >= this.dodgeUntil) this.endDodge(time);
    } else if (this.pstate === 'knock') {
      body.setVelocity(this.knockVec.x, this.knockVec.y);
      if (time >= this.knockUntil) this.pstate = 'normal';
    } else {
      // ---- 공격 ----
      const ms = moveset();
      if (this.sword.texture.key !== ms.tex) this.sword.setTexture(ms.tex);
      this.comboIndex %= ms.combo.length;
      const reachNow = ms.combo[this.comboIndex].reach;
      const target = this.arena.nearestEnemy(this.x, this.y, ms.tex === 'staff' ? STAFF.autoAimRange : PLAYER.autoAimRange);
      const autoWants = settings.autoAttack && target !== null && Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y) <= reachNow + 6;
      if (time - this.lastAttackAt > ms.resetMs) this.comboIndex = 0;
      if ((controls.attackHeld || controls.attackKey || autoWants) && time >= this.nextAttackAt) this.attack(time, target);

      // ---- 이동 ----
      const attacking = time < this.attackLockUntil;
      const speed = PLAYER.speed * stats().moveSpeed * (time < this.huntUntil ? 1.15 : 1) * (attacking ? PLAYER.attackMoveFactor : 1);
      let vx = mx * speed;
      let vy = my * speed;
      if (time < this.lungeUntil) {
        vx += this.lungeVec.x;
        vy += this.lungeVec.y;
      }
      body.setVelocity(vx, vy);
      if (!attacking && moving) this.facing = Math.atan2(my, mx);
    }

    // ---- 보이는 모습 ----
    this.setFlipX(Math.cos(this.facing) < 0);
    if (moving && this.pstate === 'normal') {
      // 걷기: 발걸음마다 통통 뛰고 살짝 기울며, 발밑에 먼지
      const prev = Math.sin(this.bobPhase);
      this.bobPhase += delta * 0.022 * Math.max(0.6, Math.hypot(mx, my));
      const s = Math.sin(this.bobPhase);
      const hop = Math.abs(s);
      this.setOrigin(0.5, 0.75 + hop * 0.09);
      this.setScale(1 + hop * 0.03, 1 - hop * 0.03 + 0.03);
      this.setAngle(Math.cos(this.bobPhase) * 4 * (this.flipX ? -1 : 1));
      if (Math.sign(prev) !== Math.sign(s) && time - this.stepAt > 150) {
        this.stepAt = time;
        fxOf(this.scene).dust(this.x + Phaser.Math.Between(-2, 2), this.y + 1, 2);
      }
    } else if (this.pstate !== 'dodge' && this.pstate !== 'dash') {
      this.setScale(1, 1);
      this.setOrigin(0.5, 0.75);
      this.setAngle(0);
      this.bobPhase = 0;
    }
    if ((this.pstate === 'dodge' || this.pstate === 'dash') && time - this.ghostAt > 45) {
      this.ghostAt = time;
      fxOf(this.scene).ghost(this.skin ?? this, 0x9fd8ff);
    }
    const guarding = time < this.guardUntil;
    this.guardRing.setVisible(guarding).setPosition(this.x, this.y - 5).setDepth(this.y + 0.7);
    if (guarding) this.guardRing.setAlpha(this.guardUntil - time < 600 ? 0.4 + 0.6 * Math.abs(Math.sin(time * 0.03)) : 1);
    this.setDepth(this.y);
    this.shadowImg.setPosition(this.x, this.y + 1);
    this.aura.setPosition(this.x, this.y + 1);
    this.sword.setPosition(this.x, this.y - 5).setDepth(this.y + 0.5);
    if (this.skin) {
      // 검은 그림에 들어 있으므로 따로 띄우던 검은 숨긴다 (도끼·지팡이는 그대로)
      const sword = weaponType() === 'sword';
      this.skin.useTexture(sword ? 'lpc-knight-sword' : 'lpc-knight-bare');
      this.sword.setAlpha(sword ? 0 : 1);
      // 통통 튀는 걸음은 예전 그림용 (새 그림은 걷는 동작이 따로 있다)
      this.setScale(1, 1).setOrigin(0.5, 0.75);
      if (this.pstate !== 'dodge') this.setAngle(0);
      this.skin.sync(time, moving && this.pstate !== 'knock', this.facing, true);
    }
    const shieldOn = this.aegisReady;
    this.shield.setVisible(shieldOn).setPosition(this.x, this.y - 5).setDepth(this.y + 0.6);
    // 광란·사냥 본능 중엔 붉은 기운, 잔불 돌파가 쌓이면 불씨가 떠오른다
    if (time < this.cryUntil) {
      if (time - this.emberAt > 70) this.spark(0xff5a4a);
    } else if (time < this.frenzyUntil || time < this.huntUntil) {
      if (time - this.emberAt > 90) this.spark(0xff7040);
    } else {
      const breaks = emberBreaksNow();
      if (breaks > 0 && time - this.emberAt > Math.max(140, 900 - breaks * 60)) this.spark(0xffb050);
    }
  }

  private spark(color: number) {
    this.emberAt = this.scene.time.now;
    const p = this.scene.add.image(this.x + Phaser.Math.Between(-5, 5), this.y - Phaser.Math.Between(0, 10), 'px').setTint(color).setDepth(this.y + 2).setAlpha(0.9);
    this.scene.tweens.add({ targets: p, y: p.y - 10, alpha: 0, duration: 650, onComplete: () => p.destroy() });
  }

  /** 구르는 동안: 바람걸음(지나친 적 피해) · 불꽃 발자국 */
  private dodgeEffects(time: number) {
    if (skillFx().dodgeStrike) {
      this.arena.playerBlast(this.x, this.y, 12, { mult: 0.8, heavy: false, knock: 0.4, proc: false, skip: this.dodgeHits });
    }
    if (build().powers.has('flametrail') && time - this.lastFireAt > 55) {
      this.lastFireAt = time;
      this.arena.spawnFire(this.x, this.y);
    }
  }

  private attack(time: number, target: Enemy | null) {
    if (target) this.facing = Math.atan2(target.y - this.y, target.x - this.x);
    const ms = moveset();
    const step: ComboStep = ms.combo[this.comboIndex % ms.combo.length];
    const ambush = this.takeAmbush(time);
    if (ms.tex === 'staff') {
      this.castBolt(step, target, ambush);
      const interval = step.interval / this.aspd(time);
      this.nextAttackAt = time + interval;
      this.attackLockUntil = time + interval * 0.5;
      this.lastAttackAt = time;
      this.comboIndex = (this.comboIndex + 1) % ms.combo.length;
      return;
    }

    let mult = (step.mult + (step.heavy ? skillFx().finisherMult : 0)) * (ambush ? POWER_FX.ambush.mult : 1);
    if (this.empowerLeft > 0 && time < this.empowerUntil) {
      this.empowerLeft--;
      mult *= 1 + masteryTechFx(weaponType(), currentMasteryLevel()).empowerMult;
      this.spark(0xfff0a0);
    }
    const hits = this.arena.playerStrike({
      reach: step.reach,
      halfAngle: step.halfAngle,
      mult,
      angle: this.facing,
      heavy: step.heavy,
      knock: ms.knock,
      finisher: step.heavy,
      forceCrit: ambush,
    });
    if (step.heavy && build().powers.has('quake')) this.quake();

    // 맞힐 적이 멀면 앞으로 조금 내딛는다
    const lungeTime = 70;
    this.lungeVec = {
      x: (Math.cos(this.facing) * step.lunge * 1000) / lungeTime,
      y: (Math.sin(this.facing) * step.lunge * 1000) / lungeTime,
    };
    this.lungeUntil = time + lungeTime;

    this.swingVisual(step.heavy, hits > 0, ms.tex === 'axe');
    sfx(step.heavy || ms.tex === 'axe' ? 'heavy' : 'swing');
    const interval = step.interval / this.aspd(time);
    this.nextAttackAt = time + interval;
    this.attackLockUntil = time + interval * 0.7;
    this.lastAttackAt = time;
    this.comboIndex = (this.comboIndex + 1) % ms.combo.length;
  }

  /** 대지의 울림: 막타 충격파 */
  private quake() {
    const q = POWER_FX.quake;
    const x = this.x + Math.cos(this.facing) * 12;
    const y = this.y + Math.sin(this.facing) * 12;
    this.scene.time.delayedCall(80, () => {
      if (this.dead) return;
      this.arena.playerBlast(x, y, q.radius, { mult: q.mult, heavy: false, knock: 0.8, proc: false });
      const ring = this.scene.add.circle(x, y, 4).setStrokeStyle(3, 0xffc27a, 1).setDepth(this.y + 1);
      this.scene.tweens.add({ targets: ring, radius: q.radius, alpha: 0, duration: 260, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    });
  }

  private swingVisual(heavy: boolean, hit: boolean, axe = false) {
    const scene = this.scene;
    this.skin?.attack(heavy ? 300 : 240, this.facing);
    const arc = (heavy ? 1.6 : 1.1) * (axe ? 1.15 : 1);
    this.swingFlip = !this.swingFlip;
    const from = this.facing + (this.swingFlip ? -arc : arc);
    const to = this.facing + (this.swingFlip ? arc : -arc);
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setRotation(from).setScale(heavy ? 1.25 : 1);
    scene.tweens.add({
      targets: this.sword,
      rotation: to,
      duration: (heavy ? 150 : 100) * (axe ? 1.4 : 1),
      ease: 'Cubic.easeOut',
      onComplete: () => this.sword.setVisible(false),
    });

    const off = 10;
    const fine = this.skin ? 0.5 : 1;
    const slash = scene.add
      .image(this.x + Math.cos(this.facing) * off, this.y - 4 + Math.sin(this.facing) * off, this.skin ? 'lpc-slash' : 'slash')
      .setRotation(this.facing)
      .setScale((heavy ? 0.95 : 0.7) * (axe ? 1.2 : 1) * fine, (heavy ? 0.95 : 0.7) * (axe ? 1.2 : 1) * fine * (this.swingFlip ? 1 : -1))
      .setDepth(this.y + 1)
      .setAlpha(hit ? 1 : 0.7);
    scene.tweens.add({
      targets: slash,
      alpha: 0,
      scaleX: slash.scaleX * 1.15,
      duration: heavy ? 200 : 130,
      onComplete: () => slash.destroy(),
    });
  }

  /** 마법탄: 날아가다 처음 닿는 적을 맞힌다. 3타째는 터져서 주변까지 */
  private castBolt(step: ComboStep, target: Enemy | null, ambush = false) {
    const pk = perks();
    if (step.heavy && pk.cap) {
      // 삼중탄
      for (const off of [-STAFF.tripleSpread, STAFF.tripleSpread]) this.fireBolt(step, target, this.facing + off, false, false);
    }
    this.fireBolt(step, target, this.facing, ambush, pk.combo && !step.heavy);
  }

  private fireBolt(step: ComboStep, target: Enemy | null, ang: number, ambush: boolean, pierce: boolean) {
    const scene = this.scene;
    const heavy = step.heavy;
    const sx = this.x + Math.cos(ang) * 6;
    const sy = this.y - 6 + Math.sin(ang) * 6;
    const range = step.reach + (target ? 10 : 0);
    const mult = (step.mult + (heavy ? skillFx().finisherMult : 0)) * (ambush ? POWER_FX.ambush.mult : 1);
    const quake = heavy && build().powers.has('quake');
    let pierced: Enemy | null = null;
    const bolt = scene.add.image(sx, sy, heavy ? 'bolt-big' : 'bolt').setRotation(ang).setDepth(9000);
    sfx('bolt');
    // 지팡이 들어 올리기
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1).setRotation(ang - 0.5);
    scene.tweens.add({ targets: this.sword, rotation: ang, duration: 120, onComplete: () => this.sword.setVisible(false) });
    const flash = scene.add.circle(sx, sy, heavy ? 5 : 3, 0xbfe6ff, 0.9).setDepth(9001);
    scene.tweens.add({ targets: flash, alpha: 0, scale: 2, duration: 140, onComplete: () => flash.destroy() });

    let travelled = 0;
    let done = false;
    const speed = STAFF.bolt.speed;
    const finish = (hitEnemy: Enemy | null) => {
      if (done) return;
      done = true;
      scene.events.off('update', step2);
      const bx = bolt.x;
      const by = bolt.y;
      bolt.destroy();
      fxOf(scene).flash(bx, by, 0x9fd3ff, heavy ? 0.9 : 0.5, heavy ? 2 : 1);
      if (heavy) fxOf(scene).burst(bx, by, 0xbfe6ff, 14, 120);
      if (heavy) {
        sfx('blast');
        const r = STAFF.bolt.blastRadius * (quake ? 1.6 : 1);
        this.arena.playerBlast(bx, by + 4, r, { mult: mult + (quake ? 0.6 : 0), heavy: true, knock: 0.7, finisher: true, forceCrit: ambush });
        const ring = scene.add.circle(bx, by + 2, 4).setStrokeStyle(3, quake ? 0xffc27a : 0x9fd3ff, 1).setDepth(9001);
        scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
      } else if (hitEnemy) {
        this.arena.playerBlast(bx, by, 99, { mult, heavy: false, knock: 0.5, forceCrit: ambush }, hitEnemy);
      }
      for (let i = 0; i < (heavy ? 8 : 4); i++) {
        const a = Math.random() * Math.PI * 2;
        const p = scene.add.image(bx, by, 'px').setTint(i % 2 ? 0xbfe6ff : 0x6aa8ff).setDepth(9001);
        scene.tweens.add({ targets: p, x: bx + Math.cos(a) * 8, y: by + Math.sin(a) * 6, alpha: 0, duration: 220, onComplete: () => p.destroy() });
      }
    };
    const step2 = (_t: number, delta: number) => {
      if (!bolt.active || this.dead) {
        // 지도를 옮겨 탄이 사라졌으면 조용히 정리
        done = true;
        scene.events.off('update', step2);
        if (bolt.active) bolt.destroy();
        return;
      }
      const d = (speed * delta) / 1000;
      if (!settings.lowFx && Math.random() < 0.7) {
        const tp = scene.add.image(bolt.x, bolt.y, 'px').setTint(heavy ? 0x9fd3ff : 0xbfe6ff).setDepth(8999).setBlendMode(Phaser.BlendModes.ADD).setScale(heavy ? 1.3 : 1);
        scene.tweens.add({ targets: tp, alpha: 0, scale: 0.2, y: tp.y + Phaser.Math.Between(-2, 2), duration: 220, onComplete: () => tp.destroy() });
      }
      bolt.x += Math.cos(ang) * d;
      bolt.y += Math.sin(ang) * d;
      travelled += d;
      const e = this.arena.nearestEnemy(bolt.x, bolt.y + 4, STAFF.bolt.hitRadius + 6);
      if (e && e !== pierced) {
        if (pierce && !pierced) {
          // 관통탄: 첫 적을 맞히고 계속 날아간다
          pierced = e;
          this.arena.playerBlast(bolt.x, bolt.y, 99, { mult, heavy: false, knock: 0.5, forceCrit: ambush }, e);
          bolt.setTint(0xd8f0ff);
          return;
        }
        return finish(e);
      }
      if (travelled >= range || this.arena.solidAt(bolt.x, bolt.y + 4)) finish(null);
    };
    scene.events.on('update', step2);
  }

  /** 무기 기술 공통: 대기시간을 걸고 기술을 쓴다. 메아리면 잠시 뒤 한 번 더 */
  private useSkill(time: number) {
    const w = weaponType();
    const fx = skillFx();
    const tech = TECHS[currentTech()];
    const minCd = w === 'staff' ? 1500 : w === 'axe' ? 1200 : 1000;
    const rf = runeFx(run.save.techs, run.save.level);
    const mf = masteryTechFx(w, currentMasteryLevel());
    this.skillCooldown = Math.max(minCd, (tech.cooldown - fx.spinCdMs) * (1 - rf.cdPct - mf.cdPct - (this.arena.mercCombo('resonance') ? 0.1 : 0)));
    this.skillReadyAt = time + this.skillCooldown;
    this.arena.onTechUsed();
    if (mf.empowerHits > 0) {
      this.empowerLeft = mf.empowerHits;
      this.empowerUntil = time + 4000;
    }
    this.castSkill(1);
    if (build().sealWave) this.sealWave(time);
    // 메아리: 움직이는 기술(돌진 · 반격 자세)은 겹치면 어색해서 빼고
    if (build().powers.has('echo') && tech.id !== 'lunge' && tech.id !== 'parry' && tech.id !== 'sigwolf') {
      this.scene.time.delayedCall(POWER_FX.echo.delayMs, () => {
        if (this.dead || !this.active) return;
        this.castSkill(POWER_FX.echo.mult);
      });
    }
  }

  private castSkill(power: number) {
    const id = currentTech();
    const w = weaponType();
    const rf = runeFx(run.save.techs, run.save.level);
    const mf = masteryTechFx(w, currentMasteryLevel());
    const p = power * (1 + rf.dmgPct + mf.dmgPct + build().techPct);
    this.siphonLeft = 5;
    sfx(id === 'sigwyrm' || id === 'sighydra' ? 'blast' : id === 'sigchief' || id === 'siggolem' ? 'slam' : id === 'frost' ? 'frost' : id === 'fireball' ? 'blast' : id === 'chain' ? 'bolt' : w === 'axe' ? 'slam' : 'spin');
    if (id === 'frost') this.frostField(p);
    else if (id === 'slam') this.groundSlam(p);
    else if (id === 'spin') this.spinSlash(p);
    else if (id === 'lunge') this.lungeThrust(p);
    else if (id === 'parry') this.parryStance(p);
    else if (id === 'whirl') this.whirlwind(p);
    else if (id === 'throw') this.throwAxe(p);
    else if (id === 'fireball') this.fireball(p);
    else if (id === 'sigchief') this.sigChief(p);
    else if (id === 'sigwolf') this.sigWolf(p);
    else if (id === 'siggolem') this.sigGolem(p);
    else if (id === 'sighydra') this.sigHydra(p);
    else if (id === 'sigwyrm') this.sigWyrm(p);
    else this.chainBolt(p);
  }

  // ---- 보스 무기 고유 기술 ----

  private aimNearest(range: number): Enemy | null {
    const t = this.arena.nearestEnemy(this.x, this.y, range);
    if (t) this.facing = Math.atan2(t.y - this.y, t.x - this.x);
    return t;
  }

  private lockFor(ms: number) {
    const time = this.scene.time.now;
    this.attackLockUntil = time + ms;
    this.nextAttackAt = time + ms + 40;
  }

  private ringFx(x: number, y: number, r: number, color: number, ms = 300) {
    const ring = this.scene.add.circle(x, y, 5, color, 0.25).setStrokeStyle(3, color, 1).setDepth(y + 1);
    this.scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: ms, onComplete: () => ring.destroy() });
  }

  /** 족장 「왕의 호령」: 앞으로 뻗는 충격파 (적마다 한 번만) */
  private sigChief(power: number) {
    const c = TECH_FX.sigchief;
    const k = this.techRange();
    this.aimNearest(c.steps[2] * k + 20);
    this.lockFor(320);
    const skip = new Set<Enemy>();
    const { x, y, facing } = this;
    c.steps.forEach((d, i) =>
      this.scene.time.delayedCall(i * c.gapMs, () => {
        if (this.dead || !this.active) return;
        const bx = x + Math.cos(facing) * d * k;
        const by = y + Math.sin(facing) * d * k;
        this.arena.playerBlast(bx, by, c.radius * k, { mult: c.mult * power, heavy: true, knock: 1, stunMs: this.techStun(c.stunMs), skip, tech: true, onHit: this.techHit });
        this.ringFx(bx, by, c.radius * k, 0xffb060);
        this.scene.cameras.main.shake(80, 0.005);
      }),
    );
  }

  /** 늑대 「송곳니 연격」: 가까운 적 사이를 뛰어다니며 문다 */
  private sigWolf(power: number) {
    const c = TECH_FX.sigwolf;
    const total = c.bites * c.gapMs;
    const time = this.scene.time.now;
    this.lockFor(total);
    this.invulnUntil = Math.max(this.invulnUntil, time + total + 120);
    const range = c.range * this.techRange();
    for (let i = 0; i < c.bites; i++) {
      this.scene.time.delayedCall(i * c.gapMs, () => {
        if (this.dead || !this.active) return;
        const near = this.arena.enemiesNear(this.x, this.y, range).filter((e) => !e.downed);
        if (!near.length) return;
        const t = near[i % Math.min(3, near.length)];
        // 벽 속으로 들어가지 않게: 막혀 있으면 자리는 그대로 두고 물기만 한다
        const side = i % 2 ? 1 : -1;
        const nx = t.x + side * (t.radius + 9);
        if (!this.arena.solidAt(nx, t.y) && !this.arena.solidAt(nx, t.y - 6)) {
          const look = this.skin ?? this;
          const g = this.scene.add.image(look.x, look.y, look.texture.key, look.frame.name).setOrigin(look.originX, look.originY).setScale(look.scaleX, look.scaleY).setFlipX(look.flipX).setTint(0xc0d0ff).setAlpha(0.6).setDepth(this.y - 1);
          this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
          (this.body as Phaser.Physics.Arcade.Body).reset(nx, t.y);
        }
        this.facing = Math.atan2(t.y - this.y, t.x - this.x);
        this.skin?.attack(c.gapMs, this.facing);
        this.arena.playerBlast(t.x, t.y, 99, { mult: c.mult * power, heavy: false, knock: 0.2, tech: true, onHit: this.techHit }, t);
        const s = this.scene.add.image(t.x, t.y - 4, 'slash').setRotation(this.facing).setScale(0.6).setTint(0xdfe8ff).setDepth(t.y + 2);
        this.scene.tweens.add({ targets: s, alpha: 0, duration: 160, onComplete: () => s.destroy() });
        sfx('spin');
      });
    }
  }

  /** 골렘 「심장석 파동」: 두 번 퍼진다 */
  private sigGolem(power: number) {
    const c = TECH_FX.siggolem;
    this.lockFor(c.gapMs + 80);
    c.radii.forEach((base, i) =>
      this.scene.time.delayedCall(i * c.gapMs, () => {
        if (this.dead || !this.active) return;
        const r = base * this.techRange();
        this.arena.playerBlast(this.x, this.y, r, { mult: c.mult * power, heavy: true, knock: i ? 1.2 : 0, stunMs: i ? this.techStun(c.stunMs) : undefined, tech: true, onHit: this.techHit });
        this.ringFx(this.x, this.y, r, i ? 0xff7a30 : 0xffc060, 340);
        this.scene.cameras.main.shake(120, 0.007);
        if (i) sfx('slam');
      }),
    );
  }

  /** 히드라 「맹독 분출」 */
  private sigHydra(power: number) {
    const c = TECH_FX.sighydra;
    const t = this.aimNearest(c.range * this.techRange());
    this.lockFor(240);
    const x = t ? t.x : this.x + Math.cos(this.facing) * 50;
    const y = t ? t.y : this.y + Math.sin(this.facing) * 50;
    const r = c.radius * this.techRange();
    const onHit = (e: Enemy) => {
      if (e.alive) this.arena.techDot(e, 'poison', c.poisonPerSec, c.poisonMs);
      this.techHit(e);
    };
    this.arena.playerBlast(x, y, r, { mult: c.mult * power, heavy: true, knock: 0.3, tech: true, onHit });
    this.ringFx(x, y, r, 0x8ae04a, 420);
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const p = this.scene.add.image(x, y - 4, 'px').setTint(0xa8f060).setScale(2).setDepth(9000);
      this.scene.tweens.add({ targets: p, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, duration: 450, onComplete: () => p.destroy() });
    }
  }

  /** 드래곤 「용염 베기」: 부채꼴 불길 */
  private sigWyrm(power: number) {
    const c = TECH_FX.sigwyrm;
    const reach = c.reach * this.techRange();
    this.aimNearest(reach + 20);
    this.lockFor(300);
    this.skin?.attack(300, this.facing);
    const onHit = (e: Enemy) => {
      if (e.alive) this.arena.techDot(e, 'fire', c.burnPerSec, c.burnMs);
      this.techHit(e);
    };
    this.arena.playerStrike({ reach, halfAngle: c.halfAngle, mult: c.mult * power, angle: this.facing, heavy: true, knock: 0.8, tech: true, onHit });
    for (let i = 0; i < 26; i++) {
      const a = this.facing + (Math.random() * 2 - 1) * c.halfAngle;
      const d = reach * (0.5 + Math.random() * 0.5);
      const p = this.scene.add.circle(this.x, this.y - 4, 3, [0xff6a2a, 0xffa040, 0xffe08a][i % 3], 0.9).setDepth(9000);
      this.scene.tweens.add({ targets: p, x: this.x + Math.cos(a) * d, y: this.y - 4 + Math.sin(a) * d, scale: 1.8, alpha: 0, duration: 320 + Math.random() * 160, onComplete: () => p.destroy() });
    }
  }

  // ---- 봉인 수호자 3세트 ----
  private sealShieldUntil = 0;
  private sealReadyAt = 0;

  private sealWave(time: number) {
    this.arena.playerBlast(this.x, this.y, SEAL_FX.radius, { mult: SEAL_FX.mult, heavy: false, knock: 0.5, proc: false });
    this.ringFx(this.x, this.y - 3, SEAL_FX.radius, 0xb48aff, 380);
    if (time < this.sealReadyAt) return;
    this.sealReadyAt = time + SEAL_FX.shieldCdMs;
    this.sealShieldUntil = time + SEAL_FX.shieldMs;
    const s = this.scene.add.circle(this.x, this.y - 5, 11).setStrokeStyle(2, 0xb48aff, 0.9).setDepth(this.y + 3);
    const ev = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (this.active && !this.dead && this.scene.time.now < this.sealShieldUntil) return void s.setPosition(this.x, this.y - 5).setDepth(this.y + 3);
        ev.remove();
        s.destroy();
      },
    });
  }

  /** 기술 범위 배율 (스킬 트리 + 룬 + 숙련) */
  private techRange() {
    return 1 + skillFx().spinRadiusPct + runeFx(run.save.techs, run.save.level).rangePct + masteryTechFx(weaponType(), currentMasteryLevel()).rangePct;
  }

  /** 기술 기절 시간 배율 (도끼 숙련 40) */
  private techStun(ms: number) {
    return Math.round(ms * (1 + masteryTechFx(weaponType(), currentMasteryLevel()).stunPct));
  }

  /** 기술로 맞힐 때 공통: 불길의 룬 · 흡수의 룬 · 마력 순환 */
  private techHit = (e: Enemy) => {
    const rf = runeFx(run.save.techs, run.save.level);
    if (rf.burnPerSec > 0 && e.alive) this.arena.techDot(e, 'fire', rf.burnPerSec, 3000);
    if (rf.siphonPct > 0 && this.siphonLeft > 0 && !this.dead) {
      this.siphonLeft--;
      const before = this.hp;
      this.hp = Math.min(stats().maxHp, this.hp + stats().maxHp * rf.siphonPct);
      if (this.hp > before) this.arena.onPlayerHealed(this.hp - before);
    }
    const kc = masteryTechFx(weaponType(), currentMasteryLevel()).killCdMs;
    if (kc > 0 && !e.alive) this.skillReadyAt = Math.max(this.scene.time.now, this.skillReadyAt - kc);
  };

  /** 검 「돌진 찌르기」: 앞으로 미끄러지며 길 위의 적을 꿰뚫고 출혈 */
  private lungeThrust(power: number) {
    const c = TECH_FX.lunge;
    const time = this.scene.time.now;
    const target = this.arena.nearestEnemy(this.x, this.y, c.length * this.techRange());
    if (target) this.facing = Math.atan2(target.y - this.y, target.x - this.x);
    const len = c.length * this.techRange();
    const ms = (len / c.speed) * 1000;
    this.lungeVec = { x: Math.cos(this.facing) * c.speed, y: Math.sin(this.facing) * c.speed };
    this.lungeUntil = time + ms;
    this.skin?.attack(ms + 60, this.facing);
    this.attackLockUntil = time + ms + 120;
    this.nextAttackAt = time + ms + 140;
    this.invulnUntil = Math.max(this.invulnUntil, time + ms + 100);
    const skip = new Set<Enemy>();
    const onHit = (e: Enemy, dmg: number) => {
      if (e.alive) this.arena.techDot(e, 'bleed', c.bleedPerSec, c.bleedMs);
      this.techHit(e);
      void dmg;
    };
    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.4).setRotation(this.facing);
    const ev = scene.time.addEvent({
      delay: 30,
      repeat: Math.ceil(ms / 30),
      callback: () => {
        if (this.dead || !this.active) return;
        this.arena.playerBlast(this.x, this.y - 3, c.width, { mult: c.mult * power, heavy: true, knock: 0.8, skip, tech: true, onHit });
        const g = scene.add.image(this.x, this.y - 4, 'slash').setRotation(this.facing).setScale(0.5).setTint(0xffe0e0).setAlpha(0.6).setDepth(this.y);
        scene.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
      },
    });
    scene.time.delayedCall(ms + 60, () => {
      ev.remove();
      this.sword.setVisible(false);
    });
  }

  /** 검 「반격 자세」: 막는 동안 맞으면 큰 반격, 아니면 가벼운 베기 */
  private parryStance(power: number) {
    const c = TECH_FX.parry;
    const time = this.scene.time.now;
    this.parryUntil = time + c.ms;
    this.parryPower = power;
    this.attackLockUntil = time + c.ms;
    this.nextAttackAt = time + c.ms;
    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.3).setRotation(-Math.PI / 2 + 0.3);
    const ring = scene.add.circle(this.x, this.y - 4, 12).setStrokeStyle(2, 0x9fe0ff, 0.9).setDepth(this.y + 2);
    scene.tweens.add({ targets: ring, alpha: 0.3, yoyo: true, repeat: 2, duration: c.ms / 6, onUpdate: () => ring.setPosition(this.x, this.y - 4), onComplete: () => ring.destroy() });
    scene.time.delayedCall(c.ms, () => {
      if (this.parryUntil === 0 || this.dead) return; // 이미 반격함
      this.parryUntil = 0;
      this.sword.setVisible(false);
      this.arena.playerStrike({ reach: 28 * this.techRange(), halfAngle: Math.PI / 2, mult: c.missMult * power, angle: this.facing, heavy: false, tech: true, onHit: this.techHit });
      this.swingVisual(false, true, false);
    });
  }
  private parryPower = 1;

  /** 맞는 순간 반격 자세였으면 막고 반격 */
  private tryParry(time: number, fromX: number, fromY: number): boolean {
    if (time >= this.parryUntil) return false;
    const c = TECH_FX.parry;
    this.parryUntil = 0;
    this.invulnUntil = time + c.invulnMs;
    this.facing = Math.atan2(fromY - this.y, fromX - this.x);
    sfx('legend');
    this.scene.cameras.main.flash(120, 200, 240, 255);
    this.arena.floatText(this.x, this.y - 20, '반격!', '#9fe0ff', 16);
    this.arena.playerStrike({ reach: c.counterReach * this.techRange(), halfAngle: Math.PI, mult: c.counterMult * this.parryPower, angle: this.facing, heavy: true, forceCrit: true, knock: 1.4, tech: true, onHit: this.techHit });
    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.6).setRotation(this.facing - 1.2);
    this.skin?.spin(220);
    scene.tweens.add({ targets: this.sword, rotation: this.facing + 1.2, duration: 160, onComplete: () => this.sword.setVisible(false) });
    const ring = scene.add.circle(this.x, this.y - 3, 6).setStrokeStyle(3, 0x9fe0ff, 1).setDepth(this.y + 1);
    scene.tweens.add({ targets: ring, radius: c.counterReach, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
    this.attackLockUntil = time + 200;
    this.nextAttackAt = time + 220;
    return true;
  }

  /** 도끼 「휩쓸기」: 세 바퀴, 마지막에 끌어당김 */
  private whirlwind(power: number) {
    const c = TECH_FX.whirl;
    const time = this.scene.time.now;
    const total = c.gapMs * c.spins;
    this.attackLockUntil = time + total;
    this.nextAttackAt = time + total + 40;
    const scene = this.scene;
    for (let i = 0; i < c.spins; i++) {
      scene.time.delayedCall(i * c.gapMs, () => {
        if (this.dead || !this.active) return;
        const last = i === c.spins - 1;
        this.skin?.spin(c.gapMs);
        const r = c.reach * this.techRange();
        this.arena.playerStrike({ reach: r, halfAngle: Math.PI, mult: c.mult * power, angle: this.facing, heavy: last, knock: last ? -1.1 : this.skillKnock(0.4), tech: true, onHit: this.techHit });
        if (i > 0) sfx('spin');
        scene.tweens.killTweensOf(this.sword);
        this.sword.setVisible(true).setScale(1.5).setRotation(this.facing);
        scene.tweens.add({ targets: this.sword, rotation: this.facing + Math.PI * 2, duration: c.gapMs - 20, onComplete: () => this.sword.setVisible(false) });
        const ring = scene.add.circle(this.x, this.y - 3, 6).setStrokeStyle(3, last ? 0xff9a4a : 0xffc27a, 1).setDepth(this.y + 1);
        scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
        this.dust(4);
      });
    }
  }

  /** 도끼 「투척 도끼」: 갈 때 한 번, 돌아올 때 한 번 */
  private throwAxe(power: number) {
    const c = TECH_FX.throw;
    const time = this.scene.time.now;
    const scene = this.scene;
    const target = this.arena.nearestEnemy(this.x, this.y, c.range * this.techRange());
    if (target) this.facing = Math.atan2(target.y - this.y, target.x - this.x);
    this.attackLockUntil = time + 200;
    this.nextAttackAt = time + 260;
    const range = c.range * this.techRange();
    const sx = this.x;
    const sy = this.y - 5;
    const tx = sx + Math.cos(this.facing) * range;
    const ty = sy + Math.sin(this.facing) * range;
    this.skin?.attack(200, this.facing);
    const axe = scene.add.image(sx, sy, 'axe').setDepth(9000).setScale(1.3);
    const outSkip = new Set<Enemy>();
    const backSkip = new Set<Enemy>();
    const hitAt = (skip: Set<Enemy>) => {
      if (!axe.active || this.dead) return;
      axe.rotation += 0.5;
      this.arena.playerBlast(axe.x, axe.y + 4, c.radius, { mult: c.mult * power, heavy: true, knock: 0.6, skip, tech: true, onHit: this.techHit });
    };
    const outMs = (range / c.speed) * 1000;
    scene.tweens.add({
      targets: axe,
      x: tx,
      y: ty,
      duration: outMs,
      ease: 'Sine.easeOut',
      onUpdate: () => hitAt(outSkip),
      onComplete: () => {
        if (!axe.active) return;
        const back = { t: 0 };
        const fx0 = axe.x;
        const fy0 = axe.y;
        scene.tweens.add({
          targets: back,
          t: 1,
          duration: outMs,
          ease: 'Sine.easeIn',
          onUpdate: () => {
            if (!axe.active) return;
            axe.setPosition(fx0 + (this.x - fx0) * back.t, fy0 + (this.y - 5 - fy0) * back.t);
            hitAt(backSkip);
          },
          onComplete: () => axe.destroy(),
        });
      },
    });
  }

  /** 지팡이 「화염구」: 큰 불덩이가 터지며 화상 */
  private fireball(power: number) {
    const c = TECH_FX.fireball;
    const time = this.scene.time.now;
    const scene = this.scene;
    const range = c.range * this.techRange();
    const target = this.arena.nearestEnemy(this.x, this.y, range);
    if (target) this.facing = Math.atan2(target.y - this.y, target.x - this.x);
    this.attackLockUntil = time + 250;
    this.nextAttackAt = time + 280;
    const tx = target ? target.x : this.x + Math.cos(this.facing) * range * 0.7;
    const ty = target ? target.y : this.y + Math.sin(this.facing) * range * 0.7;
    const sx = this.x + Math.cos(this.facing) * 6;
    const sy = this.y - 6;
    const ball = scene.add.circle(sx, sy, 5, 0xff8a3a, 1).setStrokeStyle(2, 0xffe0a0, 1).setDepth(9000);
    const dist = Math.hypot(tx - sx, ty - sy);
    scene.tweens.add({
      targets: ball,
      x: tx,
      y: ty - 4,
      duration: Math.max(120, (dist / c.speed) * 1000),
      onUpdate: () => {
        const p = scene.add.image(ball.x, ball.y, 'px').setTint(0xffb050).setDepth(8999);
        scene.tweens.add({ targets: p, alpha: 0, y: p.y - 4, duration: 200, onComplete: () => p.destroy() });
      },
      onComplete: () => {
        ball.destroy();
        if (this.dead || !this.active) return;
        const r = c.radius * this.techRange();
        sfx('blast');
        scene.cameras.main.shake(140, 0.008);
        const onHit = (e: Enemy) => {
          if (e.alive) this.arena.techDot(e, 'fire', c.burnPerSec, c.burnMs);
          this.techHit(e);
        };
        this.arena.playerBlast(tx, ty, r, { mult: c.mult * power, heavy: true, knock: 1, tech: true, onHit });
        const ring = scene.add.circle(tx, ty, 6, 0xff8a3a, 0.5).setStrokeStyle(4, 0xffc27a, 1).setDepth(9001);
        scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
      },
    });
  }

  /** 지팡이 「번개 사슬」: 적 사이를 튄다 */
  private chainBolt(power: number) {
    const c = TECH_FX.chain;
    const time = this.scene.time.now;
    const scene = this.scene;
    this.attackLockUntil = time + 220;
    this.nextAttackAt = time + 260;
    const range = c.range * this.techRange();
    let cur = this.arena.nearestEnemy(this.x, this.y, c.firstRange * this.techRange());
    if (!cur) {
      this.arena.floatText(this.x, this.y - 18, '대상 없음', '#bfe6ff', 11);
      return;
    }
    const hit = new Set<Enemy>();
    let px = this.x;
    let py = this.y - 8;
    const jump = (n: number) => {
      if (!cur || this.dead || !this.active) return;
      const e = cur;
      hit.add(e);
      const g = scene.add.graphics().setDepth(9600);
      g.lineStyle(2, 0xbfe6ff, 1);
      g.beginPath();
      g.moveTo(px, py);
      for (let k = 1; k < 4; k++) g.lineTo(px + ((e.x - px) * k) / 4 + Phaser.Math.Between(-4, 4), py + ((e.y - 4 - py) * k) / 4 + Phaser.Math.Between(-4, 4));
      g.lineTo(e.x, e.y - 4);
      g.strokePath();
      scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
      this.arena.playerBlast(e.x, e.y, 99, { mult: c.mult * power, heavy: false, knock: 0.3, stunMs: this.techStun(c.stunMs), tech: true, onHit: this.techHit }, e);
      px = e.x;
      py = e.y - 4;
      if (n + 1 >= c.jumps) return;
      cur = this.arena.enemiesNear(e.x, e.y, range).find((x) => !hit.has(x)) ?? null;
      if (cur) scene.time.delayedCall(70, () => jump(n + 1));
    };
    jump(0);
  }

  /** 소용돌이 특성이면 기술에 맞은 적을 끌어당긴다 */
  private skillKnock(normal: number) {
    return skillFx().pull ? -1.1 : normal;
  }

  /** 검 기술 「회전 베기」 (+ 숙련 15: 사방으로 검기) */
  private spinSlash(power: number) {
    const fx = skillFx();
    const time = this.scene.time.now;
    const radius = PLAYER.skill.radius * this.techRange();
    this.arena.playerStrike({ reach: radius, halfAngle: Math.PI, mult: (PLAYER.skill.mult + fx.spinMult) * power, angle: this.facing, heavy: true, knock: this.skillKnock(1), tech: true, onHit: this.techHit });
    this.attackLockUntil = time + 280;
    this.skin?.spin(340);
    this.nextAttackAt = time + 300;

    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.5).setRotation(this.facing);
    scene.tweens.add({
      targets: this.sword,
      rotation: this.facing + Math.PI * 2,
      duration: 260,
      ease: 'Sine.easeOut',
      onComplete: () => this.sword.setVisible(false),
    });
    const ring = scene.add.circle(this.x, this.y - 3, 6).setStrokeStyle(3, power < 1 ? 0xffd27a : 0xfff3c4, 1).setDepth(this.y + 1);
    scene.tweens.add({ targets: ring, radius, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    // 회전 잔상: 칼날 자국 네 개가 함께 돈다 + 둘레에서 불꽃
    const fxs = fxOf(scene);
    for (let i = 0; i < 4; i++) {
      const a0 = this.facing + (Math.PI / 2) * i;
      const sl = scene.add.image(this.x, this.y - 3, 'slash').setScale(0.75).setAlpha(0.8).setTint(0xfff3c4).setDepth(this.y + 1.5).setBlendMode(Phaser.BlendModes.ADD);
      const st = { a: a0 };
      scene.tweens.add({
        targets: st,
        a: a0 + Math.PI * 1.5,
        duration: 260,
        ease: 'Sine.easeOut',
        onUpdate: () => sl.setPosition(this.x + Math.cos(st.a) * radius * 0.55, this.y - 3 + Math.sin(st.a) * radius * 0.45).setRotation(st.a + Math.PI / 2),
        onComplete: () => sl.destroy(),
      });
      scene.tweens.add({ targets: sl, alpha: 0, duration: 260, ease: 'Cubic.easeIn' });
    }
    scene.time.delayedCall(120, () => fxs.ringBurst(this.x, this.y - 3, radius * 0.8, 0xfff0b0, 16));

    if (perks().skill) {
      // 검기: 여덟 갈래로 날아가는 칼바람
      const wv = PLAYER.waves;
      const x0 = this.x;
      const y0 = this.y - 3;
      scene.time.delayedCall(90, () => {
        if (this.dead) return;
        this.arena.playerBlast(x0, y0, wv.radius * (1 + fx.spinRadiusPct * 0.5), { mult: wv.mult * power * (1 + fx.spinMult * 0.3), heavy: false, knock: 0.6 });
      });
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const sl = scene.add.image(x0, y0, 'slash').setRotation(a).setScale(0.6).setDepth(this.y + 2).setTint(0xfff3c4);
        scene.tweens.add({ targets: sl, x: x0 + Math.cos(a) * wv.radius, y: y0 + Math.sin(a) * wv.radius, alpha: 0, duration: 300, ease: 'Cubic.easeOut', onComplete: () => sl.destroy() });
      }
    }
  }

  /** 지팡이 기술 「서리 장판」: 적 발밑에 얼음 장판. 여러 번 피해 + 얼림 (+ 숙련 15: 끝날 때 폭발) */
  private frostField(power: number) {
    const fx = skillFx();
    const sk = STAFF.skill;
    const time = this.scene.time.now;
    const radius = sk.radius * this.techRange();
    this.attackLockUntil = time + 250;
    this.nextAttackAt = time + 260;
    const target = this.arena.nearestEnemy(this.x, this.y, sk.range);
    const x = target ? target.x : this.x + Math.cos(this.facing) * 40;
    const y = target ? target.y : this.y + Math.sin(this.facing) * 40;
    const scene = this.scene;
    const field = scene.add.image(x, y, 'frost').setDepth(1.7).setAlpha(0).setScale((radius * 2) / 64 * 0.6);
    scene.tweens.add({ targets: field, alpha: 0.85, scale: (radius * 2) / 64, duration: 200, ease: 'Back.easeOut' });
    const fxs = fxOf(scene);
    fxs.ring(x, y, radius, 0xd8f4ff, 300, 2);
    fxs.burst(x, y - 2, 0xbfe6ff, 10, 70);
    this.sword.setVisible(true).setScale(1.2).setRotation(-Math.PI / 2);
    scene.time.delayedCall(220, () => this.sword.setVisible(false));
    const burst = perks().skill;
    let n = 0;
    const tick = () => {
      n++;
      fxs.shards(x, y, radius * 0.9, 5);
      this.arena.playerBlast(x, y, radius, { mult: (sk.mult + fx.spinMult * 0.25) * power, heavy: false, knock: skillFx().pull ? -0.6 : 0, stunMs: this.techStun(sk.stunMs), tech: true, onHit: this.techHit });
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * radius;
        const p = scene.add.image(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 'px').setTint(0xe6f6ff).setDepth(2);
        scene.tweens.add({ targets: p, y: p.y - 8, alpha: 0, duration: 400, onComplete: () => p.destroy() });
      }
      if (n >= sk.ticks) {
        scene.tweens.add({ targets: field, alpha: 0, duration: 300, onComplete: () => field.destroy() });
        if (burst && !this.dead) {
          sfx('blast');
          this.arena.playerBlast(x, y, radius * 1.2, { mult: STAFF.frostBurst * power * (1 + fx.spinMult * 0.3), heavy: true, knock: 1 });
          const ring = scene.add.circle(x, y, 6).setStrokeStyle(4, 0xbfe6ff, 1).setDepth(9001);
          scene.tweens.add({ targets: ring, radius: radius * 1.2, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
        }
      }
    };
    tick();
    scene.time.addEvent({ delay: sk.tickMs, repeat: sk.ticks - 2, callback: tick });
  }

  /** 도끼 기술 「대지 강타」: 살짝 뛰어올라 내려찍어 주변 적을 기절시킨다 (+ 숙련 15: 여진) */
  private groundSlam(power: number) {
    const fx = skillFx();
    const sk = AXE.skill;
    const time = this.scene.time.now;
    const radius = sk.radius * this.techRange();
    this.attackLockUntil = time + 420;
    this.nextAttackAt = time + 440;
    const scene = this.scene;
    scene.tweens.killTweensOf(this.sword);
    this.sword.setVisible(true).setScale(1.5).setRotation(-Math.PI / 2 + (Math.cos(this.facing) < 0 ? -0.6 : 0.6));
    scene.tweens.add({ targets: this, scaleY: 1.2, duration: 110, yoyo: true });
    const shock = (r: number, mult: number, color: number) => {
      this.arena.playerStrike({ reach: r, halfAngle: Math.PI, mult, angle: this.facing, heavy: true, knock: this.skillKnock(0.6), stunMs: this.techStun(sk.stunMs), tech: true, onHit: this.techHit });
      scene.cameras.main.shake(160, 0.01);
      const ring = scene.add.circle(this.x, this.y, 6).setStrokeStyle(4, color, 1).setDepth(this.y + 1);
      scene.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 320, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
      // 바닥이 갈라지고 흙·돌이 튄다
      const crack = scene.add.graphics().setDepth(1.6);
      crack.lineStyle(1.5, 0x2a1a10, 0.85);
      for (let i = 0; i < 7; i++) {
        let a = (Math.PI * 2 * i) / 7 + Math.random() * 0.5;
        let cx = this.x;
        let cy = this.y;
        crack.beginPath();
        crack.moveTo(cx, cy);
        for (let k = 0; k < 3; k++) {
          a += (Math.random() - 0.5) * 0.8;
          const seg = (r * 0.75) / 3;
          cx += Math.cos(a) * seg;
          cy += Math.sin(a) * seg * 0.7;
          crack.lineTo(cx, cy);
        }
        crack.strokePath();
      }
      crack.fillStyle(0x6b4a2a, 0.3).fillEllipse(this.x, this.y, r * 1.1, r * 0.75);
      scene.tweens.add({ targets: crack, alpha: 0, duration: 900, delay: 300, onComplete: () => crack.destroy() });
      const fxs = fxOf(scene);
      fxs.debris(this.x, this.y, r * 0.6, 0x8a6a4a, 18);
      fxs.dust(this.x, this.y, 14);
      fxs.flash(this.x, this.y, color, 0.6, 2);
    };
    scene.tweens.add({
      targets: this.sword,
      rotation: Math.cos(this.facing) < 0 ? Math.PI * 0.9 : Math.PI * 0.1,
      duration: 170,
      delay: 110,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.sword.setVisible(false);
        if (this.dead) return;
        shock(radius, (sk.mult + fx.spinMult) * power, 0xffc27a);
        if (perks().skill) {
          const af = AXE.aftershock;
          scene.time.delayedCall(af.delayMs, () => {
            if (this.dead || !this.active) return;
            sfx('slam');
            shock(radius * af.radiusMult, (sk.mult + fx.spinMult) * power * af.mult, 0xff9a4a);
          });
        }
      },
    });
  }

  // ---- 보조 기술 ----
  private useAux(time: number) {
    const id = run.save.aux;
    if (!auxUnlocked(id, run.save.level)) return;
    this.auxCooldown = AUX[id].cooldown;
    this.auxReadyAt = time + this.auxCooldown;
    if (id === 'dash') this.auxDash(time);
    else if (id === 'guard') this.auxGuard(time);
    else if (id === 'bomb') this.auxBomb();
    else this.auxCry(time);
  }

  private auxDash(time: number) {
    const target = this.arena.nearestEnemy(this.x, this.y, 90);
    const mx = controls.moveX;
    const my = controls.moveY;
    const len = Math.hypot(mx, my);
    const ang = len > 0.2 ? Math.atan2(my, mx) : target ? Math.atan2(target.y - this.y, target.x - this.x) : this.facing;
    this.facing = ang;
    this.dashDir = { x: Math.cos(ang), y: Math.sin(ang) };
    this.dashUntil = time + AUX_FX.dash.ms;
    this.dashHits = new Set();
    this.pstate = 'dash';
    this.attackLockUntil = 0;
    this.setAlpha(0.85);
    sfx('dodge');
    sfx('heavy');
    this.swingVisual(true, true);
    this.dust(5);
  }

  private auxGuard(time: number) {
    this.guardUntil = time + AUX_FX.guard.ms;
    sfx('success');
    const burst = this.scene.add.circle(this.x, this.y - 5, 6).setStrokeStyle(3, 0xffd86a, 1).setDepth(this.y + 3);
    this.scene.tweens.add({ targets: burst, radius: 22, alpha: 0, duration: 320, onComplete: () => burst.destroy() });
    this.arena.floatText(this.x, this.y - 20, '수호 태세', '#ffd86a', 13);
  }

  private auxBomb() {
    const fx = AUX_FX.bomb;
    const target = this.arena.nearestEnemy(this.x, this.y, fx.range);
    const tx = target ? target.x : this.x + Math.cos(this.facing) * 50;
    const ty = target ? target.y : this.y + Math.sin(this.facing) * 50;
    if (target) this.facing = Math.atan2(ty - this.y, tx - this.x);
    const scene = this.scene;
    const sx = this.x;
    const sy = this.y - 8;
    const bomb = scene.add.image(sx, sy, 'bomb-proj').setDepth(9000);
    sfx('swing');
    const shadow = scene.add.image(sx, this.y + 1, 'shadow').setScale(0.5).setDepth(1.5);
    const prog = { t: 0 };
    scene.tweens.add({
      targets: prog,
      t: 1,
      duration: fx.flight,
      onUpdate: () => {
        const t = prog.t;
        bomb.setPosition(sx + (tx - sx) * t, sy + (ty - 4 - sy) * t - Math.sin(t * Math.PI) * 26).setRotation(t * 8);
        shadow.setPosition(sx + (tx - sx) * t, this.y + 1 + (ty - this.y) * t);
      },
      onComplete: () => {
        bomb.destroy();
        shadow.destroy();
        if (this.dead || !this.active) return;
        sfx('explode');
        scene.cameras.main.shake(140, 0.006);
        this.arena.playerBlast(tx, ty, fx.radius, { mult: fx.mult, heavy: true, knock: 1 });
        const boom = scene.add.image(tx, ty - 2, 'glow').setTint(0xff7a2a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setDepth(9500);
        scene.tweens.add({ targets: boom, scale: fx.radius / 10, alpha: 0, duration: 300, onComplete: () => boom.destroy() });
        const ring = scene.add.circle(tx, ty, 4).setStrokeStyle(3, 0xffb060, 1).setDepth(9001);
        scene.tweens.add({ targets: ring, radius: fx.radius, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
        for (let i = 0; i < fx.fires; i++) {
          const a = (Math.PI * 2 * i) / fx.fires;
          this.arena.spawnFire(tx + Math.cos(a) * 10, ty + Math.sin(a) * 7);
        }
        this.arena.spawnFire(tx, ty);
      },
    });
  }

  private auxCry(time: number) {
    this.cryUntil = time + AUX_FX.cry.ms;
    sfx('roar');
    this.scene.cameras.main.shake(160, 0.004);
    for (let k = 0; k < 2; k++) {
      const ring = this.scene.add.circle(this.x, this.y - 4, 4).setStrokeStyle(3, 0xff5a4a, 1).setDepth(this.y + 5);
      this.scene.tweens.add({ targets: ring, radius: 30, alpha: 0, duration: 450, delay: k * 120, onComplete: () => ring.destroy() });
    }
    this.arena.floatText(this.x, this.y - 22, '전투 함성!', '#ff8a7a', 15);
  }

  private startDodge(time: number) {
    sfx('dodge');
    const mx = controls.moveX;
    const my = controls.moveY;
    const len = Math.hypot(mx, my);
    this.dodgeDir = len > 0 ? { x: mx / len, y: my / len } : { x: Math.cos(this.facing), y: Math.sin(this.facing) };
    this.facing = Math.atan2(this.dodgeDir.y, this.dodgeDir.x);
    this.pstate = 'dodge';
    this.dodgeHits = new Set();
    this.dodgeUntil = time + PLAYER.dodge.duration;
    this.dodgeReadyAt = time + PLAYER.dodge.duration + PLAYER.dodge.cooldown * (1 - skillFx().dodgeCdPct);
    this.attackLockUntil = 0;
    this.comboIndex = 0;
    this.setAlpha(0.65);
    this.scene.tweens.add({
      targets: this,
      angle: this.dodgeDir.x >= 0 ? 360 : -360,
      duration: PLAYER.dodge.duration,
      onComplete: () => this.setAngle(0),
    });
    this.dust(3);
    fxOf(this.scene).dust(this.x, this.y + 1, 5);
  }

  private endDodge(time: number) {
    this.pstate = 'normal';
    this.setAlpha(1);
    if (build().powers.has('ambush')) {
      this.ambushUntil = time + POWER_FX.ambush.windowMs;
      this.spark(0xfff0a0);
    }
  }

  private dust(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-4, 4), this.y, 'px').setTint(0xd8cfb5).setDepth(2);
      this.scene.tweens.add({
        targets: p,
        y: p.y - Phaser.Math.Between(3, 7),
        alpha: 0,
        duration: 300,
        onComplete: () => p.destroy(),
      });
    }
  }

  /** 물약: 최대 체력의 일부 회복 */
  private drinkPotion(time: number) {
    if (this.dead || time < this.potionReadyAt || run.save.potions <= 0 || this.hp >= stats().maxHp) return;
    run.save.potions--;
    sfx('potion');
    this.potionReadyAt = time + POTION.cooldownMs;
    const before = this.hp;
    this.hp += stats().maxHp * POTION.healRatio;
    this.arena.onPlayerHealed(this.hp - before);
    for (let i = 0; i < 6; i++) {
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-5, 5), this.y - Phaser.Math.Between(0, 8), 'px').setTint(0x7dff9a).setDepth(this.y + 2);
      this.scene.tweens.add({ targets: p, y: p.y - 12, alpha: 0, duration: 500, delay: i * 40, onComplete: () => p.destroy() });
    }
  }

  /** 잠깐 바꾼 색(귀환 주문 등)을 갑옷 색으로 되돌린다 */
  restoreTint() {
    if (!this.dead) this.setTint(this.bodyTint);
  }

  /** 회복 (레벨 업 등) */
  healFull() {
    this.hp = stats().maxHp;
  }

  /** 적에게 맞음. atk = 적 공격력 (내 방어력으로 줄인다). 무적이면 false */
  hurt(atk: number, fromX: number, fromY: number): boolean {
    if (this.dead || this.invulnerable) return false;
    const time = this.scene.time.now;
    if (this.tryParry(time, fromX, fromY)) return false;
    if (time < this.sealShieldUntil) {
      this.sealShieldUntil = 0;
      this.invulnUntil = time + 400;
      sfx('dodge');
      this.arena.floatText(this.x, this.y - 18, '봉인 보호막!', '#b48aff', 13);
      return false;
    }
    const b = build();
    if (b.powers.has('aegis') && time >= this.aegisReadyAt) {
      // 수호의 막: 한 번 막고 깨진다
      this.aegisReadyAt = time + POWER_FX.aegis.cooldownMs;
      this.invulnUntil = time + 400;
      sfx('dodge');
      const burst = this.scene.add.circle(this.x, this.y - 5, 10).setStrokeStyle(2, 0x9fe0ff, 1).setDepth(this.y + 3);
      this.scene.tweens.add({ targets: burst, radius: 20, alpha: 0, duration: 300, onComplete: () => burst.destroy() });
      this.arena.floatText(this.x, this.y - 18, '막음!', '#9fe0ff', 13);
      return false;
    }
    const guarding = time < this.guardUntil;
    const gap = levelGap(run.save.level, run.zoneLv || run.save.level).taken;
    let amount = Math.max(1, Math.round(computeDamage(atk, 1, stats().def, false, Math.random()) * b.takenMult * gap * (guarding ? AUX_FX.guard.taken : 1) * (this.arena.mercCombo('formation') ? 0.9 : 1)));
    if (this.hp - amount <= 0 && b.powers.has('undying') && time >= this.undyingReadyAt) {
      // 불사: 쓰러질 피해를 버틴다
      this.undyingReadyAt = time + POWER_FX.undying.cooldownMs;
      amount = 0;
      this.hp = stats().maxHp * POWER_FX.undying.hp;
      this.invulnUntil = time + 1200;
      sfx('phase');
      this.scene.cameras.main.flash(260, 255, 150, 60);
      this.arena.floatText(this.x, this.y - 22, '불사!', '#ffb43a', 18);
      return true;
    }
    this.hp = this.hp - amount;
    this.invulnUntil = time + PLAYER.hurtInvulnMs;
    const ang = Math.atan2(this.y - fromY, this.x - fromX);
    this.knockVec = { x: Math.cos(ang) * PLAYER.hurtKnockback, y: Math.sin(ang) * PLAYER.hurtKnockback };
    if (!guarding) {
      this.knockUntil = time + 120;
      this.pstate = 'knock';
      this.attackLockUntil = 0;
    }

    sfx('hurt');
    this.setTintFill(0xff4040);
    this.scene.time.delayedCall(90, () => {
      if (!this.dead) this.setTint(this.bodyTint);
    });
    this.scene.tweens.add({ targets: this, alpha: 0.4, yoyo: true, repeat: 3, duration: 80, onComplete: () => this.setAlpha(1) });
    this.scene.cameras.main.shake(FEEL.shakeHurt.ms, FEEL.shakeHurt.intensity);
    vibrate(FEEL.vibrateHurtMs);
    this.arena.onPlayerHurt(amount);

    if (b.powers.has('thorns') && this.hp > 0) {
      const t = POWER_FX.thorns;
      this.arena.playerBlast(this.x, this.y, t.radius, { mult: t.mult, heavy: false, knock: 1.2, proc: false });
      const ring = this.scene.add.circle(this.x, this.y - 3, 6).setStrokeStyle(2, 0xd0d0d0, 1).setDepth(this.y + 1);
      this.scene.tweens.add({ targets: ring, radius: t.radius, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
    }

    if (this.hp <= 0) {
      this.pstate = 'dead';
      this.setTint(0x777777).setAngle(90);
      this.sword.setVisible(false);
      this.aura.setVisible(false);
      this.skin?.collapse(false);
      this.arena.onPlayerDead();
    }
    return true;
  }

  destroy(fromScene?: boolean) {
    this.skin?.destroy();
    this.sword?.destroy();
    this.shadowImg?.destroy();
    this.aura?.destroy();
    this.shield?.destroy();
    this.guardRing?.destroy();
    super.destroy(fromScene);
  }
}
