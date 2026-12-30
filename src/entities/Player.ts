import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { FEEL, PLAYER, POTION, STAFF } from '../config';
import { activeBuffs, BUFF_FX, BUFFS, type BuffId } from '../data/buffs';
import { BLESS_FX } from '../data/blessings';
import { BASE_BY_ID, ROLL_DMG_MS } from '../data/items';
import { MAIN_FX, MAINS } from '../data/mains';
import { POWER_FX } from '../data/powers';
import { RIPOSTE, SEAL_FX } from '../data/sets';
import { ULT_FX } from '../data/ult';
import type { Enemy } from './Enemy';
import { attack } from './player/attack';
import { attackMain } from './player/main';
import { castBuff, tryCounter } from './player/buffs';
import { moveset } from './player/moveset';
import { useUlt } from './player/ult';
import type { ArenaApi } from './player/types';
import { fxOf } from '../fx/fx';
import { controls, settings, vibrate } from '../input/controls';
import { LpcSkin } from '../scenes/lpc';
import { bless, build, currentMain, currentMainFx, currentMasteryLevel, emberBreaksNow, gapHere, run, setCountsOf, skillFx, stats, weaponType } from '../state/game';
import { computeDamage } from '../systems/combat';
import { totalAttackSpeed } from '../systems/progression';
import { mainRange, NO_RUNES, type MainRuneFx } from '../systems/mainRunes';
import { MANA, mainReady } from '../systems/mana';
import { LEGEND_FX, RESO_FX } from '../data/runeBonds';
import { rollEnd, rollStart } from './player/mainBonds';
import { onField, restedEnough, RuneAura } from './player/mainOrbs';
import { masteryTechFx, runeFx } from '../systems/techs';

type PlayerState = 'normal' | 'dodge' | 'knock' | 'dead';

export class Player extends Phaser.Physics.Arcade.Sprite {
  facing = 0;
  private potionReadyAt = 0;
  pstate: PlayerState = 'normal';
  comboIndex = 0;
  /** 주력 기술의 박자 */
  mainBeat = 0;
  /** 마나가 바닥나 평타로 되찾는 중 */
  manaDry = false;
  /** 휩쓸기: 이때까지 돌면서 걷는다 */
  whirlUntil = 0;
  /** 주력 기술을 쓴 횟수 · 이어 쓴 횟수 (전설 효과) */
  mainCasts = 0;
  mainRun = 0;
  mainRunAt = -1e9;
  private manaHitAt = 0;
  nextAttackAt = 0;
  lastAttackAt = -99999;
  attackLockUntil = 0;
  lungeUntil = 0;
  lungeVec = { x: 0, y: 0 };
  /** 수호의 룬: 이때까지 덜 맞는다 · 다시 쓸 수 있는 때 · 줄이는 비율 */
  runeGuardUntil = 0;
  runeGuardReadyAt = 0;
  runeGuardCut = 0;
  /** 궁극기의 수호 룬 */
  ultGuardUntil = 0;
  ultGuardCut = 0;
  /** 전설 룬: 마나가 가득 찬 채 시작함 · 구르기로 충전됨 · 다시 충전되는 때 · 빨라진 동안 · 구슬이 다시 막는 때 */
  manaFull = false;
  rollCharged = false;
  rollChargeAt = 0;
  lightUntil = 0;
  private orbBlockAt = 0;
  /** 피의 맹세: 이번 공격이 체력으로 나갔나 · 바닥날 때까지 남은 횟수 */
  oathCast = false;
  private oathLeft = RESO_FX.oath.casts;
  readonly runeAura: RuneAura;
  private dodgeUntil = 0;
  private dodgeReadyAt = 0;
  private dodgeDir = { x: 1, y: 0 };
  /** 검 숙련 40: 버프 뒤 강해진 공격 */
  empowerLeft = 0;
  empowerUntil = 0;
  /** 흡수의 룬: 한 번 쓸 때 회복 남은 횟수 */
  siphonLeft = 0;
  invulnUntil = 0;
  private knockUntil = 0;
  private knockVec = { x: 0, y: 0 };
  swingFlip = false;
  readonly sword: Phaser.GameObjects.Image;
  private readonly shadowImg: Phaser.GameObjects.Image;
  private readonly aura: Phaser.GameObjects.Image;
  private readonly shield: Phaser.GameObjects.Arc;
  /** 새 그림 지도에서의 겉모습 (없으면 예전 그림) */
  readonly skin: LpcSkin | null;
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
  private wakeHits = new Set<Enemy>();
  private iceHits = new Set<Enemy>();
  private ironUntil = 0;
  private lastHurtAt = 0;
  private recoverAt = 0;
  private extraRollAt = 0;
  private perfectReadyAt = 0;
  /** 「마지막 교대」 세트의 받아치기 */
  private riposteUntil = 0;
  private riposteReadyAt = 0;
  private afterglowUntil = 0;
  // 시련의 굴 축복
  private heatStacks = 0;
  private heatUntil = 0;
  private stormAt = 0;
  private orbitAt = 0;
  private meteorAt = 0;
  private wardUsed = 0;
  /** 공명: 이번 기술로 맞힌 적 */
  /** 이번 궁극기로 맞힌 적 (공명) */
  private ultSeen = new Set<Enemy>();
  private lastFireAt = 0;
  private lookVersion = -1;
  private bodyTint = 0xffffff;
  private weaponTint: number | null = null;
  private emberAt = 0;
  // 버프 (한 번에 하나)
  private buffReadyAt = 0;
  private buffCooldown = 1;
  /** 켜져 있는 버프와 끝나는 때 */
  private buffEnds: Partial<Record<BuffId, number>> = {};
  countersLeft = 0;
  /** 이번 궁극기 대기에서 더 줄일 수 있는 시간 */
  private ultCutLeft = (run.save.ultCd * (ULT_FX.cooldownMs - ULT_FX.minMs)) / ULT_FX.cooldownMs;
  private guardRing!: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, x: number, y: number, readonly arena: ArenaApi) {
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
    this.runeAura = new RuneAura(this);
  }

  /** 충전의 룬: 공격을 충분히 쉬었나 */
  charged(time: number): boolean {
    return this.rollCharged || restedEnough(time, this.nextAttackAt);
  }

  /** 전투 함성 중 주는 피해 배율 */
  dmgBuff(): number {
    return (this.scene.time.now < this.riposteUntil ? RIPOSTE.mult : 1) * (1 + (this.buffOn('cry') ? BUFF_FX.cry.dmg : 0)) * (1 + (this.buffOn() ? skillFx().buffDmg : 0));
  }

  /** 이 버프가 켜져 있는가 (id 가 없으면 아무거나) */
  private buffsOn(): BuffId[] {
    const now = this.scene.time.now;
    return (Object.keys(this.buffEnds) as BuffId[]).filter((k) => now < this.buffEnds[k]!);
  }
  buffOn(id?: BuffId): boolean {
    const now = this.scene.time.now;
    return id ? now < (this.buffEnds[id] ?? 0) : this.buffsOn().length > 0;
  }

  /** 그 버프만 끝낸다 (없으면 모두) */
  endBuff(id?: BuffId) {
    if (id) delete this.buffEnds[id];
    else this.buffEnds = {};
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
    const legends = Math.min(3, Object.values(eq).filter((i) => i && i.rarity >= 3).length);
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
  aspd(time: number): number {
    const b = build();
    const buffs: number[] = [];
    if (time < this.frenzyUntil) buffs.push(POWER_FX.frenzy.aspd);
    if (time < this.huntUntil) buffs.push(0.3);
    if (this.buffOn('cry')) buffs.push(BUFF_FX.cry.aspd);
    if (time < this.afterglowUntil) buffs.push(POWER_FX.afterglow.aspd);
    if (b.powers.has('laststand') && run.hp < stats().maxHp * POWER_FX.laststand.below) buffs.push(POWER_FX.laststand.aspd);
    return totalAttackSpeed(stats().attackSpeed, buffs);
  }

  /** 적을 쓰러뜨림: 광란·사냥 본능·기술 순환 */
  onKill(time: number, big = false) {
    const b = build();
    if (b.powers.has('frenzy')) this.frenzyUntil = time + POWER_FX.frenzy.ms;
    const bl = bless().has;
    if (bl.has('heat')) {
      this.heatStacks = time < this.heatUntil ? Math.min(BLESS_FX.heat.max, this.heatStacks + 1) : 1;
      this.heatUntil = time + BLESS_FX.heat.ms;
    }
    if (bl.has('harvest') && !this.dead) this.hp += Math.max(1, stats().maxHp * BLESS_FX.harvest.hp);
    if (b.hunt) this.huntUntil = time + 3000;
    if (b.powers.has('regrowth') && !this.dead) this.hp += Math.max(1, stats().maxHp * (big ? POWER_FX.regrowth.bossHp : POWER_FX.regrowth.hp));
    if (stats().opt.killHp > 0 && !this.dead) this.hp += stats().opt.killHp;
    if (stats().manaKill > 0) this.mana += stats().manaKill;
    const cd = skillFx().killCdMs;
    if (cd > 0) this.cutUlt(cd);
  }

  /** 거인 장비: 달빛 걸음 · 식지 않는 주먹의 피해 */
  giantBuff(): number {
    const { powers } = build();
    const now = this.scene.time.now;
    let m = powers.has('moonstep') && now < this.moonUntil ? POWER_FX.moonstep.mult : 1;
    const u = POWER_FX.unbroken;
    if (powers.has('unbroken')) m *= 1 + u.per * Math.min(u.max, Math.floor((now - Math.max(this.lastHurtAt, this.bornAt)) / u.everyMs));
    return m;
  }

  /** 장화 옵션: 구른 뒤 잠깐 더해지는 피해 (%) */
  rollDmg(): number {
    return this.scene.time.now < this.rollUntil ? stats().opt.rollDmg : 0;
  }

  /** 함정 · 장판에 닿음 (장비 옵션이 줄여 준다) */
  hurtTrap(atk: number, x: number, y: number): boolean {
    return this.hurt(atk * (1 - stats().opt.trapRes / 100), x, y);
  }

  /** 달의 부름: 버프 뒤의 치명타 */
  moonCrit(): number {
    return this.scene.time.now < this.howlUntil ? POWER_FX.moonhowl.crit : 0;
  }

  /** 사냥의 열기로 더해지는 피해 */
  heatDmg(): number {
    return this.scene.time.now < this.heatUntil ? this.heatStacks * BLESS_FX.heat.per : 0;
  }

  /** 때마다 저절로 나가는 축복: 맴도는 칼날 · 별 떨어뜨리기 */
  private blessTick(time: number) {
    const has = bless().has;
    if (!has.size) return;
    const fx = fxOf(this.scene);
    const o = BLESS_FX.orbit;
    if (has.has('orbit') && time >= this.orbitAt) {
      this.orbitAt = time + o.everyMs;
      if (this.arena.enemiesNear(this.x, this.y, o.radius + 14).length) {
        this.arena.playerBlast(this.x, this.y, o.radius, { mult: o.mult, heavy: false, knock: 0.2, proc: false });
        fx.play('spin', 'ice', this.x, this.y - 4, { size: o.radius * 2.1, depth: this.y - 1, alpha: 0.8 });
      }
    }
    const m = BLESS_FX.meteor;
    if (has.has('meteor') && time >= this.meteorAt) {
      const t = this.arena.nearestEnemy(this.x, this.y, m.range);
      if (!t) return;
      this.meteorAt = time + m.everyMs;
      const { x, y } = t;
      const star = this.scene.add.image(x + 40, y - 110, 'glow').setTint(0xffb060).setBlendMode(Phaser.BlendModes.ADD).setDepth(9001).setScale(0.9);
      this.scene.tweens.add({ targets: star, x, y, duration: m.delayMs, ease: 'Quad.easeIn', onComplete: () => star.destroy() });
      this.scene.time.delayedCall(m.delayMs, () => {
        if (this.dead || !this.active) return;
        sfx('explode');
        this.arena.playerBlast(x, y, m.radius, { mult: m.mult, heavy: true, knock: 0.8, proc: false });
        fx.explode(x, y, m.radius, 'fire', 0xffb060);
      });
    }
  }

  /** 궁극기가 끝나는 때부터: 잔광 */
  onUlt(endsAt: number) {
    this.ultSeen = new Set();
    this.siphonLeft = 5;
    if (currentMainFx().legend === 'surge') this.mana += stats().maxMana * LEGEND_FX.surge.mana;
    if (build().powers.has('afterglow')) this.afterglowUntil = endsAt + POWER_FX.afterglow.ms;
  }

  /** 기습: 구른 직후 첫 공격이면 소모하고 true */
  takeAmbush(time: number): boolean {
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

  get mana() {
    return run.mana;
  }
  set mana(v: number) {
    run.mana = Math.max(0, Math.min(stats().maxMana, v));
  }

  /** 저절로 차는 마나 */
  private refillMana(delta: number) {
    const st = stats();
    if (run.mana >= st.maxMana) return;
    const w = POWER_FX.wellspring;
    const boost = run.zoneLv === 0 ? MANA.townRegen : build().powers.has('wellspring') && run.mana < st.maxMana * w.below ? w.mult : 1;
    this.mana += (st.manaRegen * boost * (currentMainFx().legend === 'field' && onField(this) ? LEGEND_FX.field.regen : 1) * delta) / 1000;
  }

  /** 공격 버튼의 공격이 맞았다: 평타는 조금 더 되찾는다. 0.4초마다 한 번 */
  manaHit(basic: boolean, heavy: boolean) {
    const st = stats();
    if (heavy && build().powers.has('manafeast')) this.mana += st.maxMana * POWER_FX.manafeast.mana;
    const now = this.scene.time.now;
    const gain = st.manaHit + (basic ? MANA.basicHit : 0);
    if (gain <= 0 || now < this.manaHitAt) return;
    this.manaHitAt = now + MANA.hitEveryMs;
    this.mana += gain;
  }

  /** 주력 기술의 마나를 낸다. 모자라면 false (평타가 나간다) */
  private payMain(cost: number, rx: MainRuneFx): boolean {
    const max = stats().maxMana;
    this.oathCast = false;
    if (this.mana >= max - 0.5) this.manaFull = true;
    if (rx.legend === 'haste' && !this.manaDry && this.mainCasts % LEGEND_FX.haste.every === LEGEND_FX.haste.every - 1) return true;
    if (mainReady(this.manaDry, this.mana, cost, max)) {
      this.manaDry = false;
      this.mana -= cost;
      return true;
    }
    // 전설 절약: 시작한 연속 공격은 묵직한 한 방까지
    if (rx.legend === 'thrift' && !this.manaDry && this.mainBeat > 0) {
      this.mana = 0;
      return true;
    }
    const o = RESO_FX.oath;
    if (rx.reso === 'oath' && !this.manaDry && this.oathLeft > 0 && this.hp > stats().maxHp * o.above) {
      this.oathLeft--;
      this.oathCast = true;
      this.hp -= Math.max(1, stats().maxHp * o.hp);
      this.spark(0xff4040);
      return true;
    }
    const b = POWER_FX.bloodcast;
    if (build().powers.has('bloodcast') && this.hp > stats().maxHp * b.above) {
      this.hp -= Math.max(1, stats().maxHp * b.hp);
      this.spark(0xff4040);
      return true;
    }
    if (!this.manaDry) {
      this.manaDry = true;
      this.oathLeft = o.casts;
      this.comboIndex = 0;
    }
    return false;
  }

  get dead() {
    return this.pstate === 'dead';
  }
  get invulnerable() {
    return this.pstate === 'dodge' || this.scene.time.now < this.invulnUntil;
  }
  /** HUD 쿨타임 표시용 (0 = 사용 가능, 1 = 방금 씀) */
  /** HUD: 남은 대기시간 (ratio 0 = 바로 쓸 수 있음) */
  cooldowns() {
    const now = this.scene.time.now;
    const of = (at: number, total: number) => ({ left: Math.max(0, at - now), ratio: Phaser.Math.Clamp((at - now) / total, 0, 1) });
    return {
      dodge: this.extraRollReady(now) && this.pstate !== 'dodge' ? { left: 0, ratio: 0 } : of(this.dodgeReadyAt, PLAYER.dodge.duration + PLAYER.dodge.cooldown),
      buff: of(this.buffReadyAt, this.buffCooldown),
    };
  }

  /** 두 번 구르기가 준비됐는가 */
  private extraRollReady(time: number): boolean {
    return build().powers.has('doubleroll') && time >= this.extraRollAt;
  }

  /** 고요한 숨: 한동안 맞지 않으면 조금씩 회복 */
  private recover(time: number) {
    const r = POWER_FX.recover;
    if (time < this.recoverAt || time - this.lastHurtAt < r.afterMs || this.hp >= stats().maxHp || !build().powers.has('recover')) return;
    this.recoverAt = time + r.tickMs;
    this.hp += Math.max(1, stats().maxHp * r.ratio);
    this.spark(0x7dff9a);
  }

  tick(time: number, delta: number) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.pstate === 'dead') {
      body.setVelocity(0, 0);
      return;
    }

    this.recover(time);
    this.refillMana(delta);
    this.blessTick(time);

    // ---- 버튼 입력 ----
    if (controls.dodgeQueued) {
      controls.dodgeQueued = false;
      if (this.pstate === 'normal') {
        if (time >= this.dodgeReadyAt) this.startDodge(time);
        else if (this.extraRollReady(time)) {
          this.extraRollAt = time + POWER_FX.doubleroll.cooldownMs;
          this.startDodge(time);
        }
      }
    }
    if (controls.buffQueued) {
      controls.buffQueued = false;
      if (time >= this.buffReadyAt && this.pstate === 'normal') this.useBuff(time);
    }
    if (run.save.ultCd > 0) run.save.ultCd = Math.max(0, run.save.ultCd - delta);
    if (controls.ultQueued) {
      controls.ultQueued = false;
      if (this.pstate === 'normal' && useUlt(this, time)) this.ultCutLeft = run.save.ultCd - ULT_FX.minMs;
    }
    if (controls.potionQueued) {
      controls.potionQueued = false;
      this.drinkPotion(time);
    }

    const mx = controls.moveX;
    const my = controls.moveY;
    const moving = mx !== 0 || my !== 0;
    if (moving || this.pstate !== 'normal') this.stillSince = time;

    if (this.lookVersion !== run.version) this.refreshLook();
    if (this.pstate === 'dodge') {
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
      const mainId = currentMain();
      const rx = mainId ? currentMainFx() : NO_RUNES;
      const cost = mainId ? MAINS[mainId].cost * rx.cost : 0;
      // 다 찼으면 버튼 그림도 바로 돌아온다
      if (this.manaDry && (!mainId || mainReady(true, this.mana, cost, stats().maxMana))) this.manaDry = false;
      const reachNow = mainId && !this.manaDry ? mainRange(mainId, rx) : ms.combo[this.comboIndex].reach;
      const target = this.arena.nearestEnemy(this.x, this.y, Math.max(ms.tex === 'staff' ? STAFF.autoAimRange : PLAYER.autoAimRange, mainId ? mainRange(mainId, rx) + 10 : 0));
      const autoWants = settings.autoAttack && target !== null && Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y) <= reachNow + 6;
      if (time - this.lastAttackAt > ms.resetMs) this.comboIndex = 0;
      if (time - this.lastAttackAt > MAIN_FX.resetMs) this.mainBeat = 0;
      if ((controls.attackHeld || controls.attackKey || autoWants) && time >= this.nextAttackAt) {
        if (mainId && this.payMain(cost, rx)) attackMain(this, time, mainId, target, rx);
        else attack(this, time, target);
      }

      // ---- 이동 ----
      const attacking = time < this.attackLockUntil;
      const roam = this.arena.roamSpeed(Math.max(this.lastAttackAt, this.lastHurtAt));
      const speed = PLAYER.speed * stats().moveSpeed * roam * (time < this.moonUntil ? POWER_FX.moonstep.speed : 1) * (time < this.huntUntil ? 1.15 : 1) * (time < this.lightUntil ? LEGEND_FX.light.speed : 1) * (this.buffOn('gale') ? BUFF_FX.gale.move : 1) * (time < this.whirlUntil ? MAIN_FX.whirl.moveFactor : attacking ? PLAYER.attackMoveFactor : 1);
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
    } else if (this.pstate !== 'dodge') {
      this.setScale(1, 1);
      this.setOrigin(0.5, 0.75);
      this.setAngle(0);
      this.bobPhase = 0;
    }
    if ((this.pstate === 'dodge' || (moving && this.buffOn('gale'))) && time - this.ghostAt > 45) {
      this.ghostAt = time;
      fxOf(this.scene).ghost(this.skin ?? this, 0x9fd8ff);
    }
    // 막는 버프는 몸 둘레의 고리로
    const ringed = this.buffOn('guard') || this.buffOn('counter');
    this.guardRing.setVisible(ringed).setPosition(this.x, this.y - 5).setDepth(this.y + 0.7);
    if (ringed) this.guardRing.setAlpha(Math.max(this.buffEnds.guard ?? 0, this.buffEnds.counter ?? 0) - time < 600 ? 0.4 + 0.6 * Math.abs(Math.sin(time * 0.03)) : 1);
    this.runeAura.update(time);
    this.setDepth(this.y);
    this.shadowImg.setPosition(this.x, this.y + 1);
    this.aura.setPosition(this.x, this.y + 1);
    const off = this.skin?.shift;
    this.sword.setPosition(this.x + (off?.x ?? 0), this.y - 5 + (off?.y ?? 0)).setDepth(this.y + (Math.sin(this.facing) < -0.6 ? -0.5 : 0.5));
    if (this.skin) {
      // 검은 그림에 들어 있으므로 따로 띄우던 검은 숨긴다 (도끼·지팡이는 그대로)
      const sword = weaponType() === 'sword';
      this.skin.wield(sword);
      this.sword.setAlpha(sword ? 0 : 1);
      // 통통 튀는 걸음은 예전 그림용 (새 그림은 걷는 동작이 따로 있다)
      this.setScale(1, 1).setOrigin(0.5, 0.75);
      if (this.pstate !== 'dodge') this.setAngle(0);
      this.skin.sync(time, moving && this.pstate !== 'knock', this.facing, true);
    }
    const shieldOn = this.aegisReady;
    this.shield.setVisible(shieldOn).setPosition(this.x, this.y - 5).setDepth(this.y + 0.6);
    // 광란·사냥 본능 중엔 붉은 기운, 잔불 돌파가 쌓이면 불씨가 떠오른다
    const lit = this.buffsOn();
    if (lit.length) {
      if (time - this.emberAt > 70) this.spark(BUFFS[lit[Math.floor(time / 140) % lit.length]].color);
    } else if (time < this.frenzyUntil || time < this.huntUntil) {
      if (time - this.emberAt > 90) this.spark(0xff7040);
    } else {
      const breaks = emberBreaksNow();
      if (breaks > 0 && time - this.emberAt > Math.max(140, 900 - breaks * 60)) this.spark(0xffb050);
    }
  }

  spark(color: number) {
    this.emberAt = this.scene.time.now;
    const p = this.scene.add.image(this.x + Phaser.Math.Between(-5, 5), this.y - Phaser.Math.Between(0, 10), 'px').setTint(color).setDepth(this.y + 2).setAlpha(0.9);
    this.scene.tweens.add({ targets: p, y: p.y - 10, alpha: 0, duration: 650, onComplete: () => p.destroy() });
  }

  /** 구르는 동안: 바람걸음(지나친 적 피해) · 불꽃 발자국 */
  private dodgeEffects(time: number) {
    if (skillFx().dodgeStrike) {
      this.arena.playerBlast(this.x, this.y, 12, { mult: 0.8, heavy: false, knock: 0.4, proc: false, skip: this.dodgeHits });
    }
    if (build().powers.has('icestep')) {
      const f = POWER_FX.icestep;
      for (const e of this.arena.enemiesNear(this.x, this.y, f.radius + 20)) {
        if (this.iceHits.has(e) || e.untargetable || Phaser.Math.Distance.Between(this.x, this.y, e.x, e.y) > f.radius + e.radius) continue;
        this.iceHits.add(e);
        e.stun(f.stunMs);
        if (e.stunned) fxOf(this.scene).flash(e.x, e.y - 4, 0xc8f2ff, 0.6, 0.8);
      }
    }
    if (build().powers.has('frostwake')) {
      const f = POWER_FX.frostwake;
      for (const e of this.arena.enemiesNear(this.x, this.y, f.radius + 20)) {
        if (this.wakeHits.has(e) || e.untargetable || Phaser.Math.Distance.Between(this.x, this.y, e.x, e.y) > f.radius + e.radius) continue;
        this.wakeHits.add(e);
        e.slow(f.slow, f.ms);
        fxOf(this.scene).flash(e.x, e.y - 4, 0x9fe0ff, 0.6, 0.8);
        this.arena.floatText(e.x, e.y - 16, '느려짐', '#9fe0ff', 11);
      }
    }
    if (build().powers.has('flametrail') && time - this.lastFireAt > 55) {
      this.lastFireAt = time;
      this.arena.spawnFire(this.x, this.y);
    }
  }

  /** 구르기 대기를 줄인다 (경쾌의 룬) */
  cutRoll(ms: number) {
    this.dodgeReadyAt -= ms;
  }

  /** 궁극기 대기를 줄인다. 아무리 줄여도 minMs(20초)는 기다린다 */
  cutUlt(ms: number) {
    const cut = Math.min(ms, this.ultCutLeft, run.save.ultCd);
    this.ultCutLeft -= cut;
    run.save.ultCd -= cut;
  }

  private useBuff(time: number) {
    const ids = activeBuffs(run.save.buff, run.save.buff2, run.save.level);
    const mf = masteryTechFx(weaponType(), currentMasteryLevel());
    this.buffCooldown = (Math.max(...ids.map((id) => BUFFS[id].cooldown)) - skillFx().buffCdMs) * (build().powers.has('quickaux') ? 1 - POWER_FX.quickaux.cdPct : 1) * (1 - mf.cdPct) * (1 - stats().opt.buffCd / 100);
    this.buffReadyAt = time + this.buffCooldown;
    this.buffEnds = {};
    for (const id of ids) this.buffEnds[id] = time + (BUFFS[id].ms + skillFx().buffMs) * (1 + stats().opt.buffMs / 100);
    this.countersLeft = ids.includes('counter') ? BUFF_FX.counter.max : 0;
    const ring = BUFFS[ids.find((id) => id === 'guard' || id === 'counter') ?? ids[0]];
    this.guardRing.setStrokeStyle(2, ring.color, 0.95).setFillStyle(ring.color, 0.12);
    ids.forEach((id, i) => castBuff(this, id, i));
    this.arena.onBuffUsed();
    if (build().powers.has('moonhowl')) {
      this.howlUntil = time + POWER_FX.moonhowl.ms;
      this.spark(0xbfe8ff);
    }
    if (skillFx().pull) this.arena.playerBlast(this.x, this.y, 90, { mult: 0.3, heavy: false, knock: -1.4, proc: false });
    if (mf.empowerHits > 0) {
      this.empowerLeft = mf.empowerHits;
      this.empowerUntil = time + 4000;
    }
    if (build().sealWave) this.sealWave(time);
  }

  // ---- 봉인 수호자 3세트 ----
  private sealShieldUntil = 0;
  private sealReadyAt = 0;

  private sealWave(time: number) {
    this.arena.playerBlast(this.x, this.y, SEAL_FX.radius, { mult: SEAL_FX.mult, heavy: false, knock: 0.5, proc: false });
    fxOf(this.scene).play('shock', 'violet', this.x, this.y, { size: SEAL_FX.radius * 2.1, depth: 1.8 });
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

  /** 궁극기로 맞힐 때: 공명 · 불길의 룬 · 흡수의 룬 · 마력 순환 */
  ultHit = (e: Enemy) => {
    const rs = POWER_FX.resonant;
    if (this.ultSeen.size < rs.targets && build().powers.has('resonant') && !this.ultSeen.has(e) && this.ultSeen.add(e).size === rs.targets) this.cutUlt(rs.refundMs);
    const rf = runeFx(run.save.techs, run.save.level);
    if (rf.burnPerSec > 0 && e.alive) this.arena.techDot(e, 'fire', rf.burnPerSec, 3000);
    if (rf.siphonPct > 0 && this.siphonLeft > 0 && !this.dead) {
      this.siphonLeft--;
      const before = this.hp;
      this.hp = Math.min(stats().maxHp, this.hp + stats().maxHp * rf.siphonPct);
      if (this.hp > before) this.arena.onPlayerHealed(this.hp - before);
      if (rf.siphonMana) this.mana += stats().maxMana * rf.siphonPct;
    }
    const kc = masteryTechFx(weaponType(), currentMasteryLevel()).killCdMs + rf.killCdMs;
    if (kc > 0 && !e.alive) this.cutUlt(kc);
  };

  private startDodge(time: number) {
    sfx('dodge');
    const mx = controls.moveX;
    const my = controls.moveY;
    const len = Math.hypot(mx, my);
    this.dodgeDir = len > 0 ? { x: mx / len, y: my / len } : { x: Math.cos(this.facing), y: Math.sin(this.facing) };
    this.facing = Math.atan2(this.dodgeDir.y, this.dodgeDir.x);
    this.pstate = 'dodge';
    rollStart(this);
    this.dodgeHits = new Set();
    this.wakeHits = new Set();
    this.iceHits = new Set();
    const st = BLESS_FX.storm;
    if (bless().has.has('storm') && time >= this.stormAt) {
      const near = this.arena.enemiesNear(this.x, this.y, st.range).slice(0, st.count);
      if (near.length) {
        this.stormAt = time + st.cdMs;
        for (const e of near) this.arena.boltTo(e, st.mult);
        sfx('bolt');
      }
    }
    this.dodgeUntil = time + PLAYER.dodge.duration;
    this.dodgeReadyAt = time + PLAYER.dodge.duration + PLAYER.dodge.cooldown * (1 - skillFx().dodgeCdPct) * (1 - stats().opt.dodgeCd / 100) * (bless().has.has('gale') ? BLESS_FX.gale.roll : 1) * (this.buffOn('gale') ? BUFF_FX.gale.dodgeCd : 1);
    this.attackLockUntil = 0;
    this.whirlUntil = 0;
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

  /** 거인의 발걸음: 다음 충격파까지 · 바위 살갗: 멈춰 선 때 */
  private stompAt = 0;
  private stillSince = 0;
  /** 달빛 걸음 · 달의 부름 · 타오르는 심장 */
  private moonUntil = 0;
  private rollUntil = 0;
  private howlUntil = 0;
  private cinderAt = 0;
  private readonly bornAt = this.scene.time.now;

  /** 바위 살갗이 켜져 있는가 */
  get stony() {
    return build().powers.has('stoneskin') && this.scene.time.now - this.stillSince >= POWER_FX.stoneskin.afterMs;
  }

  private endDodge(time: number) {
    this.pstate = 'normal';
    this.setAlpha(1);
    this.rollUntil = time + ROLL_DMG_MS;
    rollEnd(this, time);
    if (build().powers.has('ambush')) {
      this.ambushUntil = time + POWER_FX.ambush.windowMs;
      this.spark(0xfff0a0);
    }
    if (build().powers.has('moonstep')) {
      this.moonUntil = time + POWER_FX.moonstep.ms;
      this.spark(0xbfe8ff);
    }
    if (build().powers.has('stomp') && time >= this.stompAt) {
      const s = POWER_FX.stomp;
      this.stompAt = time + s.cooldownMs;
      this.arena.playerBlast(this.x, this.y, s.radius, { mult: s.mult, heavy: true, knock: 1.2, proc: false });
      const ring = this.scene.add.circle(this.x, this.y, 6).setStrokeStyle(3, 0xc9d89a, 1).setDepth(2);
      this.scene.tweens.add({ targets: ring, radius: s.radius, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
      this.dust(8);
    }
  }

  dust(n: number) {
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
    this.hp += stats().maxHp * POTION.healRatio * (1 + stats().opt.potion / 100);
    this.arena.onPlayerHealed(this.hp - before);
    if (build().powers.has('potionburst')) {
      const pb = POWER_FX.potionburst;
      this.arena.playerBlast(this.x, this.y, pb.radius, { mult: pb.mult, heavy: true, knock: 1.5, stunMs: pb.stunMs, proc: false });
      fxOf(this.scene).play('shock', 'gold', this.x, this.y, { size: pb.radius * 2.1, depth: 1.8 });
    }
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

  /** 찰나: 구르는 중에 공격이 닿으면 주변 적이 굳는다 */
  private perfectDodge(time: number) {
    if (build().riposte && time >= this.riposteReadyAt) {
      this.riposteReadyAt = time + RIPOSTE.cdMs;
      this.riposteUntil = time + RIPOSTE.ms;
      sfx('success');
      fxOf(this.scene).play('shock', 'ice', this.x, this.y, { size: 60, depth: 1.8 });
      this.arena.floatText(this.x, this.y - 28, '받아치기!', '#9fe0ff', 15);
    }
    if (time < this.perfectReadyAt || !build().powers.has('perfect')) return;
    const f = POWER_FX.perfect;
    this.perfectReadyAt = time + f.cooldownMs;
    for (const e of this.arena.enemiesNear(this.x, this.y, f.radius)) {
      e.stun(f.stunMs);
      e.slow(f.slow, f.slowMs);
    }
    sfx('success');
    fxOf(this.scene).play('shock', 'ice', this.x, this.y, { size: f.radius * 2, depth: 1.8 });
    this.arena.floatText(this.x, this.y - 20, '찰나!', '#9fe0ff', 15);
  }

  /** 적에게 맞음. atk = 적 공격력 (내 방어력으로 줄인다), shot = 쏘거나 던진 것. 무적이면 false */
  hurt(atk: number, fromX: number, fromY: number, shot = false): boolean {
    const time = this.scene.time.now;
    if (this.pstate === 'dodge') this.perfectDodge(time);
    if (this.dead || this.invulnerable) return false;
    if (tryCounter(this, time, fromX, fromY)) return false;
    const rx = currentMainFx();
    if (shot && rx.legend === 'orbit' && time >= this.orbBlockAt && time >= this.runeAura.backAt) {
      this.orbBlockAt = time + LEGEND_FX.orbit.everyMs;
      this.runeAura.backAt = time + 450;
      sfx('dodge');
      fxOf(this.scene).flash(fromX, fromY, 0xc89aff, 0.8, 1.2);
      this.arena.floatText(this.x, this.y - 18, '구슬이 막음!', '#c89aff', 13);
      return false;
    }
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
    if (bless().has.has('ward') && this.wardUsed < BLESS_FX.ward.hits) {
      this.wardUsed++;
      this.invulnUntil = time + 500;
      sfx('dodge');
      this.arena.floatText(this.x, this.y - 18, `결계! (${BLESS_FX.ward.hits - this.wardUsed})`, '#ffe08a', 13);
      return false;
    }
    const guarding = this.buffOn('guard');
    const snow = b.powers.has('snowcoat') && time - Math.max(this.lastHurtAt, this.bornAt) >= POWER_FX.snowcoat.afterMs;
    const gap = gapHere().taken;
    let amount = Math.max(1, Math.round(computeDamage(atk, 1, stats().def, false, Math.random()) * b.takenMult * gap * (this.stony ? POWER_FX.stoneskin.taken : 1) * (snow ? POWER_FX.snowcoat.taken : 1) * (guarding ? BUFF_FX.guard.taken : 1) * (time < this.ironUntil ? POWER_FX.ironwill.taken : 1) * (1 - Math.max(time < this.runeGuardUntil ? this.runeGuardCut : 0, time < this.ultGuardUntil ? this.ultGuardCut : 0)) * (rx.legend === 'venom' && this.arena.enemiesNear(this.x, this.y, LEGEND_FX.venom.range).some((e) => this.arena.statesOf(e).includes('poison')) ? LEGEND_FX.venom.taken : 1) * (this.arena.mercCombo('formation') ? 0.9 : 1)));
    if (b.powers.has('manashield') && run.mana > 0) {
      // 체력과 마나를 같은 비율로 쓴다 (체력 10%만큼 막으면 마나 10%)
      const st = stats();
      const want = Math.min(amount - 1, Math.round(amount * POWER_FX.manashield.share));
      const eat = Math.min(want, Math.floor((run.mana / st.maxMana) * st.maxHp));
      if (eat > 0) {
        this.mana -= (eat / st.maxHp) * st.maxMana;
        amount -= eat;
      }
    }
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
    const deep = run.save.deep;
    if (this.hp - amount <= 0 && deep && !deep.reborn && bless().has.has('rebirth')) {
      deep.reborn = true;
      this.hp = stats().maxHp * BLESS_FX.rebirth.hp;
      this.invulnUntil = time + 1500;
      sfx('phase');
      this.scene.cameras.main.flash(300, 255, 170, 70);
      this.arena.floatText(this.x, this.y - 22, '부활의 불씨!', '#ffb43a', 18);
      return true;
    }
    this.hp = this.hp - amount;
    this.lastHurtAt = time;
    if (b.powers.has('ironwill') && this.hp > 0 && time >= this.ironUntil && amount >= stats().maxHp * POWER_FX.ironwill.loss) {
      this.ironUntil = time + POWER_FX.ironwill.ms;
      this.arena.floatText(this.x, this.y - 26, '강철 의지!', '#ffd86a', 13);
    }
    this.invulnUntil = time + PLAYER.hurtInvulnMs;
    const ang = Math.atan2(this.y - fromY, this.x - fromX);
    this.knockVec = { x: Math.cos(ang) * PLAYER.hurtKnockback, y: Math.sin(ang) * PLAYER.hurtKnockback };
    if (!guarding && !b.powers.has('steadfast') && !(rx.legend === 'ward' && time < this.runeGuardUntil)) {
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

    const c = POWER_FX.cinderheart;
    if (b.powers.has('cinderheart') && this.hp > 0 && time >= this.cinderAt && this.hp < stats().maxHp * c.below) {
      this.cinderAt = time + c.cooldownMs;
      this.arena.playerBlast(this.x, this.y, c.radius, { mult: c.mult, heavy: true, knock: 1.6, proc: false });
      fxOf(this.scene).play('shock', 'fire', this.x, this.y, { size: c.radius * 2.1, depth: 1.8 });
      sfx('explode');
      this.arena.floatText(this.x, this.y - 24, '타오르는 심장!', '#ff9a40', 15);
    }

    if (this.hp <= 0) {
      this.pstate = 'dead';
      this.setTint(0x777777).setAngle(90);
      this.sword.setVisible(false);
      this.aura.setVisible(false);
      this.runeAura.update(time);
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
    this.runeAura?.destroy();
    super.destroy(fromScene);
  }
}
